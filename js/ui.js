/* ============================================================================
 *  SCREEN  (js/ui.js)
 * ============================================================================
 *  Draws the game state onto the page and turns clicks / keys into game
 *  actions. Game rules live in js/game.js; this file only displays them.
 *
 *  Performance note: numbers refresh ~10 times a second (CONFIG.time.uiMs).
 *  Every write goes through setText/toggle helpers that skip the DOM when
 *  nothing changed, so screen readers aren't spammed and the page stays fast.
 * ========================================================================== */

window.J = window.J || {};

(function () {
  const C = J.CONFIG, T = J.TEXT, G = J.game;
  const UI = (J.ui = {});

  /* ---------------------------------------------------------------- HELPERS */
  const $ = (id) => document.getElementById(id);
  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function setText(e, t) { t = String(t); if (e._t !== t) { e.textContent = t; e._t = t; } }
  function setAttr(e, a, v) { v = String(v); if (e.getAttribute(a) !== v) e.setAttribute(a, v); }
  function toggle(e, cls, on) { if (e.classList.contains(cls) !== !!on) e.classList.toggle(cls, !!on); }
  function show(e, on) { if (e.hidden === !!on) e.hidden = !on; }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (n) => J.fmt(n);
  const fmtR = (n) => (n > 0 && n < 0.1 ? '<0.1' : J.fmtRate(n));
  const s = () => J.state;
  const m = () => J.mods;

  const reducedMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  UI.animOn = true;
  UI.ready = false;        // false while building the screen for the first time (no bounce-in)
  UI.cardOpen = false;

  /* =====================================================================
   *  INIT
   * =================================================================== */
  UI.init = function () {
    $('eye-art').innerHTML = J.ICONS.eye;
    $('echo-icon').innerHTML = J.ICONS.echo;
    $('world-icon').innerHTML = J.ICONS.world;
    $('key-icon').innerHTML = J.ICONS.keyring;
    $('keys-icon').innerHTML = J.ICONS.keyring;
    $('boss-art').innerHTML = J.ICONS.caseship;
    $('lattice-intro').textContent = T.latticeIntro;
    $('version').textContent = 'v' + C.version;
    setText($('game-title'), T.title);
    $('game-title').dataset.text = T.title;
    setText($('game-subtitle'), T.subtitle);

    // --- harvest
    $('eye').addEventListener('click', (e) => {
      // keyboard "clicks" have no pointer position: burst from the eye's centre
      if (e.detail === 0) UI.harvest();
      else UI.harvest(e.clientX, e.clientY);
    });

    // --- tabs
    TABS.forEach((name) => {
      $('tab-' + name).addEventListener('click', () => UI.showTab(name));
    });
    bindLatticePan();
    bindBlackbox();
    bindKeys();
    bindHands();
    bindSecrets();
    bindPhotosAndReports();
    $('finale-btn').addEventListener('click', finalePress);
    $('btn-gear').addEventListener('click', () => {
      const onSettings = UI.activeTab === 'settings' && (UI.screen === 'hive' || !UI.isPhone());
      UI.goTab(onSettings ? 'hive' : 'settings');
    });
    $('voyage-map').addEventListener('click', () => UI.goTab('map'));
    $('voyage-sleep').addEventListener('click', () => UI.sleep());
    $('sleep-skip').addEventListener('click', () => UI.wake());
    $('tab-hive').parentElement.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const tabs = [...document.querySelectorAll('.tab')].filter((t) => !t.hidden);
      const i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus();
      next.click();
      e.preventDefault();
    });

    // --- buy amount
    $('buy-amount').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      s().settings.buyAmount = b.dataset.amt === 'max' ? 'max' : Number(b.dataset.amt);
      UI.syncBuyAmount();
    });

    bindScreens();
    bindSettings();
    bindCard();
    bindEyeTracking();
    bindKeyboard();
    bindGameEvents();

    if (reducedMotionQuery && reducedMotionQuery.addEventListener) {
      reducedMotionQuery.addEventListener('change', () => UI.applySettings());
    }
  };

  /** Rebuild everything from scratch (after load, import or reset). */
  UI.fullRebuild = function () {
    UI.ready = false;
    for (const id in ROLL) ROLL[id].v = null;        // numbers snap after a load
    genSig = upgSig = projSig = null; latticeBuilt = false; achBuilt = false; buffSig = null; // null = force a rebuild
    txShown = undefined; crewBuilt = false; conqSig = null; jobsBuilt = false; lidK = -1; hintAcc = 1e9;
    latticeCentred = false; mapSig = null; formsSig = null; archiveSig = -1;
    bossSig = null; keysSig = null; recSig = null; $('ending-choices').innerHTML = ''; $('fall-confirm').hidden = true;
    handsShown = -1; setLatticeMax(false); evSig = null; repSig = null;
    if (PH.open) UI.closePhoto(); if (REP.open) UI.closeReport();
    for (const k in nodeEls) delete nodeEls[k];
    if (BB.open) UI.closeBlackbox();
    $('crew').innerHTML = ''; $('jobs').innerHTML = ''; $('conquest-next').innerHTML = '';
    for (const k in genRows) delete genRows[k];
    $('gens').innerHTML = ''; $('upgrades').innerHTML = ''; $('projects').innerHTML = '';
    $('lattice').innerHTML = ''; $('achievements').innerHTML = '';
    removePaleEl();
    J.fx.clear();
    UI.applySettings();
    renderLogAll();
    ticker.bag = []; ticker.sig = ''; ticker.started = false;
    UI.update(true);
    UI.ready = true;
  };

  /* =====================================================================
   *  HARVEST
   * =================================================================== */
  function eyeCentre() {
    const r = $('eye').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  UI.harvest = function (x, y) {
    J.audio.unlock();
    UI.lastHarvest = performance.now();
    const r = G.click();
    if (!r) return;
    if (x === undefined) {
      const c = eyeCentre();
      x = c.x + (Math.random() - 0.5) * 60; y = c.y + (Math.random() - 0.5) * 40;
    }
    J.audio.play(r.crit ? 'crit' : 'harvest');
    if (r.crit) UI.haptic(12);
    J.fx.burst(x, y, r.crit);
    J.fx.floater(x, y - 14, (r.crit ? 'CRITICAL +' : '+') + fmtR(r.value), r.crit ? 'crit' : 'normal');
    const eye = $('eye');
    if (UI.animOn) {
      eye.classList.remove('pulse'); void eye.offsetWidth; eye.classList.add('pulse');
      if (r.crit) J.fx.shake(eye);
    }
  };

  /* =====================================================================
   *  TABS
   * =================================================================== */
  const TABS = ['hive', 'map', 'lattice', 'keys', 'records', 'settings'];
  UI.activeTab = 'hive';
  UI.showTab = function (name) {
    if (name === 'lattice' && !G.latticeOpen()) return;
    if (name === 'map' && !m().unlocks.map) return;
    if (name === 'keys' && !G.keysOpen()) return;
    if (name !== 'lattice') setLatticeMax(false);
    UI.activeTab = name;
    TABS.forEach((t) => {
      setAttr($('tab-' + t), 'aria-selected', t === name ? 'true' : 'false');
      $('tab-' + t).tabIndex = t === name ? 0 : -1;
      show($('panel-' + t), t === name);
    });
    if (name === 'records') updateRecords(true);
    if (name === 'lattice') updateLattice();
    if (name === 'map') { mapSig = null; updateMap(); }
    if (name === 'keys') { keysSig = null; recSig = null; updateKeys(); }
    if (name === 'settings') updateSettingsControls();
    $('panel-' + name).closest('.col').scrollTop = 0;
  };

  UI.syncBuyAmount = function () {
    const amt = String(s().settings.buyAmount);
    document.querySelectorAll('#buy-amount button').forEach((b) => setAttr(b, 'aria-pressed', b.dataset.amt === amt ? 'true' : 'false'));
    updateGens();
  };

  UI.cycleBuyAmount = function () {
    const order = [1, 10, 25, 'max'];
    const i = order.indexOf(s().settings.buyAmount);
    s().settings.buyAmount = order[(i + 1) % order.length];
    UI.syncBuyAmount();
  };

  /* =====================================================================
   *  PHONE SCREENS — on a phone (or a short landscape screen) only one
   *  column shows at a time: EYE, HIVE (the tabs) or LOG, picked from the
   *  bar at the bottom. A small eye floats over HIVE and LOG so you can
   *  harvest while you shop. The layout itself is all in style.css.
   * =================================================================== */
  const phoneQuery = window.matchMedia ? window.matchMedia('(max-width: 700px), (max-width: 1000px) and (max-height: 599px)') : null;
  UI.isPhone = () => !!(phoneQuery && phoneQuery.matches);
  UI.screen = 'eye';
  let logUnread = 0;

  UI.setScreen = function (name) {
    if (UI.screen === name) return;
    UI.screen = name;
    document.documentElement.dataset.screen = name;
    document.querySelectorAll('#m-nav button').forEach((b) => setAttr(b, 'aria-pressed', b.dataset.screen === name ? 'true' : 'false'));
    if (name === 'log') logUnread = 0;
    const col = { eye: '.col-left', hive: '.col-mid', log: '.col-right' }[name];
    if (UI.isPhone() && col) document.querySelector(col).scrollTop = 0;
    updateScreenDots();
  };

  /** Switch to a tab, and on a phone bring the HIVE screen (where the tabs live) forward. */
  UI.goTab = function (name) {
    UI.showTab(name);
    if (UI.activeTab === name) UI.setScreen('hive');
  };

  function bindScreens() {
    document.documentElement.dataset.screen = UI.screen;
    document.querySelector('.skip-link').addEventListener('click', () => UI.setScreen('hive'));
    $('m-nav').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      // HIVE pressed while already on it: back to the Hive tab.
      if (b.dataset.screen === 'hive' && UI.screen === 'hive') UI.showTab('hive');
      UI.setScreen(b.dataset.screen);
    });
    $('m-eye').addEventListener('click', (e) => {
      const r = $('m-eye').getBoundingClientRect();
      UI.harvest(e.detail === 0 ? undefined : r.left + r.width / 2, e.detail === 0 ? undefined : r.top + 4);
      const me = $('m-eye');
      if (UI.animOn) { me.classList.remove('pulse'); void me.offsetWidth; me.classList.add('pulse'); }
    });
  }

  // Red dots on HIVE (something worth a look) and LOG (new entries), when you are elsewhere.
  function updateScreenDots() {
    const hiveNews = UI.screen !== 'hive' &&
      (!$('tx-block').hidden || !$('ending-block').hidden || !!document.querySelector('#projects .can, #upgrades .can'));
    show($('m-dot-hive'), hiveNews);
    show($('m-dot-log'), UI.screen !== 'log' && logUnread > 0);
  }

  /* =====================================================================
   *  BROODS (generators)
   * =================================================================== */
  const genRows = {};
  let genSig = null;

  /** Visible broods, current FILE first (this order is also the 1-9 key order). */
  UI.visibleGens = function () {
    return G.gens.filter((g) => G.genAvailable(g)).sort((a, b) => (b.file - a.file) || (a.index - b.index));
  };

  function buildGens() {
    const vis = UI.visibleGens();
    const sig = vis.map((g) => g.id).join(',');
    if (sig === genSig) return;
    genSig = sig;
    const box = $('gens');
    box.innerHTML = '';
    const files = [...new Set(vis.map((g) => g.file))];
    let lastFile = null;
    vis.forEach((g, i) => {
      // Group header when broods from more than one FILE are visible.
      if (files.length > 1 && g.file !== lastFile) {
        const f = T.files[g.file];
        box.appendChild(el('div', 'gen-group', esc(f.label + ' · ' + f.name)));
      }
      lastFile = g.file;
      if (!genRows[g.id]) {
        const t = T.generators[g.id];
        const b = el('button', 'buyable gen');
        b.type = 'button';
        b.innerHTML =
          `<span class="gen-key" aria-hidden="true"></span>` +
          `<span class="gen-icon">${J.ICONS[g.id] || ''}</span>` +
          `<span class="gen-main"><span class="gen-name">${esc(t.name)}</span>` +
          `<span class="gen-desc" style="display:block">${esc(t.desc)}</span>` +
          `<span class="gen-stats" style="display:block"></span></span>` +
          `<span class="gen-side"><span class="gen-owned">0</span>` +
          `<span class="gen-price"><span class="buy-tag"></span><span class="price"></span></span>` +
          `<span class="need"></span></span>`;
        b.addEventListener('click', () => UI.buyGen(g.id));
        const q = (c) => b.querySelector(c);
        genRows[g.id] = { b, key: q('.gen-key'), stats: q('.gen-stats'), owned: q('.gen-owned'), tag: q('.buy-tag'), price: q('.price'), need: q('.need') };
        if (UI.ready && UI.animOn) b.classList.add('bounce-in');
      }
      toggle(genRows[g.id].b, 'older', g.file < files[0]);
      box.appendChild(genRows[g.id].b);
      setText(genRows[g.id].key, i < 10 ? '[' + ((i + 1) % 10) + ']' : '');
    });
    show($('gens-hint'), vis.length === 0);
  }

  function updateGens() {
    const st = s(), md = m();
    const amt = st.settings.buyAmount;
    const liveRatio = md.baseSps > 0 ? G.sps() / md.baseSps : G.stillMult();
    const totalSps = G.sps();
    UI.visibleGens().forEach((g, i) => {
      const row = genRows[g.id];
      if (!row) return;
      const owned = G.owned(g.id);
      const n = G.buyCount(g, amt);
      const cost = G.genCost(g, n);
      const can = G.canAfford({ souls: cost });
      const each = md.genEach[g.id] * liveRatio;
      const total = each * owned;
      const name = T.generators[g.id].name;

      setText(row.owned, owned);
      setText(row.tag, 'BUY ×' + n);
      setText(row.price, fmt(cost) + ' souls');
      setText(row.need, can ? '' : 'need ' + fmt(cost - st.souls) + ' more');
      let stats = 'each ' + fmtR(each) + '/s';
      if (owned > 0) stats += ' · total ' + fmtR(total) + '/s' + (totalSps > 0 ? ' · ' + Math.round((100 * total) / totalSps) + '%' : '');
      if (g.echo && md.unlocks.echoes) stats += ' · +' + fmtR(md.echoEach[g.id]) + ' echoes/s each';
      setText(row.stats, stats);
      toggle(row.b, 'can', can);
      setAttr(row.b, 'aria-label',
        `${name}. You own ${owned}. Buy ${n} for ${fmt(cost)} souls${can ? '' : ', not enough souls yet'}.` +
        (i < 10 ? ` Key ${(i + 1) % 10}.` : ''));
    });
  }

  UI.buyGen = function (id, amount) {
    J.audio.unlock();
    const n = G.buyGen(id, amount || s().settings.buyAmount);
    if (n > 0) {
      J.audio.play('buy');
      UI.haptic(6);
      const row = genRows[id];
      if (row && UI.animOn) { row.owned.classList.remove('bump'); void row.owned.offsetWidth; row.owned.classList.add('bump'); }
    }
    else {
      J.audio.play('deny');
      if (genRows[id]) J.fx.shake(genRows[id].b);
    }
  };

  /** A bought button goes off where you pressed it: a little burst, and a buzz on phones. */
  function pressBurst(b, buzz) {
    UI.haptic(buzz);
    if (!UI.animOn) return;
    const r = b.getBoundingClientRect();
    if (r.width) J.fx.burst(r.left + r.width / 2, r.top + r.height / 2, false);
  }

  /* =====================================================================
   *  UPGRADES
   * =================================================================== */
  let upgSig = null;
  let upgTiles = {};

  function buildUpgrades() {
    const vis = C.upgrades.filter((u) => G.upgradeAvailable(u)).sort((a, b) => a.cost - b.cost);
    const sig = vis.map((u) => u.id).join(',');
    if (sig === upgSig) return;
    const before = new Set((upgSig || '').split(','));
    upgSig = sig;
    const box = $('upgrades');
    box.innerHTML = '';
    const tiles = {};
    vis.forEach((u) => {
      const t = Object.assign({ name: u.id, desc: '' }, T.upgrades[u.id]);
      t.effect = G.describe(u.effects, t.effect);
      const b = el('button', 'buyable upgrade');
      b.type = 'button';
      b.innerHTML =
        `<span class="upgrade-name">${esc(t.name)}</span>` +
        `<span class="upgrade-effect">${esc(t.effect)}</span>` +
        (t.desc ? `<span class="upgrade-desc">${esc(t.desc)}</span>` : '') +
        `<span class="upgrade-cost"><span class="price">${fmt(u.cost)} souls</span><span class="buy-tag">BUY</span><span class="need"></span></span>`;
      b.addEventListener('click', () => {
        J.audio.unlock();
        if (G.buyUpgrade(u.id)) { J.audio.play('upgrade'); pressBurst(b, 8); }
        else { J.audio.play('deny'); J.fx.shake(b); }
      });
      if (UI.ready && UI.animOn && !before.has(u.id)) b.classList.add('bounce-in');
      tiles[u.id] = { b, need: b.querySelector('.need'), name: t.name, effect: t.effect };
      box.appendChild(b);
    });
    upgTiles = tiles;
    show($('upgrades-block'), vis.length > 0);
  }

  function updateUpgrades() {
    const st = s();
    for (const id in upgTiles) {
      const u = G.upg[id], tile = upgTiles[id];
      const can = G.canAfford({ souls: u.cost });
      toggle(tile.b, 'can', can);
      setText(tile.need, can ? '' : 'need ' + fmt(u.cost - st.souls));
      setAttr(tile.b, 'aria-label', `Upgrade: ${tile.name}. ${tile.effect}. Costs ${fmt(u.cost)} souls${can ? '' : ', not enough souls yet'}.`);
    }
  }

  /* =====================================================================
   *  PROJECTS
   * =================================================================== */
  let projSig = null;
  let projCards = {};

  function costHtml(cost) {
    let h = '';
    if (cost.souls) h += `<span class="price">${fmt(cost.souls)} souls</span>`;
    if (cost.echoes) h += `<span class="price cost-echo">${fmt(cost.echoes)} echoes</span>`;
    return h;
  }
  function costText(cost) {
    const parts = [];
    if (cost.souls) parts.push(fmt(cost.souls) + ' souls');
    if (cost.echoes) parts.push(fmt(cost.echoes) + ' echoes');
    return parts.join(' and ');
  }

  function buildProjects() {
    const vis = C.projects.filter((p) => G.projectAvailable(p));
    const sig = vis.map((p) => p.id).join(',');
    if (sig === projSig) return;
    const before = new Set((projSig || '').split(/[,|]/));
    projSig = sig;
    const box = $('projects');
    box.innerHTML = '';
    const cards = {};
    vis.forEach((p) => {
      const t = Object.assign({}, T.projects[p.id]);
      t.effect = G.describe(p.effects, t.effect);
      const b = el('button', 'buyable project');
      b.type = 'button';
      b.innerHTML =
        `<span class="project-top"><span class="project-name">${esc(t.name)}</span><span class="buy-tag">DO IT</span></span>` +
        `<span class="project-desc" style="display:block">${esc(t.desc)}</span>` +
        `<span class="project-effect" style="display:block">→ ${esc(t.effect)}</span>` +
        `<span class="project-cost">${costHtml(p.cost)}<span class="need"></span></span>`;
      b.addEventListener('click', () => {
        J.audio.unlock();
        if (G.buyProject(p.id)) { J.audio.play(p.id === 'p_mateo' ? 'chant' : 'project'); pressBurst(b, 16); }   // Chase Mateo: the chant from the tape
        else { J.audio.play('deny'); J.fx.shake(b); }
      });
      if (UI.ready && UI.animOn && !before.has(p.id)) b.classList.add('bounce-in');
      cards[p.id] = { b, need: b.querySelector('.need'), name: t.name, effect: t.effect };
      box.appendChild(b);
    });
    projCards = cards;
    show($('projects-block'), vis.length > 0);
  }

  function updateProjects() {
    const st = s();
    for (const id in projCards) {
      const p = G.proj[id], card = projCards[id];
      const can = G.canAfford(p.cost);
      toggle(card.b, 'can', can);
      let need = '';
      if (!can) {
        const ns = Math.max(0, (p.cost.souls || 0) - st.souls), ne = Math.max(0, (p.cost.echoes || 0) - st.echoes);
        need = 'need ' + [ns > 0 ? fmt(ns) + ' souls' : '', ne > 0 ? fmt(ne) + ' echoes' : ''].filter(Boolean).join(' + ');
      }
      setText(card.need, need);
      setAttr(card.b, 'aria-label', `Project: ${card.name}. ${card.effect}. Costs ${costText(p.cost)}${can ? '' : ', not enough yet'}.`);
    }
  }

  /* =====================================================================
   *  LATTICE (research) — a map of nodes you can drag around.
   *  The core sits in the middle; each branch grows outward in its own
   *  direction, one node per tier. Nodes more than one step away stay
   *  hidden until you get close ("???" one step out).
   * =================================================================== */
  let latticeBuilt = false, latticeCentred = false, latBox = null;
  const nodeEls = {};
  // Layout: angle of each branch (degrees, 0 = right, 90 = down), distance
  // of tier 1 from the core, distance between tiers, how much each branch
  // curls, and node size. Purely visual.
  // Mimicry and Silence sit half a step further out than Hunger and Descent,
  // so where the branches curl across each other the boxes never overlap.
  const LAT = { dirs: { hunger: -135, mimicry: -45, descent: 45, silence: 135 }, first: 200, step: 280, curl: 9, pad: 260, nodeW: 196, nodeH: 104,
    offset: { mimicry: 168, silence: 168 } };

  function nodePos(r) {
    if (r.pos) return { x: r.pos[0], y: r.pos[1] };
    const sign = r.branch === 'hunger' || r.branch === 'descent' ? 1 : -1;
    const a = (LAT.dirs[r.branch] + sign * (r.tier - 1) * LAT.curl) * Math.PI / 180;
    const d = LAT.first + (r.tier - 1) * LAT.step + (LAT.offset[r.branch] || 0);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d };
  }

  /** Full-window Lattice (MAXIMISE); Esc or the button restores it. */
  UI.latticeMax = false;
  function setLatticeMax(on) {
    if (UI.latticeMax === on) return;
    UI.latticeMax = on;
    toggle(document.body, 'lattice-maxed', on);
    const b = $('lattice-max');
    setAttr(b, 'aria-pressed', on ? 'true' : 'false');
    setText(b, on ? 'RESTORE' : 'MAXIMISE');
    if (latBox) requestAnimationFrame(() => centreLattice(false));
  }
  UI.setLatticeMax = setLatticeMax;

  function buildLattice() {
    if (latticeBuilt || !G.latticeOpen()) return;
    latticeBuilt = true;
    const world = $('lattice');
    world.innerHTML = '';
    const pos = {};
    let minX = 0, minY = 0, maxX = 0, maxY = 0;
    C.research.forEach((r) => {
      const p = (pos[r.id] = nodePos(r));
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    });
    const ox = -minX + LAT.pad, oy = -minY + LAT.pad;
    const W = maxX - minX + 2 * LAT.pad, H = maxY - minY + 2 * LAT.pad;
    world.style.width = W + 'px';
    world.style.height = H + 'px';
    latBox = { ox, oy, W, H };

    // connecting lines
    let svg = `<svg class="lattice-edges" width="${W}" height="${H}" aria-hidden="true">`;
    C.research.forEach((r) => {
      if (r.secret) return;                       // the secret node is not connected to anything
      const from = r.needs.length ? pos[r.needs[0]] : { x: 0, y: 0 };
      const to = pos[r.id];
      svg += `<line data-to="${r.id}" x1="${(ox + from.x).toFixed(0)}" y1="${(oy + from.y).toFixed(0)}" x2="${(ox + to.x).toFixed(0)}" y2="${(oy + to.y).toFixed(0)}"/>`;
    });
    svg += '</svg>';
    world.insertAdjacentHTML('beforeend', svg);
    const edges = {};
    world.querySelectorAll('line').forEach((ln) => (edges[ln.dataset.to] = ln));

    // the core, with branch labels around it
    const core = el('div', 'lattice-core', `<span class="label">${esc(T.latticeCore)}</span><strong id="lattice-core-echoes">0</strong><span class="dim">echoes</span>`);
    core.style.left = ox + 'px'; core.style.top = oy + 'px';
    world.appendChild(core);
    Object.keys(LAT.dirs).forEach((br) => {
      const a = LAT.dirs[br] * Math.PI / 180, d = LAT.first * 0.5;
      const lab = el('div', 'lattice-branch', `<span>${esc(T.branches[br].name)}</span><span class="dim">${esc(T.branches[br].desc)}</span>`);
      lab.style.left = (ox + Math.cos(a) * d) + 'px';
      lab.style.top = (oy + Math.sin(a) * d) + 'px';
      world.appendChild(lab);
    });

    // nodes
    C.research.forEach((r) => {
      const t = Object.assign({}, T.research[r.id]);
      t.effect = G.describe(r.effects, t.effect);
      const b = el('button', 'buyable node' + (r.secret ? ' secret-node' : ''));
      b.type = 'button';
      b.style.left = (ox + pos[r.id].x - LAT.nodeW / 2) + 'px';
      b.style.top = (oy + pos[r.id].y) + 'px';        // centred on y by CSS (translate: 0 -50%)
      b.style.width = LAT.nodeW + 'px';
      b.innerHTML = `<span class="node-tag">${esc(T.branches[r.branch].name)} ${r.tier}</span><span class="node-name"></span><span class="node-effect"></span><span class="node-cost"><span class="nc"></span><span class="buy-tag">LEARN</span></span>`;
      b.addEventListener('click', () => {
        J.audio.unlock();
        if (G.buyResearch(r.id)) J.audio.play('research');
        else { J.audio.play('deny'); J.fx.shake(b); }
      });
      const q = (c) => b.querySelector(c);
      nodeEls[r.id] = { b, name: q('.node-name'), eff: q('.node-effect'), cost: q('.nc'), title: t.name, effect: t.effect, edge: edges[r.id] };
      world.appendChild(b);
    });
  }

  function centreLattice(smooth) {
    const view = $('lattice-view');
    if (!latBox || !view.clientWidth) return;
    view.scrollTo({ left: latBox.ox - view.clientWidth / 2, top: latBox.oy - view.clientHeight / 2, behavior: smooth && UI.animOn ? 'smooth' : 'auto' });
  }

  // Drag the background to move around (mouse, pen or touch). Wheel and
  // trackpad scrolling work too.
  function bindLatticePan() {
    const view = $('lattice-view');
    let drag = null;
    view.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.node') || e.button > 0) return;
      drag = { x: e.clientX, y: e.clientY, sl: view.scrollLeft, st: view.scrollTop, id: e.pointerId };
      view.setPointerCapture(e.pointerId);
      view.classList.add('dragging');
    });
    view.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      view.scrollLeft = drag.sl - (e.clientX - drag.x);
      view.scrollTop = drag.st - (e.clientY - drag.y);
    });
    const end = () => { drag = null; view.classList.remove('dragging'); };
    view.addEventListener('pointerup', end);
    view.addEventListener('pointercancel', end);
    $('lattice-centre').addEventListener('click', () => centreLattice(true));
    $('lattice-max').addEventListener('click', () => setLatticeMax(!UI.latticeMax));
  }

  let latticeAffordable = false;
  function updateLattice() {
    if (!G.latticeOpen()) return;
    buildLattice();
    const st = s();
    latticeAffordable = false;
    const stateOf = {};
    C.research.forEach((r) => (stateOf[r.id] = G.researchState(r)));
    for (const r of C.research) {
      const n = nodeEls[r.id];
      if (!n) continue;
      const state = stateOf[r.id];
      // fog: locked nodes show as ??? only if every prerequisite is at least open
      const near = state !== 'locked' || r.needs.every((x) => stateOf[x] !== 'locked');
      const can = state === 'open' && G.canAfford({ echoes: r.cost });
      if (can) latticeAffordable = true;
      show(n.b, near);
      if (n.edge) toggle(n.edge, 'hidden-edge', !near);
      toggle(n.b, 'owned', state === 'owned');
      toggle(n.b, 'locked', state === 'locked');
      toggle(n.b, 'can', can);
      if (n.edge) toggle(n.edge, 'lit', state === 'owned');
      let label;
      if (state === 'locked') {
        const need = r.needs.filter((x) => !G.has.research.has(x)).map((x) => T.research[x].name).join(', ');
        setText(n.name, '???'); setText(n.eff, 'learn ' + need + ' first'); setText(n.cost, '');
        label = 'unknown, learn ' + need + ' first';
      } else {
        setText(n.name, n.title); setText(n.eff, n.effect);
        if (state === 'owned') { setText(n.cost, '✓ learned'); label = 'learned'; }
        else {
          setText(n.cost, fmt(r.cost) + ' echoes' + (can ? '' : ' · need ' + fmt(r.cost - st.echoes)));
          label = `costs ${fmt(r.cost)} echoes${can ? '' : ', not enough echoes yet'}`;
        }
      }
      setAttr(n.b, 'aria-label', `Lattice: ${state === 'locked' ? 'unknown node' : n.title + '. ' + n.effect}. ${label}.`);
    }
    if (UI.activeTab === 'lattice') {
      setText($('lattice-echoes'), fmt(st.echoes));
      setText($('lattice-eps'), '+' + fmtR(G.eps()) + '/s');
      const ce = $('lattice-core-echoes');
      if (ce) setText(ce, fmt(st.echoes));
      if (!latticeCentred) { latticeCentred = true; centreLattice(false); }
    }
  }

  /* =====================================================================
   *  RECORDS (achievements + stats)
   * =================================================================== */
  let achBuilt = false;
  const achEls = {};
  let recordsAcc = 0;

  function buildAchievements() {
    if (achBuilt) return;
    achBuilt = true;
    const box = $('achievements');
    box.innerHTML = '';
    C.achievements.forEach((a) => {
      const d = el('div', 'ach');
      d.innerHTML = `<div class="ach-mark"></div><div class="ach-name"></div><div class="ach-desc"></div>`;
      achEls[a.id] = { d, mark: d.children[0], name: d.children[1], desc: d.children[2] };
      box.appendChild(d);
    });
  }

  function updateAchievements() {
    buildAchievements();
    const st = s();
    let got = 0;
    C.achievements.forEach((a) => {
      const e = achEls[a.id], t = T.achievements[a.id];
      const has = st.achievements[a.id] !== undefined;
      if (has) got++;
      toggle(e.d, 'got', has);
      // Secrets, and anything from a FILE you haven't reached yet, stay hidden.
      const later = !has && !!a.file && a.file > m().file && !st.meta.folds;
      setText(e.mark, has ? '★ EARNED · +' + Math.round(C.achievementBonus * 100) + '%' : 'LOCKED');
      setText(e.name, (a.secret || later) && !has ? '???' : t.name);
      setText(e.desc, a.secret && !has ? 'A secret.' : later ? 'Later in the story.' : t.desc);
    });
    setText($('ach-count'), `${got} / ${C.achievements.length} · +${Math.round(got * C.achievementBonus * 100)}% income`);
  }

  function updateStats() {
    const st = s(), stt = st.stats, md = m();
    const rows = [
      ['Souls harvested', fmt(stt.soulsTotal)],
      ['…by hand', fmt(stt.soulsByHand)],
      ['Souls per second', fmtR(G.sps())],
      ['Harvest value', fmtR(G.clickValue())],
      ['Your harvests', fmt(stt.clicks)],
      ['Critical harvests', fmt(stt.crits) + ' (' + (md.critChance * 100).toFixed(0) + '% chance, ×' + md.critMult + ')'],
      ['Hunger maximum', '×' + (1 + md.hungerMax).toFixed(2)],
      ['Longest harvest chain', fmt(stt.bestChain)],
      ['Pale Souls caught / missed', fmt(stt.paleCaught) + ' / ' + fmt(stt.paleMissed)],
      ['Broods owned', fmt(md.gensTotal)],
      ...(G.handsOpen() ? [['Hands grown', st.hands + ' / ' + C.hands.max], ['Hand harvests', fmt(stt.handHarvests || 0) + ' (' + fmt(stt.soulsByHands || 0) + ' souls)']] : []),
      ['Upgrades bought', st.upgrades.length + ' / ' + C.upgrades.length],
      ['Projects done', st.projects.length + ' / ' + C.projects.length],
    ];
    if (md.unlocks.echoes) {
      rows.push(['Echoes gathered', fmt(stt.echoesTotal)]);
      rows.push(['Lattice nodes', st.research.length + ' / ' + C.research.length]);
    }
    rows.push(['Worlds subjugated', fmt(md.worlds)]);
    rows.push(['Transmissions answered', G.has.transmissions.size + ' / ' + C.transmissions.length]);
    if (G.formsOpen()) rows.push(['Forms worn so far', Object.keys(st.forms.tried).length + ' / ' + C.forms.list.length]);
    if (md.unlocks.blackbox) rows.push(['Black box played to the end', fmt(stt.blackboxPlayed)]);
    if (G.voices() > 0) rows.push(['Voices in the choir', fmt(G.voices())]);
    if (st.stats.recordingPlayed) rows.push(['Your recording played to the end', fmt(stt.recordingPlayed)]);
    rows.push(['Achievements', md.achCount + ' / ' + C.achievements.length]);
    const meta = st.meta;
    if (meta.cycle > 1 || meta.keysTotal > 0) {
      rows.push(['Version of the story', String(meta.cycle)]);
      rows.push(['Keys (held / earned in total)', fmt(meta.keys) + ' / ' + fmt(meta.keysTotal)]);
      rows.push(['Memories', meta.memories.length + ' / ' + C.memories.length]);
    }
    if (meta.bestTime) rows.push(['Fastest ending', J.fmtTime(meta.bestTime)]);
    if (meta.endings.take || meta.endings.free) rows.push(['Endings (took him / let him go)', (meta.endings.take || 0) + ' / ' + (meta.endings.free || 0)]);
    rows.push(['Total income multiplier', '×' + fmtR(md.totalGlobal)]);
    rows.push(['Time played', J.fmtTime(stt.timePlayed)]);
    rows.push(['Started', new Date(stt.startedAt).toLocaleDateString()]);
    const html = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
    const box = $('stats');
    if (box._h !== html) { box.innerHTML = html; box._h = html; }
  }

  function updateRecords(force) {
    if (UI.activeTab !== 'records' && !force) return;
    updateAchievements();
    updateStats();
    updateEvidence();
    updateArchive();
  }

  /* =====================================================================
   *  EVIDENCE — recovered images (Records), and the full-size viewer
   * =================================================================== */
  let evSig = null;
  const evById = (id) => (T.evidence || []).find((e) => e.id === id);
  function updateEvidence() {
    const list = T.evidence || [];
    const open = list.map((e) => G.met(e.unlock));
    const sig = open.join('');
    if (sig === evSig) return;
    evSig = sig;
    setText($('evidence-intro'), T.evidenceIntro);
    setText($('evidence-count'), '\u00b7 ' + open.filter(Boolean).length + ' / ' + list.length);
    const box = $('evidence');
    box.innerHTML = '';
    list.forEach((e, i) => {
      const b = el('button', 'buyable ev-item' + (open[i] ? ' can' : ' locked'));
      b.type = 'button';
      if (open[i]) {
        b.innerHTML = `<img src="${esc(e.img)}" alt="" loading="lazy"><span class="ev-title">${esc(e.title)}</span>`;
        b.setAttribute('aria-label', `Recovered image: ${e.title}. ${e.caption}`);
        b.addEventListener('click', () => UI.openPhoto(e.id));
      } else {
        b.disabled = true;
        b.innerHTML = `<span class="ev-redacted">${esc(T.evidenceLocked)}</span><span class="ev-title">???</span>`;
        b.setAttribute('aria-label', 'Redacted image, not recovered yet');
      }
      box.appendChild(b);
    });
  }
  const PH = { open: false, back: null };
  // Recovered photos waiting to be shown (after any card or player closes).
  const photoQueue = [];
  function drainPhotos() {
    if (!photoQueue.length || UI.cardOpen || PH.open || BB.open || SL.open || REP.open) return;
    UI.openPhoto(photoQueue.shift());
  }

  UI.openPhoto = function (id) {
    const e = evById(id);
    if (!e) return;
    PH.open = true; PH.back = document.activeElement;
    setText($('photo-title'), e.title);
    $('photo-img').src = e.img;
    $('photo-img').alt = e.caption;
    setText($('photo-caption'), e.caption);
    setText($('photo-credit'), 'Image: ' + e.credit);
    $('photo').hidden = false;
    $('photo-close').focus({ preventScroll: true });
  };
  UI.closePhoto = function () {
    PH.open = false;
    $('photo').hidden = true;
    if (PH.back && PH.back.focus && document.body.contains(PH.back)) PH.back.focus({ preventScroll: true });
  };

  /* =====================================================================
   *  THE REPORT — times per FILE against your best, and a few choices
   * =================================================================== */
  const REP = { open: false, back: null, report: null };
  UI.reportPending = false;
  UI.openReport = function (rep) {
    const meta = s().meta, R = T.report;
    rep = rep || meta.reports[meta.reports.length - 1];
    if (!rep) return;
    if (BB.open) { UI.reportPending = true; return; }   // after the black box closes
    REP.open = true; REP.back = document.activeElement; REP.report = rep;
    UI.reportPending = false;
    const prevBest = G.bestTimes(rep), allBest = G.bestTimes();
    setText($('report-title'), J.tpl(R.title, { v: rep.v }));
    setText($('report-ending'), R.endingLabel + ': ' + (R.ending[rep.ending] || ''));
    const t = (x) => (x === undefined ? '\u2014' : J.fmtClock(x));
    let h = `<tr>${R.cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>`;
    for (let f = 1; f <= 6; f++) {
      const mine = rep.files[f], best = allBest.files[f];
      const isBest = mine > 0 && (!prevBest.files[f] || mine < prevBest.files[f]) && meta.reports.length > 1;
      h += `<tr><td>${esc(T.files[f].label + ' \u00b7 ' + T.files[f].name)}</td><td${isBest ? ' class="best"' : ''}>${mine === undefined ? esc(R.skipped) : t(mine)}${isBest ? ' ' + esc(R.newBest) : ''}</td><td>${t(best)}</td></tr>`;
    }
    const totBest = rep.total && (!prevBest.total || rep.total < prevBest.total) && meta.reports.length > 1;
    h += `<tr class="total"><td>${esc(R.total)}</td><td${totBest ? ' class="best"' : ''}>${t(rep.total)}${totBest ? ' ' + esc(R.newBest) : ''}</td><td>${t(allBest.total)}</td></tr>`;
    $('report-table').innerHTML = h;
    const S = R.stats;
    const rows = [[S.tx, rep.tx], [S.worlds, rep.worlds], [S.voices, fmt(rep.voices)], [S.faces, rep.faces], [S.clicks, fmt(rep.clicks)], [S.pale, rep.pale], [S.keys, fmt(rep.keys)]];
    $('report-stats').innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(String(v))}</dd>`).join('');
    const mine = rep.v === meta.cycle && !!s().ending;
    $('report-mine').hidden = !mine && !meta.recordings.some((r) => r.v === rep.v);
    setText($('report-close'), R.close);
    $('report').hidden = false;
    $('report-close').focus({ preventScroll: true });
  };
  UI.closeReport = function () {
    REP.open = false;
    $('report').hidden = true;
    if (REP.back && REP.back.focus && document.body.contains(REP.back)) REP.back.focus({ preventScroll: true });
  };
  /** A tiny buzz on phones that support it (Android). Follows the Animations setting. */
  UI.haptic = function (ms) {
    if (UI.animOn && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* not allowed: fine */ } }
  };

  /** Share a picture of this game (or of a finished version's report). */
  UI.share = function (info) {
    J.audio.unlock();
    const st = s();
    info = Object.assign({ file: m().file, time: st.stats.timePlayed, version: st.meta.cycle, ending: st.ending || null }, info || {});
    info.osd = $('osd-date').textContent;
    J.share.open(info).then((how) => {
      if (how === 'saved') UI.toast(T.share.saved[0], T.share.saved[1], 'pale');
    }).catch(() => {});
  };

  function bindPhotosAndReports() {
    $('photo-close').addEventListener('click', () => UI.closePhoto());
    $('report-close').addEventListener('click', () => UI.closeReport());
    $('report-share').addEventListener('click', () => {
      const rep = REP.report;
      if (rep) UI.share({ file: 6, time: rep.total, version: rep.v, ending: rep.ending });
    });
    $('stats-share').addEventListener('click', () => UI.share());
    $('card-share').addEventListener('click', () => UI.share());
    $('report-mine').addEventListener('click', () => {
      const rep = REP.report;
      UI.closeReport();
      UI.openBlackbox(rep && rep.v === s().meta.cycle ? 'mine' : 'v' + (rep && rep.v));
    });
  }

  /* =====================================================================
   *  ROLLING NUMBERS — the big counters glide to their new value every frame
   *  instead of jumping ten times a second. They ease in orders of magnitude,
   *  so 1e12 -> 1e13 looks as smooth as 10 -> 100. Snap when Animations is off.
   * =================================================================== */
  const ROLL = {};
  const ROLL_FMT = { sps: fmtR, 'm-sps': (v) => '+' + fmtR(v) + '/s' };
  function rollTo(id, target) {
    const r = ROLL[id] || (ROLL[id] = { v: null, t: 0 });
    r.t = Number.isFinite(target) ? target : 0;
  }
  function rollFrame(dt) {
    const speed = s().finale.on ? 3 : 14;                 // THE LAST WORDS: let each fall be seen
    const k = 1 - Math.exp(-dt * speed);
    for (const id in ROLL) {
      const r = ROLL[id], t = r.t;
      if (r.v === null || !UI.animOn || !Number.isFinite(r.v)) r.v = t;
      else if (t <= 0) r.v = r.v < 0.5 ? 0 : r.v * (1 - k);
      else if (r.v <= 0) r.v = t * k;
      else r.v *= Math.exp(Math.log(t / r.v) * k);
      if (Math.abs(r.v - t) <= Math.abs(t) * 1e-4) r.v = t;
      setText($(id), (ROLL_FMT[id] || fmt)(r.v));
    }
  }

  /* =====================================================================
   *  LEFT COLUMN, HEADER, BUFFS
   * =================================================================== */
  let buffSig = null;
  const BUFF_NAMES = { frenzy: 'FRENZY', gorge: 'GORGE' };

  function updateLeft() {
    const st = s(), md = m(), rt = G.rt;
    rollTo('souls', st.souls);
    // per second = broods + Hands + your own clicking lately
    const quiet = st.finale.on;                                       // THE LAST WORDS: nothing comes in
    const sB = quiet ? 0 : G.sps(), sH = quiet ? 0 : G.handSps(), sY = quiet ? 0 : G.youSps(), sT = sB + sH + sY;
    rollTo('sps', sT);
    rollTo('m-souls', st.souls);
    rollTo('m-sps', sT);
    const split = sT > 0 && (sH + sY) / sT > 0.01;
    show($('sps-split'), split);
    if (split) setText($('sps-split'), J.tpl(T.spsSplit, { b: fmtR(sB), h: fmtR(sH), y: fmtR(sY) }));
    setText($('per-click'), fmtR(G.clickValue()));

    // hunger
    const hFrac = md.hungerMax > 0 ? rt.hunger / md.hungerMax : 0;
    $('hunger-fill').style.width = (hFrac * 100).toFixed(1) + '%';
    setText($('hunger-val'), '×' + (1 + rt.hunger).toFixed(2));
    setAttr($('hunger-bar'), 'aria-valuenow', Math.round(hFrac * 100));
    toggle($('hunger-meter'), 'full', hFrac >= 0.999);
    $('eye').style.setProperty('--hunger', hFrac.toFixed(3));

    // stillness
    const stillOn = !!md.unlocks.stillness;
    show($('still-meter'), stillOn);
    if (stillOn) {
      $('still-fill').style.width = (rt.still * 100).toFixed(1) + '%';
      setText($('still-val'), '+' + Math.round(rt.still * md.stillMax * 100) + '%');
      setAttr($('still-bar'), 'aria-valuenow', Math.round(rt.still * 100));
      toggle($('still-meter'), 'full', rt.still >= 0.999);
    }
    // the lids flinch open for a moment on every harvest
    const flinch = performance.now() - (UI.lastHarvest || 0) < 350 ? 0.45 : 1;
    const fin = st.finale;
    // THE LAST WORDS: the eye closes a little more with every voice given back
    updateEyeLids(fin.on ? Math.min(1, fin.done / Math.max(1, fin.steps.length - 1)) : stillOn ? rt.still * flinch : 0);
    toggle($('eye'), 'shut', fin.on);
    setText($('sps-label'), fin.on ? T.finale.rate : 'per second');

    // echoes / worlds
    show($('echo-row'), !!md.unlocks.echoes);
    if (md.unlocks.echoes) {
      rollTo('echoes', st.echoes);
      setText($('eps'), '+' + fmtR(G.eps()) + '/s');
    }
    show($('world-row'), md.worlds > 0);
    if (md.worlds > 0) {
      setText($('worlds'), md.worlds);
      const j = md.jobs;
      let txt = '+' + Math.round(j.harvest * C.worlds.harvestBonus * 100) + '% income';
      if (j.swarm || j.listen) txt += ` · ${j.harvest}H ${j.swarm}S ${j.listen}L`;
      setText($('world-bonus'), txt);
    }

    // keys (prestige)
    const meta = st.meta;
    show($('key-row'), meta.keysTotal > 0);
    if (meta.keysTotal > 0) {
      setText($('keys-left'), fmt(meta.keys));
      setText($('keys-bonus'), '+' + fmt(Math.round(meta.keys * C.prestige.keyBonus * 100)) + '% income');
    }

    // timed buffs
    const box = $('buffs');
    const sig = st.buffs.map((b) => b.type).join(',');
    if (sig !== buffSig) {
      buffSig = sig;
      box.innerHTML = st.buffs.map((b) => `<div class="buff"><strong>${BUFF_NAMES[b.type] || b.type}</strong><span></span></div>`).join('');
    }
    st.buffs.forEach((b, i) => {
      const span = box.children[i] && box.children[i].lastChild;
      if (!span) return;
      const what = b.type === 'frenzy' ? 'all income' : 'harvest';
      setText(span, `${what} ×${b.mult} · ${Math.ceil(b.remaining)}s`);
    });
  }

  function updateHeader() {
    const md = m(), st = s();
    const f = T.files[md.file] || T.files[1];
    setText($('file-num'), f.label);
    setText($('file-name'), f.name);
    let date = '';
    for (const o of T.osd) {
      if ((o.project && G.has.projects.has(o.project)) || (o.took && G.has.took.has(o.took)) || (o.ending && st.ending) ||
          (o.file && md.file >= o.file && !o.project && !o.took)) { date = o.text; break; }
    }
    if (st.meta.cycle > 1) date += ' \u00b7 V' + st.meta.cycle;
    setText($('osd-date'), date);
    setText($('osd-counter'), J.fmtClock(st.stats.timePlayed));
    // music: the FILE's mood, the fight's, or the quiet after the ending
    J.audio.music.setFile(G.bossActive() ? 7 : st.ending ? 8 : md.file);
  }

  function updateFeatures() {
    const md = m();
    // Lattice tab appears once unlocked
    const tabOn = (tab, on) => {
      if (tab.hidden === !on) return;
      tab.hidden = !on;
      if (on && UI.ready && UI.animOn) tab.classList.add('bounce-in');
      if (!on && UI.activeTab === tab.id.slice(4)) UI.showTab('hive');
    };
    const lt = $('tab-lattice');
    tabOn(lt, G.latticeOpen());
    show($('lattice-dot'), G.latticeOpen() && latticeAffordable);
    tabOn($('tab-map'), !!md.unlocks.map);
    setAttr(lt, 'aria-label', 'Lattice' + (latticeAffordable ? ', a node is affordable' : ''));
    const kt = $('tab-keys');
    tabOn(kt, G.keysOpen());
    const memCan = G.keysOpen() && C.memories.some((k) => !s().meta.memories.includes(k.id) && s().meta.keys >= k.cost);
    show($('keys-dot'), memCan || G.canFold());
    setAttr(kt, 'aria-label', 'Keys' + (memCan ? ', a Memory is affordable' : ''));
    // ticker
    const tk = $('ticker');
    if (tk.hidden && md.unlocks.ticker) { tk.hidden = false; tickerNext(); }
    else if (!tk.hidden && !md.unlocks.ticker) tk.hidden = true;
  }

  /* =====================================================================
   *  EYELIDS — the eye closes as Stillness fills, and snaps open on a click.
   *  k: 0 = wide open, 1 = closed to a slit.
   * =================================================================== */
  let lidK = -1, lidEls = null;
  function updateEyeLids(k) {
    if (Math.abs(k - lidK) < 0.003) return;
    lidK = k;
    if (!lidEls || !lidEls.top.isConnected) {
      const art = $('eye-art');
      lidEls = {
        top: art.querySelector('.eye-lid-top'), bot: art.querySelector('.eye-lid-bot'),
        shade: art.querySelector('.eye-lid-shade'), edge: art.querySelector('.eye-lid-edge'),
        lashes: art.querySelector('.eye-lashes'),
      };
    }
    const f = (n) => n.toFixed(1);
    const top = 22 + 110 * k;          // control point of the upper lid's edge (22 = open)
    const bot = 218 - 68 * k;          // lower lid (218 = open)
    lidEls.top.setAttribute('d', `M14 120 Q120 22 226 120 Q120 ${f(top)} 14 120 Z`);
    lidEls.bot.setAttribute('d', `M14 120 Q120 218 226 120 Q120 ${f(bot)} 14 120 Z`);
    lidEls.shade.setAttribute('d', `M14 120 Q120 ${f(top)} 226 120 Q120 ${f(Math.min(top + 48, bot))} 14 120 Z`);
    lidEls.edge.setAttribute('d', `M14 120 Q120 ${f(top)} 226 120`);
    lidEls.edge.setAttribute('opacity', k > 0.02 ? '1' : '0');
    // Lashes sit on the upper lid's edge: pointing up when open, down when shut.
    const dir = 1 - 2 * k;
    let d = '';
    [0.12, 0.26, 0.42, 0.58, 0.74, 0.88].forEach((t) => {
      const x = (1 - t) * (1 - t) * 14 + 2 * (1 - t) * t * 120 + t * t * 226;
      const y = (1 - t) * (1 - t) * 120 + 2 * (1 - t) * t * top + t * t * 120;
      const dx = 2 * (1 - t) * 106 + 2 * t * 106, dy = 2 * (1 - t) * (top - 120) + 2 * t * (120 - top);
      const len = Math.hypot(dx, dy) || 1;
      const nx = dy / len, ny = -dx / len;           // outward (upward) normal
      const L = (t > 0.3 && t < 0.7 ? 17 : 15) * dir;
      d += `M${f(x)} ${f(y)} L${f(x + nx * L)} ${f(y + ny * L)} `;
    });
    lidEls.lashes.setAttribute('d', d.trim());
  }

  /* =====================================================================
   *  THE LAST WORDS — after the 'take' ending, one button gives every voice
   *  back, a step at a time. The rest of the Hive goes away; the eye closes
   *  as you go. Rules in game.js (G.startFinale / G.finaleStep).
   * =================================================================== */
  const FIN = { ready: 0 };
  function finaleLabel(id) {
    const F = T.finale;
    if (id === 'hands') return F.hands;
    if (id === 'key') return F.key;
    if (id === 'eye') return F.eye;
    const n = G.owned(id), t = T.generators[id];
    return J.tpl(F.give, { n: fmt(n), name: (n === 1 ? t.name : t.plural).toUpperCase() });
  }
  function updateFinale() {
    const st = s(), f = st.finale, F = T.finale;
    const on = G.finaleOpen();
    show($('finale-block'), on);
    toggle(document.documentElement, 'finale', !!f.on);
    if (!on) return;
    setText($('finale-title'), F.title);
    const next = G.finaleNext();
    setText($('finale-text'), f.finished ? F.done : F.offer);
    show($('finale-nick'), !f.on && st.transmissions.n_last !== undefined);
    setText($('finale-nick'), F.nick);
    setText($('finale-left'), f.on && !f.finished ? J.tpl(F.left, { n: f.steps.length - f.done }) : '');
    setText($('finale-note'), f.on ? '' : F.note);
    const btn = $('finale-btn');
    show(btn, !f.finished);
    if (!f.finished) {
      setText(btn, f.on ? finaleLabel(next) : F.begin);
      btn.disabled = performance.now() < FIN.ready;
    }
  }
  function finalePress() {
    J.audio.unlock();
    const f = s().finale;
    if (performance.now() < FIN.ready) return;
    if (!f.on) { G.startFinale(); J.audio.play('fold'); FIN.ready = performance.now() + 1500; return; }
    const id = G.finaleStep();
    if (!id) return;
    J.audio.play(id === 'eye' ? 'fold' : 'release');
    FIN.ready = performance.now() + C.finale.stepGap * 1000;   // let each line land before the next
    UI.haptic(14);
  }

  /* =====================================================================
   *  THE SCREEN GOES WRONG — from FILE 03 the Kies are in the interface too:
   *  labels flicker to the wrong word, the lights go out at 07:20 and come
   *  back red, the crew's vitals go flat, FILE 04 is a live stream, and in
   *  THE QUIET the news ticker loses its signal. Flickers and lighting
   *  need Animations and Screen effects; numbers in config.infect.
   * =================================================================== */
  const INF = { wait: 8, viewers: 0, viewersAt: 0 };
  const infectFx = () => UI.animOn && s().settings.screenFx;

  function updateInfection() {
    const md = m(), st = s(), root = document.documentElement, I = T.infect;
    if (root.dataset.file !== String(md.file)) root.dataset.file = md.file;
    const breached = G.has.projects.has('p_vents');
    setText($('game-subtitle'), breached ? I.subtitle : T.subtitle);
    toggle($('game-subtitle'), 'us', breached);
    // 07:20, MAIN POWER FAILURE: red emergency lighting until the wreck (FILE 04)
    toggle(root, 'emergency', md.file === 3 && G.has.projects.has('p_joe') && st.settings.screenFx);
    // FILE 04: the hive is streaming. The audience grows with the harvest.
    const live = md.file === 4;
    toggle($('osd'), 'live', live);
    setText($('rec-label'), live ? I.live : I.rec);
    show($('osd-viewers'), live);
    if (live && performance.now() - INF.viewersAt > 1000) {
      INF.viewersAt = performance.now();
      const sps = Math.max(1, G.totalSps());
      const base = Math.min(8.1e9, 1e4 * Math.pow(10, Math.max(0, Math.log10(sps) - 12) * 0.6));
      INF.viewers = Math.round(base * (0.98 + Math.random() * 0.04));
      setText($('osd-viewers'), J.tpl(I.watching, { n: fmt(INF.viewers) }));
    }
    // THE QUIET (the second phase of the last fight): the ticker has no signal
    const ph = G.bossPhase();
    toggle(root, 'quiet', !!ph && ph.id === 'quiet');
  }

  /** Every so often, one label on screen says something it shouldn't. */
  function infectFrame(dt) {
    if ((INF.wait -= dt) > 0) return;
    const IC = C.infect;
    INF.wait = IC.glitchMin + Math.random() * (IC.glitchMax - IC.glitchMin);
    if (!infectFx() || m().file < IC.glitchFrom || UI.cardOpen || document.hidden || BB.open || SL.open) return;
    const words = T.infect.words[m().file] || T.infect.words[3];
    const H = window.innerHeight;
    const cands = [...document.querySelectorAll('.block-title, .tab, .label, .gen-name, .project-name, .upgrade-name, #file-name, .crew-name')]
      .filter((e) => { if (!e.offsetParent) return false; const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < H && r.width > 0; });
    if (!cands.length) return;
    const e = cands[Math.floor(Math.random() * cands.length)];
    e.dataset.glitch = words[Math.floor(Math.random() * words.length)];
    const flick = (ms) => { e.classList.add('glitching'); setTimeout(() => e.classList.remove('glitching'), ms); };
    flick(IC.glitchMs);
    setTimeout(() => flick(IC.glitchMs * 0.6), IC.glitchMs * 2);
    J.audio.play('glitch');
  }

  /** The debug panel's GLITCH button: the next frame flickers a label. */
  UI.glitchSoon = function () { INF.wait = 0; };

  /** 07:20: the lights go out. */
  function powerFailure(id) {
    if (id !== 'p_joe') return;
    J.audio.play('powerDown');
    if (!infectFx()) return;
    const root = document.documentElement;
    root.classList.remove('blackout'); void root.offsetWidth; root.classList.add('blackout');
    setTimeout(() => root.classList.remove('blackout'), 2200);
  }

  /* =====================================================================
   *  REVEALS — a fresh game starts with the eye, the souls and the log.
   *  Everything else appears once it is useful (thresholds in config.reveal).
   *  Worked out from the save each time, so nothing extra is stored.
   * =================================================================== */
  function revealed(what) {
    const st = s(), md = m(), R = C.reveal;
    if (md.file > 1 || st.meta.cycle > 1) return true;
    const owned = md.gensTotal || 0;
    switch (what) {
      case 'hunger': return st.stats.clicks >= R.hunger || st.hands > 0 || owned >= R.tabs;
      case 'tabs': return owned >= R.tabs || UI.activeTab !== 'hive';
      case 'hint': return owned >= R.hint;
      case 'buyAmount': return owned >= R.buyAmount;
    }
    return true;
  }

  function revealOn(e, on) {
    if (e.hidden === !on) return;
    e.hidden = !on;
    if (on && UI.ready && UI.animOn) { e.classList.remove('bounce-in'); void e.offsetWidth; e.classList.add('bounce-in'); }
  }

  function updateReveals() {
    revealOn($('hunger-meter'), revealed('hunger'));
    revealOn($('tabs'), revealed('tabs'));
    revealOn($('buy-amount'), revealed('buyAmount'));
    show($('broods-head'), UI.visibleGens().length > 0);
  }

  /* =====================================================================
   *  NEXT-UNLOCK HINT
   * =================================================================== */
  let hintAcc = 1e9;
  function updateHint() {
    const h = revealed('hint') ? G.nextHint() : null;
    show($('hint'), !!h);
    if (!h) return;
    setText($('hint-label'), T.hint.label);
    setText($('hint-text'), h.label + ' — ' + h.text);
    $('hint-fill').style.width = (h.frac * 100).toFixed(1) + '%';
  }

  /* =====================================================================
   *  TRANSMISSIONS — one at a time, answered with one of two buttons
   * =================================================================== */
  let txShown;
  function updateTransmission() {
    const t = G.pendingTransmission();
    const id = t ? t.id : null;
    if (id === txShown) return;
    txShown = id;
    const block = $('tx-block');
    show(block, !!t);
    if (!t) return;
    const tt = T.transmissions[t.id];
    setText($('tx-title'), T.transmissionTitle);
    setText($('tx-from'), tt.from);
    setText($('tx-text'), tt.text);
    const box = $('tx-choices');
    box.innerHTML = '';
    ['a', 'b'].forEach((key) => {
      if (!t.choices[key]) return;
      const effect = G.describe(t.choices[key]);
      const b = el('button', 'buyable can tx-choice',
        `<span class="tx-label">${esc(tt[key].label)}</span><span class="tx-effect">→ ${esc(effect)}</span>`);
      b.type = 'button';
      b.setAttribute('aria-label', `Answer: ${tt[key].label}. ${effect}.`);
      b.addEventListener('click', () => {
        J.audio.unlock();
        if (G.answer(t.id, key)) J.audio.play('upgrade');
      });
      box.appendChild(b);
    });
    if (UI.ready && UI.animOn) { block.classList.remove('bounce-in'); void block.offsetWidth; block.classList.add('bounce-in'); }
  }

  /* =====================================================================
   *  CREW MANIFEST (FILE 03)
   * =================================================================== */
  let crewBuilt = false;
  const crewEls = [];
  function updateCrew() {
    const on = m().file === 3;
    show($('crew-block'), on);
    if (!on) return;
    if (!crewBuilt) {
      crewBuilt = true;
      setText($('crew-title'), T.crewTitle);
      const ul = $('crew');
      ul.innerHTML = '';
      crewEls.length = 0;
      T.crew.forEach((c) => {
        const li = el('li', 'crew-row', `<span class="crew-name">${esc(c.name)}</span><span class="crew-role">${esc(c.role)}</span><span class="crew-status"></span>`);
        ul.appendChild(li);
        crewEls.push({ c, li, status: li.lastChild });
      });
    }
    crewEls.forEach(({ c, li, status }) => {
      const st = c.ground ? 'ground' : c.escaped && G.has.projects.has(c.escaped) ? 'escaped' : c.taken && G.has.projects.has(c.taken) ? 'taken' : c.missing && G.has.projects.has(c.missing) ? 'missing' : 'alive';
      setText(status, T.crewStatus[st]);
      ['alive', 'taken', 'missing', 'escaped', 'ground'].forEach((k) => toggle(li, k, k === st));
    });
  }

  /* =====================================================================
   *  SUBJUGATION — take the next world, and give worlds jobs (FILE 04+)
   * =================================================================== */
  let conqSig = null, conqBtn = null, jobsBuilt = false;
  const jobEls = {};
  const pctTxt = (x) => +(x * 100).toFixed(1) + '%';

  function reqText(req) {
    const parts = [];
    for (const id of [].concat(req.project || [])) if (!G.has.projects.has(id)) parts.push(T.projects[id].name);
    for (const id in req.gen || {}) {
      const have = G.owned(id), need = req.gen[id], g = T.generators[id];
      if (have < need) parts.push(`${need} ${need === 1 ? g.name : g.plural || g.name} (you have ${have})`);
    }
    if (req.ending && !s().ending) parts.push(T.conquestNeedsEnding);
    return parts.join(', ');
  }

  UI.conquer = function () {
    J.audio.unlock();
    if (G.conquer()) { J.audio.play('file'); J.fx.flash(false); }
    else J.audio.play('deny');
  };

  function updateConquest() {
    const md = m(), st = s();
    const on = md.file >= 4;
    show($('conquest-block'), on);
    if (!on) return;
    setText($('conquest-title'), T.conquestTitle);
    setText($('conquest-intro'), T.conquestIntro);

    // the next world
    const nx = G.nextConquest();
    const sig = nx ? nx.def.id + (nx.ready ? ':ready' : ':locked') : 'done';
    const box = $('conquest-next');
    if (sig !== conqSig) {
      conqSig = sig;
      box.innerHTML = '';
      conqBtn = null;
      if (!nx) {
        box.appendChild(el('div', 'conquest-done', 'Every world you can reach is yours.'));
      } else {
        const tc = T.conquest[nx.def.id];
        const name = tc.name;
        const meta = [tc.ly ? tc.ly.toLocaleString('en-US') + ' light-years' : '', tc.voices !== undefined ? G.voicesText(tc.voices) : '', T.speciesAt[nx.def.id] ? T.speciesAt[nx.def.id] + ': a new Form' : ''].filter(Boolean).join(' \u00b7 ');
        if (!nx.ready) {
          box.appendChild(el('div', 'conquest-locked', `<span class="label">NEXT WORLD</span> ${esc(name)} <span class="dim">· needs: ${esc(reqText(nx.def.req))}</span>`));
        } else {
          const b = el('button', 'buyable conquest',
            `<span class="conquest-icon">${J.ICONS.world}</span>` +
            `<span class="conquest-main"><span class="label">SUBJUGATE</span><span class="conquest-name">${esc(name)}</span>${meta ? `<span class="conquest-meta">${esc(meta)}</span>` : ''}</span>` +
            `<span class="conquest-side"><span class="buy-tag">TAKE IT [W]</span><span class="price">${fmt(nx.def.cost)} souls</span><span class="need"></span></span>`);
          b.type = 'button';
          b.addEventListener('click', () => UI.conquer());
          if (UI.ready && UI.animOn) b.classList.add('bounce-in');
          box.appendChild(b);
          conqBtn = { b, need: b.querySelector('.need'), name, cost: nx.def.cost };
        }
      }
    }
    if (conqBtn) {
      const can = G.canAfford({ souls: conqBtn.cost });
      toggle(conqBtn.b, 'can', can);
      setText(conqBtn.need, can ? '' : 'need ' + fmt(conqBtn.cost - st.souls) + ' more');
      setAttr(conqBtn.b, 'aria-label', `Subjugate ${conqBtn.name} for ${fmt(conqBtn.cost)} souls${can ? '' : ', not enough souls yet'}. Key W.`);
    }

    // jobs
    const W = C.worlds;
    const desc = {
      harvest: `+${pctTxt(W.harvestBonus)} all soul income each`,
      swarm: `broods ${pctTxt(1 - W.swarmDiscount)} cheaper each (stacks)`,
      listen: `+${pctTxt(W.listenBonus)} echo income each`,
    };
    if (!jobsBuilt) {
      jobsBuilt = true;
      const box2 = $('jobs');
      box2.innerHTML = '';
      G.JOBS.forEach((job) => {
        const row = el('div', 'job job-' + job);
        const name = T.jobs[job].name;
        row.innerHTML = `<span class="job-name">${esc(name)}</span><span class="job-count">0</span><span class="job-desc"></span>` +
          (job === 'harvest' ? '<span class="job-btns dim">the rest</span>' :
            `<span class="job-btns"><button type="button" class="btn job-btn" data-d="-1" aria-label="Move one world from ${name} back to Harvest">−</button>` +
            `<button type="button" class="btn job-btn" data-d="1" aria-label="Move one world from Harvest to ${name}">+</button></span>`);
        row.querySelectorAll('.job-btn').forEach((b) => b.addEventListener('click', () => {
          if (G.setJob(job, Number(b.dataset.d))) J.audio.play('buy'); else J.audio.play('deny');
        }));
        box2.appendChild(row);
        jobEls[job] = { row, count: row.querySelector('.job-count'), desc: row.querySelector('.job-desc'), btns: row.querySelectorAll('.job-btn') };
      });
    }
    G.JOBS.forEach((job) => {
      const e = jobEls[job];
      setText(e.count, md.jobs[job]);
      setText(e.desc, desc[job]);
      e.btns.forEach((b) => {
        const d = Number(b.dataset.d);
        b.disabled = d > 0 ? md.jobs.harvest <= 0 : md.jobs[job] <= 0;
      });
    });

    // worlds taken so far
    const names = ['Velaan'].concat(C.conquest.slice(0, st.conquered).map((c) => T.conquest[c.id].name));
    const taken = $('worlds-taken');
    const html = names.map((n) => `<span class="world-chip">${esc(n)}</span>`).join('');
    if (taken._h !== html) { taken.innerHTML = '<span class="label">TAKEN</span> ' + html; taken._h = html; }
  }

  /* =====================================================================
   *  MAP — Sol while the story is in the solar system (Odyssey 9's voyage,
   *  then the worlds you take), the nearby stars in FILE 05. Drawn as SVG.
   *  Positions are for looks, not to scale.
   * =================================================================== */
  const MAPV = { cx: 500, cy: 320, sx: 1.45, sy: 0.95 };
  // [orbit radius, angle in degrees]
  const SOL = { mercury: [42, 30], venus: [66, 250], earth: [92, 200], mars: [122, 300], ceres: [150, 115], jupiter: [205, 20], saturn: [255, 160], uranus: [290, 75], neptune: [315, 232] };
  const MOONS = { moon: ['earth', 15, -9], europa: ['jupiter', 19, 10], io: ['jupiter', -17, 12], titan: ['saturn', 16, -11] };
  const SIZE = { mercury: 3.5, venus: 5, earth: 5.5, mars: 4.5, ceres: 3, jupiter: 11, saturn: 9, uranus: 6.5, neptune: 6.5, moon: 2.5, europa: 3.2, io: 2.6, titan: 3.2 };
  const LABEL = { mercury: 'MERCURY', venus: 'VENUS', earth: 'EARTH', mars: 'MARS', ceres: 'CERES', jupiter: 'JUPITER', saturn: 'SATURN', uranus: 'URANUS', neptune: 'NEPTUNE', moon: 'MOON', europa: 'EUROPA', io: 'IO', titan: 'TITAN' };
  // star angles on the FILE 05 map (degrees)
  const STAR_ANGLE = { proxima: 150, alphacenA: 176, alphacenB: 200, barnard: 262, wolf359: 318, sirius: 28, eridani: 105, vega: 292, arcturus: 60, hyades: 135, pleiades: 220, orion: 340 };
  // label placement for crowded stars: [dx, dy, anchor]
  const STAR_LABEL = { alphacenA: [-10, 4, 'end'], alphacenB: [-10, -8, 'end'], proxima: [-10, 14, 'end'] };
  const starR = (ly) => 30 + 105 * Math.log10(1 + ly);
  const starXY = (id) => {
    const r = starR(T.conquest[id].ly), a = STAR_ANGLE[id] * Math.PI / 180;
    return { x: 500 + Math.cos(a) * r * 1.25, y: 320 + Math.sin(a) * r * 0.8 };
  };

  function solXY(name) {
    if (MOONS[name]) { const [pl, dx, dy] = MOONS[name]; const b = solXY(pl); return { x: b.x + dx, y: b.y + dy }; }
    const [r, a] = SOL[name], t = a * Math.PI / 180;
    return { x: MAPV.cx + Math.cos(t) * r * MAPV.sx, y: MAPV.cy + Math.sin(t) * r * MAPV.sy };
  }
  // Odyssey 9's route: a half-orbit from Earth out to Jupiter.
  function routeXY(p) {
    const rE = SOL.earth[0], rJ = SOL.jupiter[0];
    const r = rE + (rJ - rE) * (1 - Math.cos(Math.PI * p)) / 2;
    const t = (SOL.earth[1] + 180 * p) * Math.PI / 180;
    return { x: MAPV.cx + Math.cos(t) * r * MAPV.sx, y: MAPV.cy + Math.sin(t) * r * MAPV.sy };
  }
  const f1 = (n) => n.toFixed(1);

  // A soft red glow behind a taken world, sized by how many voices it gave.
  const glowR = (base, voices, k) => base + k * Math.log10(1 + (voices || 0));
  function glow(q, r) { return `<circle class="choir-glow" cx="${f1(q.x)}" cy="${f1(q.y)}" r="${f1(r)}"/>`; }
  const shortVoices = (n) => G.voicesText(n).toUpperCase();

  function solScene(home) {
    const nx = home ? null : G.nextConquest();
    let h = '';
    for (const name in SOL) {
      const r = SOL[name][0];
      h += `<ellipse class="${name === 'ceres' ? 'belt' : 'orbit'}" cx="500" cy="320" rx="${f1(r * MAPV.sx)}" ry="${f1(r * MAPV.sy)}"/>`;
    }
    h += `<circle class="sun" cx="500" cy="320" r="14"/><text class="map-label dim" x="500" y="350" text-anchor="middle">SUN</text>`;
    if (m().unlocks.voyage) {
      let pts = '';
      for (let i = 0; i <= 50; i++) { const q = routeXY(i / 50); pts += f1(q.x) + ',' + f1(q.y) + ' '; }
      h += `<polyline class="route" points="${pts}"/>`;
    }
    [...Object.keys(SOL), ...Object.keys(MOONS)].forEach((name) => {
      const q = solXY(name);
      const taken = G.has.took.has(name) || (name === 'europa');
      const next = nx && nx.def.id === name;
      const cls = 'planet' + (taken ? ' taken' : '') + (name === 'europa' ? ' nest' : '') + (name === 'jupiter' ? ' jupiter' : '');
      const voices = G.worldVoices(name);
      if (taken && name !== 'europa' && voices) h += glow(q, glowR(SIZE[name], voices, 1.1));
      h += `<circle class="${cls}" cx="${f1(q.x)}" cy="${f1(q.y)}" r="${SIZE[name]}"/>`;
      if (next) h += `<circle class="next-ring" cx="${f1(q.x)}" cy="${f1(q.y)}" r="${SIZE[name] + 7}"/>`;
      const moon = !!MOONS[name];
      const label = name === 'europa' ? T.map.nest : LABEL[name];
      const tag = next ? ' · ' + T.map.next : '';
      const lx = f1(q.x + (moon ? 8 : 0)), ly = q.y + (moon ? 4 : SIZE[name] + 14);
      h += `<text class="map-label${taken ? ' taken' : ''}${moon ? ' moon' : ''}" x="${lx}" y="${f1(ly)}" text-anchor="${moon ? 'start' : 'middle'}">${esc(label + tag)}</text>`;
      if (taken && name !== 'europa' && (voices || !moon)) h += `<text class="map-voices${moon ? ' moon' : ''}" x="${lx}" y="${f1(ly + 11)}" text-anchor="${moon ? 'start' : 'middle'}">${esc(shortVoices(voices))}</text>`;
    });
    if (home) {
      const e = solXY('europa');
      h += `<g class="case-light case-home"><circle cx="${f1(e.x + 16)}" cy="${f1(e.y - 14)}" r="4"/><text class="map-label" x="${f1(e.x + 24)}" y="${f1(e.y - 20)}">${esc(T.map.caseHome)}</text></g>`;
    }
    h += `<g id="map-ship" class="ship" style="display:none"><path id="map-ship-body" d="M0 -7 L5 6 L0 3 L-5 6 Z"/><text class="map-label ship-label" x="10" y="-8">${esc(T.map.ship)}</text></g>`;
    return h;
  }

  function starScene() {
    const nx = G.nextConquest();
    let h = '';
    [10, 100, 1000].forEach((ly) => {
      const r = starR(ly);
      h += `<ellipse class="orbit" cx="500" cy="320" rx="${f1(r * 1.25)}" ry="${f1(r * 0.8)}"/>`;
      h += `<text class="map-label dim" x="${f1(500 + r * 1.25 + 4)}" y="324">${ly.toLocaleString('en-US')} LY</text>`;
    });
    h += `<circle class="sun" cx="500" cy="320" r="6"/><text class="map-label taken" x="500" y="340" text-anchor="middle">SOL</text>`;
    C.conquest.filter((c) => c.file === 5).forEach((c) => {
      const q = starXY(c.id), taken = G.has.took.has(c.id), next = nx && nx.def.id === c.id;
      if (taken && T.conquest[c.id].voices) h += glow(q, glowR(4, T.conquest[c.id].voices, 0.9));
      h += `<circle class="star${taken ? ' taken' : ''}" cx="${f1(q.x)}" cy="${f1(q.y)}" r="${c.id === 'hyades' || c.id === 'pleiades' || c.id === 'orion' ? 6 : 4}"/>`;
      if (next) h += `<circle class="next-ring" cx="${f1(q.x)}" cy="${f1(q.y)}" r="11"/>`;
      const sp = T.speciesAt[c.id] ? ' · ' + T.speciesAt[c.id] : '';
      const [dx, dy, anchor] = STAR_LABEL[c.id] || [0, 18, 'middle'];
      h += `<text class="map-label${taken ? ' taken' : ''}" x="${f1(q.x + dx)}" y="${f1(q.y + dy)}" text-anchor="${anchor}">${esc(T.conquest[c.id].name.toUpperCase() + sp + (next ? ' · ' + T.map.next : ''))}</text>`;
      if (taken) h += `<text class="map-voices" x="${f1(q.x + dx)}" y="${f1(q.y + dy + 11)}" text-anchor="${anchor}">${esc(shortVoices(T.conquest[c.id].voices))}</text>`;
    });
    // Case's ship, always just ahead of us
    if (G.has.projects.has('p_follow')) {
      let q;
      if (G.has.projects.has('p_case5')) q = starXY('orion');
      else if (nx) { q = starXY(nx.def.id); q = { x: q.x + (q.x - 500) * 0.12, y: q.y + (q.y - 320) * 0.12 }; }
      if (q) h += `<g class="case-light"><circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="3.5"/><text class="map-label" x="${f1(q.x + 8)}" y="${f1(q.y - 6)}">${esc(T.map.caseLight)}</text></g>`;
    }
    return h;
  }

  // THE GALAXY (FILE 06): positions in thousands of light-years from the core.
  const GAL = { sol: [0, 26], perseus: [-13, 33], carina: [12, 18], omega: [22, 5], core: [0, 0], farside: [-7, -33], lmc: [-46, 40] };
  const galXY = ([x, y]) => ({ x: 500 + x * 8.4, y: 300 + y * 8.4 * 0.62 });
  let galaxyDots = null;
  function galaxyArms() {
    if (galaxyDots) return galaxyDots;
    // four logarithmic spiral arms of faint dots (fixed seed so it never changes)
    let seed = 2011;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let h = '';
    for (let arm = 0; arm < 4; arm++) {
      for (let i = 0; i < 110; i++) {
        const th = i / 110 * 4.2;
        const r = 3 + 5.4 * Math.exp(0.48 * th) + (rnd() - 0.5) * 5;
        const a = th + arm * Math.PI / 2 + (rnd() - 0.5) * 0.25;
        const q = galXY([Math.cos(a) * r, Math.sin(a) * r]);
        h += `<circle class="gal-dot" cx="${f1(q.x)}" cy="${f1(q.y)}" r="${(0.6 + rnd() * 1.3).toFixed(1)}"/>`;
      }
    }
    galaxyDots = h;
    return h;
  }
  function galaxyScene() {
    const nx = G.nextConquest();
    let h = `<ellipse class="gal-halo" cx="500" cy="300" rx="440" ry="275"/>` + galaxyArms();
    h += `<circle class="gal-core" cx="500" cy="300" r="18"/>`;
    const sol = galXY(GAL.sol);
    h += `<circle class="reach-ring" cx="${f1(sol.x)}" cy="${f1(sol.y)}" r="9"/><circle class="sun" cx="${f1(sol.x)}" cy="${f1(sol.y)}" r="3.5"/><text class="map-label taken" x="${f1(sol.x)}" y="${f1(sol.y + 22)}" text-anchor="middle">SOL</text>`;
    C.conquest.filter((c) => c.file === 6 && GAL[c.id]).forEach((c) => {
      const q = galXY(GAL[c.id]), taken = G.has.took.has(c.id), next = nx && nx.def.id === c.id;
      const voices = T.conquest[c.id].voices;
      if (taken) h += glow(q, glowR(5, voices, 0.8));
      h += `<circle class="star${taken ? ' taken' : ''}" cx="${f1(q.x)}" cy="${f1(q.y)}" r="5"/>`;
      if (next) h += `<circle class="next-ring" cx="${f1(q.x)}" cy="${f1(q.y)}" r="12"/>`;
      const dy = c.id === 'core' ? 30 : 19;
      h += `<text class="map-label${taken ? ' taken' : ''}" x="${f1(q.x)}" y="${f1(q.y + dy)}" text-anchor="middle">${esc(T.conquest[c.id].name.toUpperCase() + (next ? ' · ' + T.map.next : ''))}</text>`;
      if (taken) h += `<text class="map-voices" x="${f1(q.x)}" y="${f1(q.y + dy + 11)}" text-anchor="middle">${esc(shortVoices(voices))}</text>`;
    });
    const andro = G.has.took.has('andromeda');
    h += `<text class="map-label${andro ? ' taken' : ''}" x="985" y="60" text-anchor="end">${esc(T.map.andromeda)}${andro ? ' \u00b7 ' + esc(shortVoices(T.conquest.andromeda.voices)) : ''}</text>`;
    // Case's light, one step ahead of us (until he turns for home)
    if (nx && GAL[nx.def.id] && !G.has.projects.has('p_home')) {
      const q = galXY(GAL[nx.def.id]);
      h += `<g class="case-light"><circle cx="${f1(q.x + 14)}" cy="${f1(q.y - 12)}" r="3.5"/><text class="map-label" x="${f1(q.x + 22)}" y="${f1(q.y - 20)}">${esc(T.map.caseLight)}</text></g>`;
    }
    return h;
  }
  UI.mapScene = function () {
    const md = m(), st = s();
    if (md.file >= 6 && G.has.projects.has('p_home') && !st.ending) return 'home';
    if (md.file >= 6 && md.unlocks.galaxy) return 'galaxy';
    if (md.file >= 5) return 'stars';
    return 'sol';
  };

  let mapSig = null;
  function updateMap() {
    const md = m();
    if (UI.activeTab !== 'map' || !md.unlocks.map) return;
    const scene = UI.mapScene();
    const stars = scene === 'stars' || scene === 'galaxy';
    const sig = [scene, s().conquered, md.file, G.has.projects.has('p_fall'), G.has.projects.has('p_follow'), G.has.projects.has('p_case5'), G.has.projects.has('p_home'), md.unlocks.voyage].join(':');
    if (sig !== mapSig) {
      mapSig = sig;
      $('map').innerHTML = scene === 'galaxy' ? galaxyScene() : scene === 'stars' ? starScene() : solScene(scene === 'home');
      setText($('map-title'), T.map.title + ' · ' + (scene === 'galaxy' ? T.map.galaxy : stars ? T.map.stars : T.map.sol));
      const v = G.voices();
      show($('map-choir'), v > 0);
      setText($('map-choir'), J.tpl(T.map.choir, { n: fmt(v) }));
    }
    let caption = scene === 'galaxy' ? T.map.legendGalaxy : stars ? T.map.legendStars : T.map.legendSol;
    if (scene === 'home') caption = T.map.homeCaption + ' ' + T.map.legendSol;
    else if (!stars) {
      const ship = $('map-ship');
      const v = G.voyage();
      const gone = G.has.projects.has('p_fall');
      if (ship) {
        ship.style.display = v.active && !gone ? '' : 'none';
        if (v.active && !gone) {
          const p = Math.min(1, v.progress), a = routeXY(p), b = routeXY(Math.min(1, p + 0.01));
          const ang = p >= 1 ? 0 : Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI + 90;
          ship.setAttribute('transform', `translate(${f1(a.x + (p >= 1 ? 14 : 0))} ${f1(a.y - (p >= 1 ? 14 : 0))})`);
          $('map-ship-body').setAttribute('transform', `rotate(${f1(ang)})`);
        }
      }
      if (gone) caption = T.map.shipGone + ' ' + caption;
      else if (v.active) caption = voyageText(v) + '. ' + caption;
    }
    setText($('map-caption'), caption);
  }

  /* =====================================================================
   *  VOYAGE CARD (FILE 02 after the launch) — a fixed 999-day trip
   * =================================================================== */
  function voyageText(v) {
    if (v.progress >= 1) return 'Odyssey 9 is ' + T.map.arrived;
    return J.tpl(T.map.eta, { d: Math.floor(v.day), n: C.voyage.days, left: J.fmtDays(v.daysLeft) });
  }
  function updateVoyage() {
    const md = m();
    const on = !!md.unlocks.voyage && md.file === 2;
    show($('voyage-block'), on);
    if (!on) return;
    const v = G.voyage(), days = C.voyage.days, arrived = v.progress >= 1;
    setText($('voyage-date'), J.tpl(T.voyage.date, { date: J.fmtDate(v.date), d: Math.floor(v.day), n: days }));
    let text;
    if (arrived) text = T.voyage.arrived;
    else if (G.rt.asleep) text = T.voyage.asleep;
    else text = J.tpl(T.voyage.left, { left: J.fmtDays(v.daysLeft), date: J.fmtDate(G.voyageDate(days)) }) + ' ' +
      J.tpl(T.voyage.awake, { t: J.fmtTime(v.secondsLeft) });
    setText($('voyage-text'), text);
    $('voyage-fill').style.width = (v.progress * 100).toFixed(1) + '%';
    setAttr($('voyage-bar'), 'aria-valuenow', Math.floor(v.progress * 100));
    show($('voyage-sleep-row'), !arrived);
    $('voyage-sleep').disabled = !v.canSleep;
    setText($('voyage-sleep-help'), v.canSleep ? T.voyage.sleepHelp : T.voyage.noSleep);
  }

  /* =====================================================================
   *  THE SLEEP (FILE 02) — the screen dims and the solar system runs fast
   *  until Odyssey 9 reaches Jupiter. Real orbital periods (days): Earth
   *  laps the Sun almost three times while Jupiter moves about 83 degrees.
   *  Earth starts where the transfer begins; everything else ends where the
   *  MAP shows it.
   * =================================================================== */
  const PERIOD = { mercury: 88, venus: 224.7, earth: 365.25, mars: 687, ceres: 1680, jupiter: 4332.6, saturn: 10759, uranus: 30687, neptune: 60190 };
  const SL = { open: false, t: 0, dur: 0, from: 0, to: 0, dreams: [], dreamAt: -9, beatAt: 0, ending: 0 };
  function sleepAngle(name, d) {
    if (name === 'earth') return SOL.earth[1] + 360 * d / PERIOD.earth;
    return SOL[name][1] - 360 * (C.voyage.days - d) / PERIOD[name];
  }
  function sleepXY(name, d) {
    if (MOONS[name]) { const [pl, dx, dy] = MOONS[name]; const b = sleepXY(pl, d); return { x: b.x + dx, y: b.y + dy }; }
    const r = SOL[name][0], t = sleepAngle(name, d) * Math.PI / 180;
    return { x: MAPV.cx + Math.cos(t) * r * MAPV.sx, y: MAPV.cy + Math.sin(t) * r * MAPV.sy };
  }
  // The ship moves fastest just after the burn and slows as it climbs out.
  const shipP = (d) => { const t = d / C.voyage.days; return Math.min(1, t + 0.12 * Math.sin(Math.PI * t)); };
  function sleepSceneSVG() {
    let h = '';
    for (const name in SOL) {
      const r = SOL[name][0];
      h += `<ellipse class="${name === 'ceres' ? 'belt' : 'orbit'}" cx="500" cy="320" rx="${f1(r * MAPV.sx)}" ry="${f1(r * MAPV.sy)}"/>`;
    }
    let pts = '';
    for (let i = 0; i <= 50; i++) { const q = routeXY(i / 50); pts += f1(q.x) + ',' + f1(q.y) + ' '; }
    h += `<polyline class="route" points="${pts}"/><polyline class="route-done" id="sl-trail" points=""/>`;
    h += `<circle class="sun" cx="500" cy="320" r="14"/>`;
    [...Object.keys(SOL), ...Object.keys(MOONS)].forEach((name) => {
      const cls = 'planet' + (name === 'europa' ? ' taken nest' : '') + (name === 'jupiter' ? ' jupiter' : '');
      h += `<g id="sl-${name}"><circle class="${cls}" cx="0" cy="0" r="${SIZE[name]}"/>`;
      if (name === 'earth' || name === 'jupiter') h += `<text class="map-label" x="0" y="${SIZE[name] + 14}" text-anchor="middle">${esc(LABEL[name])}</text>`;
      if (name === 'europa') h += `<text class="map-label taken moon" x="8" y="4">${esc(T.map.nest)}</text>`;
      h += '</g>';
    });
    h += `<g id="sl-ship" class="ship"><path id="sl-ship-body" d="M0 -7 L5 6 L0 3 L-5 6 Z"/><text class="map-label ship-label" x="10" y="-8">${esc(T.map.ship)}</text></g>`;
    return h;
  }
  function drawSleep(d) {
    [...Object.keys(SOL), ...Object.keys(MOONS)].forEach((name) => {
      const q = sleepXY(name, d);
      $('sl-' + name).setAttribute('transform', `translate(${f1(q.x)} ${f1(q.y)})`);
    });
    const p0 = shipP(SL.from), p = shipP(d);
    const a = routeXY(p), b = routeXY(Math.min(1, p + 0.01));
    const ang = p >= 1 ? 0 : Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI + 90;
    $('sl-ship').setAttribute('transform', `translate(${f1(a.x)} ${f1(a.y)})`);
    $('sl-ship-body').setAttribute('transform', `rotate(${f1(ang)})`);
    let pts = '';
    for (let i = 0; i <= 40; i++) { const q = routeXY(p0 + (p - p0) * i / 40); pts += f1(q.x) + ',' + f1(q.y) + ' '; }
    $('sl-trail').setAttribute('points', pts);
    setText($('sleep-date'), J.fmtDate(G.voyageDate(d)));
    setText($('sleep-day'), J.tpl('DAY {d} OF {n}', { d: Math.floor(d), n: C.voyage.days }));
  }
  function showDream(text) {
    const el2 = $('sleep-dream');
    el2.classList.remove('show'); void el2.offsetWidth;
    el2.textContent = text;
    el2.classList.add('show');
  }

  /** Seconds the sleep scene runs: C.voyage.sleepSeconds from the launch, a bit less from later on. */
  function sleepDuration(from, to) { return C.voyage.sleepSeconds * (0.5 + 0.5 * (to - from) / to); }
  UI.sleep = function () {
    if (UI.cardOpen || SL.open) return;
    if (!G.canSleep()) { J.audio.play('deny'); return; }
    G.sleep();
  };
  function openSleep(from, to) {
    if (BB.open) UI.closeBlackbox();
    if (PH.open) UI.closePhoto();
    if (UI.latticeMax) setLatticeMax(false);
    SL.open = true; SL.from = from; SL.to = to; SL.t = 0; SL.ending = 0;
    SL.dur = UI.animOn ? sleepDuration(from, to) : 3;
    SL.dreams = UI.animOn ? T.voyage.dreams.filter((dr) => dr.day > from) : [];
    SL.dreamAt = -9; SL.beatAt = 0;
    $('sleep-map').innerHTML = sleepSceneSVG();
    drawSleep(UI.animOn ? from : to);
    const box = $('sleep');
    box.hidden = false;
    toggle(box, 'still', !UI.animOn);
    setText($('sleep-dream'), UI.animOn ? '' : J.fmtDate(G.voyageDate(from)) + '  →  ' + J.fmtDate(G.voyageDate(to)));
    $('sleep-dream').classList.toggle('show', !UI.animOn);
    requestAnimationFrame(() => box.classList.add('in'));
    document.body.classList.add('sleeping');
    $('sleep-skip').focus({ preventScroll: true });
    J.audio.sleep(true);
    UI.announce(T.voyage.sleeping);
  }
  function sleepFrame(dt) {
    if (!SL.open) return;
    dt = Math.min(dt, 0.1);
    SL.t += dt;
    const k = Math.min(1, SL.t / SL.dur);
    const ease = 0.5 - 0.5 * Math.cos(Math.PI * k);
    const d = SL.from + (SL.to - SL.from) * ease;
    if (UI.animOn) {
      drawSleep(d);
      // dreams, at least 1.8 s apart
      if (SL.dreams.length && d >= SL.dreams[0].day && SL.t - SL.dreamAt > 1.8) { showDream(SL.dreams.shift().text); SL.dreamAt = SL.t; }
      // heartbeats, louder as the ship comes in
      if (k > 0.55 && SL.t >= SL.beatAt) { J.audio.heartbeat((k - 0.55) / 0.45); SL.beatAt = SL.t + 1.05 - 0.35 * k; }
    }
    if (k >= 1) {
      if (!SL.ending) { SL.ending = SL.t; if (UI.animOn) showDream(T.voyage.arrive); }
      if (SL.t - SL.ending > (UI.animOn ? 2.2 : 0.6)) endSleep();
    }
  }
  function endSleep() {
    if (!SL.open) return;
    SL.open = false;
    const box = $('sleep');
    box.classList.remove('in');
    document.body.classList.remove('sleeping');
    J.audio.sleep(false);
    setTimeout(() => { if (!SL.open) box.hidden = true; }, UI.animOn ? 900 : 0);
    G.wake();
    const eye = $('eye');
    if (UI.animOn && eye) { eye.classList.remove('wake'); void eye.offsetWidth; eye.classList.add('wake'); }
    updateVoyage();
  }
  UI.wake = endSleep;
  UI.sleepOpen = () => SL.open;

  /* =====================================================================
   *  FORMS (FILE 05) — and the eye takes on the colour of the worn face
   * =================================================================== */
  const FORM_TINT = { velaani: '#7fd1b9', human: '#ff3b2f', trisolaran: '#6f9cff', fithp: '#d6a050', hush: '#e8e8f2', choral: '#c86bff', case: '#ffd166' };
  let formsSig = null;
  function updateForms() {
    const on = G.formsOpen();
    show($('forms-block'), on);
    if (!on) {
      if (formsSig !== 'off') { formsSig = 'off'; $('eye').style.removeProperty('--kies'); }
      return;
    }
    const st = s(), md = m();
    const ph = G.bossPhase();
    const sig = C.forms.list.map((f) => (G.formUnlocked(f) ? 1 : 0)).join('') + '|' + st.forms.worn.join(',') + '|' + md.formSlots + '|' + (ph ? ph.id + ':' + st.boss.seen : '');
    if (sig === formsSig) return;
    formsSig = sig;
    setText($('forms-intro'), T.formsIntro);
    setText($('forms-slots'), `· wearing ${st.forms.worn.length} of ${md.formSlots}`);
    const box = $('forms');
    box.innerHTML = '';
    C.forms.list.filter((f) => !f.hidden || G.formUnlocked(f)).forEach((f) => {
      const t = T.forms[f.id];
      const unlocked = G.formUnlocked(f), worn = st.forms.worn.includes(f.id);
      const seen = G.isSeen(f.id), weak = !!ph && ph.weak === f.id;
      const b = el('button', 'buyable form' + (unlocked ? ' can' : ' locked') + (worn ? ' worn' : '') + (seen ? ' seen' : '') + (weak ? ' weak' : ''));
      b.type = 'button';
      if (unlocked) {
        const tags = (worn ? ' <span class="buy-tag">WORN</span>' : '') + (seen ? ' <span class="buy-tag tag-seen">SEEN</span>' : '') + (weak ? ' <span class="buy-tag tag-weak">WEAK SPOT</span>' : '');
        b.innerHTML = `<span class="form-swatch" style="background:${FORM_TINT[f.id]}"></span><span class="form-name">${esc(t.name)}${tags}</span><span class="form-desc">${esc(t.desc)}</span><span class="form-effect">${esc(G.describe(f.effects))}</span>`;
        b.setAttribute('aria-pressed', worn ? 'true' : 'false');
        b.setAttribute('aria-label', `${t.name} form. ${G.describe(f.effects)}.${seen ? ' Case sees through it: no bonus.' : ''}${weak ? ' Case is weak to it.' : ''} ${worn ? 'Worn. Press to take it off.' : 'Press to wear it.'}`);
        b.addEventListener('click', () => { J.audio.unlock(); if (G.wearForm(f.id)) J.audio.play('blip'); });
      } else {
        const where = f.from.took ? T.conquest[f.from.took].name : '?';
        b.disabled = true;
        b.innerHTML = `<span class="form-name">???</span><span class="form-desc">take ${esc(where)} to learn this face</span>`;
      }
      box.appendChild(b);
    });
    const tint = st.forms.worn.length ? FORM_TINT[st.forms.worn[0]] : '';
    if (tint) $('eye').style.setProperty('--kies', tint); else $('eye').style.removeProperty('--kies');
  }

  /* =====================================================================
   *  THE BLACK BOX PLAYER (FILE 04+)
   *  Plays a recording as a timed transcript. Lines change with how you
   *  answered the FILE 03 transmissions.
   * =================================================================== */
  const BB = { open: false, track: 0, tracks: [], playing: false, t: 0, shown: 0, done: false, returnFocus: null, pulse: 0 };
  /** Every recording on the black box: the two originals, yours (after the
   *  ending), and the ones from earlier versions of the story. */
  function bbTrackList() {
    const st = s(), R = T.recording;
    const list = T.blackbox.tracks.filter((tr) => !tr.req || G.met(tr.req));
    if (st.ending) {
      const r = G.compileRecording();
      list.push({ id: 'mine', name: J.tpl(R.name, { v: st.meta.cycle }), length: r.length, lines: r.lines });
    }
    st.meta.recordings.slice().reverse().forEach((rec) => {
      list.push({ id: 'v' + rec.v, name: J.tpl(R.oldName, { v: rec.v, ending: R.endingName[rec.ending] || '' }), length: rec.length, lines: rec.lines });
    });
    return list;
  }
  function bbTrack() { return BB.tracks[BB.track] || T.blackbox.tracks[0]; }
  function bbLines() {
    const st = s();
    return bbTrack().lines.map((l) => (l.tx ? Object.assign({ t: l.t }, l[st.transmissions[l.tx] === 'b' ? 'b' : 'a']) : l));
  }
  function bbTime() {
    const tr = bbTrack();
    setText($('bb-time'), J.fmtClock(Math.min(BB.t, tr.length)).slice(2) + ' / ' + J.fmtClock(tr.length).slice(2));
  }
  function bbShowLine(l) {
    const li = el('li', 'bb-line' + (l.who ? '' : ' fx'));
    const ts = l.real !== undefined ? J.fmtClock(l.real) : J.fmtClock(l.t).slice(2);   // your recording: real time played
    li.innerHTML = `<span class="bb-ts">${ts}</span><span class="bb-who">${esc(l.who || '')}</span><span class="bb-text">${esc(l.text)}</span>`;
    $('bb-lines').appendChild(li);
    li.scrollIntoView({ block: 'nearest' });
  }
  function bbSelect(i) {
    BB.track = i; BB.t = 0; BB.shown = 0; BB.done = false;
    bbSetPlaying(false);
    $('bb-lines').innerHTML = '';
    document.querySelectorAll('#bb-tracks button').forEach((b, j) => setAttr(b, 'aria-pressed', j === i ? 'true' : 'false'));
    bbTime();
  }
  function bbSetPlaying(on) {
    BB.playing = on;
    $('bb-play').innerHTML = on ? '&#10074;&#10074; PAUSE' : '&#9654; PLAY';
    J.audio.hiss(on);
  }
  UI.openBlackbox = function (trackId) {
    J.audio.unlock();
    if (typeof REP !== 'undefined' && REP.open) UI.closeReport();
    if (typeof PH !== 'undefined' && PH.open) UI.closePhoto();
    BB.open = true;
    BB.returnFocus = document.activeElement;
    BB.tracks = bbTrackList();
    setText($('bb-title'), T.blackbox.title);
    const tb = $('bb-tracks');
    tb.innerHTML = '';
    BB.tracks.forEach((tr, i) => {
      const b = el('button', 'btn', esc(tr.name));
      b.type = 'button';
      b.addEventListener('click', () => bbSelect(i));
      tb.appendChild(b);
    });
    $('bb').hidden = false;
    bbSelect(Math.max(0, BB.tracks.findIndex((t) => t.id === trackId)));
    $('bb-play').focus({ preventScroll: true });
  };
  UI.closeBlackbox = function () {
    BB.open = false;
    bbSetPlaying(false);
    $('bb').hidden = true;
    if (UI.reportPending && !UI.cardOpen) { UI.openReport(); return; }
    const f = BB.returnFocus;
    if (f && f.focus && document.body.contains(f)) f.focus({ preventScroll: true });
  };
  function bbToggle() {
    if (BB.t >= bbTrack().length) bbSelect(BB.track);
    bbSetPlaying(!BB.playing);
  }
  function bbSkip() {
    const lines = bbLines();
    while (BB.shown < lines.length) bbShowLine(lines[BB.shown++]);
    BB.t = bbTrack().length;
    bbSetPlaying(false);
    bbTime();
  }
  let bbColors = null;
  function bbFrame(dt) {
    if (!BB.open) return;
    if (BB.playing) {
      BB.t += dt;
      const lines = bbLines();
      while (BB.shown < lines.length && lines[BB.shown].t <= BB.t) {
        const l = lines[BB.shown++];
        bbShowLine(l);
        BB.pulse = 1;
        BB.voice = Math.max(BB.voice || 0, J.audio.line(l.who, l.text));   // the line's sound: a voice, an alarm, gunfire...
      }
      if (BB.t >= bbTrack().length) {
        bbSetPlaying(false);
        const id = bbTrack().id;
        if (!BB.done && id === 'cvr') { BB.done = true; s().stats.blackboxPlayed++; G.check(); }
        if (!BB.done && (id === 'mine' || /^v\d+$/.test(id))) { BB.done = true; s().stats.recordingPlayed++; G.check(); }
      }
      bbTime();
    }
    // waveform
    const cv = $('bb-wave'), cx = cv.getContext('2d');
    if (!bbColors) { const cs = getComputedStyle(document.documentElement); bbColors = { a: cs.getPropertyValue('--kies').trim(), b: cs.getPropertyValue('--line-2').trim() }; }
    cx.clearRect(0, 0, cv.width, cv.height);
    BB.pulse = Math.max(0, BB.pulse - dt * 1.5);
    BB.voice = Math.max(0, (BB.voice || 0) - dt);
    const loud = Math.max(BB.pulse, BB.voice > 0 ? 0.8 : 0);
    const n = 90, w = cv.width / n;
    for (let i = 0; i < n; i++) {
      const amp = BB.playing ? 0.12 + Math.random() * (0.35 + loud * 0.6) : 0.04;
      const h = Math.max(2, amp * cv.height);
      cx.fillStyle = BB.playing ? bbColors.a : bbColors.b;
      cx.fillRect(i * w + 1, (cv.height - h) / 2, w - 2, h);
    }
  }
  function bindBlackbox() {
    $('bb-open').addEventListener('click', () => UI.openBlackbox());
    $('bb-play').addEventListener('click', bbToggle);
    $('bb-skip').addEventListener('click', bbSkip);
    $('bb-close').addEventListener('click', () => UI.closeBlackbox());
  }
  function updateBlackboxBlock() {
    const on = !!m().unlocks.blackbox || !!s().ending;
    show($('bb-block'), on);
    if (!on) return;
    const mine = !!s().ending;
    setText($('bb-blurb'), mine ? T.blackbox.blurbMine : T.blackbox.blurb);
    let b = $('bb-mine');
    if (mine && !b) {
      b = el('button', 'btn', '&#9654; ' + esc(T.blackbox.buttonMine));
      b.type = 'button'; b.id = 'bb-mine';
      b.addEventListener('click', () => UI.openBlackbox('mine'));
      $('bb-open').after(b);
    }
    if (b) b.hidden = !mine;
  }

  /* =====================================================================
   *  HANDS — auto-harvesters, drawn as small hands circling the eye.
   * =================================================================== */
  let handsShown = -1;
  const secs = (t) => (t < 10 ? t.toFixed(1) + 's' : J.fmtTime(t));
  function updateHands() {
    const st = s(), on = G.handsOpen();
    show($('hands-block'), on);
    if (!on) { if (handsShown !== 0) { $('hands-ring').innerHTML = ''; handsShown = 0; } return; }
    const n = st.hands, max = C.hands.max;
    setText($('hands-title'), T.hands.title);
    setText($('hands-count'), n + ' / ' + max);
    setText($('hands-rate'), n ? '\u00b7 ' + J.tpl(T.hands.rate, { t: secs(G.handInterval()) }) + ' \u00b7 +' + fmtR(G.handSps()) + '/s' : '');
    const b = $('hand-buy');
    if (n >= max) {
      setText($('hand-buy-label'), T.hands.max); setText($('hand-price'), ''); setText($('hand-need'), '');
      toggle(b, 'can', false); b.disabled = true;
      setAttr(b, 'aria-label', T.hands.max);
    } else {
      const cost = G.handCost(), can = G.canAfford({ souls: cost });
      b.disabled = false;
      setText($('hand-buy-label'), T.hands.buy + ' [A]');
      setText($('hand-price'), fmt(cost) + ' souls');
      setText($('hand-need'), can ? '' : 'need ' + fmt(cost - st.souls) + ' more');
      toggle(b, 'can', can);
      setAttr(b, 'aria-label', `Grow a Hand for ${fmt(cost)} souls${can ? '' : ', not enough souls yet'}. ${T.hands.help} Key A.`);
    }
    // the ring of hands around the eye
    if (handsShown !== n) {
      handsShown = n;
      const ring = $('hands-ring');
      ring.innerHTML = '';
      for (let i = 0; i < n; i++) {
        // on a circle just outside the eye, finger pointing at the keyhole
        const a = i * 360 / max, rad = a * Math.PI / 180;
        const h = el('span', 'hand', `<span class="hand-i">${J.ICONS.hand}</span>`);
        h.style.left = (50 + 55 * Math.sin(rad)).toFixed(2) + '%';
        h.style.top = (50 - 55 * Math.cos(rad)).toFixed(2) + '%';
        h.style.setProperty('--rot', (a + 180) + 'deg');
        ring.appendChild(h);
      }
    }
  }
  UI.growHand = function () {
    J.audio.unlock();
    if (G.buyHand()) J.audio.play('buy');
    else { J.audio.play('deny'); J.fx.shake($('hand-buy')); }
  };
  function bindHands() {
    $('hand-buy').addEventListener('click', () => UI.growHand());
  }
  function pokeHand(i) {
    if (!UI.animOn) return;
    const h = $('hands-ring').children[i];
    if (!h || h.classList.contains('poke')) return;
    h.classList.add('poke');
    setTimeout(() => h.classList.remove('poke'), 170);
  }

  /* =====================================================================
   *  SECRETS — the title, a typed word, the creator's link
   * =================================================================== */
  let typed = '';
  function bindSecrets() {
    $('game-title').addEventListener('click', () => {
      G.bump('titleTaps');
      const t = $('game-title');
      if (UI.animOn) { t.classList.remove('tapped'); void t.offsetWidth; t.classList.add('tapped'); }
    });
    document.addEventListener('keydown', (e) => {
      if (isTyping(e.target) || e.key.length !== 1) return;
      typed = (typed + e.key.toLowerCase()).slice(-4);
      if (typed === 'okay' && !s().stats.saidOkay) { G.bump('saidOkay'); UI.toast('OKAY.', 'okay. okay. okay.', 'pale'); }
    });
    const cr = C.creator || {};
    if (cr.link) {
      const a = $('creator-link');
      a.href = cr.link;
      a.textContent = cr.name || cr.link;
      $('creator-line').hidden = false;
      a.addEventListener('click', () => G.bump('followed'));
    }
    // CHANGELOG: the newest version in full, the rest folded away.
    setText($('changelog-title'), T.changelogTitle);
    const cl = T.changelog || [];
    const verHtml = (e) => `<h3 class="cl-v">v${esc(e.v)}${e.date ? ` <span class="dim">\u00b7 ${esc(e.date)}</span>` : ''}</h3><ul class="cl-list">${e.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
    $('changelog').innerHTML = (cl[0] ? verHtml(cl[0]) : '') +
      (cl.length > 1 ? `<details class="cl-older"><summary>${esc(T.changelogOlder)}</summary>${cl.slice(1).map(verHtml).join('')}</details>` : '');
    const sp = C.support || {};
    if (sp.link) {
      [['support-link', 'support-line'], ['report-support-link', 'report-support']].forEach(([a, line]) => {
        $(a).href = sp.link;
        $(a).textContent = sp.name || sp.link;
        $(line).hidden = false;
      });
    }
  }

  /* =====================================================================
   *  THE LAST SHIP (FILE 06) — Case's resolve, your pressure, and which
   *  faces he sees through. Quick buttons to change face right here.
   * =================================================================== */
  let bossSig = null;
  function updateBoss() {
    const st = s(), b = st.boss;
    const on = G.bossActive();
    show($('boss-block'), on);
    if (!on) return;
    const ph = G.bossPhase(), tp = T.boss.phases[ph.id];
    setText($('boss-phase'), '\u00b7 ' + J.tpl(T.boss.phase, { n: b.phase + 1, of: C.boss.phases.length }));
    setText($('boss-name'), tp.name);
    setText($('boss-desc'), tp.desc);
    setText($('boss-resolve-label'), T.boss.resolve);
    const res = G.bossResolve(), left = Math.max(0, 1 - b.dmg / res);
    $('boss-fill').style.width = (left * 100).toFixed(1) + '%';
    setText($('boss-resolve-val'), Math.ceil(left * 100) + '%');
    setAttr($('boss-bar'), 'aria-valuenow', Math.ceil(left * 100));
    toggle($('boss-block'), 'phase-gun', ph.id === 'gun');
    const pr = G.bossPressure();
    const from = ['broods', 'hand', 'echoes'].filter((k) => ph[k] > 0).map((k) => T.boss.sources[k] + (ph[k] !== 1 ? ' \u00d7' + ph[k] : '')).join(' + ');
    setText($('boss-pressure'), pr > 0 ? J.tpl(T.boss.pressure, { p: fmtR(pr), from, t: J.fmtTime((res - b.dmg) / pr) }) : T.boss.pressureNone);

    const sig = [b.phase, b.seen, st.forms.worn.join(','), C.forms.list.filter((f) => G.formUnlocked(f)).length].join('|');
    if (sig === bossSig) return;
    bossSig = sig;
    const box = $('boss-forms');
    box.innerHTML = '';
    if (b.seen) {
      const worn = st.forms.worn.includes(b.seen);
      box.appendChild(el('div', 'boss-note boss-seen' + (worn ? ' on' : ''), `<strong>${esc(J.tpl(T.boss.seen, { name: T.forms[b.seen].name }))}</strong> <span>${esc(worn ? J.tpl(T.boss.seenHelp, { m: C.boss.seenMult }) : T.boss.seenOff)}</span>`));
    }
    const weakWorn = st.forms.worn.includes(ph.weak);
    box.appendChild(el('div', 'boss-note boss-weak' + (weakWorn ? ' on' : ''), `<strong>${esc(J.tpl(T.boss.weak, { name: T.forms[ph.weak].name }))}</strong> <span>${esc(J.tpl(T.boss.weakHelp, { m: C.boss.weakMult }))}</span>`));
    if (!st.forms.worn.length) box.appendChild(el('div', 'boss-note', esc(T.boss.noForm)));
    // quick face buttons
    const row = el('div', 'boss-faces');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Change face');
    C.forms.list.filter((f) => G.formUnlocked(f)).forEach((f) => {
      const worn = st.forms.worn.includes(f.id), seen = b.seen === f.id, weak = ph.weak === f.id;
      const fb = el('button', 'btn btn-small face-chip' + (seen ? ' seen' : '') + (weak ? ' weak' : ''),
        `<span class="form-swatch" style="background:${FORM_TINT[f.id]}"></span>${esc(T.forms[f.id].name)}${seen ? ' \u00b7 SEEN' : weak ? ' \u00b7 WEAK SPOT' : ''}`);
      fb.type = 'button';
      fb.setAttribute('aria-pressed', worn ? 'true' : 'false');
      fb.setAttribute('aria-label', `${T.forms[f.id].name}${seen ? ', Case sees through it' : ''}${weak ? ', Case is weak to it' : ''}. ${worn ? 'Worn, press to take off' : 'Press to wear'}.`);
      fb.addEventListener('click', () => { J.audio.unlock(); if (G.wearForm(f.id)) J.audio.play('blip'); });
      row.appendChild(fb);
    });
    box.appendChild(row);
  }

  /* ------------------------------------------------------- THE ENDING */
  function updateEnding() {
    const on = G.endingReady();
    show($('ending-block'), on);
    const box = $('ending-choices');
    if (!on) { if (box.childElementCount) box.innerHTML = ''; return; }
    if (box.childElementCount) return;
    setText($('ending-title'), T.boss.lastTitle);
    setText($('ending-text'), T.boss.lastText);
    ['take', 'free'].forEach((key) => {
      const t = T.boss[key];
      const b = el('button', 'buyable can ending-choice', `<span class="tx-label">${esc(t.label)}</span><span class="tx-effect">${esc(t.sub)}</span>`);
      b.type = 'button';
      b.setAttribute('aria-label', `${t.label}: ${t.sub}`);
      b.addEventListener('click', () => { J.audio.unlock(); G.chooseEnding(key); });
      box.appendChild(b);
    });
    if (UI.ready && UI.animOn) $('ending-block').classList.add('bounce-in');
  }

  /* =====================================================================
   *  KEYS (prestige) — fall again, Memories, recordings of earlier cycles
   * =================================================================== */
  let keysSig = null, recSig = null, repSig = null;
  function updateKeys() {
    if (UI.activeTab !== 'keys') return;
    const st = s(), meta = st.meta, P = C.prestige, K = T.keys;
    setText($('keys-cycle'), '\u00b7 ' + J.tpl(K.cycle, { v: meta.cycle }));
    setText($('keys-intro'), J.tpl(K.intro, { p: Math.round(P.keyBonus * 100) }));
    setText($('keys-have'), fmt(meta.keys));
    setText($('keys-have-label'), K.have);
    setText($('keys-total'), J.tpl(K.total, { p: fmt(Math.round(meta.keys * P.keyBonus * 100)), t: fmt(meta.keysTotal) }));
    setText($('fall-title'), K.fallTitle);
    setText($('fall-text'), K.fallText);
    const can = G.canFold(), gain = G.keysOnFold();
    setText($('fall-preview'), can ? J.tpl(K.preview, { n: fmt(gain) }) + ' \u00b7 ' + J.tpl(K.next, { s: fmt(G.nextKeyAt()) }) : K.fallLocked);
    $('btn-fall').disabled = !can;
    if (!can) $('fall-confirm').hidden = true;
    setText($('fall-confirm-text'), J.tpl(K.confirm, { n: fmt(gain) }));
    setText($('btn-fall-yes'), K.yes);
    setText($('btn-fall-no'), K.no);

    // Memories
    setText($('mem-intro'), K.memoriesIntro);
    setText($('mem-count'), '\u00b7 ' + meta.memories.length + ' / ' + C.memories.length);
    const msig = meta.memories.join(',') + '|' + meta.keys;
    if (msig !== keysSig) {
      keysSig = msig;
      const box = $('memories');
      box.innerHTML = '';
      C.memories.forEach((k) => {
        const t = T.memories[k.id], owned = meta.memories.includes(k.id), afford = !owned && meta.keys >= k.cost;
        const eff = G.describe(k.effects, t.effect);
        const b = el('button', 'buyable memory' + (owned ? ' owned' : '') + (afford ? ' can' : ''),
          `<span class="upgrade-name">${esc(t.name)}</span><span class="upgrade-effect">${esc(eff)}</span><span class="upgrade-desc">${esc(t.desc)}</span>` +
          `<span class="upgrade-cost"><span class="price">${owned ? esc(K.owned) : fmt(k.cost) + ' keys'}</span>${owned ? '' : '<span class="buy-tag">REMEMBER</span>'}</span>`);
        b.type = 'button';
        b.setAttribute('aria-label', `Memory: ${t.name}. ${eff}. ${owned ? 'Remembered.' : 'Costs ' + k.cost + ' keys' + (afford ? '.' : ', not enough keys yet.')}`);
        if (owned) b.disabled = true;
        b.addEventListener('click', () => {
          J.audio.unlock();
          if (G.buyMemory(k.id)) J.audio.play('research');
          else { J.audio.play('deny'); J.fx.shake(b); }
        });
        box.appendChild(b);
      });
      // More of the story is coming: a Memory nobody can buy yet.
      box.appendChild(el('div', 'memory memory-soon',
        `<span class="upgrade-name">${esc(K.soon.name)}</span><span class="upgrade-effect">${esc(K.soon.effect)}</span><span class="upgrade-desc">${esc(K.soon.desc)}</span>` +
        `<span class="upgrade-cost"><span class="price">${esc(K.soon.price)}</span></span>`));
    }

    // Reports of every finished version
    setText($('reports-title'), T.report.listTitle);
    setText($('reports-intro'), T.report.listIntro);
    const repSig2 = meta.reports.length + ':' + (meta.reports.length ? meta.reports[meta.reports.length - 1].keys : 0);
    if (repSig2 !== repSig) {
      repSig = repSig2;
      const box = $('reports');
      box.innerHTML = '';
      if (!meta.reports.length) box.appendChild(el('p', 'dim', esc(K.none)));
      meta.reports.slice().reverse().forEach((r) => {
        const row = el('div', 'recording-row', `<span class="rec-name">${esc(J.tpl(T.report.title, { v: r.v }))}</span><span class="dim">${esc(T.report.ending[r.ending] || '')} \u00b7 ${esc(J.fmtClock(r.total))}</span>`);
        const b = el('button', 'btn btn-small', esc(T.report.button));
        b.type = 'button';
        b.addEventListener('click', () => UI.openReport(r));
        row.appendChild(b);
        box.appendChild(row);
      });
    }

    // Recordings of earlier versions
    setText($('rec-intro'), K.recordingsIntro);
    const rsig = meta.recordings.map((r) => r.v).join(',');
    if (rsig !== recSig) {
      recSig = rsig;
      const box = $('recordings');
      box.innerHTML = '';
      if (!meta.recordings.length) box.appendChild(el('p', 'dim', esc(K.none)));
      meta.recordings.slice().reverse().forEach((r) => {
        const R = T.recording;
        const row = el('div', 'recording-row', `<span class="rec-name">${esc(J.tpl(R.oldName, { v: r.v, ending: R.endingName[r.ending] || '' }))}</span><span class="dim">${esc(J.fmtTime(r.time))} \u00b7 ${esc(G.voicesText(r.voices))}</span>`);
        const b = el('button', 'btn btn-small', '&#9654; ' + esc(K.play));
        b.type = 'button';
        b.addEventListener('click', () => UI.openBlackbox('v' + r.v));
        row.appendChild(b);
        box.appendChild(row);
      });
    }
  }

  function bindKeys() {
    $('btn-fall').addEventListener('click', () => {
      if (!G.canFold()) return;
      $('fall-confirm').hidden = false;
      $('btn-fall-no').focus();
    });
    $('btn-fall-no').addEventListener('click', () => { $('fall-confirm').hidden = true; $('btn-fall').focus(); });
    $('btn-fall-yes').addEventListener('click', () => {
      if (!G.canFold()) return;
      J.audio.unlock();
      cardQueue.length = 0; if (UI.cardOpen) closeCardNow();
      $('fall-confirm').hidden = true;
      if (BB.open) UI.closeBlackbox();
      G.fold();
      UI.fullRebuild();
      UI.showTab('hive');
      J.save.write();
      J.audio.play('fold');
    });
  }

  /* =====================================================================
   *  ARCHIVE (Records) — every story entry, grouped by FILE
   * =================================================================== */
  let archiveSig = -1;
  function updateArchive() {
    const arc = s().archive;
    if (arc.length === archiveSig) return;
    archiveSig = arc.length;
    setText($('archive-intro'), T.archive.intro);
    setText($('archive-count'), '· ' + arc.length + ' entries');
    const box = $('archive');
    const openFiles = new Set([...box.querySelectorAll('details[open]')].map((d) => d.dataset.f));
    const firstBuild = !box.children.length;
    box.innerHTML = '';
    const byFile = {};
    arc.forEach((e) => (byFile[e.f] = byFile[e.f] || []).push(e));
    Object.keys(byFile).map(Number).sort((a, b) => a - b).forEach((f) => {
      const d = el('details', 'archive-file');
      d.dataset.f = String(f);
      if (openFiles.has(String(f)) || (firstBuild && f === m().file)) d.open = true;
      const fl = T.files[f] || { label: 'FILE ?', name: '' };
      d.innerHTML = `<summary>${esc(fl.label)} · ${esc(fl.name)} <span class="dim">(${byFile[f].length})</span></summary>`;
      const list = el('div', 'archive-list');
      byFile[f].forEach((e) => list.appendChild(makeEntry(e, false).p));
      d.appendChild(list);
      box.appendChild(d);
    });
  }

  /* =====================================================================
   *  ACHIEVEMENT TOASTS — several at once become one toast
   * =================================================================== */
  const achQueue = [];
  let achTimer = null;
  function queueAchievementToast(id) {
    achQueue.push(id);
    clearTimeout(achTimer);
    achTimer = setTimeout(() => {
      const ids = achQueue.splice(0);
      const pct = Math.round(C.achievementBonus * 100);
      if (ids.length === 1) UI.toast('ACHIEVEMENT', T.achievements[ids[0]].name + ' · +' + pct + '% income');
      else {
        const names = ids.slice(0, 3).map((i) => T.achievements[i].name).join(' · ') + (ids.length > 3 ? ` · and ${ids.length - 3} more` : '');
        UI.toast(ids.length + ' ACHIEVEMENTS', names + ' · +' + pct * ids.length + '% income');
      }
      J.audio.play('achievement');
    }, 350);
  }

  /* =====================================================================
   *  MAIN UPDATE (called ~10x per second by main.js)
   * =================================================================== */
  UI.update = function (force) {
    if (!J.state) return;
    buildGens(); buildUpgrades(); buildProjects();
    updateLeft(); updateHeader();
    updateGens(); updateUpgrades(); updateProjects();
    updateLattice();
    updateFeatures();
    updateReveals();
    updateInfection();
    updateFinale();
    drainPhotos();
    updateTransmission();
    updateVoyage();
    updateCrew();
    updateConquest();
    updateForms();
    updateHands();
    updateBoss();
    updateEnding();
    updateBlackboxBlock();
    updateMap();
    updateKeys();
    hintAcc += C.time.uiMs;
    if (hintAcc >= 500) { hintAcc = 0; updateHint(); updateScreenDots(); }
    updatePale();
    tickerTick();
    recordsAcc += C.time.uiMs;
    if (force || recordsAcc >= 1000) {
      recordsAcc = 0;
      updateRecords(force);
      if (UI.activeTab === 'settings') updateLastSaved();
    }
  };

  /* =====================================================================
   *  THE GAME NOTICES YOU — the tab's title while you are away, a log line
   *  when you come back, and your own clock during the incident (FILE 03).
   *  Nothing leaves the browser. Can be turned off in Settings.
   * =================================================================== */
  const NOTICE = { title: document.title, timer: null, hiddenAt: 0 };
  const noticeOn = () => s().settings.notice !== false;

  /** The tab was hidden (main.js). */
  UI.onHidden = function () {
    NOTICE.hiddenAt = Date.now();
    clearTimeout(NOTICE.timer);
    if (!noticeOn()) return;
    const lines = T.notice.titles[m().file] || T.notice.titles[1];
    let i = Math.floor(Math.random() * lines.length);
    const next = () => {
      document.title = lines[i++ % lines.length];
      NOTICE.timer = setTimeout(next, C.notice.titleEvery * 1000);
    };
    NOTICE.timer = setTimeout(next, 1500);
  };

  /** The tab is back (main.js). */
  UI.onVisible = function () {
    clearTimeout(NOTICE.timer);
    document.title = NOTICE.title;
    if (!NOTICE.hiddenAt) return;
    const away = (Date.now() - NOTICE.hiddenAt) / 1000;
    NOTICE.hiddenAt = 0;
    if (noticeOn() && away >= C.notice.awayTab) logAway('tab', away);
  };

  /** A save was loaded: the game was closed since `savedAt` (main.js). */
  UI.onLoad = function (savedAt) {
    const away = savedAt ? (Date.now() - savedAt) / 1000 : 0;
    if (noticeOn() && away >= C.notice.awayClosed) logAway('closed', away);
  };

  function logAway(kind, sec) {
    G.log('away:' + kind + ':' + Math.round(sec));
    G.bump('cameBack');
  }

  /** The log heading for one step of THE LAST WORDS. */
  function finaleHead(id) {
    if (id === 'hands') return T.hands.title || 'HANDS';
    if (id === 'key') return 'MATEO';
    if (id === 'eye') return T.finale.eye;
    return T.generators[id] ? T.generators[id].plural.toUpperCase() : id;
  }

  /** 400 seconds -> "7 minutes" (words in content.js). */
  function awayWords(sec) {
    const U = T.notice.units;
    const say = (u, n) => (n === 1 ? U[u][0] : J.tpl(U[u][1], { n }));
    if (sec < 90 * 60) return say('minute', Math.max(1, Math.round(sec / 60)));
    if (sec < 36 * 3600) return say('hour', Math.round(sec / 3600));
    return say('day', Math.round(sec / 86400));
  }

  /** The hull is breached at 07:12 ship time: what time is it where you are? */
  function noteClock(id) {
    if (id !== 'p_vents' || !noticeOn()) return;
    const d = new Date();
    G.log('clock:' + d.getHours() + ':' + d.getMinutes());
  }

  /* =====================================================================
   *  RECOVERED LOG
   * =================================================================== */
  const typeQueue = [];

  function entryParts(k) {
    if (k.startsWith('proj:')) {
      const id = k.slice(5), t = T.projects[id] || {};
      return { head: { cls: 'lh-proj', text: '▶ ' + (t.name || id).toUpperCase() }, lines: t.story ? [].concat(t.story) : [] };
    }
    if (k.startsWith('tx:')) {
      const [, id, choice] = k.split(':'), t = T.transmissions[id];
      if (!t) return { lines: [] };
      return { head: { cls: 'lh-tx', text: '◈ TRANSMISSION · ' + t.from }, lines: [t.text, '> ' + t[choice].label, t[choice].reply] };
    }
    if (k.startsWith('conq:')) {
      const id = k.slice(5), t = T.conquest[id] || { name: id, story: '' };
      return { head: { cls: 'lh-conq', text: '● WORLD SUBJUGATED · ' + t.name.toUpperCase() }, lines: t.story ? [t.story] : [] };
    }
    if (k.startsWith('ach:')) {
      const id = k.slice(4), t = T.achievements[id] || {};
      return { head: { cls: 'lh-ach', text: '★ ACHIEVEMENT · ' + (t.name || id) }, sub: (t.desc || '') + ' +' + Math.round(C.achievementBonus * 100) + '% income.' };
    }
    if (k.startsWith('card:')) {
      const c = T.cards[k.slice(5)] || [''];
      const data = { v: s().meta.cycle, gain: fmt(s().meta.lastGain) };
      return { head: { cls: 'lh-card', text: '\u25a0 ' + J.tpl(c[0], data) }, lines: c.slice(1).map((l) => J.tpl(l, data)) };
    }
    if (k.startsWith('seen:')) {
      const f = T.forms[k.slice(5)];
      return { head: { cls: 'lh-seen', text: '\u25c6 ' + J.tpl(T.boss.seenLog, { name: f ? f.name : k.slice(5) }) }, sub: J.tpl(T.boss.seenLogSub, { m: C.boss.seenMult }) };
    }
    if (k.startsWith('res:')) {
      const id = k.slice(4), t = T.research[id] || {};
      return { head: { cls: 'lh-res', text: '◇ LATTICE · ' + (t.name || id) }, sub: G.res[id] ? G.describe(G.res[id].effects, t.effect) : '' };
    }
    if (k.startsWith('finale:')) {
      const id = k.slice(7);
      return { head: { cls: 'lh-finale', text: '\u25cb ' + finaleHead(id) }, lines: [T.finale.lines[id] || ''] };
    }
    if (k.startsWith('away:')) {
      const [, kind, secs] = k.split(':');
      const pool = T.notice[kind] || T.notice.tab, sec = Number(secs) || 0;
      return { head: { cls: 'lh-away', text: '\u25cc ' + T.notice.head }, lines: [J.tpl(pool[sec % pool.length], { d: awayWords(sec) })] };
    }
    if (k.startsWith('clock:')) {
      const [, h, mi] = k.split(':').map(Number);
      const d = new Date(); d.setHours(h, mi, 0, 0);
      const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase();
      const part = h < 5 || h >= 22 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'day' : 'evening';
      return { lines: [J.tpl(T.notice.clock, { time }) + ' ' + T.notice.clockParts[part]] };
    }
    const txt = T.story[k] || T.milestoneText[k];
    if (!txt) return { lines: [] };
    return { lines: Array.isArray(txt) ? txt : [txt] };
  }

  function lineClass(line) {
    if (line.startsWith('>')) return 'prompt';
    if (/^(CVR|\[ SCREAM)/.test(line) || / CVR /.test(line)) return 'cvr';
    if (/[A-Z]/.test(line) && !/[a-z]/.test(line)) return 'sys';
    return 'voice';
  }

  function plainText(parts) {
    return [parts.head && parts.head.text, ...(parts.lines || []), parts.sub].filter(Boolean).join(' ');
  }

  function makeEntry(entry, typed) {
    const parts = entryParts(entry.k);
    const p = el('p', 'log-entry');
    p.appendChild(el('span', 'log-time')).textContent = '[' + J.fmtClock(entry.t) + ']';
    if (parts.head) p.appendChild(el('span', 'log-head ' + parts.head.cls)).textContent = parts.head.text;
    const lineEls = [];
    (parts.lines || []).forEach((line) => {
      const sp = el('span', 'log-line ' + lineClass(line));
      sp.textContent = typed ? '' : line;
      p.appendChild(sp);
      lineEls.push({ sp, text: line });
    });
    if (parts.sub) p.appendChild(el('span', 'log-sub')).textContent = parts.sub;
    return { p, lineEls, plain: plainText(parts) };
  }

  function logBox() { return $('log'); }
  /** Newest entry on top (the default since v0.7) or the old chronological order. */
  function newestFirst() { return s().settings.logOrder !== 'old'; }
  /** The element that scrolls the log: the log itself on phones, else its column. */
  function logScroller() {
    const box = logBox();
    const oy = getComputedStyle(box).overflowY;
    return oy === 'auto' || oy === 'scroll' ? box : box.closest('.col');
  }
  function nearBottom() {
    const sc = logScroller();
    return sc.scrollHeight - sc.scrollTop - sc.clientHeight < 60;
  }
  function nearTop() { return logScroller().scrollTop < 40; }
  function scrollLog() { const sc = logScroller(); sc.scrollTop = newestFirst() ? 0 : sc.scrollHeight; }
  /** Run a change to the log without moving the text the player is reading. */
  function keepPlace(fn) {
    if (!newestFirst()) { const stick = nearBottom(); fn(); if (stick) scrollLog(); return; }
    const sc = logScroller();
    if (nearTop()) { fn(); return; }
    const before = sc.scrollHeight;
    fn();
    sc.scrollTop += sc.scrollHeight - before;
  }

  function dimOld() {
    const kids = logBox().children, nf = newestFirst();
    for (let i = 0; i < kids.length; i++) toggle(kids[i], 'old', nf ? i >= 6 : i < kids.length - 6);
  }

  let renderedOrder = null;
  function renderLogAll() {
    typeQueue.length = 0;
    const box = logBox();
    box.innerHTML = '';
    renderedOrder = newestFirst();
    const list = renderedOrder ? s().log.slice().reverse() : s().log;
    list.forEach((e) => box.appendChild(makeEntry(e, false).p));
    dimOld();
    requestAnimationFrame(scrollLog);
  }
  UI.renderLog = renderLogAll;

  function addLogEntry(entry) {
    const typed = UI.animOn && s().settings.typing && UI.ready;
    const made = makeEntry(entry, typed);
    const box = logBox(), nf = newestFirst();
    keepPlace(() => {
      if (nf) box.insertBefore(made.p, box.firstChild); else box.appendChild(made.p);
      while (box.children.length > C.logMax) box.removeChild(nf ? box.lastChild : box.firstChild);
      dimOld();
    });
    if (typed && made.lineEls.length) typeQueue.push({ lines: made.lineEls, li: 0, ci: 0 });
    if (UI.ready && UI.screen !== 'log') logUnread++;
    UI.announce(made.plain);
  }

  // Typewriter: runs every animation frame.
  let typeCarry = 0;
  const caret = el('span', 'caret');
  UI.frame = function (dt) {
    rollFrame(dt);
    bbFrame(dt);
    sleepFrame(dt);
    infectFrame(dt);
    if (!typeQueue.length) { if (caret.parentNode) caret.remove(); return; }
    if (UI.cardOpen) return; // wait until the caption card is closed
    // fall behind? finish everything except the newest entry instantly
    while (typeQueue.length > 2) keepPlace(() => finishTyping(typeQueue.shift()));
    const job = typeQueue[0];
    typeCarry += dt * 70; // characters per second
    let n = Math.floor(typeCarry);
    typeCarry -= n;
    if (n > 0) keepPlace(() => typeStep(job, n));
  };
  function typeStep(job, n) {
    while (n > 0 && job) {
      const L = job.lines[job.li];
      if (!L) break;
      const take = Math.min(n, L.text.length - job.ci);
      job.ci += take; n -= take;
      L.sp.textContent = L.text.slice(0, job.ci);
      L.sp.appendChild(caret);
      if (job.ci >= L.text.length) { job.li++; job.ci = 0; }
      if (job.li >= job.lines.length) { typeQueue.shift(); caret.remove(); break; }
    }
  }
  function finishTyping(job) {
    job.lines.forEach((L) => (L.sp.textContent = L.text));
  }

  UI.announce = function (text) {
    const live = $('sr-live');
    live.textContent = '';
    setTimeout(() => (live.textContent = text), 60);
  };

  /* =====================================================================
   *  TOASTS
   * =================================================================== */
  UI.toast = function (title, body, cls) {
    const box = $('toasts');
    const t = el('div', 'toast ' + (cls || ''), `<strong>${esc(title)}</strong>${esc(body)}`);
    box.appendChild(t);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => {
      t.classList.add('out');
      setTimeout(() => t.remove(), UI.animOn ? 420 : 0);
    }, 3600);
  };

  /* =====================================================================
   *  CAPTION CARDS
   * =================================================================== */
  const cardQueue = [];
  let cardReturnFocus = null;

  // The cold open ("tape") waits behind a PLAY button so its sounds can start.
  const CARD = { key: null, gate: false, timers: [] };
  const CVR_LINE = /^(\d\d:\d\d) ([A-Z ]+): (.*)$/;

  function bindCard() {
    $('card-continue').addEventListener('click', () => {
      if (CARD.gate) playTape();
      else UI.closeCard();
    });
    $('card-skip').addEventListener('click', () => UI.closeCard());
  }

  function cardLines(key) {
    const data = { v: s().meta.cycle, gain: fmt(s().meta.lastGain) };
    return T.cards[key].map((l) => J.tpl(l, data));
  }

  /** Put caption lines on the card, fading in one after another. Returns the time the last one lands. */
  function fillCardLines(lines, step) {
    const box = $('card-lines');
    box.innerHTML = '';
    lines.forEach((line, i) => {
      const cvr = line.match(CVR_LINE);
      let p;
      if (cvr) {
        p = el('p', 'cvr-row');
        p.innerHTML = `<span class="cvr-ts">${esc(cvr[1])}</span><span class="cvr-who">${esc(cvr[2])}</span><span class="cvr-text">${esc(cvr[3])}</span>`;
      } else {
        const up = /[A-Z]/.test(line) && !/[a-z]/.test(line);
        p = el('p', (up ? 'sys' : '') + (up && line.length <= 24 ? ' big' : ''));
        p.textContent = line;
      }
      p.style.animationDelay = (0.5 + i * step) + 's';
      box.appendChild(p);
    });
    return 0.5 + lines.length * step;
  }

  function showCard(key) {
    if (!T.cards[key]) return;
    const lines = cardLines(key);
    UI.cardOpen = true;
    CARD.key = key;
    const card = $('card');
    const tape = key === 'tape';
    toggle(card, 'card-tape', tape);
    setText($('card-title'), lines[0]);
    const ph = $('card-photo-slot');
    ph.innerHTML = '';
    const ev = T.cardImages && evById(T.cardImages[key]);
    if (ev) ph.innerHTML = `<figure class="card-photo"><img src="${esc(ev.img)}" alt="${esc(ev.caption)}"><figcaption>RECOVERED IMAGE \u00b7 ${esc(ev.title)}</figcaption></figure>`;
    const cont = $('card-continue');
    CARD.gate = tape;
    $('card-skip').hidden = !tape;
    $('card-share').hidden = !/^(file0[2-6]|epilogue)$/.test(key);
    if (tape) {
      // The gate: what this is, and a PLAY button.
      const G8 = T.tapeGate;
      fillCardLines(G8.sub, 0.6);
      setText(cont, G8.play);
      setText($('card-skip'), G8.skip);
      cont.style.animationDelay = '1.4s';
    } else {
      setText(cont, T.cardContinue);
      cont.style.animationDelay = fillCardLines(lines.slice(1), 1.0) - 1.0 + 's';
      $('card-share').style.animationDelay = cont.style.animationDelay;
      setText($('card-share'), T.share.button);
    }
    if (!cardReturnFocus) cardReturnFocus = document.activeElement;
    card.hidden = false;
    cont.focus({ preventScroll: true });
    if (!tape) J.audio.play(key === 'gun6' ? 'gun' : key === 'file02' || key === 'velaan' || key === 'endv1' || key === 'file06' || key === 'lastship' ? 'file' : 'card');
    UI.announce(tape ? [lines[0]].concat(T.tapeGate.sub).join('. ') : lines.join('. '));
  }

  /** The cold open: play the recording, line by line, with its sounds. */
  function playTape() {
    CARD.gate = false;
    J.audio.unlock();
    J.audio.play('tapeStart');
    const lines = cardLines('tape').slice(1);
    const step = 1.5;
    const end = fillCardLines(lines, step);
    J.audio.hiss(true);
    lines.forEach((line, i) => {
      const cvr = line.match(CVR_LINE);
      if (!cvr && !/^\[/.test(line)) return;                     // prose: silence
      const at = (0.5 + i * step) * 1000;
      CARD.timers.push(setTimeout(() => J.audio.line(cvr ? cvr[2] : '', cvr ? cvr[3] : line), at));
      if (cvr && /GUN!!/.test(cvr[3])) CARD.timers.push(setTimeout(() => J.audio.play('gun'), at + 1100));
    });
    $('card-skip').hidden = true;
    const cont = $('card-continue');
    setText(cont, T.cardContinue);
    cont.style.animation = 'none'; void cont.offsetWidth; cont.style.animation = '';
    cont.style.animationDelay = end + 's';
    UI.announce(lines.join('. '));
  }

  J.queueCard = function (key) {
    cardQueue.push(key);
    if (!UI.cardOpen) showCard(cardQueue.shift());
  };

  function closeCardNow() {
    $('card').hidden = true;
    UI.cardOpen = false;
    CARD.gate = false;
    CARD.timers.splice(0).forEach(clearTimeout);
    if (CARD.key === 'tape') J.audio.hiss(false);
  }

  UI.closeCard = function () {
    closeCardNow();
    if (cardQueue.length) { showCard(cardQueue.shift()); return; }
    if (UI.reportPending) { cardReturnFocus = null; UI.openReport(); return; }
    const f = cardReturnFocus;
    cardReturnFocus = null;
    if (f && f.focus && document.body.contains(f) && f !== document.body) f.focus({ preventScroll: true });
    else $('eye').focus({ preventScroll: true });
  };

  /* =====================================================================
   *  PALE SOULS
   * =================================================================== */
  UI.paleEl = null;

  function removePaleEl() {
    if (UI.paleEl) { UI.paleEl.remove(); UI.paleEl = null; }
  }

  function spawnPaleEl(p) {
    removePaleEl();
    const b = el('button', 'pale-soul', J.ICONS.pale + '<span class="pale-label" aria-hidden="true">[G]</span>');
    b.type = 'button';
    b.setAttribute('aria-label', 'Pale Soul. Press to catch it, or press G.');
    b.style.left = (p.x * 100).toFixed(1) + '%';
    b.style.top = (p.y * 100).toFixed(1) + '%';
    b.addEventListener('click', () => UI.catchPale());
    $('pale-layer').appendChild(b);
    UI.paleEl = b;
  }

  function updatePale() {
    const p = G.rt.pale;
    if (!p) { removePaleEl(); return; }
    if (!UI.paleEl) spawnPaleEl(p);
    // fade out during the last third of its life
    const a = Math.max(0.15, Math.min(1, (p.life / p.maxLife) * 3));
    UI.paleEl.style.opacity = a.toFixed(2);
  }

  UI.catchPale = function () {
    J.audio.unlock();
    if (G.rt.pale) G.catchPale(false);
  };

  function paleText(info) {
    const P = T.pale;
    if (info.type === 'glut') return J.tpl(P.glut, { n: fmt(info.n) });
    if (info.type === 'echo') return J.tpl(P.echo, { n: fmt(info.n) });
    if (info.type === 'frenzy') return J.tpl(P.frenzy, { m: info.mult, s: Math.round(info.seconds) });
    return J.tpl(P.gorge, { m: info.mult, s: Math.round(info.seconds) });
  }

  /* =====================================================================
   *  NEWS TICKER
   * =================================================================== */
  const ticker = { bag: [], sig: '', last: '', lastSwap: 0, started: false };

  function tickerPools() {
    return T.ticker.filter((p) => G.met(p.when) && !(p.until && G.met(p.until)));
  }

  function tickerNext() {
    const textEl = $('ticker-text');
    const track = textEl.parentElement;
    ticker.started = true;
    const pools = tickerPools();
    const sig = pools.map((p) => T.ticker.indexOf(p)).join(',');
    if (sig !== ticker.sig) { ticker.sig = sig; ticker.bag = []; }
    let text, glitch = false;
    const glitches = T.tickerGlitch[m().file];
    if (document.documentElement.classList.contains('quiet')) { text = T.infect.noSignal; glitch = true; }
    else if (glitches && Math.random() < 0.06) { text = glitches[Math.floor(Math.random() * glitches.length)]; glitch = true; }
    else {
      if (!ticker.bag.length) {
        ticker.bag = pools.flatMap((p) => p.lines).sort(() => Math.random() - 0.5);
        if (ticker.bag.length > 1 && ticker.bag[ticker.bag.length - 1] === ticker.last) ticker.bag.unshift(ticker.bag.pop());
      }
      text = ticker.bag.pop() || '';
    }
    ticker.last = text;
    textEl.textContent = text;
    toggle(textEl, 'glitch', glitch);
    textEl.classList.remove('scroll', 'static');
    void textEl.offsetWidth;
    ticker.lastSwap = performance.now();
    if (UI.animOn) {
      const tw = textEl.offsetWidth, cw = track.clientWidth;
      textEl.style.setProperty('--from', cw + 'px');
      textEl.style.setProperty('--to', -tw + 'px');
      textEl.style.animationDuration = ((cw + tw) / 75).toFixed(2) + 's';
      textEl.classList.add('scroll');
    } else {
      textEl.style.animationDuration = '';
      textEl.classList.add('static');
    }
  }

  function tickerTick() {
    if ($('ticker').hidden) return;
    if (!ticker.started) { tickerNext(); return; }
    // static mode (animations off): swap every 9 seconds
    const textEl = $('ticker-text');
    if (textEl.classList.contains('static') && performance.now() - ticker.lastSwap > 9000) tickerNext();
    // safety: if a scroll somehow stalled, move on
    if (textEl.classList.contains('scroll') && performance.now() - ticker.lastSwap > 120000) tickerNext();
  }

  /* =====================================================================
   *  SETTINGS
   * =================================================================== */
  function animationsWanted() {
    const pref = s().settings.animations;
    if (pref === true || pref === false) return pref;
    return !(reducedMotionQuery && reducedMotionQuery.matches);
  }

  UI.applySettings = function () {
    const st = s().settings;
    const root = document.documentElement;
    J.numberMode = st.numberMode;
    const anim = animationsWanted();
    const changed = anim !== UI.animOn;
    UI.animOn = anim;
    J.fx.enabled = anim;
    toggle(root, 'no-anim', !anim);
    toggle(root, 'anim', anim);
    toggle(root, 'no-crt', !st.screenFx);
    root.dataset.size = st.textSize;
    J.audio.setEnabled(st.sound);
    J.audio.setVolume(st.volume);
    J.audio.music.setOn(st.music);
    J.audio.music.setVolume(st.musicVolume);
    if (!anim) J.fx.clear();
    if (renderedOrder !== null && renderedOrder !== newestFirst()) renderLogAll();
    if (changed && ticker.started) tickerNext();
    UI.syncBuyAmount();
    updateSettingsControls();
  };

  function updateSettingsControls() {
    const st = s().settings;
    const pressSeg = (id, val) => document.querySelectorAll('#' + id + ' button').forEach((b) => setAttr(b, 'aria-pressed', b.dataset.val === String(val) ? 'true' : 'false'));
    pressSeg('set-numfmt', st.numberMode);
    pressSeg('set-size', st.textSize);
    pressSeg('set-cards', st.cards || 'new');
    pressSeg('set-log', st.logOrder === 'old' ? 'old' : 'new');
    setAttr($('set-anim'), 'aria-pressed', animationsWanted() ? 'true' : 'false');
    setAttr($('set-crt'), 'aria-pressed', st.screenFx ? 'true' : 'false');
    setAttr($('set-typing'), 'aria-pressed', st.typing ? 'true' : 'false');
    setAttr($('set-notice'), 'aria-pressed', st.notice ? 'true' : 'false');
    setAttr($('set-sound'), 'aria-pressed', st.sound ? 'true' : 'false');
    $('set-volume').value = Math.round(st.volume * 100);
    setText($('volume-val'), Math.round(st.volume * 100) + '%');
    setAttr($('set-music'), 'aria-pressed', st.music ? 'true' : 'false');
    $('set-music-volume').value = Math.round(st.musicVolume * 100);
    setText($('music-volume-val'), Math.round(st.musicVolume * 100) + '%');
    setText($('numfmt-preview'), '— e.g. ' + [123456, 4.56e15, 7.89e40].map((n) => J.fmt(n)).join(' · '));
    const rm = reducedMotionQuery && reducedMotionQuery.matches;
    setText($('rm-note'), rm ? 'Your system asks for reduced motion, so this starts off.' : '');
  }

  function updateLastSaved() {
    const t = J.save.lastSaved;
    setText($('last-saved'), t ? 'Last saved ' + J.fmtTime((Date.now() - t) / 1000) + ' ago.' : '');
  }

  function bindSettings() {
    const seg = (id, key) => $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      s().settings[key] = b.dataset.val;
      UI.applySettings();
    });
    seg('set-numfmt', 'numberMode');
    seg('set-size', 'textSize');
    seg('set-cards', 'cards');
    seg('set-log', 'logOrder');
    $('set-anim').addEventListener('click', () => { s().settings.animations = !animationsWanted(); UI.applySettings(); });
    $('set-crt').addEventListener('click', () => { s().settings.screenFx = !s().settings.screenFx; UI.applySettings(); });
    $('set-typing').addEventListener('click', () => { s().settings.typing = !s().settings.typing; UI.applySettings(); });
    $('set-notice').addEventListener('click', () => { s().settings.notice = !s().settings.notice; UI.applySettings(); });
    $('set-sound').addEventListener('click', () => {
      s().settings.sound = !s().settings.sound;
      UI.applySettings();
      J.audio.unlock(); J.audio.play('buy');
    });
    $('set-volume').addEventListener('input', (e) => {
      s().settings.volume = Number(e.target.value) / 100;
      J.audio.setVolume(s().settings.volume);
      setText($('volume-val'), e.target.value + '%');
    });
    $('set-volume').addEventListener('change', () => { J.audio.unlock(); J.audio.play('harvest'); });
    $('set-music').addEventListener('click', () => { J.audio.unlock(); s().settings.music = !s().settings.music; UI.applySettings(); });
    $('set-music-volume').addEventListener('input', (e) => {
      s().settings.musicVolume = Number(e.target.value) / 100;
      J.audio.music.setVolume(s().settings.musicVolume);
      setText($('music-volume-val'), e.target.value + '%');
    });

    // --- save / export / import / reset
    $('btn-save').addEventListener('click', () => {
      const ok = J.save.write();
      UI.toast('SAVE', ok ? 'Saved.' : 'Could not save (is browser storage blocked?)', ok ? '' : 'pale');
      updateLastSaved();
    });
    $('btn-export').addEventListener('click', () => {
      $('export-area').hidden = false;
      const ta = $('export-code');
      ta.value = J.save.exportCode();
      ta.focus(); ta.select();
      setText($('copy-msg'), '');
    });
    $('btn-copy').addEventListener('click', async () => {
      const ta = $('export-code');
      try {
        await navigator.clipboard.writeText(ta.value);
        setText($('copy-msg'), 'Copied.');
      } catch (e) {
        ta.focus(); ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e2) { /* ignore */ }
        setText($('copy-msg'), ok ? 'Copied.' : 'Select the text and copy it with Ctrl+C.');
      }
    });
    let pendingImport = null;
    const importMsg = (text, err) => { setText($('import-msg'), text); toggle($('import-msg'), 'err', !!err); };
    $('btn-import').addEventListener('click', () => {
      try {
        pendingImport = J.save.parseCode($('import-code').value);
        $('import-confirm').hidden = false;
        importMsg('');
        $('btn-import-no').focus();
      } catch (e) {
        pendingImport = null;
        $('import-confirm').hidden = true;
        importMsg(e.message, true);
      }
    });
    $('btn-import-no').addEventListener('click', () => { pendingImport = null; $('import-confirm').hidden = true; importMsg('Cancelled.'); });
    $('btn-import-yes').addEventListener('click', () => {
      if (!pendingImport) return;
      cardQueue.length = 0; if (UI.cardOpen) closeCardNow();
      G.init(pendingImport);
      pendingImport = null;
      $('import-confirm').hidden = true;
      $('import-code').value = '';
      UI.fullRebuild();
      J.save.write();
      UI.showTab('settings');
      importMsg('Save loaded.');
    });
    $('btn-reset').addEventListener('click', () => { $('reset-confirm').hidden = false; $('btn-reset-no').focus(); });
    $('btn-reset-no').addEventListener('click', () => { $('reset-confirm').hidden = true; $('btn-reset').focus(); });
    $('btn-reset-yes').addEventListener('click', () => {
      const keep = Object.assign({}, s().settings); // keep your settings
      cardQueue.length = 0; if (UI.cardOpen) closeCardNow();
      J.save.clear();
      G.init(J.newState());
      J.state.settings = Object.assign(J.state.settings, keep);
      $('reset-confirm').hidden = true;
      UI.fullRebuild();
      UI.showTab('hive');
      G.beginStory();
      J.save.write();
    });
  }

  /* =====================================================================
   *  EYE TRACKING & BLINKING (purely cosmetic)
   * =================================================================== */
  function bindEyeTracking() {
    let mx = 0, my = 0, pending = false;
    window.addEventListener('pointermove', (e) => {
      mx = e.clientX; my = e.clientY;
      if (pending || !UI.animOn) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        const iris = document.querySelector('.eye-iris');
        if (!iris) return;
        const c = eyeCentre();
        const dx = mx - c.x, dy = my - c.y;
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(d / 25, 16) / d;
        iris.style.transform = `translate(${(dx * k).toFixed(1)}px, ${(dy * k * 0.7).toFixed(1)}px)`;
      });
    }, { passive: true });

    (function blinkLoop() {
      setTimeout(() => {
        if (UI.animOn && !document.hidden) {
          const eye = $('eye');
          eye.classList.add('blink');
          setTimeout(() => eye.classList.remove('blink'), 240);
        }
        blinkLoop();
      }, 5000 + Math.random() * 9000);
    })();
  }

  /* =====================================================================
   *  KEYBOARD
   * =================================================================== */
  function isTyping(t) {
    const tag = (t && t.tagName ? t.tagName : '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable);
  }

  function bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      // (Escape and modifier keys don't count as a user gesture for audio.)
      if (!['Escape', 'Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) J.audio.unlock();
      if (SL.open) {
        if (e.key === 'Escape' || e.key === 'Enter' || e.code === 'Space') { e.preventDefault(); if (!e.repeat) endSleep(); }
        return;
      }
      if (PH.open || REP.open) {
        if (e.key === 'Escape') { e.preventDefault(); if (PH.open) UI.closePhoto(); else UI.closeReport(); }
        return;
      }
      if (BB.open) {
        if (e.key === 'Escape') { e.preventDefault(); UI.closeBlackbox(); }
        else if (e.code === 'Space' && !e.repeat) { e.preventDefault(); bbToggle(); }
        return;
      }
      if (UI.latticeMax && e.key === 'Escape' && !UI.cardOpen) { e.preventDefault(); setLatticeMax(false); return; }
      if (UI.cardOpen) {
        if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (!e.repeat) UI.closeCard();
        }
        return;
      }
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      // Holding a key never auto-clicks.
      if (e.key === 'Enter' && e.repeat) { e.preventDefault(); return; }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) UI.harvest();
        return;
      }
      const dm = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
      if (dm) {
        if (e.repeat) return;
        const idx = dm[1] === '0' ? 9 : Number(dm[1]) - 1;
        const g = UI.visibleGens()[idx];
        if (g) { e.preventDefault(); UI.buyGen(g.id, e.shiftKey ? 'max' : undefined); }
        return;
      }
      if (e.repeat) return;
      switch (e.key.toLowerCase()) {
        case 'b': UI.cycleBuyAmount(); break;
        case 'a': if (G.handsOpen()) UI.growHand(); else return; break;
        case 'z': if (m().unlocks.voyage && m().file === 2) UI.sleep(); else return; break;
        case 'g': UI.catchPale(); break;
        case 'w': if (m().file >= 4) UI.conquer(); else return; break;
        case 'h': UI.goTab('hive'); break;
        case 'l': UI.goTab('lattice'); break;
        case 'k': UI.goTab('keys'); break;
        case 'm': UI.goTab('map'); break;
        case 'r': UI.goTab('records'); break;
        case 's': UI.goTab('settings'); break;
        default: return;
      }
      e.preventDefault();
    });
    // Stop SPACE from also "pressing" whichever button has focus.
    document.addEventListener('keyup', (e) => {
      if (e.code === 'Space' && !isTyping(e.target)) e.preventDefault();
    });
  }

  /* =====================================================================
   *  GAME EVENTS -> SCREEN
   * =================================================================== */
  function bindGameEvents() {
    J.on('story', (entry) => addLogEntry(entry));
    J.on('card', (key) => J.queueCard(key));

    J.on('achievement', (id) => {
      queueAchievementToast(id);
      updateRecords(true);
    });
    J.on('forms', () => { formsSig = null; bossSig = null; });
    J.on('boss-phase', (n) => { bossSig = null; formsSig = null; mapSig = null; J.audio.play(n === 0 ? 'phase' : C.boss.phases[n].id === 'gun' ? 'gun' : 'phase'); if (UI.animOn) J.fx.flash(true); });
    J.on('boss-seen', (id) => UI.toast('CASE SEES THROUGH YOU', T.forms[id].name + ' \u00b7 wear another face', 'pale'));
    J.on('boss-done', () => { bossSig = null; formsSig = null; J.audio.play('file'); });
    J.on('ending', () => {
      keysSig = null; recSig = null; repSig = null; mapSig = null; updateRecords(true);
      // the report opens once the ending's cards are closed (or now, with cards off)
      UI.reportPending = true;
      if (!UI.cardOpen) setTimeout(() => { if (UI.reportPending && !UI.cardOpen) UI.openReport(); }, 50);
    });
    J.on('memory', () => { keysSig = null; });
    J.on('hand-harvest', (h) => pokeHand(h.i));
    J.on('sleep-start', (e) => openSleep(e.from, e.to));
    J.on('voyage-arrived', () => { UI.toast('ODYSSEY 9', 'has arrived at Jupiter'); J.audio.play('tx'); });

    J.on('project-done', (id) => { projSig = '?'; noteClock(id); powerFailure(id); });
    J.on('file-change', () => { J.fx.flash(true); });
    J.on('research-bought', () => updateLattice());

    J.on('hunger-full', () => { if (UI.animOn) J.fx.shake($('hunger-meter')); });

    J.on('pale-spawn', (p) => {
      spawnPaleEl(p);
      J.audio.play('paleSpawn');
      UI.announce(T.pale.spawn);
    });
    J.on('pale-caught', (info) => {
      let x = info.x * window.innerWidth, y = info.y * window.innerHeight;
      if (UI.paleEl) { const r = UI.paleEl.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
      removePaleEl();
      const text = paleText(info);
      J.fx.paleBurst(x, y);
      J.fx.floater(x, y - 30, text.split(' — ')[0], 'pale');
      UI.toast('PALE SOUL', text + (info.auto ? ' ' + T.pale.auto : ''), 'pale');
      J.audio.play('paleCatch');
      UI.announce('Pale Soul caught. ' + text);
    });
    J.on('pale-expire', () => removePaleEl());

    J.on('reveal', ({ kind, id }) => {
      if (kind === 'evidence' && UI.ready) {
        const e = evById(id);
        UI.toast(T.evidenceNew, e.title + ' \u00b7 Records \u203a Evidence', 'pale');
        evSig = null;
        // A photo no story card shows opens once, as soon as it is recovered.
        if (s().settings.cards !== 'never' && !Object.values(T.cardImages || {}).includes(id)) photoQueue.push(id);
        return;
      }
      if (kind !== 'transmission' || !UI.ready) return;
      J.audio.play('tx');
      const t = T.transmissions[id];
      UI.toast('INCOMING TRANSMISSION', t.from, 'pale');
      UI.announce('Incoming transmission from ' + t.from + '. ' + t.text);
    });
    J.on('conquest', (id) => {
      UI.toast('WORLD SUBJUGATED', T.conquest[id].name + ' · +1 world');
      updateRecords(true);
    });
  }
})();
