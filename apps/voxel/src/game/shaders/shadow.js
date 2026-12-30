/**
 * Sun and moon shadows: one or two orthographic shadow maps that follow the player, drawn from the light's point of view,
 * and the GLSL that reads them.
 *
 * - The map stays still while nothing changes. It is drawn again only when the light direction moved by a step, the player left
 *   the snapped centre cell, or the chunk meshes changed (and then at most every REFRESH_MS). Between redraws shadows cost only the
 *   texture reads in the chunk shader.
 * - The map centre moves in whole texels (light space), so shadow edges do not shimmer when the player walks.
 * - Casters: the opaque chunk meshes (layer SHADOW_LAYER). Leaves cut out by their texture alpha; plants and vines cast nothing.
 * - Readers: the chunk shader, the god ray pass. The shadow depth texture has hardware comparison, so one read is a 2x2 filtered test.
 */
import * as THREE from "three";
import {SHADOW_MAX_SWAY, INFO_GLSL, TILE_ARRAYS} from "./layers.js";
import {pickTileUniforms, tileArrayGlsl} from "../textures/tilearrays.js";

/** Camera layer that the shadow camera draws; opaque chunk meshes are on it. */
export const SHADOW_LAYER = 1;
/** Shadow quality levels: 0 off, 1 one cascade, 2 two cascades (near one sharp, far one wide). */
export const SHADOW_NAMES = ["Off", "Normal", "High"];
/** Cascades per shadow quality. `radius` is the half-width in blocks of the square the map covers around its centre, `size` the map side in texels. */
export const CASCADES = [[], [{radius: 64, size: 2048}], [{radius: 36, size: 2048}, {radius: 120, size: 2048}]];
/** Blocks of occluder range kept above and below the centre of the map along the light: the world is 128 blocks tall. */
const DEPTH_PAD = 140;
/** The map centre moves in steps of this many texels (light space), so a redraw happens every few blocks of walking, not every frame. */
const SNAP_TEXELS = 96;
/** The map centre also moves in steps along the light (blocks); the depth range (DEPTH_PAD) is far larger than this. */
const DEPTH_SNAP = 24;
/** A cell index is kept until the player is this many cells away from it (0.5 would flip at the exact border). */
const CELL_HYSTERESIS = 0.65;
/** Redraw at most this often because chunk meshes changed (milliseconds). */
const REFRESH_MS = 400;
/** The light direction is quantised to this many radians before it counts as changed (about 0.35 degrees: a redraw every second of game time). */
const DIRECTION_STEP = 0.006;
/** Below this strength the light casts nothing worth drawing; the map is kept as it is. */
const MIN_STRENGTH = 0.02;

/** GLSL for the shadow depth pass. Plants and vines are dropped, leaves are cut out by texture alpha. */
const DEPTH_VERT = `
in vec3 uvw;
${INFO_GLSL}
out vec3 vUvw;
void main() {
  vUvw = uvw;
  vec4 info = infoAt(uvw.z, 0);
  if (info.r > ${SHADOW_MAX_SWAY.toFixed(3)}) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); // modelViewMatrix is built in float64 on the CPU: exact far from the origin
}`;
const DEPTH_FRAG = `
precision highp float; precision highp sampler2DArray;
layout(location = 0) out highp vec4 outColor;
${tileArrayGlsl(TILE_ARRAYS, "uTiles", "tileTexel")}
in vec3 vUvw;
void main() {
  if (tileTexel(vec3(vUvw.xy, floor(vUvw.z + 0.5))).a < 0.45) discard;
  outColor = vec4(1.0);
}`;

/**
 * GLSL. Uniforms and `sunShadow()` for the chunk shader and the god ray pass; needs the define SHADOWS (1 or 2).
 * `sunShadow(world position, normal, N.L)` returns how much of the light arrives: 0 in shadow, 1 lit (or outside the maps).
 * The lookup position is snapped to the 1/16 block texture grid, so a shadow edge always follows texture pixels.
 */
export const SHADOW_GLSL = `
uniform highp sampler2DShadow uShadow0;
uniform mat4 uShadowMat0;
uniform vec4 uShadowP0;
#if SHADOWS > 1
uniform highp sampler2DShadow uShadow1;
uniform mat4 uShadowMat1;
uniform vec4 uShadowP1;
#endif
/** Filtered test in one cascade: 5 reads, each one a hardware 2x2 comparison. p: world position. Returns lit amount and, in z, the edge fade. */
float shadowCascade(highp sampler2DShadow map, mat4 m, vec4 prm, vec3 p, float spread) {
  vec3 s = (m * vec4(p, 1.0)).xyz;
  float t = prm.x * spread;
  float lit = texture(map, s) * 0.36;
  lit += texture(map, s + vec3(t, t, 0.0)) * 0.16 + texture(map, s + vec3(-t, t, 0.0)) * 0.16;
  lit += texture(map, s + vec3(t, -t, 0.0)) * 0.16 + texture(map, s + vec3(-t, -t, 0.0)) * 0.16;
  return lit;
}
/** 0 inside the cascade's square, rising to 1 at its edge. */
float cascadeEdge(mat4 m, vec3 p) { vec2 e = abs((m * vec4(p, 1.0)).xy - 0.5) * 2.0; return max(e.x, e.y); }
float sunShadow(vec3 wp, vec3 N, float ndl, float spread) {
  vec3 pix = (floor(wp * 16.0 - N * 0.01) + 0.5) / 16.0;
  vec3 snapped = mix(wp, pix, vec3(1.0) - abs(N));
  float slope = 1.0 - clamp(ndl, 0.0, 1.0);
  vec3 p0 = snapped + N * uShadowP0.y * (1.0 + 2.5 * slope) - uLightDir * uShadowP0.y * 0.6;
  float e0 = cascadeEdge(uShadowMat0, p0);
#if SHADOWS > 1
  vec3 p1 = snapped + N * uShadowP1.y * (1.0 + 2.5 * slope) - uLightDir * uShadowP1.y * 0.6;
  float e1 = cascadeEdge(uShadowMat1, p1);
  float inside1 = 1.0 - smoothstep(0.82, 1.0, e1);
  float lit1 = mix(1.0, shadowCascade(uShadow1, uShadowMat1, uShadowP1, p1, spread), inside1);
  if (e0 > 0.97) return lit1;
  float lit0 = shadowCascade(uShadow0, uShadowMat0, uShadowP0, p0, spread);
  return mix(lit0, lit1, smoothstep(0.8, 0.97, e0));
#else
  float lit0 = shadowCascade(uShadow0, uShadowMat0, uShadowP0, p0, spread);
  return mix(lit0, 1.0, smoothstep(0.8, 1.0, e0));
#endif
}`;

/** Pure function. Rounds a number to a multiple of a step. @example snapTo(10.4, 4) // 12 */
const snapTo = (value, step) => Math.round(value / step) * step;

/**
 * Pure function. Light space axes for a unit direction toward the light: z is the direction, x and y span the map.
 * @example lightBasis(new THREE.Vector3(0, 1, 0)).z // (0, 1, 0)
 */
function lightBasis(light) {
  const up = Math.abs(light.y) > 0.97 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const x = new THREE.Vector3().crossVectors(up, light).normalize();
  return {x, y: new THREE.Vector3().crossVectors(light, x), z: light.clone()};
}

/** One cascade: render target, camera and the matrix the shaders use. */
class Cascade {
  constructor(radius, size) {
    this.radius = radius; this.size = size;
    this.halfDepth = radius + DEPTH_PAD;
    this.texel = 2 * radius / size;
    const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    depth.compareFunction = THREE.LessEqualCompare;
    depth.minFilter = depth.magFilter = THREE.LinearFilter;
    this.target = new THREE.WebGLRenderTarget(size, size, {depthTexture: depth, depthBuffer: true, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false});
    this.camera = new THREE.OrthographicCamera(-radius, radius, radius, -radius, 0, 2 * this.halfDepth);
    this.camera.layers.set(SHADOW_LAYER);
    this.camera.matrixAutoUpdate = false; this.camera.matrixWorldAutoUpdate = false;
    this.matrix = new THREE.Matrix4();
    this.params = new THREE.Vector4(1 / size, this.texel, 1 / (2 * this.halfDepth), radius);
    this.cell = [NaN, NaN, NaN];
    this.renderedAt = -Infinity;
  }

  /**
   * Query. Which snapped cell covers `center`: [index along the light-space x axis, along y, along the light] in map steps.
   * The cell only changes when the centre is more than CELL_HYSTERESIS cells away from the current one, so a player standing on a border does not flip it.
   * @param {{x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3}} basis - light space axes (z toward the light)
   * @param {THREE.Vector3} center - world point to cover
   * @param {number[]} [current] - the cell in use now (NaN entries when none)
   * @returns {number[]} cell indices [ix, iy, iz]
   */
  cellFor(basis, center, current = [NaN, NaN, NaN]) {
    const steps = [SNAP_TEXELS * this.texel, SNAP_TEXELS * this.texel, DEPTH_SNAP];
    return [basis.x, basis.y, basis.z].map((axis, i) => {
      const at = center.dot(axis) / steps[i];
      return Math.abs(at - current[i]) <= CELL_HYSTERESIS ? current[i] : Math.round(at);
    });
  }

  /**
   * Command. Places the camera and writes the matrix the shaders use. Everything comes from the light axes and the cell, never from the
   * live player position: the matrix must stay exactly as it was when the map was drawn, or depths and map disagree and shadows flicker.
   * @param {{x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3}} basis - light space axes (z toward the light)
   * @param {number[]} cell - indices from `cellFor`
   */
  place(basis, cell) {
    const {x, y, z} = basis, step = SNAP_TEXELS * this.texel;
    const eye = new THREE.Vector3().addScaledVector(x, cell[0] * step).addScaledVector(y, cell[1] * step).addScaledVector(z, cell[2] * DEPTH_SNAP + this.halfDepth);
    this.camera.matrixWorld.makeBasis(x, y, z).setPosition(eye);
    this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert();
    this.camera.updateProjectionMatrix();
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.camera.projectionMatrix).multiply(this.camera.matrixWorldInverse);
  }

  dispose() { this.target.dispose(); this.target.depthTexture.dispose(); }
}

export class ShadowMaps {
  /** @param {import("../render.js").Renderer} renderer */
  constructor(renderer) {
    this.renderer = renderer;
    this.level = 0;
    this.cascades = [];
    this.dirty = true;
    this.lightKey = null;
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: DEPTH_VERT, fragmentShader: DEPTH_FRAG, colorWrite: false, side: THREE.FrontSide,
      polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2,
      uniforms: {...pickTileUniforms(renderer.uniforms, TILE_ARRAYS), uInfo: renderer.uniforms.uInfo},
    });
    this.redraws = 0;
    this.frameToWorld = new THREE.Matrix4();
  }

  /** Command. Sets the quality level (0 off, 1 normal, 2 high); rebuilds the maps when it changed. */
  setLevel(level) {
    if (level === this.level) return;
    for (const c of this.cascades) c.dispose();
    this.level = level;
    this.cascades = CASCADES[level].map(({radius, size}) => new Cascade(radius, size));
    this.lightKey = null;
    const u = this.renderer.uniforms;
    this.cascades.forEach((c, i) => { u[`uShadow${i}`].value = c.target.depthTexture; u[`uShadowP${i}`].value = c.params; });
  }

  /**
   * Command. Writes the matrices the shaders read: the map's world-to-light matrix after the translation by the render origin, so it takes frame positions (origin.js)
   * and its entries stay small. Done in float64 here; the matrix of a cascade (`Cascade.matrix`) stays in world blocks, as it was when the map was drawn.
   * @param {number[]} origin - the render origin [x, y, z]
   */
  writeUniforms(origin) {
    const u = this.renderer.uniforms;
    this.cascades.forEach((c, i) => u[`uShadowMat${i}`].value.copy(c.matrix).multiply(this.frameToWorld.makeTranslation(...origin)));
  }

  /** Command. Tells the maps that the meshes of the world changed. */
  markDirty() { this.dirty = true; }

  /**
   * Command. Redraws the maps that are out of date. Call once per frame before the main pass.
   * @param {THREE.Vector3} light - unit vector toward the light (sun, or moon at night)
   * @param {number} strength - 0..1, how much light that is; a weaker light than MIN_STRENGTH keeps the old maps
   * @param {THREE.Vector3} center - player position
   */
  update(light, strength, center) {
    if (!this.level) return;
    if (strength < MIN_STRENGTH) { this.lightKey = null; for (const c of this.cascades) if (c.renderedAt === -Infinity) this.clearMap(c); return; }
    const azStep = Math.round(Math.atan2(light.z, light.x) / DIRECTION_STEP), elStep = Math.round(Math.asin(light.y) / DIRECTION_STEP);
    const az = azStep * DIRECTION_STEP, el = elStep * DIRECTION_STEP;
    const quantised = new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    const key = `${azStep},${elStep}`;
    const lightChanged = key !== this.lightKey;
    const basis = lightBasis(quantised);
    const now = performance.now();
    for (const c of this.cascades) {
      const cell = c.cellFor(basis, center, lightChanged ? undefined : c.cell);
      const moved = cell.some((v, i) => v !== c.cell[i]);
      if (!(lightChanged || moved || (this.dirty && now - c.renderedAt > REFRESH_MS))) continue;
      c.cell = cell; c.renderedAt = now;
      c.place(basis, cell);
      this.draw(c);
    }
    this.lightKey = key;
    this.dirty = false;
  }

  /**
   * Command. Clears a map that was never drawn (all depths far: nothing in shadow). A world that starts where the light is too weak to draw
   * (the deep band, render.js deepSky) never draws its maps, and a shadow sampler bound to a depth texture that was never made fails every
   * chunk draw: the chunks vanish.
   */
  clearMap(cascade) {
    const gl = this.renderer.gl, before = gl.getRenderTarget();
    gl.setRenderTarget(cascade.target);
    gl.clear(false, true, false);
    gl.setRenderTarget(before);
    cascade.renderedAt = 0; // made; still out of date, so the first frame with light draws it
  }

  /** Command. Draws the opaque chunk meshes into one cascade. */
  draw(cascade) {
    const gl = this.renderer.gl, scene = this.renderer.scene;
    gl.setRenderTarget(cascade.target);
    gl.clear(false, true, false);
    scene.overrideMaterial = this.material;
    gl.render(scene, cascade.camera);
    scene.overrideMaterial = null;
    this.redraws++;
  }

  dispose() { for (const c of this.cascades) c.dispose(); this.cascades = []; this.material.dispose(); }
}
