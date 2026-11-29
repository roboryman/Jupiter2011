/* ============================================================================
 *  SHARE CARD  (js/share.js)
 * ============================================================================
 *  Draws a "recovered file" picture of your game (FILE reached, time, a line
 *  from the story, the address) and hands it to the phone's share sheet, or
 *  downloads it where sharing pictures isn't supported.
 *
 *  Everything is drawn on a canvas in one go (no waiting), because phones
 *  only allow the share sheet straight after a tap.
 *
 *  J.share.draw(canvas, info, layout)   layout: 'story' (1080x1920, default),
 *                                       'link' (1200x630, the link preview) or
 *                                       'icon' (180x180, the home-screen icon)
 *  J.share.open(info)                   info: { file, time, version, ending }
 *  The words are in content.js (TEXT.share); the address and handle in config.js.
 * ========================================================================== */

window.J = window.J || {};

(function () {
  const SH = (J.share = {});
  const COL = { bg: '#060608', text: '#ece7da', dim: '#a39f93', faint: '#6c6a63', kies: '#ff3b2f', white: '#cfc8b6', iris: '#1a0a09' };
  const HEAD = 'Silkscreen, "Courier New", monospace';
  const BODY = '"IBM Plex Mono", Menlo, Consolas, monospace';

  function font(ctx, size, head, weight) {
    ctx.font = `${weight || 700} ${size}px ${head ? HEAD : BODY}`;
  }
  function spacing(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = px + 'px'; }

  /** Write text centred at x, shrinking the font until it fits maxW. */
  function fitText(ctx, text, x, y, size, maxW, head, color) {
    let s = size;
    font(ctx, s, head);
    while (ctx.measureText(text).width > maxW && s > 12) { s -= 2; font(ctx, s, head); }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    return s;
  }

  /** Word-wrap text centred at x; returns the y after the last line. */
  function wrapText(ctx, text, x, y, maxW, lineH, color) {
    ctx.fillStyle = color;
    const words = text.split(' ');
    let line = '';
    const lines = [];
    words.forEach((w) => {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    });
    if (line) lines.push(line);
    lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
    return y + lines.length * lineH;
  }

  /** The title with the VHS colour fringe. */
  function vhsTitle(ctx, text, x, y, size, maxW) {
    font(ctx, size, true);
    spacing(ctx, size * 0.06);
    while (maxW && ctx.measureText(text).width > maxW && size > 12) { size -= 2; font(ctx, size, true); spacing(ctx, size * 0.06); }
    ctx.fillStyle = 'rgba(255, 59, 47, 0.8)'; ctx.fillText(text, x + size * 0.04, y);
    ctx.fillStyle = 'rgba(120, 220, 255, 0.45)'; ctx.fillText(text, x - size * 0.04, y);
    ctx.fillStyle = COL.text; ctx.fillText(text, x, y);
    spacing(ctx, 0);
  }

  /** The keyhole eye. (cx, cy) centre, w width. */
  function drawEye(ctx, cx, cy, w) {
    const h = w * 0.42;
    ctx.save();
    // glow
    const g = ctx.createRadialGradient(cx, cy, w * 0.05, cx, cy, w * 0.75);
    g.addColorStop(0, 'rgba(255, 59, 47, 0.28)'); g.addColorStop(1, 'rgba(255, 59, 47, 0)');
    ctx.fillStyle = g; ctx.fillRect(cx - w, cy - w, w * 2, w * 2);
    // lashes
    ctx.strokeStyle = COL.text; ctx.lineWidth = w * 0.012; ctx.lineCap = 'round';
    [0.14, 0.28, 0.43, 0.57, 0.72, 0.86].forEach((t) => {
      const x = cx - w / 2 + t * w;
      const y = cy - 2 * (1 - t) * t * h * 2 * 0.98;
      const ang = (t - 0.5) * 1.1;
      const L = w * (t > 0.3 && t < 0.7 ? 0.075 : 0.06);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(ang) * L, y - Math.cos(ang) * L); ctx.stroke();
    });
    // the white of the eye
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, cy);
    ctx.quadraticCurveTo(cx, cy - h * 2, cx + w / 2, cy);
    ctx.quadraticCurveTo(cx, cy + h * 2, cx - w / 2, cy);
    ctx.closePath();
    ctx.fillStyle = COL.white; ctx.fill();
    ctx.lineWidth = w * 0.008; ctx.strokeStyle = COL.text; ctx.stroke();
    ctx.clip();
    // iris
    const r = w * 0.22;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = COL.iris; ctx.fill();
    ctx.strokeStyle = 'rgba(255, 59, 47, 0.75)'; ctx.lineWidth = w * 0.005;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5);
      ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = COL.kies; ctx.lineWidth = w * 0.01; ctx.stroke();
    // keyhole pupil
    const kr = r * 0.26;
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.22, kr, Math.PI * 0.72, Math.PI * 2.28);
    ctx.lineTo(cx + kr * 0.7, cy + r * 0.6);
    ctx.lineTo(cx - kr * 0.7, cy + r * 0.6);
    ctx.closePath();
    ctx.shadowColor = COL.kies; ctx.shadowBlur = w * 0.04;
    ctx.fillStyle = COL.bg; ctx.fill();
    ctx.lineWidth = w * 0.01; ctx.strokeStyle = COL.kies; ctx.stroke();
    ctx.restore();
  }

  function scanlines(ctx, W, H) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  }

  function recDot(ctx, x, y, size) {
    ctx.save();
    ctx.fillStyle = COL.kies; ctx.shadowColor = COL.kies; ctx.shadowBlur = size;
    ctx.beginPath(); ctx.arc(x, y, size / 2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /** What the card says: FILE reached (or the ending), time, a line. */
  function words(info) {
    const T = J.TEXT, S = T.share;
    const f = T.files[info.file] || T.files[1];
    const ending = info.ending && S.endings[info.ending];
    return {
      big: ending ? S.endingLabel : f.label,
      name: ending ? ending : f.name,
      quote: (ending && S.quotes[info.ending]) || S.quotes[info.file] || S.quotes[1],
      meta: J.tpl(S.meta, { t: J.fmtClock(info.time || 0), v: info.version || 1 }),
    };
  }

  SH.draw = function (canvas, info, layout) {
    const C = J.CONFIG, T = J.TEXT, S = T.share;
    const link = layout === 'link', icon = layout === 'icon';
    const W = icon ? 180 : link ? 1200 : 1080, H = icon ? 180 : link ? 630 : 1920;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, W, H);
    if (icon) { drawEye(ctx, 90, 94, 156); return canvas; }   // the home-screen icon
    const url = (C.url || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
    const handle = (C.creator && C.creator.name) || '';

    if (link) {
      // The link preview: the eye on the left, the pitch on the right.
      drawEye(ctx, 300, 330, 470);
      ctx.textAlign = 'left';
      recDot(ctx, 610, 118, 20);
      font(ctx, 26, true); spacing(ctx, 3); ctx.fillStyle = COL.text; ctx.fillText('REC', 632, 128);
      ctx.fillStyle = COL.dim; ctx.fillText(S.tag, 632 + ctx.measureText('REC').width + 28, 128); spacing(ctx, 0);
      vhsTitle(ctx, T.title, 600, 250, 72, 550);
      font(ctx, 30, false);
      let y = wrapText(ctx, S.pitch, 600, 320, 540, 42, COL.text);
      font(ctx, 24, false);
      ctx.fillStyle = COL.kies; ctx.fillText(S.chant, 600, y + 26);
      font(ctx, 24, false); ctx.fillStyle = COL.dim; ctx.fillText(url, 600, 560);
      scanlines(ctx, W, H);
      return canvas;
    }

    const w = words(info);
    const cx = W / 2;
    // the camcorder overlay
    ctx.textAlign = 'left';
    recDot(ctx, 92, 120, 30);
    font(ctx, 40, true); spacing(ctx, 4); ctx.fillStyle = COL.text; ctx.fillText('REC', 124, 135);
    ctx.textAlign = 'right'; ctx.fillStyle = COL.dim; font(ctx, 34, true); ctx.fillText(S.tag, W - 70, 133);
    if (info.osd) { font(ctx, 30, true); ctx.fillStyle = COL.faint; ctx.fillText(info.osd, W - 70, 185); }
    spacing(ctx, 0);
    // the file
    ctx.textAlign = 'center';
    font(ctx, 36, true); spacing(ctx, 8); ctx.fillStyle = COL.dim; ctx.fillText(S.recovered, cx, 400); spacing(ctx, 0);
    font(ctx, 150, true);
    ctx.fillStyle = 'rgba(120, 220, 255, 0.35)'; ctx.fillText(w.big, cx - 6, 560);
    ctx.fillStyle = COL.kies; ctx.fillText(w.big, cx, 560);
    fitText(ctx, w.name, cx, 670, 78, 940, true, COL.text);
    drawEye(ctx, cx, 1010, 600);
    font(ctx, 48, false);
    let y = wrapText(ctx, w.quote, cx, 1340, 920, 62, COL.text);
    font(ctx, 34, false); ctx.fillStyle = COL.dim; ctx.fillText(w.meta, cx, y + 30);
    // the footer
    vhsTitle(ctx, T.title, cx, 1700, 104, 960);
    font(ctx, 36, false); ctx.fillStyle = COL.faint; ctx.fillText(T.subtitle, cx, 1758);
    font(ctx, 38, false); ctx.fillStyle = COL.text; ctx.fillText(url, cx, 1828);
    if (handle) { ctx.fillStyle = COL.kies; ctx.fillText(handle, cx, 1878); }
    scanlines(ctx, W, H);
    return canvas;
  };

  /** A canvas picture as a File, without waiting (see the note at the top). */
  function canvasFile(canvas, name) {
    const data = canvas.toDataURL('image/png');
    const bin = atob(data.split(',')[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], name, { type: 'image/png' });
  }

  /**
   * Share the card: the share sheet where pictures can be shared (phones),
   * otherwise download it and copy the caption. Returns 'shared' | 'saved' | 'cancelled'.
   */
  SH.open = async function (info) {
    const T = J.TEXT, S = T.share, C = J.CONFIG;
    const w = words(info);
    const text = J.tpl(S.caption, { file: w.big + ' · ' + w.name, t: J.fmtClock(info.time || 0) }) + ' ' + (C.url || '');
    const file = canvasFile(SH.draw(document.createElement('canvas'), info), 'jupiter2011-recovered-file.png');
    if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text, title: T.title });
        return 'shared';
      } catch (e) {
        if (e && e.name === 'AbortError') return 'cancelled';
        // anything else: fall through to the download
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    try { if (navigator.clipboard) await navigator.clipboard.writeText(text); } catch (e) { /* no clipboard: fine */ }
    return 'saved';
  };
})();
