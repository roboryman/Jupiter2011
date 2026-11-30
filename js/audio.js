/* ============================================================================
 *  SOUND & MUSIC  (js/audio.js)
 * ============================================================================
 *  Everything is synthesised live with the Web Audio API — no sound files.
 *  Browsers only allow audio after the player clicks or presses a key, so the
 *  engine starts on the first interaction.
 *
 *  Signal path:
 *     sound effects -> sfxGain ----\
 *                                   +-> compressor -> speakers
 *     music ------> musicGain -----/
 *  The compressor lets the effects be loud without ever clipping.
 *
 *  J.audio.play('harvest')  — names: harvest, crit, buy, upgrade, project,
 *  research, achievement, paleSpawn, paleCatch, file, card, deny, tx, blip,
 *  conquest, phase, gun, fold, chant (the KIES chant), tapeStart, glitch,
 *  powerDown, alarm, shipChime, countdown, warcry, vents, reload, tapeStop,
 *  release (THE LAST WORDS)
 *  J.audio.line(who, text) — the sound of one line of a recording: a radio
 *  "voice" (a murmur, never words), or the alarm, chant, gunfire... it describes
 *  J.audio.music.setFile(n) — the music follows the current FILE
 *  (7 = the fight with Case, 8 = the quiet after the ending).
 *
 *  To tweak a sound, edit its function in SOUNDS below. Frequencies are in
 *  Hz, times in seconds, gains 0..1. To change the overall loudness, edit
 *  LEVELS.
 * ========================================================================== */

window.J = window.J || {};

(function () {
  const A = (J.audio = {});

  // Overall loudness. The volume slider multiplies these.
  const LEVELS = {
    sfx: 2.2,       // sound effects (v0.2 was effectively 0.5 — much too quiet)
    music: 0.55,    // background music
  };

  let ctx = null, sfxGain = null, musicGain = null, bus = null, noiseBuf = null;
  const lastPlayed = {};

  A.enabled = true;
  A.volume = 0.8;

  /** Create the audio context (must be called from a user gesture). */
  A.unlock = function () {
    if (ctx) { if (ctx.state === 'suspended' && !A.hidden) ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 10;
    comp.ratio.value = 5;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    const makeup = ctx.createGain();
    makeup.gain.value = 1.4;
    comp.connect(makeup); makeup.connect(ctx.destination);
    bus = comp;
    sfxGain = ctx.createGain(); sfxGain.connect(bus);
    musicGain = ctx.createGain(); musicGain.gain.value = 0; musicGain.connect(bus);
    A.setVolume(A.volume);
    // one second of white noise, reused by noisy sounds
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    M.boot();
  };

  A.setVolume = function (v) {
    A.volume = v;
    if (sfxGain) sfxGain.gain.value = A.enabled ? v * LEVELS.sfx : 0;
  };
  A.setEnabled = function (on) {
    A.enabled = on;
    A.setVolume(A.volume);
  };

  /* ---------------------------------------------------------- BUILDING BLOCKS */
  // A single oscillator note with an attack/decay envelope.
  function tone(type, freq, start, dur, gain, opts) {
    opts = opts || {};
    const t = ctx.currentTime + start;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    if (opts.detune) o.detune.value = opts.detune;
    const attack = opts.attack || 0.004;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = o;
    if (opts.lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = opts.lowpass;
      o.connect(f); node = f;
    }
    node.connect(g); g.connect(opts.out || sfxGain);
    if (opts.vibrato) {
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = opts.vibrato; lg.gain.value = freq * 0.02;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.05);
    }
    o.start(t); o.stop(t + dur + 0.05);
    return g;
  }

  // A burst of filtered noise.
  function noise(start, dur, gain, filterType, freq, toFreq, out) {
    const t = ctx.currentTime + start;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filterType; f.frequency.setValueAtTime(freq, t);
    if (toFreq) f.frequency.exponentialRampToValueAtTime(toFreq, t + dur);
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(out || sfxGain);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  // A sung vowel: a buzzy source shaped by two formant filters (f1, f2).
  // `out` = where it goes (default: the effects bus); `to` = glide to this pitch.
  function vowel(f0, start, dur, gain, f1, f2, out, to) {
    const t = ctx.currentTime + start;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 1.08, t);
    o.frequency.exponentialRampToValueAtTime(f0, t + Math.min(0.07, dur * 0.4));
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.025);
    g.gain.setValueAtTime(gain, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    [[f1, 5, 1], [f2, 9, 0.7]].forEach(([f, q, lvl]) => {
      const b = ctx.createBiquadFilter();
      b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
      const bg = ctx.createGain();
      bg.gain.value = lvl;
      o.connect(b); b.connect(bg); bg.connect(g);
    });
    g.connect(out || sfxGain);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // A bad radio: band-limited, a little overdriven. Returns its input node.
  let crunch = null;
  function radio(muffled) {
    if (!crunch) {
      crunch = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) crunch[i] = Math.tanh(((i / 1023) * 2 - 1) * 2.5);
    }
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = muffled ? 650 : 2900;
    const sh = ctx.createWaveShaper(); sh.curve = crunch;
    const g = ctx.createGain(); g.gain.value = 0.5;
    hp.connect(lp); lp.connect(sh); sh.connect(g); g.connect(sfxGain);
    return hp;
  }

  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ------------------------------------------------------------------ SOUNDS */
  const SOUNDS = {
    // A wet, low thump with a little tick on top.
    harvest() {
      tone('sine', rnd(95, 125), 0, 0.14, 0.5, { to: 48 });
      tone('triangle', rnd(190, 240), 0, 0.05, 0.12, { to: 120 });
      noise(0, 0.04, 0.14, 'bandpass', rnd(1600, 2400));
    },
    // Heavier thump plus a jingle of keys.
    crit() {
      tone('sine', 70, 0, 0.32, 0.6, { to: 34 });
      noise(0, 0.09, 0.2, 'bandpass', 900);
      [2093, 2637, 3136].forEach((f, i) => tone('square', f * rnd(0.98, 1.02), 0.02 + i * 0.035, 0.1, 0.05));
    },
    buy() {
      tone('triangle', 330, 0, 0.07, 0.3);
      tone('triangle', 495, 0.05, 0.09, 0.26);
    },
    blip() {
      tone('triangle', 660, 0, 0.05, 0.15);
    },
    upgrade() {
      [392, 494, 587].forEach((f, i) => tone('triangle', f, i * 0.05, 0.14, 0.24));
    },
    research() {
      [523, 659, 784, 1046].forEach((f, i) => tone('sine', f, i * 0.06, 0.3, 0.18));
    },
    // Ominous: two low notes a semitone apart.
    project() {
      tone('sawtooth', 110, 0, 0.7, 0.2, { lowpass: 800 });
      tone('sawtooth', 116.5, 0.18, 0.8, 0.17, { lowpass: 700 });
      noise(0, 0.3, 0.07, 'lowpass', 600);
    },
    // A slightly detuned minor chord, swelling in.
    achievement() {
      [440, 523.25, 659.25].forEach((f, i) => {
        tone('sine', f, i * 0.03, 1.1, 0.15, { attack: 0.04, detune: rnd(-12, 12) });
        tone('triangle', f * 2, i * 0.03 + 0.02, 0.5, 0.04);
      });
    },
    paleSpawn() {
      tone('sine', 1318, 0, 0.9, 0.09, { attack: 0.3, vibrato: 6 });
      tone('sine', 1760, 0.2, 0.8, 0.06, { attack: 0.3, vibrato: 5 });
    },
    paleCatch() {
      [1046, 1568, 2093].forEach((f, i) => tone('sine', f, i * 0.04, 0.7, 0.14));
    },
    // Static burst and a low drone: a new FILE begins.
    file() {
      noise(0, 0.7, 0.35, 'lowpass', 6000, 200);
      tone('sawtooth', 41, 0.05, 2.4, 0.3, { lowpass: 240, attack: 0.3 });
      tone('sawtooth', 41.6, 0.05, 2.4, 0.25, { lowpass: 220, attack: 0.3 });
    },
    // A world falls: a deep swell and a crash of static.
    conquest() {
      tone('sawtooth', 55, 0, 1.6, 0.28, { lowpass: 300, attack: 0.2 });
      tone('sine', 110, 0.1, 1.4, 0.2, { attack: 0.3 });
      noise(0.05, 0.9, 0.18, 'lowpass', 4000, 300);
    },
    // Soft tape hiss under a caption card.
    card() {
      noise(0, 1.2, 0.09, 'highpass', 3000);
    },
    // "KIES! KIES! KIES!": a crowd of thin, slightly wrong voices, three times.
    // Each word: a click (k), a sung "ee", and a buzz (z).
    chant() {
      for (let n = 0; n < 3; n++) {
        const t0 = n * 0.4;
        noise(t0, 0.035, 0.15, 'highpass', 3000);
        for (let v = 0; v < 7; v++) vowel(rnd(170, 300), t0 + 0.03 + rnd(0, 0.045), 0.26, 0.2, rnd(270, 330), rnd(2150, 2500));
        noise(t0 + 0.25, 0.13, 0.07, 'bandpass', 5200);
      }
    },
    // A label on screen flickers: a tiny dropout of static.
    glitch() {
      noise(0, 0.05, 0.05, 'bandpass', 3200);
      noise(0.1, 0.03, 0.035, 'bandpass', 2600);
    },
    // 07:20, MAIN POWER FAILURE: everything winds down, then the emergency relay clunks in.
    powerDown() {
      tone('sawtooth', 120, 0, 1.6, 0.22, { to: 22, lowpass: 900 });
      tone('sine', 60, 0, 1.8, 0.25, { to: 18 });
      noise(0.02, 0.08, 0.3, 'lowpass', 900);
      tone('square', 55, 1.95, 0.07, 0.2, { lowpass: 500 });
      noise(1.95, 0.05, 0.2, 'bandpass', 1400);
    },
    // The ship's computer, alarmed: two falling notes, twice.
    alarm() {
      [0, 0.34].forEach((d) => {
        tone('square', 988, d, 0.14, 0.06, { lowpass: 3000 });
        tone('square', 740, d + 0.15, 0.14, 0.06, { lowpass: 3000 });
      });
    },
    // The ship's computer, calm: one soft chime before it speaks.
    shipChime() {
      tone('sine', 1318, 0, 0.35, 0.1);
      tone('sine', 988, 0.12, 0.45, 0.09);
    },
    // "ESCAPE POD LAUNCH IN 7 · 6 · 5 · 4 · 3 · 2 · 1", then the pod goes.
    countdown() {
      for (let i = 0; i < 7; i++) tone('square', i === 6 ? 1320 : 880, i * 0.95, 0.12, 0.05, { lowpass: 2600 });
      noise(6.7, 1.6, 0.3, 'lowpass', 300, 2500);
      tone('sawtooth', 50, 6.7, 1.6, 0.25, { to: 140, lowpass: 400, attack: 0.1 });
    },
    // [ALIEN WAR CRY]: the chant's crowd, one long falling "aah".
    warcry() {
      for (let v = 0; v < 9; v++) {
        const f0 = rnd(190, 360);
        vowel(f0, rnd(0, 0.15), 2.3, 0.16, rnd(680, 780), rnd(1050, 1200), null, f0 * 0.5);
      }
      noise(0, 2.2, 0.06, 'bandpass', 2200);
    },
    // [SOMETHING MOVES IN THE VENTS]: a scrape through sheet metal, and a knock.
    vents() {
      noise(0, 1.4, 0.16, 'bandpass', 500, 1400);
      noise(0.5, 0.9, 0.1, 'bandpass', 900, 400);
      tone('square', 212, 1.5, 0.06, 0.12, { lowpass: 1200 });
      tone('square', 318, 1.58, 0.05, 0.08, { lowpass: 1200 });
    },
    // [RELOADING]: click, clack.
    reload() {
      noise(0, 0.03, 0.3, 'bandpass', 2600);
      tone('square', 320, 0, 0.02, 0.06);
      noise(0.28, 0.05, 0.3, 'bandpass', 1700);
      tone('square', 180, 0.28, 0.03, 0.08);
    },
    // [END OF RECORDING]: the tape slows to a stop.
    tapeStop() {
      tone('sawtooth', 220, 0, 0.55, 0.14, { to: 28, lowpass: 1200 });
      noise(0, 0.5, 0.12, 'lowpass', 4000, 200);
    },
    // THE LAST WORDS: a voice let go — a soft falling note, and a breath out.
    release() {
      const f = rnd(520, 700);
      tone('sine', f, 0, 1.6, 0.16, { to: f * 0.5, attack: 0.05 });
      tone('triangle', f * 1.5, 0.05, 1.2, 0.05, { to: f * 0.75, attack: 0.08 });
      noise(0.1, 1.1, 0.05, 'lowpass', 1800, 300);
    },
    // The tape starts: a mechanical clunk, then hiss.
    tapeStart() {
      tone('square', 70, 0, 0.06, 0.2, { lowpass: 600 });
      noise(0.02, 0.05, 0.25, 'bandpass', 1200);
      noise(0.08, 2.4, 0.07, 'highpass', 2500);
    },
    deny() {
      tone('square', 90, 0, 0.09, 0.09, { lowpass: 400 });
    },
    // THE LAST SHIP: a new phase. A low hit and a rising alarm.
    phase() {
      tone('sawtooth', 49, 0, 1.2, 0.3, { lowpass: 260, attack: 0.02 });
      noise(0, 0.5, 0.2, 'lowpass', 2500, 200);
      [440, 466, 440, 466].forEach((f, i) => tone('square', f, 0.25 + i * 0.22, 0.16, 0.05, { lowpass: 1800 }));
    },
    // A burst from a rotary gun: fast clicks of filtered noise.
    gun() {
      for (let i = 0; i < 14; i++) {
        noise(i * 0.055, 0.04, 0.26, 'bandpass', rnd(900, 1500));
        tone('square', rnd(60, 80), i * 0.055, 0.03, 0.12, { lowpass: 500 });
      }
      noise(0.8, 0.6, 0.08, 'highpass', 4000);
    },
    // Fall again: everything drops a long way.
    fold() {
      tone('sine', 220, 0, 3.5, 0.3, { to: 27, attack: 0.05 });
      tone('triangle', 330, 0.1, 3.2, 0.12, { to: 41 });
      noise(0, 3, 0.12, 'lowpass', 3000, 100);
    },
    // Radio squelch and two beeps: an incoming transmission.
    tx() {
      noise(0, 0.25, 0.2, 'bandpass', 1400);
      tone('square', 880, 0.28, 0.08, 0.08, { lowpass: 2500 });
      tone('square', 660, 0.4, 0.1, 0.08, { lowpass: 2500 });
      noise(0.52, 0.15, 0.1, 'bandpass', 1800);
    },
  };

  // Minimum gap between repeats of the same sound (seconds), so fast
  // clicking doesn't turn into a wall of noise.
  const MIN_GAP = { harvest: 0.035, crit: 0.05, buy: 0.03, deny: 0.15, blip: 0.05 };

  A.play = function (name) {
    if (!A.enabled || !ctx || !SOUNDS[name] || A.hidden) return;
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    if (MIN_GAP[name] && lastPlayed[name] && now - lastPlayed[name] < MIN_GAP[name]) return;
    lastPlayed[name] = now;
    try { SOUNDS[name](); } catch (e) { /* never let audio break the game */ }
  };

  /* The sleep scene (FILE 02): the music sinks under a deep, slow drone. */
  A.sleep = function (on) {
    if (!ctx) return;
    M.duck(on ? 0.12 : 1);
    if (on && !A._drone && A.enabled) {
      const t = ctx.currentTime;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 150; f.Q.value = 4;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 2.5);
      const oscs = [36.7, 37.05, 18.4].map((hz, i) => { const o = ctx.createOscillator(); o.type = i === 2 ? 'sine' : 'sawtooth'; o.frequency.value = hz; o.connect(f); o.start(t); return o; });
      f.connect(g); g.connect(sfxGain);
      A._drone = { oscs, g };
    } else if (!on && A._drone) {
      const d = A._drone, t = ctx.currentTime;
      A._drone = null;
      d.g.gain.cancelScheduledValues(t);
      d.g.gain.setValueAtTime(Math.max(0.0001, d.g.gain.value), t);
      d.g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      d.oscs.forEach((o) => { try { o.stop(t + 1.6); } catch (e) { /* already stopped */ } });
    }
  };
  /** One heartbeat (lub-dub), k = 0..1 loudness. Five of them are coming closer. */
  A.heartbeat = function (k) {
    if (!A.enabled || !ctx || A.hidden) return;
    if (ctx.state === 'suspended') ctx.resume();
    try {
      tone('sine', 58, 0, 0.22, 0.12 + 0.5 * k, { to: 36 });
      tone('sine', 54, 0.27, 0.2, 0.08 + 0.35 * k, { to: 34 });
    } catch (e) { /* never let audio break the game */ }
  };

  /* Static hiss used by the black box player while it plays. */
  /* --------------------------------------------------------- HIDDEN TAB
   * Browsers slow timers down in hidden tabs, so generated music would
   * stutter there. All sound pauses while the tab is hidden and picks up
   * where it left off when you come back (main.js calls these).
   * --------------------------------------------------------------------- */
  A.hidden = false;
  A.pause = function () {
    A.hidden = true;
    if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  };
  A.resume = function () {
    A.hidden = false;
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  };

  /* ----------------------------------------------------------------- VOICES
   * No words and no speech synthesis: a murmur shaped like a voice on a bad
   * radio. Each speaker has their own pitch; shouting is higher, louder and
   * quicker; a question rises at the end; "DARREN?" (not quite him) wobbles.
   * --------------------------------------------------------------------- */
  const VOICE = { CASE: 92, FORREST: 118, JOE: 128, DARREN: 138, MATEO: 160, NICK: 108, 'MISSION CONTROL': 108, 'ODYSSEY 9': 118, SHIP: 150, US: 145, CALM: 120 };
  const VOWELS = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [660, 1720]];

  /** Murmur a line in `who`'s voice. Returns how long it lasts (seconds). */
  A.voice = function (who, text, opts) {
    if (!A.enabled || !ctx || A.hidden) return 0;
    opts = opts || {};
    const name = String(who || '').replace(/[^A-Z0-9 ]/g, '').trim();
    const shout = /!/.test(text) || (/[A-Z]{3}/.test(text) && !/[a-z]/.test(text));
    const wrong = /\?$/.test(String(who || ''));
    const flat = name === 'SHIP';
    let f0 = opts.f0 || VOICE[name] || 140;
    if (shout && !flat) f0 *= 1.3;
    const words = String(text).replace(/\[[^\]]*\]/g, ' ').split(/\s+/).filter(Boolean).length || 3;
    const syl = Math.min(22, Math.max(3, Math.round(words * 1.4)));
    const step = flat ? 0.11 : shout ? 0.1 : 0.125;
    const out = radio(opts.muffled || /INAUDIBLE/.test(text));
    const asks = /\?/.test(text);
    let t = opts.delay || 0;
    noise(t, 0.05, 0.1, 'bandpass', 1800);                       // the mic keys up
    t += 0.06;
    for (let i = 0; i < syl; i++) {
      const [a, b] = VOWELS[Math.floor(Math.random() * VOWELS.length)];
      const drift = flat ? 1 : (1.1 - (i / syl) * 0.2) * (asks && i > syl - 3 ? 1.25 : 1);
      const f = f0 * drift * (wrong ? 1 + (Math.random() - 0.5) * 0.45 : flat ? 1 : rnd(0.96, 1.04));
      const d = flat ? step : step * rnd(0.7, 1.3);
      vowel(f, t, d, shout ? 0.5 : 0.35, a * rnd(0.95, 1.05), b * rnd(0.95, 1.05), out);
      if (Math.random() < 0.45) noise(t + d * 0.85, 0.03, 0.08, 'highpass', 3500, null, out);   // a consonant
      t += d + (Math.random() < 0.18 ? 0.09 : 0.012);                // the gaps between words
    }
    noise(t, 0.07, 0.08, 'bandpass', 1500);                       // and lets go
    return t + 0.1;
  };

  /** The sound of one line of a recording (the black box, the cold open). Returns its length. */
  A.line = function (who, text) {
    if (!A.enabled || !ctx || A.hidden) return 0;
    if (ctx.state === 'suspended') ctx.resume();
    const t = String(text || ''), later = (sec, name) => setTimeout(() => A.play(name), sec * 1000);
    try {
      if (/KIES! KIES!/.test(t)) { SOUNDS.chant(); return 1.3; }
      if (/\[GUNFIRE\]/.test(t)) { SOUNDS.gun(); later(1.1, 'reload'); later(1.8, 'gun'); return 2.8; }
      if (/ESCAPE POD LAUNCH/.test(t)) { SOUNDS.alarm(); SOUNDS.countdown(); return 7.5; }
      if (/WAR CRY/.test(t)) { SOUNDS.warcry(); return 2.4; }
      if (/^\[END OF/.test(t)) { SOUNDS.tapeStop(); A.hiss(false); return 0.6; }
      if (/IN THE VENTS\]/.test(t)) { SOUNDS.vents(); return 1.8; }
      if (/TWO VOICES/.test(t)) {
        A.voice('DARREN', 'AAAH! AAAH! AAAH! AAAH!', { f0: 250 });
        return Math.max(2, A.voice('CALM', 'it is all right. it is all right now. everything is okay.'));
      }
      if (String(who) === 'SHIP') {
        SOUNDS[/WARNING|BREACH|LOST|FAILURE|LAUNCH/.test(t) ? 'alarm' : 'shipChime']();
        return A.voice('SHIP', t, { delay: 0.6 });
      }
      if (who) return A.voice(who, t);
      SOUNDS.blip();
    } catch (e) { /* never let audio break the game */ }
    return 0.3;
  };

  A.hiss = function (on) {
    if (!ctx) return;
    if (on && !A._hiss) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.6;
      const g = ctx.createGain(); g.gain.value = A.enabled ? 0.035 : 0;
      src.connect(f); f.connect(g); g.connect(sfxGain);
      src.start();
      A._hiss = { src, g };
    } else if (!on && A._hiss) {
      try { A._hiss.src.stop(); } catch (e) { /* already stopped */ }
      A._hiss = null;
    }
  };

  /* =====================================================================
   *  MUSIC — generated live, never repeats exactly.
   *  Every FILE has its own band, not just its own key:
   *    1 NEXUS     a music box a half-step flat, over a sterile hum
   *    2 ICE       whale glides, drips, ice cracking, deep cold drone
   *    3 SHIP      heartbeat, a nervous bass ostinato, sonar pings
   *    4 RECORDING warped tape pads, vinyl crackle, radio static
   *    5 REACH     slow rising arpeggios and a wordless choir
   *    6 GALAXY    a huge choir, far bells, the keys jingling
   *    7 THE FIGHT drums, a driving bass line, an alarm
   *    8 AFTER     sparse piano and wind
   *  Each mood lists LAYERS (see LAYER below); every layer has its own clock.
   * =================================================================== */
  const MOODS = {
    1: { root: 73.42, scale: [0, 2, 3, 5, 7, 8, 10], drone: { gain: 0.09, cut: 320 }, delay: 0.42,
      layers: [
        { kind: 'box', bpm: 76, oct: 3, detune: -38, gain: 0.05, pattern: [0, 2, 4, 7, 4, 2, 0, null, 3, 5, 7, 9, 7, 5, 4, null], restChance: 0.35 },
        { kind: 'pad', every: [16, 24], oct: 1, type: 'triangle', gain: 0.03, attack: 4, len: 12 },
      ] },
    2: { root: 69.30, scale: [0, 1, 3, 5, 7, 8, 10], drone: { gain: 0.2, cut: 170 }, delay: 0.62,
      layers: [
        { kind: 'whale', every: [8, 15], oct: 2, gain: 0.05, len: 5 },
        { kind: 'drip', every: [0.7, 2.8], gain: 0.035 },
        { kind: 'crack', every: [7, 16], gain: 0.045 },
      ] },
    3: { root: 55.00, scale: [0, 1, 3, 5, 6, 8, 10], drone: { gain: 0.13, cut: 240 }, delay: 0.33,
      layers: [
        { kind: 'heart', period: 1.45 },
        { kind: 'bass', bpm: 100, oct: 1, gain: 0.07, cut: 520, pattern: [0, null, 0, null, 1, null, 0, null, 0, null, 0, null, 6, null, 4, null] },
        { kind: 'sonar', every: [6, 11], gain: 0.04 },
        { kind: 'creak', every: [9, 17], gain: 0.05 },
      ] },
    4: { root: 82.41, scale: [0, 2, 3, 5, 7, 8, 10], drone: { gain: 0.08, cut: 420 }, delay: 0.38,
      layers: [
        { kind: 'pad', every: [8, 13], oct: 2, type: 'triangle', gain: 0.04, attack: 2, len: 8, wobble: true },
        { kind: 'bell', every: [2.2, 5.5], oct: [3], type: 'square', gain: 0.022, len: 1.4, cut: 1300, warble: 25 },
        { kind: 'crackle', perSec: 7, gain: 0.02 },
        { kind: 'static', every: [5, 11], gain: 0.03 },
      ] },
    5: { root: 92.50, scale: [0, 2, 4, 6, 7, 9, 11], drone: { gain: 0.1, cut: 520 }, delay: 0.7,
      layers: [
        { kind: 'arp', bpm: 66, oct: 3, gain: 0.035, pattern: [0, 2, 4, 6, 7, 6, 4, 2], shiftEvery: 4 },
        { kind: 'choir', every: [11, 17], oct: 2, gain: 0.035, attack: 4, len: 11 },
      ] },
    6: { root: 61.74, scale: [0, 2, 3, 5, 7, 9, 10], drone: { gain: 0.17, cut: 210 }, delay: 0.85,
      layers: [
        { kind: 'choir', every: [9, 14], oct: 2, gain: 0.045, attack: 5, len: 12 },
        { kind: 'bell', every: [3, 7], oct: [4, 5], type: 'sine', gain: 0.045, len: 3 },
        { kind: 'jingle', every: [10, 18], gain: 0.03 },
      ] },
    7: { root: 55.00, scale: [0, 1, 3, 5, 7, 8, 10], drone: { gain: 0.12, cut: 650 }, delay: 0.3,
      layers: [
        { kind: 'drums', bpm: 128, kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.' },
        { kind: 'bass', bpm: 128, oct: 1, gain: 0.06, cut: 800, steps: 4, pattern: [0, 0, 0, 1, 0, 0, 3, 0, 0, 0, 0, 1, 0, 5, 4, 3] },
        { kind: 'alarm', every: [4, 7], gain: 0.03 },
      ] },
    8: { root: 87.31, scale: [0, 2, 4, 7, 9], drone: { gain: 0.035, cut: 180 }, delay: 1.1,
      layers: [
        { kind: 'piano', every: [1.6, 4.4], oct: [3, 4], gain: 0.06 },
        { kind: 'wind', every: [8, 14], gain: 0.03 },
      ] },
  };

  const M = (A.music = { on: true, volume: 0.5, file: 1, booted: false });
  let drone = null, delayIn = null, timer = null, clocks = [];

  M.boot = function () {
    if (M.booted || !ctx) return;
    M.booted = true;
    // echo/delay send shared by everything melodic
    delayIn = ctx.createGain(); delayIn.gain.value = 0.35;
    const dl = ctx.createDelay(2); dl.delayTime.value = MOODS[M.file].delay;
    const fb = ctx.createGain(); fb.gain.value = 0.42;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700;
    delayIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(musicGain);
    M._delay = dl;
    // drone: two detuned saws and a sub, through a slowly moving filter
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = MOODS[M.file].drone.cut; filt.Q.value = 3;
    const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.frequency.value = 0.035; lfoG.gain.value = 90;
    lfo.connect(lfoG); lfoG.connect(filt.frequency); lfo.start();
    const dg = ctx.createGain(); dg.gain.value = MOODS[M.file].drone.gain;
    filt.connect(dg); dg.connect(musicGain);
    const r = MOODS[M.file].root;
    const oscs = [['sawtooth', 1], ['sawtooth', 1.006], ['sine', 0.5]].map(([type, k]) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = r * k; o.connect(filt); o.start(); return { o, k };
    });
    drone = { oscs, filt, gain: dg };
    resetClocks();
    M.apply();
    schedule();
  };

  /** Fade the music to its current volume (or to silence when off). */
  M.apply = function () {
    if (!ctx || !musicGain) return;
    const target = M.on ? M.volume * LEVELS.music * M.duckK : 0;
    musicGain.gain.cancelScheduledValues(ctx.currentTime);
    musicGain.gain.setTargetAtTime(target, ctx.currentTime, 1.2);
  };
  M.duckK = 1;
  /** Turn the music down to a fraction of its volume (1 = normal), e.g. while the Kies sleep. */
  M.duck = function (k) { M.duckK = k; M.apply(); };
  M.setOn = function (on) { M.on = on; M.apply(); };
  M.setVolume = function (v) { M.volume = v; M.apply(); };

  /** Move to the mood of n (FILE 1-6, 7 = the fight, 8 = after the ending). */
  M.setFile = function (n) {
    const f = MOODS[n] ? n : Math.min(8, Math.max(1, n));
    if (f === M.file) return;
    M.file = f;
    if (!drone) return;
    const mood = MOODS[f], now = ctx.currentTime;
    drone.oscs.forEach(({ o, k }) => o.frequency.setTargetAtTime(mood.root * k, now, 3));
    drone.filt.frequency.setTargetAtTime(mood.drone.cut, now, 2);
    drone.gain.gain.setTargetAtTime(mood.drone.gain, now, 2);
    M._delay.delayTime.setTargetAtTime(mood.delay, now, 2);
    resetClocks();
  };

  const noteHz = (mood, degree, octave) => {
    const sc = mood.scale;
    const semis = sc[((degree % sc.length) + sc.length) % sc.length] + 12 * (octave + Math.floor(degree / sc.length));
    return mood.root * Math.pow(2, semis / 12);
  };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // One musical note on the music bus. opts: attack, lowpass, bandpass [hz...],
  // vibrato {rate, depth}, detune (cents), to (glide to hz), delay (send amount).
  function note(type, freq, at, dur, gain, opts) {
    opts = opts || {};
    const t = Math.max(ctx.currentTime, at);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur * 0.9);
    if (opts.detune) o.detune.value = opts.detune;
    const attack = Math.min(opts.attack || 0.01, dur * 0.8);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let head = o;
    if (opts.lowpass) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opts.lowpass; head.connect(f); head = f; }
    if (opts.bandpass) {
      // formants: a few band-passes in parallel make a saw sound like voices
      const mix = ctx.createGain();
      opts.bandpass.forEach((hz) => { const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = 6; head.connect(f); f.connect(mix); });
      head = mix;
    }
    head.connect(g); g.connect(musicGain);
    if (opts.delay) { const sg = ctx.createGain(); sg.gain.value = opts.delay; g.connect(sg); sg.connect(delayIn); }
    if (opts.vibrato) {
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = opts.vibrato.rate; lg.gain.value = freq * opts.vibrato.depth;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.05);
    }
    o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(at, dur, gain, type, hz, toHz) {
    const t = Math.max(ctx.currentTime, at);
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(hz, t); f.Q.value = 0.9;
    if (toHz) f.frequency.exponentialRampToValueAtTime(toHz, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(musicGain);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  // LAYER: what each kind of layer plays at time `at` (seconds, ctx time).
  // Rhythmic layers play one STEP; the rest play one EVENT.
  const LAYER = {
    box(L, mood, at, step) {            // a music box, slightly flat
      const d = L.pattern[step % L.pattern.length];
      if (d === null || L.resting) return;
      note('triangle', noteHz(mood, d, L.oct), at, 1.1, L.gain, { detune: L.detune, delay: 0.5 });
      note('sine', noteHz(mood, d, L.oct + 1), at, 0.5, L.gain * 0.25, { detune: L.detune });
    },
    bass(L, mood, at, step) {           // ostinato
      const d = L.pattern[step % L.pattern.length];
      if (d === null) return;
      note('sawtooth', noteHz(mood, d, L.oct), at, 60 / L.bpm / (L.steps || 2) * 0.9, L.gain, { lowpass: L.cut, attack: 0.005 });
    },
    arp(L, mood, at, step) {            // a slow arpeggio that climbs to a new chord now and then
      const d = L.pattern[step % L.pattern.length] + (L.shift || 0);
      note('sine', noteHz(mood, d, L.oct), at, 0.9, L.gain, { delay: 0.6 });
    },
    drums(L, mood, at, step) {
      const i = step % 16;
      if (L.kick[i] === 'x') note('sine', 120, at, 0.22, 0.35, { to: 40, attack: 0.002 });
      if (L.snare[i] === 'x') hiss(at, 0.16, 0.16, 'bandpass', 1800);
      if (L.hat[i] === 'x') hiss(at, 0.05, 0.06, 'highpass', 7000);
    },
    heart(L, mood, at) {
      note('sine', 52, at, 0.22, 0.24, { to: 38 });
      note('sine', 52, at + 0.28, 0.2, 0.16, { to: 38 });
    },
    pad(L, mood, at) {                  // a slow three-note chord
      const base = Math.floor(Math.random() * mood.scale.length);
      [0, 2, 4].forEach((stp, i) => note(L.type, noteHz(mood, base + stp, L.oct), at + i * 0.15, L.len, L.gain,
        { attack: L.attack, lowpass: 1500, delay: 0.4, vibrato: L.wobble ? { rate: 0.35 + Math.random() * 0.3, depth: 0.012 } : null }));
    },
    choir(L, mood, at) {                // wordless voices: saws through formant filters
      const base = Math.floor(Math.random() * mood.scale.length);
      const vowel = pick([[700, 1150], [400, 1900], [550, 850]]);
      [0, 2, 4].forEach((stp, i) => note('sawtooth', noteHz(mood, base + stp, L.oct), at + i * 0.3, L.len, L.gain,
        { attack: L.attack, bandpass: vowel, delay: 0.3, vibrato: { rate: 5, depth: 0.004 } }));
    },
    bell(L, mood, at) {
      const hz = noteHz(mood, Math.floor(Math.random() * 7), pick(L.oct));
      note(L.type, hz, at, L.len, L.gain, { lowpass: L.cut, detune: L.warble ? (Math.random() - 0.5) * 2 * L.warble : 0, delay: 0.5 });
    },
    piano(L, mood, at) {                // a struck note: quick attack, long fade, a quiet octave above
      const hz = noteHz(mood, Math.floor(Math.random() * 10), pick(L.oct));
      note('triangle', hz, at, 3.2, L.gain, { attack: 0.004, delay: 0.5 });
      note('sine', hz * 2, at, 1.2, L.gain * 0.3, { attack: 0.004 });
    },
    whale(L, mood, at) {                // a long glide between two low notes
      const a = noteHz(mood, Math.floor(Math.random() * 7), L.oct), b = noteHz(mood, Math.floor(Math.random() * 7), L.oct);
      note('sine', a, at, L.len, L.gain, { to: b, attack: 1.5, vibrato: { rate: 3, depth: 0.01 }, delay: 0.6 });
    },
    drip(L, mood, at) {
      const hz = 1200 + Math.random() * 1600;
      note('sine', hz, at, 0.18, L.gain, { to: hz * 0.55, attack: 0.002, delay: 0.8 });
    },
    crack(L, mood, at) { hiss(at, 0.35, L.gain, 'highpass', 2500 + Math.random() * 2000, 800); },
    sonar(L, mood, at) { note('sine', 1150, at, 1.4, L.gain, { attack: 0.004, delay: 0.9 }); },
    creak(L, mood, at) { hiss(at, 1.2, L.gain, 'bandpass', 260 + Math.random() * 200, 140); },
    static(L, mood, at) { hiss(at, 0.3 + Math.random() * 0.6, L.gain, 'bandpass', 1200 + Math.random() * 1800); },
    crackle(L, mood, at) { hiss(at, 0.012, L.gain * (0.5 + Math.random()), 'highpass', 3000); },
    jingle(L, mood, at) {               // keys, keys, keys
      for (let i = 0; i < 5; i++) note('square', 2400 + Math.random() * 1400, at + i * 0.07 + Math.random() * 0.03, 0.08, L.gain, { lowpass: 5000, attack: 0.002 });
    },
    alarm(L, mood, at) {
      note('square', 880, at, 0.22, L.gain, { lowpass: 2000 });
      note('square', 660, at + 0.25, 0.22, L.gain, { lowpass: 2000 });
    },
    wind(L, mood, at) { hiss(at, 5, L.gain, 'lowpass', 300, 900); },
  };
  const RHYTHMIC = { box: 1, bass: 1, arp: 1, drums: 1 };

  function resetClocks() {
    const now = ctx ? ctx.currentTime + 0.3 : 0;
    clocks = MOODS[M.file].layers.map((L) => Object.assign({}, L, { next: now + (RHYTHMIC[L.kind] || L.kind === 'heart' ? 0 : Math.random() * 3), step: 0 }));
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(schedule, 200);
    if (!ctx || !M.on || ctx.state !== 'running') return;
    const mood = MOODS[M.file], horizon = ctx.currentTime + 0.45;
    for (const L of clocks) {
      // A late timer (a busy or hidden tab): skip the missed notes, never play them all at once.
      if (L.next < ctx.currentTime - 0.1) L.next = ctx.currentTime + 0.05;
      let guard = 0;
      while (L.next < horizon && guard++ < 64) {
        try {
          if (RHYTHMIC[L.kind]) {
            if (L.kind === 'box' && L.step % L.pattern.length === 0) L.resting = Math.random() < L.restChance;
            if (L.kind === 'arp' && L.step % (L.pattern.length * L.shiftEvery) === 0) L.shift = Math.floor(Math.random() * 4);
            LAYER[L.kind](L, mood, L.next, L.step);
            L.step++;
            L.next += 60 / L.bpm / (L.steps || (L.kind === 'drums' ? 4 : 2));
          } else if (L.kind === 'heart') {
            LAYER.heart(L, mood, L.next);
            L.next += L.period;
          } else if (L.kind === 'crackle') {
            LAYER.crackle(L, mood, L.next);
            L.next += Math.random() * 2 / L.perSec;
          } else {
            LAYER[L.kind](L, mood, L.next);
            L.next += L.every[0] + Math.random() * (L.every[1] - L.every[0]);
          }
        } catch (e) { L.next = horizon + 1; }   // never let music break the game
      }
    }
  }
})();
