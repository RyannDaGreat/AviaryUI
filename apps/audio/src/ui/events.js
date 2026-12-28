/**
 * Svelte actions for events Svelte attaches as passive listeners, which then cannot call preventDefault.
 */

/**
 * Command (Svelte action). Calls `handler` on every wheel event over the node, as a non-passive listener, so the handler
 * may cancel the page scroll or browser zoom.
 *
 * @param {HTMLElement} node
 * @param {(event: WheelEvent) => void} handler
 * @example <div use:wheel={event => { event.preventDefault(); zoom(event.deltaY); }}>
 */
export function wheel(node, handler) {
  let current = handler;
  const listener = event => current(event);
  node.addEventListener("wheel", listener, {passive: false});
  return {update: next => { current = next; }, destroy: () => node.removeEventListener("wheel", listener)};
}
