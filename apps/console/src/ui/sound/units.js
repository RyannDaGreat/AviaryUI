// The square unit in CSS pixels, for layouts that decide in script how many squares fit (the SFX slot block's columns,
// the tracker's side columns). CSS sizes still come from the tokens; this only measures them.

/**
 * Query. The square step (`--toolbar-step`: one square minus the shared line) and the line width, in CSS pixels, read
 * from the root's tokens.
 *
 * @returns {{step: number, line: number}}
 */
export function squareUnit() {
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;width:var(--toolbar-step);height:var(--line-width)";
  document.body.append(probe);
  const {width, height} = probe.getBoundingClientRect();
  probe.remove();
  return {step: width, line: height};
}

/**
 * Pure function. Width in px of a run of `squares` squares that share their lines (N steps plus the one end line).
 *
 * @param {number} squares
 * @param {{step: number, line: number}} unit - squareUnit()
 * @returns {number}
 *
 * @example squaresWidth(4, {step: 39, line: 1}) // 157
 */
export function squaresWidth(squares, {step, line}) {
  return squares * step + line;
}
