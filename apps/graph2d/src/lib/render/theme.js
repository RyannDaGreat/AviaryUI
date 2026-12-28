/**
 * Graph paper colours, resolved from the page's theme tokens so the canvas follows the colour family and mode.
 */

const MINOR_INK = 0.07;  // share of text colour in the minor grid: visible, never competing with curves
const MAJOR_INK = 0.17;
const AXIS_INK = 0.72;
const POI_INK = 0.5;  // points of interest: grey, half way between ink and paper, so they never read as data

/**
 * Query. A CSS colour expression (tokens, color-mix) resolved to [r, g, b, a] through the browser's own style engine.
 *
 * @param {string} css - e.g. 'var(--panel)'
 * @returns {number[]}
 */
export function resolveColor(css) {
  const probe = document.createElement('div');
  probe.style.cssText = `position:absolute;visibility:hidden;color:${css}`;
  document.body.append(probe);
  const value = getComputedStyle(probe).color;
  probe.remove();
  const parts = value.match(/[\d.]+/g)?.map(Number);
  if (!parts || parts.length < 3) throw new Error(`Cannot resolve colour ${css} (got ${value})`);
  return [parts[0], parts[1], parts[2], parts[3] ?? 1];
}

/**
 * Pure function. Mixes two RGB colours: share `t` of `a`, the rest `b`; returns a CSS rgb() string.
 *
 * @param {number[]} a
 * @param {number[]} b
 * @param {number} t
 * @returns {string}
 * @example mix([0, 0, 0], [255, 255, 255], 0.5) // 'rgb(128, 128, 128)'
 */
export function mix(a, b, t) {
  const c = [0, 1, 2].map(i => Math.round(a[i] * t + b[i] * (1 - t)));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/**
 * Pure function. #rrggbb of an [r, g, b] colour.
 *
 * @param {number[]} rgb
 * @returns {string}
 * @example toHex([255, 0, 16]) // '#ff0010'
 */
export function toHex(rgb) {
  return '#' + rgb.slice(0, 3).map(c => Math.round(c).toString(16).padStart(2, '0')).join('');
}

/**
 * Query. The graph's colours and fonts for the current theme.
 *
 * @returns {{paper: string, minor: string, major: string, axis: string, label: string, text: string, accent: string, poi: string, font: string, dark: boolean}}
 */
export function graphColors() {
  const paper = resolveColor('var(--panel)'), text = resolveColor('var(--text)');
  const font = getComputedStyle(document.documentElement).getPropertyValue('--font-interface').trim();
  return {
    paper: toHex(paper), text: toHex(text), minor: mix(text, paper, MINOR_INK), major: mix(text, paper, MAJOR_INK), axis: mix(text, paper, AXIS_INK),
    label: toHex(resolveColor('var(--muted)')), accent: toHex(resolveColor('var(--accent)')), poi: mix(text, paper, POI_INK), font,
    dark: document.documentElement.dataset.theme === 'dark',
  };
}
