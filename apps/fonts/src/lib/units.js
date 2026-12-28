/**
 * Reads the Aviary unit tokens as pixels, for code that must know a size (virtual lists).
 */

/**
 * Query. Measures a CSS length expression (e.g. `calc(8 * var(--toolbar-step))`) in pixels, in the context of `host`.
 * @param {HTMLElement} host - Element whose custom properties apply
 * @param {string} length - A CSS length
 * @returns {number}
 */
export function measureLength(host, length) {
  const probe = Object.assign(document.createElement("div"), {});
  probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;width:${length};height:0`;
  host.append(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  return width;
}
