/**
 * Query. A CSS length token as pixels, resolved by the browser (so `calc()` tokens and rem work): the editor's JS reads
 * its row heights and sizes from the same tokens the CSS uses instead of repeating numbers.
 * @param {string} name - Custom property, e.g. "--toolbar-step"
 * @returns {number} Pixels
 */
export function tokenPx(name) {
  const probe = document.createElement("div");
  probe.style.cssText = `position:absolute;visibility:hidden;width:var(${name})`;
  document.body.append(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  return width;
}
