/**
 * The asset store: imported OBJ and GLB meshes. Kept out of the reactive document (they are large and never change),
 * keyed by asset id. Each asset keeps its original file bytes (base64, embedded in saved scenes) and its parsed parts:
 * one BufferGeometry per mesh primitive, already in the file's model space, with suggested material fields.
 */
import * as THREE from "three";
import {OBJLoader} from "three/examples/jsm/loaders/OBJLoader.js";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {mergeGeometries, mergeVertices} from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** id -> {name, format, base64, parts: [{name, geometry, material}]} */
const store = new Map();

/**
 * Pure function. Bytes to base64 text.
 *
 * Examples:
 *   >>> // bytesToBase64(new Uint8Array([104, 105])) -> "aGk="
 */
export function bytesToBase64(bytes) {
  const CHUNK = 0x8000;  // String.fromCharCode takes its bytes as arguments; larger chunks overflow the call stack
  let text = "";
  for (let i = 0; i < bytes.length; i += CHUNK) text += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(text);
}

/**
 * Pure function. Base64 text to bytes.
 *
 * Examples:
 *   >>> // base64ToBytes("aGk=") -> Uint8Array [104, 105]
 */
export function base64ToBytes(text) {
  return Uint8Array.from(atob(text), char => char.charCodeAt(0));
}

/**
 * Pure function. Strips a geometry to the attributes the path tracer reads (position, normal, uv), non-indexed
 * groups removed, normals computed when missing.
 *
 * Args:
 *   geometry (THREE.BufferGeometry)
 *
 * Returns:
 *   THREE.BufferGeometry
 *
 * Examples:
 *   >>> // cleanGeometry(objGeometry).attributes -> {position, normal, uv}
 */
function cleanGeometry(geometry) {
  const clean = new THREE.BufferGeometry();
  clean.setIndex(geometry.index);
  clean.setAttribute("position", geometry.attributes.position);
  if (geometry.attributes.normal) clean.setAttribute("normal", geometry.attributes.normal);
  else { const welded = mergeVertices(clean); welded.computeVertexNormals(); return welded; }
  if (geometry.attributes.uv) clean.setAttribute("uv", geometry.attributes.uv);
  return clean;
}

/**
 * Pure function. Suggested document material fields from a three.js material of an imported file.
 *
 * Examples:
 *   >>> // materialFields(new THREE.MeshStandardMaterial({color: 0xff0000, metalness: 1})) -> {color: "#ff0000", metalness: 1, ...}
 */
function materialFields(source) {
  const fields = {name: source.name || "Imported", color: "#" + (source.color ?? new THREE.Color(1, 1, 1)).getHexString()};
  for (const key of ["metalness", "roughness", "transmission", "ior", "thickness", "clearcoat", "clearcoatRoughness", "sheen", "iridescence", "opacity"]) {
    if (typeof source[key] === "number") fields[key] = source[key];
  }
  if (source.emissive && source.emissiveIntensity > 0 && source.emissive.getHex() !== 0) { fields.emissive = "#" + source.emissive.getHexString(); fields.emissiveIntensity = source.emissiveIntensity; }
  if (source.shininess !== undefined && source.roughness === undefined) fields.roughness = Math.sqrt(2 / (source.shininess + 2));  // Phong exponent to GGX roughness (Walter et al.)
  return fields;
}

/**
 * Command (async). Parses OBJ or GLB bytes into parts: every mesh in the file, baked to model space, merged per material.
 *
 * Args:
 *   bytes (Uint8Array)
 *   format ("obj" | "glb")
 *
 * Returns:
 *   Promise<Array<{name, geometry, material}>>
 */
async function parse(bytes, format) {
  let root;
  if (format === "obj") root = new OBJLoader().parse(new TextDecoder().decode(bytes));
  else if (format === "glb" || format === "gltf") root = (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "")).scene;
  else throw new Error(`Unsupported mesh format "${format}". Use .obj or .glb.`);
  root.updateMatrixWorld(true);
  const groups = new Map();  // material -> geometries in model space
  root.traverse(node => {
    if (!node.isMesh) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
    const pieces = geometry.groups.length > 1 && materials.length > 1
      ? geometry.groups.map(group => ({material: materials[group.materialIndex], geometry: subGeometry(geometry, group)}))
      : [{material: materials[0], geometry}];
    for (const piece of pieces) {
      if (!groups.has(piece.material)) groups.set(piece.material, []);
      groups.get(piece.material).push(cleanGeometry(piece.geometry));
    }
  });
  if (!groups.size) throw new Error("The file has no meshes.");
  return [...groups].map(([source, geometries]) => {
    const unified = geometries.map(geometry => {
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      if (!flat.attributes.uv) flat.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(flat.attributes.position.count * 2), 2));  // merging needs the same attributes on every piece
      return flat;
    });
    return {name: source.name || "Part", geometry: mergeGeometries(unified), material: materialFields(source)};
  });
}

/**
 * Pure function. The triangles of one draw group of a geometry, as their own non-indexed geometry.
 *
 * Examples:
 *   >>> // subGeometry(geometry, {start: 0, count: 36}).attributes.position.count -> 36
 */
function subGeometry(geometry, group) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const out = new THREE.BufferGeometry();
  for (const [key, attribute] of Object.entries(flat.attributes)) {
    out.setAttribute(key, new THREE.BufferAttribute(attribute.array.slice(group.start * attribute.itemSize, (group.start + group.count) * attribute.itemSize), attribute.itemSize));
  }
  return out;
}

/**
 * Command (async). Adds an asset to the store from its file bytes and parses it.
 *
 * Args:
 *   id (string): asset id
 *   name (string): file name
 *   format ("obj" | "glb")
 *   bytes (Uint8Array)
 *
 * Returns:
 *   Promise<Array<{name, geometry, material}>>: the parts
 */
export async function addAsset(id, name, format, bytes) {
  const parts = await parse(bytes, format);
  store.set(id, {name, format, base64: bytesToBase64(bytes), parts});
  return parts;
}

/**
 * Query. The geometry of one part of an asset. Throws if the asset is not loaded.
 *
 * Examples:
 *   >>> // assetGeometry("asset_x", 0) -> BufferGeometry
 */
export function assetGeometry(id, part) {
  const asset = store.get(id);
  if (!asset) throw new Error(`Mesh asset "${id}" is not loaded.`);
  if (!asset.parts[part]) throw new Error(`Mesh asset "${asset.name}" has no part ${part} (it has ${asset.parts.length}).`);
  return asset.parts[part].geometry.clone();
}

/**
 * Query. How many parts (one per material) an asset has. Throws if the asset is not loaded.
 *
 * Examples:
 *   >>> // assetPartCount("asset_blocks") -> 2
 */
export function assetPartCount(id) {
  const asset = store.get(id);
  if (!asset) throw new Error(`Mesh asset "${id}" is not loaded.`);
  return asset.parts.length;
}

/**
 * Query. The embeddable form of the assets a document uses: {id: {name, format, data}}.
 *
 * Examples:
 *   >>> // serializeAssets(doc) -> {asset_x: {name: "teapot.obj", format: "obj", data: "dj..."}}
 */
export function serializeAssets(doc) {
  const used = new Set(doc.objects.filter(entry => entry.type === "mesh").map(entry => entry.params.asset));
  return Object.fromEntries([...used].map(id => {
    const asset = store.get(id);
    if (!asset) throw new Error(`Mesh asset "${id}" is not loaded.`);
    return [id, {name: asset.name, format: asset.format, data: asset.base64}];
  }));
}

/**
 * Command (async). Loads the assets embedded in a saved file into the store.
 *
 * Args:
 *   assets (object): {id: {name, format, data}} or undefined
 */
export async function loadAssets(assets = {}) {
  for (const [id, asset] of Object.entries(assets)) {
    if (!store.has(id)) await addAsset(id, asset.name, asset.format, base64ToBytes(asset.data));
  }
}

/**
 * Query. The uniform scale and offset that put an asset on the floor at the origin, about `size` metres across.
 *
 * Args:
 *   id (string): asset id
 *   size (number): target largest dimension in metres
 *
 * Returns:
 *   {scale: number, position: [x, y, z]}
 *
 * Examples:
 *   >>> // fitAsset("asset_teapot", 1) -> {scale: 0.01, position: [0, 0.002, 0]} for a teapot 100 units wide
 */
export function fitAsset(id, size) {
  const box = new THREE.Box3();
  for (const part of store.get(id).parts) { part.geometry.computeBoundingBox(); box.union(part.geometry.boundingBox); }
  const extent = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const scale = size / Math.max(extent.x, extent.y, extent.z, 1e-9);
  return {scale, position: [-center.x * scale, -box.min.y * scale, -center.z * scale]};
}
