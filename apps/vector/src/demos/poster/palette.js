/**
 * The Perigee design system: one palette and one type scale shared by the poster, the social square and the banner.
 * Perigee is an invented night-sky festival (stargazing, talks and ambient music on a dark-sky ridge).
 */

/** Sunset-to-midnight palette, dark to light. */
export const C = {
  ink: "#07051a",       // ground, deepest shadow
  night: "#0d0a2b",     // zenith
  indigo: "#1d1450",
  violet: "#45206e",
  plum: "#86297a",
  rose: "#e0457b",
  coral: "#ff6f59",
  amber: "#ffa64d",
  gold: "#ffd56b",
  cream: "#fbefd5",     // type and starlight
  teal: "#46d3c6",      // the one cool accent (moon, links)
};

/** Type families (all bundled in fonts.js). */
export const F = {
  display: "Bebas Neue",        // the PERIGEE wordmark
  serif: "DM Serif Display",    // italic sublines
  number: "Fraunces",           // edition number
  sans: "Inter",                // body copy
  grotesk: "Space Grotesk",     // text on the orbit path, sticker label
  mono: "JetBrains Mono",       // meta rows, labels, captions
};

/** Bebas Neue's cap height as a fraction of the font size (from the font's OS/2 table: 700 / 1000). */
export const BEBAS_CAP = 0.7;

/** Advance width of "PERIGEE" in Bebas Neue at size 1 (measured with opentype.js: 738.3 px at size 300). */
export const PERIGEE_WIDTH_PER_SIZE = 738.3 / 300;

/** The swatches the document shows in its swatch row. */
export const SWATCHES = [C.ink, C.night, C.indigo, C.violet, C.plum, C.rose, C.coral, C.amber, C.gold, C.cream, C.teal, "#ffffff"];
