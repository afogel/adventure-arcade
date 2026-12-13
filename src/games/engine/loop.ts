/**
 * The frame loop: `update(dt)` then `draw()` once per animation frame. `dt` is in seconds and
 * capped at 50 ms, so a stall (a background tab, a slow phone) never makes the game jump.
 * With `pauseWhenHidden`, a hidden page is still drawn but not updated.
 *
 * Returns a function that stops the loop for good: no more updates or draws after it is called.
 */
export function startLoop(
  update: (dt: number) => void,
  draw: () => void,
  options: { pauseWhenHidden?: boolean } = {},
): () => void {
  let last = 0;
  let next = 0;
  let stopped = false;
  /** Asked afresh each time: `update` and `draw` can stop the loop in the middle of a frame. */
  const isStopped = (): boolean => stopped;
  const frame = (ts: number): void => {
    if (isStopped()) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    if (options.pauseWhenHidden !== true || !document.hidden) update(dt);
    draw();
    if (!isStopped()) next = requestAnimationFrame(frame);
  };
  next = requestAnimationFrame(frame);
  return () => {
    stopped = true;
    cancelAnimationFrame(next);
  };
}
