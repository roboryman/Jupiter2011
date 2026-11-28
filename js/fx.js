/* ============================================================================
 *  VISUAL EFFECTS  (js/fx.js)
 * ============================================================================
 *  Particles and floating "+1" numbers are drawn on one full-screen canvas
 *  (#fx-canvas) that ignores the mouse. Everything here is skipped when
 *  animations are off (Settings) or the system asks for reduced motion.
 *
 *  J.fx.burst(x, y, crit)     red key-shaped particles at a screen point
 *  J.fx.floater(x, y, text, kind)   floating text ("+12", "CRITICAL")
 *  J.fx.flash(strong)         one soft full-screen flash (never strobes)
 *  J.fx.shake(element)        brief shake of one element
 * ========================================================================== */

window.J = window.J || {};

(function () {
  const F = (J.fx = {});
  F.enabled = true;

  // Tunables for the look of effects (not game balance).
  const LOOK = {
    particlesPerClick: 7,
    particlesPerCrit: 22,
    maxParticles: 260,
    maxFloaters: 40,
    gravity: 380,           // px/s^2
    floaterRise: 70,        // px/s
    floaterLife: 1.1,       // s
  };

  let canvas, ctx, dpr = 1, w = 0, h = 0;
  const parts = [];
  const floaters = [];
  let colors = { kies: '#ff3b2f', text: '#ece7da', pale: '#d6ecff', amber: '#ffb547' };

  F.init = function () {
    canvas = document.getElementById('fx-canvas');
    ctx = canvas.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    // read the theme colours from CSS so the canvas matches
    const cs = getComputedStyle(document.documentElement);
    const read = (v, d) => (cs.getPropertyValue(v) || '').trim() || d;
    colors = {
      kies: read('--kies', colors.kies), text: read('--text', colors.text),
      pale: read('--pale', colors.pale), amber: read('--amber', colors.amber),
    };
  };

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  F.burst = function (x, y, crit) {
    if (!F.enabled) return;
    const n = crit ? LOOK.particlesPerCrit : LOOK.particlesPerClick;
    for (let i = 0; i < n; i++) {
      if (parts.length >= LOOK.maxParticles) parts.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = (crit ? 180 : 110) + Math.random() * (crit ? 320 : 170);
      parts.push({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
        life: 0, max: 0.6 + Math.random() * 0.7,
        size: (crit ? 5 : 3.5) + Math.random() * 3,
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 12,
        key: Math.random() < (crit ? 0.6 : 0.35),   // some are little keys, the rest are specks
        color: Math.random() < 0.15 ? colors.text : colors.kies,
      });
    }
  };

  F.paleBurst = function (x, y) {
    if (!F.enabled) return;
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 220;
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0, max: 0.8 + Math.random() * 0.8,
        size: 2 + Math.random() * 3, rot: 0, vr: 0, key: false, color: colors.pale, float: true });
    }
  };

  F.floater = function (x, y, text, kind) {
    if (!F.enabled) return;
    if (floaters.length >= LOOK.maxFloaters) floaters.shift();
    floaters.push({ x: x + (Math.random() - 0.5) * 40, y, text, kind: kind || 'normal', life: 0 });
  };

  F.flash = function (strong) {
    if (!F.enabled) return;
    const el = document.getElementById('flash');
    el.classList.remove('on', 'strong');
    void el.offsetWidth; // restart the CSS animation
    el.classList.add('on');
    if (strong) el.classList.add('strong');
  };

  F.shake = function (el) {
    if (!F.enabled || !el) return;
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  };

  function drawKey(p, a) {
    // a tiny key: ring + shaft + two teeth
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = a;
    ctx.strokeStyle = p.color;
    ctx.fillStyle = p.color;
    ctx.lineWidth = Math.max(1.2, p.size * 0.35);
    const s = p.size;
    ctx.beginPath(); ctx.arc(-s, 0, s * 0.7, 0, Math.PI * 2); ctx.stroke();
    ctx.fillRect(-s * 0.3, -ctx.lineWidth / 2, s * 2.2, ctx.lineWidth);
    ctx.fillRect(s * 1.3, 0, ctx.lineWidth, s * 0.8);
    ctx.fillRect(s * 1.8, 0, ctx.lineWidth, s * 0.6);
    ctx.restore();
  }

  /** Called every animation frame by main.js with elapsed seconds. */
  F.frame = function (dt) {
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    if (!parts.length && !floaters.length) return;
    dt = Math.min(dt, 0.05);

    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      p.vy += (p.float ? -40 : LOOK.gravity) * dt;
      p.vx *= 0.985; p.vy *= 0.985;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const a = 1 - p.life / p.max;
      if (p.key) drawKey(p, a);
      else {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size * 0.7, p.size * 0.7);
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.life += dt;
      if (f.life >= LOOK.floaterLife) { floaters.splice(i, 1); continue; }
      const t = f.life / LOOK.floaterLife;
      const y = f.y - LOOK.floaterRise * f.life * (f.kind === 'crit' ? 1.3 : 1);
      ctx.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      if (f.kind === 'crit') {
        ctx.font = '700 22px Silkscreen, monospace';
        ctx.fillStyle = colors.kies;
      } else if (f.kind === 'pale') {
        ctx.font = '700 18px Silkscreen, monospace';
        ctx.fillStyle = colors.pale;
      } else {
        ctx.font = '700 16px "IBM Plex Mono", monospace';
        ctx.fillStyle = colors.text;
      }
      ctx.fillText(f.text, f.x, y);
    }
    ctx.globalAlpha = 1;
  };

  F.clear = function () { parts.length = 0; floaters.length = 0; if (ctx) ctx.clearRect(0, 0, w, h); };
})();
