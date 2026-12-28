/**
 * Shared building blocks for the 3D parts: the material library (shared by every part, so the GPU holds each look once),
 * a builder that merges a part's boxes, cylinders and bars into one mesh per material, and the text label for chip bodies.
 * Part frame: x right, y up (the part rests on y = 0), z down the screen (footprint y). See parts3d.js.
 */
import * as THREE from "three";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";

const CYLINDER_SEGMENTS = 28;  // a round lead or can looks round up close without a heavy mesh
const ROUNDED_BOX_SEGMENTS = 2;  // two segments per rounded corner: soft edges for a few dozen triangles
const HOVER_EMISSIVE = 0x2f6dff;  // blue tint added to a hovered part
const HOVER_EMISSIVE_STRENGTH = 0.55;
const LABEL_PX_HEIGHT = 96;  // canvas height of a chip-body label; the width follows the text

/** Material recipes by name. `metalness: 1` ones get their look from the room reflections (RoomEnvironment). */
const RECIPES = {
  icBody: {color: "#19191c", roughness: 0.52, clearcoat: 0.12, clearcoatRoughness: 0.5},
  plastic: {color: "#202124", roughness: 0.5},
  darkGrey: {color: "#303034", roughness: 0.55},
  rubber: {color: "#0d0d0e", roughness: 0.9},
  whitePlastic: {color: "#e4e0d2", roughness: 0.5},
  ceramic: {color: "#a9824f", roughness: 0.68},
  resistorBody: {color: "#1d1d1f", roughness: 0.5},
  carbonBody: {color: "#d3b78a", roughness: 0.62},
  glassBody: {color: "#2a2623", roughness: 0.2, clearcoat: 0.8},
  silver: {color: "#d3d6db", metalness: 1, roughness: 0.27},
  tin: {color: "#b9bcc2", metalness: 1, roughness: 0.36},
  steel: {color: "#a3a8b0", metalness: 1, roughness: 0.34},
  gold: {color: "#e3b04b", metalness: 1, roughness: 0.24},
  brass: {color: "#c9a14a", metalness: 1, roughness: 0.3},
  dark: {color: "#050506", roughness: 0.9},
  white: {color: "#f2f1ea", roughness: 0.6},
  cream: {color: "#dcdad0", roughness: 0.42, clearcoat: 0.3},
};

const shared = new Map();

/**
 * Query. A shared material by recipe name, made on first use.
 * @param {string} name a key of RECIPES
 * @returns {THREE.MeshPhysicalMaterial}
 */
export function material(name) {
  if (!RECIPES[name]) throw new Error(`Unknown part material "${name}"`);
  if (!shared.has(name)) shared.set(name, new THREE.MeshPhysicalMaterial({...RECIPES[name]}));
  return shared.get(name);
}

/**
 * Query. A shared painted-plastic material of one colour.
 * @param {string} hex e.g. '#1f3a7a'
 * @param {object} [extra] MeshPhysicalMaterial options
 */
export function paint(hex, extra = {}) {
  const key = `paint:${hex}:${JSON.stringify(extra)}`;
  if (!shared.has(key)) shared.set(key, new THREE.MeshPhysicalMaterial({color: hex, roughness: 0.5, ...extra}));
  return shared.get(key);
}

/**
 * Query. A see-through coloured plastic (LED lens), glowing a little in its own colour.
 * @param {string} hex
 * @param {number} opacity
 */
export function lensMaterial(hex, opacity) {
  const key = `lens:${hex}:${opacity}`;
  if (!shared.has(key)) shared.set(key, new THREE.MeshPhysicalMaterial({color: hex, transparent: true, opacity, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, emissive: hex, emissiveIntensity: 0.35, side: THREE.DoubleSide}));
  return shared.get(key);
}

const hoverCache = new Map();  // a Map, not a WeakMap: disposeShared must be able to list the copies
/**
 * Query. A copy of a material with a blue glow, used while the pointer is over a part (cached per material).
 * @param {THREE.Material} source
 * @returns {THREE.Material}
 */
export function hoverMaterial(source) {
  if (!hoverCache.has(source)) {
    const copy = source.clone();
    copy.emissive = new THREE.Color(HOVER_EMISSIVE);
    copy.emissiveIntensity = HOVER_EMISSIVE_STRENGTH;
    hoverCache.set(source, copy);
  }
  return hoverCache.get(source);
}

const labels = new Map();
/**
 * Query. A texture with printed text (the marking on a chip), white ink on transparent, cached by text. Returns the texture and its width/height ratio.
 * @param {string} text
 * @returns {{texture: THREE.CanvasTexture, aspect: number}}
 */
export function labelTexture(text) {
  if (!labels.has(text)) {
    const font = `600 ${Math.round(LABEL_PX_HEIGHT * 0.62)}px ui-monospace, Menlo, Consolas, monospace`;
    const probe = document.createElement("canvas").getContext("2d");
    probe.font = font;
    const width = Math.ceil(probe.measureText(text).width + LABEL_PX_HEIGHT * 0.3);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = LABEL_PX_HEIGHT;
    const ctx = canvas.getContext("2d");
    ctx.font = font;
    ctx.fillStyle = "#d8d8d4";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, width / 2, LABEL_PX_HEIGHT / 2);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    labels.set(text, {texture, aspect: width / LABEL_PX_HEIGHT});
  }
  return labels.get(text);
}

/** Command. Free the GPU copies of every shared material and label (they are rebuilt on next use). */
export function disposeShared() {
  for (const m of shared.values()) m.dispose();
  for (const {texture} of labels.values()) texture.dispose();
  for (const copy of hoverCache.values()) copy.dispose();
}

const X_AXIS = new THREE.Vector3(1, 0, 0);

/** Pure function. Keep only position, normal and uv, non-indexed, so geometries of any kind merge. */
function normalize(geometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
  if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
  return g;
}

/** Collects a part's pieces and merges them into one mesh per material. */
export class PartBuilder {
  /** @param {{thickness: number}} ctx board thickness, so leads reach past the bottom face */
  constructor(ctx) {
    this.ctx = ctx;
    this.groups = new Map();  // material -> geometries
    this.extra = [];  // meshes that cannot be merged (label planes)
  }

  /** Command. Add a ready geometry (already in part coordinates). @param {string|THREE.Material} mat recipe name or material */
  add(mat, geometry) {
    const m = typeof mat === "string" ? material(mat) : mat;
    if (!this.groups.has(m)) this.groups.set(m, []);
    this.groups.get(m).push(normalize(geometry));
    return this;
  }

  /** Command. A box of size w (x) h (y) d (z) centred at (x, y, z). */
  box(mat, w, h, d, x, y, z) { return this.add(mat, new THREE.BoxGeometry(w, h, d).translate(x, y, z)); }

  /** Command. A box with soft edges. @param {number} r corner radius, mm */
  rbox(mat, w, h, d, r, x, y, z) { return this.add(mat, new RoundedBoxGeometry(w, h, d, ROUNDED_BOX_SEGMENTS, Math.min(r, w / 2, h / 2, d / 2) * 0.99).translate(x, y, z)); }

  /** Command. A cylinder (or cone) centred at (x, y, z) with its axis along 'y' (up), 'x' or 'z'. */
  cyl(mat, rTop, rBottom, h, x, y, z, axis = "y", segments = CYLINDER_SEGMENTS) {
    const g = new THREE.CylinderGeometry(rTop, rBottom, h, segments);
    if (axis === "x") g.rotateZ(Math.PI / 2); else if (axis === "z") g.rotateX(Math.PI / 2);
    return this.add(mat, g.translate(x, y, z));
  }

  /** Command. A sphere (or ellipsoid with scale [sx, sy, sz]). */
  sphere(mat, r, x, y, z, scale = [1, 1, 1]) { return this.add(mat, new THREE.SphereGeometry(r, 20, 14).scale(...scale).translate(x, y, z)); }

  /** Command. A flat bar from p0 to p1 ([x, y, z] each) of cross-section wide (sideways) x thick (the other way). */
  bar(mat, p0, p1, wide, thick) {
    const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1), dir = b.clone().sub(a), length = dir.length();
    const g = new THREE.BoxGeometry(length, thick, wide);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(X_AXIS, dir.normalize()));
    return this.add(mat, g.translate(...a.add(b).multiplyScalar(0.5).toArray()));
  }

  /** Command. A round lead from below the board (it pokes out past the bottom face) up to height topY at (x, z). */
  lead(x, z, topY, r = 0.25, mat = "tin") {
    const bottom = -(this.ctx.thickness + LEAD_STICK_OUT);
    return this.cyl(mat, r, r, topY - bottom, x, (topY + bottom) / 2, z, "y", 12);
  }

  /** Command. A solid made from a 2D shape in the (x, z) plane, standing up from y0 to y0 + height. Optional soft edge. */
  extrude(mat, shape, height, y0 = 0, bevel = 0) {
    const g = new THREE.ExtrudeGeometry(shape, {depth: Math.max(height - 2 * bevel, 0.01), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 14});
    g.rotateX(Math.PI / 2);  // shape y becomes world z; the extrusion (z) goes down
    g.translate(0, y0 + height - bevel, 0);  // lift: top of the solid at y0 + height
    return this.add(mat, g);
  }

  /** Command. Print a text on a flat top face at height y, w x d mm area; the text runs along x, or along z when `alongZ`. */
  label(text, w, d, y, alongZ = false) {
    if (!text) return this;
    const {texture, aspect} = labelTexture(text);
    const long = alongZ ? d : w, short = alongZ ? w : d;
    const height = Math.min(short, long / aspect), width = height * aspect;
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({map: texture, transparent: true, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2}));
    plane.rotation.x = -Math.PI / 2;
    plane.userData.ownMaterial = true;  // this one is not shared: dispose it with the part
    const holder = new THREE.Group();
    holder.add(plane);
    holder.position.y = y;
    holder.rotation.y = alongZ ? -Math.PI / 2 : 0;  // text direction +x becomes +z, its top turns toward +x (the notch is on the reader's left)
    this.extra.push(holder);
    return this;
  }

  /** Command. Merge everything into a Group with one mesh per material. */
  build() {
    const group = new THREE.Group();
    for (const [mat, geometries] of this.groups) {
      const mesh = new THREE.Mesh(mergeGeometries(geometries, false), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    for (const extra of this.extra) group.add(extra);
    return group;
  }
}

export const LEAD_STICK_OUT = 1.0;  // how far a through-hole lead pokes out of the bottom face, mm (typical after the leads are trimmed)
