/**
 * The playlist's canvas colours and font, read from the theme tokens. Read again after every theme change.
 */
import {readColors, readFont, readLength} from "./themeProbe.js";

/** Fill of every second track row: a quiet step between the pane and the panel colour. */
const ALT_ROW_MIX = "color-mix(in srgb, var(--panel) 45%, var(--background))";
/** Tint of the loop region over the grid. */
const LOOP_TINT_MIX = "color-mix(in srgb, var(--accent) 12%, transparent)";
/** Fill of the ruler's loop bar. */
const LOOP_BAR_MIX = "color-mix(in srgb, var(--accent) 35%, var(--panel))";

/**
 * Query. Colours, font and unit sizes for drawing the playlist.
 *
 * @returns {{color: Record<string, string>, font: {family: string, small: number}, step: number, square: number}} step: px of one square minus its shared line; square: px of one square
 */
export function readPlaylistTheme() {
  return {
    color: readColors({
      background: "var(--background)", rowAlt: ALT_ROW_MIX, panel: "var(--panel)", line: "var(--line)", strongLine: "var(--strong-line)",
      gridStep: "var(--grid-line)", gridBeat: "var(--grid-beat)", gridBar: "var(--grid-bar)", text: "var(--text)", muted: "var(--muted)",
      accent: "var(--accent)", accentContrast: "var(--accent-contrast)", playhead: "var(--playhead)", loopTint: LOOP_TINT_MIX, loopBar: LOOP_BAR_MIX,
    }),
    font: readFont(),
    step: readLength("var(--toolbar-step)"),
    square: readLength("var(--toolbar-height)"),
  };
}
