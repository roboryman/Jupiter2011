/* ============================================================================
 *  SAVING & LOADING  (js/save.js)
 * ============================================================================
 *  - Autosave every CONFIG.save.autosaveSeconds, and when the tab is hidden
 *    or closed.
 *  - Saves are stored in the browser's localStorage under CONFIG.save.key.
 *    The previous save is kept as a backup under CONFIG.save.backupKey.
 *  - Export gives a text code (J2011:...) you can copy somewhere safe.
 *  - Version history: 1 = v0.1/v0.2, 2 = v0.3 (archive, voyage, forms, music),
 *    3 = v0.4 (FILE 06, the last ship, endings, keys/prestige),
 *    4 = v0.5 (Hands, the seed, new FILE 01 and FILE 04 projects),
 *    5 = v0.6 (report cards, story-card setting, the 2012 rescue),
 *    6 = v0.7 (a fixed 999-day voyage you can sleep through).
 *  - Old saves keep working:
 *      1. Each save records its format version (state.v).
 *      2. On load, MIGRATIONS upgrade it one version at a time.
 *      3. It is then merged over a fresh state, so any field added since
 *         the save was made gets its default value.
 *      4. Numbers are sanity-checked (no NaN / Infinity / negatives).
 * ========================================================================== */

window.J = window.J || {};

(function () {
  const C = J.CONFIG;
  const S = (J.save = {});

  /* ------------------------------------------------------------ MIGRATIONS
   * MIGRATIONS[n] turns a version-n save into a version-(n+1) save.
   * When you change the save format:
   *   1. bump J.SAVE_VERSION in js/state.js
   *   2. add a function here for the old version number.
   * Example (for a future version 2):
   *   1: (s) => { s.worldsAssigned = {}; return s; },
   * ---------------------------------------------------------------------- */
  const MIGRATIONS = {
    // v0.1 / v0.2 saves -> v0.3
    1: (s) => {
      const has = (id) => (s.projects || []).includes(id);
      const add = (id) => { if (!has(id)) s.projects.push(id); };
      s.projects = s.projects || [];
      // Projects added in v0.3 in the middle of FILEs you may already be past.
      if (has('p_call')) { add('p_broadcast'); add('p_steer'); }
      if (has('p_upload')) add('p_recast');
      if (has('p_joe')) { s.transmissions = s.transmissions || {}; s.transmissions.t_capcom = s.transmissions.t_capcom || 'a'; }
      // Odyssey 9's voyage starts from "now" if it had already launched.
      s.voyageStart = has('p_lifesign') && !has('p_call') ? (s.stats && s.stats.soulsTotal) || 0 : 0;
      // The old default volume was too quiet.
      if (s.settings && s.settings.volume === 0.6) s.settings.volume = 0.8;
      // Build the Archive from what the save already knows.
      s.archive = buildArchive(s);
      return s;
    },
    // v0.3 saves -> v0.4
    2: (s) => {
      // Cards already seen count as seen "ever" (they only show once across cycles).
      s.meta = s.meta || {};
      s.meta.cardsSeen = Object.assign({}, s.cardsShown || {});
      // Forms tried: v0.3 stored `true`; v0.4 stores when (time played).
      const tried = (s.forms && s.forms.tried) || {};
      for (const id in tried) if (tried[id] === true) tried[id] = -1;   // -1 = time unknown
      return s;
    },
    // v0.4 saves -> v0.5
    3: (s) => {
      const has = (id) => (s.projects || []).includes(id);
      const add = (id) => { if (!has(id)) s.projects.push(id); };
      s.projects = s.projects || [];
      // FILE 01 gained Hands, the Anthem and the Seed. Past FILE 01? They are done.
      if (has('p_consume')) { add('p_grasp'); add('p_anthem'); add('p_seed'); }
      // FILE 04 gained the Anniversary Stream, between the upload and Case's return.
      if (has('p_explain') || has('p_trace')) add('p_collab');
      return s;
    },
    // v0.5 saves -> v0.6
    4: (s) => {
      const has = (id) => (s.projects || []).includes(id);
      // FILE 04 now opens with the 2012 rescue expedition.
      if (has('p_recast') && !has('p_rescue')) s.projects.push('p_rescue');
      // We don't know when earlier FILEs began, so the first report only times what is left.
      s.fileTimes = {};
      return s;
    },
    // v0.6 saves -> v0.7
    5: (s) => {
      const has = (id) => (s.projects || []).includes(id);
      // Odyssey 9's voyage is now a fixed 999 days instead of souls harvested.
      // Keep how far along the ship was.
      const days = J.CONFIG.voyage.days;
      if (has('p_call')) s.voyageDay = days;
      else if (has('p_lifesign')) {
        const speed = (has('p_steer') ? 2 : 1) * (((s.meta && s.meta.memories) || []).includes('k_ice') ? 1.5 : 1);
        const travelled = Math.max(0, ((s.stats && s.stats.soulsTotal) || 0) - (s.voyageStart || 0)) * speed;
        s.voyageDay = Math.min(1, travelled / 3e13) * days;
      } else s.voyageDay = 0;
      delete s.voyageStart;
      return s;
    },
    // v0.7 saves -> v0.8
    6: (s) => {
      // FILE 01 lost the ethics board and two Velaan milestones (their bonus moved to Infiltrate the Feed).
      const gone = new Set(['proj:p_ethics', 'm_100', 'm_5k']);
      s.projects = (s.projects || []).filter((id) => id !== 'p_ethics');
      s.log = (s.log || []).filter((e) => !gone.has(e.k));
      s.archive = (s.archive || []).filter((e) => !gone.has(e.k));
      // The hunger line is for brand-new players; an old save has already learned it.
      s.storyFlags = s.storyFlags || {};
      s.storyFlags.hunger_open = true;
      return s;
    },
  };

  // Which FILE an old log entry belongs to (for the Archive of migrated saves).
  function fileOfKey(k) {
    const C = J.CONFIG;
    const [kind, id] = k.includes(':') ? k.split(':') : [null, k];
    if (kind === 'proj') { const p = C.projects.find((x) => x.id === id); return p ? p.file : 1; }
    if (kind === 'conq') { const c = C.conquest.find((x) => x.id === id); return c ? c.file || 4 : 4; }
    if (kind === 'tx') return { t_okay: 1, t_child: 1, t_seti: 2, t_capcom: 3, t_hello: 3 }[id] || 4;
    if (k.startsWith('gen_')) { const g = C.generators.find((x) => 'gen_' + x.id === k); return g ? g.file : 1; }
    if (k.startsWith('m_')) { const ms = J.TEXT.milestones.find((x) => x.k === k); const v = ms ? ms.soulsTotal : 1; return v <= 1e6 ? 1 : v <= 1e12 ? 2 : v <= 1e14 ? 3 : 4; }
    return { lattice_open: 2, end_v1: 2, conquest_open: 4, end_v2: 4 }[k] || 1;
  }

  function buildArchive(s) {
    const seen = new Set();
    const out = [];
    const push = (k, t) => {
      if (seen.has(k) || /^(ach|res):/.test(k)) return;
      seen.add(k);
      out.push({ k, t: t || 0, f: fileOfKey(k) });
    };
    (s.log || []).forEach((e) => push(e.k, e.t));
    Object.keys(s.storyFlags || {}).forEach((k) => push(k, 0));
    (s.projects || []).forEach((id) => push('proj:' + id, 0));
    Object.keys(s.transmissions || {}).forEach((id) => push('tx:' + id + ':' + s.transmissions[id], 0));
    (J.CONFIG.conquest || []).slice(0, s.conquered || 0).forEach((c) => push('conq:' + c.id, 0));
    return out.sort((a, b) => a.f - b.f || a.t - b.t);
  }

  function migrate(s) {
    let v = typeof s.v === 'number' ? s.v : 1;
    while (v < J.SAVE_VERSION) {
      if (MIGRATIONS[v]) s = MIGRATIONS[v](s);
      v++;
      s.v = v;
    }
    return s;
  }

  /** Deep-merge `saved` over `fresh`: keeps saved values, fills in missing ones. */
  function merge(fresh, saved) {
    if (saved === undefined || saved === null) return fresh;
    if (Array.isArray(fresh)) return Array.isArray(saved) ? saved : fresh;
    if (typeof fresh === 'object' && fresh !== null) {
      if (typeof saved !== 'object' || Array.isArray(saved)) return fresh;
      const out = {};
      for (const k of Object.keys(fresh)) out[k] = merge(fresh[k], saved[k]);
      // keep keys the template doesn't know about (e.g. dictionaries like gens/seen)
      for (const k of Object.keys(saved)) if (!(k in out)) out[k] = saved[k];
      return out;
    }
    if (typeof fresh === 'number') return sanitizeNumber(saved, fresh);
    if (fresh === null) return saved; // e.g. settings.animations (null | bool)
    return typeof saved === typeof fresh ? saved : fresh;
  }

  function sanitizeNumber(x, fallback) {
    if (typeof x !== 'number' || Number.isNaN(x)) return fallback;
    if (x === Infinity) return Number.MAX_VALUE;
    if (x < 0 && fallback >= 0) return fallback;
    return x;
  }

  /** Turn raw parsed JSON into a valid, current-version state. */
  S.normalize = function (raw) {
    if (!raw || typeof raw !== 'object') throw new Error('Not a save file.');
    const s = merge(J.newState(), migrate(raw));
    // dictionaries of counts: drop anything that isn't a sane number
    for (const id of Object.keys(s.gens)) {
      const n = s.gens[id];
      if (typeof n !== 'number' || !(n >= 0) || !Number.isFinite(n)) delete s.gens[id];
      else s.gens[id] = Math.floor(n);
    }
    // de-duplicate purchase lists
    s.upgrades = [...new Set(s.upgrades)];
    s.projects = [...new Set(s.projects)];
    s.research = [...new Set(s.research)];
    s.buffs = (s.buffs || []).filter((b) => b && b.remaining > 0 && b.mult > 0);
    s.v = J.SAVE_VERSION;
    return s;
  };

  /* ------------------------------------------------------- LOCAL STORAGE */
  function storage() {
    try { return window.localStorage; } catch (e) { return null; }
  }

  S.write = function () {
    const ls = storage();
    if (!ls || !J.state) return false;
    try {
      J.state.savedAt = Date.now();
      const json = JSON.stringify(J.state);
      const prev = ls.getItem(C.save.key);
      if (prev) ls.setItem(C.save.backupKey, prev);
      ls.setItem(C.save.key, json);
      S.lastSaved = Date.now();
      J.emit('saved');
      return true;
    } catch (e) {
      console.error('[J] save failed', e);
      return false;
    }
  };

  /** Load from localStorage. Returns a state, or null if there is no save. */
  S.read = function () {
    const ls = storage();
    if (!ls) return null;
    for (const key of [C.save.key, C.save.backupKey]) {
      try {
        const json = ls.getItem(key);
        if (!json) continue;
        return S.normalize(JSON.parse(json));
      } catch (e) {
        console.error('[J] could not read save "' + key + '"', e);
      }
    }
    return null;
  };

  S.clear = function () {
    const ls = storage();
    if (!ls) return;
    try {
      const prev = ls.getItem(C.save.key);
      if (prev) ls.setItem(C.save.backupKey, prev);   // one last backup, just in case
      ls.removeItem(C.save.key);
    } catch (e) { /* ignore */ }
  };

  /* ------------------------------------------------------ EXPORT / IMPORT */
  // Base64 of UTF-8 JSON, with a readable prefix.
  function toBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function fromBase64(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  S.exportCode = function () {
    J.state.savedAt = Date.now();
    return C.save.exportPrefix + toBase64(JSON.stringify(J.state));
  };

  /** Parse an export code. Throws an Error with a readable message if invalid. */
  S.parseCode = function (code) {
    code = String(code || '').trim().replace(/\s+/g, '');
    if (!code) throw new Error('The box is empty.');
    if (code.startsWith(C.save.exportPrefix)) code = code.slice(C.save.exportPrefix.length);
    let raw;
    try { raw = JSON.parse(fromBase64(code)); }
    catch (e) { throw new Error('That code could not be read. Make sure you copied all of it.'); }
    if (!raw || typeof raw !== 'object' || !raw.stats) throw new Error('That code is not a Jupiter 2011 save.');
    return S.normalize(raw);
  };
})();
