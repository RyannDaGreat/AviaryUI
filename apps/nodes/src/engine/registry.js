/*
  Node registry. Every node type is a plain definition object (a "def"); the files in ./nodes/ export arrays of defs.

  Def format:
  {
    type: "perlin",                  // stable id, written into saved graphs; never rename
    name: "Perlin Noise",            // shown on the node and in search
    category: "Noise",               // one of CATEGORIES
    icon: "mdi:blur",                // bundled Iconify mdi name
    keywords: "gradient noise",      // extra search words (optional)
    inputs:  [{id, name, type: "gray"|"color"|"any", default}],  // default: number or [r,g,b,a], used unconnected
    outputs: [{id, name, type: "gray"|"color"|"any", hidden?}],  // hidden outputs get a texture but no port (Material)
    params:  [{id, name, kind, default, ...}],               // kinds below; uniform p_<id> in GLSL
    stages:  ["...", ...],           // optional intermediate passes: GLSL bodies returning vec4, read later as stageK(p)
    glsl:    "...",                  // body of the output function, or {outputId: body} for several outputs
    animated: params => bool,        // optional: re-render every frame while the clock plays (reads u_time)
  }

  Param kinds and their GLSL uniforms:
    float  {min, max, step?}  -> uniform float p_id   (min/max are the slider range; typed values may go beyond)
    int    {min, max}         -> uniform int p_id
    angle  (degrees)          -> uniform float p_id   (radians in GLSL)
    bool                      -> uniform bool p_id
    enum   {options: [labels]}-> uniform int p_id     (index into options)
    color  [r,g,b,a] 0..1     -> uniform vec4 p_id
    vec2   [x,y] {min, max}   -> uniform vec2 p_id
    seed                      -> uniform float p_id
    curve  [[x,y],...]        -> uniform sampler2D p_id; read with curveLookup(p_id, x)
    ramp   [{t, color}, ...]  -> uniform sampler2D p_id; read with rampLookup(p_id, t)

  GLSL available in every body: uv (0..1), u_res (pixels), u_texel (1/u_res), u_time (seconds), u_seed (graph seed),
  in_<id>(p) for each input (float for gray, vec4 for color; converts automatically), has_<id> (const bool),
  stageK(p) (vec4) for earlier stages, and the library chunks in ./glsl/lib.js.
  A gray output's body returns float; a color output's body returns vec4.
  Polymorphic ports: an "any" input reads as vec4 (gray repeated into rgb); an "any" output's body returns vec4 and the
  output becomes "color" when any "any" input is fed colour, else "gray" (stored as .r). Use "any" for every filter,
  transform and blend that makes sense on both height maps and colour maps.
*/
import noise from "./nodes/noise.js";
import patterns from "./nodes/patterns.js";
import shapes from "./nodes/shapes.js";
import adjust from "./nodes/adjust.js";
import blend from "./nodes/blend.js";
import math from "./nodes/math.js";
import transform from "./nodes/transform.js";
import filters from "./nodes/filters.js";
import channels from "./nodes/channels.js";
import output from "./nodes/output.js";

export const CATEGORIES = ["Noise", "Pattern", "Shape", "Gradient", "Adjust", "Blend", "Math", "Transform", "Filter", "Channel", "Output"];
export const PORT_TYPES = ["gray", "color", "any"];
export const PARAM_KINDS = ["float", "int", "angle", "bool", "enum", "color", "vec2", "seed", "curve", "ramp"];

/**
 * Pure function. Problems with one node def, as messages; empty when it is valid.
 *
 * @param {object} def
 * @returns {string[]}
 *
 * @example validateDef({type: "x", name: "X", category: "Noise", icon: "mdi:blur", inputs: [], outputs: [{id: "out", name: "Out", type: "gray"}], params: [], glsl: "return 0.0;"}) // []
 * @example validateDef({type: "x", category: "Nope", inputs: [], outputs: [], params: [], glsl: ""}).length > 0 // true
 */
export function validateDef(def) {
  const errors = [];
  const where = `node "${def.type}"`;
  if (!def.type || !def.name) errors.push(`${where}: needs type and name`);
  if (!CATEGORIES.includes(def.category)) errors.push(`${where}: unknown category "${def.category}"`);
  if (!def.outputs?.length) errors.push(`${where}: needs at least one output`);
  for (const port of [...(def.inputs ?? []), ...(def.outputs ?? [])])
    if (!PORT_TYPES.includes(port.type)) errors.push(`${where}: port "${port.id}" has unknown type "${port.type}"`);
  for (const param of def.params ?? []) {
    if (!PARAM_KINDS.includes(param.kind)) errors.push(`${where}: param "${param.id}" has unknown kind "${param.kind}"`);
    if (param.default === undefined) errors.push(`${where}: param "${param.id}" has no default`);
  }
  const bodies = typeof def.glsl === "string" ? {[def.outputs?.[0]?.id]: def.glsl} : def.glsl ?? {};
  for (const port of def.outputs ?? []) if (typeof bodies[port.id] !== "string") errors.push(`${where}: output "${port.id}" has no GLSL body`);
  const ids = [...(def.inputs ?? []), ...(def.params ?? [])].map(item => item.id);
  if (new Set(ids).size !== ids.length) errors.push(`${where}: input and param ids must be unique together`);
  return errors;
}

/**
 * Pure function. Builds the registry map from def arrays; throws listing every invalid def or duplicate type.
 *
 * @param {object[][]} groups - Arrays of defs
 * @returns {Map<string, object>} type -> def
 *
 * @example buildRegistry([[{type: "a", name: "A", category: "Noise", icon: "mdi:blur", inputs: [], outputs: [{id: "out", name: "Out", type: "gray"}], params: [], glsl: "return 0.0;"}]]).size // 1
 */
export function buildRegistry(groups) {
  const registry = new Map();
  const errors = [];
  for (const def of groups.flat()) {
    errors.push(...validateDef(def));
    if (registry.has(def.type)) errors.push(`duplicate node type "${def.type}"`);
    registry.set(def.type, def);
  }
  if (errors.length) throw new Error(`Invalid node definitions:\n${errors.join("\n")}`);
  return registry;
}

export const REGISTRY = buildRegistry([noise, patterns, shapes, adjust, blend, math, transform, filters, channels, output]);

/**
 * Query. The def of a node type; throws for an unknown type (a saved graph from a newer version, or a typo).
 *
 * @param {string} type
 * @returns {object}
 *
 * @example defOf("perlin").name // "Perlin Noise"
 */
export function defOf(type) {
  const def = REGISTRY.get(type);
  if (!def) throw new Error(`Unknown node type "${type}"`);
  return def;
}

/**
 * Pure function. A deep copy of a def's default params, as a node instance stores them.
 *
 * @param {object} def
 * @returns {object} param id -> value
 *
 * @example defaultParams({params: [{id: "scale", default: 4}, {id: "tint", default: [1, 0, 0, 1]}]}) // {scale: 4, tint: [1, 0, 0, 1]}
 */
export function defaultParams(def) {
  return Object.fromEntries(def.params.map(param => [param.id, structuredClone(param.default)]));
}
