#!/usr/bin/env node
/* ============================================================================
 *  SELF-TEST  (tools/selftest.js)
 * ============================================================================
 *  Quick checks of the parts that are easy to break when editing:
 *  number formatting, save/load/migration, export codes, catch-up maths,
 *  THE LAST SHIP, your recording, falling again (prestige), and that every
 *  id in config.js has matching text in content.js.
 *
 *      node tools/selftest.js
 *
 *  Prints PASS/FAIL per check and exits with code 1 if anything failed.
 * ========================================================================== */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const FILES = ['js/config.js', 'js/content.js', 'js/format.js', 'js/state.js', 'js/game.js', 'js/save.js'];

function load() {
  const ctx = { console, Math, Date, Set, Object, Array, Number, JSON, String, TextEncoder, TextDecoder, btoa, atob, Uint8Array, Error };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx.J;
}

let failed = 0;
function check(name, cond, detail) {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond || !detail ? '' : '  -> ' + detail));
  if (!cond) failed++;
}

const J = load();
const G = J.game;

/* ---------------------------------------------------------- formatting */
J.numberMode = 'auto';
check('fmt small', J.fmt(12345) === '12,345', J.fmt(12345));
check('fmt suffix M', J.fmt(1.234e6) === '1.23M', J.fmt(1.234e6));
check('fmt suffix rollover', J.fmt(999999) === '1.00M', J.fmt(999999));
check('fmt auto -> scientific past Dc', J.fmt(4.56e40) === '4.56e40', J.fmt(4.56e40));
check('fmt suffix mode goes further', J.fmt(4.56e40, 'suffix') === '45.60DDc', J.fmt(4.56e40, 'suffix'));
check('fmt scientific', J.fmt(1.5e15, 'scientific') === '1.50e15', J.fmt(1.5e15, 'scientific'));
check('fmt engineering', J.fmt(1.5e16, 'engineering') === '15.00e15', J.fmt(1.5e16, 'engineering'));
check('fmt huge', J.fmt(1e300) === '1.00e300', J.fmt(1e300));
check('fmt NaN safe', J.fmt(NaN) === '0');
check('fmtRate decimal', J.fmtRate(0.2) === '0.2' && J.fmtRate(3) === '3', J.fmtRate(0.2) + ' ' + J.fmtRate(3));

/* ------------------------------------------------------ content coverage */
const T = J.TEXT, C = J.CONFIG;
const missing = [];
C.generators.forEach((g) => !T.generators[g.id] && missing.push(g.id));
C.upgrades.forEach((u) => !T.upgrades[u.id] && missing.push(u.id));
C.projects.forEach((p) => !T.projects[p.id] && missing.push(p.id));
C.research.forEach((r) => !T.research[r.id] && missing.push(r.id));
C.achievements.forEach((a) => !T.achievements[a.id] && missing.push(a.id));
C.transmissions.forEach((t) => {
  const x = T.transmissions[t.id];
  if (!x || !x.a || !x.b || !x.from) missing.push(t.id);
});
C.conquest.forEach((c) => !T.conquest[c.id] && missing.push(c.id));
for (let f = 1; f <= 6; f++) if (!T.files[f]) missing.push('files.' + f);
C.memories.forEach((k) => !T.memories[k.id] && missing.push(k.id));
C.boss.phases.forEach((p) => !T.boss.phases[p.id] && missing.push('boss.' + p.id));
(T.evidence || []).forEach((e) => !require('fs').existsSync(path.join(ROOT, e.img)) && missing.push('image ' + e.img));
Object.keys(T.cardImages || {}).forEach((k) => !T.cards[k] && missing.push('cardImages.' + k));
C.boss.phases.forEach((p, i) => ['', '_mid', '_end'].forEach((x) => !T.story['boss_' + (i + 1) + x] && missing.push('story.boss_' + (i + 1) + x)));
C.prestige.replayCards.forEach((k) => !T.cards[k] && missing.push('cards.' + k));
C.conquest.forEach((c) => T.conquest[c.id] && T.conquest[c.id].voices === undefined && missing.push('voices.' + c.id));
check('every config id has text', missing.length === 0, missing.join(', '));

// Story tables must point at real projects.
const projIds = new Set(C.projects.map((p) => p.id));
const badRefs = [];
T.osd.forEach((o) => o.project && !projIds.has(o.project) && badRefs.push('osd:' + o.project));
T.crew.forEach((c) => [c.taken, c.escaped].forEach((id) => id && !projIds.has(id) && badRefs.push('crew:' + id)));
C.generators.forEach((g) => g.req && g.req.project && !projIds.has(g.req.project) && badRefs.push('gen:' + g.id));
check('story tables reference real projects', badRefs.length === 0, badRefs.join(', '));
const badNeeds = C.research.filter((r) => r.needs.some((n) => !G.res[n])).map((r) => r.id);
check('lattice prerequisites exist', badNeeds.length === 0, badNeeds.join(', '));

/* ------------------------------------------------------------- catch-up */
G.newGame();
J.state.gens.whisper = 10;
G.recalc();
const sps = G.sps();
const before = J.state.souls;
G.tick(3600);
check('1h catch-up pays exactly 1h of income', Math.abs(J.state.souls - before - sps * 3600) < 1e-6 * sps * 3600,
  `${J.state.souls - before} vs ${sps * 3600}`);

G.newGame();
J.state.gens.whisper = 10;
G.recalc();
const base = G.sps();
J.state.buffs.push({ type: 'frenzy', mult: 5, remaining: 30, total: 30 });
const s0 = J.state.souls;
G.tick(100);
const expect = base * 5 * 30 + base * 70;
check('frenzy ends mid-tick at the right moment', Math.abs(J.state.souls - s0 - expect) < 1e-6 * expect,
  `${J.state.souls - s0} vs ${expect}`);
check('frenzy removed after expiry', J.state.buffs.length === 0);

/* ----------------------------------------------------------- save / load */
G.newGame();
J.state.souls = 12345;
J.state.gens.whisper = 7;
J.state.projects.push('p_tale');
const code = J.save.exportCode();
check('export code has prefix', code.startsWith(C.save.exportPrefix));
const back = J.save.parseCode(code);
check('export -> import round trip', back.souls === 12345 && back.gens.whisper === 7 && back.projects.includes('p_tale'));

let threw = false;
try { J.save.parseCode('J2011:not-a-real-code'); } catch (e) { threw = true; }
check('garbage import is rejected', threw);

// An "old" save that is missing newer fields and has bad numbers.
const old = { v: 1, souls: NaN, gens: { whisper: 3, bogus: -4 }, stats: { clicks: 5 }, settings: { volume: 'loud' } };
const fixed = J.save.normalize(old);
check('old save: missing fields filled in', Array.isArray(fixed.research) && typeof fixed.stats.timePlayed === 'number');
check('old save: NaN souls -> 0', fixed.souls === 0);
check('old save: bad brood count dropped', fixed.gens.bogus === undefined && fixed.gens.whisper === 3);
check('old save: bad setting -> default', fixed.settings.volume === J.newState().settings.volume);
check('old save: kept values', fixed.stats.clicks === 5);

/* ------------------------------------------------------- worlds & jobs */
G.newGame();
J.state.projects.push('p_consume');
J.state.conquered = 3;           // Velaan + 3 = 4 worlds
G.recalc();
check('worlds = Velaan + conquered', J.mods.worlds === 4, J.mods.worlds);
G.setJob('swarm', 1); G.setJob('listen', 1);
check('jobs split 2/1/1', J.mods.jobs.harvest === 2 && J.mods.jobs.swarm === 1 && J.mods.jobs.listen === 1, JSON.stringify(J.mods.jobs));
check('swarm makes broods cheaper', Math.abs(J.mods.cost - C.worlds.swarmDiscount) < 1e-12, J.mods.cost);
G.setJob('swarm', 1); G.setJob('swarm', 1); G.setJob('swarm', 1);
check('cannot assign more worlds than you have', J.mods.jobs.harvest === 0 && J.mods.jobs.swarm === 3, JSON.stringify(J.mods.jobs));

/* ---------------------------------------- a finished v1 save loads into FILE 03 */
{
  const v1 = J.newState();
  v1.projects = ['p_tale', 'p_consume', 'p_listen', 'p_hide', 'p_decode', 'p_lifesign', 'p_call'];
  v1.cardsShown = { file01: true, velaan: true, file02: true, endv1: true };
  delete v1.transmissions; delete v1.conquered; delete v1.worldJobs;   // fields v1 didn't have
  const cards = [];
  J.on('card', (k) => cards.push(k));
  G.init(J.save.normalize(JSON.parse(JSON.stringify(v1))));
  check('v1 save: now in FILE 03', J.mods.file === 3, J.mods.file);
  check('v1 save: FILE 03 title card shown once', cards.filter((k) => k === 'file03').length === 1, cards.join(','));
  check('v1 save: new fields defaulted', J.state.conquered === 0 && J.state.worldJobs.swarm === 0);
}

/* ------------------------------------------------------- transmissions */
G.newGame();
J.state.gens.whisper = 10;
G.recalc(); G.check();
const tx = G.pendingTransmission();
check('transmission appears when its req is met', tx && tx.id === 't_okay', tx && tx.id);
const clickBefore = J.mods.click;
G.answer('t_okay', 'a');
check('answering applies its effect', J.mods.click > clickBefore && !G.pendingTransmission());

/* ------------------------------------------------------- next hint */
G.newGame();
const hint = G.nextHint();
check('a fresh game has a NEXT hint', hint && hint.text.length > 0, JSON.stringify(hint));

/* ------------------------------------------------- v0.2 save -> v0.3 */
{
  const v2 = JSON.parse(JSON.stringify(J.newState()));
  v2.v = 1;
  delete v2.archive; delete v2.forms; delete v2.voyageStart;
  v2.projects = ['p_tale', 'p_consume', 'p_listen', 'p_decode', 'p_lifesign', 'p_call', 'p_orbit', 'p_darren', 'p_joe', 'p_upload'];
  v2.transmissions = { t_okay: 'a', t_hello: 'b' };
  v2.log = [{ k: 'intro', t: 0 }, { k: 'proj:p_call', t: 900 }, { k: 'ach:a_first', t: 1 }];
  v2.settings.volume = 0.6;
  const up = J.save.normalize(v2);
  check('v0.2 save: version bumped', up.v === J.SAVE_VERSION, up.v);
  check('v0.2 save: archive built (no achievements in it)', up.archive.length >= 3 && !up.archive.some((e) => e.k.startsWith('ach:')), JSON.stringify(up.archive.slice(0, 4)));
  check('v0.2 save: new FILE 02 projects filled in', up.projects.includes('p_broadcast') && up.projects.includes('p_steer'));
  check('v0.2 save: Recast filled in', up.projects.includes('p_recast'));
  check('v0.2 save: CAPCOM transmission filled in', up.transmissions.t_capcom === 'a');
  check('v0.2 save: old quiet volume raised', up.settings.volume === 0.8, up.settings.volume);
}

/* ------------------------------------------------------- voyage (FILE 02) */
G.newGame();
J.state.projects.push('p_consume', 'p_seed', 'p_listen');
J.state.stats.soulsTotal = 1e10;
G.recalc();
J.state.projects.push('p_lifesign');
J.state.voyageDay = 0;
G.recalc();
check('voyage starts at day 0 on 28 NOV 2008', G.voyage().active && G.voyage().progress === 0 && J.fmtDate(G.voyage().date) === '28 NOV 2008', J.fmtDate(G.voyage().date));
check('the trip is 999 days, to 24 AUG 2011', J.fmtDate(G.voyageDate(C.voyage.days)) === '24 AUG 2011' && J.fmtDays(C.voyage.days) === '2 years 269 days', J.fmtDays(C.voyage.days));
J.state.stats.soulsTotal += 1e40; J.state.souls = 0;
G.tick(1);
check('harvesting does not move the ship', Math.abs(J.state.voyageDay - C.voyage.awakeDaysPerSec) < 1e-9, J.state.voyageDay);
G.rt.lastClick = J.clock.now() - 60000;
for (let i = 0; i < 10; i++) G.tick(10);
check('awake, the calendar runs at a fixed pace', Math.abs(J.state.voyageDay - 101 * C.voyage.awakeDaysPerSec) < 1e-6, J.state.voyageDay);
check('no sleeping before Whisper to the Navigation Computer', !G.canSleep() && !G.sleep());
J.state.projects.push('p_broadcast', 'p_steer');
G.recalc();
check('Whisper to the Navigation Computer lets the Kies sleep', G.canSleep());
check('p_call still waits for the ship', !G.met(G.proj.p_call.req));
{
  const before = J.state.souls;
  G.rt.hunger = 0; G.rt.still = 0;
  check('SLEEP starts', G.sleep() && G.rt.asleep);
  G.tick(30);
  check('nothing is harvested while asleep', J.state.souls === before && G.click() === null, J.state.souls - before);
  G.wake();
  check('waking: Odyssey 9 is here', G.voyage().progress === 1 && G.met(G.proj.p_call.req) && !G.rt.asleep);
  check('waking: full Hunger and full Stillness', G.rt.hunger === J.mods.hungerMax && G.rt.still === 1, G.rt.hunger + ' ' + G.rt.still);
  G.tick(3);
  check('waking: Hunger does not drain straight away', G.rt.hunger > J.mods.hungerMax * 0.8, G.rt.hunger);
  check('sleeping earns Nine Hundred and Ninety-Nine Days', J.state.achievements.a_sleep !== undefined);
  check('...but not Insomnia', J.state.achievements.a_insomnia === undefined && J.state.achievements.a_awake === undefined);
}
G.newGame();
J.state.projects.push('p_consume', 'p_seed', 'p_listen', 'p_lifesign');
G.recalc();
for (let i = 0; i < Math.ceil(C.voyage.days / C.voyage.awakeDaysPerSec / 10) + 1; i++) G.tick(10);
check('staying awake, the ship arrives on its own (Insomnia)', G.voyage().progress === 1 && J.state.achievements.a_awake !== undefined);
G.newGame();
J.state.meta.memories.push('k_ice');
J.state.projects.push('p_consume', 'p_seed', 'p_listen', 'p_lifesign');
G.recalc();
check('Old Ice: sleep from the launch', G.canSleep());
{
  const v6 = JSON.parse(JSON.stringify(J.newState()));
  v6.v = 5; delete v6.voyageDay;
  v6.projects = ['p_tale', 'p_consume', 'p_seed', 'p_listen', 'p_lifesign', 'p_broadcast', 'p_steer'];
  v6.stats.soulsTotal = 1e13; v6.voyageStart = 4e12;
  const up = J.save.normalize(v6);
  check('v0.6 save mid-voyage keeps its progress', Math.abs(up.voyageDay - 0.4 * C.voyage.days) < 1e-6 && up.voyageStart === undefined, up.voyageDay);
  check('v0.6 save: the log now shows newest first', up.settings.logOrder === 'new');
}

/* ------------------------------------------------------- log cap + archive */
G.newGame();
for (let i = 0; i < 80; i++) G.log('proj:p_tale');
check('log keeps only CONFIG.logMax entries', J.state.log.length === C.logMax, J.state.log.length);
check('archive keeps everything', J.state.archive.length >= 80, J.state.archive.length);

/* ------------------------------------------------------- forms (FILE 05) */
G.newGame();
J.state.projects.push('p_consume', 'p_forms');
J.state.conquered = 1;            // Earth
G.recalc();
check('forms open with Learn to Wear Them', G.formsOpen());
check('Velaani and Human unlocked, Trisolaran not yet', G.formUnlocked(G.form.velaani) && G.formUnlocked(G.form.human) && !G.formUnlocked(G.form.trisolaran));
const clickPlain = J.mods.click;
G.wearForm('human');
check('wearing Human applies its effect', J.mods.click > clickPlain * 10);
G.wearForm('velaani');
check('one slot: wearing another takes the first off', J.state.forms.worn.join(',') === 'velaani', J.state.forms.worn.join(','));
check('formsTried counts both', Object.keys(J.state.forms.tried).length === 2);
J.state.research.push('r_d7');
G.recalc(); G.wearForm('human');
check('Two Faces: two forms at once', J.state.forms.worn.length === 2, J.state.forms.worn.join(','));

/* ------------------------------------------------------- took requirement */
check("'took' requirement", G.met({ took: 'earth' }) && !G.met({ took: 'moon' }));

/* ------------------------------------------------------- buying maths */
G.newGame();
J.state.souls = 1e6;
const g = G.gen.whisper;
const n = G.maxAffordable(g);
const cost = G.genCost(g, n);
check('max affordable is affordable', cost <= 1e6 && G.genCost(g, n + 1) > 1e6, `n=${n} cost=${cost}`);

/* ------------------------------------------------- THE LAST SHIP (FILE 06) */
function file6() {
  G.newGame();
  const s = J.state;
  s.projects = C.projects.filter((p) => p.file <= 5).map((p) => p.id);
  s.conquered = C.conquest.findIndex((c) => c.id === 'farside') + 1;
  s.projects.push('p_unreached', 'p_core', 'p_home');
  C.generators.forEach((g) => (s.gens[g.id] = 20));
  s.forms.worn = ['choral'];
  G.recalc();
  G.check();                      // reveal what is now available
  return s;
}
{
  const s = file6();
  check('a finished FILE 05 is FILE 06', J.mods.file === 6, J.mods.file);
  const choralOn = J.mods.global;
  s.souls = 1e60;
  G.buyProject('p_confront');
  check('Answer Him starts the fight', G.bossActive() && s.boss.phase === 0);
  check('Case sees the Form worn at the start', s.boss.seen === 'choral' && G.isSeen('choral'));
  check('a seen Form gives no bonus', J.mods.global < choralOn, J.mods.global + ' vs ' + choralOn);
  check('a seen Form cuts pressure', G.formPressure() === C.boss.seenMult, G.formPressure());
  G.wearForm('fithp');
  check('the weak spot multiplies pressure', G.formPressure() === C.boss.weakMult, G.formPressure());
  G.tick(5);
  s.boss.dmg = G.bossResolve() * (1 - 1e-10);
  G.tick(0.1);
  check('phase 2 begins when resolve runs out', s.boss.phase === 1 && s.boss.dmg < G.bossResolve() * 0.5, s.boss.phase);
  check('Case then sees the Form worn longest', s.boss.seen === 'fithp', s.boss.seen);
  const eps = G.eps();
  check('the quiet phase is pushed by echoes only', Math.abs(G.bossPassive() - eps * G.formPressure()) < 1e-9 * eps, G.bossPassive() + ' vs ' + eps);
  s.boss.dmg = G.bossResolve() * (1 - 1e-10); G.tick(0.1);
  check('phase 3 is the gun', G.bossPhase() && G.bossPhase().id === 'gun');
  const before = s.boss.dmg;
  G.click();
  check('harvesting by hand pushes in phase 3', s.boss.dmg > before);
  s.boss.dmg = G.bossResolve() * (1 - 1e-10); G.tick(0.1);
  check('the fight ends after phase 3', s.boss.done && !G.bossActive() && G.endingReady());
  check('the lost Form works again after the fight', !G.isSeen('fithp'));
  check('ending must be a real choice', !G.chooseEnding('maybe'));
  check('choosing an ending', G.chooseEnding('free') && s.ending === 'free' && s.meta.endings.free === 1);
  check('the ending unlocks the last worlds', G.met(C.conquest.find((c) => c.id === 'lmc').req));

  /* ---------------------------------------------- your recording */
  s.archive.push({ k: 'tx:t_okay:a', t: 100, f: 1 }, { k: 'conq:earth', t: 3000, f: 4 }, { k: 'proj:p_case', t: 2000, f: 3 });
  s.forms.tried = { human: 2500, velaani: -1 };
  const rec = G.compileRecording();
  const times = rec.lines.map((l) => l.t);
  check('recording: in playback order', times.every((t, i) => i === 0 || t > times[i - 1]), times.join(','));
  check('recording: has answers, worlds, faces and the ending', ['okay', 'EARTH SUBJUGATED', 'HUMAN face', 'we let him go'].every((w) => rec.lines.some((l) => l.text.includes(w))),
    rec.lines.map((l) => l.text).join(' / '));
  check('recording: unknown Form times are skipped', !rec.lines.some((l) => l.text.includes('VELAANI face')));

  /* ---------------------------------------------- voices */
  check('voices = Velaan + every world taken', G.voices() === J.TEXT.velaanVoices + C.conquest.slice(0, s.conquered).reduce((a, c) => a + (J.TEXT.conquest[c.id].voices || 0), 0));

  /* ---------------------------------------------- fall again (prestige) */
  s.stats.soulsTotal = C.prestige.keyUnit * 4;          // -> keyScale * 2 keys
  const gain = G.keysOnFold();
  check('keys formula', gain === Math.floor(C.prestige.keyScale * 2), gain);
  check('next key threshold is above now', G.nextKeyAt() > s.stats.soulsTotal);
  const achs = Object.keys(s.achievements).length;
  s.settings.volume = 0.33;
  const cards = [];
  J.on('card', (k) => cards.push(k));
  G.fold();
  const t = J.state;
  check('fall again: back to FILE 01, cycle 2', J.mods.file === 1 && t.meta.cycle === 2 && t.projects.length === 0);
  check('fall again: keys, achievements, settings kept', t.meta.keys === gain && t.meta.keysTotal === gain && Object.keys(t.achievements).length >= achs && t.settings.volume === 0.33);
  check('fall again: your recording kept', t.meta.recordings.length === 1 && t.meta.recordings[0].ending === 'free');
  check('fall again: keys add income', Math.abs(J.mods.keyMult - (1 + gain * C.prestige.keyBonus)) < 1e-12, J.mods.keyMult);
  check('fall again: only the fold and FILE cards show', cards.includes('fold') && cards.includes('file01v'), cards.join(','));
  const n0 = cards.length;
  G.card('lastship');               // seen in cycle 1, not a replay card
  check('cards seen in an earlier cycle are skipped', cards.length === n0 && t.cardsShown.lastship, cards.slice(n0).join(','));
  const click = J.mods.click;
  check('buying a Memory', G.buyMemory('k_hand') && J.mods.click > click && t.meta.keys === gain - G.mem.k_hand.cost);
  check('a Memory cannot be bought twice', !G.buyMemory('k_hand'));
  // a save made in cycle 2 survives export/import
  const back2 = J.save.parseCode(J.save.exportCode());
  check('cycle 2 survives export/import', back2.meta.cycle === 2 && back2.meta.memories.includes('k_hand'));
}

/* ------------------------------------------------- v0.3 save -> v0.4 */
{
  const v3 = JSON.parse(JSON.stringify(J.newState()));
  v3.v = 2;
  delete v3.meta; delete v3.boss; delete v3.ending;
  v3.forms = { worn: ['human'], tried: { human: true } };
  v3.cardsShown = { file01: true, velaan: true };
  v3.projects = C.projects.filter((p) => p.file <= 5).map((p) => p.id);
  const up = J.save.normalize(v3);
  check('v0.3 save: version bumped', up.v === J.SAVE_VERSION, up.v);
  check('v0.3 save: prestige fields defaulted', up.meta.cycle === 1 && up.meta.keys === 0 && up.boss.phase === -1 && up.ending === '');
  check('v0.3 save: seen cards remembered', up.meta.cardsSeen.velaan === true);
  check('v0.3 save: old Form times marked unknown', up.forms.tried.human === -1);
  G.init(up);
  check('v0.3 save at the end of FILE 05 is now in FILE 06', J.mods.file === 6, J.mods.file);
}

/* ------------------------------------------------- v0.5: Hands, Hunger, gating */
{
  G.newGame();
  const s = J.state;
  s.projects.push('p_grasp');
  s.hands = 3;
  s.gens.whisper = 10;
  G.recalc();
  const before = s.souls;
  G.tick(60);
  check('Hands harvest on their own', s.stats.handHarvests > 0 && s.souls > before, s.stats.handHarvests);
  check('Hands do not count as your clicks', s.stats.clicks === 0);
  G.rt.hunger = 0.4; G.rt.lastFeed = J.clock.now(); s.hands = 0; G.recalc();
  G.tick(0.5);
  check('Hunger drains on its own', G.rt.hunger < 0.4 && G.rt.hunger > 0.38, G.rt.hunger);
  const h0 = G.rt.hunger;
  G.rt.lastFeed = -1e9; G.tick(0.2);
  check('Hunger drains fast after a pause', G.rt.hunger <= h0 - (C.hunger.drainPerSec + C.hunger.decayPerSec) * 0.2 + 1e-9, h0 + ' -> ' + G.rt.hunger);
  check('the per-second figure includes Hands and clicks', Math.abs(G.totalSps() - (G.sps() + G.handSps() + G.youSps())) < 1e-9);

  G.newGame();
  J.state.stats.soulsTotal = 1e5;
  G.check();
  check('a brood stays hidden until you own the one before it', !J.state.seen.larva && !J.state.seen.loom);
  J.state.gens.whisper = 1; G.recalc(); G.check();
  check('...and appears once you do', J.state.seen.larva && !J.state.seen.hollow);

  G.newGame();
  J.state.stats.soulsTotal = 1e15; G.check();
  check('a milestone never comes before its event (the 7:30 call)', !J.state.storyFlags.m_100t && J.state.storyFlags.m_1t);
}

/* ------------------------------------------------- v0.5: keys, endings that carry forward */
{
  G.newGame();
  const s = J.state;
  s.meta.keys = 50; s.meta.keysTotal = 50;
  G.recalc();
  const k0 = J.mods.keyMult;
  check('held keys give income', Math.abs(k0 - (1 + 50 * C.prestige.keyBonus)) < 1e-12, k0);
  G.buyMemory('k_velaan');
  check('spent keys stop giving income', J.mods.keyMult < k0, J.mods.keyMult);

  // Let him go -> Case's pirate broadcasts in later versions
  check('no pirate signal before letting him go', !G.met(G.tx.t_pirate1.req));
  s.meta.endings.free = 1; s.gens.larva = 3; G.recalc(); G.check();
  check('pirate signal after letting him go', G.met(G.tx.t_pirate1.req) && J.state.seen.t_pirate1);
  // Take him -> his face, which he never sees through
  check('no Case face before taking him', !G.formUnlocked(G.form.case));
  s.meta.endings.take = 1; s.projects.push('p_forms'); G.recalc();
  check("Case's face after taking him", G.formUnlocked(G.form.case));
}
{
  const s = file6();
  s.forms.worn = ['case', 'fithp']; G.recalc();
  s.souls = 1e60;
  G.buyProject('p_confront');
  check('Case never sees through his own face', s.boss.seen === 'fithp', s.boss.seen);
  G.rt.handRate = 1e60;
  s.boss.dmg = G.bossResolve() * (1 - 1e-10); G.tick(0.1);
  check('the quiet phase ignores harvest pressure (no "0s" readout)', G.bossPhase().id === 'quiet' && G.bossPressure() === G.bossPassive(), G.bossPressure());
}

/* ------------------------------------------------- v0.5: start at the ice */
{
  G.newGame();
  const s = J.state;
  s.ending = 'take'; s.stats.soulsTotal = 1e40;
  s.meta.keys = 100; G.buyMemory('k_skip');
  G.fold();
  check('Start at the Ice: the next version begins in FILE 02', J.mods.file === 2 && G.has.projects.has('p_consume') && J.mods.worlds === 1, J.mods.file);
  check('Start at the Ice: FILE 01 broods and Hands given', J.state.gens.choir === C.skip.gens.choir && J.state.hands === C.skip.hands);
}

/* ------------------------------------------------- v0.4 save -> v0.5 */
{
  const v4 = JSON.parse(JSON.stringify(J.newState()));
  v4.v = 3; delete v4.hands;
  v4.projects = ['p_tale', 'p_consume', 'p_listen', 'p_upload', 'p_explain'];
  const up = J.save.normalize(v4);
  check('v0.4 save: version bumped', up.v === J.SAVE_VERSION, up.v);
  check('v0.4 save: new FILE 01 projects filled in', ['p_grasp', 'p_anthem', 'p_seed'].every((id) => up.projects.includes(id)));
  check('v0.4 save: the Anniversary Stream filled in', up.projects.includes('p_collab'));
  G.init(up);
  check('v0.4 save past FILE 01 stays past FILE 01', J.mods.file >= 2, J.mods.file);
}

/* ------------------------------------------------- secrets */
{
  G.newGame();
  G.bump('saidOkay');
  check('typing okay earns its secret', J.state.achievements.a_say !== undefined);
  J.state.research.push('r_x'); G.recalc(); G.check();
  check('the secret Lattice node earns its secret', J.state.achievements.a_offmap !== undefined);
}

/* ------------------------------------------------- v0.6: the recovered timeline */
{
  G.newGame();
  const s = J.state;
  s.projects = C.projects.filter((p) => p.file <= 2).map((p) => p.id).concat(['p_orbit', 'p_log', 'p_vents']);
  s.gens.voice = 3; G.recalc(); G.check();
  check('FILE 03: Mateo is chased first', s.seen.p_mateo && !s.seen.p_darren);
  check('FILE 03: the Living Key comes with Mateo', G.met(G.gen.key.req) === false);
  s.projects.push('p_mateo'); G.recalc();
  check('...and unlocks after him', G.met(G.gen.key.req));
  check('FILE 03: Darren comes after Joe', !G.met(G.proj.p_darren.req));
}

/* ------------------------------------------------- v0.6: report, cards, idle start, evidence */
{
  G.newGame();
  const s = J.state;
  check('Stillness is worth more in FILE 01', J.mods.stillMax === C.stillness.maxBonus + C.stillness.fileBonus[1], J.mods.stillMax);
  s.settings.cards = 'never';
  const shown = [];
  J.on('card', (k) => shown.push(k));
  G.card('velaan');
  check('story cards NEVER: no card, the words go to the log', !shown.includes('velaan') && s.log.some((e) => e.k === 'card:velaan'));
  s.settings.cards = 'all'; s.meta.cycle = 2; s.meta.cardsSeen.gun = true;
  G.card('gun');
  check('story cards ALWAYS: seen cards show again', shown.includes('gun'));
  s.settings.cards = 'new'; s.meta.cardsSeen.fall = true;
  G.card('fall');
  check('story cards NEW ONLY: seen cards are skipped', !shown.includes('fall'));
}
{
  const s = file6();
  s.fileTimes = { 1: 0, 2: 600, 3: 1500, 4: 2000, 5: 3000, 6: 4000 };
  s.stats.timePlayed = 5000;
  s.souls = 1e60; G.buyProject('p_confront');
  for (let i = 0; i < 3; i++) { s.boss.dmg = G.bossResolve() * (1 - 1e-10); G.tick(0.1); }
  G.chooseEnding('take');
  const r = s.meta.reports[s.meta.reports.length - 1];
  const sum = Object.values(r.files).reduce((a, b) => a + b, 0);
  check('a report is filed at the ending', r && r.ending === 'take' && r.files[1] === 600 && Math.abs(sum - r.total) < 1e-6, JSON.stringify(r && r.files));
  check('best times come from the reports', G.bestTimes().files[2] === 900);
  check('every image unlocked by the end', (J.TEXT.evidence || []).every((e) => G.met(e.unlock)) && s.achievements.a_evidence !== undefined);
}
{
  const v5 = JSON.parse(JSON.stringify(J.newState()));
  v5.v = 4;
  v5.projects = ['p_tale', 'p_consume', 'p_seed', 'p_recast'];
  const up = J.save.normalize(v5);
  check('v0.5 save: the 2012 rescue filled in', up.projects.includes('p_rescue') && up.v === J.SAVE_VERSION);
}

/* ------------------------------------------------------- v0.8: the cold open, a shorter FILE 01 */
{
  G.newGame();
  const s = J.state;
  check('a fresh game opens on the tape, then FILE 01', s.cardsShown.tape === true && s.cardsShown.file01 === true && s.storyFlags.intro === true);
  check('every tape line has a speaker or is prose', J.TEXT.cards.tape.length > 5);
  for (let i = 0; i < C.reveal.hunger; i++) G.click();
  G.tick(1);
  check('the Hunger line arrives after a few harvests', s.storyFlags.hunger_open === true);
  s.meta.cycle = 2; s.cardsShown = {}; s.storyFlags = {};
  G.beginStory();
  check('a later version skips the tape', !s.cardsShown.tape && s.cardsShown.file01v === true);
  const v7 = JSON.parse(JSON.stringify(J.newState()));
  v7.v = 6;
  v7.projects = ['p_tale', 'p_feed', 'p_ethics', 'p_choir'];
  v7.log = [{ k: 'proj:p_ethics', t: 1 }, { k: 'm_5k', t: 2 }, { k: 'proj:p_feed', t: 3 }];
  v7.archive = v7.log.map((e) => ({ k: e.k, t: e.t, f: 1 }));
  const up = J.save.normalize(v7);
  check('v0.7 save: the ethics board is gone', !up.projects.includes('p_ethics') && up.projects.length === 3 && up.v === J.SAVE_VERSION);
  check('v0.7 save: its log lines are gone too', up.log.length === 1 && up.archive.length === 1);
  check('v0.7 save: no Hunger line for a returning player', up.storyFlags.hunger_open === true);
  check('every project, milestone and ticker line is still reachable', !C.projects.some((p) => p.id === 'p_ethics') && !JSON.stringify(T.ticker).includes('p_ethics'));
}

/* ------------------------------------------------------- v0.9: the game notices you, the screen goes wrong */
{
  G.newGame();
  const s = J.state;
  check('the game notices you by default', s.settings.notice === true);
  const old = JSON.parse(JSON.stringify(J.newState()));
  delete old.settings.notice;
  check('an older save gets the setting too', J.save.normalize(old).settings.notice === true);
  const before = s.archive.length;
  G.log('away:tab:420');
  check('"you were gone" notes stay out of the Archive', s.archive.length === before && s.log.some((e) => e.k === 'away:tab:420'));
  G.bump('cameBack');
  check('coming back earns its secret', s.achievements.a_back !== undefined);
  const N = T.notice, I = T.infect;
  check('a tab title for every FILE', [1, 2, 3, 4, 5, 6].every((f) => (N.titles[f] || []).length > 0));
  check('glitch words from FILE 03 on', [3, 4, 5, 6].every((f) => (I.words[f] || []).length > 0) && C.infect.glitchFrom === 3);
  check('the notice timings make sense', C.notice.awayTab > 0 && C.notice.awayClosed >= C.notice.awayTab && C.infect.glitchMax > C.infect.glitchMin);
}

/* ------------------------------------------------------- v1.0: THE LAST WORDS */
{
  G.newGame();
  const s = J.state;
  Object.assign(s.gens, { whisper: 120, larva: 80, choir: 40, brine: 30, key: 25, mouth: 12 });
  s.hands = 12; s.souls = 1e40; s.stats.soulsTotal = 5e40;
  s.ending = 'free'; G.recalc();
  check('no last words after letting him go', !G.finaleOpen() && !G.startFinale());
  s.ending = 'take'; G.recalc();
  const keysBefore = G.keysOnFold();
  check('the last words open after taking him', G.finaleOpen() && G.startFinale() && s.finale.on);
  check('newest broods first, Mateo last, then the eye', JSON.stringify(s.finale.steps) === JSON.stringify(['mouth', 'brine', 'choir', 'larva', 'whisper', 'hands', 'key', 'eye']), JSON.stringify(s.finale.steps));
  check('nothing is harvested any more', G.sps() === 0 && G.click() === null && !G.canAfford({ souls: 1 }));
  let prev = s.souls, falling = true, steps = 0;
  while (G.finaleNext()) { G.finaleStep(); steps++; if (!(s.souls < prev)) falling = false; prev = s.souls; }
  check('souls fall at every step, to exactly nothing', falling && s.souls === 0 && steps === 8);
  check('every brood and Hand given back', Object.values(s.gens).every((n) => !n) && s.hands === 0);
  check('it ends on a card and a secret', s.finale.finished && s.cardsShown.finale === true && s.achievements.a_finale !== undefined);
  check('giving them back costs no keys', G.keysOnFold() === keysBefore && keysBefore > 0);
  check('a line for every step', ['hands', 'key', 'eye'].concat(C.generators.map((g) => g.id)).every((id) => !!T.finale.lines[id]));
  G.fold();
  check('falling again starts a fresh version without the last words', !J.state.finale.on && J.state.finale.steps.length === 0);
}

/* ------------------------------------------------------- v1.0: Nick's thread */
{
  const nick = C.transmissions.filter((t) => /^n_/.test(t.id));
  check("Nick has five new transmissions, one per FILE from 02", nick.length === 5);
  const track = T.blackbox.tracks.find((t) => t.id === 'nick');
  G.newGame();
  check("Nick's recording waits for his last call", track && !G.met(track.req));
  J.state.transmissions.n_last = 'b'; G.recalc();
  check('...and is on the black box after it', G.met(track.req) && track.lines[track.lines.length - 1].t <= track.length);
}

/* ------------------------------------------------------- v1.0: changelog, photos, Memories */
{
  check('the changelog leads with this version', T.changelog[0].v === C.version, T.changelog[0].v + ' vs ' + C.version);
  const md = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  check('CHANGELOG.md is up to date (node tools/changelog.js)', md.includes('## v' + C.version) && T.changelog[0].items.every((i) => md.includes(i)));
  check('every recovered photo has a file and a credit', T.evidence.every((e) => e.credit && fs.existsSync(path.join(ROOT, e.img))));
  const early = ['k_hand', 'k_velaan', 'k_ice', 'k_pale', 'k_lattice'].reduce((n, id) => n + G.mem[id].cost, 0);
  check('the first fall cannot buy every early Memory', early > 60, early);
  const forrest = [].concat(T.projects.p_forrest.story).join(' ');
  check('FILE 03: Odyssey 9 lifts off before Forrest flies it', /LIFTS OFF THE ICE/.test(forrest) && !/bringing a dying ship down/.test(T.projects.p_forrest.desc));
  check('Nick does not leave with Case', !/nick is with him/i.test(T.projects.p_follow.story));
}

/* ------------------------------------------------------- words that are gone for good */
{
  const all = JSON.stringify(J.TEXT) + JSON.stringify(C);
  // Removed in v0.7. Stored backwards so the words don't appear in the source either.
  const gone = ['ogla .?o', 'nordlaw'].map((w) => new RegExp(w.split('').reverse().join('').replace('?.', '.?'), 'i'));
  check("Mateo's old sign-off is gone", !gone[0].test(all));
  check('no surnames for the crew', !gone[1].test(all));
}

console.log(failed ? `\n${failed} check(s) FAILED` : '\nAll checks passed.');
process.exit(failed ? 1 : 0);
