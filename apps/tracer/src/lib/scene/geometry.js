/**
 * Geometry for scene objects: the built-in primitives, plus procedural generators.
 *
 * Generators live one per file in ./generators/*.js and are picked up automatically. Each file default-exports
 *   {name: "chess-pawn", label: "Pawn", params: {...defaults}, build(params) -> THREE.BufferGeometry}
 * A scene object uses one with {type: "generator", params: {name: "chess-pawn", ...overrides}}.
 * Imported meshes ({type: "mesh", params: {asset, part}}) come from assets.js.
 */
import * as THREE from "three";
import {RoundedBoxGeometry} from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {assetGeometry, assetPartCount} from "./assets.js";
import {PRIMITIVE_TYPES, PRIMITIVE_PARAMS} from "./doc.js";

const SEGMENTS = 96;  // round primitives: smooth enough that a glass sphere's silhouette shows no facets at full screen
const RINGS = 64;

const modules = import.meta.glob(["./generators/*.js", "!./generators/_*.js"], {eager: true});  // _name.js files are shared helpers, not generators
/** name -> generator, from ./generators/*.js. */
export const GENERATORS = Object.fromEntries(Object.values(modules).map(module => [module.default.name, module.default]));

/**
 * Pure function. Builds the BufferGeometry of a primitive type. Planes and disks face +Z (rotate the object to lay them flat).
 *
 * Args:
 *   type (string): one of PRIMITIVE_TYPES
 *   params (object): its sizes in metres
 *
 * Returns:
 *   THREE.BufferGeometry
 *
 * Examples:
 *   >>> // primitiveGeometry("sphere", {radius: 1}).boundingSphere after computeBoundingSphere() -> radius 1
 */
export function primitiveGeometry(type, params) {
  switch (type) {
    case "sphere": return new THREE.SphereGeometry(params.radius, SEGMENTS, RINGS);
    case "box": return params.bevel > 0
      ? new RoundedBoxGeometry(params.width, params.height, params.depth, 6, Math.min(params.bevel, Math.min(params.width, params.height, params.depth) / 2))  // a bevel past half the thinnest side would turn the geometry inside out
      : new THREE.BoxGeometry(params.width, params.height, params.depth);
    case "plane": return new THREE.PlaneGeometry(params.width, params.height);
    case "cylinder": return new THREE.CylinderGeometry(params.radiusTop, params.radiusBottom, params.height, SEGMENTS);
    case "cone": return new THREE.ConeGeometry(params.radius, params.height, SEGMENTS);
    case "torus": return new THREE.TorusGeometry(params.radius, params.tube, RINGS, SEGMENTS * 2);
    case "capsule": return new THREE.CapsuleGeometry(params.radius, params.length, RINGS / 4, SEGMENTS);
    case "disk": return new THREE.CircleGeometry(params.radius, SEGMENTS);
    default: throw new Error(`Unknown primitive type "${type}"`);
  }
}

/**
 * Query (reads the generator registry and the asset store). Builds the geometry of any scene object that has one.
 *
 * Args:
 *   object (object): SceneObject
 *
 * Returns:
 *   THREE.BufferGeometry
 *
 * Examples:
 *   >>> // objectGeometry({type: "generator", params: {name: "chess-pawn"}}) -> BufferGeometry of a pawn
 */
export function objectGeometry(object) {
  if (object.type === "generator") {
    const generator = GENERATORS[object.params.name];
    if (!generator) throw new Error(`Unknown generator "${object.params.name}"`);
    return generator.build({...generator.params, ...object.params});
  }
  if (object.type === "mesh") return assetGeometry(object.params.asset, object.params.part ?? 0);
  return primitiveGeometry(object.type, object.params);
}

const isVector3 = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

/**
 * Query (reads the generator registry and the asset store). Throws a clear Error when a scene object cannot be built:
 * an unknown type or generator, a missing mesh part, or a size or transform that is not a finite number. These come from
 * hand-edited or damaged files; a NaN size would hang the BVH build, so such a file must be refused, not loaded.
 *
 * Args:
 *   object (object): SceneObject (already normalized)
 *
 * Examples:
 *   >>> // validateObject({name: "Ball", type: "sphere", params: {radius: 0.5}, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1]}) -> undefined
 *   >>> // validateObject({name: "Tea", type: "teapot", ...}) -> throws 'Object "Tea" has an unknown type "teapot".'
 *   >>> // validateObject({name: "Ball", type: "sphere", params: {radius: "big"}, ...}) -> throws 'Object "Ball": radius must be a number.'
 */
export function validateObject(object) {
  const where = `Object "${object.name}"`;
  if (![...PRIMITIVE_TYPES, "light", "generator", "mesh"].includes(object.type)) throw new Error(`${where} has an unknown type "${object.type}".`);
  for (const key of ["position", "rotation", "scale"]) if (!isVector3(object[key])) throw new Error(`${where}: ${key} must be 3 numbers.`);
  if (object.type === "mesh") {
    const parts = assetPartCount(object.params.asset);
    if (!Number.isInteger(object.params.part ?? 0) || (object.params.part ?? 0) < 0 || (object.params.part ?? 0) >= parts) throw new Error(`${where}: mesh part ${object.params.part} does not exist (the mesh has ${parts}).`);
    return;
  }
  let defaults = PRIMITIVE_PARAMS[object.type];
  if (object.type === "generator") {
    if (!GENERATORS[object.params.name]) throw new Error(`${where} uses an unknown generator "${object.params.name}".`);
    defaults = GENERATORS[object.params.name].params;
  }
  for (const [key, fallback] of Object.entries(defaults)) if (typeof fallback === "number" && !Number.isFinite(object.params[key])) throw new Error(`${where}: ${key} must be a number.`);
}

/**
 * Pure function. A key that changes exactly when an object's geometry must be rebuilt.
 *
 * Examples:
 *   >>> // geometryKey({type: "sphere", params: {radius: 1}}) -> 'sphere{"radius":1}'
 */
export function geometryKey(object) {
  return object.type + JSON.stringify(object.params);
}
