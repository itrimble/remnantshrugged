// Saltgate's physics integrates at 60 Hz. The rest of the simulation was
// written for steps of at most 50 ms. Split a slow frame without reporting
// those smaller steps as extra pictures, or replaying time in a hidden tab.
export function frameClock(simulate, present) {
  let last;
  return function frame(now, cap, frozen) {
    if (now === null) { last = undefined; return; }
    const elapsed = last === undefined ? 0 : Math.max(0, now - last);
    if (last !== undefined && cap > 0 && elapsed < 1000 / cap - 0.75) return;
    last = now;
    if (!frozen) {
      // Limit catch-up after a stall to four steps. A whole second of guard
      // movement while the player sees one image would be unfair.
      const ms = Math.min(200, elapsed);
      const count = Math.max(1, Math.ceil(ms / 50));
      const dt = ms / (count * 1000);
      for (let i = 0; i < count; i++) simulate(dt);
    }
    present(elapsed, frozen);
  };
}

export function playFrames(engine, simulate, refresh, frozen, covered = () => false) {
  const tick = frameClock(simulate, (ms, still) => {
    // The opaque reader has its own camera. Keep polling controls while the
    // world is covered, without feeding its idle timing into dynamic resolution.
    const hiddenWorld = covered();
    if (!still) {
      if (!hiddenWorld && ms > 0) {
        const stats = engine.stats;
        stats.ms = (stats.ms || 16.7) * 0.92 + ms * 0.08;
        stats.fps = 1000 / stats.ms;
        if (engine.settings.dynamicRes) engine.post.updateDynamicRes(stats.ms, engine.fpsCap > 0 ? 1000 / engine.fpsCap : 16.7);
      }
      refresh();
    }
    if (!hiddenWorld) engine.render();
  });
  document.addEventListener('visibilitychange', () => tick(null));
  function next(now) {
    requestAnimationFrame(next);
    if (!document.hidden) tick(now, engine.fpsCap, frozen());
  }
  requestAnimationFrame(next);
}
