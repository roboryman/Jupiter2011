#!/usr/bin/env node
/* ============================================================================
 *  PACING SIMULATOR  (tools/simulate.js)
 * ============================================================================
 *  Plays the game with a simple bot, using the real game logic and the real
 *  numbers from js/config.js, and prints when each thing happens.
 *
 *  Use it after rebalancing to check the pacing without playing for hours:
 *
 *      node tools/simulate.js            (both player profiles)
 *      node tools/simulate.js active     (only the active profile)
 *      node tools/simulate.js idle --all (also list every upgrade/achievement)
 *      node tools/simulate.js --summary  (only the per-FILE summary table)
 *      node tools/simulate.js --runs=5   (average 5 runs per profile; luck varies)
 *      node tools/simulate.js --cycles=2 (finish, FALL AGAIN, and play the next cycle too)
 *      node tools/simulate.js --awake    (never sleep through Odyssey 9's voyage)
 *
 *  Needs Node.js (any recent version). Not needed to play the game.
 *
 *  The bot:
 *    - clicks at a steady rate (depends on the profile)
 *    - always buys whatever gives the best "payback" (price / extra income)
 *    - saves up for a project if it can afford it within ~90 seconds
 *    - buys Lattice nodes as soon as it can (it never finds the secret one)
 *    - grows Hands when they pay back, like any other purchase
 *    - sleeps through Odyssey 9's voyage as soon as it can
 *    - catches some fraction of Pale Souls
 *    - answers every transmission with the first option
 *    - subjugates the next world as soon as it can, keeps 1 in 4 worlds on LISTEN
 *    - wears whichever Forms help most (in THE LAST SHIP: whatever pushes hardest,
 *      and every world on LISTEN while only echoes count)
 *    - picks the 'take' ending, then (with --cycles) buys the cheapest Memories
 *      it can and falls again
 *  Real players are less optimal, so treat the times as a lower bound
 *  (add ~20-40% for a typical first playthrough).
 * ========================================================================== */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/config.js', 'js/content.js', 'js/format.js', 'js/state.js', 'js/game.js'];

const PROFILES = {
  // Clicks a lot, catches every Pale Soul.
  active: { cps: (t) => 4, paleCatch: 1.0,
    label: 'ACTIVE (clicks 4/s the whole time, catches every Pale Soul)' },
  // A normal person: clicks in bursts, catches most Pale Souls.
  balanced: { cps: (t) => (t < 60 || t % 60 < 20 ? 3 : 0), paleCatch: 0.7,
    label: 'BALANCED (3 clicks/s for 20s of every minute, catches 70% of Pale Souls)' },
  // Clicks only at the very start, then leaves it running.
  idle: { cps: (t) => (t < 45 ? 3 : 0), paleCatch: 0.25,
    label: 'IDLE (clicks for the first 45s only, catches 1 in 4 Pale Souls)' },
};

function loadGame() {
  const ctx = { console, Math, Date, Set, Object, Array, Number, JSON, String };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx.J;
}

function run(profileName, opts) {
  const P = PROFILES[profileName];
  const J = loadGame();
  const G = J.game, C = J.CONFIG, T = J.TEXT;

  let simT = 0, cycleStart = 0;
  J.clock.now = () => simT * 1000;
  J.clock.visible = true;
  J.clock.wallClock = () => new Date(2011, 2, 23, 12, 0, 0);
  G.newGame();

  const events = [];
  const at = () => simT;
  const cycleT = () => simT - cycleStart;
  const note = (kind, text) => events.push({ t: at(), kind, text, sps: G.sps() });

  J.on('gen-bought', ({ id }) => { if (G.owned(id) === 1 || (opts.all && [10, 25, 50].includes(G.owned(id)))) note('brood', `${T.generators[id].name} #${G.owned(id)}`); });
  J.on('project-done', (id) => note('PROJECT', T.projects[id].name));
  J.on('research-bought', (id) => note('lattice', T.research[id].name));
  let fileAt = { 1: 0 };
  const cycles = [];
  J.on('file-change', (n) => { fileAt[n] = cycleT(); note('FILE', `${T.files[n].label} — ${T.files[n].name}`); });
  J.on('boss-phase', (n) => note('FIGHT', `phase ${n + 1}: ${T.boss.phases[C.boss.phases[n].id].name}` + (J.state.boss.seen ? ` (sees ${J.state.boss.seen})` : '')));
  J.on('boss-done', () => note('FIGHT', 'Case is out of ammunition'));
  J.on('ending', (c) => note('ENDING', c + ' · ' + G.keysOnFold() + ' keys if we fall now'));
  J.on('conquest', (id) => note('WORLD', T.conquest[id].name));
  J.on('voyage-arrived', () => note('VOYAGE', 'Odyssey 9 arrives'));
  J.on('transmission', ({ id }) => note('tx', T.transmissions[id].from));
  if (opts.all) {
    J.on('upgrade-bought', (id) => note('upgrade', T.upgrades[id].name));
    J.on('achievement', (id) => note('achv', T.achievements[id].name));
  }

  let decideCount = 0;
  let paleCatchAt = null;
  J.on('pale-spawn', () => { paleCatchAt = Math.random() < P.paleCatch ? at() + 2 + Math.random() * 3 : null; });

  // Effective income including clicking, for "is this purchase worth it" maths.
  function income() {
    const m = J.mods;
    const cps = P.cps(cycleT());
    const clickEv = G.clickBase() * (1 + G.rt.hunger) * (1 + m.critChance * (m.critMult - 1));
    return G.sps() + G.handSps() + cps * clickEv;
  }

  // Try a hypothetical purchase, measure the income gain, undo it.
  function gainOf(apply, undo) {
    const before = income();
    apply(); G.recalc();
    const after = income();
    undo(); G.recalc();
    return after - before;
  }

  function candidates() {
    const s = J.state, list = [];
    for (const g of G.gens) {
      if (!G.genAvailable(g)) continue;
      const cost = G.genCost(g, 1);
      const d = gainOf(() => (s.gens[g.id] = G.owned(g.id) + 1), () => (s.gens[g.id] -= 1));
      list.push({ cost, d, buy: () => G.buyGen(g.id, 1) });
    }
    if (G.handsOpen() && s.hands < C.hands.max) {
      let d = gainOf(() => s.hands++, () => s.hands--);
      if (d <= 0) d = income() * 0.02;
      list.push({ cost: G.handCost(), d, buy: () => G.buyHand() });
    }
    for (const u of C.upgrades) {
      if (!G.upgradeAvailable(u)) continue;
      let d = gainOf(() => s.upgrades.push(u.id), () => s.upgrades.pop());
      if (d <= 0) d = income() * 0.05; // crit/hunger upgrades: treat as a small boost
      list.push({ cost: u.cost, d, buy: () => G.buyUpgrade(u.id) });
    }
    return list;
  }

  function decide() {
    const s = J.state;
    // 1. Lattice nodes: buy any we can afford, cheapest first.
    if (G.latticeOpen()) {
      const open = C.research.filter((r) => !r.secret && G.researchState(r) === 'open').sort((a, b) => a.cost - b.cost);
      for (const r of open) G.buyResearch(r.id);
    }
    // 2. Transmissions: always answer with the first option.
    let tx;
    while ((tx = G.pendingTransmission())) G.answer(tx.id, 'a');
    // 3. Worlds: subjugate the next one; keep about 1 in 4 worlds listening.
    let saving = false;
    const nx = G.nextConquest();
    if (nx && nx.ready) {
      if (G.canAfford({ souls: nx.def.cost })) G.conquer();
      else if ((nx.def.cost - s.souls) / Math.max(income(), 1e-9) < 90) saving = true;
    }
    const ph = G.bossPhase();
    const listenTarget = ph && ph.echoes ? J.mods.worlds : Math.floor(J.mods.worlds / 4);
    while (J.mods.jobs.listen > listenTarget && G.setJob('listen', -1));
    while (J.mods.jobs.listen < listenTarget && G.setJob('listen', 1));
    // 3b. Forms: wear whichever unlocked Form(s) give the most income
    //     (during THE LAST SHIP: the most pressure).
    if (G.formsOpen() && (ph || decideCount++ % 10 === 0)) {
      const unlocked = C.forms.list.filter((f) => G.formUnlocked(f)).map((f) => f.id);
      let best = null, bestInc = -1, bestTie = -1;
      // score: income normally; in the fight, pressure (income breaks ties)
      const score = () => {
        if (!ph) return income() + G.eps() * 1e3;
        const m = J.mods, cps = P.cps(cycleT());
        const hand = cps * G.clickBase() * (1 + G.rt.hunger) * (1 + m.critChance * (m.critMult - 1)) * ph.hand * G.formPressure();
        return G.bossPassive() + hand;
      };
      const tryCombo = (combo) => {
        s.forms.worn = combo; G.recalc();
        const inc = score(), tie = income();
        if (inc > bestInc * 1.001 || (inc >= bestInc * 0.999 && tie > bestTie)) { bestInc = inc; bestTie = tie; best = combo; }
      };
      const slots = J.mods.formSlots;
      for (const a of unlocked) {
        if (slots < 2) tryCombo([a]);
        else for (const b of unlocked) if (b > a) tryCombo([a, b]);
      }
      if (best) { s.forms.worn = []; best.forEach((id) => G.wearForm(id)); }
    }
    // 4. Projects: buy if affordable. Remember if we should save for one.
    for (const p of C.projects) {
      if (!G.projectAvailable(p)) continue;
      if (G.canAfford(p.cost)) { G.buyProject(p.id); continue; }
      const need = (p.cost.souls || 0) - s.souls;
      if (need / Math.max(income(), 1e-9) < 90 && s.echoes >= (p.cost.echoes || 0)) saving = true;
    }
    if (saving) return;
    // 5. Best-payback purchase, repeatedly.
    for (let i = 0; i < 50; i++) {
      const list = candidates().filter((c) => c.d > 0).sort((a, b) => a.cost / a.d - b.cost / b.d);
      if (!list.length || list[0].cost > s.souls) return;
      list[0].buy();
    }
  }

  const DT = 0.1, MAX = 4 * 3600 * opts.cycles;
  let clickAcc = 0, decideAcc = 1;
  const done = () => !!J.state.ending && cycles.length + 1 >= opts.cycles;
  while (at() < MAX && !done()) {
    // The ending: take him. With --cycles, buy Memories and fall again.
    if (G.endingReady()) G.chooseEnding('take');
    if (J.state.ending) {
      if (cycles.length + 1 >= opts.cycles) break;
      const gain = G.keysOnFold();
      cycles.push({ end: cycleT(), fileAt, keys: gain });
      G.fold();
      const meta = J.state.meta;
      for (const k of C.memories.slice().sort((a, b) => a.cost - b.cost)) if (meta.keys >= k.cost) G.buyMemory(k.id);
      note('FALL', `cycle ${meta.cycle}: +${gain} keys (${meta.keysTotal} total), memories: ${meta.memories.join(' ')}`);
      cycleStart = simT; fileAt = { 1: 0 };
      continue;
    }
    // Sleep through Odyssey 9's voyage as soon as we can (unless --awake).
    if (!opts.awake && G.canSleep()) {
      const from = J.state.voyageDay, days = C.voyage.days;
      const dur = C.voyage.sleepSeconds * (0.5 + 0.5 * (days - from) / days) + 2.2;   // the scene, as the UI plays it
      G.sleep();
      for (let t = 0; t < dur; t += DT) { simT += DT; G.tick(DT); }
      G.wake();
      note('SLEEP', `from day ${Math.floor(from)}, ${dur.toFixed(0)}s asleep`);
      continue;
    }
    const cps = P.cps(cycleT());
    clickAcc += cps * DT;
    while (clickAcc >= 1) { G.click(); clickAcc -= 1; }
    simT += DT;
    G.tick(DT);
    if (paleCatchAt !== null && G.rt.pale && at() >= paleCatchAt) { G.catchPale(false); paleCatchAt = null; }
    decideAcc += DT;
    if (decideAcc >= 1) { decideAcc = 0; decide(); }
  }

  console.log('\n' + '='.repeat(72));
  console.log(' ' + P.label);
  console.log('='.repeat(72));
  if (!opts.summary) for (const e of events) console.log(`  ${J.fmtClock(e.t).padStart(8)}  ${e.kind.padEnd(8)} ${e.text.padEnd(34)} ${('(' + J.fmtRate(e.sps) + '/s)').padStart(14)}`);
  const st = J.state.stats;
  console.log('-'.repeat(72));
  const fin = done();
  if (J.state.ending) cycles.push({ end: cycleT(), fileAt, keys: G.keysOnFold() });
  console.log(`  finished: ${fin ? 'ENDING reached' : 'timed out'} at ${J.fmtClock(at())}`);
  cycles.forEach((c, ci) => {
    const files = Object.keys(c.fileAt).map(Number).sort((a, b) => a - b);
    console.log(`  cycle ${ci + 1}: ` + files.map((f, i) => `${T.files[f].label} ${J.fmtClock(c.fileAt[f])}-${J.fmtClock(i + 1 < files.length ? c.fileAt[files[i + 1]] : c.end)}`).join(' | ') + `  (${c.keys} keys)`);
  });
  console.log(`  souls/sec ${J.fmt(G.sps())}  |  harvested ${J.fmt(st.soulsTotal)}  |  by hand ${(100 * st.soulsByHand / st.soulsTotal).toFixed(1)}%`);
  console.log(`  clicks ${st.clicks}  crits ${st.crits}  pale caught ${st.paleCaught}  achievements ${J.mods.achCount}/${C.achievements.length}  echoes ${J.fmt(st.echoesTotal)}`);
  const first = cycles[0] || { end: at(), fileAt };
  return { end: first.end, fileAt: first.fileAt, done: fin, cycles };
}

const args = process.argv.slice(2);
const runsArg = args.find((a) => a.startsWith('--runs='));
const runs = runsArg ? Math.max(1, Number(runsArg.split('=')[1]) || 1) : 1;
const cyclesArg = args.find((a) => a.startsWith('--cycles='));
const opts = { all: args.includes('--all'), awake: args.includes('--awake'), summary: args.includes('--summary') || runs > 1, cycles: cyclesArg ? Math.max(1, Number(cyclesArg.split('=')[1]) || 1) : 1 };
const which = args.filter((a) => !a.startsWith('--'));
const names = which.length ? which : Object.keys(PROFILES);
const results = {};
const clock = (sec) => { const m = Math.floor(sec / 60), s = Math.floor(sec % 60); return m + ':' + String(s).padStart(2, '0'); };
for (const n of names) {
  const all = [];
  for (let i = 0; i < runs; i++) all.push(run(n, opts));
  results[n] = all.reduce((a, r) => a + r.end, 0) / runs;
  if (runs > 1) {
    // average time each FILE starts, and the end
    const files = Object.keys(all[0].fileAt).map(Number).sort((a, b) => a - b);
    const avg = (f) => all.reduce((a, r) => a + (r.fileAt[f] || 0), 0) / runs;
    console.log(`\n  ${n.toUpperCase()} average of ${runs} runs:  ` + files.map((f) => `FILE 0${f} starts ${clock(avg(f))}`).join('  ') +
      `  END ${clock(results[n])}  (range ${clock(Math.min(...all.map((r) => r.end)))}-${clock(Math.max(...all.map((r) => r.end)))})`);
    if (opts.cycles > 1) {
      for (let c = 1; c < opts.cycles; c++) {
        const ends = all.map((r) => r.cycles[c] && r.cycles[c].end).filter(Boolean);
        if (ends.length) console.log(`     cycle ${c + 1} average: ${clock(ends.reduce((a, b) => a + b, 0) / ends.length)}  keys before it: ${all.map((r) => r.cycles[c - 1].keys).join('/')}`);
      }
    }
  }
}
if (results.active && results.idle) {
  console.log(`\n  idle / active time ratio: ${(results.idle / results.active).toFixed(2)}x\n`);
}
