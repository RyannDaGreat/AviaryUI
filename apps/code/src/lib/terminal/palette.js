/*
 * The terminal's colours: an xterm theme built from the kit's tokens (surface, text, cursor, selection) and an ANSI palette
 * per mode, tinted toward each family's accent so it sits in that family. Every colour keeps at least 4.5:1 contrast on
 * the family's --background (checked by agents/.scratchpad/code/terminal/check-palette.mjs). All functions here are pure.
 */

/** ANSI colours for dark surfaces; light colours, so they read on near-black panels. */
const DARK = {
  red: "#f28b82", green: "#9fd38a", yellow: "#e8c872", blue: "#86acff", magenta: "#d7a0f0", cyan: "#79d0e0",
  brightRed: "#ffaaa5", brightGreen: "#bdeba8", brightYellow: "#f5dc98", brightBlue: "#a9c4ff", brightMagenta: "#e8c0ff", brightCyan: "#a0e4ef",
};
/** ANSI colours for light surfaces; deep colours, so they read on near-white panels (bright ones stay deep too). */
const LIGHT = {
  red: "#b42318", green: "#2a7130", yellow: "#845600", blue: "#1d58b8", magenta: "#8b3aa8", cyan: "#0a6874",
  brightRed: "#a8361f", brightGreen: "#22743a", brightYellow: "#8a5c00", brightBlue: "#2356c4", brightMagenta: "#8f40ab", brightCyan: "#0b6e7c",
};
const ACCENT_TINT = 0.15;  // how far each ANSI colour leans toward the family's accent: enough to belong, not enough to blur hues

/**
 * Pure function. Mix two #rrggbb colours: `amount` 0 gives a, 1 gives b.
 *
 * @example mixHex("#000000", "#ffffff", 0.5) // "#808080"
 * @example mixHex("#ff0000", "#0000ff", 0.25) // "#bf0040"
 */
export function mixHex(a, b, amount) {
  const channels = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
  const [ca, cb] = [channels(a), channels(b)];
  return "#" + ca.map((value, k) => Math.round(value + (cb[k] - value) * amount).toString(16).padStart(2, "0")).join("");
}

/**
 * Pure function. The xterm theme for the current family and mode.
 *
 * @param {Record<string, string>} tokens - #rrggbb values of --background, --text, --muted, --accent, --selection, --strong-line
 * @param {"light" | "dark"} mode
 * @returns {import("@xterm/xterm").ITheme}
 *
 * @example terminalTheme({"--background": "#0e1117", "--text": "#e4e8f0", "--muted": "#98a3b8", "--accent": "#7aa2f7",
 *   "--selection": "#283651", "--strong-line": "#45536a"}, "dark").background // "#0e1117"
 */
export function terminalTheme(tokens, mode) {
  const base = mode === "light" ? LIGHT : DARK;
  const tinted = Object.fromEntries(Object.entries(base).map(([name, hex]) => [name, mixHex(hex, tokens["--accent"], ACCENT_TINT)]));
  return {
    background: tokens["--background"], foreground: tokens["--text"],
    cursor: tokens["--accent"], cursorAccent: tokens["--background"],
    selectionBackground: tokens["--selection"], selectionInactiveBackground: tokens["--selection"],
    scrollbarSliderBackground: mixHex(tokens["--strong-line"], tokens["--background"], 0.4),
    scrollbarSliderHoverBackground: tokens["--strong-line"], scrollbarSliderActiveBackground: tokens["--accent"],
    black: tokens["--strong-line"], brightBlack: tokens["--muted"],
    white: tokens["--muted"], brightWhite: tokens["--text"],
    ...tinted,
  };
}
