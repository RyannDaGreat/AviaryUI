/**
 * Material presets: physically plausible starting points. Applying one keeps the material's id and name and replaces
 * every optical field (fields a preset leaves out go back to the defaults), so presets never mix.
 * Values: measured F0 colours for metals (Naty Hoffman's tables, sRGB), real IORs for dielectrics.
 */
import {DEFAULT_MATERIAL} from "./doc.js";

export const MATERIAL_PRESETS = [
  {value: "clay", label: "Clay", fields: {color: "#d8d0c4", roughness: 0.55}},
  {value: "plastic", label: "Glossy plastic", fields: {color: "#c8202a", roughness: 0.18}},
  {value: "rubber", label: "Rubber", fields: {color: "#1c1c1c", roughness: 0.85}},
  {value: "ceramic", label: "Glazed ceramic", fields: {color: "#f2efe8", roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.02}},
  {value: "carpaint", label: "Car paint", fields: {color: "#0f3a8a", metalness: 0.6, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03}},
  {value: "gold", label: "Gold", fields: {color: "#ffc35c", metalness: 1, roughness: 0.15}},
  {value: "silver", label: "Silver", fields: {color: "#f5f2ec", metalness: 1, roughness: 0.08}},
  {value: "copper", label: "Copper", fields: {color: "#f2a37e", metalness: 1, roughness: 0.22}},
  {value: "steel", label: "Brushed steel", fields: {color: "#c4c6c8", metalness: 1, roughness: 0.32}},
  {value: "chrome", label: "Chrome", fields: {color: "#e6e8ea", metalness: 1, roughness: 0.02}},
  {value: "glass", label: "Clear glass", fields: {color: "#ffffff", transmission: 1, roughness: 0, ior: 1.5, thickness: 1}},
  {value: "frosted", label: "Frosted glass", fields: {color: "#ffffff", transmission: 1, roughness: 0.3, ior: 1.5, thickness: 1}},
  {value: "tinted", label: "Smoked glass", fields: {color: "#ffffff", transmission: 1, roughness: 0, ior: 1.52, thickness: 1, attenuationColor: "#5a4a3a", attenuationDistance: 0.4}},
  {value: "water", label: "Water", fields: {color: "#ffffff", transmission: 1, roughness: 0, ior: 1.333, thickness: 1, attenuationColor: "#bfe8ee", attenuationDistance: 3}},
  {value: "diamond", label: "Diamond", fields: {color: "#ffffff", transmission: 1, roughness: 0, ior: 2.42, thickness: 1}},
  {value: "velvet", label: "Velvet", fields: {color: "#4a0d22", roughness: 0.9, sheen: 1, sheenColor: "#ff8fb0", sheenRoughness: 0.4}},
  {value: "bubble", label: "Soap bubble", fields: {color: "#ffffff", transmission: 1, roughness: 0, ior: 1.33, thickness: 0, iridescence: 1}},
  {value: "emitter", label: "Light emitter", fields: {color: "#ffffff", roughness: 1, emissive: "#ffe2b8", emissiveIntensity: 8}},
];

/**
 * Pure function. A material with a preset's optical fields; id, name and pattern stay.
 *
 * Args:
 *   current (object): document Material
 *   presetId (string): MATERIAL_PRESETS value
 *
 * Returns:
 *   object: new Material
 *
 * Examples:
 *   >>> // applyPreset({id: "m", name: "Ball", ...}, "gold").metalness -> 1
 */
export function applyPreset(current, presetId) {
  const preset = MATERIAL_PRESETS.find(entry => entry.value === presetId);
  if (!preset) throw new Error(`Unknown material preset "${presetId}"`);
  return {...DEFAULT_MATERIAL, ...preset.fields, id: current.id, name: current.name, pattern: current.pattern};
}
