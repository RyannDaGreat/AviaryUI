/**
 * Nightjar Observatory: the fictional brand of the logo exploration demo. Its palette, type roles and copy, shared by
 * the marks (marks.js) and the sheet layout (../logos.js).
 */

/** The identity palette: name → colour. The first six are shown as chips on the sheet. */
export const PALETTE = {
  midnight: "#141b34",
  indigo: "#2e3a6e",
  dusk: "#e0714a",
  moonlight: "#f2c46d",
  mist: "#ece6d8",
  lichen: "#6f9a8d",
};

/** Neutrals for the sheet itself (not part of the identity). */
export const SHEET = {
  paper: "#f5f1e8",
  card: "#fbf9f3",
  hairline: "#ddd5c4",
  ink: "#1b2033",
  muted: "#737583",
  deep: "#0e1428",
};

/** Type roles: the three bundled families the identity uses. */
export const TYPE = {
  display: "DM Serif Display",
  text: "Inter",
  data: "JetBrains Mono",
  label: "Space Grotesk",
  poster: "Bebas Neue",
  editorial: "Fraunces",
};

/** Palette chips in display order: [key, name, role]. */
export const CHIPS = [
  ["midnight", "Midnight", "Primary ground"],
  ["indigo", "Indigo", "Sky gradient"],
  ["dusk", "Dusk", "Accent"],
  ["moonlight", "Moonlight", "Mark & highlights"],
  ["mist", "Mist", "Paper"],
  ["lichen", "Lichen", "Wayfinding"],
];

export const BRAND = {
  name: "Nightjar",
  descriptor: "OBSERVATORY",
  full: "Nightjar Observatory",
  tagline: "Public observatory & dark-sky park · Est. 1931",
};
