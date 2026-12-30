/**
 * Footprints: square and rectangular indents pressed into snow, sand and mud by the player and by creatures. A print is a real hole:
 * the ground's top face is cut away inside the print's rectangle (the chunk shader reads a mask of print pixels, `PRINT_MASK_GLSL`) and
 * the hole is drawn below the surface, a sunken floor and four inner walls, lit like the ground (shaders/lighting.js: sun with the hole's
 * own shadow from its walls, sky, block light, fog). Prints are axis aligned (snapped to 90 degrees and to the 1/16 block pixel grid),
 * never round. One instanced draw call; each rectangle is one instance (a hoof is two).
 *
 * The prints fill back in: the fade clock runs faster in snowfall, the hole gets one pixel shallower at a time and the print is gone at the
 * end of its life (then its pixels leave the mask). A block change in a cell a print covers removes it. Prints are saved (`toJSON` / `fromJSON`).
 *
 * The mask covers a square window of MASK_CELLS blocks around the player (it moves in steps); prints outside it are not drawn, and the
 * shader draws a print's hole only when its whole rectangle lies in the window, the same test the mask uses, so a hole never shows without
 * its floor. Per block cell the mask holds 16 x 16 bits (one per pixel of the top face) and the height of the surface they cut.
 */
import {FRAME_GLSL} from "../shaders/frame.js";
import {splitPoint} from "../origin.js";
import * as THREE from "three";
import {FACE_TILE} from "../blocks.js";
import {litMaterial} from "../shaders/mob.js";
import {NOISE_GLSL, SKY_GLSL} from "../shaders/common.js";
import {LIGHTING_GLSL} from "../shaders/lighting.js";
import {SHADOW_GLSL} from "../shaders/shadow.js";
import {TILE_ARRAYS} from "../shaders/layers.js";
import {tileArrayGlsl} from "../textures/tilearrays.js";

/**
 * Print instances alive at once. The instance buffers are fixed GPU memory allocated once (a ring buffer: the oldest print is overwritten),
 * so the count needs a number; 2048 rectangles is a long trail of the player plus the creatures around.
 */
export const MAX_PRINTS = 2048;
/** Print shape ids (what the caller asks for); the shape decides the rectangles. */
export const PRINT = {FOOT: 0, PAW: 1, HOOF: 2, BIRD: 3, BOOT: 4};
/** Seconds a print lasts on the fade clock (the clock runs faster in snowfall). */
export const PRINT_LIFE = 240;
/** Texture pixels per block: the dents are whole pixels. */
const PIXELS = 16;
/** Rectangle size per shape as a share of the print size (width, length), in blocks per block of size, and how many rectangles with the gap between them (share of the size). */
const SHAPES = [
  {size: [0.5, 0.75], count: 1, gap: 0}, // foot
  {size: [0.8, 0.8], count: 1, gap: 0}, // paw
  {size: [0.35, 0.5], count: 2, gap: 0.6}, // hoof: two lobes side by side
  {size: [0.3, 0.6], count: 1, gap: 0}, // bird
  {size: [0.5, 0.9], count: 1, gap: 0}, // boot
];
/**
 * Side of the mask window in blocks, and how far the player may move from its middle before it moves. The window is uploaded whole when it
 * changes (MASK_CELLS^2 cells of MASK_TEXELS texels, 330 kB at 96), and prints are drawn within MASK_CELLS / 2 - MASK_RECENTRE blocks
 * of the player at least (32 at 96 and 16).
 */
const MASK_CELLS = 96, MASK_RECENTRE = 16;
/** Texels per cell in the mask: 8 texels of 32 bits hold the 16 x 16 pixel bits (two pixel rows each), the ninth holds the surface height. */
const MASK_TEXELS = 9, HEIGHT_TEXEL = 8;
/** Heights in the mask are whole sixteenths of a block in two bytes. */
const BYTE = 256;
/** Marks an instance as unused: a birth far in the past means "fully faded". */
const DEAD = -1e9;
/** The floor and walls of a hole are darker than open ground by these ambient occlusion factors (sky light reaches into a hole only from above; the bright ground around it bounces some back). */
const FLOOR_AO = 0.9, WALL_AO = 0.85;

/** Face kinds as the shader reads them. */
const FACE = {FLOOR: 0, WALL: 1};

/**
 * Pure function. The rectangles (pixel sizes and centre offsets across the walking line) of a print.
 *
 * @param {number} shape - a PRINT id
 * @param {number} size - print size in blocks
 * @returns {{w: number, l: number, offsets: number[]}} width and length in whole pixels (at least 1) and the offsets of each rectangle's centre across the line in blocks
 *
 * @example rectsOf(PRINT.FOOT, 0.5) // {w: 4, l: 6, offsets: [0]}
 * @example rectsOf(PRINT.HOOF, 0.4).offsets.length // 2
 * @example rectsOf(PRINT.BIRD, 0.22) // {w: 1, l: 2, offsets: [0]}
 */
export function rectsOf(shape, size) {
  const s = SHAPES[shape], px = v => Math.max(1, Math.round(v * size * PIXELS));
  const offsets = s.count === 1 ? [0] : [-s.gap * size / 2, s.gap * size / 2];
  return {w: px(s.size[0]), l: px(s.size[1]), offsets};
}

/**
 * Pure function. A rectangle snapped to the pixel grid: the centre of a `w` by `l` pixel rectangle near (x, z), so its edges fall on pixel lines.
 *
 * @param {number} x @param {number} z - wanted centre in blocks
 * @param {number} w @param {number} l - size in whole pixels along x and z
 * @returns {number[]} [cx, cz]
 *
 * @example snapRect(1.01, 2.0, 4, 6) // [1, 2]
 * @example snapRect(1.0, 2.0, 3, 3) // [1.03125, 2.03125] (an odd size has its centre in the middle of a pixel)
 */
export function snapRect(x, z, w, l) {
  const snap = (v, n) => (Math.round(v * PIXELS - n / 2) + n / 2) / PIXELS;
  return [snap(x, w), snap(z, l)];
}

/**
 * Pure function. The heading snapped to a quarter turn.
 *
 * @param {number} yaw - radians (0 points to -z)
 * @returns {number} 0..3 quarter turns; odd means the print lies along x
 *
 * @example quarterOf(0) // 0
 * @example quarterOf(Math.PI / 2 + 0.1) // 1
 * @example quarterOf(-Math.PI / 2) // 3
 */
export function quarterOf(yaw) { return ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4; }

/**
 * Pure function. How many pixels deep a print is at an age (it fills back in one pixel at a time).
 *
 * @param {number} depth - depth in pixels when fresh
 * @param {number} age - 0 fresh .. 1 gone
 * @returns {number} whole pixels, 0 means gone
 *
 * @example depthLeft(2, 0) // 2
 * @example depthLeft(2, 0.5) // 1
 * @example depthLeft(2, 0.9) // 0
 */
export function depthLeft(depth, age) { return Math.floor(depth * (1 - age) + 0.5); }

/**
 * Pure function. The share of its life after which a print of some depth is gone (depthLeft reaches 0).
 *
 * @example lifeShare(2) // 0.75
 * @example lifeShare(3) // 0.8333
 */
export const lifeShare = depth => 1 - 0.5 / depth;

/**
 * Pure function. The pixel rectangle of a print as whole world pixels, inclusive: [px0, pz0, px1, pz1] (a pixel p covers p/16 .. (p+1)/16 blocks).
 *
 * @param {number} cx @param {number} cz - centre in blocks (snapRect)
 * @param {number} pw @param {number} pl - size in pixels along x and z
 * @returns {number[]}
 *
 * @example pixelRect(1, 2, 4, 6) // [14, 29, 17, 34]
 */
export function pixelRect(cx, cz, pw, pl) {
  const x0 = Math.round(cx * PIXELS - pw / 2), z0 = Math.round(cz * PIXELS - pl / 2);
  return [x0, z0, x0 + pw - 1, z0 + pl - 1];
}

/**
 * Pure function. Whether a pixel rectangle lies wholly inside a mask window (the shader repeats this test for the hole geometry).
 *
 * @param {number[]} rect - pixelRect
 * @param {number[]} origin - window corner [x0, z0] in blocks
 * @param {number} cells - window side in blocks
 *
 * @example rectInWindow([14, 29, 17, 34], [0, 0], 96) // true
 * @example rectInWindow([-2, 29, 1, 34], [0, 0], 96) // false
 */
export function rectInWindow(rect, origin, cells) {
  const lo = [origin[0] * PIXELS, origin[1] * PIXELS], hi = [(origin[0] + cells) * PIXELS - 1, (origin[1] + cells) * PIXELS - 1];
  return rect[0] >= lo[0] && rect[1] >= lo[1] && rect[2] <= hi[0] && rect[3] <= hi[1];
}

/**
 * Pure function. The vertices of one print's geometry: 5 quads (the sunken floor and four inner walls facing into the hole).
 * A vertex is [sx, sz, level, nx, ny, nz, face]: its x is sx * halfWidth, its z sz * halfLength, its height the surface minus (1 - level) * depth.
 *
 * @returns {{vertices: number[][], indices: number[]}}
 *
 * @example printGeometry().vertices.length // 20
 * @example printGeometry().indices.length // 30
 */
export function printGeometry() {
  const vertices = [], indices = [];
  const quad = (face, n, corners) => {
    const base = vertices.length;
    for (const c of corners) vertices.push([...c, ...n, face]);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  quad(FACE.FLOOR, [0, 1, 0], [[-1, -1, 0], [-1, 1, 0], [1, 1, 0], [1, -1, 0]]);
  // inner walls, facing into the hole (counter clockwise seen from inside)
  quad(FACE.WALL, [1, 0, 0], [[-1, 1, 0], [-1, -1, 0], [-1, -1, 1], [-1, 1, 1]]);
  quad(FACE.WALL, [-1, 0, 0], [[1, -1, 0], [1, 1, 0], [1, 1, 1], [1, -1, 1]]);
  quad(FACE.WALL, [0, 0, 1], [[-1, -1, 0], [1, -1, 0], [1, -1, 1], [-1, -1, 1]]);
  quad(FACE.WALL, [0, 0, -1], [[1, 1, 0], [-1, 1, 0], [-1, 1, 1], [1, 1, 1]]);
  return {vertices, indices};
}

/**
 * Command. An empty mask texture (unsigned integer RGBA, read with texelFetch): `cells` x `cells` block cells.
 * @param {number} cols - texels across @param {number} rows - texels down
 * @returns {THREE.DataTexture}
 */
export function printMaskTexture(cols, rows) {
  const t = new THREE.DataTexture(new Uint8Array(cols * rows * 4), cols, rows, THREE.RGBAIntegerFormat, THREE.UnsignedByteType);
  t.internalFormat = "RGBA8UI";
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/**
 * GLSL for the chunk fragment shader: `inPrintHole(p, normal)` is true for a fragment of an upward face that lies in the hole of a print
 * (the shader discards it). `p` is a frame position (shaders/frame.js). Uniforms `uPrintMask` (the mask), `uPrintWin` (x0, z0, cells, on) and `uPrintOrg` (x0, z0 as world hi/lo).
 */
export const PRINT_MASK_GLSL = `
uniform highp usampler2D uPrintMask;
uniform vec4 uPrintWin;
uniform vec4 uPrintOrg; // the window's first cell as world (hi, lo): hi x, hi z, lo x, lo z (origin.js splitPoint); needs FRAME_GLSL (uOrigin) above
/** Where the window starts in the frame (the world position minus the render origin). */
vec2 printWinFrame() { return (uPrintOrg.xy - uOrigin.xz) + uPrintOrg.zw; }
bool inPrintHole(vec3 p, vec3 n) { // p: a frame position
  if (uPrintWin.w < 0.5 || n.y < 0.7) return false;
  vec2 c = floor(p.xz - printWinFrame());
  if (c.x < 0.0 || c.y < 0.0 || c.x >= uPrintWin.z || c.y >= uPrintWin.z) return false;
  ivec2 base = ivec2(int(c.x) * ${MASK_TEXELS}, int(c.y));
  uvec4 h = texelFetch(uPrintMask, base + ivec2(${HEIGHT_TEXEL}, 0), 0);
  if (h.b == 0u) return false;
  if (abs(p.y - float(h.r + h.g * ${BYTE}u) / ${PIXELS}.0) > ${(1 / (PIXELS * 4)).toFixed(5)}) return false;
  ivec2 px = clamp(ivec2(floor((p.xz - floor(p.xz)) * ${PIXELS}.0)), ivec2(0), ivec2(${PIXELS - 1}));
  uvec4 t = texelFetch(uPrintMask, base + ivec2(px.y >> 1, 0), 0);
  int k = (px.y & 1) * 2 + (px.x >> 3);
  uint bits = k == 0 ? t.r : (k == 1 ? t.g : (k == 2 ? t.b : t.a));
  return ((bits >> uint(px.x & 7)) & 1u) == 1u;
}`;

const VERT = `
${FRAME_GLSL}
in vec3 aPos; in vec2 aHalf; in float aBirth; in float aDepth; in float aLayer; in vec4 aLight; // light: sky, red, green, blue 0..1
// aPos: relative to the mesh's anchor (a multiple of the origin step), small
in vec3 aCorner; in vec4 aNormal; // corner: sx, sz, level; normal: nx, ny, nz, face
uniform float uNow, uLife;
uniform float uPrintWinOn; uniform float uPrintCells;
uniform vec2 uWinInAnchor; // the mask window's first cell relative to the anchor
out vec3 vWorld; out vec3 vN; out float vFace; out vec3 vLocal; out vec2 vHalf; out float vDeep; out float vLayer; out vec4 vLight; out float vTop; out float vDist;
void main() {
  float age = clamp((uNow - aBirth) / uLife, 0.0, 1.0);
  float depth = floor(aDepth * (1.0 - age) + 0.5) / ${PIXELS}.0;
  // the mask holds a print only when its whole rectangle is in the window (footprints.js rectInWindow): the same test here
  vec2 lo = aPos.xz - aHalf - uWinInAnchor, hi = aPos.xz + aHalf - uWinInAnchor;
  bool inside = uPrintWinOn > 0.5 && lo.x > -0.001 && lo.y > -0.001 && hi.x < uPrintCells + 0.001 && hi.y < uPrintCells + 0.001;
  if (depth <= 0.0 || !inside) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 local = vec3(aCorner.x * aHalf.x, (aCorner.z - 1.0) * depth, aCorner.y * aHalf.y);
  vec4 mv = modelViewMatrix * vec4(aPos + local, 1.0);
  vec3 world = frameFromView(mv.xyz); // the frame position: the mesh sits at the anchor, far from the origin its model matrix is a huge float
  vWorld = world; vN = aNormal.xyz; vFace = aNormal.w; vLocal = local; vHalf = aHalf; vDeep = depth; vLayer = aLayer; vLight = aLight; vTop = aPos.y;
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = `
precision highp float; precision highp sampler2DArray; precision highp sampler3D; precision highp sampler2DShadow;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
${FRAME_GLSL}
${tileArrayGlsl(TILE_ARRAYS, "uTiles", "tileTexel")}
uniform float uTime;
in vec3 vWorld; in vec3 vN; in float vFace; in vec3 vLocal; in vec2 vHalf; in float vDeep; in float vLayer; in vec4 vLight; in float vTop; in float vDist;
${NOISE_GLSL}
${SKY_GLSL}
${LIGHTING_GLSL}
#if SHADOWS > 0
${SHADOW_GLSL}
#endif
/** Whether the sun reaches a point of the hole: the ray toward the light must leave through the opening, not through a wall. Pixel stepped. */
float holeSun(vec3 local, float below) {
  vec3 L = uLightDir;
  if (L.y <= 0.0) return 0.0;
  vec2 out2 = (floor(local.xz * ${PIXELS}.0) + 0.5) / ${PIXELS}.0 + L.xz * (below / L.y);
  return step(abs(out2.x), vHalf.x) * step(abs(out2.y), vHalf.y);
}
void main() {
  vec3 N = vN, V = (uCamLocal - vWorld) / max(vDist, 0.0001);
  bool floorFace = vFace < 0.5;
  // the ground's own tile: the floor shows it in its own place, the walls run it along the wall (as the mesher maps side faces)
  vec2 uv = floorFace ? vWorld.xz : (abs(N.x) > 0.5 ? vec2(vWorld.z, -vWorld.y) : vec2(vWorld.x, -vWorld.y));
  vec3 albedo = albedoCeiling(tileTexel(vec3(uv, vLayer)).rgb);
  float below = vTop - vWorld.y;
  float s = vLight.x, sky = s * s, gate = smoothstep(0.2, 0.55, s);
  vec3 blk = blockCurve(vLight.yzw);
  float ndl = clamp(dot(N, uLightDir), 0.0, 1.0), lit = holeSun(vLocal, below);
#if SHADOWS > 0
  // the ground around the hole: is it in a shadow (a tree, a wall)? The hole shares it (looked up on the surface above the fragment)
  if (gate > 0.0 && lit > 0.0) lit *= sunShadow(vec3(vWorld.x, vTop, vWorld.z), vec3(0.0, 1.0, 0.0), uLightDir.y, 1.0);
#endif
  float ao = floorFace ? ${FLOOR_AO.toFixed(2)} : ${WALL_AO.toFixed(2)};
  vec3 light = ambientLight(vWorld, N, N, sky, blk, ao) + uLightColor * ndl * gate * lit;
  light = ambientFloor(light) * uBrightness;
  outColor = vec4(applyFog(gradeColour(albedo * light), vWorld, V, vDist, s), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/** Indents pressed into the ground. */
export class Footprints {
  /**
   * @param {THREE.Scene} scene - the scene the prints are added to
   * @param {Record<string, {value: any}>} uniforms - the renderer's shared uniforms (the light, the tile arrays `uTiles`..., and `uPrintMask` / `uPrintWin`, which this writes)
   */
  constructor(scene, uniforms) {
    const {vertices, indices} = printGeometry();
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.setIndex(indices);
    const attribute = (name, size, pick) => this.geo.setAttribute(name, new THREE.BufferAttribute(Float32Array.from(vertices.flatMap(pick)), size));
    this.geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(vertices.length * 3), 3));
    attribute("aCorner", 3, v => v.slice(0, 3));
    attribute("aNormal", 4, v => v.slice(3, 7));
    const instanced = (name, size, fill = 0) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PRINTS * size).fill(fill), size);
      a.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(name, a); return a;
    };
    this.world = new Float64Array(MAX_PRINTS * 3); // the prints' world positions (the GPU copy `pos` is relative to `anchor`: a float32 world position is coarse far out)
    this.anchor = [0, 0, 0];
    this.pos = instanced("aPos", 3); this.half = instanced("aHalf", 2); this.birth = instanced("aBirth", 1, DEAD); this.depth = instanced("aDepth", 1);
    this.layer = instanced("aLayer", 1); this.light = instanced("aLight", 4);
    this.geo.instanceCount = 0;
    this.material = litMaterial({vertexShader: VERT, fragmentShader: FRAG}, {uNow: {value: 0}, uLife: {value: PRINT_LIFE}, uWinInAnchor: {value: new THREE.Vector2()}, uPrintWinOn: {value: 0}, uPrintCells: {value: MASK_CELLS}});
    this.mesh = new THREE.Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.clock = 0; this.next = 0; this.used = 0; this.dirty = false;
    /** Per instance: the surface block id (saved), the pixel rectangle, and the fade clock time it is gone at. */
    this.block = new Uint16Array(MAX_PRINTS); this.rect = new Int32Array(MAX_PRINTS * 4); this.ends = new Float64Array(MAX_PRINTS).fill(DEAD);
    /** Instance index sets by block cell "x,z" of every cell a print covers, so a block change can remove the prints it buries. */
    this.byCell = new Map();
    this.cellsOf = Array.from({length: MAX_PRINTS}, () => []);
    this.nextEnd = Infinity;
    // the mask
    this.uniforms = uniforms;
    this.maskTexture = printMaskTexture(MASK_CELLS * MASK_TEXELS, MASK_CELLS);
    this.mask = this.maskTexture.image.data;
    this.origin = null; this.maskDirty = new Set(); this.maskAll = false;
    uniforms.uPrintMask.value = this.maskTexture;
  }

  /**
   * Command. Advances the fade clock, removes prints that filled in, moves the mask window with the player and uploads what changed.
   *
   * @param {number} dt - seconds
   * @param {number} rate - clock speed: 1 normally, more in snowfall
   * @param {number[]} at - the player position [x, y, z] (the mask window follows it)
   */
  update(dt, rate, at) {
    this.clock += dt * rate;
    this.material.uniforms.uNow.value = this.clock;
    if (this.clock >= this.nextEnd) this.expire();
    const mid = this.origin && [this.origin[0] + MASK_CELLS / 2, this.origin[1] + MASK_CELLS / 2];
    if (!this.origin || Math.max(Math.abs(at[0] - mid[0]), Math.abs(at[2] - mid[1])) > MASK_RECENTRE) {
      this.origin = [Math.floor(at[0]) - MASK_CELLS / 2, Math.floor(at[2]) - MASK_CELLS / 2];
      this.maskAll = true;
      this.reanchor();
    }
    if (this.maskAll || this.maskDirty.size) this.writeMask();
    if (this.dirty) {
      for (const a of [this.pos, this.half, this.birth, this.depth, this.layer, this.light]) a.needsUpdate = true;
      this.geo.instanceCount = this.used;
      this.dirty = false;
    }
  }

  /**
   * Command. Puts the mesh's anchor (the origin-step multiple nearest the mask window's middle) in place and rewrites every instance position relative to it.
   * Changes `anchor`, `mesh.position`, the `pos` buffer and the window uniform of the material.
   */
  reanchor() {
    const [ox, oz] = this.origin;
    this.anchor = splitPoint([ox + MASK_CELLS / 2, 0, oz + MASK_CELLS / 2]).hi;
    this.mesh.position.set(...this.anchor);
    for (let i = 0; i < this.used; i++) this.pos.setXYZ(i, this.world[i * 3] - this.anchor[0], this.world[i * 3 + 1], this.world[i * 3 + 2] - this.anchor[2]);
    const u = this.material.uniforms;
    u.uWinInAnchor.value.set(ox - this.anchor[0], oz - this.anchor[2]); u.uPrintWinOn.value = 1;
    this.dirty = true;
  }

  /** Command. Kills the prints whose fade time is over and finds the next one due. */
  expire() {
    let next = Infinity;
    for (let i = 0; i < this.used; i++) {
      const end = this.ends[i];
      if (end === DEAD) continue;
      if (end <= this.clock) this.kill(i); else next = Math.min(next, end);
    }
    this.nextEnd = next;
  }

  /**
   * Command. Adds one print (one or two dents; overwrites the oldest when the buffer is full).
   *
   * @param {number} x - world x of the print centre
   * @param {number} y - world y of the surface top
   * @param {number} z - world z
   * @param {number} yaw - heading in radians (0 points to -z): snapped to a quarter turn
   * @param {number} shape - a PRINT shape id
   * @param {number} side - 1 or -1: which foot (the caller already offset the centre, and a rectangle looks the same mirrored: unused)
   * @param {number} size - print size in blocks
   * @param {number} block - id of the block whose top the print is pressed into (its top tile is drawn in the hole)
   * @param {number[]} light - [sky, red, green, blue] light 0..1 above the surface
   * @param {number} depth - depth in pixels when fresh
   */
  add(x, y, z, yaw, shape, side, size, block, light, depth) {
    const {w, l, offsets} = rectsOf(shape, size), q = quarterOf(yaw), alongX = q % 2 === 1;
    const [pw, pl] = alongX ? [l, w] : [w, l]; // pixels along x and z
    const sin = Math.round(Math.sin(q * Math.PI / 2)), cos = Math.round(Math.cos(q * Math.PI / 2)); // the across-the-line direction (x, z) = (cos, sin) after the quarter turn
    for (const off of offsets) {
      const [cx, cz] = snapRect(x + cos * off, z + sin * off, pw, pl);
      this.addRect(cx, y, cz, pw, pl, block, light, depth, 0);
    }
  }

  /** Command. One dent: centre (cx, y, cz), size in pixels along x and z, surface block, light, depth in pixels, age on the fade clock. */
  addRect(cx, y, cz, pw, pl, block, light, depth, age) {
    const i = this.next; this.next = (this.next + 1) % MAX_PRINTS; this.used = Math.max(this.used, i + 1);
    this.kill(i);
    const birth = this.clock - age;
    this.world.set([cx, y, cz], i * 3); this.pos.setXYZ(i, cx - this.anchor[0], y, cz - this.anchor[2]); this.half.setXY(i, pw / PIXELS / 2, pl / PIXELS / 2); this.birth.setX(i, birth); this.depth.setX(i, depth);
    this.layer.setX(i, FACE_TILE[block * 6 + 2]); this.light.setXYZW(i, light[0], light[1], light[2], light[3]);
    this.block[i] = block; this.ends[i] = birth + PRINT_LIFE * lifeShare(depth); this.nextEnd = Math.min(this.nextEnd, this.ends[i]);
    const r = pixelRect(cx, cz, pw, pl);
    this.rect.set(r, i * 4);
    for (let bx = Math.floor(r[0] / PIXELS); bx <= Math.floor(r[2] / PIXELS); bx++) for (let bz = Math.floor(r[1] / PIXELS); bz <= Math.floor(r[3] / PIXELS); bz++) {
      const cell = `${bx},${bz}`;
      if (!this.byCell.has(cell)) this.byCell.set(cell, new Set());
      this.byCell.get(cell).add(i); this.cellsOf[i].push(cell); this.maskDirty.add(cell);
    }
    this.dirty = true;
  }

  /** Command. Removes instance i (if alive): out of the cell lookup, its pixels out of the mask, drawn as gone. */
  kill(i) {
    for (const cell of this.cellsOf[i]) {
      const set = this.byCell.get(cell);
      set.delete(i); if (!set.size) this.byCell.delete(cell);
      this.maskDirty.add(cell);
    }
    this.cellsOf[i] = [];
    if (this.ends[i] !== DEAD) { this.birth.setX(i, DEAD); this.ends[i] = DEAD; this.dirty = true; }
  }

  /** Command. Kills every print over a block cell (a block there changed: snow was dug, built on or covered). */
  clearCell(x, z) {
    const set = this.byCell.get(`${x},${z}`);
    if (!set) return;
    for (const i of [...set]) this.kill(i);
  }

  /** Command. Kills every print. */
  clear() {
    for (let i = 0; i < this.used; i++) this.kill(i);
    this.used = 0; this.next = 0; this.geo.instanceCount = 0; this.nextEnd = Infinity; this.dirty = true;
  }

  /**
   * Command. Writes the mask cells that changed (or all of them after the window moved) and uploads the mask. A cell takes the surface
   * height of its newest print; only prints at that height cut it (an older print at another height would leave a hole without a floor).
   */
  writeMask() {
    const [ox, oz] = this.origin, win = this.uniforms.uPrintWin.value;
    const cells = this.maskAll ? [...this.byCell.keys()] : [...this.maskDirty];
    if (this.maskAll) this.mask.fill(0);
    for (const cell of cells) {
      const [bx, bz] = cell.split(",").map(Number), mx = bx - ox, mz = bz - oz;
      if (mx < 0 || mz < 0 || mx >= MASK_CELLS || mz >= MASK_CELLS) continue;
      const base = (mz * MASK_CELLS * MASK_TEXELS + mx * MASK_TEXELS) * 4;
      this.mask.fill(0, base, base + MASK_TEXELS * 4);
      const list = [...(this.byCell.get(cell) ?? [])].filter(i => rectInWindow(this.rect.subarray(i * 4, i * 4 + 4), this.origin, MASK_CELLS));
      if (!list.length) continue;
      const newest = list.reduce((a, b) => (this.birth.array[b] > this.birth.array[a] ? b : a));
      const top = Math.round(this.world[newest * 3 + 1] * PIXELS);
      for (const i of list) {
        if (Math.round(this.world[i * 3 + 1] * PIXELS) !== top) continue;
        const r = this.rect.subarray(i * 4, i * 4 + 4);
        for (let pz = Math.max(r[1], bz * PIXELS); pz <= Math.min(r[3], bz * PIXELS + PIXELS - 1); pz++) {
          for (let px = Math.max(r[0], bx * PIXELS); px <= Math.min(r[2], bx * PIXELS + PIXELS - 1); px++) {
            const lx = px - bx * PIXELS, lz = pz - bz * PIXELS, byte = base + (lz >> 1) * 4 + (lz & 1) * 2 + (lx >> 3);
            this.mask[byte] |= 1 << (lx & 7);
          }
        }
      }
      const h = base + HEIGHT_TEXEL * 4;
      this.mask[h] = top % BYTE; this.mask[h + 1] = Math.floor(top / BYTE); this.mask[h + 2] = 1;
    }
    win.set(ox, oz, MASK_CELLS, 1);
    const {hi, lo} = splitPoint([ox, 0, oz]); this.uniforms.uPrintOrg.value.set(hi[0], hi[2], lo[0], lo[2]);
    this.maskTexture.needsUpdate = true;
    this.maskDirty.clear(); this.maskAll = false;
  }

  /**
   * Query. The living prints for the save file, small numbers: position in sixteenths, size in pixels, depth in pixels, surface block id,
   * light in hundredths, age in whole fade seconds. The green and blue block light come last (rows of earlier builds end at the age).
   *
   * @returns {number[][]} [x16, y16, z16, pw, pl, depth, block, sky100, red100, age, green100, blue100] per dent
   */
  toJSON() {
    const out = [], q = v => Math.round(v * PIXELS);
    for (let i = 0; i < this.used; i++) {
      if (this.ends[i] === DEAD || this.ends[i] <= this.clock) continue;
      out.push([q(this.world[i * 3]), q(this.world[i * 3 + 1]), q(this.world[i * 3 + 2]), Math.round(this.half.array[i * 2] * 2 * PIXELS), Math.round(this.half.array[i * 2 + 1] * 2 * PIXELS),
        this.depth.array[i], this.block[i], Math.round(this.light.array[i * 4] * 100), Math.round(this.light.array[i * 4 + 1] * 100), Math.round(this.clock - this.birth.array[i]),
        Math.round(this.light.array[i * 4 + 2] * 100), Math.round(this.light.array[i * 4 + 3] * 100)]);
    }
    return out;
  }

  /**
   * Command. Restores prints from `toJSON` (they keep their age). Rows of the blended-overlay prints of earlier 2.1 builds (11 numbers, a tint
   * and no surface block) cannot be drawn as holes; they are left out and counted in a console warning.
   */
  fromJSON(list) {
    this.clear();
    let old = 0;
    for (const row of list) {
      if (row.length === 11) { old++; continue; }
      const [x, y, z, pw, pl, depth, block, sky, red, age, green = red, blue = red] = row; // a row of a build before coloured light has one block light: white
      this.addRect(x / PIXELS, y / PIXELS, z / PIXELS, pw, pl, block, [sky / 100, red / 100, green / 100, blue / 100], depth, age);
    }
    if (old) console.warn(`Footprints: ${old} saved prints in the old overlay format were not restored (they carry no surface block)`);
  }

  /** Command. Removes the mesh, frees the GPU buffers and switches the mask off. */
  dispose() {
    this.mesh.removeFromParent(); this.geo.dispose(); this.material.dispose(); this.maskTexture.dispose();
    this.uniforms.uPrintWin.value.w = 0;
  }
}
