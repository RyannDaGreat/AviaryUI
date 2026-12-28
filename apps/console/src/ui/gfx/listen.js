/**
 * Svelte attachment factory. Pure function returning a Command: the attachment adds DOM event listeners to its element
 * and its cleanup removes them. Used for an editor's key handler on its root section, which catches keys bubbling from
 * its focused canvases and bar buttons (a section is no control of its own, so the listener is not an `onkeydown`).
 *
 * @param {Record<string, (event: Event) => void>} handlers - event name → handler
 * @returns {(node: HTMLElement) => () => void}
 *
 * @example // <section {@attach listen({keydown})}>…</section>
 */
export function listen(handlers) {
  return node => {
    for (const [name, handler] of Object.entries(handlers)) node.addEventListener(name, handler);
    return () => { for (const [name, handler] of Object.entries(handlers)) node.removeEventListener(name, handler); };
  };
}
