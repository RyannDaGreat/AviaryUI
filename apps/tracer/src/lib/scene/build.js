/**
 * SceneSync keeps a three.js scene equal to the document, changing only what changed, and reports what kind of
 * update the path tracer needs (geometry rebuild or refit, materials, lights).
 *
 * Light objects are a Group carrying the transform, holding a RectAreaLight (or a circular ShapedAreaLight) turned to
 * emit along the group's -Y: an unrotated light hangs from the ceiling and points down.
 */
import * as THREE from "three";
import {ShapedAreaLight} from "three-gpu-pathtracer";
import {objectGeometry, geometryKey} from "./geometry.js";
import {patternTextures} from "./patterns.js";

const DEG = Math.PI / 180;

/**
 * Command. Copies a document material into a MeshPhysicalMaterial.
 *
 * Args:
 *   target (THREE.MeshPhysicalMaterial): mutated
 *   source (object): document Material
 */
export function applyMaterial(target, source) {
  target.name = source.name;
  target.color.set(source.color);
  for (const key of ["metalness", "roughness", "transmission", "ior", "thickness", "attenuationDistance", "clearcoat", "clearcoatRoughness", "sheen", "sheenRoughness", "iridescence", "specularIntensity", "emissiveIntensity", "opacity"]) target[key] = source[key];
  target.attenuationColor.set(source.attenuationColor);
  target.sheenColor.set(source.sheenColor);
  target.emissive.set(source.emissiveIntensity > 0 ? source.emissive : "#000000");
  target.transparent = source.opacity < 1;
  target.side = THREE.DoubleSide;  // open surfaces show from both sides, and refraction needs the back faces where rays leave glass
  const maps = patternTextures(source);
  target.map = maps?.map ?? null;
  target.roughnessMap = maps?.roughnessMap ?? null;
  target.normalMap = maps?.normalMap ?? null;
  target.needsUpdate = true;
}

/**
 * Command. Sets an Object3D's position, rotation (document degrees) and scale.
 */
function applyTransform(node, object) {
  node.position.fromArray(object.position);
  node.rotation.set(object.rotation[0] * DEG, object.rotation[1] * DEG, object.rotation[2] * DEG, "XYZ");
  node.scale.fromArray(object.scale);
}

/**
 * Near-pure function (allocates three.js objects). A light node for a light object.
 *
 * Returns:
 *   THREE.Group holding the light as its only child
 */
function makeLight(object) {
  const group = new THREE.Group();
  const light = object.params.shape === "disk" ? Object.assign(new ShapedAreaLight(), {isCircular: true}) : new THREE.RectAreaLight();
  light.rotation.x = -Math.PI / 2;  // area lights emit along their -Z; this turns that to the group's -Y
  group.add(light);
  group.userData.light = light;
  return group;
}

/**
 * Command. Copies light params into the light, scaling its size by the object's scale (the path tracer reads width and
 * height, not the node's scale).
 */
function applyLight(group, object) {
  const light = group.userData.light, {params} = object;
  light.color.set(params.color);
  light.intensity = params.intensity;
  const diameter = params.shape === "disk" ? params.width : null;
  light.width = (diameter ?? params.width) * Math.abs(object.scale[0]);
  light.height = (diameter ?? params.height) * Math.abs(object.scale[2]);
  group.scale.set(1, 1, 1);
}

export class SceneSync {
  /**
   * Args:
   *   scene (THREE.Scene): the scene to keep in sync (the path tracer's scene)
   */
  constructor(scene) {
    this.scene = scene;
    this.nodes = new Map();      // object id -> {node, geometryKey, transformKey, materialId, visible, lightKey}
    this.materials = new Map();  // material id -> {material: MeshPhysicalMaterial, key}
    this.fallback = new THREE.MeshPhysicalMaterial({color: 0xff00ff, name: "Missing material"});  // magenta: a missing reference is loud, never silent
  }

  /**
   * Command. Brings the three.js scene in line with the document.
   *
   * Args:
   *   doc (object): plain (non-proxy) document
   *
   * Returns:
   *   {geometry: "none"|"refit"|"rebuild", materials: boolean, lights: boolean}
   */
  sync(doc) {
    const changes = {geometry: "none", materials: false, lights: false};
    const escalate = level => { if (level === "rebuild" || changes.geometry === "none") changes.geometry = level; };

    const liveMaterials = new Set();
    for (const source of doc.materials) {
      liveMaterials.add(source.id);
      const key = JSON.stringify(source);
      let entry = this.materials.get(source.id);
      if (!entry) { entry = {material: new THREE.MeshPhysicalMaterial(), key: null}; this.materials.set(source.id, entry); }
      if (entry.key !== key) { applyMaterial(entry.material, source); entry.key = key; changes.materials = true; }
    }
    for (const [id, entry] of this.materials) if (!liveMaterials.has(id)) { entry.material.dispose(); this.materials.delete(id); changes.materials = true; }

    const liveObjects = new Set();
    for (const object of doc.objects) {
      liveObjects.add(object.id);
      const isLight = object.type === "light";
      let entry = this.nodes.get(object.id);
      const gKey = geometryKey(object), tKey = JSON.stringify([object.position, object.rotation, object.scale]);
      if (entry && entry.isLight !== isLight) { this.remove(object.id); entry = null; }
      if (!entry) {
        const node = isLight ? makeLight(object) : new THREE.Mesh(objectGeometry(object), this.fallback);
        node.userData.id = object.id;
        this.scene.add(node);
        entry = {node, isLight, geometryKey: gKey, transformKey: null, materialId: undefined, visible: null};
        this.nodes.set(object.id, entry);
        if (isLight) changes.lights = true; else escalate("rebuild");
      }
      const {node} = entry;
      if (entry.visible !== object.visible) { node.visible = object.visible; entry.visible = object.visible; isLight ? changes.lights = true : escalate("rebuild"); }
      if (isLight) {
        if (entry.transformKey !== tKey || entry.geometryKey !== gKey) { applyTransform(node, object); applyLight(node, object); entry.transformKey = tKey; entry.geometryKey = gKey; changes.lights = true; }
        continue;
      }
      if (entry.geometryKey !== gKey) { node.geometry.dispose(); node.geometry = objectGeometry(object); entry.geometryKey = gKey; escalate("rebuild"); }
      if (entry.transformKey !== tKey) { applyTransform(node, object); entry.transformKey = tKey; escalate("refit"); }
      const material = this.materials.get(object.material)?.material ?? this.fallback;
      if (node.material !== material) { node.material = material; entry.materialId = object.material; escalate("rebuild"); }
    }
    for (const id of [...this.nodes.keys()]) if (!liveObjects.has(id)) { const wasLight = this.nodes.get(id).isLight; this.remove(id); wasLight ? changes.lights = true : escalate("rebuild"); }
    return changes;
  }

  /** Command. Removes one object's node from the scene and frees its geometry. */
  remove(id) {
    const {node, isLight} = this.nodes.get(id);
    this.scene.remove(node);
    if (!isLight) node.geometry.dispose();
    this.nodes.delete(id);
  }

  /** Query. The three.js node of an object id, or undefined. */
  node(id) {
    return this.nodes.get(id)?.node;
  }
}
