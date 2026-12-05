/**
 * The frame loop: `update(dt)` then `draw()` once per animation frame. `dt` is in seconds and
 * capped at 50 ms, so a stall (a background tab, a slow phone) never makes the game jump.
 */
export function startLoop(
  update: (dt: number) => void,
  draw: () => void,
  options: { pauseWhenHidden?: boolean } = {},
): void {
  let last = 0;
  const frame = (ts: number): void => {
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    if (options.pauseWhenHidden !== true || !document.hidden) update(dt);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
