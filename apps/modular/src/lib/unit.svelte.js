/**
 * The square unit in pixels, measured from the CSS tokens (--toolbar-height, --line-width), so rack geometry in script
 * (cable ends, drag snapping) follows the same token as the CSS.
 */
export const unit = $state({square: 40, line: 1, step: 39});

/** Command. Re-measure the unit tokens (after load, resize, or a theme change). */
export function measureUnit() {
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;width:var(--toolbar-height);height:var(--line-width)";
  document.body.append(probe);
  const {width, height} = probe.getBoundingClientRect();
  probe.remove();
  unit.square = width; unit.line = height; unit.step = width - height;
}
