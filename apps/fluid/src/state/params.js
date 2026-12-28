/**
 * Every simulation and render parameter: default, slider range, step, unit and group. The slider range is only where
 * dragging goes; a typed value may be anything the field accepts (`min`/`max` here are hard limits only where a
 * value outside breaks the maths, with the reason beside it).
 */

/** @typedef {{key: string, label: string, group: string, kind?: "number"|"color"|"bool"|"choice", def: any, lo?: number, hi?: number, step?: number, unit?: string, min?: number, max?: number, choices?: any[], curve?: "log"}} ParamSpec */

/** @type {ParamSpec[]} */
export const PARAMS = [
  // Fluid
  {key: "speed", label: "Speed", group: "fluid", def: 1, lo: 0, hi: 3, step: 0.01, unit: "×", min: 0},  // negative time would run the solver backwards, which is unstable
  {key: "viscosity", label: "Viscosity", group: "fluid", def: 0, lo: 0, hi: 0.002, step: 0.00001, min: 0, curve: "log"},  // negative viscosity is anti-diffusion and blows up
  {key: "velocityDissipation", label: "Momentum loss", group: "fluid", def: 0.2, lo: 0, hi: 4, step: 0.01, unit: "/s", min: 0},  // below zero the fluid gains energy forever
  {key: "vorticity", label: "Vorticity", group: "fluid", def: 30, lo: 0, hi: 100, step: 0.5},
  {key: "turbulence", label: "Turbulence", group: "fluid", def: 0, lo: 0, hi: 20, step: 0.1},
  {key: "turbScale", label: "Eddy size", group: "fluid", def: 4, lo: 0.5, hi: 20, step: 0.1, unit: "/h", min: 0},  // noise cells per height; zero is a constant
  {key: "pressureIterations", label: "Pressure steps", group: "fluid", def: 30, lo: 1, hi: 100, step: 1, min: 0},  // a count
  {key: "pressureDecay", label: "Pressure carry", group: "fluid", def: 0.8, lo: 0, hi: 1, step: 0.01},
  {key: "viscosityIterations", label: "Viscosity steps", group: "fluid", def: 20, lo: 1, hi: 60, step: 1, min: 0},  // a count
  {key: "sharp", label: "Sharp advection", group: "fluid", kind: "bool", def: true},
  {key: "openEdges", label: "Open edges", group: "fluid", kind: "bool", def: false},

  // Gravity and heat
  {key: "gravity", label: "Gravity", group: "heat", def: 1, lo: 0, hi: 5, step: 0.01, unit: "h/s²"},
  {key: "gravityAngle", label: "Gravity angle", group: "heat", def: 0, lo: -180, hi: 180, step: 1, unit: "°"},
  {key: "buoyancy", label: "Heat lift", group: "heat", def: 1, lo: 0, hi: 5, step: 0.01},
  {key: "weight", label: "Pigment weight", group: "heat", def: 0, lo: 0, hi: 2, step: 0.01},
  {key: "cooling", label: "Cooling", group: "heat", def: 1.7, lo: 0, hi: 5, step: 0.01, unit: "/s", min: 0},  // negative cooling heats forever
  {key: "burnRate", label: "Burn rate", group: "heat", def: 1.8, lo: 0, hi: 10, step: 0.05, unit: "/s", min: 0},  // fuel cannot unburn
  {key: "ignition", label: "Ignition", group: "heat", def: 0.25, lo: 0, hi: 1, step: 0.01},
  {key: "heatRelease", label: "Heat release", group: "heat", def: 1.5, lo: 0, hi: 8, step: 0.05},
  {key: "soot", label: "Soot", group: "heat", def: 0.25, lo: 0, hi: 2, step: 0.01, min: 0},  // negative pigment is not a colour
  {key: "sootColor", label: "Smoke colour", group: "heat", kind: "color", def: "#4a4c52"},

  // Dye
  {key: "dyeDissipation", label: "Dye fade", group: "dye", def: 0.05, lo: 0, hi: 2, step: 0.005, unit: "/s", min: 0},  // below zero the dye grows forever
  {key: "glowDissipation", label: "Glow fade", group: "dye", def: 0.4, lo: 0, hi: 4, step: 0.01, unit: "/s", min: 0},  // below zero the glow grows forever
  {key: "fuelDissipation", label: "Fuel fade", group: "dye", def: 0.3, lo: 0, hi: 4, step: 0.01, unit: "/s", min: 0},  // below zero the fuel grows forever
  {key: "simRes", label: "Flow grid", group: "dye", kind: "choice", def: 256, choices: [16, 32, 64, 128, 192, 256, 384, 512, 768, 1024]},  // a menu, not a limit: a loaded value of any size is kept; gridSize caps it at the GPU's largest texture
  {key: "dyeRes", label: "Dye grid", group: "dye", kind: "choice", def: 1024, choices: [64, 128, 256, 512, 768, 1024, 1536, 2048, 3072, 4096]},  // the same; the top is GPU memory (4096 is about 1.5 GB of dye at 16:9)

  // Light
  {key: "density", label: "Ink density", group: "light", def: 1.6, lo: 0.1, hi: 8, step: 0.01, min: 0},  // negative density brightens behind the ink without bound
  {key: "lighting", label: "Lighting", group: "light", def: 0.7, lo: 0, hi: 1, step: 0.01},
  {key: "relief", label: "Relief", group: "light", def: 3, lo: 0, hi: 30, step: 0.1},
  {key: "gloss", label: "Gloss", group: "light", def: 0.15, lo: 0, hi: 2, step: 0.01},
  {key: "lightAngle", label: "Light angle", group: "light", def: 120, lo: -180, hi: 180, step: 1, unit: "°"},
  {key: "fire", label: "Fire glow", group: "light", def: 1.4, lo: 0, hi: 8, step: 0.05},
  {key: "glowGain", label: "Glow gain", group: "light", def: 1, lo: 0, hi: 4, step: 0.01},
  {key: "bloom", label: "Bloom", group: "light", def: 0.6, lo: 0, hi: 3, step: 0.01},
  {key: "bloomThreshold", label: "Bloom threshold", group: "light", def: 0.6, lo: 0, hi: 2, step: 0.01, min: 0},  // the knee is 0.7 x the threshold: a negative knee makes the shader's clamp(x, 0, 2 knee) undefined
  {key: "exposure", label: "Exposure", group: "light", def: 1, lo: 0.1, hi: 4, step: 0.01, min: 0},  // a negative exposure inverts the tone curve
  {key: "vignette", label: "Vignette", group: "light", def: 0.25, lo: 0, hi: 1, step: 0.01},
  {key: "bgTop", label: "Backdrop top", group: "light", kind: "color", def: "#10131c"},
  {key: "bgBottom", label: "Backdrop bottom", group: "light", kind: "color", def: "#05060a"},
  {key: "wallColor", label: "Wall colour", group: "light", kind: "color", def: "#8a93a6"},
];

export const GROUPS = [
  {id: "fluid", label: "Flow"},
  {id: "heat", label: "Heat"},
  {id: "dye", label: "Dye"},
  {id: "light", label: "Light"},
];

export const SPEC = Object.fromEntries(PARAMS.map(p => [p.key, p]));

/**
 * Pure function. A fresh parameter set with every default.
 *
 * @returns {Object<string, any>}
 *
 * @example defaultParams().vorticity // 30
 */
export function defaultParams() {
  return Object.fromEntries(PARAMS.map(p => [p.key, p.def]));
}

/**
 * Pure function. Merge saved values over defaults, keeping only known keys and clamping to hard limits. Unknown keys
 * are reported, never dropped silently.
 *
 * @param {Object} saved
 * @returns {{params: Object, unknown: string[]}}
 *
 * @example sanitizeParams({vorticity: 5, speed: -1, nope: 1}).params.speed // 0
 * @example sanitizeParams({nope: 1}).unknown // ["nope"]
 */
export function sanitizeParams(saved) {
  const params = defaultParams();
  const unknown = [];
  for (const [key, value] of Object.entries(saved ?? {})) {
    const spec = SPEC[key];
    if (!spec) { unknown.push(key); continue; }
    params[key] = spec.kind === "color" || spec.kind === "bool" || spec.kind === "choice" ? value : clampHard(spec, Number(value));
  }
  return {params, unknown};
}

/**
 * Pure function. Clamp a number to its spec's hard limits (only those with a technical reason).
 *
 * @param {ParamSpec} spec
 * @param {number} value
 * @returns {number}
 *
 * @example clampHard({min: 0}, -3) // 0
 * @example clampHard({}, 900) // 900
 */
export function clampHard(spec, value) {
  if (!Number.isFinite(value)) return spec.def;
  if (spec.min !== undefined) value = Math.max(spec.min, value);
  if (spec.max !== undefined) value = Math.min(spec.max, value);
  return value;
}
