/* ============================================================================
 *  GAME STATE  (js/state.js)
 * ============================================================================
 *  The shape of a fresh game. Everything that gets saved lives in J.state.
 *
 *  Only PURCHASES and STATS are stored. Anything that can be worked out from
 *  them (current FILE, multipliers, worlds, unlocked features) is recalculated
 *  on load by J.game.recalc(). This keeps old saves working when the balance
 *  numbers change: if you change a multiplier in config.js, existing saves
 *  simply pick up the new value.
 *
 *  If you ADD a field here, old saves get the default value automatically
 *  (see J.save.load, which merges saves over this template).
 *  If you RENAME or RESTRUCTURE a field, add a migration in js/save.js.
 * ========================================================================== */

window.J = window.J || {};

J.SAVE_VERSION = 7;

J.newState = function () {
  return {
    v: J.SAVE_VERSION,       // save format version (see save.js migrations)
    savedAt: 0,

    // ---- currencies
    souls: 0,
    echoes: 0,

    // ---- purchases
    gens: {},                // { whisper: 12, larva: 3, ... } owned counts
    upgrades: [],            // ids bought
    projects: [],            // ids done
    research: [],            // Lattice node ids learned
    achievements: {},        // { id: timePlayedWhenEarned }
    transmissions: {},       // { id: 'a' | 'b' } answers given (v0.2)
    conquered: 0,            // worlds taken with SUBJUGATE, in config order (v0.2)
    worldJobs: { swarm: 0, listen: 0 }, // worlds on each job; the rest HARVEST (v0.2)
    voyageDay: 0,            // days since Odyssey 9 launched (0 .. CONFIG.voyage.days) (v0.7)
    hands: 0,                // Hands grown (auto-harvesters, v0.5)
    fileTimes: { 1: 0 },     // time played when each FILE began (for the report, v0.6)
    forms: { worn: [], tried: {} }, // Forms being worn, and every Form ever worn { id: timePlayed } (v0.3)
    // THE LAST SHIP (FILE 06, v0.4). phase -1 = not started.
    boss: { phase: -1, dmg: 0, seen: null, wornTime: {}, done: false, mids: {} },
    ending: '',              // '' until chosen, then 'take' or 'free' (v0.4)
    // THE LAST WORDS, after 'take' (v1.0): giving every voice back, one brood at a time
    finale: { on: false, steps: [], done: 0, start: 0, finished: false },

    // ---- remembered reveals (so things don't pop in and out)
    seen: {},                // { id: true } for broods/upgrades/projects already shown

    // ---- story
    log: [],                 // [{ k: key, t: timePlayed }]  (last CONFIG.logMax entries)
    archive: [],             // [{ k, t, f }] every story entry ever, for the Archive (v0.3)
    storyFlags: {},          // { key: true } one-off story lines already shown
    cardsShown: {},          // { cardKey: true }

    // ---- timed effects
    buffs: [],               // [{ type: 'frenzy'|'gorge', mult, remaining }]
    pale: { timer: -1 },     // seconds until the next Pale Soul (-1 = not set yet)

    // ---- stats
    stats: {
      soulsTotal: 0,         // souls harvested this run (never decreases)
      soulsAllTime: 0,       // across every cycle (kept when you fall again)
      soulsByHand: 0,
      echoesTotal: 0,
      clicks: 0,
      crits: 0,
      hungerMaxed: 0,        // times the meter was filled
      bestChain: 0,          // longest unbroken click chain
      paleCaught: 0,
      paleMissed: 0,
      blackboxPlayed: 0,     // times the black box was played to the end (v0.3)
      recordingPlayed: 0,    // times your own recording was played to the end (v0.4)
      handHarvests: 0,       // harvests made by Hands (v0.5)
      soulsByHands: 0,
      quietBest: 0,          // longest stretch touching nothing (seconds)
      saidOkay: 0,           // secret things the screen noticed (v0.5)
      titleTaps: 0,
      bareFace: 0,
      followed: 0,
      slept: 0,              // times the Kies slept through Odyssey 9's voyage (v0.7)
      stayedAwake: 0,        // 1 if Odyssey 9 arrived while we were awake (v0.7)
      timePlayed: 0,         // seconds the game has been running (open tab)
      startedAt: Date.now(),
    },

    // ---- PRESTIGE (v0.4): everything here survives FALL AGAIN.
    meta: {
      cycle: 1,              // which version of the story this is (1 = first playthrough)
      keys: 0,               // unspent keys
      keysTotal: 0,          // every key ever earned (each gives CONFIG.prestige.keyBonus)
      memories: [],          // Memory ids bought with keys
      recordings: [],        // [{ v, ending, time, voices, lines }] your black box from earlier cycles
      endings: {},           // { take: n, free: n } endings chosen across all cycles
      cardsSeen: {},         // caption cards seen in any cycle (most only show once ever)
      folds: 0,              // times you have fallen again
      lastGain: 0,           // keys gained by the last fall (shown on the card)
      bestTime: 0,           // fastest finished cycle (seconds of play)
      reports: [],           // one report per finished version (times per FILE, choices; v0.6)
    },

    // ---- player settings
    settings: {
      numberMode: 'auto',    // auto | suffix | scientific | engineering
      animations: null,      // null = follow the system's reduced-motion setting
      screenFx: true,        // scanlines, grain, vignette
      textSize: 'm',         // s | m | l
      sound: true,
      volume: 0.8,
      music: true,           // generated ambient music (v0.3)
      musicVolume: 0.5,
      buyAmount: 1,          // 1 | 10 | 25 | 'max'
      typing: true,          // typewriter effect in the log
      logOrder: 'new',       // log: 'new' (newest entry on top) | 'old' (oldest on top) (v0.7)
      cards: 'new',          // story cards: 'all' | 'new' (only ones not seen before) | 'never' (v0.6)
      notice: true,          // the game notices you: tab title while away, how long you were gone, your clock (v0.9)
    },
  };
};
