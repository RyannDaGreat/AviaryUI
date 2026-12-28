/**
 * App-wide UI state (not per document): the tool, its style, panes, theme. Remembered in localStorage per browser.
 */

export const TOOLS = [
  {id: "select", label: "Select", icon: "mdi:cursor-default-outline", key: "v"},
  {id: "hand", label: "Hand", icon: "mdi:hand-back-right-outline", key: "h"},
  {id: "highlight", label: "Highlight", icon: "mdi:marker", key: "y", markup: true},
  {id: "underline", label: "Underline", icon: "mdi:format-underline", key: "u", markup: true},
  {id: "strikeout", label: "Strike out", icon: "mdi:format-strikethrough-variant", key: "k", markup: true},
  {id: "note", label: "Sticky note", icon: "mdi:comment-text-outline", key: "n"},
  {id: "freetext", label: "Text box", icon: "mdi:format-text", key: "t"},
  {id: "ink", label: "Pen", icon: "mdi:draw", key: "p"},
  {id: "shape", label: "Shape", icon: "mdi:shape-outline", key: "r"},
  {id: "stamp", label: "Stamp", icon: "mdi:stamper", key: "s"},
];

export const COLORS = [
  {value: "yellow", label: "Yellow", rgb: [1, 0.85, 0.2]},
  {value: "green", label: "Green", rgb: [0.42, 0.85, 0.38]},
  {value: "blue", label: "Blue", rgb: [0.3, 0.6, 1]},
  {value: "pink", label: "Pink", rgb: [1, 0.45, 0.7]},
  {value: "orange", label: "Orange", rgb: [1, 0.55, 0.15]},
  {value: "red", label: "Red", rgb: [0.88, 0.16, 0.16]},
  {value: "purple", label: "Purple", rgb: [0.55, 0.35, 0.9]},
  {value: "navy", label: "Navy", rgb: [0.1, 0.2, 0.45]},
  {value: "black", label: "Black", rgb: [0.1, 0.1, 0.1]},
];

export const WIDTHS = [0.5, 1, 2, 3, 4, 6, 8, 12].map(value => ({value, label: `${value} pt`}));
export const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72].map(value => ({value, label: `${value} pt`}));
export const SHAPES = [
  {value: "rect", label: "Box", icon: "mdi:rectangle-outline"},
  {value: "ellipse", label: "Ellipse", icon: "mdi:ellipse-outline"},
  {value: "line", label: "Line", icon: "mdi:vector-line"},
  {value: "arrow", label: "Arrow", icon: "mdi:arrow-top-right"},
];
export const FAMILIES = ["tide", "nocturne", "whiteboard", "graphite", "sandstone", "loam"].map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}));

/** Each tool's starting colour: markers yellow, underline green, strike red, pens and shapes red, notes yellow, text navy. */
const DEFAULT_TOOL_COLORS = {highlight: "yellow", underline: "green", strikeout: "red", note: "yellow", freetext: "navy", ink: "blue", shape: "red", stamp: "red"};
const STORE_KEY = "penguin-pdf-ui";

/**
 * Query. The remembered UI settings, or {} when there are none or storage is blocked (a sandboxed preview frame).
 * @returns {object}
 */
function remembered() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}");
  } catch (error) {
    console.warn("Penguin PDF: settings not read from localStorage:", error.message);
    return {};
  }
}

const params = new URLSearchParams(location.search);
const saved = remembered();

export const ui = $state({
  tool: "select",
  toolColors: {...DEFAULT_TOOL_COLORS, ...saved.toolColors},
  width: saved.width ?? 2,
  fontSize: saved.fontSize ?? 14,
  opacity: saved.opacity ?? 1,
  stamp: saved.stamp ?? "APPROVED",
  margin: params.has("margin") ? (params.get("margin") === "none" ? null : params.get("margin")) : "margin" in saved ? saved.margin : "pages",  // the left margin's tab: pages | outline | find | comments; null: closed (?margin=none; a closed margin stays closed)
  shape: saved.shape ?? "rect",  // which shape the shape tool draws: rect | ellipse | line | arrow
  fill: saved.fill ?? false,  // new shapes and text boxes get a fill
  zen: false,  // only the page: margin and docks hidden
  family: params.get("family") ?? saved.family ?? "tide",
  theme: params.get("theme") ?? saved.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
  author: saved.author ?? "Penguin",
  popover: null,  // {pageKey, id}: the comment editor of an annotation is open
  space: false,  // Space held: drag pans in any tool
});

/** Command. Remember the UI settings (not the tool: every visit starts in Select). */
export function rememberUi() {
  const {toolColors, width, fontSize, opacity, stamp, margin, shape, fill, family, theme, author} = ui;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({toolColors, width, fontSize, opacity, stamp, margin, shape, fill, family, theme, author}));
  } catch (error) {
    console.warn("Penguin PDF: settings not saved to localStorage:", error.message);
  }
}

/**
 * Pure function. The RGB of a named colour.
 * @param {string} name - COLORS value
 * @returns {number[]} [r, g, b] in 0..1
 * @example colorRgb("red") // [0.88, 0.16, 0.16]
 */
export const colorRgb = name => (COLORS.find(c => c.value === name) ?? COLORS[0]).rgb;

/**
 * Pure function. A CSS colour from a PDF colour.
 * @param {number[]} rgb - [r, g, b] in 0..1
 * @returns {string}
 * @example cssColor([1, 0.5, 0]) // "rgb(255 128 0)"
 */
export const cssColor = rgb => `rgb(${rgb.map(v => Math.round(v * 255)).join(" ")})`;

/**
 * Pure function. The COLORS name of an RGB, or "" when it is not one of them.
 * @param {number[]} rgb
 * @returns {string}
 * @example colorName([0.88, 0.16, 0.16]) // "red"
 */
export const colorName = rgb => COLORS.find(c => c.rgb.every((v, i) => Math.abs(v - rgb[i]) < 0.01))?.value ?? "";
