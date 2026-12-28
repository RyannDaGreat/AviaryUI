/**
 * Presentation themes: a colour scheme and a heading/body font pair. A theme's look on the slide (backgrounds and
 * decorations) lives in the slide master built from it (masters.js, keyed by `decor`). Element colours may name a theme
 * slot ("accent1", "text"…) instead of a hex value, so switching the theme recolours the whole deck.
 *
 * Each theme offers colour variants (a light, a dark and alternative palettes of the same design). The first variant is
 * the theme's default. A deck stores the chosen colours in deck.theme.colors and the variant id in deck.theme.variant
 * ("custom" once the user edits a colour slot).
 */

/** The theme colour slots, in the order the colour picker shows them. */
export const THEME_SLOTS = ["background", "surface", "text", "muted", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6"];

/**
 * Pure function. A colour scheme from its ten slot values, in THEME_SLOTS order.
 *
 * @param {string} name - variant name, e.g. "Polar night"
 * @param {string[]} hexes - ten "#rrggbb" values: background, surface, text, muted, accent1…accent6
 * @returns {{id: string, name: string, colors: object}}
 *
 * @example scheme("Ink", ["#000000", "#111111", "#ffffff", "#999999", "#1", "#2", "#3", "#4", "#5", "#6"]).colors.text // "#ffffff"
 * @example scheme("Polar night", Array(10).fill("#000000")).id // "polar-night"
 */
export function scheme(name, hexes) {
  if (hexes.length !== THEME_SLOTS.length) throw new Error(`Scheme "${name}" needs ${THEME_SLOTS.length} colours, got ${hexes.length}`);
  return {id: name.toLowerCase().replace(/\s+/g, "-"), name, colors: Object.fromEntries(THEME_SLOTS.map((slot, i) => [slot, hexes[i]]))};
}

/** Built-in themes. `decor` names the master decoration style masters.js draws; `variants[0]` is the default palette. */
const THEME_DEFS = [
  {id: "aurora", name: "Aurora", decor: "aurora", fonts: {heading: "Montserrat", body: "Inter"}, variants: [
    scheme("Polar night", ["#0f1424", "#1a2238", "#f2f5ff", "#a9b3d1", "#7c9cff", "#4fd1c5", "#f6ad55", "#f687b3", "#9f7aea", "#68d391"]),
    scheme("Daybreak", ["#f5f7ff", "#e6ebfa", "#172040", "#5a6488", "#4a63e0", "#0fa3a0", "#e08a1e", "#d6457f", "#7a4fd6", "#2f9e5b"]),
    scheme("Borealis", ["#07161a", "#0f262b", "#eafff8", "#94bdb3", "#3ee8b0", "#8be04e", "#c58bff", "#ff9f6e", "#4fb3ff", "#ffd166"]),
    scheme("Magenta sky", ["#160d22", "#24173a", "#fbf2ff", "#bba7cf", "#ff6ad5", "#8c7bff", "#4ddbe0", "#ffc65c", "#ff8a7a", "#7ee0a0"]),
  ]},
  {id: "paper", name: "Paper", decor: "rule", fonts: {heading: "Playfair Display", body: "Lora"}, variants: [
    scheme("Cream", ["#fbf8f2", "#f1ebdf", "#2b2622", "#7a6f64", "#b5452f", "#2f6f73", "#d39b2a", "#5b4a8b", "#6d8b3a", "#8c5a3c"]),
    scheme("Ink", ["#1d1a17", "#2a2622", "#f1e9dc", "#a99c8b", "#e0775c", "#6fb3b0", "#e2b552", "#a493d6", "#9dbb6a", "#c98e6c"]),
    scheme("Sepia", ["#f3e7d3", "#e7d6ba", "#3b2a1c", "#7d6650", "#8f3b1f", "#3f6a5a", "#b8862b", "#6a4a7a", "#5f7a34", "#9c5b34"]),
    scheme("Newsprint", ["#f4f4f0", "#e6e6e0", "#1e1f22", "#6b6d70", "#1f4e8c", "#b33a3a", "#c58f1c", "#3c7a5a", "#6b4c9a", "#555c66"]),
  ]},
  {id: "studio", name: "Studio", decor: "band", fonts: {heading: "Space Grotesk", body: "Inter"}, variants: [
    scheme("Signal", ["#ffffff", "#f2f4f7", "#16181d", "#5d6470", "#ff5a36", "#1f6feb", "#ffb800", "#00a884", "#8b5cf6", "#ef4f91"]),
    scheme("Night shift", ["#121418", "#1d2026", "#f3f4f6", "#9aa1ad", "#ff6b47", "#4d8dff", "#ffc533", "#1fc79a", "#a07cff", "#ff6fae"]),
    scheme("Cobalt", ["#ffffff", "#eef2fb", "#0e1630", "#56607a", "#2448ff", "#ff4d6d", "#00b3a4", "#ffb300", "#7a3cff", "#0f9d58"]),
    scheme("Mint", ["#f4fbf8", "#e2f2ea", "#10261d", "#4d6b5e", "#00a37a", "#ff6b35", "#3a6df0", "#e0b400", "#b0469b", "#2f8f9d"]),
  ]},
  {id: "nebula", name: "Nebula", decor: "orbs", fonts: {heading: "Poppins", body: "Poppins"}, variants: [
    scheme("Violet", ["#120b1f", "#1e1433", "#f7f1ff", "#b9a8d6", "#c084fc", "#f472b6", "#60a5fa", "#fbbf24", "#34d399", "#fb7185"]),
    scheme("Deep space", ["#070b1d", "#10183a", "#eef3ff", "#9aa8d8", "#5b8cff", "#39d0ff", "#ff7ad9", "#ffd36b", "#7df0b5", "#ff8a65"]),
    scheme("Supernova", ["#1a0a10", "#2b131c", "#fff1f3", "#d0a3ae", "#ff5f7e", "#ffb347", "#b388ff", "#4fd6ff", "#ffe066", "#66e3a8"]),
    scheme("Lavender", ["#f6f2ff", "#ebe3fb", "#22153d", "#6f5f8f", "#8a4fe0", "#e0458c", "#3a7be0", "#d89a00", "#1f9d73", "#e0603a"]),
  ]},
  {id: "fjord", name: "Fjord", decor: "wave", fonts: {heading: "DM Serif Display", body: "Inter"}, variants: [
    scheme("Glacier", ["#eef4f6", "#dbe7eb", "#12303a", "#4f6b74", "#0f6e84", "#e07a5f", "#3d9970", "#f2cc8f", "#81639c", "#c8553d"]),
    scheme("Midnight", ["#0c1e26", "#133039", "#e8f4f6", "#8fb0b8", "#4fc0d6", "#f29b7f", "#6cc79b", "#f2d49b", "#b39ddb", "#ff8a65"]),
    scheme("Harbour", ["#f7f1e8", "#ece2d2", "#1f2f36", "#5f6d70", "#1d6f8c", "#d9643f", "#4f8a55", "#e0a93b", "#7d5f9b", "#b54a3a"]),
    scheme("Pine", ["#eef3ee", "#dce7dd", "#15281f", "#50665a", "#2f6b4f", "#c9703d", "#3d7ea6", "#d6a83b", "#8a5a8f", "#a8443a"]),
  ]},
  {id: "noir", name: "Noir", decor: "frame", fonts: {heading: "Bebas Neue", body: "Montserrat"}, variants: [
    scheme("Gold", ["#0b0b0c", "#18181a", "#f4f1ea", "#9b978e", "#e9c46a", "#e76f51", "#2a9d8f", "#f4a261", "#8ab17d", "#b5838d"]),
    scheme("Crimson", ["#0d0a0b", "#1b1517", "#f6efec", "#a39591", "#e0414f", "#f0b65e", "#6aa3b5", "#e88a6a", "#9bb88a", "#b58fb0"]),
    scheme("Silver screen", ["#f4f2ee", "#e6e2db", "#121212", "#6a665f", "#b8892b", "#b5402a", "#1f6f66", "#c76f2c", "#556b3e", "#7a4f5a"]),
    scheme("Emerald", ["#08110e", "#13201b", "#eef5f0", "#8fa69b", "#3ecf8e", "#e9c46a", "#e76f51", "#5aa9e6", "#c49bff", "#f4a261"]),
  ]},
  {id: "meadow", name: "Meadow", decor: "corner", fonts: {heading: "Merriweather", body: "Merriweather"}, variants: [
    scheme("Spring", ["#f6f8ef", "#e7eddb", "#233021", "#5f6d58", "#4c8c4a", "#c9822b", "#3a7ca5", "#b84a62", "#7d6b9d", "#8fa33b"]),
    scheme("Dusk", ["#141a12", "#1f281c", "#eef3e6", "#a3b096", "#8cc56a", "#e8a54a", "#6fb0d6", "#e07a8c", "#b49ad6", "#c7d35a"]),
    scheme("Autumn", ["#fbf4e9", "#f1e3cd", "#3a2618", "#7b6250", "#c25e2a", "#7d8a2e", "#b8892b", "#8f3b4a", "#4f6f8f", "#a3502a"]),
    scheme("Lavender field", ["#f6f4fa", "#e8e3f1", "#2a2438", "#6b6380", "#7a5fb5", "#5f9a5a", "#d08a3a", "#c25a7a", "#3f7fa8", "#9aa83b"]),
  ]},
  {id: "blueprint", name: "Blueprint", decor: "grid", fonts: {heading: "JetBrains Mono", body: "Space Grotesk"}, variants: [
    scheme("Classic", ["#0d2b52", "#123a6b", "#e8f1ff", "#9fbbe0", "#5ec8ff", "#ffd166", "#ef476f", "#06d6a0", "#c3a6ff", "#ff9f6b"]),
    scheme("Whiteprint", ["#f5f8fc", "#e4ecf6", "#0d2b52", "#5a7394", "#1f6fd1", "#e07b00", "#d1345b", "#0f9d7a", "#7a52cc", "#e05a2b"]),
    scheme("Terminal", ["#07110b", "#0e1f15", "#d6ffe4", "#7fb894", "#39ff88", "#ffd447", "#ff5c7a", "#4fd1ff", "#c39bff", "#ff9f43"]),
    scheme("Graphite", ["#1c1f24", "#262a31", "#eef1f5", "#9aa3b0", "#6cb8ff", "#ffcf5c", "#ff6b81", "#43d6a5", "#b69cff", "#ff9966"]),
  ]},
  {id: "ember", name: "Ember", decor: "sunset", fonts: {heading: "Montserrat", body: "Lora"}, variants: [
    scheme("Dusk", ["#1b1216", "#2a1c21", "#fff3ea", "#c9a99a", "#ff7a45", "#ff3d7f", "#ffc145", "#8f6bff", "#3ec1b8", "#ffa98a"]),
    scheme("Daylight", ["#fff7f0", "#fbe6d6", "#2b1a14", "#7f5f50", "#e8541e", "#d61f69", "#d99a00", "#6a45d9", "#148f86", "#c06040"]),
    scheme("Desert", ["#f6ead8", "#ead6b8", "#3a2416", "#80654f", "#c4561d", "#8c3b5e", "#d99a2b", "#3e6f8f", "#6e8a3a", "#a0472a"]),
    scheme("Coral night", ["#0f1a24", "#182838", "#f2f6fa", "#9db0c2", "#ff7f6a", "#ffb36b", "#4fd1c5", "#f687b3", "#8fa8ff", "#ffd96b"]),
  ]},
  {id: "pop", name: "Pop", decor: "confetti", fonts: {heading: "Poppins", body: "Inter"}, variants: [
    scheme("Sunny", ["#fffdf5", "#fff2c2", "#1d1b2e", "#5f5a78", "#ff4f7b", "#2bb5ff", "#ffc400", "#23c483", "#8d5cff", "#ff8a3d"]),
    scheme("Bubblegum", ["#fff3f8", "#ffdcea", "#2a1630", "#7a5a80", "#ff3d8b", "#6a5cff", "#00c2b8", "#ffb400", "#ff7a59", "#2a9df4"]),
    scheme("Arcade", ["#16122b", "#231c42", "#fdfbff", "#b2a8d8", "#ff5fa2", "#3ee0ff", "#ffe14d", "#4dff9a", "#b388ff", "#ff9f45"]),
    scheme("Lagoon", ["#f2fbfb", "#d4f1f0", "#0f2a33", "#4f6e75", "#00a6a6", "#ff6f59", "#ffbe0b", "#3a86ff", "#8338ec", "#06d6a0"]),
  ]},
  {id: "swiss", name: "Swiss", decor: "swiss", fonts: {heading: "Inter", body: "Inter"}, variants: [
    scheme("Red", ["#ffffff", "#f1f1f1", "#111111", "#666666", "#e3051b", "#111111", "#0057b8", "#ffb000", "#00875a", "#8a8a8a"]),
    scheme("Black", ["#0e0e0e", "#1c1c1c", "#f5f5f5", "#9a9a9a", "#ff2a3d", "#f5f5f5", "#3d8bff", "#ffc233", "#29c27f", "#7a7a7a"]),
    scheme("Blue", ["#ffffff", "#eef1f6", "#0b1220", "#5c6577", "#0047ff", "#0b1220", "#ff3b30", "#ffcc00", "#00a86b", "#8a93a6"]),
    scheme("Yellow", ["#ffd400", "#f2c800", "#111111", "#4a4200", "#111111", "#e3051b", "#ffffff", "#0057b8", "#00875a", "#6b5d00"]),
  ]},
  {id: "atelier", name: "Atelier", decor: "arches", fonts: {heading: "Playfair Display", body: "Montserrat"}, variants: [
    scheme("Terracotta", ["#f7efe6", "#efe0d0", "#3b2a22", "#866d5e", "#c8643b", "#6f8f72", "#d9a441", "#9c5a6b", "#4f7a8a", "#b5835a"]),
    scheme("Clay night", ["#231915", "#33251f", "#f6ebe2", "#b8a093", "#e88a5f", "#9cc0a0", "#f0c36a", "#d68a9b", "#85b3c2", "#d9a77d"]),
    scheme("Olive", ["#f2f0e4", "#e4e0cc", "#2d2c1f", "#77735a", "#6f7a3a", "#c0703f", "#b89b3b", "#8a5a6b", "#4a6f7a", "#9a7a4a"]),
    scheme("Blush", ["#fbf1ef", "#f3dfdb", "#3a2328", "#8a6a70", "#c45a6e", "#5f8a7a", "#d6a05a", "#7a5a9a", "#4f7f9f", "#b0735a"]),
  ]},
];

/** Built-in themes, each with its default colours (variants[0]) as `colors`. */
export const THEMES = THEME_DEFS.map(def => ({...def, colors: def.variants[0].colors, variant: def.variants[0].id}));

/** Heading/body font pairs offered by the Design tab (each theme's own pair, then extra pairings). */
export const FONT_PAIRS = [
  ...THEME_DEFS.map(def => ({id: def.id, name: `${def.fonts.heading} / ${def.fonts.body}`, ...def.fonts})),
  {id: "editorial", name: "DM Serif Display / Lora", heading: "DM Serif Display", body: "Lora"},
  {id: "poster", name: "Bebas Neue / Inter", heading: "Bebas Neue", body: "Inter"},
  {id: "notebook", name: "Caveat / Poppins", heading: "Caveat", body: "Poppins"},
  {id: "technical", name: "Space Grotesk / JetBrains Mono", heading: "Space Grotesk", body: "JetBrains Mono"},
].filter((pair, i, all) => all.findIndex(other => other.name === pair.name) === i);

/**
 * Pure function. A deep copy of the built-in theme with this id, without its variant list (that is what a deck
 * stores), in one of its colour variants.
 *
 * @param {string} id - Theme id, e.g. "paper"
 * @param {string} [variantId] - one of the theme's variants (default: its first)
 * @returns {object}
 *
 * @example themeById("paper").fonts.heading // "Playfair Display"
 * @example themeById("paper", "ink").colors.background // "#1d1a17"
 * @example themeById("paper").variants // undefined
 */
export function themeById(id, variantId) {
  const theme = THEMES.find(item => item.id === id);
  if (!theme) throw new Error(`Unknown theme "${id}"`);
  const variant = variantId ? theme.variants.find(v => v.id === variantId) : theme.variants[0];
  if (!variant) throw new Error(`Theme "${id}" has no variant "${variantId}"`);
  const {variants, ...rest} = theme;
  return structuredClone({...rest, colors: variant.colors, variant: variant.id});
}

/**
 * Pure function. The colour variants of a built-in theme ([] for a theme id that is not built in).
 *
 * @param {string} id
 * @returns {{id: string, name: string, colors: object}[]}
 *
 * @example variantsOf("noir").map(v => v.name)[1] // "Crimson"
 * @example variantsOf("unknown") // []
 */
export function variantsOf(id) {
  return THEMES.find(item => item.id === id)?.variants ?? [];
}

/**
 * Pure function. The id of the variant whose colours equal these, or "custom".
 *
 * @param {string} id - theme id
 * @param {object} colors
 * @returns {string}
 *
 * @example variantOfColors("noir", themeById("noir", "crimson").colors) // "crimson"
 * @example variantOfColors("noir", {...themeById("noir").colors, text: "#123456"}) // "custom"
 */
export function variantOfColors(id, colors) {
  return variantsOf(id).find(v => THEME_SLOTS.every(slot => v.colors[slot] === colors[slot]))?.id ?? "custom";
}

/**
 * Pure function. Relative luminance of a "#rrggbb" colour (WCAG), 0 (black) to 1 (white).
 *
 * @param {string} hex
 * @returns {number}
 *
 * @example luminance("#ffffff") // 1
 * @example luminance("#000000") // 0
 */
export function luminance(hex) {
  const channel = i => {
    const v = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;  // the sRGB transfer curve, as WCAG defines it
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

/**
 * Pure function. Whether a colour scheme is dark (its background darker than mid grey).
 *
 * @param {{background: string}} colors
 * @returns {boolean}
 *
 * @example isDark({background: "#0f1424"}) // true
 * @example isDark({background: "#fbf8f2"}) // false
 */
export function isDark(colors) {
  const MID = 0.18;  // luminance of mid grey (#777): above it black text reads better than white
  return luminance(colors.background) < MID;
}

/**
 * Pure function. Resolve an element colour to a CSS colour: a theme slot name becomes the theme's hex, "slot/NN"
 * mixes the slot with transparency (NN percent opacity), a hex or CSS colour passes through.
 *
 * @param {string|null|undefined} color - "#ff0000", "accent1", "accent1/40" or null
 * @param {{colors: object}} theme
 * @returns {string|null}
 *
 * @example resolveColor("accent1", {colors: {accent1: "#7c9cff"}}) // "#7c9cff"
 * @example resolveColor("text/50", {colors: {text: "#000000"}}) // "#00000080"
 * @example resolveColor("#123456", {colors: {}}) // "#123456"
 * @example resolveColor(null, {colors: {}}) // null
 */
export function resolveColor(color, theme) {
  if (!color) return null;
  const [name, alpha] = color.split("/");
  const base = theme.colors[name] ?? name;
  if (alpha === undefined) return base;
  const byte = Math.round(Number(alpha) / 100 * 255).toString(16).padStart(2, "0");
  return base.startsWith("#") && base.length === 7 ? base + byte : `color-mix(in srgb, ${base} ${alpha}%, transparent)`;
}

/**
 * Pure function. Resolve a run font: "heading" and "body" name the theme fonts, anything else is a family.
 *
 * @param {string|undefined} font
 * @param {{fonts: {heading: string, body: string}}} theme
 * @returns {string}
 *
 * @example resolveFont("heading", {fonts: {heading: "Lora", body: "Inter"}}) // "Lora"
 * @example resolveFont("Caveat", {fonts: {heading: "Lora", body: "Inter"}}) // "Caveat"
 * @example resolveFont(undefined, {fonts: {heading: "Lora", body: "Inter"}}) // "Inter"
 */
export function resolveFont(font, theme) {
  if (!font || font === "body") return theme.fonts.body;
  if (font === "heading") return theme.fonts.heading;
  return font;
}
