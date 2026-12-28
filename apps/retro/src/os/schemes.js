/*
  Colour schemes: named sets of the --r-* colour tokens a skin reads (see os/ui/retro.css for the token list).
  "default" leaves the skin's own colours. The control panel's Appearance tab picks one; settings.colors overrides
  single tokens on top. All scheme names are original.
*/

const FLOE = [
  {id: "default", name: "Floe Standard", vars: {}},
  {id: "glacier", name: "Glacier", vars: {"--r-desktop": "#5a8fb0", "--r-face": "#c4d4dc", "--r-hilight": "#e4eef2", "--r-shadow": "#7a96a4",
    "--r-title-a": "#1a5a7a", "--r-title-b": "#5aa8c8", "--r-select": "#1a5a7a", "--r-inactive-a": "#7a96a4", "--r-inactive-b": "#a8bcc6"}},
  {id: "spruce", name: "Spruce", vars: {"--r-desktop": "#2f5e3a", "--r-face": "#a8bca0", "--r-hilight": "#ccdcc6", "--r-shadow": "#5f7a58",
    "--r-title-a": "#1e4a28", "--r-title-b": "#4f8a50", "--r-select": "#2f6a38", "--r-inactive-a": "#5f7a58", "--r-inactive-b": "#8aa082"}},
  {id: "plum", name: "Plum", vars: {"--r-desktop": "#4a2f5a", "--r-face": "#b8a8bc", "--r-hilight": "#d8ccdc", "--r-shadow": "#76607c",
    "--r-title-a": "#4a1f5a", "--r-title-b": "#9a5aaa", "--r-select": "#5a2f6a", "--r-inactive-a": "#76607c", "--r-inactive-b": "#a08aa6"}},
  {id: "sandbar", name: "Sandbar", vars: {"--r-desktop": "#a88c5a", "--r-face": "#d8ccb0", "--r-hilight": "#ece4d2", "--r-shadow": "#94866a",
    "--r-title-a": "#8a5a1e", "--r-title-b": "#c89a5a", "--r-select": "#8a5a1e", "--r-inactive-a": "#94866a", "--r-inactive-b": "#bcae92"}},
  {id: "rainy", name: "Rainy Day", vars: {"--r-desktop": "#4a5a6a", "--r-face": "#a8b0b8", "--r-hilight": "#ccd2d8", "--r-shadow": "#6a7480",
    "--r-title-a": "#2a3a4a", "--r-title-b": "#6a7a8a", "--r-select": "#3a4a5a", "--r-inactive-a": "#6a7480", "--r-inactive-b": "#8c96a0"}},
  {id: "coral", name: "Coral Reef", vars: {"--r-desktop": "#c86a5a", "--r-face": "#dcc4bc", "--r-hilight": "#f0e2dc", "--r-shadow": "#a07a70",
    "--r-title-a": "#a83a2a", "--r-title-b": "#e88a6a", "--r-select": "#a83a2a", "--r-inactive-a": "#a07a70", "--r-inactive-b": "#c4a49a"}},
  {id: "midnight", name: "Polar Night (high contrast)", vars: {"--r-desktop": "#000000", "--r-face": "#000000", "--r-light": "#ffffff", "--r-hilight": "#808080",
    "--r-shadow": "#808080", "--r-dark": "#ffffff", "--r-text": "#ffffff", "--r-window": "#000000", "--r-window-text": "#ffffff",
    "--r-title-a": "#800080", "--r-title-b": "#800080", "--r-select": "#008000", "--r-inactive-a": "#008000", "--r-inactive-b": "#008000", "--r-inactive-text": "#ffffff"}},
];

export const SCHEMES = {
  floe95: FLOE,
  floe98: FLOE,
  pebble: [
    {id: "default", name: "Platinum", vars: {}},
    {id: "lavender", name: "Lavender", vars: {"--r-select": "#5a4a9a", "--r-face": "#d4d0e4", "--r-hilight": "#ecebf6"}},
    {id: "teal", name: "Lagoon", vars: {"--r-select": "#1a7a7a", "--r-face": "#cfe0dc", "--r-hilight": "#eaf4f2"}},
    {id: "bw", name: "Black & White", vars: {"--r-select": "#000000", "--r-face": "#ffffff", "--r-hilight": "#ffffff", "--r-shadow": "#000000"}},
  ],
  floexb: [
    {id: "default", name: "Glacier Blue", vars: {}},
    {id: "moss", name: "Olive Moss", vars: {"--r-title-a": "#7a8a4a", "--r-title-b": "#a8b86e", "--r-select": "#7a8a3a",
      "--r-inactive-a": "#b0b890", "--r-inactive-b": "#cad0b0", "--r-inactive-text": "#f4f6ea"}},
    {id: "frost", name: "Silver Frost", vars: {"--r-title-a": "#9aa4b8", "--r-title-b": "#d0d6e2", "--r-title-text": "#1a1a2a", "--r-select": "#6a7488",
      "--r-inactive-a": "#c4c8d2", "--r-inactive-b": "#dcdfe6", "--r-inactive-text": "#7a7e8a", "--xb-title-shadow": "#eef0f6"}},  // dark title text: a light shadow
  ],
};

/**
 * Pure function. Inline style text for a skin's scheme plus the user's single-colour overrides.
 *
 * Examples:
 *   schemeStyle("floe95", {scheme: "default", colors: {"--r-desktop": "#336699"}}) // "--r-desktop:#336699;"
 *   schemeStyle("floe95", {scheme: "spruce", colors: {}}).startsWith("--r-desktop:#2f5e3a;")   // true
 */
export function schemeStyle(skin, settings) {
  const scheme = SCHEMES[skin]?.find(s => s.id === settings.scheme) ?? {vars: {}};
  return Object.entries({...scheme.vars, ...settings.colors}).map(([key, value]) => `${key}:${value};`).join("");
}
