/* ============================================================================
 *  JUPITER 2011 — BALANCE & SETTINGS  (js/config.js)
 * ============================================================================
 *
 *  EVERY cost, rate, multiplier and timer in the game lives in this file.
 *  To rebalance, change numbers here and refresh the page. Nothing else needs
 *  to be touched. The effect text on buttons ("Whispers x2") is generated from
 *  these numbers, so it always matches.
 *
 *  All the WORDS (names, descriptions, story text) live in js/content.js,
 *  matched to the entries below by their `id`.
 *
 *  After rebalancing, `node tools/simulate.js` shows the new pacing.
 *
 *  Quick glossary
 *  --------------
 *  souls        main currency. Harvested by clicking the eye and by broods.
 *  echoes       research currency (FILE 02+). Spent in the Lattice.
 *  worlds       subjugated planets. Each is assigned a job: Harvest, Swarm or Listen.
 *  brood        a generator. Makes souls (and sometimes echoes) every second.
 *  file         a stage of the story. FILE 01, FILE 02, ...
 *  hunger       the click combo meter. Click steadily to build it.
 *  stillness    the idle meter. Fills while you DON'T click; boosts broods.
 *  pale soul    the random golden-cookie-style bonus.
 *  transmission a message you can answer one of two ways. Never times out.
 *
 *  Requirement objects ("req")
 *  ---------------------------
 *  Many entries have a `req` that must be met before they appear. Every key
 *  inside a req must be true at the same time. Supported keys:
 *     soulsTotal: N        souls harvested this run (lifetime) >= N
 *     clicks: N            hand-harvests >= N
 *     crits: N             critical harvests >= N
 *     hungerMaxed: N       times the hunger meter was filled >= N
 *     gensTotal: N         total broods owned >= N
 *     gen: { id: N }       own at least N of that brood (several allowed)
 *     project: 'id'        that project is done (or an array of ids)
 *     research: 'id'       that Lattice node is learned (or an array)
 *     transmission: 'id'   that transmission has been answered (or an array)
 *     conquered: N         number of worlds taken with the SUBJUGATE button >= N
 *     took: 'id'           that world / star system has been taken
 *     voyage: 1            Odyssey 9 has arrived at Europa (FILE 02)
 *     boss: 1              Case's last ship has been beaten (FILE 06)
 *     ending: 1            an ending has been chosen this cycle (FILE 06)
 *     endings: 'take'      that ending ('take' or 'free') was chosen in ANY cycle
 *     hands: N             you have grown at least N Hands
 *     cycle: N             this is version N of the story (or later)
 *     file: N              current FILE (stage) >= N
 *
 *  Effect objects ("effects")
 *  --------------------------
 *  Upgrades, projects, Lattice nodes and transmission answers have effects:
 *     { genMult: 'id', x: 2 }       that brood produces x times more
 *     { fileMult: 1, x: 3 }         every brood from FILE 1 produces x times more
 *     { allGenMult: 1.5 }           every brood produces x times more
 *     { clickMult: 2 }              base harvest value x2
 *     { clickSps: 0.02 }            each harvest ALSO gives 2% of souls/sec
 *     { critChance: 0.03 }          +3 percentage points crit chance
 *     { critMult: 5 }               crits multiply by 5 more (10 -> 15)
 *     { hungerMax: 0.25 }           hunger meter can go 0.25 higher (x1.5 -> x1.75)
 *     { stillMax: 0.1 }             full stillness gives +10 percentage points more
 *     { globalMult: 1.5 }           ALL soul income (broods and clicks) x1.5
 *     { echoMult: 2 }               echo income x2
 *     { costMult: 0.9 }             brood prices x0.9 (10% cheaper)
 *     { paleInterval: 0.7 }         pale souls appear more often (interval x0.7)
 *     { paleLifetime: 2 }           pale souls stay on screen twice as long
 *     { paleValue: 1.5 }            pale soul rewards x1.5
 *     { paleAuto: 0.5 }             missed pale souls are auto-caught at 50% value
 *     { worlds: 1 }                 +1 subjugated world
 *     { file: 2 }                   advance the story to FILE 2
 *     { formSlots: 1 }              wear one more Form at the same time (FILE 05)
 *     { bossResolve: 0.5 }          Case's resolve (the fight's health) x0.5 (FILE 06)
 *     { handSpeed: 2 }              Hands harvest twice as often
 *     { handPower: 2 }              each Hand harvest is worth twice as much
 *     { unlock: 'lattice' }         reveal a feature: 'ticker', 'lattice', 'echoes',
 *                                   'stillness', 'voyage', 'map', 'blackbox',
 *                                   'forms', 'galaxy', 'boss', 'hands', 'sleep'
 * ========================================================================== */

window.J = window.J || {};

J.CONFIG = {

  /* ---------------------------------------------------------------- VERSION */
  version: '1.0.0',          // shown in Settings. Bump when you release.

  logMax: 50,                // entries kept in the on-screen log (everything is kept in the Archive)

  // Your own link, shown under ABOUT in Settings. Leave `link` empty to hide it
  // (its secret achievement is hidden too).
  creator: { name: '@merrickryman', link: 'https://instagram.com/merrickryman' },
  // A tip jar, shown under ABOUT and on the end-of-version report. Leave `link` empty to hide it.
  support: { name: 'ko-fi.com/roboryman', link: 'https://ko-fi.com/roboryman' },
  // The game's public address, printed on the share card.
  url: 'https://roboryman.github.io/Jupiter2011/',

  /* ------------------------------------------------------------------- TIME */
  time: {
    tickMs: 100,               // how often the game logic runs (ms). 100 = 10x per second.
    uiMs: 100,                 // how often numbers on screen refresh (ms).
    // A backgrounded (but still open) tab keeps earning. When you come back,
    // the game catches up on the real time that passed, up to this limit.
    // A CLOSED tab earns nothing (no offline progress, as per the spec).
    maxCatchUpSeconds: 24 * 3600,
  },

  /* ------------------------------------------------------------------- SAVE */
  save: {
    key: 'jupiter2011.save',       // localStorage key
    backupKey: 'jupiter2011.save.bak',
    autosaveSeconds: 30,
    exportPrefix: 'J2011:',        // export codes start with this
  },

  // A fresh game starts with only the eye, the souls and the log. The rest of
  // the screen appears as it becomes useful (first version only; later
  // versions and saves past FILE 01 show everything they have).
  reveal: {
    hunger: 15,                // hand-harvests before the HUNGER meter appears
    tabs: 1,                   // broods owned before the tab row appears
    hint: 1,                   // broods owned before the NEXT bar appears
    buyAmount: 10,             // broods owned before the x1 / x10 / x25 / MAX buttons appear
  },

  // THE GAME NOTICES YOU (v0.9). Can be turned off in Settings.
  notice: {
    awayTab: 120,              // seconds the tab must be hidden before "you were gone..." is logged
    awayClosed: 300,           // seconds the game must be closed before it is logged on the next visit
    titleEvery: 6,             // seconds between tab-title lines while the tab is hidden
  },

  // THE SCREEN GOES WRONG (v0.9), from FILE 03 on. Needs Animations and Screen effects.
  infect: {
    glitchFrom: 3,             // first FILE where labels flicker to the wrong word
    glitchMin: 18,             // seconds between flickers (random in range)
    glitchMax: 40,
    glitchMs: 160,             // how long one flicker lasts
  },

  // THE LAST WORDS (v1.0), after the 'take' ending.
  finale: {
    stepGap: 1.8,              // seconds before the next voice can be given back
  },

  /* -------------------------------------------------------------- HARVEST */
  click: {
    base: 1,                   // souls per click before any upgrades
  },

  crit: {
    chance: 0.01,              // 1% of harvests are critical
    mult: 10,                  // critical clicks are worth x10
  },

  // HUNGER — the harvest combo. Every harvest (yours or a Hand's) adds
  // `perHarvest` to the meter, up to `max`. Harvest value is multiplied by
  // (1 + meter). The meter always drains by `drainPerSec`, so it only grows
  // while you harvest faster than that; after `decayDelay` seconds with no
  // harvest at all it drains by `decayPerSec` more.
  //   0.012 per harvest vs 0.025 drain: about 2 harvests a second to hold it.
  hunger: {
    perHarvest: 0.012,
    max: 0.5,                  // 0.5 -> harvests worth up to x1.5
    drainPerSec: 0.025,
    decayDelay: 1.0,
    decayPerSec: 0.5,
  },

  // HANDS — auto-harvesters (FILE 01+, after "Grow a Hand"). Each Hand
  // harvests on its own every `interval` seconds, worth `power` of one of
  // your harvests (hunger and crits included). They feed Hunger but never
  // break Stillness. Speed upgrades (handSpeed) make them much faster.
  hands: {
    max: 12,                   // most Hands you can grow
    cost: 60,                  // price of the first Hand
    growth: 3.2,               // each Hand costs this much more than the last
    interval: 12,              // seconds between harvests for each Hand at first
    power: 0.1,                // a Hand harvest = 10% of one of yours
  },

  // SKIP AHEAD (the Memory "Start at the Ice"): new versions begin in FILE 02
  // with FILE 01 done, these broods owned and these souls in hand.
  skip: {
    gens: { whisper: 30, larva: 25, hollow: 20, loom: 15, choir: 12 },
    hands: 4,
    souls: 2e6,
  },

  // STILLNESS — the idle counterpart to hunger ("we hold very still").
  // Unlocked by the project "Learn to Wait". While you are NOT harvesting,
  // the meter fills; brood income is multiplied by (1 + meter * maxBonus).
  // While you ARE harvesting it drains slowly, so short bursts of clicking
  // only dent it (mixing both play styles is never punished).
  // The eye's lids close as the meter fills.
  stillness: {
    delay: 1.5,                // seconds after your last harvest that still count as "harvesting"
    fillSeconds: 45,           // seconds to go from empty to full while you leave the eye alone
    drainSeconds: 40,          // seconds of non-stop harvesting to empty a full meter
    maxBonus: 0.5,             // full meter = +50% brood income (stillMax effects add to this)
    fileBonus: { 1: 0.5 },     // extra Stillness bonus while in that FILE (a gentler idle start)
  },

  /* ------------------------------------------------------------ PALE SOULS */
  // The random bonus. Appears somewhere on screen; click it (or press G).
  pale: {
    firstDelay: 150,           // seconds into a fresh game before the first one
    minInterval: 150,          // seconds between appearances (random in range)
    maxInterval: 300,
    lifetime: 20,              // seconds it stays on screen
    // Reward table. `weight` = relative chance. Rewards:
    //   glut   : instant souls = max(souls/sec * seconds, harvest value * clicks)
    //   frenzy : all soul income x mult for `seconds`
    //   gorge  : harvest (click) value x mult for `seconds`
    //   echo   : instant echoes = max(echoes/sec * seconds, minimum)   (needs echoes unlocked)
    rewards: {
      glut:   { weight: 45, seconds: 90, clicks: 40 },
      frenzy: { weight: 35, mult: 5, seconds: 30 },
      gorge:  { weight: 20, mult: 10, seconds: 15 },
      echo:   { weight: 25, seconds: 120, minimum: 15 },
    },
  },

  /* -------------------------------------------------------- GLOBAL BONUSES */
  achievementBonus: 0.01,      // each achievement: +1% all soul income (additive)

  // WORLDS — every subjugated world does one job. New worlds start on HARVEST.
  // Reassigning is free and instant (FILE 04 onward).
  worlds: {
    harvestBonus: 0.25,        // each HARVEST world: +25% all soul income (additive)
    listenBonus: 0.25,         // each LISTEN world: +25% echo income (additive)
    swarmDiscount: 0.95,       // each SWARM world: brood prices x0.95 (stacks: 4 worlds = x0.81)
  },

  // VOYAGE (FILE 02) — Odyssey 9 launches on 28 Nov 2008 and takes a fixed
  // 999 days (a Hohmann-style transfer, about 2 years 9 months) to reach
  // Europa on 24 Aug 2011. Production does not change that. While the Kies
  // are awake, the calendar runs at `awakeDaysPerSec`; once 'sleep' is
  // unlocked (Whisper to the Navigation Computer), SLEEP skips the rest of
  // the trip. Nothing is harvested while asleep; the hive wakes with full
  // Hunger (which will not drain for `wakeGrace` seconds) and full Stillness.
  voyage: {
    launch: Date.UTC(2008, 10, 28),  // 28 NOV 2008
    days: 999,                       // -> 24 AUG 2011
    awakeDaysPerSec: 1.8,            // ~9 minutes if you stay awake the whole way
    wakeGrace: 6,
    sleepSeconds: 18,                // the sleep scene, if you sleep from the launch (less from later on)
  },

  // FORMS (FILE 05) — wear the face of a species you have taken. Only worn
  // Forms apply. Swapping is free. `from` = requirement to unlock it.
  forms: {
    slots: 1,
    list: [
      { id: 'velaani',    from: { project: 'p_consume' }, effects: [{ stillMax: 0.5 }, { paleInterval: 0.8 }] },
      { id: 'human',      from: { took: 'earth' },        effects: [{ clickMult: 25 }, { hungerMax: 1 }] },
      { id: 'trisolaran', from: { took: 'alphacenA' },    effects: [{ echoMult: 3 }] },
      { id: 'fithp',      from: { took: 'alphacenB' },    effects: [{ costMult: 0.75 }] },
      { id: 'hush',       from: { took: 'barnard' },      effects: [{ paleAuto: 1 }, { paleInterval: 0.6 }, { stillMax: 0.5 }] },
      { id: 'choral',     from: { took: 'eridani' },      effects: [{ globalMult: 1.5 }] },
      // Only after you have taken Case (any version). Case never sees through his own face.
      { id: 'case',       from: { endings: 'take', project: 'p_forms' }, hidden: true, effects: [{ clickMult: 5 }, { critChance: 0.05 }, { critMult: 10 }] },
    ],
  },

  // THE LAST SHIP (FILE 06) — the fight with Case, in three phases.
  // Each phase has a `resolve` (its health). Your PRESSURE wears it down:
  //   broods: souls/sec from broods count this much per soul
  //   hand:   souls from harvesting by hand (and Pale Soul gluts) count this much
  //   echoes: echoes/sec count this much per echo
  // Case counters you: at the start of each phase he "sees through" the Form
  // you wore longest in the phase before (phase 1: the Form you wear when the
  // fight starts). A seen Form gives no bonus and its pressure is x seenMult.
  // Each phase has one `weak` Form whose pressure is x weakMult.
  // The fight cannot be lost, and nothing in it is timed.
  boss: {
    seenMult: 0.25,
    weakMult: 2.5,
    phases: [
      { id: 'unreached', resolve: 1.2e41, broods: 1, hand: 1, echoes: 0, weak: 'fithp' },
      { id: 'quiet',     resolve: 3e15, broods: 0, hand: 0, echoes: 1, weak: 'trisolaran' },
      { id: 'gun',       resolve: 1e41, broods: 1, hand: 3, echoes: 0, weak: 'human' },
    ],
  },

  // PRESTIGE — after the ending you can FALL AGAIN: the hive folds into a seed
  // and the story starts over from FILE 01. You earn KEYS:
  //    keys = floor(keyScale * (souls harvested this cycle / keyUnit) ^ keyPower)
  // Every key you HOLD gives +keyBonus to all soul AND echo income. Keys are
  // also spent on MEMORIES (below), which never reset — but a spent key no
  // longer gives its bonus. Hold them, or spend them: your choice.
  // Kept when you fall again: keys, memories, achievements, settings and the
  // recordings of earlier cycles. Everything else starts over.
  prestige: {
    keyScale: 4,
    keyUnit: 8e38,
    keyPower: 0.5,
    keyBonus: 0.02,
    keepRecordings: 5,        // recordings of earlier cycles kept in the black box
    // Caption cards that still show in later cycles (the rest only show once ever).
    replayCards: ['file01v', 'file02', 'file03', 'file04', 'file05', 'file06', 'fold', 'end_take', 'end_free', 'epilogue'],
  },

  // MEMORIES — permanent upgrades bought with KEYS (in the KEYS tab).
  memories: [
    // Priced so the first fall (~50 keys) buys two or three of the early ones, not all of them.
    { id: 'k_hand',    cost: 8,   effects: [{ clickMult: 2 }, { handPower: 1.25 }] },
    { id: 'k_velaan',  cost: 12,  effects: [{ fileMult: 1, x: 2 }] },
    { id: 'k_ice',     cost: 20,  effects: [{ fileMult: 2, x: 2 }, { unlock: 'sleep' }] },
    { id: 'k_pale',    cost: 15,  effects: [{ paleInterval: 0.75 }, { paleAuto: 0.5 }] },
    { id: 'k_lattice', cost: 25,  effects: [{ echoMult: 1.5 }] },
    { id: 'k_keys',    cost: 30,  effects: [{ critChance: 0.03 }, { critMult: 3 }] },
    { id: 'k_still',   cost: 30,  effects: [{ stillMax: 0.25 }] },
    { id: 'k_ship',    cost: 45,  effects: [{ fileMult: 3, x: 2 }, { fileMult: 4, x: 2 }] },
    { id: 'k_skip',    cost: 35,  special: 'skip', effects: [] },   // see `skip` above
    { id: 'k_faces',   cost: 55,  effects: [{ formSlots: 1 }] },
    { id: 'k_stars',   cost: 70,  effects: [{ fileMult: 5, x: 2 }, { fileMult: 6, x: 2 }] },
    { id: 'k_case',    cost: 80,  effects: [{ bossResolve: 0.5 }] },
    { id: 'k_many',    cost: 120, effects: [{ globalMult: 1.5 }, { echoMult: 1.5 }] },
  ],

  /* ---------------------------------------------------------------- BROODS */
  // cost      : price of the first one
  // rate      : souls per second, each (before multipliers)
  // echo      : echoes per second, each (optional)
  // growth    : each purchase multiplies the price by this (optional, else default)
  // req       : extra requirement before it can appear (see top of file)
  // The brood appears once its req is met AND you have harvested
  // `revealFraction` of its price in total.
  broodGrowth: 1.15,
  revealFraction: 0.4,

  generators: [
    // ---------------- FILE 01 — THE NEXUS ----------------
    { id: 'whisper',   file: 1, cost: 15,      rate: 0.2 },
    { id: 'larva',     file: 1, cost: 120,     rate: 1.5 },
    { id: 'hollow',    file: 1, cost: 700,     rate: 8,      req: { project: 'p_face' } },
    { id: 'loom',      file: 1, cost: 5000,    rate: 40 },
    { id: 'choir',     file: 1, cost: 35000,   rate: 250,    req: { project: 'p_choir' } },

    // ---------------- FILE 02 — UNDER THE ICE ----------------
    { id: 'brine',     file: 2, cost: 3e5,     rate: 2000,   req: { file: 2 } },
    { id: 'vent',      file: 2, cost: 2.5e6,   rate: 13000,  req: { file: 2 } },
    { id: 'icechoir',  file: 2, cost: 2e7,     rate: 80000,  echo: 0.1, req: { project: 'p_listen' } },
    { id: 'swarm',     file: 2, cost: 1.6e8,   rate: 5e5,    echo: 0.4, req: { project: 'p_hide' } },
    { id: 'mimic',     file: 2, cost: 1.3e9,   rate: 3e6,    req: { project: 'p_decode' } },

    // ---------------- FILE 03 — ODYSSEY 9 ----------------
    { id: 'stowaway',  file: 3, cost: 1.2e12,    rate: 1.2e9,  req: { file: 3 } },
    { id: 'duct',      file: 3, cost: 9.6e12,    rate: 7.2e9,  req: { project: 'p_orbit' } },
    { id: 'voice',     file: 3, cost: 7.8e13,  rate: 4.35e10,  echo: 4,  req: { project: 'p_vents' } },
    { id: 'key',       file: 3, cost: 6e14,    rate: 2.61e11, req: { project: 'p_mateo' } },

    // ---------------- FILE 04 — THE RECORDING ----------------
    { id: 'recording', file: 4, cost: 6e16,    rate: 9e12, req: { file: 4 } },
    { id: 'reaction',  file: 4, cost: 4.8e17,  rate: 5.4e13,   echo: 25, req: { project: 'p_upload' } },
    { id: 'neighbor',  file: 4, cost: 3.9e18,  rate: 3.24e14, req: { project: 'p_neighbors' } },
    { id: 'official',  file: 4, cost: 3e19,  rate: 1.95e15, req: { project: 'p_officials' } },
    { id: 'launch',    file: 4, cost: 2.4e20,  rate: 1.17e16, req: { project: 'p_space' } },

    // ---------------- FILE 05 — THE REACH ----------------
    { id: 'seedship',  file: 5, cost: 9.921e23,    rate: 6.052e18,   req: { file: 5 } },
    { id: 'fleet',     file: 5, cost: 4.559e24,    rate: 2.735e19,   echo: 400,  req: { project: 'p_leave' } },
    { id: 'hiveworld', file: 5, cost: 2.887e25,  rate: 1.587e20, req: { project: 'p_follow' } },
    { id: 'swallower', file: 5, cost: 3.632e27,    rate: 7.198e21, req: { took: 'barnard' } },
    { id: 'chorus',    file: 5, cost: 6.008e29,    rate: 5.249e23, echo: 5000, req: { project: 'p_sing' } },

    // ---------------- FILE 06 — I'M STILL OUT HERE ----------------
    { id: 'beacon',    file: 6, cost: 1e33,      rate: 1e26,     req: { file: 6 } },
    { id: 'arm',       file: 6, cost: 8e33,      rate: 6e26,     echo: 1e5,  req: { project: 'p_unreached' } },
    { id: 'nebula',    file: 6, cost: 2e35,      rate: 1e28,     req: { took: 'carina' } },
    { id: 'mouth',     file: 6, cost: 5e36,      rate: 2e29,     echo: 1e6,  req: { project: 'p_core' } },
  ],

  /* -------------------------------------------------------------- UPGRADES */
  // One-time purchases (souls). They appear when `req` is met.
  upgrades: [
    // Brood upgrades: x2 at 5 owned (price 8x the brood), x2 more at 15 owned (60x).
    { id: 'u_whisper1',   cost: 120,      req: { gen: { whisper: 5 } },    effects: [{ genMult: 'whisper', x: 2 }] },
    { id: 'u_whisper2',   cost: 900,      req: { gen: { whisper: 15 } },   effects: [{ genMult: 'whisper', x: 2 }] },
    { id: 'u_larva1',     cost: 960,      req: { gen: { larva: 5 } },      effects: [{ genMult: 'larva', x: 2 }] },
    { id: 'u_larva2',     cost: 7200,     req: { gen: { larva: 15 } },     effects: [{ genMult: 'larva', x: 2 }] },
    { id: 'u_hollow1',    cost: 5600,     req: { gen: { hollow: 5 } },     effects: [{ genMult: 'hollow', x: 2 }] },
    { id: 'u_hollow2',    cost: 42000,    req: { gen: { hollow: 15 } },    effects: [{ genMult: 'hollow', x: 2 }] },
    { id: 'u_loom1',      cost: 40000,    req: { gen: { loom: 5 } },       effects: [{ genMult: 'loom', x: 2 }] },
    { id: 'u_loom2',      cost: 3e5,    req: { gen: { loom: 15 } },      effects: [{ genMult: 'loom', x: 2 }] },
    { id: 'u_choir1',     cost: 2.8e5,    req: { gen: { choir: 5 } },      effects: [{ genMult: 'choir', x: 2 }] },
    { id: 'u_choir2',     cost: 2.1e6,    req: { gen: { choir: 15 } },     effects: [{ genMult: 'choir', x: 2 }] },
    { id: 'u_brine1',     cost: 2.4e6,    req: { gen: { brine: 5 } },      effects: [{ genMult: 'brine', x: 2 }] },
    { id: 'u_brine2',     cost: 1.8e7,    req: { gen: { brine: 15 } },     effects: [{ genMult: 'brine', x: 2 }] },
    { id: 'u_vent1',      cost: 2e7,      req: { gen: { vent: 5 } },       effects: [{ genMult: 'vent', x: 2 }] },
    { id: 'u_vent2',      cost: 1.5e8,    req: { gen: { vent: 15 } },      effects: [{ genMult: 'vent', x: 2 }] },
    { id: 'u_icechoir1',  cost: 1.6e8,    req: { gen: { icechoir: 5 } },   effects: [{ genMult: 'icechoir', x: 2 }] },
    { id: 'u_icechoir2',  cost: 1.2e9,    req: { gen: { icechoir: 15 } },  effects: [{ genMult: 'icechoir', x: 2 }] },
    { id: 'u_swarm1',     cost: 1.28e9,   req: { gen: { swarm: 5 } },      effects: [{ genMult: 'swarm', x: 2 }] },
    { id: 'u_swarm2',     cost: 9.6e9,    req: { gen: { swarm: 15 } },     effects: [{ genMult: 'swarm', x: 2 }] },
    { id: 'u_mimic1',     cost: 1.04e10,  req: { gen: { mimic: 5 } },      effects: [{ genMult: 'mimic', x: 2 }] },
    { id: 'u_mimic2',     cost: 7.8e10,   req: { gen: { mimic: 15 } },     effects: [{ genMult: 'mimic', x: 2 }] },
    { id: 'u_stowaway1',  cost: 9.6e12,     req: { gen: { stowaway: 5 } },   effects: [{ genMult: 'stowaway', x: 2 }] },
    { id: 'u_stowaway2',  cost: 7.2e13,     req: { gen: { stowaway: 15 } },  effects: [{ genMult: 'stowaway', x: 2 }] },
    { id: 'u_duct1',      cost: 7.68e13,   req: { gen: { duct: 5 } },       effects: [{ genMult: 'duct', x: 2 }] },
    { id: 'u_duct2',      cost: 5.76e14,   req: { gen: { duct: 15 } },      effects: [{ genMult: 'duct', x: 2 }] },
    { id: 'u_voice1',     cost: 6.24e14,   req: { gen: { voice: 5 } },      effects: [{ genMult: 'voice', x: 2 }] },
    { id: 'u_voice2',     cost: 4.68e15,   req: { gen: { voice: 15 } },     effects: [{ genMult: 'voice', x: 2 }] },
    { id: 'u_key1',       cost: 4.8e15,     req: { gen: { key: 5 } },        effects: [{ genMult: 'key', x: 2 }] },
    { id: 'u_key2',       cost: 3.6e16,     req: { gen: { key: 15 } },       effects: [{ genMult: 'key', x: 2 }] },
    { id: 'u_recording1', cost: 4.8e17,   req: { gen: { recording: 5 } },  effects: [{ genMult: 'recording', x: 2 }] },
    { id: 'u_recording2', cost: 3.6e18,   req: { gen: { recording: 15 } }, effects: [{ genMult: 'recording', x: 2 }] },
    { id: 'u_reaction1',  cost: 3.84e18,  req: { gen: { reaction: 5 } },   effects: [{ genMult: 'reaction', x: 2 }] },
    { id: 'u_reaction2',  cost: 2.88e19,  req: { gen: { reaction: 15 } },  effects: [{ genMult: 'reaction', x: 2 }] },
    { id: 'u_neighbor1',  cost: 3.12e19,  req: { gen: { neighbor: 5 } },   effects: [{ genMult: 'neighbor', x: 2 }] },
    { id: 'u_neighbor2',  cost: 2.34e20,  req: { gen: { neighbor: 15 } },  effects: [{ genMult: 'neighbor', x: 2 }] },
    { id: 'u_official1',  cost: 2.4e20,  req: { gen: { official: 5 } },   effects: [{ genMult: 'official', x: 2 }] },
    { id: 'u_official2',  cost: 1.8e21,  req: { gen: { official: 15 } },  effects: [{ genMult: 'official', x: 2 }] },
    { id: 'u_launch1',    cost: 1.92e21,  req: { gen: { launch: 5 } },     effects: [{ genMult: 'launch', x: 2 }] },
    { id: 'u_seedship1',  cost: 7.937e24,     req: { gen: { seedship: 5 } },   effects: [{ genMult: 'seedship', x: 2 }] },
    { id: 'u_seedship2',  cost: 5.952e25,     req: { gen: { seedship: 15 } },  effects: [{ genMult: 'seedship', x: 2 }] },
    { id: 'u_fleet1',     cost: 3.647e25,   req: { gen: { fleet: 5 } },      effects: [{ genMult: 'fleet', x: 2 }] },
    { id: 'u_fleet2',     cost: 2.735e26,   req: { gen: { fleet: 15 } },     effects: [{ genMult: 'fleet', x: 2 }] },
    { id: 'u_hiveworld1', cost: 2.31e26,  req: { gen: { hiveworld: 5 } },  effects: [{ genMult: 'hiveworld', x: 2 }] },
    { id: 'u_hiveworld2', cost: 1.732e27,  req: { gen: { hiveworld: 15 } }, effects: [{ genMult: 'hiveworld', x: 2 }] },
    { id: 'u_swallower1', cost: 2.906e28,     req: { gen: { swallower: 5 } },  effects: [{ genMult: 'swallower', x: 2 }] },
    { id: 'u_swallower2', cost: 2.179e29,     req: { gen: { swallower: 15 } }, effects: [{ genMult: 'swallower', x: 2 }] },
    { id: 'u_chorus1',    cost: 4.806e30,   req: { gen: { chorus: 5 } },     effects: [{ genMult: 'chorus', x: 2 }] },
    { id: 'u_chorus2',    cost: 3.605e31,   req: { gen: { chorus: 15 } },    effects: [{ genMult: 'chorus', x: 2 }] },
    { id: 'u_launch2',    cost: 1.44e22,  req: { gen: { launch: 15 } },    effects: [{ genMult: 'launch', x: 2 }] },
    { id: 'u_beacon1',    cost: 8e33,      req: { gen: { beacon: 5 } },     effects: [{ genMult: 'beacon', x: 2 }] },
    { id: 'u_beacon2',    cost: 6e34,      req: { gen: { beacon: 15 } },    effects: [{ genMult: 'beacon', x: 2 }] },
    { id: 'u_arm1',       cost: 6.4e34,    req: { gen: { arm: 5 } },        effects: [{ genMult: 'arm', x: 2 }] },
    { id: 'u_arm2',       cost: 4.8e35,    req: { gen: { arm: 15 } },       effects: [{ genMult: 'arm', x: 2 }] },
    { id: 'u_nebula1',    cost: 1.6e36,    req: { gen: { nebula: 5 } },     effects: [{ genMult: 'nebula', x: 2 }] },
    { id: 'u_nebula2',    cost: 1.2e37,    req: { gen: { nebula: 15 } },    effects: [{ genMult: 'nebula', x: 2 }] },
    { id: 'u_mouth1',     cost: 4e37,      req: { gen: { mouth: 5 } },      effects: [{ genMult: 'mouth', x: 2 }] },
    { id: 'u_mouth2',     cost: 3e38,      req: { gen: { mouth: 15 } },     effects: [{ genMult: 'mouth', x: 2 }] },

    // Harvest (click) upgrades
    { id: 'u_click1',  cost: 150,     req: { clicks: 60 },    effects: [{ clickMult: 1.5 }] },
    { id: 'u_click2',  cost: 2500,    req: { clicks: 150 },   effects: [{ clickSps: 0.005 }] },
    { id: 'u_click3',  cost: 60000,   req: { clicks: 500 },   effects: [{ clickSps: 0.005 }] },
    { id: 'u_click4',  cost: 2e7,     req: { clicks: 1200 },  effects: [{ clickMult: 3 }, { clickSps: 0.005 }] },
    { id: 'u_click5',  cost: 5e15,    req: { clicks: 3000 },  effects: [{ clickMult: 5 }] },
    { id: 'u_crit1',   cost: 5000,    req: { crits: 5 },      effects: [{ critChance: 0.02 }] },
    { id: 'u_crit2',   cost: 2e6,     req: { crits: 60 },     effects: [{ critMult: 5 }] },
    { id: 'u_crit3',   cost: 5e16,    req: { crits: 200 },    effects: [{ critMult: 3 }] },
    { id: 'u_hunger1', cost: 8000,    req: { hungerMaxed: 1 },effects: [{ hungerMax: 0.25 }] },

    // Hands (auto-harvest) speed
    { id: 'u_hand1',   cost: 600,     req: { hands: 2 },      effects: [{ handSpeed: 2 }] },
    { id: 'u_hand2',   cost: 4e4,     req: { hands: 4 },      effects: [{ handSpeed: 2 }] },
    { id: 'u_hand3',   cost: 3e7,     req: { hands: 7 },      effects: [{ handPower: 1.4 }] },
    { id: 'u_hand4',   cost: 2e12,    req: { hands: 10 },     effects: [{ handPower: 1.4 }] },
    { id: 'u_hand5',   cost: 1e18,    req: { hands: 12, file: 4 }, effects: [{ handPower: 1.4 }] },
    { id: 'u_hand6',   cost: 1e26,    req: { hands: 12, file: 5 }, effects: [{ handPower: 1.4 }] },

    // Whole-hive upgrades
    { id: 'u_hive1',   cost: 20000,   req: { gensTotal: 50 },  effects: [{ globalMult: 1.25 }] },
    { id: 'u_hive2',   cost: 3e7,     req: { gensTotal: 150 }, effects: [{ globalMult: 1.5 }] },
    { id: 'u_hive3',   cost: 1e16,    req: { gensTotal: 300 }, effects: [{ globalMult: 1.5 }] },
    { id: 'u_hive4',   cost: 1e21,    req: { gensTotal: 450 }, effects: [{ globalMult: 2 }] },
    { id: 'u_hive5',   cost: 1e26,    req: { gensTotal: 600 }, effects: [{ globalMult: 1.5 }] },
    { id: 'u_click6',  cost: 1e25,    req: { clicks: 6000 },  effects: [{ clickMult: 10 }] },
    { id: 'u_hive6',   cost: 1e34,    req: { gensTotal: 800 }, effects: [{ globalMult: 2 }] },
    { id: 'u_click7',  cost: 1e34,    req: { clicks: 8000 },  effects: [{ clickMult: 10 }, { clickSps: 0.005 }] },
  ],

  /* -------------------------------------------------------------- PROJECTS */
  // One-time story actions (Universal Paperclips style). They move the plot.
  // cost can contain souls and/or echoes.
  projects: [
    // ---------------- FILE 01 — THE NEXUS ----------------
    { id: 'p_tale',    file: 1, cost: { souls: 40 },      req: { soulsTotal: 20 },
      effects: [{ clickMult: 1.5 }] },
    { id: 'p_grasp',   file: 1, cost: { souls: 60 },      req: { clicks: 20 },
      effects: [{ unlock: 'hands' }] },                        // unlocks Hands (auto-harvest)
    { id: 'p_face',    file: 1, cost: { souls: 300 },     req: { gen: { larva: 5 } },
      effects: [] },                                           // unlocks Hollow Velaani
    { id: 'p_wait',    file: 1, cost: { souls: 250 },     req: { soulsTotal: 350 },
      effects: [{ unlock: 'stillness' }] },                    // unlocks the Stillness meter
    { id: 'p_okay',    file: 1, cost: { souls: 1500 },     req: { gen: { whisper: 10 }, soulsTotal: 1500 },
      effects: [{ genMult: 'whisper', x: 3 }] },
    { id: 'p_feed',    file: 1, cost: { souls: 1500 },    req: { gen: { hollow: 1 } },
      effects: [{ unlock: 'ticker' }, { globalMult: 1.5 }, { fileMult: 1, x: 2 }] },
    { id: 'p_choir',   file: 1, cost: { souls: 40000 },   req: { gen: { loom: 6 } },
      effects: [] },                                           // unlocks The Choir
    { id: 'p_anthem',  file: 1, cost: { souls: 1.5e6 },   req: { gen: { choir: 5 } },
      effects: [{ genMult: 'choir', x: 10 }] },
    { id: 'p_consume', file: 1, cost: { souls: 1e7 },     req: { project: 'p_anthem', gen: { choir: 10 } },
      effects: [{ worlds: 1 }] },
    { id: 'p_seed',    file: 1, cost: { souls: 2e7 },     req: { project: 'p_consume' },
      effects: [{ file: 2 }] },                                // END OF FILE 01: the seed falls toward Jupiter

    // ---------------- FILE 02 — UNDER THE ICE ----------------
    { id: 'p_nest',     file: 2, cost: { souls: 2e6 },                  req: { gen: { brine: 3 } },
      effects: [{ genMult: 'brine', x: 2 }, { genMult: 'vent', x: 2 }] },
    { id: 'p_listen',   file: 2, cost: { souls: 2e7 },                  req: { gen: { brine: 5 } },
      effects: [{ unlock: 'lattice' }, { unlock: 'echoes' }] }, // unlocks Ice Choir + Lattice
    { id: 'p_hide',     file: 2, cost: { souls: 8e7, echoes: 40 },      req: { gen: { icechoir: 5 } },
      effects: [] },                                            // unlocks Thinking Swarm
    { id: 'p_galileo',  file: 2, cost: { souls: 4e8, echoes: 150 },     req: { project: 'p_hide', gen: { swarm: 3 } },
      effects: [{ globalMult: 1.5 }, { echoMult: 1.5 }] },
    { id: 'p_decode',   file: 2, cost: { souls: 1e9, echoes: 300 },     req: { research: 'r_d2' },
      effects: [] },                                            // unlocks Radio Mimic, Earth ticker
    { id: 'p_lifesign', file: 2, cost: { souls: 4e9, echoes: 700 },    req: { research: 'r_d3', gen: { mimic: 1 } },
      effects: [{ globalMult: 1.25 }, { unlock: 'voyage' }, { unlock: 'map' }] }, // Odyssey 9 launches
    { id: 'p_broadcast', file: 2, cost: { souls: 4e10, echoes: 1500 },  req: { project: 'p_lifesign', gen: { mimic: 8 } },
      effects: [{ echoMult: 1.5 }, { genMult: 'mimic', x: 2 }] },
    { id: 'p_steer',    file: 2, cost: { souls: 3e12, echoes: 2500 },   req: { project: 'p_broadcast' },
      effects: [{ unlock: 'sleep' }] },                         // the ship knows the way: the Kies can sleep
    { id: 'p_call',     file: 2, cost: { souls: 2e11, echoes: 3000 },   req: { project: 'p_steer', voyage: 1 },
      effects: [{ file: 3 }] },                                 // END OF FILE 02

    // ---------------- FILE 03 — ODYSSEY 9 ----------------
    { id: 'p_orbit',    file: 3, cost: { souls: 8e12 },                 req: { gen: { stowaway: 3 } },
      effects: [] },                                            // unlocks Duct Nest
    { id: 'p_log',      file: 3, cost: { souls: 6e13, echoes: 5000 },   req: { gen: { duct: 3 } },
      effects: [{ genMult: 'swarm', x: 3 }, { echoMult: 1.5 }] },
    { id: 'p_vents',    file: 3, cost: { souls: 3.2e14, echoes: 10000 },  req: { gen: { duct: 8 } },
      effects: [{ genMult: 'vent', x: 3 }] },                   // unlocks Voice Thief
    { id: 'p_mateo',    file: 3, cost: { souls: 1.2e15, echoes: 15000 },  req: { gen: { voice: 3 } },
      effects: [{ globalMult: 1.5 }, { hungerMax: 0.25 }] },    // unlocks Living Key
    { id: 'p_joe',      file: 3, cost: { souls: 3.2e15 },                 req: { transmission: ['t_capcom', 't_hello'] },
      effects: [{ globalMult: 1.25 }] },
    { id: 'p_darren',   file: 3, cost: { souls: 1.2e16, echoes: 30000 },  req: { project: 'p_joe', gen: { key: 3 } },
      effects: [{ genMult: 'key', x: 2 }] },
    { id: 'p_forrest',  file: 3, cost: { souls: 3.2e16, echoes: 50000 }, req: { research: 'r_d4', project: 'p_darren', gen: { voice: 10 } },
      effects: [{ echoMult: 2 }] },
    { id: 'p_730',      file: 3, cost: { souls: 8e16, echoes: 80000 },  req: { project: 'p_forrest' },
      effects: [{ globalMult: 2 }] },
    { id: 'p_case',     file: 3, cost: { souls: 2.4e17 },               req: { project: 'p_730', gen: { key: 10 } },
      effects: [{ critChance: 0.02 }] },
    { id: 'p_fall',     file: 3, cost: { souls: 6e17 },                 req: { project: 'p_case' },
      effects: [{ file: 4 }] },                                 // END OF FILE 03

    // ---------------- FILE 04 — THE RECORDING ----------------
    { id: 'p_rescue',    file: 4, cost: { souls: 9e16 },                 req: { gen: { recording: 1 } },
      effects: [{ globalMult: 1.15 }] },                        // 2012: the rescue expedition
    { id: 'p_recast',    file: 4, cost: { souls: 1.6e17 },                 req: { project: 'p_rescue', gen: { recording: 3 } },
      effects: [{ genMult: 'recording', x: 2 }] },
    { id: 'p_upload',    file: 4, cost: { souls: 4e17 },                 req: { project: 'p_recast' },
      effects: [{ unlock: 'blackbox' }] },                      // unlocks Reaction Channel + the black box player
    { id: 'p_collab',    file: 4, cost: { souls: 2.4e18 },                 req: { project: 'p_upload', gen: { reaction: 3 } },
      effects: [{ genMult: 'reaction', x: 3 }, { genMult: 'recording', x: 3 }] },
    { id: 'p_explain',   file: 4, cost: { souls: 4e18, echoes: 1e6 },    req: { gen: { reaction: 5 } },
      effects: [{ genMult: 'reaction', x: 2 }, { echoMult: 1.5 }] },
    { id: 'p_neighbors', file: 4, cost: { souls: 8e18 },                 req: { gen: { reaction: 10 } },
      effects: [] },                                            // unlocks Replaced Neighbor
    { id: 'p_trace',     file: 4, cost: { souls: 4e19 },                 req: { gen: { neighbor: 3 } },
      effects: [{ unlock: 'resistance' }] },                    // Case returns
    { id: 'p_officials', file: 4, cost: { souls: 2e20 },                 req: { gen: { neighbor: 10 } },
      effects: [] },                                            // unlocks Doppelganger Official + Earth
    { id: 'p_files',     file: 4, cost: { souls: 2e18 },                 req: { research: 'r_d5', project: 'p_explain' },
      effects: [{ globalMult: 1.5 }] },
    { id: 'p_cell1',     file: 4, cost: { souls: 3e20 },               req: { project: 'p_trace', gen: { official: 3 } },
      effects: [{ globalMult: 1.25 }] },
    { id: 'p_space',     file: 4, cost: { souls: 1e21 },                 req: { conquered: 1 },
      effects: [] },                                            // unlocks Colony Launch + the rest of Human Space
    { id: 'p_cell2',     file: 4, cost: { souls: 5e21, echoes: 2e7 },    req: { project: 'p_cell1', conquered: 3 },
      effects: [{ echoMult: 1.5 }] },
    { id: 'p_cell3',     file: 4, cost: { souls: 5e22 },                 req: { project: 'p_cell2', conquered: 6 },
      effects: [{ globalMult: 1.5 }] },
    { id: 'p_humanspace', file: 4, cost: { souls: 5e24 },                req: { project: 'p_cell3', conquered: 8 },
      effects: [{ file: 5 }] },                                 // END OF FILE 04

    // ---------------- FILE 05 — THE REACH ----------------
    { id: 'p_leave',     file: 5, cost: { souls: 1.2e25 },                 req: { gen: { seedship: 3 } },
      effects: [] },                                            // unlocks Mimic Fleet + the first stars
    { id: 'p_follow',    file: 5, cost: { souls: 3e25, echoes: 2e8 },    req: { gen: { fleet: 3 } },
      effects: [{ echoMult: 1.5 }] },                           // unlocks Hive World
    { id: 'p_forms',     file: 5, cost: { souls: 1e26 },                 req: { project: 'p_follow', gen: { fleet: 8 } },
      effects: [{ unlock: 'forms' }] },
    { id: 'p_herd',      file: 5, cost: { souls: 8e26 },                 req: { took: 'alphacenB' },
      effects: [{ allGenMult: 1.25 }] },
    { id: 'p_hush',      file: 5, cost: { souls: 3e27, echoes: 1e9 },    req: { took: 'barnard' },
      effects: [{ stillMax: 0.5 }] },
    { id: 'p_sing',      file: 5, cost: { souls: 8e28 },                 req: { took: 'eridani' },
      effects: [] },                                            // unlocks Chorus of Species
    { id: 'p_case5',     file: 5, cost: { souls: 8e31, echoes: 4e10 },   req: { took: 'pleiades' },
      effects: [{ globalMult: 1.5 }] },
    { id: 'p_reach',     file: 5, cost: { souls: 2.2e33 },                   req: { project: 'p_case5', took: 'orion' },
      effects: [{ file: 6 }] },                                 // END OF FILE 05

    // ---------------- FILE 06 — I'M STILL OUT HERE ----------------
    { id: 'p_unreached', file: 6, cost: { souls: 5e33 },                 req: { gen: { beacon: 3 } },
      effects: [{ unlock: 'galaxy' }] },                        // unlocks the Spiral Arm + the galaxy map
    { id: 'p_everywhere', file: 6, cost: { souls: 4e34, echoes: 1.5e12 }, req: { gen: { beacon: 10 } },
      effects: [{ genMult: 'beacon', x: 3 }, { genMult: 'recording', x: 100 }] },
    { id: 'p_hands',     file: 6, cost: { souls: 2e35, echoes: 3e12 },   req: { took: 'perseus', gen: { arm: 5 } },
      effects: [{ echoMult: 2 }] },
    { id: 'p_core',      file: 6, cost: { souls: 3e36 },                 req: { took: 'core' },
      effects: [{ allGenMult: 1.5 }] },                         // unlocks the Core Mouth
    { id: 'p_home',      file: 6, cost: { souls: 2e37, echoes: 5e12 },   req: { took: 'farside' },
      effects: [] },                                            // Case goes home to Europa
    { id: 'p_confront',  file: 6, cost: { souls: 5e37 },                 req: { project: ['p_home', 'p_forms'], gen: { mouth: 5 } },
      effects: [{ unlock: 'boss' }] },                          // THE LAST SHIP: the fight begins
  ],

  /* ------------------------------------------------------------- CONQUEST */
  // Worlds taken one at a time with the SUBJUGATE button (FILE 04+), in order.
  // Each adds +1 world. `req` must be met before the target can be taken.
  conquest: [
    // ---- FILE 04: Human Space. Later worlds also need Colony Launches.
    { id: 'earth',     file: 4, cost: 1e21,   req: { project: 'p_officials' } },
    { id: 'moon',      file: 4, cost: 8e21,   req: { project: 'p_space', gen: { launch: 3 } } },
    { id: 'mars',      file: 4, cost: 5.6e22,   req: { project: 'p_space', gen: { launch: 8 } } },
    { id: 'venus',     file: 4, cost: 2.5e23,   req: { gen: { launch: 13 } } },
    { id: 'mercury',   file: 4, cost: 5e23,   req: { gen: { launch: 18 } } },
    { id: 'ceres',     file: 4, cost: 9e23, req: { gen: { launch: 23 } } },
    { id: 'io',        file: 4, cost: 1.3e24, req: { gen: { launch: 28 } } },
    { id: 'titan',     file: 4, cost: 2e24,   req: { gen: { launch: 31 } } },
    // ---- FILE 05: the stars. `species` = a Form you gain by taking it.
    { id: 'proxima',   file: 5, cost: 2.5e25,   req: { project: 'p_leave' } },
    { id: 'alphacenA', file: 5, cost: 4.8e25,   req: { project: 'p_follow' } },
    { id: 'alphacenB', file: 5, cost: 1.72e26,   req: { gen: { hiveworld: 3 } } },
    { id: 'barnard',   file: 5, cost: 4e27,   req: { gen: { hiveworld: 6 } } },
    { id: 'wolf359',   file: 5, cost: 5.43e28,   req: { gen: { swallower: 5 } } },
    { id: 'sirius',    file: 5, cost: 6.1e29,   req: { gen: { swallower: 10 } } },
    { id: 'eridani',   file: 5, cost: 1.67e30, req: { gen: { swallower: 15 } } },
    { id: 'vega',      file: 5, cost: 2.49e31, req: { gen: { chorus: 5 } } },
    { id: 'arcturus',  file: 5, cost: 9e31,     req: { gen: { chorus: 10 } } },
    { id: 'hyades',    file: 5, cost: 1.8e32,      req: { gen: { chorus: 15 } } },
    { id: 'pleiades',  file: 5, cost: 6e32,     req: { gen: { chorus: 20 } } },
    { id: 'orion',     file: 5, cost: 1.6e33,      req: { project: 'p_case5', gen: { chorus: 25 } } },
    // ---- FILE 06: the galaxy. The last two can only be taken after the ending.
    { id: 'perseus',   file: 6, cost: 3e34,     req: { project: 'p_unreached' } },
    { id: 'carina',    file: 6, cost: 2e35,     req: { gen: { arm: 8 } } },
    { id: 'omega',     file: 6, cost: 1e36,     req: { gen: { nebula: 3 } } },
    { id: 'core',      file: 6, cost: 4e36,     req: { gen: { nebula: 8 } } },
    { id: 'farside',   file: 6, cost: 2e37,     req: { project: 'p_core', gen: { mouth: 3 } } },
    { id: 'lmc',       file: 6, cost: 1e39,     req: { ending: 1 } },
    { id: 'andromeda', file: 6, cost: 1e40,     req: { ending: 1, gen: { mouth: 40 } } },
  ],

  /* --------------------------------------------------------- TRANSMISSIONS */
  // Messages that appear when `req` is met. Answer one of two ways; the choice
  // is permanent. They never time out. Text is in content.js.
  transmissions: [
    { id: 't_okay',    req: { gen: { whisper: 10 } },
      choices: { a: [{ clickMult: 1.25 }],            b: [{ stillMax: 0.1 }] } },
    { id: 't_pirate1', req: { endings: 'free', gen: { larva: 3 } },
      choices: { a: [{ clickMult: 1.5 }],             b: [{ stillMax: 0.1 }] } },
    { id: 't_child',   req: { gen: { hollow: 5 } },
      choices: { a: [{ genMult: 'hollow', x: 1.5 }],  b: [{ globalMult: 1.05 }] } },
    { id: 't_seti',    req: { project: 'p_decode' },
      choices: { a: [{ genMult: 'mimic', x: 1.5 }],   b: [{ echoMult: 1.25 }] } },
    { id: 't_pirate2', req: { endings: 'free', project: 'p_listen' },
      choices: { a: [{ echoMult: 1.25 }],             b: [{ genMult: 'mimic', x: 1.5 }] } },
    // NICK, CAPCOM (v1.0): his thread runs through every FILE after the launch.
    // Small bonuses on purpose: his thread is story, not a speed-up.
    { id: 'n_echo',    req: { project: 'p_broadcast' },
      choices: { a: [{ echoMult: 1.05 }],             b: [{ genMult: 'mimic', x: 1.1 }] } },
    { id: 't_capcom',  req: { project: 'p_mateo' },
      choices: { a: [{ genMult: 'voice', x: 1.5 }],   b: [{ echoMult: 1.25 }] } },
    { id: 't_hello',   req: { transmission: 't_capcom' },
      choices: { a: [{ genMult: 'voice', x: 2 }],     b: [{ genMult: 'duct', x: 2 }] } },
    { id: 't_pirate3', req: { endings: 'free', project: 'p_vents' },
      choices: { a: [{ genMult: 'voice', x: 1.5 }],   b: [{ stillMax: 0.15 }] } },
    { id: 'n_offmic',  req: { project: 'p_730' },
      choices: { a: [{ echoMult: 1.05 }],             b: [{ genMult: 'voice', x: 1.1 }] } },
    { id: 't_pirate4', req: { endings: 'free', project: 'p_upload' },
      choices: { a: [{ globalMult: 1.15 }],           b: [{ echoMult: 1.25 }] } },
    { id: 'n_jars',    req: { project: 'p_recast' },
      choices: { a: [{ globalMult: 1.05 }],           b: [{ echoMult: 1.05 }] } },
    { id: 't_comment', req: { gen: { reaction: 5 } },
      choices: { a: [{ genMult: 'reaction', x: 1.5 }], b: [{ echoMult: 1.25 }] } },
    { id: 't_case',    req: { project: 'p_trace' },
      choices: { a: [{ echoMult: 1.25 }],             b: [{ stillMax: 0.15 }] } },
    { id: 't_stream',  req: { project: 'p_trace', gen: { official: 1 } },
      choices: { a: [{ genMult: 'reaction', x: 1.5 }],  b: [{ echoMult: 1.25 }] } },
    { id: 't_nick',    req: { project: 'p_cell2' },
      choices: { a: [{ globalMult: 1.1 }],            b: [{ echoMult: 1.25 }] } },
    { id: 'n_last',    req: { project: 'p_leave' },
      choices: { a: [{ stillMax: 0.1 }],              b: [{ globalMult: 1.05 }] } },
    { id: 't_trisolaran', req: { project: 'p_follow' },
      choices: { a: [{ echoMult: 1.5 }],              b: [{ stillMax: 0.25 }] } },
    { id: 't_pirate5', req: { endings: 'free', project: 'p_follow' },
      choices: { a: [{ globalMult: 1.25 }],           b: [{ paleValue: 1.5 }] } },
    { id: 't_fithp',   req: { took: 'alphacenB' },
      choices: { a: [{ costMult: 0.9 }],              b: [{ globalMult: 1.25 }] } },
    { id: 't_case5',   req: { took: 'eridani' },
      choices: { a: [{ clickMult: 3 }, { hungerMax: 0.5 }], b: [{ stillMax: 0.5 }] } },
    { id: 't_hands',   req: { project: 'p_unreached' },
      choices: { a: [{ genMult: 'arm', x: 1.5 }],     b: [{ stillMax: 0.25 }] } },
    { id: 'n_loop',    req: { project: 'p_unreached' },
      choices: { a: [{ echoMult: 1.05 }],             b: [{ bossResolve: 0.95 }] } },
    { id: 't_home',    req: { project: 'p_home' },
      choices: { a: [{ globalMult: 1.25 }],           b: [{ echoMult: 1.5 }] } },
  ],

  /* --------------------------------------------------------------- LATTICE */
  // Research tree, paid with echoes. `needs` = nodes that must be learned first.
  // Branches are columns on screen; `tier` is the row.
  research: [
    // Positions on the Lattice map are worked out from branch + tier
    // (or `pos: [x, y]` from the centre). Costs climb steeply so new nodes keep
    // opening up through FILE 06.
    // HUNGER — the hand
    { id: 'r_h1', branch: 'hunger',  tier: 1, cost: 30,    needs: [],       effects: [{ clickMult: 2 }, { clickSps: 0.005 }] },
    { id: 'r_h2', branch: 'hunger',  tier: 2, cost: 270,   needs: ['r_h1'], effects: [{ hungerMax: 0.25 }] },
    { id: 'r_h3', branch: 'hunger',  tier: 3, cost: 1200,   needs: ['r_h2'], effects: [{ critChance: 0.03 }] },
    { id: 'r_h4', branch: 'hunger',  tier: 4, cost: 18000, needs: ['r_h3'], effects: [{ critMult: 3 }] },
    { id: 'r_h5', branch: 'hunger',  tier: 5, cost: 3e6,   needs: ['r_h4'], effects: [{ hungerMax: 0.25 }] },
    { id: 'r_h6', branch: 'hunger',  tier: 6, cost: 4.5e7,   needs: ['r_h5'], effects: [{ clickMult: 10 }, { clickSps: 0.005 }] },
    { id: 'r_h7', branch: 'hunger',  tier: 7, cost: 3e9,   needs: ['r_h6'], effects: [{ hungerMax: 0.5 }, { critMult: 5 }] },
    { id: 'r_h8', branch: 'hunger',  tier: 8, cost: 1.5e11,  needs: ['r_h7'], effects: [{ critChance: 0.05 }, { clickMult: 10 }] },
    // MIMICRY — the broods
    { id: 'r_m1', branch: 'mimicry', tier: 1, cost: 45,    needs: [],       effects: [{ fileMult: 1, x: 3 }] },
    { id: 'r_m2', branch: 'mimicry', tier: 2, cost: 330,   needs: ['r_m1'], effects: [{ allGenMult: 1.5 }] },
    { id: 'r_m3', branch: 'mimicry', tier: 3, cost: 1800,  needs: ['r_m2'], effects: [{ costMult: 0.9 }] },
    { id: 'r_m4', branch: 'mimicry', tier: 4, cost: 22500, needs: ['r_m3'], effects: [{ fileMult: 3, x: 3 }, { fileMult: 2, x: 2 }] },
    { id: 'r_m5', branch: 'mimicry', tier: 5, cost: 4.5e6,   needs: ['r_m4'], effects: [{ fileMult: 4, x: 2 }, { allGenMult: 1.5 }] },
    { id: 'r_m6', branch: 'mimicry', tier: 6, cost: 7.5e7,   needs: ['r_m5'], effects: [{ fileMult: 4, x: 3 }] },
    { id: 'r_m7', branch: 'mimicry', tier: 7, cost: 4.5e9,   needs: ['r_m6'], effects: [{ fileMult: 5, x: 2 }] },
    { id: 'r_m8', branch: 'mimicry', tier: 8, cost: 2.25e11, needs: ['r_m7'], effects: [{ allGenMult: 1.5 }, { costMult: 0.9 }] },
    // SILENCE — stillness and the pale souls
    { id: 'r_s1', branch: 'silence', tier: 1, cost: 40,    needs: [],       effects: [{ paleInterval: 0.7 }] },
    { id: 'r_s2', branch: 'silence', tier: 2, cost: 225,   needs: ['r_s1'], effects: [{ paleAuto: 0.5 }] },
    { id: 'r_s3', branch: 'silence', tier: 3, cost: 1350,   needs: ['r_s2'], effects: [{ paleLifetime: 2 }, { paleValue: 1.5 }] },
    { id: 'r_s4', branch: 'silence', tier: 4, cost: 18000, needs: ['r_s3'], effects: [{ stillMax: 0.25 }] },
    { id: 'r_s5', branch: 'silence', tier: 5, cost: 3e6,   needs: ['r_s4'], effects: [{ paleInterval: 0.8 }, { paleValue: 1.5 }, { stillMax: 0.25 }] },
    { id: 'r_s6', branch: 'silence', tier: 6, cost: 4.5e7,   needs: ['r_s5'], effects: [{ stillMax: 0.5 }] },
    { id: 'r_s7', branch: 'silence', tier: 7, cost: 3e9,   needs: ['r_s6'], effects: [{ paleAuto: 1 }, { paleValue: 2 }] },
    { id: 'r_s8', branch: 'silence', tier: 8, cost: 1.5e11,  needs: ['r_s7'], effects: [{ stillMax: 0.5 }, { globalMult: 1.25 }] },
    // DESCENT — listening, and the story
    { id: 'r_d1', branch: 'descent', tier: 1, cost: 20,    needs: [],       effects: [{ echoMult: 2 }] },
    { id: 'r_d2', branch: 'descent', tier: 2, cost: 200,   needs: ['r_d1'], effects: [] },                   // reveals project Decode the Loud Ones
    { id: 'r_d3', branch: 'descent', tier: 3, cost: 625,   needs: ['r_d2'], effects: [{ echoMult: 1.5 }] },  // reveals project Fake a Lifesign
    { id: 'r_d4', branch: 'descent', tier: 4, cost: 12000,  needs: ['r_d3'], effects: [{ echoMult: 1.5 }] },  // reveals project Learn Forrest's Voice
    { id: 'r_d5', branch: 'descent', tier: 5, cost: 1.5e6,   needs: ['r_d4'], effects: [{ echoMult: 1.5 }] },  // reveals project Make the Files Disagree
    { id: 'r_d6', branch: 'descent', tier: 6, cost: 3e7,   needs: ['r_d5'], effects: [{ echoMult: 2 }, { globalMult: 1.25 }] },
    { id: 'r_d7', branch: 'descent', tier: 7, cost: 2.25e9, needs: ['r_d6'], effects: [{ formSlots: 1 }] },  // wear two Forms at once
    { id: 'r_d8', branch: 'descent', tier: 8, cost: 1.2e11,  needs: ['r_d7'], effects: [{ echoMult: 2 }, { globalMult: 1.25 }] },
    // A node nobody planned. It is not connected to anything. Find it.
    { id: 'r_x',  branch: 'hidden',  tier: 1, cost: 730,   needs: [],       pos: [2300, 60], secret: true, effects: [{ paleValue: 1.5 }, { critChance: 0.01 }] },
    // FILE 06 — the outermost ring
    { id: 'r_h9', branch: 'hunger',  tier: 9, cost: 1.5e12,  needs: ['r_h8'], effects: [{ clickMult: 10 }, { critMult: 10 }] },
    { id: 'r_m9', branch: 'mimicry', tier: 9, cost: 2.25e12, needs: ['r_m8'], effects: [{ fileMult: 6, x: 3 }] },
    { id: 'r_s9', branch: 'silence', tier: 9, cost: 1.5e12,  needs: ['r_s8'], effects: [{ stillMax: 1 }] },
    { id: 'r_d9', branch: 'descent', tier: 9, cost: 3e12,  needs: ['r_d8'], effects: [{ bossResolve: 0.75 }, { echoMult: 2 }] },
  ],

  /* ---------------------------------------------------------- ACHIEVEMENTS */
  // Each gives `achievementBonus` (above). Conditions:
  //   { stat: 'name', gte: N }  — stat >= N. Stats: soulsTotal, clicks, crits,
  //                               paleCaught, hungerMaxed, gensTotal, sps,
  //                               researchCount, conquered, transmissions,
  //                               blackboxPlayed, formsTried, recordingPlayed,
  //                               folds, keysTotal, hands, saidOkay, quietBest,
  //                               paleMissed, bareFace, titleTaps, followed,
  //                               cameBack
  //   { research: 'id' }        — that Lattice node is learned
  //   { project: 'id' }         — that project is done
  //   { took: 'id' }            — that world / star has been taken
  //   { custom: 'name' }        — special check written in js/game.js (CUSTOM_CHECKS)
  // `secret: true` hides the name and description until earned.
  // `file: N` hides them until you reach FILE N (no spoilers), unless earned.
  achievements: [
    { id: 'a_first',      when: { stat: 'soulsTotal', gte: 1 } },
    { id: 'a_click100',   when: { stat: 'clicks', gte: 100 } },
    { id: 'a_click1000',  when: { stat: 'clicks', gte: 1000 } },
    { id: 'a_souls1k',    when: { stat: 'soulsTotal', gte: 1e3 } },
    { id: 'a_souls1m',    when: { stat: 'soulsTotal', gte: 1e6 } },
    { id: 'a_souls1b',    when: { stat: 'soulsTotal', gte: 1e9 } },
    { id: 'a_crit1',      when: { stat: 'crits', gte: 1 } },
    { id: 'a_crit100',    when: { stat: 'crits', gte: 100 } },
    { id: 'a_hunger',     when: { stat: 'hungerMaxed', gte: 1 } },
    { id: 'a_pale1',      when: { stat: 'paleCaught', gte: 1 } },
    { id: 'a_pale10',     when: { stat: 'paleCaught', gte: 10 } },
    { id: 'a_gens100',    when: { stat: 'gensTotal', gte: 100 } },
    { id: 'a_allf1',      when: { custom: 'allFile1' } },
    { id: 'a_velaan',     when: { project: 'p_consume' } },
    { id: 'a_lattice1',   when: { stat: 'researchCount', gte: 1 } },
    { id: 'a_latticeall', when: { stat: 'researchCount', gte: 12 } },
    { id: 'a_sps1k',      when: { stat: 'sps', gte: 1e3 } },
    { id: 'a_sps1m',      when: { stat: 'sps', gte: 1e6 } },
    { id: 'a_ice',        when: { project: 'p_call' }, file: 2 },
    { id: 'a_730',        when: { custom: 'clock730' }, secret: true },
    // v2
    { id: 'a_vents',      when: { project: 'p_vents' }, file: 3 },
    { id: 'a_keys',       when: { project: 'p_mateo' }, file: 3 },
    { id: 'a_call',       when: { project: 'p_730' }, file: 3 },
    { id: 'a_pod',        when: { project: 'p_case' }, file: 3 },
    { id: 'a_jupiter',    when: { project: 'p_fall' }, file: 3 },
    { id: 'a_viral',      when: { project: 'p_upload' }, file: 4 },
    { id: 'a_resist',     when: { project: 'p_trace' }, file: 4 },
    { id: 'a_earth',      when: { stat: 'conquered', gte: 1 }, file: 4 },
    { id: 'a_human',      when: { project: 'p_humanspace' }, file: 4 },
    { id: 'a_talk',       when: { stat: 'transmissions', gte: 5 } },
    // v3
    { id: 'a_listener',   when: { stat: 'blackboxPlayed', gte: 1 }, file: 4 },
    { id: 'a_launch',     when: { project: 'p_lifesign' }, file: 2 },
    { id: 'a_sleep',      when: { stat: 'slept', gte: 1 }, file: 2 },
    { id: 'a_awake',      when: { stat: 'stayedAwake', gte: 1 }, secret: true },
    { id: 'a_reach100',   when: { took: 'hyades' }, file: 5 },
    { id: 'a_reach1000',  when: { took: 'orion' }, file: 5 },
    { id: 'a_trisolaran', when: { took: 'alphacenA' }, file: 5 },
    { id: 'a_fithp',      when: { took: 'alphacenB' }, file: 5 },
    { id: 'a_forms',      when: { stat: 'formsTried', gte: 4 }, file: 5 },
    { id: 'a_lattice30',  when: { stat: 'researchCount', gte: 30 } },
    // v4
    { id: 'a_file6',      when: { project: 'p_reach' }, file: 6 },
    { id: 'a_core',       when: { took: 'core' }, file: 6 },
    { id: 'a_seen',       when: { custom: 'seenSwap' }, file: 6 },
    { id: 'a_lastship',   when: { custom: 'bossDone' }, file: 6 },
    { id: 'a_take',       when: { custom: 'endTake' }, file: 6 },
    { id: 'a_free',       when: { custom: 'endFree' }, file: 6 },
    { id: 'a_mine',       when: { stat: 'recordingPlayed', gte: 1 }, file: 6 },
    { id: 'a_fold',       when: { stat: 'folds', gte: 1 }, file: 6 },
    { id: 'a_both',       when: { custom: 'bothEndings' }, secret: true },
    { id: 'a_andromeda',  when: { took: 'andromeda' }, file: 6 },
    { id: 'a_keys100',    when: { stat: 'keysTotal', gte: 100 }, file: 6 },
    // v5
    { id: 'a_hands',      when: { stat: 'hands', gte: 12 } },
    { id: 'a_offmap',     when: { research: 'r_x' }, secret: true },
    { id: 'a_say',        when: { stat: 'saidOkay', gte: 1 }, secret: true },
    { id: 'a_still',      when: { stat: 'quietBest', gte: 600 }, secret: true },
    { id: 'a_forgotten',  when: { stat: 'paleMissed', gte: 10 }, secret: true },
    { id: 'a_bare',       when: { stat: 'bareFace', gte: 1 }, secret: true },
    { id: 'a_glass',      when: { stat: 'titleTaps', gte: 7 }, secret: true },
    { id: 'a_hisface',    when: { custom: 'wearCase' }, secret: true },
    { id: 'a_signal',     when: { stat: 'followed', gte: 1 }, secret: true, needsCreator: true },
    // v6
    { id: 'a_evidence',   when: { custom: 'allEvidence' }, file: 4 },
    // v0.9
    { id: 'a_back',       when: { stat: 'cameBack', gte: 1 }, secret: true },
    // v1.0
    { id: 'a_finale',     when: { custom: 'finaleDone' }, secret: true },
  ],
};
