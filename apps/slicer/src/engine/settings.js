/**
 * Settings schema of Penguin Slicer: one flat object of keys, grouped into three profile kinds
 * (printer, filament, process). The UI renders its settings forms from SCHEMA; the engine reads the flat object.
 * Units: mm, mm/s, degC, percent, degrees, g/cm3, currency per kg. Coordinates: bed origin at the front-left corner,
 * +X right, +Y back, +Z up (the same as G-code).
 */

/** Feature types shared by the engine, the G-code writer (;TYPE: comments), the parser and the preview. */
export const FEATURES = [
  {id: 0, name: "TRAVEL", label: "Travel"},
  {id: 1, name: "WALL-OUTER", label: "Outer wall"},
  {id: 2, name: "WALL-INNER", label: "Inner wall"},
  {id: 3, name: "SKIN", label: "Top/bottom"},
  {id: 4, name: "FILL", label: "Infill"},
  {id: 5, name: "SUPPORT", label: "Support"},
  {id: 6, name: "SUPPORT-INTERFACE", label: "Support interface"},
  {id: 7, name: "SKIRT", label: "Skirt/brim"},
  {id: 8, name: "BRIDGE", label: "Bridge"},
  {id: 9, name: "RAFT", label: "Raft"},
];

/** @type {Record<string, number>} ;TYPE: name -> feature id. */
export const FEATURE_BY_NAME = Object.fromEntries(FEATURES.map(f => [f.name, f.id]));

const printer = "printer", filament = "filament", process = "process";

// The smallest values the engine and the G-code can hold (each setting's `why` says which applies):
const MIN_SPEED_MM_S = 1 / 120;  // feed rates are written in whole mm/min (writer.js feed): slower rounds to F0, no motion
const MIN_Z_STEP_MM = 0.001;  // Z is written to 3 decimals (writer.js fmt): a thinner layer would repeat the last Z
const MIN_LENGTH_MM = 0.001;  // lengths resolve to whole micrometres (clip.js toUm): a smaller width or diameter is 0

/**
 * Every setting. kind: number | select | bool | text | gcode. `options` is [value, label] pairs for select.
 * `min`/`max` appear only where the engine would break without them (documented in `why`).
 */
export const SCHEMA = [
  // ---- printer ----
  {key: "bedX", profile: printer, group: "Bed", label: "Bed width (X)", kind: "number", unit: "mm", step: 1, default: 220},
  {key: "bedY", profile: printer, group: "Bed", label: "Bed depth (Y)", kind: "number", unit: "mm", step: 1, default: 220},
  {key: "maxZ", profile: printer, group: "Bed", label: "Build height (Z)", kind: "number", unit: "mm", step: 1, default: 250},
  {key: "originCenter", profile: printer, group: "Bed", label: "Origin at bed centre", kind: "bool", default: false},
  {key: "nozzleDiameter", profile: printer, group: "Nozzle", label: "Nozzle diameter", kind: "number", unit: "mm", step: 0.05, default: 0.4, min: MIN_LENGTH_MM, why: "line width and layer height derive from it"},
  {key: "flavor", profile: printer, group: "Firmware", label: "G-code flavour", kind: "select", default: "marlin",
    options: [["marlin", "Marlin"], ["reprap", "RepRap"], ["klipper", "Klipper"]]},
  {key: "relativeE", profile: printer, group: "Firmware", label: "Relative extrusion (M83)", kind: "bool", default: true},
  {key: "startGcode", profile: printer, group: "G-code", label: "Start G-code", kind: "gcode", default:
`G28 ; home all axes
G90 ; absolute positioning
M82
G92 E0
G1 Z5 F3000
G1 X5 Y5 F6000
G1 Z0.3 F600
G1 X5 Y60 E8 F1200 ; prime line
G92 E0`},
  {key: "endGcode", profile: printer, group: "G-code", label: "End G-code", kind: "gcode", default:
`G91
G1 E-2 F2700
G1 Z5 F3000
G90
G1 X0 Y{bedY} F6000 ; present the print
M104 S0
M140 S0
M107
M84`},

  // ---- filament ----
  {key: "filamentDiameter", profile: filament, group: "Material", label: "Filament diameter", kind: "number", unit: "mm", step: 0.05, default: 1.75, min: MIN_LENGTH_MM, why: "extrusion volume divides by its area"},
  {key: "density", profile: filament, group: "Material", label: "Density", kind: "number", unit: "g/cm3", step: 0.01, default: 1.24},
  {key: "costPerKg", profile: filament, group: "Material", label: "Cost per kg", kind: "number", unit: "$", step: 1, default: 22},
  {key: "flowPct", profile: filament, group: "Material", label: "Flow", kind: "number", unit: "%", step: 1, default: 100},
  {key: "tempNozzle", profile: filament, group: "Temperature", label: "Nozzle", kind: "number", unit: "°C", step: 1, default: 210},
  {key: "tempNozzleFirst", profile: filament, group: "Temperature", label: "Nozzle, first layer", kind: "number", unit: "°C", step: 1, default: 215},
  {key: "tempBed", profile: filament, group: "Temperature", label: "Bed", kind: "number", unit: "°C", step: 1, default: 60},
  {key: "tempBedFirst", profile: filament, group: "Temperature", label: "Bed, first layer", kind: "number", unit: "°C", step: 1, default: 60},
  {key: "fanMin", profile: filament, group: "Cooling", label: "Fan, normal", kind: "number", unit: "%", step: 5, default: 100},
  {key: "fanMax", profile: filament, group: "Cooling", label: "Fan, short layers and bridges", kind: "number", unit: "%", step: 5, default: 100},
  {key: "fanOffLayers", profile: filament, group: "Cooling", label: "Fan off for first layers", kind: "number", unit: "layers", step: 1, default: 1},
  {key: "minLayerTime", profile: filament, group: "Cooling", label: "Minimum layer time", kind: "number", unit: "s", step: 1, default: 8},
  {key: "minSpeed", profile: filament, group: "Cooling", label: "Slowest speed when cooling", kind: "number", unit: "mm/s", step: 1, default: 10, min: MIN_SPEED_MM_S, why: "speed scaling must not reach zero (infinite time)"},
  {key: "retractEnabled", profile: filament, group: "Retraction", label: "Retraction", kind: "bool", default: true},
  {key: "retractDistance", profile: filament, group: "Retraction", label: "Distance", kind: "number", unit: "mm", step: 0.1, default: 5},
  {key: "retractSpeed", profile: filament, group: "Retraction", label: "Speed", kind: "number", unit: "mm/s", step: 1, default: 40},
  {key: "retractMinTravel", profile: filament, group: "Retraction", label: "Minimum travel", kind: "number", unit: "mm", step: 0.1, default: 1.5},
  {key: "zHop", profile: filament, group: "Retraction", label: "Z hop", kind: "number", unit: "mm", step: 0.1, default: 0},

  // ---- process ----
  {key: "layerHeight", profile: process, group: "Layers", label: "Layer height", kind: "number", unit: "mm", step: 0.01, default: 0.2, min: MIN_Z_STEP_MM, why: "zero height never ends"},
  {key: "firstLayerHeight", profile: process, group: "Layers", label: "First layer height", kind: "number", unit: "mm", step: 0.01, default: 0.2, min: MIN_Z_STEP_MM, why: "zero height never ends"},
  {key: "lineWidth", profile: process, group: "Layers", label: "Line width", kind: "number", unit: "mm", step: 0.01, default: 0.44, min: MIN_LENGTH_MM, why: "offsets and infill spacing divide by it"},
  {key: "wallCount", profile: process, group: "Walls", label: "Walls", kind: "number", unit: "", step: 1, default: 2},
  {key: "outerWallFirst", profile: process, group: "Walls", label: "Outer wall first", kind: "bool", default: false},
  {key: "seam", profile: process, group: "Walls", label: "Seam position", kind: "select", default: "aligned",
    options: [["nearest", "Nearest"], ["aligned", "Aligned"], ["back", "Back"]]},
  {key: "topLayers", profile: process, group: "Skin", label: "Top layers", kind: "number", unit: "", step: 1, default: 4},
  {key: "bottomLayers", profile: process, group: "Skin", label: "Bottom layers", kind: "number", unit: "", step: 1, default: 3},
  {key: "infillDensity", profile: process, group: "Infill", label: "Density", kind: "number", unit: "%", step: 5, default: 20},
  {key: "infillPattern", profile: process, group: "Infill", label: "Pattern", kind: "select", default: "grid",
    options: [["lines", "Lines"], ["grid", "Grid"], ["triangles", "Triangles"], ["honeycomb", "Honeycomb"], ["gyroid", "Gyroid"]]},
  {key: "infillAngle", profile: process, group: "Infill", label: "Angle", kind: "number", unit: "°", step: 5, default: 45},
  {key: "vaseMode", profile: process, group: "Walls", label: "Vase (spiral) mode", kind: "bool", default: false},
  {key: "supportEnabled", profile: process, group: "Support", label: "Support", kind: "bool", default: false},
  {key: "supportType", profile: process, group: "Support", label: "Where", kind: "select", default: "buildplate",
    options: [["buildplate", "Touching bed"], ["everywhere", "Everywhere"]]},
  {key: "supportAngle", profile: process, group: "Support", label: "Overhang angle", kind: "number", unit: "°", step: 1, default: 50},
  {key: "supportDensity", profile: process, group: "Support", label: "Density", kind: "number", unit: "%", step: 5, default: 15},
  {key: "supportXYGap", profile: process, group: "Support", label: "XY gap", kind: "number", unit: "mm", step: 0.05, default: 0.6},
  {key: "supportZGap", profile: process, group: "Support", label: "Z gap", kind: "number", unit: "layers", step: 1, default: 1},
  {key: "supportRoofLayers", profile: process, group: "Support", label: "Interface layers", kind: "number", unit: "layers", step: 1, default: 2},
  {key: "adhesion", profile: process, group: "Adhesion", label: "Adhesion", kind: "select", default: "skirt",
    options: [["none", "None"], ["skirt", "Skirt"], ["brim", "Brim"], ["raft", "Raft"]]},
  {key: "skirtLoops", profile: process, group: "Adhesion", label: "Skirt loops", kind: "number", unit: "", step: 1, default: 2},
  {key: "skirtDistance", profile: process, group: "Adhesion", label: "Skirt distance", kind: "number", unit: "mm", step: 0.5, default: 4},
  {key: "brimWidth", profile: process, group: "Adhesion", label: "Brim width", kind: "number", unit: "mm", step: 0.5, default: 6},
  {key: "raftMargin", profile: process, group: "Adhesion", label: "Raft margin", kind: "number", unit: "mm", step: 0.5, default: 3},
  {key: "raftLayers", profile: process, group: "Adhesion", label: "Raft layers", kind: "number", unit: "", step: 1, default: 3},
  {key: "raftAirGap", profile: process, group: "Adhesion", label: "Raft air gap", kind: "number", unit: "mm", step: 0.05, default: 0.2},
  {key: "speedOuterWall", profile: process, group: "Speed", label: "Outer wall", kind: "number", unit: "mm/s", step: 1, default: 40, min: MIN_SPEED_MM_S, why: "zero speed is infinite time; slower is written as F0"},
  {key: "speedInnerWall", profile: process, group: "Speed", label: "Inner wall", kind: "number", unit: "mm/s", step: 1, default: 60, min: MIN_SPEED_MM_S, why: "zero speed is infinite time; slower is written as F0"},
  {key: "speedInfill", profile: process, group: "Speed", label: "Infill", kind: "number", unit: "mm/s", step: 1, default: 70, min: MIN_SPEED_MM_S, why: "zero speed is infinite time; slower is written as F0"},
  {key: "speedSkin", profile: process, group: "Speed", label: "Top/bottom", kind: "number", unit: "mm/s", step: 1, default: 45, min: MIN_SPEED_MM_S, why: "zero speed is infinite time; slower is written as F0"},
  {key: "speedSupport", profile: process, group: "Speed", label: "Support", kind: "number", unit: "mm/s", step: 1, default: 55, min: MIN_SPEED_MM_S, why: "zero speed is infinite time; slower is written as F0"},
  {key: "speedBridge", profile: process, group: "Speed", label: "Bridges", kind: "number", unit: "mm/s", step: 1, default: 30, min: MIN_SPEED_MM_S, why: "zero speed is infinite time; slower is written as F0"},
  {key: "speedFirstLayer", profile: process, group: "Speed", label: "First layer", kind: "number", unit: "mm/s", step: 1, default: 20, min: MIN_SPEED_MM_S, why: "zero speed is infinite time; slower is written as F0"},
  {key: "speedTravel", profile: process, group: "Speed", label: "Travel", kind: "number", unit: "mm/s", step: 5, default: 150, min: MIN_SPEED_MM_S, why: "zero speed is infinite time; slower is written as F0"},
];

/** Defaults of every setting as one flat object. */
export const DEFAULTS = Object.fromEntries(SCHEMA.map(s => [s.key, s.default]));

/** Keys belonging to one profile kind ("printer" | "filament" | "process"). */
export const keysOf = kind => SCHEMA.filter(s => s.profile === kind).map(s => s.key);

/**
 * Pure function. Picks the keys of one profile kind from a flat settings object.
 * @example pick({bedX: 200, layerHeight: 0.1}, "printer") // {bedX: 200, ...other printer keys that are present}
 */
export const pick = (settings, kind) => Object.fromEntries(keysOf(kind).filter(k => k in settings).map(k => [k, settings[k]]));

/**
 * Pure function. Fills missing keys from DEFAULTS and returns a new flat settings object.
 * @example withDefaults({layerHeight: 0.1}).wallCount // 2
 */
export const withDefaults = (settings = {}) => ({...DEFAULTS, ...settings});
