/* ============================================================================
 *  START-UP & MAIN LOOP  (js/main.js)
 * ============================================================================
 *  1. Load the save (or start a new game).
 *  2. Run the game logic on a timer, using REAL elapsed time — so production
 *     stays correct even if the tab is in the background or the computer is
 *     slow. (Browsers slow timers down in background tabs; we just measure
 *     how much time actually passed and catch up.)
 *  3. Redraw the screen ~10 times a second, effects every animation frame.
 *  4. Autosave every 30 seconds, and when the tab is hidden or closed.
 *
 *  No offline progress: when the page is closed, time stops. On load we
 *  start counting from "now".
 * ========================================================================== */

(function () {
  const C = J.CONFIG, G = J.game;

  function boot() {
    J.fx.init();
    J.ui.init();
    J.debug.init();

    const saved = J.save.read();
    G.init(saved || J.newState());
    J.ui.fullRebuild();
    if (!saved) G.beginStory();     // fresh game: title card + intro
    else J.ui.onLoad(J.state.savedAt);   // "you were gone..." (if it was a while)
    J.save.lastSaved = J.state.savedAt || 0;

    startLoops();
    bindLifecycle();

    // The audio engine can only start after the player interacts.
    const unlockAudio = () => J.audio.unlock();
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', (e) => { if (e.key !== 'Escape') unlockAudio(); });
  }

  /* ---------------------------------------------------------- LOGIC LOOP */
  let lastTick = Date.now();

  function logicTick() {
    const now = Date.now();
    let dt = (now - lastTick) / 1000;
    lastTick = now;
    if (!(dt > 0)) return;                       // clock went backwards: skip
    dt = Math.min(dt, C.time.maxCatchUpSeconds);
    dt *= J.debug.speed || 1;
    J.clock.visible = !document.hidden && !J.ui.cardOpen;
    G.tick(dt);
  }

  /* ------------------------------------------------------------ RENDERING */
  let lastFrame = performance.now();
  let uiAcc = 0;

  function frame(t) {
    const dt = Math.max(0, (t - lastFrame) / 1000);
    lastFrame = t;
    uiAcc += dt * 1000;
    if (uiAcc >= C.time.uiMs) {
      uiAcc = 0;
      J.ui.update();
    }
    J.ui.frame(dt);
    J.fx.frame(dt);
    requestAnimationFrame(frame);
  }

  function startLoops() {
    lastTick = Date.now();
    setInterval(logicTick, C.time.tickMs);
    requestAnimationFrame(frame);
    setInterval(() => J.save.write(), C.save.autosaveSeconds * 1000);
  }

  /* ------------------------------------------------- TAB HIDDEN / CLOSED */
  function bindLifecycle() {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        logicTick();          // bank the time up to now
        J.save.write();
        J.audio.pause();      // timers crawl in hidden tabs: pause the sound rather than let it stutter
        J.ui.onHidden();
      } else {
        // Catch up on the time spent in the background while still counted as
        // hidden (so no Pale Soul timer runs for that stretch), then redraw.
        J.clock.visible = false;
        const now = Date.now();
        let dt = Math.min((now - lastTick) / 1000, C.time.maxCatchUpSeconds);
        lastTick = now;
        if (dt > 0) G.tick(dt * (J.debug.speed || 1));
        J.audio.resume();
        J.ui.onVisible();
        J.ui.update();
      }
    });
    // pagehide is the reliable "tab is closing" event; beforeunload as backup.
    window.addEventListener('pagehide', () => { logicTick(); J.save.write(); });
    window.addEventListener('beforeunload', () => { logicTick(); J.save.write(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
