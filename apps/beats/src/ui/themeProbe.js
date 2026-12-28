/**
 * Reads theme tokens for canvas drawing. A canvas cannot use `var(--token)`, so the token is resolved through a hidden
 * element; call these again after a theme change (the tokens change with the family and mode).
 */

/**
 * Query. Resolve CSS colour expressions (`"var(--accent)"`, `"color-mix(in srgb, var(--line) 50%, transparent)"`) to
 * colour strings a canvas accepts. Throws on an expression the browser rejects, so a typo shows up at once.
 *
 * @param {Record<string, string>} expressions - name -> CSS colour expression
 * @returns {Record<string, string>} name -> resolved colour (e.g. "rgb(122, 162, 247)")
 *
 * @example readColors({accent: "var(--accent)"})  // {accent: "rgb(122, 162, 247)"}
 */
export function readColors(expressions) {
  const probe = document.createElement("span");
  document.body.append(probe);
  try {
    return Object.fromEntries(Object.entries(expressions).map(([name, expression]) => {
      probe.style.color = "";
      probe.style.color = expression;
      if (!probe.style.color) throw new Error(`Not a CSS colour: ${expression}`);
      return [name, getComputedStyle(probe).color];
    }));
  } finally { probe.remove(); }
}

/**
 * Query. Resolve a CSS length (`"var(--toolbar-step)"`, `"calc(var(--toolbar-height) / 2)"`) to pixels.
 *
 * @param {string} expression - CSS length
 * @returns {number} pixels
 *
 * @example readLength("var(--toolbar-height)")  // 40
 */
export function readLength(expression) {
  const probe = document.createElement("div");
  probe.style.cssText = `position:absolute;visibility:hidden;width:${expression};height:0`;
  document.body.append(probe);
  try { return probe.getBoundingClientRect().width; } finally { probe.remove(); }
}

/**
 * Query. The page's body font family and the small font size in pixels, for canvas text.
 *
 * @returns {{family: string, small: number}}
 *
 * @example readFont()  // {family: '"Futura PT Book", Futura, …', small: 10.88}
 */
export function readFont() {
  return {family: getComputedStyle(document.body).fontFamily, small: readLength("var(--font-size-small)")};
}

/**
 * Pure function. A hex colour with an alpha: "#e0685f" at 0.5 -> "rgb(224 104 95 / 0.5)".
 *
 * @param {string} hex - "#rrggbb"
 * @param {number} alpha - 0..1
 * @returns {string}
 *
 * @example withAlpha("#e0685f", 0.5)  // "rgb(224 104 95 / 0.5)"
 */
export function withAlpha(hex, alpha) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Expected a #rrggbb colour, got ${hex}`);
  const [red, green, blue] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  return `rgb(${red} ${green} ${blue} / ${alpha})`;
}
