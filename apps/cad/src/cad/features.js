/**
 * Feature catalogue: labels, icons, defaults and references of each feature type (see model.js for the semantics).
 * Pure helpers the shell uses to create, describe and delete features.
 */
import {nextId, PROFILE_TYPES} from "./model.js";

/**
 * Feature types in toolbar order. icon: bundled mdi icon. Their shortcuts are in ui/commandlist.js.
 */
export const FEATURE_TYPES = {
  sketch: {label: "Sketch", icon: "mdi:draw"},
  extrude: {label: "Extrude", icon: "mdi:arrow-expand-up"},
  revolve: {label: "Revolve", icon: "mdi:rotate-3d-variant"},
  fillet: {label: "Fillet", icon: "mdi:vector-curve"},
  chamfer: {label: "Chamfer", icon: "mdi:vector-polyline"},
  shell: {label: "Shell", icon: "mdi:cube-outline"},
  pattern: {label: "Pattern", icon: "mdi:dots-grid"},
  mirror: {label: "Mirror", icon: "mdi:mirror"},
  gear: {label: "Gear", icon: "mdi:cog-outline"},
};

/** Boolean operations of extrude and revolve, as the inspector lists them. */
export const OPERATIONS = [
  {value: "new", label: "New body"},
  {value: "join", label: "Join"},
  {value: "cut", label: "Cut"},
  {value: "intersect", label: "Intersect"},
];

/**
 * Pure function. Whether a feature of a type can be added now: a sweep needs a profile (a sketch or gear), the others that
 * change a body need a body; sketches and gears always can.
 *
 * @param {string} type - a key of FEATURE_TYPES
 * @param {Object[]} features - the history
 * @param {number} bodyCount - bodies in the last rebuild
 * @returns {boolean}
 *
 * @example canAddFeature("extrude", [], 0) // false
 * @example canAddFeature("extrude", [{type: "sketch"}], 0) // true
 * @example canAddFeature("fillet", [{type: "sketch"}], 0) // false
 * @example canAddFeature("sketch", [], 0) // true
 */
export function canAddFeature(type, features, bodyCount) {
  if (type === "sketch" || type === "gear") return true;
  if (type === "extrude" || type === "revolve") return features.some(feature => PROFILE_TYPES.has(feature.type) && !feature.suppressed);
  return bodyCount > 0;
}

/**
 * Pure function. The ids of features that a feature refers to (its sketch, target body, patterned or mirrored features).
 *
 * @param {Object} feature
 * @returns {string[]}
 *
 * @example featureRefs({type: "extrude", sketch: "f1", target: "f2"}) // ["f1", "f2"]
 * @example featureRefs({type: "pattern", features: ["f3", "f4"]}) // ["f3", "f4"]
 * @example featureRefs({type: "sketch", plane: {kind: "face", feature: "f2"}}) // ["f2"]
 */
export function featureRefs(feature) {
  const refs = [];
  if (feature.sketch) refs.push(feature.sketch);
  if (feature.target) refs.push(feature.target);
  if (Array.isArray(feature.features)) refs.push(...feature.features);
  if (feature.plane?.kind === "face" && feature.plane.feature) refs.push(feature.plane.feature);
  return refs;
}

/**
 * Pure function. Ids of every feature that depends on the given one, directly or through others, in history order.
 *
 * @param {Object[]} features
 * @param {string} id
 * @returns {string[]}
 *
 * @example
 *   dependents([{id: "f1"}, {id: "f2", sketch: "f1"}, {id: "f3", features: ["f2"]}, {id: "f4"}], "f1") // ["f2", "f3"]
 */
export function dependents(features, id) {
  const hit = new Set([id]);
  const out = [];
  for (const feature of features) {
    if (hit.has(feature.id)) continue;
    if (featureRefs(feature).some(ref => hit.has(ref))) { hit.add(feature.id); out.push(feature.id); }
  }
  return out;
}

/**
 * Pure function. Profile features (sketches, gears) that no later extrude or revolve uses yet, newest first.
 *
 * @param {Object[]} features
 * @returns {string[]}
 *
 * @example unusedProfiles([{id: "f1", type: "sketch"}, {id: "f2", type: "extrude", sketch: "f1"}, {id: "f3", type: "sketch"}]) // ["f3"]
 */
export function unusedProfiles(features) {
  const used = new Set(features.filter(feature => feature.sketch).map(feature => feature.sketch));
  return features.filter(feature => PROFILE_TYPES.has(feature.type) && !used.has(feature.id)).map(feature => feature.id).reverse();
}

/**
 * Pure function. A new feature of a type with sensible defaults for this document: a numbered name, the newest unused
 * sketch, "new" body when there is none yet, else "join".
 *
 * @param {string} type - A key of FEATURE_TYPES
 * @param {Object[]} features - The current history
 * @param {Object} [extra] - Fields to set on top of the defaults (e.g. a plane)
 * @returns {Object}
 *
 * @example makeFeature("extrude", [{id: "f1", type: "sketch", name: "Sketch 1"}]).sketch // "f1"
 * @example makeFeature("extrude", [{id: "f1", type: "sketch", name: "Sketch 1"}]).operation // "new"
 * @example makeFeature("sketch", [], {plane: {kind: "std", name: "XY"}}).name // "Sketch 1"
 */
export function makeFeature(type, features, extra = {}) {
  const info = FEATURE_TYPES[type];
  if (!info) throw new Error(`Unknown feature type ${type}`);
  const id = nextId("f", features.map(feature => feature.id));
  const count = features.filter(feature => feature.type === type).length + 1;
  const hasBody = features.some(feature => ["extrude", "revolve"].includes(feature.type) && feature.operation === "new" && !feature.suppressed);
  const profile = unusedProfiles(features)[0] ?? null;
  const base = {id, type, name: `${info.label} ${count}`};
  const defaults = {
    sketch: {plane: {kind: "std", name: "XY", offset: 0}, entities: [], constraints: []},
    extrude: {sketch: profile, regions: null, distance: 10, direction: "normal", operation: hasBody ? "join" : "new"},
    revolve: {sketch: profile, regions: null, axis: "Y", angle: 360, operation: hasBody ? "join" : "new"},
    fillet: {edges: [], radius: 2},
    chamfer: {edges: [], distance: 1},
    shell: {faces: [], thickness: 2},
    pattern: {kind: "linear", features: [], count: 3, direction: "X", spacing: 20, angle: 360, axis: "Z"},
    mirror: {features: [], plane: "YZ", offset: 0},
    gear: {plane: {kind: "std", name: "XY", offset: 0}, module: 2, teeth: 20, pressureAngle: 20, bore: 8, backlash: 0},
  };
  return {...base, ...defaults[type], ...extra};
}

/**
 * Pure function. One-line summary of a feature for the tree's second column.
 *
 * @param {Object} feature
 * @returns {string}
 *
 * @example featureSummary({type: "extrude", distance: "t", operation: "cut"}) // "cut · t"
 * @example featureSummary({type: "fillet", radius: 2, edges: [1, 2]}) // "R 2 · 2 edges"
 */
export function featureSummary(feature) {
  const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
  switch (feature.type) {
    case "sketch": return `${plural(feature.entities.filter(entity => entity.type !== "point").length, "curve")}`;
    case "extrude": return `${feature.operation} · ${feature.distance}`;
    case "revolve": return `${feature.operation} · ${feature.angle}°`;
    case "fillet": return `R ${feature.radius} · ${plural(feature.edges.length, "edge")}`;
    case "chamfer": return `${feature.distance} · ${plural(feature.edges.length, "edge")}`;
    case "shell": return `${feature.thickness} · ${plural(feature.faces.length, "face")}`;
    case "pattern": return `${feature.kind} · ×${feature.count}`;
    case "mirror": return `${feature.plane}`;
    case "gear": return `m ${feature.module} · z ${feature.teeth}`;
    default: return "";
  }
}
