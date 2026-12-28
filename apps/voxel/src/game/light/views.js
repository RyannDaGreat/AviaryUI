/**
 * Part views: part blocks are not in the chunk meshes (the mesher skips them), so this draws them. Every part is a few boxes
 * ("pieces"); all pieces of all parts near the player go into two instanced meshes: `lit` (dimmed by the light at the part) and
 * `glow` (full brightness: lamp globes, filter glass, lantern lens). Turning a mirror or running a rotor rewrites instance
 * matrices only, so it never touches a chunk.
 * A piece is either a flat colour or "skinned": it samples the block tile array (the renderer's `uTiles`) through two small instanced
 * attributes (tile layers, unturned centre), so the bodies of parts wear the same plates as their icons and held cubes. Still one draw
 * call per layer.
 */
import * as THREE from "three";
import {BIN_RGB, DIR_DX, DIR_DY, DIR_DZ, DOWN, FIXED, ROTOR_STEP, UP, POWER_MIN} from "./constants.js";
import {PARTS, liftPlatformBox, pistonHeadBox} from "./parts.js";
import {RPM_TO_RAD, SOURCE_SPEED} from "./kinetics.js";
import {machinePieces} from "./machine-views.js";
import {powerPieces} from "./power-views.js";
import {blocks, ID, tileLayer} from "../blocks.js";
import {TILE_ARRAYS} from "../shaders/layers.js";
import {pickTileUniforms, tileArrayGlsl} from "../textures/tilearrays.js";
import {bindFog} from "../shaders/fog.js";

/** Parts farther than this (blocks) from the camera are not drawn as models (their beams still are). */
const VIEW_RADIUS = 80;
/** Seconds between light samples of the parts (light changes slowly). */
const LIGHT_PERIOD = 0.4;
/** Darkest a part is drawn, like creatures (0..1 of full light). */
const MIN_LIGHT = 0.14;
/** Most pieces any one part kind makes (a layer is sized for this many per part before writing). */
const MAX_PIECES_PER_PART = 32;
/** Pieces the instanced meshes start with; they double when full. */
const START_PIECES = 512;
/** Shade of each cube face (+x, -x, +y, -y, +z, -z): the same flat light direction as the pixel-art blocks. */
const FACE_SHADE = [0.82, 0.82, 1, 0.55, 0.7, 0.7];
const ROTOR_TURN = ROTOR_STEP * 8;
/** Frames a shutter takes to swing fully (smoothing rate per second). */
const SHUTTER_RATE = 8;
/** Eighth of a turn in radians: facings step 45 degrees. */
const STEP_ANGLE = Math.PI / 4;

const AXIS_Y = new THREE.Vector3(0, 1, 0), AXIS_X = new THREE.Vector3(1, 0, 0);
const IDENTITY = new THREE.Quaternion();
/** Steel of the beam part plates (light/tiles.js STEEL ramp): the darkest tone and the middle one, for small fittings that carry no tile. */
const STEEL_DARK = "#3a4050", STEEL_MID = "#60687a";

/**
 * Pure function. Quaternion components [x, y, z, w] that turn a model made facing north (-z) toward a facing.
 *
 * @param {number} facing - 0..7 compass step clockwise from north, 8 up, 9 down
 * @returns {number[]}
 *
 * @example facingQuat(0) // [0, 0, 0, 1]
 * @example facingQuat(2).map(v => +v.toFixed(3)) // [0, -0.707, 0, 0.707] (east: a quarter turn clockwise seen from above)
 */
export function facingQuat(facing) {
  const q = new THREE.Quaternion();
  if (facing === UP) q.setFromAxisAngle(AXIS_X, Math.PI / 2);
  else if (facing === DOWN) q.setFromAxisAngle(AXIS_X, -Math.PI / 2);
  else q.setFromAxisAngle(AXIS_Y, -facing * STEP_ANGLE);
  return [q.x, q.y, q.z, q.w].map(v => (Object.is(v, -0) ? 0 : v));
}

/**
 * Pure function. The pieces of one part: boxes `{c: [x, y, z] centre, s: [sx, sy, sz] size, color, skin, glow, turn}` in block-local space
 * (block centre is the origin, the block spans -0.5..0.5; `turn` rotates the piece and its centre). `skin` (see skinLayers) paints the
 * piece with block tiles, so the part in the world is made of the same plates as its icon; a skinned piece needs no colour.
 *
 * @param {object} part - {kind, facing, a, b, x, y, z}
 * @param {object} ctx - {alpha, power, open, spin}: tick fraction, milli-lumens in, shutter openness 0..1, rotor angle (radians)
 * @returns {Array<{c: number[], s: number[], color?: string, skin?: true|string|object, glow?: boolean, turn?: number[], axisAligned?: boolean}>}
 *
 * @example piecesOf({kind: "lamp", facing: 0, a: 0, b: 0, x: 0, y: 0, z: 0}, {power: 0}).length // 7 (a foot, a glass core, four cage posts, a cap)
 * @example piecesOf({kind: "lamp", facing: 0, a: 0, b: 0, x: 0, y: 0, z: 0}, {power: 0})[0].skin // true (the beam_lamp tiles)
 */
export function piecesOf(part, ctx) {
  const spec = PARTS.get(part.kind);
  const turn = facingQuat(part.facing);
  switch (part.kind) {
    case "lantern": {
      const drop = part.facing === UP || part.facing === DOWN ? 0 : -0.2;
      return [
        {c: [0, drop, 0.08], s: [0.5, 0.5, 0.5], skin: true, turn},
        {c: [0, drop, -0.18], s: [0.34, 0.34, 0.04], color: "#ffeab0", glow: true, turn},
        {c: [0, drop, 0.35], s: [0.4, 0.4, 0.06], color: STEEL_DARK, turn},
        {c: [0, drop + 0.29, 0.08], s: [0.12, 0.08, 0.3], color: STEEL_DARK, turn},
      ];
    }
    case "mirror":
      return [
        {c: [0, -0.46, 0], s: [0.34, 0.08, 0.34], skin: true},
        {c: [0, -0.02, 0], s: [0.9, 0.86, 0.07], color: "#e8f2ff", glow: true, turn},
        {c: [0, -0.02, 0.055], s: [0.92, 0.88, 0.05], skin: true, turn},
        {c: [0, -0.02, 0], s: [0.1, 0.9, 0.1], color: STEEL_MID, turn},
      ];
    case "splitter": {
      const q = facingQuat(part.facing);
      return [
        {c: [0, -0.46, 0], s: [0.34, 0.08, 0.34], skin: true},
        {c: [0, -0.02, 0], s: [0.9, 0.86, 0.07], color: "#a9d6ff", glow: true, turn: q},
        {c: [0, -0.02, 0], s: [0.9, 0.86, 0.04], color: "#ffffff", glow: true, turn: q},
        {c: [0, -0.02, 0], s: [0.1, 0.9, 0.1], color: STEEL_MID, turn: q},
      ];
    }
    case "shutter": {
      const gap = 0.04 + 0.16 * (1 - ctx.open);
      const slat = (y) => ({c: [0, y, 0], s: [0.78, gap, 0.78], skin: {side: "beam_shutter_side"}});
      return [
        ...[[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]].map(([x, z]) => ({c: [x, 0, z], s: [0.14, 0.96, 0.14], skin: true})),
        slat(-0.33), slat(-0.11), slat(0.11), slat(0.33),
      ];
    }
    case "lamp": {
      const lit = ctx.power >= POWER_MIN;
      return [ // a glass core in a steel cage between a skinned foot and cap, like the icon's amber lens in its plate
        {c: [0, -0.44, 0], s: [0.56, 0.12, 0.56], skin: true},
        {c: [0, -0.13, 0], s: [0.44, 0.5, 0.44], color: lit ? "#ffd070" : "#6a5a44", glow: lit},
        ...[[-0.235, -0.235], [0.235, -0.235], [-0.235, 0.235], [0.235, 0.235]].map(([x, z]) => ({c: [x, -0.13, z], s: [0.07, 0.5, 0.07], color: STEEL_DARK})),
        {c: [0, 0.14, 0], s: [0.56, 0.06, 0.56], skin: true},
      ];
    }
    case "rotor": {
      const spin = new THREE.Quaternion().setFromAxisAngle(AXIS_Y, -ctx.spin);
      const t = [spin.x, spin.y, spin.z, spin.w];
      return [
        {c: [0, -0.12, 0], s: [0.9, 0.74, 0.9], skin: true},
        {c: [0, 0.4, 0], s: [0.84, 0.18, 0.84], skin: true, turn: t},
        {c: [0, 0.4, -0.28], s: [0.14, 0.2, 0.3], color: "#ffd070", glow: true, turn: t},
        {c: [0, 0.4, 0], s: [0.3, 0.22, 0.3], color: STEEL_DARK, turn: t},
      ];
    }
    case "piston": {
      const head = pistonHeadBox(part, ctx.a), c = [part.x + 0.5, part.y + 0.5, part.z + 0.5];
      const h = [0, 1, 2].map(i => (head[i] + head[i + 3]) / 2 - c[i]), hs = [0, 1, 2].map(i => head[i + 3] - head[i]);
      const f = part.facing, axis = DIR_DX[f] ? 0 : DIR_DY[f] ? 1 : 2, sign = DIR_DX[f] + DIR_DY[f] + DIR_DZ[f];
      const extend = Math.max(0, ctx.a / FIXED);
      const rod = [0, 0, 0], rodS = [0.34, 0.34, 0.34];
      rod[axis] = sign * (0.2125 + extend / 2); rodS[axis] = 0.2 + extend;
      return [
        {c: [0, 0, 0], s: [0.88, 0.88, 0.88], skin: true, axisAligned: true},
        {c: rod, s: rodS, color: STEEL_MID, axisAligned: true},
        {c: h, s: hs, skin: {side: "beam_piston_top"}, axisAligned: true},
      ];
    }
    case "lift": {
      const box = liftPlatformBox(part, ctx.a), c = [part.x + 0.5, part.y + 0.5, part.z + 0.5];
      const mid = [0, 1, 2].map(i => (box[i] + box[i + 3]) / 2 - c[i]), size = [0, 1, 2].map(i => box[i + 3] - box[i]);
      const rise = ctx.a / FIXED;
      return [
        {c: [0, -0.31, 0], s: [1, 0.38, 1], skin: true},
        {c: [0, -0.12 + rise / 2, 0], s: [0.2, 0.0 + rise, 0.2], color: STEEL_DARK},
        {c: mid, s: size, skin: {side: "beam_lift_top", top: "beam_lift_side"}},
        {c: [mid[0], mid[1] + size[1] / 2 + 0.005, mid[2]], s: [0.7, 0.02, 0.7], color: "#ffd070", glow: ctx.power >= POWER_MIN},
      ].filter(p => p.s[1] > 0.001);
    }
    default: {
      const machine = machinePieces(part, ctx) ?? powerPieces(part, ctx);
      if (machine) return machine;
      if (spec.pieces) return spec.pieces(part, ctx); // parts of signals/ bring their own model
      if (part.kind.startsWith("filter_")) {
        const [r, g, b] = BIN_RGB[spec.bin];
        return [
          {c: [0, -0.46, 0], s: [0.9, 0.08, 0.9], skin: true},
          {c: [0, 0.46, 0], s: [0.9, 0.08, 0.9], skin: true},
          ...[[-0.41, -0.41], [0.41, -0.41], [-0.41, 0.41], [0.41, 0.41]].map(([x, z]) => ({c: [x, 0, z], s: [0.08, 0.84, 0.08], color: STEEL_DARK})),
          {c: [0, 0, 0], s: [0.78, 0.8, 0.78], color: `rgb(${r}, ${g}, ${b})`, glow: true},
        ];
      }
      throw new Error(`views: no model for part kind ${part.kind}`);
    }
  }
}

/** Pure function. Cube geometry with a per-face shade as vertex colour. */
function shadedCube() {
  const g = new THREE.BoxGeometry(1, 1, 1);
  const colors = new Float32Array(24 * 3);
  for (let face = 0; face < 6; face++) for (let v = 0; v < 4; v++) colors.fill(FACE_SHADE[face], (face * 4 + v) * 3, (face * 4 + v) * 3 + 3);
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

/* ------------------------------------------------------------------ skins */

/** Layer value of a face with no tile: the piece shows its flat colour. */
const NO_TILE = -1;
const FLAT = [NO_TILE, NO_TILE, NO_TILE];
/** Colour of a skinned piece that names none: the tile shows as painted. */
const SKIN_WHITE = "#ffffff";
/** Texels with less alpha than this are holes (cutout tiles are 0 or 255). */
const ALPHA_CUT = "0.5";

/*
 * GLSL added to three's MeshBasicMaterial. A piece with tile layers (`aSkin` = side, top, bottom layer; NO_TILE draws the flat colour) samples
 * the block tile array, mapped in block-local space the way the mesher maps model boxes: one texel is 1/16 of a block, so a small piece shows
 * the part of the tile it covers and a thin one a strip of it, never a squeezed copy. `aOrigin` is the piece centre in the part's unturned
 * model space; its size is the scale of the instance matrix. UV v runs down the tile (row 0 is the top row), u to the viewer's right.
 */
const SKIN_VERTEX_HEAD = `
attribute vec3 aSkin;
attribute vec3 aOrigin;
varying vec2 vTileUv;
varying float vLayer;
`;
const SKIN_VERTEX_BODY = `
vec3 pieceSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
vec3 q = aOrigin + position * pieceSize;
if (abs(normal.y) > 0.5) { vTileUv = vec2(q.x + 0.5, q.z + 0.5); vLayer = normal.y > 0.0 ? aSkin.y : aSkin.z; }
else if (abs(normal.x) > 0.5) { vTileUv = vec2(normal.x > 0.0 ? 0.5 - q.z : q.z + 0.5, 0.5 - q.y); vLayer = aSkin.x; }
else { vTileUv = vec2(normal.z > 0.0 ? q.x + 0.5 : 0.5 - q.x, 0.5 - q.y); vLayer = aSkin.x; }
`;
const SKIN_FRAGMENT_HEAD = `
precision highp sampler2DArray;
${tileArrayGlsl(TILE_ARRAYS, "uTiles", "tileTexel")}
varying vec2 vTileUv;
varying float vLayer;
`;
// sampled outside the branch so the mip level comes from whole-quad derivatives
const SKIN_FRAGMENT_BODY = `
vec4 skinTexel = tileTexel(vec3(vTileUv, max(floor(vLayer + 0.5), 0.0)));
if (vLayer > -0.5) { if (skinTexel.a < ${ALPHA_CUT}) discard; diffuseColor.rgb *= skinTexel.rgb; }
`;

/**
 * Pure function. Shader source with `code` added right after an `#include` line.
 *
 * @throws {Error} when the include is not in the source (three changed its shader chunks)
 * @example afterInclude("a\n#include <x>\nb", "<x>", "c;") // "a\n#include <x>c;\nb"
 */
export function afterInclude(source, include, code) {
  const line = `#include ${include}`;
  if (!source.includes(line)) throw new Error(`views: shader has no ${line} to add the tile skin after`);
  return source.replace(line, line + code);
}

/**
 * Pure function (allocates a material). The material of a piece layer: face shade times instance colour (as before), times the block tile
 * where the piece has a skin.
 *
 * @param {Record<string, {value: THREE.DataArrayTexture}>} tiles - the renderer's tile array uniforms `uTiles`, `uTiles1`, ... (pickTileUniforms; shared, so they always hold the live arrays)
 * @returns {THREE.MeshBasicMaterial}
 */
export function pieceMaterial(tiles) {
  const m = new THREE.MeshBasicMaterial({vertexColors: true});
  m.onBeforeCompile = shader => {
    bindFog(shader);
    Object.assign(shader.uniforms, tiles);
    shader.vertexShader = SKIN_VERTEX_HEAD + afterInclude(shader.vertexShader, "<begin_vertex>", SKIN_VERTEX_BODY);
    shader.fragmentShader = SKIN_FRAGMENT_HEAD + afterInclude(shader.fragmentShader, "<color_fragment>", SKIN_FRAGMENT_BODY);
  };
  m.customProgramCacheKey = () => "light-part-skin";
  return m;
}

/** @type {Map<string, number[]>} skin key -> [side, top, bottom] layers */
const skinCache = new Map();

/**
 * Query (reads the block and tile registries). Tile layers [side, top, bottom] of a piece skin.
 *
 * @param {true|string|{side: string, top?: string, bottom?: string}|undefined} skin - `true` the part block's own tiles; a tile name for every
 *   face; or names per face (top defaults to side, bottom to top). Nothing: the flat colour.
 * @param {string} kind - part kind (for `true`)
 * @returns {number[]}
 *
 * @example skinLayers(undefined, "lamp") // [-1, -1, -1]
 * @example skinLayers(true, "lamp") // the layers of beam_lamp_side, beam_lamp_top, beam_lamp_top
 */
export function skinLayers(skin, kind) {
  if (!skin) return FLAT;
  const key = skin === true ? `part:${kind}` : typeof skin === "string" ? skin : `${skin.side}|${skin.top}|${skin.bottom}`;
  let layers = skinCache.get(key);
  if (layers) return layers;
  if (skin === true) {
    const t = blocks[ID[PARTS.get(kind).block]].faceTiles; // face order +x -x +y -y +z -z
    layers = [t[0], t[2], t[3]];
  } else if (typeof skin === "string") {
    const l = tileLayer(skin);
    layers = [l, l, l];
  } else {
    const side = tileLayer(skin.side), top = skin.top ? tileLayer(skin.top) : side;
    layers = [side, top, skin.bottom ? tileLayer(skin.bottom) : top];
  }
  skinCache.set(key, layers);
  return layers;
}

/** One instanced mesh that grows when it runs out of room. */
class PieceLayer {
  constructor(parent, geometry, material) {
    this.parent = parent; this.geometry = geometry; this.material = material;
    this.mesh = null; this.capacity = 0; this.count = 0;
    this.grow(START_PIECES);
  }

  /** Command. Makes a larger instanced mesh (and larger skin attributes on this layer's own geometry). */
  grow(capacity) {
    if (this.mesh) { this.parent.remove(this.mesh); this.mesh.dispose(); this.geometry.dispose(); } // frees the old GPU buffers
    this.capacity = capacity;
    const dynamic = (size, fill) => new THREE.InstancedBufferAttribute(new Float32Array(capacity * size).fill(fill), size).setUsage(THREE.DynamicDrawUsage);
    this.skin = dynamic(3, NO_TILE); this.origin = dynamic(3, 0);
    this.geometry.setAttribute("aSkin", this.skin);
    this.geometry.setAttribute("aOrigin", this.origin);
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.parent.add(this.mesh);
  }

  begin() { this.count = 0; }

  /** Command. Adds one instance (the caller sized the layer first): matrix, colour times `scale`, skin layers and unturned centre. */
  put(matrix, color, scale, skin, origin) {
    const i = this.count++;
    this.mesh.setMatrixAt(i, matrix);
    this.mesh.instanceColor.setXYZ(i, color.r * scale, color.g * scale, color.b * scale);
    this.skin.setXYZ(i, skin[0], skin[1], skin[2]);
    this.origin.setXYZ(i, origin[0], origin[1], origin[2]);
  }

  end() {
    this.mesh.count = this.count;
    for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor, this.skin, this.origin]) a.needsUpdate = true;
  }

  dispose() { this.parent.remove(this.mesh); this.mesh.dispose(); this.geometry.dispose(); }
}

export class PartViews {
  /**
   * @param {THREE.Scene} scene
   * @param {object|null} world - World (getLight, getBlock); null when only `begin` / `putPart` / `end` are used (the realism review page)
   * @param {Record<string, {value: THREE.DataArrayTexture}>} tiles - the renderer's tile array uniforms (pickTileUniforms(renderer.uniforms, TILE_ARRAYS)), for the piece skins
   */
  constructor(scene, world, tiles) {
    if (!tiles?.uTiles) throw new Error("PartViews: needs the renderer's tile array uniforms (piece skins sample the block tiles)");
    this.world = world;
    this.group = new THREE.Group();
    scene.add(this.group);
    const geometry = shadedCube();
    this.lit = new PieceLayer(this.group, geometry, pieceMaterial(tiles));
    this.glow = new PieceLayer(this.group, geometry.clone(), pieceMaterial(tiles));
    /** @type {Map<number, {light: number, open: number}>} per part key */
    this.state = new Map();
    this.lightTimer = 0;
    this.time = 0;
    this.seenVersion = -1;
    this.skyScale = 1;
    this.scratch = {m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), c: new THREE.Color(), turn: new THREE.Quaternion(), off: new THREE.Vector3(), piv: new THREE.Vector3()};
    this.visible = [];
  }

  /** Command. How bright daylight is (0 night .. 1 noon). */
  setSkyScale(v) { this.skyScale = v; }

  /** Query. Brightness 0..1 at a block, like creatures. */
  lightAt(x, y, z) {
    const l = this.world.getLight(x, y, z);
    return Math.min(1, Math.max(MIN_LIGHT, Math.max(l.sky * this.skyScale, l.block) / 15));
  }

  /** Command. Sizes both layers for `count` parts (room for the most pieces any part makes, so no layer grows while writing) and empties them. */
  begin(count) {
    for (const layer of [this.lit, this.glow]) {
      let cap = layer.capacity;
      while (cap < count * MAX_PIECES_PER_PART) cap *= 2;
      if (cap !== layer.capacity) layer.grow(cap);
      layer.begin();
    }
  }

  /**
   * Command. Writes the pieces of one part (between `begin` and `end`).
   *
   * @param {object} part - {kind, facing, a, b, x, y, z, ...}
   * @param {object} ctx - piecesOf context
   * @param {number} light - brightness 0..1 of the lit pieces
   */
  putPart(part, ctx, light) {
    const s = this.scratch;
    for (const p of piecesOf(part, ctx)) {
      s.turn.set(...(p.turn ?? [0, 0, 0, 1]));
      s.off.set(p.c[0], p.c[1], p.c[2]);
      if (p.pivot) s.off.sub(s.piv.set(p.pivot[0], p.pivot[1], p.pivot[2])).applyQuaternion(s.turn).add(s.piv);
      else if (!p.axisAligned) s.off.applyQuaternion(s.turn);
      s.p.set(part.x + 0.5 + s.off.x, part.y + 0.5 + s.off.y, part.z + 0.5 + s.off.z);
      s.s.set(p.s[0], p.s[1], p.s[2]);
      s.q.copy(p.axisAligned ? IDENTITY : s.turn);
      s.m.compose(s.p, s.q, s.s);
      if (!p.color && !p.skin) throw new Error(`views: a piece of ${part.kind} has neither a colour nor a skin`);
      s.c.set(p.color ?? SKIN_WHITE);
      (p.glow ? this.glow : this.lit).put(s.m, s.c, p.glow ? 1 : light, skinLayers(p.skin, part.kind), p.c);
    }
  }

  /** Command. Hands the written pieces to the GPU. */
  end() { this.lit.end(); this.glow.end(); }

  /**
   * Command. Redraws the models near the camera.
   *
   * @param {import("./net.js").LightNet} net
   * @param {number[]} eye - camera [x, y, z]
   * @param {number} dt - seconds
   */
  update(net, eye, dt) {
    this.lightTimer -= dt;
    const relight = this.lightTimer <= 0;
    if (relight) this.lightTimer = LIGHT_PERIOD;
    const near = [];
    for (const part of net.parts.values()) if (Math.hypot(part.x - eye[0], part.z - eye[2]) <= VIEW_RADIUS && this.world.getBlock(part.x, part.y, part.z) >= 0) near.push(part);
    this.time += dt;
    for (const key of this.state.keys()) if (!net.parts.has(key)) this.state.delete(key);
    this.visible = near;
    this.begin(near.length);
    for (const part of near) {
      let st = this.state.get(part.key);
      if (!st) this.state.set(part.key, st = {light: 1, open: part.lastOpen === false ? 0 : 1, angle: 0, belt: 0});
      const speed = net.speedOf(part);
      st.angle += speed * dt * RPM_TO_RAD; st.belt += speed / SOURCE_SPEED * dt;
      if (relight) st.light = this.lightAt(part.x, part.y, part.z);
      const targetOpen = part.kind === "shutter" && part.lastOpen === false ? 0 : 1;
      st.open += (targetOpen - st.open) * Math.min(1, dt * SHUTTER_RATE);
      const spin = part.kind === "rotor" ? (part.pa + ((part.a - part.pa + ROTOR_TURN) % ROTOR_TURN) * net.alpha) / ROTOR_TURN * Math.PI * 2 : 0;
      const a = part.kind === "piston" || part.kind === "lift" ? part.pa + (part.a - part.pa) * net.alpha : part.a;
      const ctx = {alpha: net.alpha, power: net.power(part), open: st.open, spin, a, angle: st.angle, belt: st.belt, speed, time: this.time, colorOf: net.hooks.colorOf};
      this.putPart(part, ctx, st.light);
    }
    this.end();
  }

  dispose() { this.lit.dispose(); this.glow.dispose(); this.lit.material.dispose(); this.glow.material.dispose(); this.group.parent?.remove(this.group); }
}
