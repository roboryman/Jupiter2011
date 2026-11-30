/* ============================================================================
 *  GAME LOGIC  (js/game.js)
 * ============================================================================
 *  Pure rules: production, buying, unlocking, achievements, pale souls.
 *  This file never touches the page (no DOM), so the pacing simulator in
 *  tools/simulate.js can run it in Node. The screen code (ui.js) listens to
 *  events emitted from here with J.on('event-name', fn).
 *
 *  Events emitted:
 *    harvest {value, crit}         a click landed
 *    gen-bought {id, n}            broods bought
 *    upgrade-bought id
 *    project-done id
 *    research-bought id
 *    achievement id
 *    story entry                   a log entry was added  ({k, t})
 *    card key                      show a full-screen caption card
 *    reveal {kind, id}             something new appeared
 *    file-change n                 the story moved to FILE n
 *    hunger-full
 *    pale-spawn pale | pale-caught info | pale-expire
 *    buff-end buff
 *    conquest id                   a world was subjugated
 *    forms                         the worn Forms changed
 *    voyage-arrived                Odyssey 9 reached Europa
 *    transmission {id, choice}     a transmission was answered
 *    boss-phase n | boss-done      THE LAST SHIP moved to phase n / was won (FILE 06)
 *    boss-seen id                  Case saw through a Form
 *    ending choice                 an ending was chosen ('take' | 'free')
 *    memory id                     a Memory was bought with keys
 *    fold gain                     the hive fell again (prestige); gain = keys earned
 *    hand-harvest {i, value, crit} a Hand harvested (i = which Hand)
 *    hand-grown n                  a Hand was grown (n = how many now)
 * ========================================================================== */

window.J = window.J || {};

(function () {
  const C = J.CONFIG;
  const T = J.TEXT;
  const G = (J.game = {});

  /* ------------------------------------------------------------ EVENT BUS */
  const listeners = {};
  J.on = function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); };
  J.emit = function (ev, data) { (listeners[ev] || []).forEach((fn) => fn(data)); };

  /* ---------------------------------------------------------------- CLOCK */
  // Swappable so the simulator can fake time.
  J.clock = {
    now: () => Date.now(),          // ms, used for hunger timing
    visible: true,                  // is the tab visible? (pale souls only spawn when it is)
    wallClock: () => new Date(),    // the player's real clock (for the 7:30 achievement)
  };

  /* -------------------------------------------------------------- LOOKUPS */
  G.gens = C.generators;
  G.gen = {};  C.generators.forEach((g, i) => { g.index = i; G.gen[g.id] = g; });
  G.upg = {};  C.upgrades.forEach((u) => (G.upg[u.id] = u));
  G.proj = {}; C.projects.forEach((p) => (G.proj[p.id] = p));
  G.res = {};  C.research.forEach((r) => (G.res[r.id] = r));
  G.ach = {};  C.achievements.forEach((a) => (G.ach[a.id] = a));
  G.tx = {};   C.transmissions.forEach((t) => (G.tx[t.id] = t));
  G.form = {}; C.forms.list.forEach((f) => (G.form[f.id] = f));
  G.conq = {}; C.conquest.forEach((c, i) => { c.index = i; G.conq[c.id] = c; });
  G.mem = {};  C.memories.forEach((k) => (G.mem[k.id] = k));
  // The "follow the creator" achievement only exists when a link is set.
  if (!(C.creator && C.creator.link)) C.achievements = C.achievements.filter((a) => !a.needsCreator);
  G.JOBS = ['harvest', 'swarm', 'listen'];

  // Runtime-only values (never saved).
  G.rt = {
    hunger: 0,          // current hunger meter (0 .. hungerMax)
    still: 0,           // current stillness meter (0 .. 1)
    asleep: false,      // the Kies are sleeping through Odyssey 9's voyage (v0.7)
    sleepFrom: 0,       // voyage day they fell asleep on
    hungerFull: false,
    lastClick: 0,       // ms timestamp
    chain: 0,           // clicks in the current unbroken chain
    pale: null,         // the active pale soul, if any
    paleSeq: 0,
    checkAcc: 0,        // time since the last unlock/achievement check
    handRate: 0,        // recent pressure per second from harvesting by hand (THE LAST SHIP)
    handAcc: 0,
    lastFeed: 0,        // ms timestamp of the last harvest by anyone (for Hunger)
    handFeed: 0,        // Hand harvests owed (fractional)
    handNext: 0,        // which Hand harvests next (for the animation)
    youAcc: 0,          // souls harvested by your hand since the last tick
    youRate: 0,         // recent souls per second from your own clicking
    quiet: 0,           // seconds since you last touched anything
  };

  G.has = { upgrades: new Set(), projects: new Set(), research: new Set(), transmissions: new Set(), took: new Set() };

  /* ===================================================================
   *  MODIFIERS — recalculated whenever something is bought.
   * =================================================================== */
  function applyEffect(m, e) {
    if ('genMult' in e) m.genMult[e.genMult] = (m.genMult[e.genMult] || 1) * e.x;
    else if ('fileMult' in e) m.fileMult[e.fileMult] = (m.fileMult[e.fileMult] || 1) * e.x;
    else if ('allGenMult' in e) m.allGen *= e.allGenMult;
    else if ('clickMult' in e) m.click *= e.clickMult;
    else if ('clickSps' in e) m.clickSps += e.clickSps;
    else if ('critChance' in e) m.critChance += e.critChance;
    else if ('critMult' in e) m.critMult += e.critMult;
    else if ('hungerMax' in e) m.hungerMax += e.hungerMax;
    else if ('stillMax' in e) m.stillMax += e.stillMax;
    else if ('formSlots' in e) m.formSlots += e.formSlots;
    else if ('bossResolve' in e) m.bossResolve *= e.bossResolve;
    else if ('handSpeed' in e) m.handSpeed *= e.handSpeed;
    else if ('handPower' in e) m.handPower *= e.handPower;
    else if ('globalMult' in e) m.global *= e.globalMult;
    else if ('echoMult' in e) m.echo *= e.echoMult;
    else if ('costMult' in e) m.cost *= e.costMult;
    else if ('paleInterval' in e) m.paleInterval *= e.paleInterval;
    else if ('paleLifetime' in e) m.paleLifetime *= e.paleLifetime;
    else if ('paleValue' in e) m.paleValue *= e.paleValue;
    else if ('paleAuto' in e) m.paleAuto = Math.max(m.paleAuto, e.paleAuto);
    else if ('worlds' in e) m.worlds += e.worlds;
    else if ('file' in e) m.file = Math.max(m.file, e.file);
    else if ('unlock' in e) m.unlocks[e.unlock] = true;
    else console.warn('[J] unknown effect', e);
  }

  G.recalc = function () {
    const s = J.state;
    G.has.upgrades = new Set(s.upgrades);
    G.has.projects = new Set(s.projects);
    G.has.research = new Set(s.research);
    G.has.transmissions = new Set(Object.keys(s.transmissions).filter((id) => G.tx[id]));
    G.has.took = new Set(C.conquest.slice(0, s.conquered).map((c) => c.id));

    const m = {
      genMult: {}, fileMult: {}, allGen: 1,
      click: 1, clickSps: 0,
      critChance: C.crit.chance, critMult: C.crit.mult,
      hungerMax: C.hunger.max, stillMax: C.stillness.maxBonus,
      global: 1, echo: 1, cost: 1,
      paleInterval: 1, paleLifetime: 1, paleValue: 1, paleAuto: 0,
      worlds: 0, file: 1, unlocks: {},
      formSlots: C.forms.slots, bossResolve: 1,
      handSpeed: 1, handPower: 1,
    };
    const apply = (list) => (list || []).forEach((e) => applyEffect(m, e));
    s.meta.memories.forEach((id) => G.mem[id] && apply(G.mem[id].effects));
    s.upgrades.forEach((id) => G.upg[id] && apply(G.upg[id].effects));
    s.projects.forEach((id) => G.proj[id] && apply(G.proj[id].effects));
    s.research.forEach((id) => G.res[id] && apply(G.res[id].effects));
    // answered transmissions: the chosen answer's effects
    for (const id of G.has.transmissions) {
      const t = G.tx[id], choice = s.transmissions[id];
      if (t.choices[choice]) apply(t.choices[choice]);
    }
    // worn Forms (FILE 05): only the ones you are wearing, up to your slots
    // A Form Case has seen through (THE LAST SHIP) gives nothing while worn.
    if (m.unlocks.forms) {
      s.forms.worn = s.forms.worn.filter((id) => G.form[id] && G.formUnlocked(G.form[id])).slice(0, m.formSlots);
      s.forms.worn.forEach((id) => { if (!G.isSeen(id)) apply(G.form[id].effects); });
    }
    // A gentler idle start: Stillness is worth more in some FILEs (config).
    m.stillMax += (C.stillness.fileBonus || {})[m.file] || 0;
    // Keys (prestige): every key you HOLD gives +keyBonus to soul and echo income.
    m.keyMult = 1 + s.meta.keys * C.prestige.keyBonus;
    m.echo *= m.keyMult;

    // Worlds: from projects (Velaan) plus every world taken with SUBJUGATE.
    m.worlds += s.conquered;
    // Each world has one job. Swarm and Listen are stored; the rest Harvest.
    const jobs = s.worldJobs;
    jobs.swarm = Math.max(0, Math.min(jobs.swarm | 0, m.worlds));
    jobs.listen = Math.max(0, Math.min(jobs.listen | 0, m.worlds - jobs.swarm));
    m.jobs = { swarm: jobs.swarm, listen: jobs.listen, harvest: m.worlds - jobs.swarm - jobs.listen };
    m.cost *= Math.pow(C.worlds.swarmDiscount, m.jobs.swarm);
    m.echo *= 1 + m.jobs.listen * C.worlds.listenBonus;

    m.achCount = Object.keys(s.achievements).filter((id) => G.ach[id]).length;
    // Achievements and Harvest worlds are additive bonuses, combined into one multiplier.
    m.bonusMult = (1 + m.achCount * C.achievementBonus) * (1 + m.jobs.harvest * C.worlds.harvestBonus) * m.keyMult;
    m.totalGlobal = m.global * m.bonusMult;

    // Per-brood output (before timed buffs like Frenzy).
    m.genEach = {}; m.genRate = {}; m.echoEach = {}; m.echoRate = {};
    let sps = 0, eps = 0, total = 0;
    G.gens.forEach((g) => {
      const n = s.gens[g.id] || 0;
      total += n;
      const mult = (m.genMult[g.id] || 1) * (m.fileMult[g.file] || 1) * m.allGen;
      m.genEach[g.id] = g.rate * mult * m.totalGlobal;
      m.genRate[g.id] = m.genEach[g.id] * n;
      sps += m.genRate[g.id];
      if (g.echo) {
        // Echoes only scale with echo multipliers, not brood multipliers,
        // so the research economy stays separate and easy to balance.
        m.echoEach[g.id] = g.echo * m.echo;
        m.echoRate[g.id] = m.echoEach[g.id] * n;
        eps += m.echoRate[g.id];
      }
    });
    m.baseSps = sps;
    m.eps = m.unlocks.echoes ? eps : 0;
    m.gensTotal = total;
    // THE LAST WORDS: nobody says anything new. Nothing is harvested any more.
    if (s.finale && s.finale.on) { m.baseSps = 0; m.eps = 0; }

    const oldFile = J.mods ? J.mods.file : m.file;
    J.mods = m;
    if (G.rt.hunger > m.hungerMax) G.rt.hunger = m.hungerMax;
    return oldFile !== m.file;
  };

  /* ===================================================================
   *  EFFECT DESCRIPTIONS — "Whispers x2", "All income x1.5", ...
   *  Generated from the numbers in config.js so the text always matches.
   * =================================================================== */
  const num = (x) => String(+x.toFixed(2));
  const pct = (x) => String(+(x * 100).toFixed(1)) + '%';
  function describeOne(e) {
    const gname = (id) => (T.generators[id] && (T.generators[id].plural || T.generators[id].name)) || id;
    if ('genMult' in e) return gname(e.genMult) + ' \u00d7' + num(e.x);
    if ('fileMult' in e) return 'FILE 0' + e.fileMult + ' broods \u00d7' + num(e.x);
    if ('allGenMult' in e) return 'All broods \u00d7' + num(e.allGenMult);
    if ('clickMult' in e) return 'Harvest \u00d7' + num(e.clickMult);
    if ('clickSps' in e) return 'Harvest +' + pct(e.clickSps) + ' of souls/sec';
    if ('critChance' in e) return '+' + pct(e.critChance) + ' critical chance';
    if ('critMult' in e) return 'Critical multiplier +' + num(e.critMult);
    if ('hungerMax' in e) return 'Hunger can reach +' + pct(e.hungerMax) + ' higher';
    if ('stillMax' in e) return 'Full Stillness +' + pct(e.stillMax) + ' more';
    if ('formSlots' in e) return 'Wear one more Form at once';
    if ('bossResolve' in e) return "Case's resolve \u00d7" + num(e.bossResolve);
    if ('handSpeed' in e) return 'Hands harvest \u00d7' + num(e.handSpeed) + ' as often';
    if ('handPower' in e) return 'Hand harvests \u00d7' + num(e.handPower);
    if ('globalMult' in e) return 'All income \u00d7' + num(e.globalMult);
    if ('echoMult' in e) return 'Echoes \u00d7' + num(e.echoMult);
    if ('costMult' in e) return 'Broods cost ' + pct(1 - e.costMult) + ' less';
    if ('paleInterval' in e) return 'Pale Souls appear ' + Math.round((1 / e.paleInterval - 1) * 100) + '% more often';
    if ('paleLifetime' in e) return 'Pale Souls stay \u00d7' + num(e.paleLifetime) + ' as long';
    if ('paleValue' in e) return 'Pale Soul gifts \u00d7' + num(e.paleValue);
    if ('paleAuto' in e) return 'Missed Pale Souls are caught anyway, at ' + pct(e.paleAuto) + ' value';
    if ('worlds' in e) return '+' + e.worlds + (e.worlds === 1 ? ' world' : ' worlds');
    return ''; // file / unlock: described by the text in content.js
  }
  /** Full effect line: automatic part, then any extra text from content.js. */
  G.describe = function (effects, extra) {
    const parts = (effects || []).map(describeOne).filter(Boolean);
    if (extra) parts.push(extra);
    return parts.join(', ');
  };

  /* ===================================================================
   *  INCOME
   * =================================================================== */
  function buffMult(type) {
    let x = 1;
    for (const b of J.state.buffs) if (b.type === type) x *= b.mult;
    return x;
  }

  /** Brood income multiplier from the Stillness meter. */
  G.stillMult = function () {
    return J.mods.unlocks.stillness ? 1 + G.rt.still * J.mods.stillMax : 1;
  };
  /** Souls per second right now (including Frenzy and Stillness). */
  G.sps = function () { return J.mods.baseSps * buffMult('frenzy') * G.stillMult(); };
  /** Echoes per second right now. */
  G.eps = function () { return J.mods.eps; };

  /** Value of one harvest before hunger, crits and Gorge. */
  G.clickBase = function () {
    const m = J.mods;
    return C.click.base * m.click * m.totalGlobal + G.sps() * m.clickSps;
  };
  /** Value of the next harvest including hunger and Gorge (not crits). */
  G.clickValue = function () {
    return G.clickBase() * (1 + G.rt.hunger) * buffMult('gorge');
  };

  G.gain = function (v) {
    const s = J.state;
    s.souls += v;
    s.stats.soulsTotal += v;
    s.stats.soulsAllTime += v;
  };

  G.gainEchoes = function (v) {
    J.state.echoes += v;
    J.state.stats.echoesTotal += v;
  };

  /* ===================================================================
   *  HARVEST (click)
   * =================================================================== */
  /** Every harvest (yours or a Hand's) feeds the Hunger meter. */
  function feedHunger(n) {
    const rt = G.rt, m = J.mods, st = J.state.stats;
    rt.hunger = Math.min(m.hungerMax, rt.hunger + C.hunger.perHarvest * (n || 1));
    rt.lastFeed = J.clock.now();
    if (!rt.hungerFull && rt.hunger >= m.hungerMax - 1e-9) {
      rt.hungerFull = true;
      st.hungerMaxed++;
      G.story('hunger_full');
      J.emit('hunger-full');
    }
  }
  /** You did something: resets the "touch nothing" timer. */
  function touch() { G.rt.quiet = 0; }

  G.click = function () {
    if (G.rt.asleep || J.state.finale.on) return null;
    const s = J.state, m = J.mods, rt = G.rt, st = s.stats;
    const now = J.clock.now();
    touch();
    feedHunger(1);
    rt.lastClick = now;
    rt.chain++;
    if (rt.chain > st.bestChain) st.bestChain = rt.chain;

    let value = G.clickValue();
    const crit = Math.random() < m.critChance;
    if (crit) {
      value *= m.critMult;
      st.crits++;
      if (st.crits === 1) G.story('first_crit');
    }
    G.gain(value);
    st.soulsByHand += value;
    st.clicks++;
    rt.youAcc += value;
    if (G.bossActive()) handPressure(value);
    if (st.clicks === 1) G.story('first_soul');

    J.emit('harvest', { value, crit });
    return { value, crit };
  };

  /* ===================================================================
   *  TICK — called with real elapsed seconds.
   * =================================================================== */
  G.tick = function (dt) {
    if (!(dt > 0)) return;
    const s = J.state;
    if (G.rt.asleep) { s.stats.timePlayed += dt; return; } // the hive sleeps: nothing is harvested
    stillTick(dt);
    voyageTick(dt);

    // Production is constant between buff expiries, so split the time at
    // each expiry and pay each slice at the right rate. This keeps long
    // background catch-ups exact.
    let left = dt;
    let guard = 0;
    while (left > 1e-9 && guard++ < 100) {
      let step = left;
      for (const b of s.buffs) step = Math.min(step, Math.max(b.remaining, 0));
      produce(step);
      for (const b of s.buffs) b.remaining -= step;
      if (s.buffs.some((b) => b.remaining <= 1e-9)) {
        const ended = s.buffs.filter((b) => b.remaining <= 1e-9);
        s.buffs = s.buffs.filter((b) => b.remaining > 1e-9);
        ended.forEach((b) => J.emit('buff-end', b));
      }
      left -= step;
    }

    s.stats.timePlayed += dt;
    handTick(dt);
    hungerTick(dt);
    paleTick(dt);
    if (G.bossActive()) bossTick(dt);
    // recent souls per second from your own clicking (for the "per second" readout)
    const rt = G.rt, k = Math.min(1, dt / 3);
    rt.youRate += (rt.youAcc / dt - rt.youRate) * k;
    rt.youAcc = 0;
    if (rt.youRate < 1e-9 * Math.max(1, G.sps())) rt.youRate = 0;
    rt.quiet += dt;
    if (rt.quiet > (s.stats.quietBest || 0)) s.stats.quietBest = rt.quiet;

    // Unlocks and achievements don't need checking 10x a second.
    G.rt.checkAcc += dt;
    if (G.rt.checkAcc >= 0.25) {
      G.rt.checkAcc = 0;
      G.check();
    }

    // Safety: never let a bad number poison the save.
    s.souls = safeNum(s.souls);
    s.echoes = safeNum(s.echoes);
  };

  function produce(step) {
    const sps = G.sps();
    if (sps > 0) G.gain(sps * step);
    const eps = G.eps();
    if (eps > 0) G.gainEchoes(eps * step);
    if (G.bossActive()) bossDamage(G.bossPassive() * step);
  }

  function safeNum(x) {
    if (Number.isNaN(x)) return 0;
    if (x === Infinity) return Number.MAX_VALUE;
    return x;
  }

  function stillTick(dt) {
    const rt = G.rt;
    if (!J.mods.unlocks.stillness) return;
    const idle = (J.clock.now() - rt.lastClick) / 1000;
    if (idle > C.stillness.delay) rt.still = Math.min(1, rt.still + dt / C.stillness.fillSeconds);
    else rt.still = Math.max(0, rt.still - dt / C.stillness.drainSeconds);
    if (rt.still >= 1) G.story('still_full');
  }

  // Hunger always drains a little; after a pause with no harvest at all it
  // drains much faster. Harvests (yours and the Hands') fill it back up.
  function hungerTick(dt) {
    const rt = G.rt, now = J.clock.now();
    if ((now - rt.lastClick) / 1000 > C.hunger.decayDelay) rt.chain = 0;
    if (rt.hunger <= 0) return;
    let drain = C.hunger.drainPerSec;
    if ((now - rt.lastFeed) / 1000 > C.hunger.decayDelay) drain += C.hunger.decayPerSec;
    rt.hunger = Math.max(0, rt.hunger - drain * dt);
    if (rt.hunger < J.mods.hungerMax * 0.5) rt.hungerFull = false;
  }

  /* ===================================================================
   *  HANDS — auto-harvesters. Each Hand harvests every handInterval()
   *  seconds for C.hands.power of one of your harvests.
   * =================================================================== */
  G.handsOpen = function () { return !!J.mods.unlocks.hands; };
  G.handCost = function () { return C.hands.cost * Math.pow(C.hands.growth, J.state.hands); };
  G.handInterval = function () { return C.hands.interval / J.mods.handSpeed; };
  /** Hand harvests per second, all Hands together. */
  G.handRate = function () { return G.handsOpen() ? J.state.hands / G.handInterval() : 0; };
  /** One Hand harvest, before crits. */
  G.handValue = function () { return G.clickValue() * C.hands.power * J.mods.handPower; };
  /** Souls per second from Hands (crits averaged in). */
  G.handSps = function () {
    const m = J.mods;
    return G.handRate() * G.handValue() * (1 + m.critChance * (m.critMult - 1));
  };
  /** Souls per second from your own clicking, lately. */
  G.youSps = function () { return G.rt.youRate; };
  /** Everything: broods + Hands + your clicking. */
  G.totalSps = function () { return G.sps() + G.handSps() + G.youSps(); };
  G.buyHand = function () {
    const s = J.state;
    if (!G.handsOpen() || s.hands >= C.hands.max) return false;
    const cost = G.handCost();
    if (!G.canAfford({ souls: cost })) return false;
    pay({ souls: cost });
    s.hands++;
    touch();
    G.recalc();
    J.emit('hand-grown', s.hands);
    G.check();
    return true;
  };
  function handTick(dt) {
    if (J.state.finale.on) return;
    const rate = G.handRate();
    if (!(rate > 0)) return;
    const s = J.state, st = s.stats, rt = G.rt, m = J.mods;
    rt.handFeed += dt * rate;
    const n = Math.floor(rt.handFeed);
    if (n <= 0) return;
    rt.handFeed -= n;
    if (n <= 20) {
      for (let i = 0; i < n; i++) {
        let v = G.handValue();
        const crit = Math.random() < m.critChance;
        if (crit) { v *= m.critMult; st.crits++; }
        G.gain(v);
        st.soulsByHands = (st.soulsByHands || 0) + v;
        st.handHarvests = (st.handHarvests || 0) + 1;
        feedHunger(1);
        if (G.bossActive()) handPressure(v);
        J.emit('hand-harvest', { i: rt.handNext, value: v, crit });
        rt.handNext = (rt.handNext + 1) % Math.max(1, s.hands);
      }
    } else {
      // a long catch-up: pay the average instead of rolling every crit
      const v = G.handValue() * (1 + m.critChance * (m.critMult - 1)) * n;
      G.gain(v);
      st.soulsByHands = (st.soulsByHands || 0) + v;
      st.handHarvests = (st.handHarvests || 0) + n;
      feedHunger(n);
      if (G.bossActive()) handPressure(v);
    }
  }

  /* ===================================================================
   *  PALE SOULS
   * =================================================================== */
  function nextPaleInterval() {
    const p = C.pale;
    return (p.minInterval + Math.random() * (p.maxInterval - p.minInterval)) * J.mods.paleInterval;
  }

  function paleTick(dt) {
    const s = J.state, rt = G.rt;
    if (s.pale.timer < 0) {
      s.pale.timer = s.stats.timePlayed < C.pale.firstDelay
        ? C.pale.firstDelay - s.stats.timePlayed
        : nextPaleInterval();
    }
    if (rt.pale) {
      rt.pale.life -= dt;
      if (rt.pale.life <= 0) {
        if (J.mods.paleAuto > 0) {
          G.catchPale(true);
        } else {
          s.stats.paleMissed++;
          rt.pale = null;
          s.pale.timer = nextPaleInterval();
          J.emit('pale-expire');
        }
      }
      return;
    }
    if (!J.clock.visible || s.finale.on) return;      // only spawn while someone can see it (and never at the very end)
    s.pale.timer -= dt;
    if (s.pale.timer <= 0) G.spawnPale();
  }

  G.spawnPale = function () {
    const life = C.pale.lifetime * J.mods.paleLifetime;
    G.rt.pale = {
      id: ++G.rt.paleSeq,
      life, maxLife: life,
      x: 0.15 + Math.random() * 0.7,   // position as a fraction of the screen
      y: 0.18 + Math.random() * 0.6,
    };
    J.emit('pale-spawn', G.rt.pale);
  };

  /** Catch the active pale soul. `auto` = caught by Patient Mouths. */
  G.catchPale = function (auto) {
    const s = J.state, rt = G.rt, m = J.mods;
    if (!rt.pale) return null;
    const pale = rt.pale;
    const scale = (auto ? m.paleAuto : 1) * m.paleValue;
    const R = C.pale.rewards;

    // Weighted random pick. Echo gifts only once echoes exist.
    const pool = Object.keys(R).filter((k) => k !== 'echo' || m.unlocks.echoes);
    let roll = Math.random() * pool.reduce((a, k) => a + R[k].weight, 0);
    let type = pool[0];
    for (const k of pool) { roll -= R[k].weight; if (roll <= 0) { type = k; break; } }

    const info = { type, auto, x: pale.x, y: pale.y };
    if (type === 'glut') {
      info.n = Math.max(G.sps() * R.glut.seconds, G.clickBase() * R.glut.clicks) * scale;
      G.gain(info.n);
      if (G.bossActive()) handPressure(info.n);
    } else if (type === 'echo') {
      info.n = Math.max(G.eps() * R.echo.seconds, R.echo.minimum) * scale;
      G.gainEchoes(info.n);
    } else {
      // frenzy / gorge: a timed buff. A second one of the same kind refreshes the timer.
      const secs = R[type].seconds * scale;
      info.mult = R[type].mult; info.seconds = secs;
      const existing = s.buffs.find((b) => b.type === type);
      if (existing) existing.remaining = Math.max(existing.remaining, secs);
      else s.buffs.push({ type, mult: R[type].mult, remaining: secs, total: secs });
    }

    s.stats.paleCaught++;
    if (s.stats.paleCaught === 1) G.story('first_pale');
    rt.pale = null;
    s.pale.timer = nextPaleInterval();
    J.emit('pale-caught', info);
    return info;
  };

  /* ===================================================================
   *  BUYING
   * =================================================================== */
  G.owned = function (id) { return J.state.gens[id] || 0; };

  /** Price of buying `n` of a brood, given you already own `owned`. */
  G.genCost = function (g, n, owned) {
    if (owned === undefined) owned = G.owned(g.id);
    const r = g.growth || C.broodGrowth;
    const first = g.cost * J.mods.cost * Math.pow(r, owned);
    if (n === 1) return first;
    return first * (Math.pow(r, n) - 1) / (r - 1);
  };

  /** How many of a brood you can afford right now (0 if none). */
  G.maxAffordable = function (g) {
    const r = g.growth || C.broodGrowth;
    const first = G.genCost(g, 1);
    const souls = J.state.souls;
    if (souls < first) return 0;
    return Math.max(1, Math.floor(Math.log(souls * (r - 1) / first + 1) / Math.log(r)));
  };

  /** Resolve the buy amount setting into a concrete count for one brood. */
  G.buyCount = function (g, amount) {
    if (amount === 'max') return Math.max(1, G.maxAffordable(g));
    return amount;
  };

  function canPay(amount, have) {
    return have >= amount * (1 - 1e-12) - 1e-9;   // tiny tolerance for float rounding
  }

  G.genAvailable = function (g) { return !!J.state.seen[g.id]; };

  G.buyGen = function (id, amount) {
    const s = J.state, g = G.gen[id];
    if (!g || !G.genAvailable(g)) return 0;
    const n = G.buyCount(g, amount || 1);
    const cost = G.genCost(g, n);
    if (!canPay(cost, s.souls)) return 0;
    touch();
    const before = G.owned(id);
    s.souls = Math.max(0, s.souls - cost);
    s.gens[id] = before + n;
    if (before === 0) G.story('gen_' + id);
    G.recalc();
    J.emit('gen-bought', { id, n });
    G.check();
    return n;
  };

  G.canAfford = function (cost) {
    const s = J.state;
    if (s.finale && s.finale.on) return false;          // THE LAST WORDS: nothing more to buy
    return canPay(cost.souls || 0, s.souls) && canPay(cost.echoes || 0, s.echoes);
  };
  function pay(cost) {
    const s = J.state;
    s.souls = Math.max(0, s.souls - (cost.souls || 0));
    s.echoes = Math.max(0, s.echoes - (cost.echoes || 0));
  }

  // ---- upgrades
  G.upgradeAvailable = function (u) { return !!J.state.seen[u.id] && !G.has.upgrades.has(u.id); };
  G.buyUpgrade = function (id) {
    const u = G.upg[id];
    if (!u || !G.upgradeAvailable(u) || !G.canAfford({ souls: u.cost })) return false;
    touch();
    pay({ souls: u.cost });
    J.state.upgrades.push(id);
    G.recalc();
    J.emit('upgrade-bought', id);
    G.check();
    return true;
  };

  // ---- projects
  G.projectAvailable = function (p) { return !!J.state.seen[p.id] && !G.has.projects.has(p.id); };
  G.buyProject = function (id) {
    const p = G.proj[id];
    if (!p || !G.projectAvailable(p) || !G.canAfford(p.cost)) return false;
    touch();
    pay(p.cost);
    J.state.projects.push(id);
    const fileChanged = G.recalc();
    if (fileChanged) J.state.fileTimes[J.mods.file] = J.state.stats.timePlayed;
    G.log('proj:' + id);
    J.emit('project-done', id);
    if (PROJECT_HOOKS[id]) PROJECT_HOOKS[id]();
    if (fileChanged) J.emit('file-change', J.mods.file);
    G.check();
    return true;
  };

  // Special story moments attached to particular projects.
  const PROJECT_HOOKS = {
    p_consume()    { G.card('velaan'); },
    p_listen()     { G.story('lattice_open'); },
    p_lifesign()   { J.state.voyageDay = 0; G.card('launch'); G.story('map_open'); },
    p_steer()      { G.story('sleep_open'); },
    p_call()       { G.card('endv1'); G.card('file03'); },
    p_730()        { G.card('call730'); },
    p_case()       { G.card('gun'); },
    p_fall()       { G.card('fall'); G.card('file04'); },
    p_trace()      { G.card('resist'); },
    p_humanspace() { G.card('endf4'); },
    p_forms()      { G.story('forms_open'); if (!J.state.forms.worn.length) G.wearForm('velaani'); },
    p_reach()      { G.card('endf5'); },
    p_recast()     { G.card('jars'); },
    p_unreached()  { G.story('galaxy_open'); },
    p_home()       { G.card('home'); },
    p_confront()   { G.card('confront'); startBoss(); },
  };

  /* ---------------------------------------------------------- VOYAGE (FILE 02) */
  // Odyssey 9 is on a fixed transfer orbit: C.voyage.days days from the launch
  // date to Europa. Production does not change that. While the Kies are awake
  // the calendar runs at C.voyage.awakeDaysPerSec; once they can sleep, SLEEP
  // skips the rest of the trip (the UI plays the sleep scene first).
  const DAY_MS = 86400000;
  /** Odyssey 9's journey: { active, progress 0..1, day, daysLeft, date, secondsLeft, canSleep }. */
  G.voyage = function () {
    const s = J.state, m = J.mods, days = C.voyage.days;
    if (!m.unlocks.voyage) return { active: false, progress: 0, day: 0, daysLeft: days, secondsLeft: 0, canSleep: false };
    const day = m.file >= 3 ? days : Math.max(0, Math.min(days, s.voyageDay || 0));
    const left = days - day;
    return {
      active: true,
      progress: day / days,
      day,
      daysLeft: left,
      date: G.voyageDate(day),
      secondsLeft: left / C.voyage.awakeDaysPerSec,
      canSleep: G.canSleep(),
    };
  };
  /** The calendar date (a Date, UTC) on day `d` of the voyage. */
  G.voyageDate = function (d) { return new Date(C.voyage.launch + Math.floor(d) * DAY_MS); };
  /** Can the Kies sleep until Odyssey 9 arrives right now? */
  G.canSleep = function () {
    const s = J.state, m = J.mods;
    return !!(m.unlocks.voyage && m.unlocks.sleep && m.file === 2 && !G.rt.asleep &&
      (s.voyageDay || 0) < C.voyage.days);
  };
  function voyageTick(dt) {
    const s = J.state, m = J.mods;
    if (!m.unlocks.voyage || m.file !== 2 || G.rt.asleep) return;
    if ((s.voyageDay || 0) >= C.voyage.days) return;
    s.voyageDay = Math.min(C.voyage.days, (s.voyageDay || 0) + dt * C.voyage.awakeDaysPerSec);
    if (s.voyageDay >= C.voyage.days && !s.stats.slept) s.stats.stayedAwake = 1;
  }
  /**
   * Fall asleep. Nothing is harvested until G.wake(). The UI plays the sleep
   * scene in between; without a UI (tests, simulator) call G.wake() straight after.
   */
  G.sleep = function () {
    if (!G.canSleep()) return false;
    G.rt.asleep = true;
    G.rt.sleepFrom = J.state.voyageDay || 0;
    J.emit('sleep-start', { from: G.rt.sleepFrom, to: C.voyage.days });
    return true;
  };
  /** Wake up: Odyssey 9 is here, and the hive wakes starving and perfectly still. */
  G.wake = function () {
    if (!G.rt.asleep) return false;
    const s = J.state, rt = G.rt, now = J.clock.now();
    rt.asleep = false;
    s.voyageDay = C.voyage.days;
    s.stats.slept = (s.stats.slept || 0) + 1;
    rt.hunger = J.mods.hungerMax; rt.lastFeed = now + C.voyage.wakeGrace * 1000;
    rt.still = 1;
    rt.lastClick = now - (C.stillness.delay + 1) * 1000;
    G.story('voyage_wake');
    J.emit('sleep-end');
    G.check();
    return true;
  };

  /* ------------------------------------------------------------ FORMS (FILE 05) */
  G.formUnlocked = function (f) { return G.met(f.from); };
  G.formsOpen = function () { return !!J.mods.unlocks.forms; };
  /** Put a Form on (or take it off). If all slots are full, the oldest comes off. */
  G.wearForm = function (id) {
    const s = J.state, f = G.form[id];
    if (!f || !G.formsOpen() || !G.formUnlocked(f)) return false;
    const worn = s.forms.worn;
    const i = worn.indexOf(id);
    if (i >= 0) worn.splice(i, 1);
    else {
      worn.push(id);
      while (worn.length > J.mods.formSlots) worn.shift();
      if (s.forms.tried[id] === undefined) s.forms.tried[id] = s.stats.timePlayed;
      if (id === 'case') G.story('case_worn');
    }
    touch();
    G.recalc();
    J.emit('forms');
    G.check();
    return true;
  };

  /* ============================================== THE LAST SHIP (FILE 06)
   *  Three phases. Pressure wears down Case's resolve; nothing is timed and
   *  the fight cannot be lost. At the start of each phase Case sees through
   *  the Form you wore longest in the phase before.
   * =================================================================== */
  G.bossActive = function () { const b = J.state.boss; return b.phase >= 0 && !b.done; };
  G.bossPhase = function () { return G.bossActive() ? C.boss.phases[J.state.boss.phase] : null; };
  /** Is this Form being seen through by Case right now? */
  G.isSeen = function (id) { const b = J.state.boss; return b.phase >= 0 && !b.done && b.seen === id; };
  /** Resolve (health) of the current phase. */
  G.bossResolve = function () { const p = G.bossPhase(); return p ? p.resolve * J.mods.bossResolve : 0; };
  /** Multiplier on pressure from the Forms you wear (seen / weak / neither). */
  G.formPressure = function () {
    const p = G.bossPhase();
    if (!p) return 1;
    let x = 1;
    for (const id of J.state.forms.worn) {
      if (G.isSeen(id)) x *= C.boss.seenMult;
      else if (id === p.weak) x *= C.boss.weakMult;
    }
    return x;
  };
  /** Pressure per second from broods and echoes (harvesting by hand comes on top). */
  G.bossPassive = function () {
    const p = G.bossPhase();
    if (!p) return 0;
    return (G.sps() * p.broods + G.eps() * p.echoes) * G.formPressure();
  };
  /** Pressure per second including your recent harvesting. */
  G.bossPressure = function () {
    const p = G.bossPhase();
    return G.bossPassive() + (p && p.hand ? G.rt.handRate : 0);
  };

  function handPressure(value) {
    const p = G.bossPhase();
    if (!p || !p.hand) return;
    const x = value * p.hand * G.formPressure();
    G.rt.handAcc += x;
    bossDamage(x);
  }

  function bossTick(dt) {
    const b = J.state.boss, rt = G.rt;
    for (const id of J.state.forms.worn) b.wornTime[id] = (b.wornTime[id] || 0) + dt;
    // smooth estimate of hand pressure per second (for the readout)
    const k = Math.min(1, dt / 4);
    rt.handRate += (rt.handAcc / dt - rt.handRate) * k;
    rt.handAcc = 0;
  }

  function logSeen() {
    const id = J.state.boss.seen;
    if (id) { G.log('seen:' + id); J.emit('boss-seen', id); }
  }

  function startBoss() {
    const s = J.state;
    // Case never sees through his own face.
    s.boss = { phase: 0, dmg: 0, seen: s.forms.worn.find((id) => id !== 'case') || null, wornTime: {}, done: false, mids: {} };
    G.rt.handRate = 0; G.rt.handAcc = 0;
    G.recalc();
    G.story('boss_1');
    logSeen();
    J.emit('boss-phase', 0);
  }

  function bossDamage(x) {
    const b = J.state.boss;
    if (!(x > 0) || !G.bossActive()) return;
    b.dmg += x;
    const resolve = G.bossResolve();
    if (!b.mids[b.phase] && b.dmg >= resolve / 2) { b.mids[b.phase] = true; G.story('boss_' + (b.phase + 1) + '_mid'); }
    if (b.dmg >= resolve) nextPhase();
  }

  function nextPhase() {
    const s = J.state, b = s.boss;
    G.story('boss_' + (b.phase + 1) + '_end');
    if (!s.forms.worn.length) s.stats.bareFace = 1;
    G.rt.handRate = 0; G.rt.handAcc = 0;
    if (b.phase + 1 >= C.boss.phases.length) {
      b.done = true; b.seen = null; b.dmg = 0;
      G.recalc();
      G.card('lastship');
      J.emit('boss-done');
      return;
    }
    // Case learns the face you wore longest.
    let best = null, bestT = 0;
    for (const id in b.wornTime) if (id !== 'case' && b.wornTime[id] > bestT) { bestT = b.wornTime[id]; best = id; }
    b.phase++; b.dmg = 0; b.wornTime = {}; b.seen = best;
    G.recalc();
    G.story('boss_' + (b.phase + 1));
    if (C.boss.phases[b.phase].id === 'gun') G.card('gun6');
    logSeen();
    J.emit('boss-phase', b.phase);
  }

  /* ----------------------------------------------------------- THE ENDING */
  G.endingReady = function () { return J.state.boss.done && !J.state.ending; };
  G.chooseEnding = function (choice) {
    const s = J.state, meta = s.meta;
    if (!G.endingReady() || (choice !== 'take' && choice !== 'free')) return false;
    s.ending = choice;
    meta.endings[choice] = (meta.endings[choice] || 0) + 1;
    if (!meta.bestTime || s.stats.timePlayed < meta.bestTime) meta.bestTime = s.stats.timePlayed;
    G.recalc();
    meta.reports.push(G.makeReport());
    while (meta.reports.length > 10) meta.reports.shift();
    G.story('end_' + choice);
    G.card('end_' + choice);
    G.card('epilogue');
    G.story('end_v4');
    J.emit('ending', choice);
    G.check();
    return true;
  };

  /* ===================================================================
   *  THE LAST WORDS (after the 'take' ending) — give every voice back.
   *  Income stops. Each step returns one brood (newest first), then the
   *  Hands, then the Living Key (Mateo, last of all), then the eye closes.
   *  Souls fall by the same number of orders of magnitude at every step,
   *  and reach exactly nothing on the last one. Keys are worked out from
   *  souls harvested, so giving them back costs no keys.
   * =================================================================== */
  G.finaleOpen = function () { return J.state.ending === 'take'; };

  G.startFinale = function () {
    const s = J.state;
    if (!G.finaleOpen() || s.finale.on) return false;
    const gens = G.gens.filter((g) => G.owned(g.id) > 0 && g.id !== 'key')
      .sort((a, b) => (b.file - a.file) || (b.index - a.index)).map((g) => g.id);
    const steps = gens.concat(s.hands > 0 ? ['hands'] : [], G.owned('key') > 0 ? ['key'] : [], ['eye']);
    s.finale = { on: true, steps, done: 0, start: Math.max(10, s.souls), finished: false };
    s.buffs = [];
    if (G.rt.pale) { G.rt.pale = null; J.emit('pale-expire'); }
    G.recalc();
    G.story('finale_start');
    J.emit('finale');
    return true;
  };

  /** The next thing to give back ('eye' last), or null when it is over. */
  G.finaleNext = function () {
    const f = J.state.finale;
    return f.on && !f.finished ? f.steps[f.done] : null;
  };

  G.finaleStep = function () {
    const s = J.state, f = s.finale, id = G.finaleNext();
    if (!id) return null;
    if (id === 'hands') s.hands = 0;
    else if (id !== 'eye') s.gens[id] = 0;
    f.done++;
    const left = f.steps.length - f.done;
    s.souls = left > 0 ? Math.pow(f.start, left / f.steps.length) : 0;
    G.recalc();
    G.log('finale:' + id);
    if (!left) { f.finished = true; G.card('finale'); }
    J.emit('finale-step', id);
    G.check();
    return id;
  };

  /* ========================================== THE REPORT (end of a version)
   *  Time spent in each FILE, and a few of your choices.
   * =================================================================== */
  G.makeReport = function () {
    const s = J.state, st = s.stats, ft = s.fileTimes, end = st.timePlayed;
    const files = {};
    for (let f = 1; f <= 6; f++) {
      if (ft[f] === undefined) continue;
      let next = end;
      for (let g = f + 1; g <= 6; g++) if (ft[g] !== undefined) { next = ft[g]; break; }
      files[f] = Math.max(0, next - ft[f]);
    }
    return {
      v: s.meta.cycle, ending: s.ending, total: end, files,
      tx: G.has.transmissions.size, worlds: J.mods.worlds, voices: G.voices(),
      faces: Object.keys(s.forms.tried).length, clicks: st.clicks, pale: st.paleCaught, keys: G.keysOnFold(),
    };
  };
  /** Your best times over every report (optionally leaving one out). */
  G.bestTimes = function (except) {
    const best = { total: 0, files: {} };
    J.state.meta.reports.forEach((r) => {
      if (r === except) return;
      if (r.total && (!best.total || r.total < best.total)) best.total = r.total;
      for (const f in r.files) if (r.files[f] > 0 && (!best.files[f] || r.files[f] < best.files[f])) best.files[f] = r.files[f];
    });
    return best;
  };

  /* ===================================================== KEYS (prestige)
   *  FALL AGAIN: fold the hive into a seed, start the story over, keep keys.
   * =================================================================== */
  G.keysOpen = function () { const s = J.state; return !!s.ending || s.meta.keysTotal > 0 || s.meta.folds > 0; };
  G.canFold = function () { return !!J.state.ending; };
  /** Keys you would get by falling again right now. */
  G.keysOnFold = function () {
    const P = C.prestige;
    return Math.floor(P.keyScale * Math.pow(J.state.stats.soulsTotal / P.keyUnit, P.keyPower) + 1e-9);
  };
  /** Souls harvested this cycle at which the next key is earned. */
  G.nextKeyAt = function () {
    const P = C.prestige;
    return P.keyUnit * Math.pow((G.keysOnFold() + 1) / P.keyScale, 1 / P.keyPower);
  };
  G.fold = function () {
    if (!G.canFold()) return 0;
    const s = J.state, meta = s.meta, gain = G.keysOnFold();
    const rec = G.compileRecording();
    meta.recordings.push({ v: meta.cycle, ending: s.ending, time: s.stats.timePlayed, voices: G.voices(), lines: rec.lines, length: rec.length });
    while (meta.recordings.length > C.prestige.keepRecordings) meta.recordings.shift();
    const rep = meta.reports[meta.reports.length - 1];
    if (rep && rep.v === meta.cycle) rep.keys = gain;
    meta.keys += gain; meta.keysTotal += gain; meta.folds++; meta.cycle++; meta.lastGain = gain;
    const ns = J.newState();
    ns.settings = s.settings;
    ns.achievements = s.achievements;
    ns.meta = meta;
    ns.stats.soulsAllTime = s.stats.soulsAllTime;
    G.init(ns);
    G.card('fold');
    if (meta.memories.some((id) => G.mem[id] && G.mem[id].special === 'skip')) skipFile1();
    G.beginStory();
    J.emit('fold', gain);
    return gain;
  };
  /** "Start at the Ice": FILE 01 done, Velaan taken, the seed falling. */
  function skipFile1() {
    const s = J.state, K = C.skip;
    C.projects.filter((p) => p.file === 1).forEach((p) => { if (!s.projects.includes(p.id)) s.projects.push(p.id); });
    Object.assign(s.gens, K.gens);
    G.gens.forEach((g) => { if (s.gens[g.id]) s.seen[g.id] = true; });
    s.hands = Math.max(s.hands, K.hands);
    s.fileTimes = { 2: s.stats.timePlayed };
    s.souls = K.souls;
    s.stats.soulsTotal = Math.max(s.stats.soulsTotal, C.projects.filter((p) => p.file === 1).reduce((a, p) => a + (p.cost.souls || 0), 0));
    T.milestones.forEach((ms) => { if (ms.soulsTotal <= s.stats.soulsTotal) s.storyFlags[ms.k] = true; });
    G.recalc();
    C.upgrades.forEach((u) => {
      const gens = u.req && u.req.gen ? Object.keys(u.req.gen) : null;
      if (gens && gens.every((id) => G.gen[id].file === 1) && G.met(u.req)) s.upgrades.push(u.id);
    });
    G.recalc();
    G.check();
  }
  G.buyMemory = function (id) {
    const k = G.mem[id], meta = J.state.meta;
    if (!k || meta.memories.includes(id) || meta.keys < k.cost) return false;
    touch();
    meta.keys -= k.cost;
    meta.memories.push(id);
    G.recalc();
    J.emit('memory', id);
    G.check();
    return true;
  };

  /* ================================================ VOICES (the map's choir) */
  G.worldVoices = function (id) { return id === 'velaan' ? T.velaanVoices : (T.conquest[id] && T.conquest[id].voices) || 0; };
  /** Every voice the hive has taken: Velaan plus every world subjugated. */
  G.voices = function () {
    let n = G.has.projects.has('p_consume') ? T.velaanVoices : 0;
    for (const id of G.has.took) n += G.worldVoices(id);
    return n;
  };
  G.voicesText = function (n) {
    if (!n) return T.map.noVoices;
    if (n === 1) return T.map.oneVoice;
    return J.tpl(T.map.voices, { n: J.fmt(n) });
  };

  /* ================================================= YOUR RECORDING
   *  The black box of your own playthrough, compiled from the Archive.
   *  Returns { lines: [{ t, real, who, text }], length } where t is the
   *  playback time (seconds) and real the time played when it happened.
   * =================================================================== */
  const FILE_PROJECT = { p_seed: 2, p_call: 3, p_fall: 4, p_humanspace: 5, p_reach: 6 };
  const KEEP_WORLDS = new Set(['earth', 'titan', 'alphacenA', 'alphacenB', 'hyades', 'orion', 'core', 'farside', 'andromeda']);
  G.compileRecording = function () {
    const s = J.state, R = T.recording, W = R.who;
    let out = [];
    const add = (t, who, text, kind) => out.push({ real: t, who: who ? (W[who] || who) : '', text, kind: kind || '' });
    add(0, 'nexus', R.start);
    for (const e of s.archive) {
      const k = e.k;
      if (k.startsWith('proj:')) {
        const id = k.slice(5);
        if (R.moments[k]) add(e.t, R.moments[k][0], R.moments[k][1]);
        if (FILE_PROJECT[id]) add(e.t, '', J.tpl(R.file, { n: FILE_PROJECT[id], name: T.files[FILE_PROJECT[id]].name }), 'file');
      } else if (k.startsWith('tx:')) {
        const [, id, ch] = k.split(':'), tt = T.transmissions[id];
        if (tt && tt[ch]) add(e.t, 'us', J.tpl(R.answer, { label: tt[ch].label, from: tt.from.toLowerCase() }), 'tx');
      } else if (k.startsWith('conq:')) {
        const id = k.slice(5), tc = T.conquest[id];
        if (tc) add(e.t, 'ship', J.tpl(R.world, { name: tc.name.toUpperCase(), voices: G.voicesText(tc.voices).toUpperCase() }), KEEP_WORLDS.has(id) ? 'world!' : 'world');
      } else if (/^boss_\d$/.test(k)) {
        const n = Number(k.slice(5)), ph = C.boss.phases[n - 1];
        if (ph) add(e.t, '', J.tpl(R.phase, { n, name: T.boss.phases[ph.id].name }), 'file');
      } else if (k === 'end_take' || k === 'end_free') {
        R.ending[k.slice(4)].forEach(([w, x]) => add(e.t, w, x));
      } else if (R.moments[k]) add(e.t, R.moments[k][0], R.moments[k][1]);
    }
    for (const id in s.forms.tried) {
      const t = s.forms.tried[id];
      if (typeof t === 'number' && t >= 0 && T.forms[id]) add(t, 'us', J.tpl(R.form, { name: T.forms[id].name }), 'form');
    }
    out = out.map((l, i) => Object.assign(l, { i })).sort((a, b) => a.real - b.real || a.i - b.i);
    // Keep it to a listenable length: drop the less important worlds, then extra Forms.
    if (out.length > 48) out = out.filter((l) => l.kind !== 'world');
    if (out.length > 48) { let n = 0; out = out.filter((l) => l.kind !== 'form' || n++ < 3); }
    const endT = s.stats.timePlayed;
    out.push({ real: endT, who: '', text: J.tpl(R.end, { time: J.fmtClock(endT), voices: G.voicesText(G.voices()).toUpperCase() }) });
    // playback time: spread over ~110 s, at least 1.6 s between lines
    const total = Math.max(1, endT);
    let last = -10;
    const lines = out.map((l) => {
      const t = Math.max(1 + (l.real / total) * 105, last + 1.6);
      last = t;
      return { t: Math.round(t * 10) / 10, real: l.real, who: l.who, text: l.text };
    });
    return { lines, length: Math.ceil(last + 4) };
  };

  /* ---------------------------------------------------- CONQUEST (worlds) */
  /** The next world that can be taken, or null. `ready` = its req is met. */
  G.nextConquest = function () {
    const c = C.conquest[J.state.conquered];
    if (!c || J.mods.file < 4 || J.mods.file < (c.file || 4)) return null;
    return { def: c, ready: G.met(c.req) };
  };
  G.conquer = function () {
    const nx = G.nextConquest();
    if (!nx || !nx.ready || !G.canAfford({ souls: nx.def.cost })) return false;
    touch();
    pay({ souls: nx.def.cost });
    J.state.conquered++;
    G.recalc();
    G.log('conq:' + nx.def.id);
    if (nx.def.id === 'earth') G.card('earth');
    if (nx.def.id === 'hyades') G.card('reach100');
    if (J.state.conquered === 1) G.story('conquest_open');
    J.emit('conquest', nx.def.id);
    G.check();
    return true;
  };
  /** Move one world into (+1) or out of (-1) a job. Harvest takes the rest. */
  G.setJob = function (job, delta) {
    const s = J.state, m = J.mods;
    if (job === 'harvest') return false;
    const free = m.jobs.harvest;
    if (delta > 0 && free <= 0) return false;
    if (delta < 0 && s.worldJobs[job] <= 0) return false;
    s.worldJobs[job] += delta;
    G.recalc();
    J.emit('jobs');
    return true;
  };

  /* ------------------------------------------------------- TRANSMISSIONS */
  /** The transmission waiting for an answer, or null. One at a time. */
  G.pendingTransmission = function () {
    for (const t of C.transmissions) {
      if (!G.has.transmissions.has(t.id) && J.state.seen[t.id]) return t;
    }
    return null;
  };
  G.answer = function (id, choice) {
    const t = G.tx[id];
    if (!t || G.has.transmissions.has(id) || !t.choices[choice]) return false;
    touch();
    J.state.transmissions[id] = choice;
    G.recalc();
    G.log('tx:' + id + ':' + choice);
    J.emit('transmission', { id, choice });
    G.check();
    return true;
  };

  // ---- research (the Lattice)
  G.latticeOpen = function () { return !!J.mods.unlocks.lattice; };
  G.researchState = function (r) {
    if (G.has.research.has(r.id)) return 'owned';
    if (!r.needs.every((n) => G.has.research.has(n))) return 'locked';
    return 'open';
  };
  G.buyResearch = function (id) {
    const r = G.res[id];
    if (!r || !G.latticeOpen() || G.researchState(r) !== 'open') return false;
    if (!G.canAfford({ echoes: r.cost })) return false;
    touch();
    pay({ echoes: r.cost });
    J.state.research.push(id);
    G.recalc();
    G.log('res:' + id);
    J.emit('research-bought', id);
    G.check();
    return true;
  };

  /* ===================================================================
   *  REQUIREMENTS
   * =================================================================== */
  G.met = function (req) {
    if (!req) return true;
    const s = J.state, st = s.stats, m = J.mods;
    for (const k in req) {
      const v = req[k];
      switch (k) {
        case 'soulsTotal':  if (st.soulsTotal < v) return false; break;
        case 'clicks':      if (st.clicks < v) return false; break;
        case 'crits':       if (st.crits < v) return false; break;
        case 'hungerMaxed': if (st.hungerMaxed < v) return false; break;
        case 'gensTotal':   if (m.gensTotal < v) return false; break;
        case 'file':        if (m.file < v) return false; break;
        case 'gen':
          for (const id in v) if ((s.gens[id] || 0) < v[id]) return false;
          break;
        case 'project':
          for (const id of [].concat(v)) if (!G.has.projects.has(id)) return false;
          break;
        case 'research':
          for (const id of [].concat(v)) if (!G.has.research.has(id)) return false;
          break;
        case 'transmission':
          for (const id of [].concat(v)) if (!G.has.transmissions.has(id)) return false;
          break;
        case 'conquered':   if (s.conquered < v) return false; break;
        case 'took':
          for (const id of [].concat(v)) if (!G.has.took.has(id)) return false;
          break;
        case 'voyage':      if (G.voyage().progress < v) return false; break;
        case 'boss':        if (!s.boss.done) return false; break;
        case 'ending':      if (!s.ending) return false; break;
        case 'cycle':       if (s.meta.cycle < v) return false; break;
        case 'endings':     for (const id of [].concat(v)) if (!s.meta.endings[id]) return false; break;
        case 'hands':       if (s.hands < v) return false; break;
        default:
          console.warn('[J] unknown requirement', k);
          return false;
      }
    }
    return true;
  };

  /* ===================================================================
   *  CHECKS — reveals, story milestones, achievements.
   * =================================================================== */
  function reveal(kind, id) {
    J.state.seen[kind === 'evidence' ? 'ev_' + id : id] = true;
    J.emit('reveal', { kind, id });
  }

  G.check = function () {
    const s = J.state, st = s.stats, m = J.mods;

    // Broods: requirement met AND you've harvested a fraction of the price.
    // (and you must own at least one of the brood before it)
    for (const g of G.gens) {
      if (s.seen[g.id]) continue;
      const prev = G.gens[g.index - 1];
      if (prev && G.owned(prev.id) < 1 && G.owned(g.id) < 1) continue;
      if (G.met(g.req) && (st.soulsTotal >= g.cost * C.revealFraction || G.owned(g.id) > 0)) reveal('gen', g.id);
    }
    // Upgrades
    for (const u of C.upgrades) {
      if (!s.seen[u.id] && !G.has.upgrades.has(u.id) && G.met(u.req)) reveal('upgrade', u.id);
    }
    // Projects (also need to be in or past their FILE)
    for (const p of C.projects) {
      if (!s.seen[p.id] && !G.has.projects.has(p.id) && m.file >= p.file && G.met(p.req)) reveal('project', p.id);
    }
    // Transmissions
    for (const t of C.transmissions) {
      if (!s.seen[t.id] && !G.has.transmissions.has(t.id) && G.met(t.req)) reveal('transmission', t.id);
    }
    // Recovered images (Records > Evidence)
    for (const e of T.evidence || []) {
      if (!s.seen['ev_' + e.id] && G.met(e.unlock)) reveal('evidence', e.id);
    }
    // Odyssey 9 arrives (FILE 02)
    if (m.unlocks.voyage && m.file === 2 && !s.storyFlags.voyage_arrive && G.voyage().progress >= 1) {
      G.story('voyage_arrive');
      J.emit('voyage-arrived');
    }
    // Title card for each FILE reached (covers saves from older versions too)
    for (let f = 2; f <= m.file; f++) G.card('file0' + f);
    // A brand-new player learns about Hunger once they have harvested a little.
    if (st.clicks >= C.reveal.hunger && m.file === 1 && s.meta.cycle === 1) G.story('hunger_open');
    // Story milestones by souls harvested
    for (const ms of T.milestones) {
      if (st.soulsTotal >= ms.soulsTotal && !s.storyFlags[ms.k] && G.met(ms.req)) G.story(ms.k);
    }
    checkAchievements();
  };

  /* ===================================================================
   *  NEXT-UNLOCK HINT — the closest thing still hidden, and what it takes.
   *  Only counts requirements you can make progress on with numbers
   *  (souls, brood counts, clicks...). Returns null when nothing is close.
   * =================================================================== */
  // How close a requirement is: { frac 0..1, key, target, have, id } for the
  // furthest-away numeric part, or null if a non-numeric part is unmet.
  function reqProgress(req) {
    const s = J.state, st = s.stats, m = J.mods;
    let worst = null;
    const consider = (key, have, target, id) => {
      const frac = target > 0 ? Math.min(1, have / target) : 1;
      if (!worst || frac < worst.frac) worst = { frac, key, have, target, id };
    };
    for (const k in req || {}) {
      const v = req[k];
      switch (k) {
        case 'soulsTotal': case 'clicks': case 'crits': case 'hungerMaxed':
          consider(k, st[k], v); break;
        case 'gensTotal': consider(k, m.gensTotal, v); break;
        case 'conquered': consider(k, s.conquered, v); break;
        case 'voyage': consider(k, G.voyage().progress, v); break;
        case 'hands': consider(k, s.hands, v); break;
        case 'gen':
          for (const id in v) {
            if (!s.seen[id]) return null;            // that brood isn't available yet
            consider('gen', G.owned(id), v[id], id);
          }
          break;
        default:
          if (!G.met({ [k]: v })) return null;      // project / research / file not done yet
      }
    }
    return worst || { frac: 1 };
  }

  G.nextHint = function () {
    const s = J.state, m = J.mods;
    let best = null;
    const offer = (kind, req, extra, cost) => {
      let p = reqProgress(req);
      if (!p) return;
      if (extra && (!p.key || extra.frac < p.frac)) p = extra;
      if (p.frac >= 1) return;                       // already met: it will appear on its own
      if (!best || p.frac > best.frac || (p.frac === best.frac && cost < best.cost)) best = Object.assign({ kind, cost }, p);
    };
    for (const g of G.gens) {
      if (s.seen[g.id]) continue;
      const target = g.cost * C.revealFraction;
      const prev = G.gens[g.index - 1];
      const req = prev ? Object.assign({}, g.req, { gen: Object.assign({ [prev.id]: 1 }, g.req && g.req.gen) }) : g.req;
      offer('gen', req, { frac: Math.min(1, s.stats.soulsTotal / target), key: 'soulsTotal', have: s.stats.soulsTotal, target }, g.cost);
    }
    for (const u of C.upgrades) if (!s.seen[u.id] && !G.has.upgrades.has(u.id)) offer('upgrade', u.req, null, u.cost);
    for (const p of C.projects) if (!s.seen[p.id] && !G.has.projects.has(p.id) && p.file <= m.file) offer('project', p.req, null, p.cost.souls || 0);
    if (!best) return null;
    const H = T.hint;
    const fmtN = J.fmt || String;
    let what;
    switch (best.key) {
      case 'soulsTotal': what = J.tpl(H.soulsTotal, { n: fmtN(Math.ceil(best.target - best.have)) }); break;
      case 'gen': {
        const g = T.generators[best.id];
        what = J.tpl(H.gen, { n: best.target, name: best.target === 1 ? g.name : (g.plural || g.name) });
        break;
      }
      case 'gensTotal': what = J.tpl(H.gensTotal, { n: best.target }); break;
      case 'hungerMaxed': what = H.hungerMaxed; break;
      case 'voyage': what = J.tpl(H.voyage, { p: Math.floor(best.have * 100) }); break;
      default: what = J.tpl(H[best.key] || '{n}', { n: fmtN(Math.ceil(best.target - best.have)) });
    }
    return { kind: best.kind, label: H.kinds[best.kind], text: what, frac: best.frac };
  };

  // Special achievement checks referenced from config ({ custom: 'name' }).
  const CUSTOM_CHECKS = {
    allFile1: () => G.gens.filter((g) => g.file === 1).every((g) => G.owned(g.id) >= 1),
    clock730: () => {
      const d = J.clock.wallClock();
      return d.getHours() % 12 === 7 && d.getMinutes() === 30;
    },
    seenSwap: () => G.bossActive() && !!J.state.boss.seen && J.state.forms.worn.length > 0 && !J.state.forms.worn.includes(J.state.boss.seen),
    bossDone: () => J.state.boss.done,
    endTake: () => !!J.state.meta.endings.take,
    endFree: () => !!J.state.meta.endings.free,
    bothEndings: () => !!(J.state.meta.endings.take && J.state.meta.endings.free),
    wearCase: () => J.state.forms.worn.includes('case'),
    allEvidence: () => (T.evidence || []).every((e) => G.met(e.unlock)),
    finaleDone: () => !!J.state.finale.finished,
  };

  function statValue(name) {
    const s = J.state;
    switch (name) {
      case 'gensTotal': return J.mods.gensTotal;
      case 'sps': return G.sps();
      case 'researchCount': return s.research.length;
      case 'formsTried': return Object.keys(s.forms.tried).length;
      case 'conquered': return s.conquered;
      case 'transmissions': return G.has.transmissions.size;
      case 'keysTotal': return s.meta.keysTotal;
      case 'folds': return s.meta.folds;
      case 'hands': return s.hands;
      default: return s.stats[name] || 0;
    }
  }

  function achMet(w) {
    if (w.stat) return statValue(w.stat) >= w.gte;
    if (w.project) return G.has.projects.has(w.project);
    if (w.took) return G.has.took.has(w.took);
    if (w.research) return G.has.research.has(w.research);
    if (w.custom) return CUSTOM_CHECKS[w.custom] ? CUSTOM_CHECKS[w.custom]() : false;
    return false;
  }

  function checkAchievements() {
    const s = J.state;
    const fresh = [];
    for (const a of C.achievements) {
      if (s.achievements[a.id] !== undefined) continue;
      if (achMet(a.when)) { s.achievements[a.id] = s.stats.timePlayed; fresh.push(a.id); }
    }
    if (fresh.length) {
      G.recalc();
      fresh.forEach((id) => { G.log('ach:' + id); J.emit('achievement', id); });
    }
  }

  /** Count a small thing the screen noticed (secret achievements). */
  G.bump = function (stat) {
    const st = J.state.stats;
    st[stat] = (st[stat] || 0) + 1;
    G.check();
  };

  /* ===================================================================
   *  STORY LOG & CARDS
   * =================================================================== */
  /** Add an entry to the log (every time it's called). */
  G.log = function (k) {
    const s = J.state;
    const entry = { k, t: s.stats.timePlayed };
    s.log.push(entry);
    if (s.log.length > C.logMax) s.log.splice(0, s.log.length - C.logMax);
    // Everything except achievements, Lattice notes and "you were gone" notes also goes into the Archive.
    if (!/^(ach|res|away):/.test(k)) s.archive.push({ k, t: entry.t, f: J.mods ? J.mods.file : 1 });
    J.emit('story', entry);
  };
  /** Add a one-off story entry (only the first time). */
  G.story = function (k) {
    const s = J.state;
    if (s.storyFlags[k]) return;
    s.storyFlags[k] = true;
    G.log(k);
  };
  /** Show a full-screen caption card (only the first time). */
  // Story cards follow the setting: 'all' shows every card every time,
  // 'new' (default) shows each card once ever, plus the FILE titles and endings
  // in later versions, 'never' puts the card's words in the log instead.
  G.card = function (k) {
    const s = J.state, meta = s.meta, mode = s.settings.cards || 'new';
    if (s.cardsShown[k]) return;
    s.cardsShown[k] = true;
    if (mode === 'never') { meta.cardsSeen[k] = true; if (T.cards[k]) G.log('card:' + k); return; }
    if (mode === 'new' && meta.cycle > 1 && meta.cardsSeen[k] && !C.prestige.replayCards.includes(k)) return;
    meta.cardsSeen[k] = true;
    J.emit('card', k);
  };

  /* ===================================================================
   *  SETUP
   * =================================================================== */
  /** Install a state object (fresh or loaded) and recalculate everything. */
  G.init = function (state) {
    J.state = state;
    J.mods = null;
    G.rt.hunger = 0; G.rt.chain = 0; G.rt.pale = null; G.rt.hungerFull = false; G.rt.still = 0;
    G.rt.handRate = 0; G.rt.handAcc = 0;
    G.rt.lastFeed = 0; G.rt.handFeed = 0; G.rt.youAcc = 0; G.rt.youRate = 0; G.rt.quiet = 0;
    G.rt.asleep = false; G.rt.sleepFrom = 0;
    G.recalc();
    G.check();
  };

  /** The opening log entry and title card of a fresh game. */
  G.beginStory = function () {
    if (J.state.meta.cycle > 1 && J.mods.file >= 2) { G.story('skip_note'); return; }   // started at the ice
    if (J.state.meta.cycle > 1) { G.story('intro_again'); G.card('file01v'); }
    else { G.card('tape'); G.story('intro'); G.card('file01'); }
  };

  G.newGame = function () {
    G.init(J.newState());
    G.beginStory();
  };
})();
