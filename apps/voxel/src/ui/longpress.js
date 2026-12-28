/**
 * Long press for touch: a finger held still on an element works as the right button (place one, split a stack, show the recipe). Mouse and pen use the real
 * right button, so only touch starts the timer. iOS Safari sends no `contextmenu` on a long press and Android Chrome does, so the timer is the one way for both;
 * `wasLongPress` lets the element's own `oncontextmenu` ignore the Android event that follows it, and the click that follows the lift is swallowed.
 */

/** Milliseconds a finger stays still before it counts as a long press (Android's own is 400; the pack is used quickly, so a little less). */
export const LONG_PRESS_MS = 350;
/** CSS pixels a finger may drift and still be still (the same slop as the touch pads: touch/math.js TAP_SLOP). */
const DRIFT = 8;
/** How long after a long press the element's contextmenu and click are ignored, milliseconds. */
const SWALLOW_MS = 700;

const lastLong = new WeakMap();

/**
 * Query. Whether the element had a long press a moment ago (its click and contextmenu events belong to it).
 * @param {EventTarget} node
 */
export const wasLongPress = node => performance.now() - (lastLong.get(node) ?? -Infinity) < SWALLOW_MS;

/**
 * Command. Svelte action: calls `fn(event)` when a touch stays on the element. `fn` may change (`update`).
 * @param {HTMLElement} node
 * @param {(e: PointerEvent) => void} fn
 */
export function longpress(node, fn) {
  let timer = 0, x0 = 0, y0 = 0;
  const cancel = () => clearTimeout(timer);
  const down = e => {
    if (e.pointerType === "mouse") return;
    x0 = e.clientX; y0 = e.clientY;
    timer = setTimeout(() => { lastLong.set(node, performance.now()); fn(e); }, LONG_PRESS_MS);
  };
  const move = e => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > DRIFT) cancel(); };
  const click = e => { if (wasLongPress(node)) { e.stopImmediatePropagation(); e.preventDefault(); } };
  node.addEventListener("pointerdown", down); node.addEventListener("pointermove", move);
  node.addEventListener("pointerup", cancel); node.addEventListener("pointercancel", cancel); node.addEventListener("pointerleave", cancel);
  node.addEventListener("click", click, {capture: true});
  return {
    update(next) { fn = next; },
    destroy() { cancel(); node.removeEventListener("pointerdown", down); node.removeEventListener("pointermove", move); node.removeEventListener("pointerup", cancel); node.removeEventListener("pointercancel", cancel); node.removeEventListener("pointerleave", cancel); node.removeEventListener("click", click, {capture: true}); },
  };
}
