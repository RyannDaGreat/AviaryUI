/**
 * Colour palettes and lighting presets.
 * A palette is the four vec3 of a cosine palette: colour(t) = a + b * cos(2 pi (c * t + d)).
 */

/** Cosine palettes. `a` is the average colour, `b` the swing, `c` the speed per channel and `d` the phase. */
export const PALETTES = Object.freeze({
  ember: {name: "Ember", a: [0.55, 0.3, 0.2], b: [0.45, 0.35, 0.2], c: [1, 1, 1], d: [0, 0.15, 0.3]},
  ocean: {name: "Ocean", a: [0.2, 0.4, 0.55], b: [0.2, 0.3, 0.4], c: [1, 1, 1], d: [0.55, 0.6, 0.65]},
  aurora: {name: "Aurora", a: [0.35, 0.55, 0.5], b: [0.35, 0.45, 0.4], c: [1, 1, 0.8], d: [0.2, 0.5, 0.7]},
  gold: {name: "Gold", a: [0.6, 0.45, 0.2], b: [0.4, 0.3, 0.15], c: [1, 1, 1], d: [0, 0.1, 0.2]},
  orchid: {name: "Orchid", a: [0.55, 0.35, 0.6], b: [0.4, 0.3, 0.4], c: [1, 1, 1], d: [0.1, 0.25, 0.5]},
  chalk: {name: "Chalk", a: [0.62, 0.6, 0.57], b: [0.3, 0.3, 0.3], c: [1, 1, 1], d: [0, 0, 0]},
  neon: {name: "Neon", a: [0.5, 0.5, 0.5], b: [0.5, 0.5, 0.5], c: [1, 1, 1], d: [0, 0.33, 0.67]},
  candy: {name: "Candy", a: [0.7, 0.5, 0.6], b: [0.3, 0.4, 0.3], c: [1, 1, 0.5], d: [0.8, 0.9, 0.3]},
  forest: {name: "Forest", a: [0.3, 0.45, 0.25], b: [0.25, 0.3, 0.2], c: [1, 1, 1], d: [0.1, 0.25, 0.4]},
  ice: {name: "Ice", a: [0.6, 0.7, 0.8], b: [0.3, 0.3, 0.25], c: [1, 1, 1], d: [0.55, 0.6, 0.7]},
  lava: {name: "Lava", a: [0.35, 0.12, 0.08], b: [0.65, 0.4, 0.2], c: [0.8, 1, 1], d: [0, 0.2, 0.3]},
  dusk: {name: "Dusk", a: [0.45, 0.3, 0.45], b: [0.35, 0.3, 0.35], c: [1, 1, 0.8], d: [0.8, 0.6, 0.35]},
});

/**
 * Pure function. Palette colour at t, as 0..1 sRGB-ish channels.
 *
 * @param {string} key - Key of PALETTES
 * @param {number} t - Position along the palette
 * @returns {number[]} [r, g, b]
 *
 * @example paletteColor("chalk", 0).map(v => +v.toFixed(2)) // [0.92, 0.9, 0.87]
 */
export function paletteColor(key, t) {
  const {a, b, c, d} = PALETTES[key];
  return a.map((base, i) => Math.min(1, Math.max(0, base + b[i] * Math.cos(2 * Math.PI * (c[i] * t + d[i])))));
}

/**
 * Pure function. CSS linear-gradient text previewing a palette across `stops` samples of t in [0, 1].
 *
 * @param {string} key - Key of PALETTES
 * @param {number} [stops] - Number of colour stops
 * @returns {string}
 *
 * @example paletteGradient("neon", 2) // "linear-gradient(90deg, rgb(255 66 66) 0%, rgb(255 66 66) 100%)"
 */
export function paletteGradient(key, stops = 12) {
  const parts = Array.from({length: stops}, (_, i) => {
    const [r, g, b] = paletteColor(key, i / (stops - 1)).map(v => Math.round(v * 255));
    return `rgb(${r} ${g} ${b}) ${Math.round((i / (stops - 1)) * 100)}%`;
  });
  return `linear-gradient(90deg, ${parts.join(", ")})`;
}

/**
 * Lighting presets. Numbers go into `scene.n`, colours into `scene.colors`.
 * sunAz and sunEl are degrees (azimuth turns about the up axis, elevation is above the horizon).
 */
export const LIGHTING = Object.freeze({
  studio: {
    name: "Studio",
    n: {sunAz: 35, sunEl: 48, sunPower: 2.6, shadowSoft: 7, ambient: 0.75, aoStrength: 1.5, aoDist: 0.06, specular: 0.5, shininess: 40, rim: 0.35,
      fogDensity: 0.05, glowStrength: 0.15, glowWidth: 0.02, exposure: 1.05, contrast: 1.05, saturation: 1.05, vignette: 0.35},
    colors: {sun: "#fff1de", skyTop: "#1d2a44", skyHorizon: "#53627f", fog: "#26324a", glow: "#7aa2ff"},
  },
  noon: {
    name: "Noon",
    n: {sunAz: 120, sunEl: 68, sunPower: 3.0, shadowSoft: 10, ambient: 1.1, aoStrength: 1.3, aoDist: 0.06, specular: 0.35, shininess: 30, rim: 0.2,
      fogDensity: 0.04, glowStrength: 0.05, glowWidth: 0.015, exposure: 0.95, contrast: 1.02, saturation: 1.1, vignette: 0.15},
    colors: {sun: "#fffbee", skyTop: "#4f86d6", skyHorizon: "#bcd6f0", fog: "#a9c6e6", glow: "#ffffff"},
  },
  sunset: {
    name: "Sunset",
    n: {sunAz: 250, sunEl: 12, sunPower: 3.4, shadowSoft: 5, ambient: 0.7, aoStrength: 1.4, aoDist: 0.07, specular: 0.55, shininess: 22, rim: 0.5,
      fogDensity: 0.09, glowStrength: 0.3, glowWidth: 0.025, exposure: 1.0, contrast: 1.08, saturation: 1.15, vignette: 0.4},
    colors: {sun: "#ffb067", skyTop: "#31264f", skyHorizon: "#e8845a", fog: "#9a4a52", glow: "#ff8b4d"},
  },
  moonlit: {
    name: "Moonlit",
    n: {sunAz: 300, sunEl: 35, sunPower: 1.4, shadowSoft: 8, ambient: 0.9, aoStrength: 1.6, aoDist: 0.06, specular: 0.7, shininess: 60, rim: 0.6,
      fogDensity: 0.12, glowStrength: 0.25, glowWidth: 0.02, exposure: 1.2, contrast: 1.05, saturation: 0.95, vignette: 0.5},
    colors: {sun: "#bcd4ff", skyTop: "#050a1c", skyHorizon: "#1d2d52", fog: "#0e1830", glow: "#5f8bff"},
  },
  neon: {
    name: "Neon",
    n: {sunAz: 70, sunEl: 30, sunPower: 1.8, shadowSoft: 6, ambient: 0.55, aoStrength: 1.8, aoDist: 0.05, specular: 0.9, shininess: 90, rim: 0.9,
      fogDensity: 0.1, glowStrength: 0.7, glowWidth: 0.03, exposure: 1.0, contrast: 1.1, saturation: 1.3, vignette: 0.45},
    colors: {sun: "#ff7ad9", skyTop: "#0a0618", skyHorizon: "#2a0f4a", fog: "#1a0b36", glow: "#20e3ff"},
  },
  overcast: {
    name: "Overcast",
    n: {sunAz: 60, sunEl: 60, sunPower: 1.0, shadowSoft: 2.5, ambient: 1.5, aoStrength: 2.2, aoDist: 0.08, specular: 0.15, shininess: 14, rim: 0.1,
      fogDensity: 0.07, glowStrength: 0, glowWidth: 0.02, exposure: 1.0, contrast: 1.0, saturation: 0.9, vignette: 0.2},
    colors: {sun: "#f0f2f5", skyTop: "#8a929f", skyHorizon: "#c3c8d0", fog: "#b0b6bf", glow: "#ffffff"},
  },
  cave: {
    name: "Cave",
    n: {sunAz: 20, sunEl: 25, sunPower: 2.2, shadowSoft: 4, ambient: 0.35, aoStrength: 2.2, aoDist: 0.08, specular: 0.4, shininess: 24, rim: 0.2,
      fogDensity: 0.22, glowStrength: 0.2, glowWidth: 0.02, exposure: 1.3, contrast: 1.1, saturation: 1.0, vignette: 0.6},
    colors: {sun: "#ffc98a", skyTop: "#0b0705", skyHorizon: "#2b1a10", fog: "#170e08", glow: "#ff9d4d"},
  },
  clay: {
    name: "Clay",
    n: {sunAz: 45, sunEl: 55, sunPower: 2.4, shadowSoft: 6, ambient: 1.0, aoStrength: 2.0, aoDist: 0.07, specular: 0.1, shininess: 10, rim: 0.05,
      fogDensity: 0.03, glowStrength: 0, glowWidth: 0.02, exposure: 1.0, contrast: 1.0, saturation: 0.7, vignette: 0.25},
    colors: {sun: "#ffffff", skyTop: "#a9acb2", skyHorizon: "#d7d8da", fog: "#cfd0d3", glow: "#ffffff"},
  },
});
