/* ============================================================================
 *  DEBUG PANEL  (js/debug.js)
 * ============================================================================
 *  Only appears when the page address ends with ?debug  (e.g. index.html?debug)
 *  Lets you check pacing and test things without playing for hours:
 *    - speed up time (x10, x100, x1000)
 *    - skip ahead by a few minutes of production
 *    - give souls / echoes / keys, spawn a Pale Soul, end a phase of the last fight
 *    - make a label glitch now (FILE 03 onward)
 *  Saves made while debugging are normal saves. Export first if you care.
 * ========================================================================== */

window.J = window.J || {};

(function () {
  const D = (J.debug = { speed: 1, enabled: false });

  D.init = function () {
    const q = location.search + location.hash;
    if (!/debug/i.test(q)) return;
    D.enabled = true;
    const box = document.getElementById('debug');
    box.hidden = false;
    box.innerHTML = `
      <h3>DEBUG</h3>
      <div>speed:
        <button data-speed="1" aria-pressed="true">x1</button><button data-speed="10">x10</button><button data-speed="100">x100</button><button data-speed="1000">x1000</button>
      </div>
      <div>
        <button data-act="skip1">+1 min</button><button data-act="skip10">+10 min</button>
        <button data-act="souls">souls x10</button><button data-act="echoes">+1k echoes</button>
        <button data-act="pale">pale soul</button><button data-act="phase">end fight phase</button>
        <button data-act="keys">+50 keys</button><button data-act="glitch">glitch</button><button data-act="hide">hide</button>
      </div>
      <pre id="debug-info"></pre>`;
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.speed) {
        D.speed = Number(b.dataset.speed);
        box.querySelectorAll('[data-speed]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      }
      const s = J.state, G = J.game;
      switch (b.dataset.act) {
        case 'skip1': G.tick(60); break;
        case 'skip10': for (let i = 0; i < 10; i++) G.tick(60); break;
        case 'souls': G.gain(s.souls * 9 + 1000); break;
        case 'echoes': G.gainEchoes(1000); break;
        case 'pale': if (!G.rt.pale) G.spawnPale(); break;
        case 'phase': if (G.bossActive()) { s.boss.dmg = G.bossResolve() * (1 - 1e-10); G.tick(0.1); } break;
        case 'keys': s.meta.keys += 50; s.meta.keysTotal += 50; G.recalc(); break;
        case 'glitch': J.ui.glitchSoon(); break;   // FILE 03+, with Animations and Screen effects on
        case 'hide': box.hidden = true; break;
      }
    });
    setInterval(() => {
      const m = J.mods, G = J.game;
      document.getElementById('debug-info').textContent =
        `file ${m.file}  sps ${J.fmtRate(G.sps())}  eps ${J.fmtRate(G.eps())}\n` +
        `global x${m.global.toFixed(2)}  bonus x${m.bonusMult.toFixed(2)}  allGen x${m.allGen.toFixed(2)}\n` +
        `click x${m.click}  clickSps ${(m.clickSps * 100).toFixed(1)}%  crit ${(m.critChance * 100).toFixed(0)}% x${m.critMult}\n` +
        `hunger ${G.rt.hunger.toFixed(2)}/${m.hungerMax}  still ${G.rt.still.toFixed(2)}\n` +
        `pale in ${Math.max(0, J.state.pale.timer).toFixed(0)}s  buffs ${J.state.buffs.map((b) => b.type + ':' + b.remaining.toFixed(0)).join(' ')}`;
    }, 500);
  };
})();
