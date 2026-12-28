/**
 * Printer, filament and process profiles: the built-in ones, and the user's own (kept in localStorage, exportable as files).
 * A profile is {id, name, kind: "printer"|"filament"|"process", builtin: bool, values: {key: value, ...}} with a value for every key of its kind.
 */
import {DEFAULTS, keysOf} from "../engine/settings.js";

export const KINDS = ["process", "filament", "printer"];
export const KIND_LABEL = {process: "Print", filament: "Filament", printer: "Printer"};
export const PROFILE_FILE_FORMAT = "penguin-slicer-profile";
const PROFILE_FILE_VERSION = 1;

/**
 * Pure function. A full profile: defaults of its kind with `overrides` on top.
 * @example make("printer", "big", "Big", {bedX: 300}).values.bedY // 220 (default)
 */
export function make(kind, id, name, overrides = {}) {
  const values = Object.fromEntries(keysOf(kind).map(key => [key, DEFAULTS[key]]));
  return {id, name, kind, builtin: true, values: {...values, ...overrides}};
}

const KLIPPER_START = `; the START_PRINT macro of your printer config is a good place for homing and levelling
G28
G90
M83
G1 Z5 F3000
G1 X5 Y5 F6000
G1 Z0.3 F600
G1 X5 Y80 E10 F1200 ; prime line
G92 E0`;

export const BUILTIN = [
  make("printer", "printer-generic-220", "Generic 220 mm", {}),
  make("printer", "printer-compact-180", "Compact 180 mm", {bedX: 180, bedY: 180, maxZ: 180}),
  make("printer", "printer-large-300", "Large 300 mm", {bedX: 300, bedY: 300, maxZ: 350}),
  make("printer", "printer-corexy-256", "CoreXY 256 mm (Klipper)", {bedX: 256, bedY: 256, maxZ: 256, flavor: "klipper", startGcode: KLIPPER_START}),
  make("printer", "printer-centre-200", "Centre-origin 200 mm", {bedX: 200, bedY: 200, maxZ: 200, originCenter: true}),

  make("filament", "filament-pla", "PLA", {}),
  make("filament", "filament-petg", "PETG", {density: 1.27, costPerKg: 24, tempNozzle: 235, tempNozzleFirst: 240, tempBed: 80, tempBedFirst: 80, fanMin: 50, fanMax: 80, retractDistance: 6, minLayerTime: 10}),
  make("filament", "filament-abs", "ABS", {density: 1.04, costPerKg: 21, tempNozzle: 245, tempNozzleFirst: 250, tempBed: 100, tempBedFirst: 100, fanMin: 15, fanMax: 40, fanOffLayers: 3, retractDistance: 4.5, minLayerTime: 10}),
  make("filament", "filament-tpu", "TPU (flexible)", {density: 1.21, costPerKg: 38, tempNozzle: 225, tempNozzleFirst: 225, tempBed: 50, tempBedFirst: 50, fanMin: 60, fanMax: 80, retractDistance: 1.5, retractSpeed: 20, minLayerTime: 6}),

  make("process", "process-standard", "Standard 0.2 mm", {}),
  make("process", "process-draft", "Draft 0.3 mm", {layerHeight: 0.3, firstLayerHeight: 0.3, lineWidth: 0.5, wallCount: 2, topLayers: 3, bottomLayers: 3, infillDensity: 10, infillPattern: "lines", speedOuterWall: 55, speedInnerWall: 80, speedInfill: 90, speedSkin: 60, speedTravel: 170}),
  make("process", "process-fine", "Fine 0.12 mm", {layerHeight: 0.12, firstLayerHeight: 0.2, wallCount: 3, topLayers: 6, bottomLayers: 5, infillDensity: 20, speedOuterWall: 30, speedInnerWall: 45, speedInfill: 55, speedSkin: 35, speedTravel: 130}),
  make("process", "process-strong", "Strong 0.2 mm", {wallCount: 4, topLayers: 5, bottomLayers: 5, infillDensity: 40, infillPattern: "gyroid", speedOuterWall: 35, speedInnerWall: 50, speedInfill: 55}),
  make("process", "process-supported", "With support", {supportEnabled: true, supportType: "buildplate", supportDensity: 15, adhesion: "brim", brimWidth: 5}),
  make("process", "process-vase", "Spiral vase", {vaseMode: true, wallCount: 1, bottomLayers: 4, topLayers: 0, infillDensity: 0, lineWidth: 0.5, speedOuterWall: 45, adhesion: "skirt"}),
];

export const firstOf = kind => BUILTIN.find(profile => profile.kind === kind);

/**
 * Pure function. Profile as a portable JSON string for a file.
 * @example JSON.parse(exportProfile(BUILTIN[0])).format // "penguin-slicer-profile"
 */
export const exportProfile = profile => JSON.stringify({format: PROFILE_FILE_FORMAT, version: PROFILE_FILE_VERSION, kind: profile.kind, name: profile.name, values: profile.values}, null, 2);

/**
 * Pure function. Profile from file text; throws a readable Error when the file is not a profile.
 * Unknown keys are dropped and missing keys take their defaults, so files from other versions load.
 * @example importProfile(exportProfile(BUILTIN[0]), "id-1").name // "Generic 220 mm"
 */
export function importProfile(text, id) {
  const data = JSON.parse(text);
  if (data.format !== PROFILE_FILE_FORMAT) throw new Error("This file is not a Penguin Slicer profile.");
  if (!KINDS.includes(data.kind)) throw new Error(`Unknown profile kind "${data.kind}".`);
  const known = new Set(keysOf(data.kind));
  const values = Object.fromEntries(Object.entries(data.values ?? {}).filter(([key]) => known.has(key)));
  return {...make(data.kind, id, String(data.name ?? "Imported profile"), values), builtin: false};
}

/**
 * Pure function. True when `values` differ from the profile's own values in any key of the profile's kind.
 * @example isModified(BUILTIN[0], {...BUILTIN[0].values, bedX: 300}) // true
 */
export const isModified = (profile, values) => keysOf(profile.kind).some(key => values[key] !== profile.values[key]);
