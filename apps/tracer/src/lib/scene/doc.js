/**
 * The scene document: one plain JSON object that holds everything a scene is (camera, world, render settings,
 * materials, objects). The app edits it, undo/redo snapshots it, save writes it, and the engine syncs three.js to it.
 *
 * Units: metres. Angles in the document: degrees. Colours: "#rrggbb" sRGB hex strings.
 *
 * Shape:
 *   {version, name,
 *    camera: {position: [x,y,z], target: [x,y,z], focalLength (mm, 35 mm film), fStop, focusDistance (m), apertureBlades, dof},
 *    world: {preset, intensity, rotation (deg), sunElevation (deg), sunAzimuth (deg), sunSize (deg), background, backgroundColor, backgroundBlur},
 *    render: {bounces, transmissiveBounces, exposure, toneMapping, mis, filterGlossy, lightsVisible, glassShadows, width, height, samples},
 *    materials: [Material], objects: [SceneObject]}
 * Imported meshes are not in the live document; they live in assets.js and are embedded in the file at save time.
 */

export const DOC_VERSION = 1;

/** Object types and what their params mean. 'generator' params: {name, ...that generator's params}. */
export const PRIMITIVE_TYPES = ["sphere", "box", "plane", "cylinder", "cone", "torus", "capsule", "disk"];

export const DEFAULT_MATERIAL = {
  name: "Material",
  color: "#cccccc",
  metalness: 0,
  roughness: 0.5,
  transmission: 0,
  ior: 1.5,
  thickness: 0,  // 0 = thin-walled surface; > 0 = solid volume (attenuation applies)
  attenuationColor: "#ffffff",
  attenuationDistance: 1,
  clearcoat: 0,
  clearcoatRoughness: 0.05,
  sheen: 0,
  sheenColor: "#ffffff",
  sheenRoughness: 0.5,
  iridescence: 0,
  specularIntensity: 1,
  emissive: "#ffffff",
  emissiveIntensity: 0,
  opacity: 1,
  pattern: null,  // {name, scale, color2, ...}: a procedural texture from scene/patterns/
};

/** Default params of each primitive type (sizes in metres). */
export const PRIMITIVE_PARAMS = {
  sphere: {radius: 0.5},
  box: {width: 1, height: 1, depth: 1, bevel: 0},
  plane: {width: 2, height: 2},
  cylinder: {radiusTop: 0.5, radiusBottom: 0.5, height: 1},
  cone: {radius: 0.5, height: 1},
  torus: {radius: 0.4, tube: 0.15},
  capsule: {radius: 0.3, length: 0.6},
  disk: {radius: 0.5},
  light: {shape: "rect", width: 1, height: 1, color: "#ffffff", intensity: 10},
};

/**
 * Near-pure function (reads the clock and Math.random). Returns a short unique id with a prefix.
 *
 * Args:
 *   prefix (string): "obj", "mat", ...
 *
 * Returns:
 *   string
 *
 * Examples:
 *   >>> // uid("obj") -> "obj_lq3k9x_4f2a"
 */
export function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Pure function (given an id). Builds a material with defaults filled in.
 *
 * Args:
 *   fields (object): Any Material fields; id is required for stable references.
 *
 * Returns:
 *   object: Material
 *
 * Examples:
 *   >>> // material({id: "gold", name: "Gold", color: "#ffcc66", metalness: 1, roughness: 0.2}).ior -> 1.5
 */
export function material(fields) {
  return {...DEFAULT_MATERIAL, ...fields};
}

/**
 * Pure function. Builds a scene object with defaults filled in. Rotation is Euler XYZ in degrees.
 *
 * Args:
 *   fields (object): {id, name, type, params?, position?, rotation?, scale?, material?, visible?}
 *
 * Returns:
 *   object: SceneObject
 *
 * Examples:
 *   >>> // object({id: "o1", type: "sphere", material: "m1"}).params -> {radius: 0.5}
 */
export function object(fields) {
  const type = fields.type;
  if (typeof type !== "string" || !type) throw new Error(`An object in the scene has no type${fields.name ? ` (${fields.name})` : ""}.`);
  return {
    name: type[0].toUpperCase() + type.slice(1),
    position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    material: null, visible: true,
    ...fields,
    params: {...(PRIMITIVE_PARAMS[type] ?? {}), ...(fields.params ?? {})},
  };
}

/**
 * Pure function. A new document with an empty stage: a grey floor, a key light and a studio world.
 *
 * Returns:
 *   object: document
 *
 * Examples:
 *   >>> // emptyDoc().objects.length -> 2
 */
export function emptyDoc() {
  return {
    version: DOC_VERSION,
    name: "Untitled",
    camera: {position: [3.2, 2.2, 4.2], target: [0, 0.5, 0], focalLength: 40, fStop: 4, focusDistance: 5, apertureBlades: 0, dof: false},
    world: {preset: "studio", intensity: 1, rotation: 0, sunElevation: 35, sunAzimuth: 40, sunSize: 1.5, background: "environment", backgroundColor: "#202020", backgroundBlur: 0},
    render: {bounces: 6, transmissiveBounces: 10, exposure: 1, toneMapping: "agx", mis: true, filterGlossy: 0.5, lightsVisible: true, glassShadows: false, width: 1920, height: 1080, samples: 512},
    materials: [material({id: "mat_floor", name: "Floor", color: "#9a9a9a", roughness: 0.6}), material({id: "mat_default", name: "Clay", color: "#d8d0c4", roughness: 0.45})],
    objects: [
      object({id: "obj_floor", name: "Floor", type: "plane", params: {width: 20, height: 20}, rotation: [-90, 0, 0], material: "mat_floor"}),
      object({id: "obj_key", name: "Key light", type: "light", params: {shape: "rect", width: 2, height: 2, color: "#fff4e6", intensity: 6}, position: [2, 4, 2], rotation: [-30, 45, 0]}),
    ],
  };
}

/**
 * Pure function. Fills missing fields of a loaded document with defaults, so files from older versions keep working.
 * Throws on a document that is not a Penguin Tracer scene.
 *
 * Args:
 *   doc (object): parsed JSON
 *
 * Returns:
 *   object: a complete document
 *
 * Examples:
 *   >>> // normalizeDoc({version: 1, objects: [], materials: []}).camera.focalLength -> 40
 */
export function normalizeDoc(doc) {
  if (!doc || typeof doc !== "object" || !Array.isArray(doc.objects) || !Array.isArray(doc.materials)) throw new Error("Not a Penguin Tracer scene: it needs objects and materials lists.");
  if (doc.version > DOC_VERSION) throw new Error(`This scene is from a newer Penguin Tracer (version ${doc.version}).`);
  const base = emptyDoc();
  const merged = {
    version: DOC_VERSION,
    name: doc.name ?? base.name,
    camera: {...base.camera, ...doc.camera},
    world: {...base.world, ...doc.world},
    render: {...base.render, ...doc.render},
    materials: doc.materials.map(material),
    objects: doc.objects.map(object),
  };
  for (const group of ["camera", "world", "render"]) checkNumbers(group, merged[group], base[group]);
  return merged;
}

/**
 * Pure function. Throws when a settings group has a number field (or a list of numbers, like a position) that is not a
 * finite number: NaN or text there stalls the path tracer.
 *
 * Args:
 *   group (string): "camera", "world" or "render" (for the message)
 *   values (object): the group as loaded
 *   defaults (object): the group's defaults; its numeric fields say which fields must be numbers
 *
 * Examples:
 *   >>> // checkNumbers("camera", {focalLength: 40}, {focalLength: 40})  -> undefined
 *   >>> // checkNumbers("camera", {focalLength: "x"}, {focalLength: 40}) -> throws "camera.focalLength must be a number."
 *   >>> // checkNumbers("camera", {position: [0, "y", 1]}, {position: [0, 0, 0]}) -> throws "camera.position must be 3 numbers."
 */
function checkNumbers(group, values, defaults) {
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = values[key];
    if (typeof fallback === "number" && !Number.isFinite(value)) throw new Error(`${group}.${key} must be a number.`);
    if (Array.isArray(fallback) && !(Array.isArray(value) && value.length === fallback.length && value.every(Number.isFinite))) throw new Error(`${group}.${key} must be ${fallback.length} numbers.`);
  }
}

/**
 * Pure function. The material with an id, or undefined.
 *
 * Examples:
 *   >>> // findMaterial({materials: [{id: "a"}]}, "a") -> {id: "a"}
 */
export function findMaterial(doc, id) {
  return doc.materials.find(entry => entry.id === id);
}

/**
 * Pure function. The object with an id, or undefined.
 *
 * Examples:
 *   >>> // findObject({objects: [{id: "a"}]}, "a") -> {id: "a"}
 */
export function findObject(doc, id) {
  return doc.objects.find(entry => entry.id === id);
}
