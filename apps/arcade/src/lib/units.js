/**
 * Query. The width of one square plus the shared line (--toolbar-step), in px. Custom properties read back unresolved, so this measures an element.
 *
 * @returns {number} e.g. 39 at the usual 40 px unit
 */
export function stepPx() {
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;width:var(--toolbar-step);height:var(--line-width)";
  document.body.append(probe);
  const width = probe.getBoundingClientRect().width;
  probe.remove();
  return width;
}
