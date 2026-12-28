/**
 * Reads CSS length tokens as pixels, so SVG geometry follows the tokens (custom properties are not resolved by
 * getComputedStyle: a token like calc(var(--toolbar-height) / 2) comes back as text, so it is measured instead).
 */

/**
 * Query. The pixel value of each CSS length token, as resolved inside `el` (briefly adds a hidden probe element).
 *
 * @param {HTMLElement} el - Element whose cascade resolves the tokens
 * @param {string[]} names - Custom property names, e.g. ["--toolbar-height"]
 * @returns {Object<string, number>} name -> px
 *
 * @example // measureLengths(root, ["--toolbar-height", "--chart-gap"]) // {"--toolbar-height": 40, "--chart-gap": 2}
 */
export function measureLengths(el, names) {
  const probe = document.createElement("div");
  probe.style.cssText = "position: absolute; visibility: hidden; height: 0; pointer-events: none;";
  el.append(probe);
  const out = Object.fromEntries(names.map(name => {
    probe.style.width = `var(${name})`;
    return [name, probe.getBoundingClientRect().width];
  }));
  probe.remove();
  const missing = names.filter(name => !(out[name] > 0));
  if (missing.length) throw new Error(`CSS length token(s) missing or zero: ${missing.join(", ")} (is charts.css imported?)`);
  return out;
}
