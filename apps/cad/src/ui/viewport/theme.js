/**
 * Theme colours for the 3D view. WebGL cannot read CSS, so the viewport resolves its colour tokens through a probe
 * element (any CSS colour syntax, color-mix() included) and re-reads them when <html> changes theme.
 */
import * as THREE from "three";

/** Token name for each palette entry. Viewport-only tokens (--viewport-*) are defined in Viewport.svelte's style. */
export const PALETTE_TOKENS = {
  background: "--background", canvas: "--canvas", panel: "--panel", raised: "--raised", text: "--text", muted: "--muted",
  accent: "--accent", line: "--line", strongLine: "--strong-line", error: "--color-error",
  body: "--viewport-body", edge: "--viewport-edge", hover: "--viewport-hover", sketch: "--viewport-sketch",
  axisX: "--viewport-axis-x", axisY: "--viewport-axis-y", axisZ: "--viewport-axis-z",
  gridMinor: "--viewport-grid-minor", gridMajor: "--viewport-grid-major", cap: "--viewport-cap",
  sky: "--viewport-sky", floor: "--viewport-floor",
};

/** <html> attributes that switch the theme (themes.js and the theme store write these). */
const THEME_ATTRIBUTES = ["data-theme", "data-family", "class", "style"];

/**
 * Query. Resolves one CSS colour token as seen from the probe element (reads computed style and a 1x1 canvas).
 * Throws when the token is not defined, so a missing token never silently becomes some inherited colour.
 *
 * @param {HTMLElement} probe - An element inside the viewport, so component-level tokens apply.
 * @param {string} token - e.g. "--accent"
 * @returns {{color: THREE.Color, alpha: number, css: string}} colour in THREE's working (linear) space, css as rgba()
 */
export function readToken(probe, token) {
  if (!getComputedStyle(probe).getPropertyValue(token).trim()) throw new Error(`Viewport: theme token ${token} is not defined`);
  probe.style.color = `var(${token})`;
  const css = getComputedStyle(probe).color;
  const [r, g, b, a] = cssToBytes(css);
  const color = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  return {color, alpha: a / 255, css: `rgba(${r}, ${g}, ${b}, ${a / 255})`};
}

let byteCanvas = null;

/**
 * Near-pure function (draws on a private 1x1 canvas). Any computed CSS colour string to sRGB bytes.
 *
 * @param {string} css - "rgb(1, 2, 3)", "color(srgb 0.1 0.2 0.3)", "oklch(...)"…
 * @returns {number[]} [r, g, b, a] each 0..255
 *
 * @example cssToBytes("rgb(255, 0, 0)") // [255, 0, 0, 255]
 */
export function cssToBytes(css) {
  byteCanvas ??= new OffscreenCanvas(1, 1).getContext("2d", {willReadFrequently: true});
  byteCanvas.clearRect(0, 0, 1, 1);
  byteCanvas.fillStyle = css;
  byteCanvas.fillRect(0, 0, 1, 1);
  return [...byteCanvas.getImageData(0, 0, 1, 1).data];
}

/**
 * Query. Every palette colour, resolved from the probe.
 *
 * @param {HTMLElement} probe
 * @returns {Object<string, {color: THREE.Color, alpha: number, css: string}>} keys of PALETTE_TOKENS
 */
export function readPalette(probe) {
  return Object.fromEntries(Object.entries(PALETTE_TOKENS).map(([key, token]) => [key, readToken(probe, token)]));
}

/**
 * Command. Calls onchange whenever <html> changes theme attributes.
 *
 * @param {() => void} onchange
 * @returns {() => void} stops watching
 */
export function watchTheme(onchange) {
  const observer = new MutationObserver(onchange);
  observer.observe(document.documentElement, {attributes: true, attributeFilter: THEME_ATTRIBUTES});
  return () => observer.disconnect();
}
