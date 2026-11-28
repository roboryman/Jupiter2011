/* ============================================================================
 *  ICONS  (js/icons.js)
 * ============================================================================
 *  All art is drawn with SVG here — no image files.
 *  Brood icons use a 24x24 grid and `currentColor`, so CSS decides the colour.
 * ========================================================================== */

window.J = window.J || {};

(function () {
  const svg = (body, vb) =>
    `<svg viewBox="${vb || '0 0 24 24'}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" focusable="false">${body}</svg>`;

  J.ICONS = {
    // --- broods ---------------------------------------------------------
    whisper: svg('<path d="M4 12h2M8 8v8M12 5v14M16 8v8M20 11v2"/>'),
    larva: svg('<path d="M6 17c-2-3-1-8 3-10s9 0 9 4-3 5-5 4-2-3 0-3"/><path d="M8 9l-1-2M11 7.5l0-2M14 7.5l1-2"/>'),
    hollow: svg('<path d="M5 4h14v8c0 5-3 8-7 8s-7-3-7-8z"/><path d="M8 10h3M13 10h3M10 16h4"/>'),
    loom: svg('<path d="M4 4v16M20 4v16M4 8h16M4 12h16M4 16h16M9 4l6 16M15 4l-6 16"/>'),
    choir: svg('<ellipse cx="6" cy="9" rx="2.5" ry="3.2"/><ellipse cx="12" cy="7" rx="2.5" ry="3.2"/><ellipse cx="18" cy="9" rx="2.5" ry="3.2"/><path d="M3 18c3-2 15-2 18 0"/>'),
    brine: svg('<circle cx="8" cy="15" r="3.5"/><circle cx="15.5" cy="9" r="2.5"/><circle cx="17" cy="17" r="1.6"/><circle cx="9" cy="6" r="1.2"/><path d="M2 21h20"/>'),
    vent: svg('<rect x="3" y="5" width="18" height="14"/><path d="M6 9h12M6 12h12M6 15h12"/>'),
    icechoir: svg('<path d="M12 2l6 6-6 14-6-14z"/><path d="M6 8h12M12 2v20"/>'),
    swarm: svg('<circle cx="6" cy="7" r="1.4"/><circle cx="11" cy="5" r="1.4"/><circle cx="16" cy="8" r="1.4"/><circle cx="8" cy="12" r="1.4"/><circle cx="13" cy="11" r="1.4"/><circle cx="18" cy="13" r="1.4"/><circle cx="10" cy="17" r="1.4"/><circle cx="15" cy="17" r="1.4"/><circle cx="6" cy="18" r="1.4"/>'),
    mimic: svg('<path d="M12 12v10M8 22h8"/><circle cx="12" cy="10" r="2"/><path d="M7.5 5.5a6.5 6.5 0 0 0 0 9M16.5 5.5a6.5 6.5 0 0 1 0 9M4.5 3a10 10 0 0 0 0 14M19.5 3a10 10 0 0 1 0 14"/>'),
    // FILE 03
    stowaway: svg('<path d="M2 19 Q12 7 22 19"/><circle cx="12" cy="10.5" r="2.2"/><path d="M10 12l-2.5 2.5M14 12l2.5 2.5M11 13l-1 3M13 13l1 3"/>'),
    duct: svg('<path d="M2 7h10a6 6 0 0 1 6 6v9"/><path d="M2 13h7a3 3 0 0 1 3 3v6"/><path d="M5 7v6M15 15h5"/>'),
    voice: svg('<path d="M3 4h18v12H11l-5 4v-4H3z"/><path d="M7.5 9v2M10.5 8v4M13.5 7v6M16.5 9v2"/>'),
    key: svg('<circle cx="7" cy="12" r="4"/><circle cx="7" cy="12" r="1.3"/><path d="M11 12h11M18 12v3.5M21 12v2.5"/>'),
    // FILE 04
    recording: svg('<rect x="2.5" y="6" width="19" height="12"/><circle cx="8" cy="12" r="2.2"/><circle cx="16" cy="12" r="2.2"/><path d="M8 14.2h8M6 18l1.5-2.5h9L18 18"/>'),
    reaction: svg('<rect x="2.5" y="4" width="19" height="13"/><path d="M10 7.5v6l5-3z"/><path d="M8 21h8M12 17v4"/>'),
    neighbor: svg('<path d="M3 11l9-7 9 7v10H3z"/><path d="M8.5 15.5c2 2 5 2 7 0"/><path d="M9 12h1M14 12h1"/>'),
    official: svg('<path d="M6 22V3"/><path d="M6 4h13l-3.5 4.5L19 13H6"/><path d="M3 22h6"/>'),
    launch: svg('<path d="M12 2c4.5 3.5 5.5 8.5 3.2 14H8.8C6.5 10.5 7.5 5.5 12 2z"/><circle cx="12" cy="9" r="1.6"/><path d="M8.8 16L6 20.5h3.5M15.2 16l2.8 4.5h-3.5M11 19v3M13 19v3"/>'),
    // FILE 05
    seedship: svg('<path d="M4 18c3-9 9-13 17-15-2 8-6 14-15 17z"/><circle cx="12" cy="12" r="2"/><path d="M4 18l-2 4M7 19l-3 3"/>'),
    fleet: svg('<path d="M3 8l5-3 5 3-5 3z"/><path d="M11 15l5-3 5 3-5 3z"/><path d="M3 17l4-2.5 4 2.5-4 2.5z"/>'),
    hiveworld: svg('<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4.5 9h15M4.5 15h15"/><path d="M8 4.8c-2 4.5-2 9.9 0 14.4M16 4.8c2 4.5 2 9.9 0 14.4"/>'),
    swallower: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2a10 10 0 1 1-9.5 7"/><path d="M5.5 5.5a9 9 0 0 1 3-2"/>'),
    chorus: svg('<ellipse cx="5" cy="10" rx="2" ry="2.8"/><ellipse cx="12" cy="7.5" rx="2" ry="2.8"/><ellipse cx="19" cy="10" rx="2" ry="2.8"/><ellipse cx="8.5" cy="16" rx="2" ry="2.8"/><ellipse cx="15.5" cy="16" rx="2" ry="2.8"/>'),
    // FILE 06
    beacon: svg('<rect x="8.5" y="11" width="7" height="9"/><circle cx="12" cy="15.5" r="1.6"/><path d="M8 7.5a5.5 5.5 0 0 1 8 0M5.5 5a9 9 0 0 1 13 0M10.2 9.8a2.6 2.6 0 0 1 3.6 0"/><path d="M6 20h12"/>'),
    arm: svg('<path d="M12 12c1.5-1 3 0 2.5 2s-3.5 3-5.5 1.5-2-5 1-6.5 7.5-.5 8.5 3.5-1.5 8.5-6.5 9-9.5-3-9-8 4-9.5 8-9.5"/>'),
    nebula: svg('<path d="M4 15c-2-3 1-7 4-6 1-3 6-4 8-1 3-1 6 2 5 5 2 2 0 6-3 5-2 2-6 2-8 0-3 1-7-1-6-3z"/><path d="M9 12.5h.01M14 11h.01M12 15.5h.01M16.5 15h.01"/>'),
    mouth: svg('<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="3.6"/><path d="M5 9.5c2-4 12-4 14 0"/>'),

    // misc for FILE 06 / prestige
    // a small pale hand, finger pointing up (rotated to point at the eye)
    hand: svg('<path d="M10 21V8.5a1.6 1.6 0 0 1 3.2 0V13M13.2 12.2a1.5 1.5 0 0 1 3 0V14M16.2 13.2a1.5 1.5 0 0 1 3 0v3.3c0 2.6-2 4.5-4.5 4.5H12c-1.3 0-2.5-.7-3.2-1.8L6 15.3a1.4 1.4 0 0 1 2.2-1.7L10 15.5"/>'),
    keyring: svg('<circle cx="8" cy="9" r="5"/><path d="M11.5 12.5l8 8M16 17l2-2M18.5 19.5l2-2"/><circle cx="8" cy="9" r="1.5"/>'),

    // --- misc -------------------------------------------------------------
    lock: svg('<rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    check: svg('<path d="M4 12l5 5L20 6"/>'),
    echo: svg('<circle cx="12" cy="12" r="2"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="10" stroke-dasharray="2 3"/>'),
    world: svg('<circle cx="12" cy="12" r="9"/><path d="M3.5 9h17M3 13h18M5 17h14"/>'),

    // --- THE EYE (main harvest button) ----------------------------------
    // An almond eye whose pupil is a keyhole. Parts have classes so CSS can
    // animate them (iris ring rotates, pupil glows with hunger).
    eye: `<svg viewBox="0 0 240 240" aria-hidden="true" focusable="false" class="eye-svg">
      <defs>
        <radialGradient id="eyeGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="var(--kies)" stop-opacity="0.55"/>
          <stop offset="60%" stop-color="var(--kies)" stop-opacity="0.12"/>
          <stop offset="100%" stop-color="var(--kies)" stop-opacity="0"/>
        </radialGradient>
        <clipPath id="eyeClip"><path d="M14 120 Q120 22 226 120 Q120 218 14 120 Z"/></clipPath>
      </defs>
      <circle class="eye-aura" cx="120" cy="120" r="118" fill="url(#eyeGlow)"/>
      <g clip-path="url(#eyeClip)">
        <rect x="0" y="0" width="240" height="240" fill="var(--eye-white)"/>
        <g class="eye-iris">
          <circle cx="120" cy="120" r="56" fill="var(--eye-iris)" stroke="var(--kies)" stroke-width="2"/>
          <g class="eye-ring" stroke="var(--kies)" stroke-width="1.4" opacity="0.8">
            ${Array.from({ length: 24 }, (_, i) => {
              const a = (i / 24) * Math.PI * 2;
              const r1 = 24, r2 = i % 2 ? 50 : 54;
              return `<line x1="${(120 + Math.cos(a) * r1).toFixed(1)}" y1="${(120 + Math.sin(a) * r1).toFixed(1)}" x2="${(120 + Math.cos(a) * r2).toFixed(1)}" y2="${(120 + Math.sin(a) * r2).toFixed(1)}"/>`;
            }).join('')}
          </g>
          <path class="eye-pupil" d="M120 92 a15 15 0 0 1 8.5 27.3 L134 150 H106 L111.5 119.3 A15 15 0 0 1 120 92 Z" fill="var(--bg)" stroke="var(--kies)" stroke-width="2.5"/>
        </g>
        <path class="eye-lid-shade" d="M14 120 Q120 22 226 120 Q120 70 14 120 Z" fill="var(--bg)" opacity="0.55"/>
        <!-- eyelids: closed by js/ui.js as the Stillness meter fills -->
        <path class="eye-lid-top" d="M14 120 Q120 22 226 120 Q120 22 14 120 Z" fill="var(--lid)"/>
        <path class="eye-lid-bot" d="M14 120 Q120 218 226 120 Q120 218 14 120 Z" fill="var(--lid)"/>
      </g>
      <path d="M14 120 Q120 22 226 120 Q120 218 14 120 Z" fill="none" stroke="var(--text)" stroke-width="3"/>
      <path class="eye-lid-edge" d="M14 120 Q120 22 226 120" fill="none" stroke="var(--text)" stroke-width="2.5" opacity="0"/>
      <path class="eye-lashes" d="M40 92 L30 78 M70 70 L64 54 M104 58 L102 40 M136 58 L138 40 M170 70 L176 54 M200 92 L210 78" stroke="var(--text)" stroke-width="2.5"/>
    </svg>`,

    // --- CASE'S SHIP (THE LAST SHIP, FILE 06) ----------------------------
    // A stolen colony pod with a rotary gun bolted to the nose.
    caseship: `<svg viewBox="0 0 200 90" aria-hidden="true" focusable="false" class="caseship-svg">
      <g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="miter">
        <path d="M30 45 L58 22 H128 L150 36 V54 L128 68 H58 Z"/>
        <path d="M58 22 V68 M100 22 V68"/>
        <path d="M72 34 H90 V44 H72 Z" class="caseship-window"/>
        <path d="M30 45 L14 38 V52 Z"/>
        <path d="M8 40 L14 42 M6 45 H14 M8 50 L14 48" class="caseship-flame"/>
        <path d="M150 38 H160 V52 H150"/>
        <g class="caseship-gun">
          <path d="M160 40 H194 M160 43.5 H194 M160 47 H194 M160 50.5 H194"/>
          <path d="M176 37 V54"/>
        </g>
        <path d="M110 68 L104 80 H122 L116 68"/>
      </g>
      <circle cx="81" cy="39" r="2.2" fill="currentColor" class="caseship-light"/>
    </svg>`,

    // --- THE PALE SOUL --------------------------------------------------
    pale: `<svg viewBox="0 0 64 80" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="paleGlow" cx="50%" cy="42%" r="55%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="1"/>
          <stop offset="55%" stop-color="var(--pale)" stop-opacity="0.85"/>
          <stop offset="100%" stop-color="var(--pale)" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <circle cx="32" cy="34" r="30" fill="url(#paleGlow)" opacity="0.6"/>
      <path d="M32 6 C48 22 52 38 46 52 C42 62 36 66 34 76 C30 68 22 64 18 54 C12 40 16 22 32 6 Z" fill="var(--pale)" opacity="0.92"/>
      <ellipse cx="26" cy="38" rx="3.2" ry="5" fill="var(--bg)"/>
      <ellipse cx="38" cy="38" rx="3.2" ry="5" fill="var(--bg)"/>
      <ellipse cx="32" cy="52" rx="3" ry="4.5" fill="var(--bg)" opacity="0.8"/>
    </svg>`,
  };
})();
