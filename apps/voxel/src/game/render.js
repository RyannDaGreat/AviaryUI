/**
 * Rendering: chunk meshes with the tile-array shader, sky with a square sun, square moon, stars, aurora and clouds, fog that
 * matches the sky, tone mapping, block outline and crack overlay. Other modules (mobs, items, particles) add their objects to
 * `renderer.scene`; the held item lives in `renderer.handScene`. The shaders live in `./shaders/`.
 *
 * Quality (0 Fast, 1 Balanced, 2 Fancy) is set with `setQuality`, which applies the preset's sub-options; `setOptions` changes the
 * sub-options one by one (shadows, god rays, reflections, soft block edges). Options recompile the shaders with different defines.
 * Shadows are shadow maps (shaders/shadow.js). Rays, bloom, SSAO and screen-space water use an HDR target and a post pass
 * (shaders/post.js).
 */
import * as THREE from "three";
import {TILES} from "./blocks.js";
import {TILE_SIZE, paintTileArray, paintCracks} from "./textures.js";
import {TILE_BYTES} from "./textures/core.js";
import {variantTable} from "./textures/variants.js";
import {CHUNK_OTHER_SAMPLERS, TILE_ARRAY_LAYERS, maxTileArrays, splitTileArrays, tileArrayCount, tileUniformName, wrapTable} from "./textures/tilearrays.js"; // TILE ARRAYS: the block tiles are several array textures
import {paintRelief} from "./textures/relief.js";
import {packMaterialAlpha} from "./textures/materials.js";
import {smoothstep} from "./noise.js";
import {imageBytes, rtBytes, arrayTextureBytes} from "./budget/gpu.js";
import {MOON_PHASES, METEOR_SLOTS, meteorFill, eclipseAt, eclipseSky, eclipseDim} from "./skyevents.js";
import {SEA, CS, FOV_MIN, FOV_MAX} from "./constants.js";
import {MAX_DYNAMIC_LIGHTS, LIGHTS_PER_QUALITY, GRAPHICS_PRESETS, REFLECT_OFF} from "./shaders/constants.js";
import {SPOT_SLOTS} from "./shaders/lighting.js";
import {MetalQuality} from "./shaders/metalquality.js";
import {CHUNK_VERT, CHUNK_FRAG} from "./shaders/chunk.js";
import {SKY_VERT, SKY_FRAG} from "./shaders/sky.js";
import {buildLayerInfo, INFO_ROWS, TILE_ARRAYS} from "./shaders/layers.js";
import {PostPass, lightMeasurable} from "./shaders/post.js";
import {BlendSorter, BLEND_ORDER, addTiles, boundsOf, hasManyTiles} from "./blendsort.js"; // BLEND ORDER: far to near order of the see-through faces
import {ShadowMaps, SHADOW_LAYER} from "./shaders/shadow.js";
import {PortalViews} from "./shaders/portal.js";
import {installMobShading, stepCellLights} from "./shaders/mob.js";
import {installBlobShadows} from "./shaders/blob.js";
import {installSceneFog} from "./shaders/fog.js";
import {CloudLayer} from "./clouds/layer.js";
import {CLOUD_FOG_DENSITY} from "./clouds/cells.js";
import {printMaskTexture} from "./nature/footprints.js";
import {MAX_RIPPLES} from "./effects/rush.js";
import {SectionCull} from "./cull.js";
import {originFor, toLocal} from "./origin.js";
import {gustDriftFrame} from "./wind/index.js";
import {phaseOffsets, PHASE_NAMES} from "./shaders/phases.js"; // RENDER ORIGIN: the GPU only sees positions relative to an integer origin (origin.js)
/**
 * The render origin's y. Always 0: the world's height is below Y_LIMIT (2^19 blocks), where a float32 y is still good to 0.03 block, and the shaders' height uniforms (sea level,
 * fog floor, mist) are world heights, so a moving y origin would have to shift every one of them. x and z, which run to 1e7 and beyond, move the origin.
 */
const ORIGIN_Y = 0;
import {placeScaleAt} from "./alive/placefog.js";
import {SURFACE_AMBIENT, caveAmbient} from "./deep/layers.js";
import {MotionFrame} from "./effects/blur.js";
import {WarpNoise} from "./warpnoise/index.js";
import {underwaterFog} from "./waters/seas.js";
import {texturesOfTree} from "./scope.js";

/** Bytes per pixel of the page's drawing buffer in the ledger: colour 4 (RGBA8, no alpha needed but allocated) twice (the browser's front and back copy) and 4 of depth and stencil. */
const FRAMEBUFFER_BYTES_PER_PIXEL = 12;

export {MAX_DYNAMIC_LIGHTS, GRAPHICS_PRESETS};
/** Crack stages in the crack overlay. */
export const CRACK_STAGES = 10;
/** Names of the quality levels, in order. */
export const QUALITY_NAMES = ["Fast", "Balanced", "Fancy"];
/** Quality used when nothing is saved. */
export const DEFAULT_QUALITY = 1;
/** Camera layer that only the blended chunk meshes (water, glass) are on: the water pass of screen-space reflections draws this layer. */
const WATER_LAYER = 2;
/** Height of the top of a water source block above its y (mesher.js LIQUID_TOP): the level the shaders treat as the water surface of the sea. */
const WATER_TOP = 0.9;
/** The light is never lower than this above the horizon (sine of the angle, about 9 degrees): shadows at sunset stay long but finite. */
const MIN_LIGHT_ELEVATION = 0.16;
/** The sun's path leans toward +z by this much (z of the unnormalised direction when x, y run 0..1): noon sun stands about 63 degrees high, so walls face it at different angles. */
const SUN_TILT = 0.5;
/**
 * Direct light colours in linear HDR: sun low in the sky (golden), sun high (a faint warm white, chosen so the high sun plus the blue sky ambient
 * light a white wall neutral white: with more red than green the sum read pink-cream), moon (cool), and the moon's share of the sun's strength.
 */
const SUN_GOLD = [1.6, 0.62, 0.22], SUN_WHITE = [1.4, 1.3, 1.02], MOON_COLOR = [0.34, 0.5, 0.95], MOON_LIGHT = 0.6;
/** Linear luminance weights (Rec. 709). */
const LUMA = [0.2126, 0.7152, 0.0722];
/** Sky ambient at midnight (linear): the night colours of `skyAmb` in skyState. */
const NIGHT_SKY_AMB = [0.15, 0.21, 0.4];
/** Sun depth below the horizon (sine) where the moon's light starts and reaches full strength: slow, so a slope facing the low moon is not lit harder than one facing the midnight moon. */
const MOON_FROM = 0.04, MOON_FULL = 0.7;
/** Pure function. Luminance of a linear [r, g, b]. @example luma([0, 1, 0]) // 0.7152 */
const luma = c => c[0] * LUMA[0] + c[1] * LUMA[1] + c[2] * LUMA[2];
/**
 * What the light on a face never falls below, from sunset on (linear luminance): the night's own, sky ambient plus the full moon on a face turned to it.
 * Without it the face went dark between the sun's fade (it is gone at the horizon) and the moon's rise, then brightened and turned blue as the moon came up.
 */
const nightUpLight = (starShare, moon) => luma(NIGHT_SKY_AMB) * starShare + luma(MOON_COLOR) * MOON_LIGHT * moon;
/**
 * The night's own light when there is no moon (stars and air glow) as a share of the full-moon night's sky ambient. Real night light follows the moon's phase:
 * a new moon leaves only this (nearly dark), a full moon the whole NIGHT_SKY_AMB. Without a floor of its own the new moon night was as bright as the full one.
 */
const STARLIGHT = 0.12;
const nightShare = moon => STARLIGHT + (1 - STARLIGHT) * moon;
/** Smoothing of the floor's corner, in luminance: the fill eases in instead of switching on. */
const FLOOR_SOFTNESS = 0.02;
/** Sun elevation (sine) where the day colours start and reach full strength, and where the night colours start and reach full strength. */
const DAY_FROM = 0.04, DAY_FULL = 0.45, NIGHT_FROM = -0.01, NIGHT_FULL = -0.32;
/** Anisotropic filtering level for the tile texture. */
const MAX_ANISOTROPY = 16;
/** Anisotropic filtering level for the surface detail array: lower than the colour's, since the slopes only need to stay steady at grazing angles. */
const RELIEF_ANISOTROPY = 4;

/**
 * Pure function (allocates the uniform objects). Shader uniforms for the arrays of a family: `name`, `name1`, ... each `{value}`.
 *
 * @param {string} name - uniform name of array 0 (`uTiles`, `uReliefTiles`)
 * @param {Array<THREE.Texture|null>} textures - the textures, null until they are built
 * @returns {Record<string, {value: THREE.Texture|null}>}
 *
 * @example arrayUniforms("uTiles", [a, b]) // {uTiles: {value: a}, uTiles1: {value: b}}
 */
const arrayUniforms = (name, textures) => Object.fromEntries(textures.map((value, a) => [tileUniformName(name, a), {value}]));
/** Block variety: 0 off, 1 variants, 2 variants and random turns (the Graphics setting "Block variety"). */
export const DEFAULT_VARIETY = 2;
/** Sky dome radius: beyond the far plane is fine because the sky ignores depth. */
const SKY_RADIUS = 400;
/** Gamma used to turn colours written in screen values (what a painter sees) into linear light. */
const GAMMA = 2.2;
/** Horizontal wind direction (x, z), unit length. */
const WIND_DIR = [0.8, 0.6];
/** Mist (low fog in valleys) is thickest after sunrise and thins out by this time of day. */
const MIST_FADE_END = 0.18;
/** Mist base amount, and how much extra there is at sunrise. */
const MIST_BASE = 0.3, MIST_MORNING = 0.7;
/** The aurora is this share of its full strength away from cold biomes (it is strongest where it snows). */
const AURORA_ANYWHERE = 0.3;
/** Underwater absorption per channel (red is absorbed first); the fog colour and density come from the sea look (waters/seas.js underwaterFog: the open sea is [0.03, 0.2, 0.36] at 0.07). */
const WATER_ABSORB = [0.22, 0.065, 0.035];
/** Lava fog: colour, density. */
const LAVA_FOG = [0.95, 0.25, 0.04], LAVA_DENSITY = 0.9;
/** Fog band as a share of the fog distance: fog starts at this share of it, so the land is clear nearly to the end of what is drawn (was 0.72: fog took a quarter of the far view). Not approved by owner. */
const FOG_START_SHARE = 0.9;
/**
 * How far the tone mapper pulls over-bright colours toward white. three.js uses 0.15, which turns a flame at about 1.5 in linear light
 * into pale pink (the dark channels jump after sRGB encoding). A small value keeps flames and lava orange.
 */
const NEUTRAL_DESATURATION = 0.02, THREE_NEUTRAL_DESATURATION = "const float Desaturation = 0.15;";
{
  const chunk = THREE.ShaderChunk.tonemapping_pars_fragment;
  if (!chunk.includes(THREE_NEUTRAL_DESATURATION)) throw new Error("three.js NeutralToneMapping changed: cannot set its desaturation");
  THREE.ShaderChunk.tonemapping_pars_fragment = chunk.replace(THREE_NEUTRAL_DESATURATION, `const float Desaturation = ${NEUTRAL_DESATURATION.toFixed(2)};`);
}
/** Distance of the sun used to project it onto the screen for the rays, in blocks. */
const SUN_PROJECT_DISTANCE = 100;
/** Sun elevation (sine) below which the light (and its shafts) is the moon opposite the sun instead of the sun. */
const LIGHT_SWAP_ELEVATION = -0.03;
/** Full day length in seconds is set by the game; `timeOfDay` runs 0..1 (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight). */

/** Pure function. Colour written as screen values to linear light. @example linear([0.5, 1, 0]) // [0.2176, 1, 0] */
const linear = c => c.map(v => v ** GAMMA);

let cachedSky = {t: -1, moon: 1, state: null};
/** The lit share of the moon (skyevents.js moonLight) the sky is built for: 1 full moon (the look before phases), 0 new moon. Set once a frame by the game (setMoonLight). */
let currentMoon = 1;
/** Command. Sets the moon's lit share used by every skyState call from now on (0..1). */
export function setMoonLight(share) { currentMoon = share; }

/**
 * Pure function. The sky state seen from the deep band: the sky colours turn to the layer's fog colour, and the sun, the moon light and
 * the stars fade out, by `share` (0 at the surface, 1 deep down). Underground the dome would otherwise show a blue noon sky wherever a
 * cavern is wider than the view, and the far distance would fade into sky blue.
 *
 * @param {ReturnType<typeof skyState>} s - the sky state of the time of day
 * @param {number} share - 0..1
 * @param {number[]} fog - linear [r, g, b] (deep/layers.js `deepFogAt`)
 * @returns {ReturnType<typeof skyState>} a new state (s is not changed); `deep` is the share
 * @example deepSky(skyState(0.25), 1, [0.1, 0, 0]).horizon // Vector3(0.1, 0, 0)
 * @example deepSky(skyState(0.25), 1, [0.1, 0, 0]).lightStrength // 0
 * @example deepSky(skyState(0.25), 0.5, [0, 0, 0]).lightStrength // 0.5 (half the noon sun)
 */
export function deepSky(s, share, fog) {
  const F = new THREE.Vector3(...fog), keep = 1 - share;
  return {...s, deep: share, zenith: s.zenith.clone().lerp(F, share), horizon: s.horizon.clone().lerp(F, share), sunColor: s.sunColor.clone().multiplyScalar(keep),
    lightColor: s.lightColor.clone().multiplyScalar(keep), lightStrength: s.lightStrength * keep, night: s.night * keep,
    skyAmb: s.skyAmb.clone().lerp(F, share), groundAmb: s.groundAmb.clone().lerp(F, share)};
}

/**
 * Pure function (memoised for the last time value). Sun direction and every time-of-day colour for a time in [0, 1).
 * Colours are linear light. `day`, `dusk` and `night` are blend weights that sum to 1. `lightDir` is the sun by day and the moon by night
 * (never below MIN_LIGHT_ELEVATION), `lightColor` its colour already scaled by how strong it is (zero for a moment at each swap).
 *
 * @param {number} t - time of day 0..1
 * @returns {{sun: THREE.Vector3, day: number, night: number, dusk: number, dawn: boolean, zenith: THREE.Vector3, horizon: THREE.Vector3,
 *   sunColor: THREE.Vector3, lightColor: THREE.Vector3, lightDir: THREE.Vector3, skyAmb: THREE.Vector3, groundAmb: THREE.Vector3, grade: THREE.Vector3, sat: number}}
 *
 * @example skyState(0.25).day // 1 (noon)
 * @example skyState(0.75).night // 1 (midnight)
 */
export function skyState(t) {
  const moon = currentMoon;
  if (cachedSky.t === t && cachedSky.moon === moon) return cachedSky.state;
  const a = t * Math.PI * 2;
  const sun = new THREE.Vector3(Math.cos(a), Math.sin(a), SUN_TILT).normalize();
  const e = sun.y;
  // wide windows: golden hour (sun below about 27 degrees) and the blue hour after sunset last about a minute each at the 12 minute day
  const day = smoothstep(DAY_FROM, DAY_FULL, e), night = smoothstep(NIGHT_FROM, NIGHT_FULL, e), dusk = Math.max(0, 1 - day - night);
  const dawn = t < 0.25;
  const mix3 = (d, du, n) => new THREE.Vector3(d[0] * day + du[0] * dusk + n[0] * night, d[1] * day + du[1] * dusk + n[1] * night, d[2] * day + du[2] * dusk + n[2] * night);
  const horizonDusk = dawn ? [1.0, 0.62, 0.45] : [1.0, 0.5, 0.25];
  // the light is the sun while it is up and the moon after it set; both fade out around the horizon so the swap is invisible
  const sunStrength = smoothstep(-0.02, 0.07, e), moonStrength = smoothstep(MOON_FROM, MOON_FULL, -e) * MOON_LIGHT * moon;
  const lightDir = (e > LIGHT_SWAP_ELEVATION ? sun.clone() : sun.clone().negate());
  if (lightDir.y < MIN_LIGHT_ELEVATION) { const flat = Math.hypot(lightDir.x, lightDir.z) || 1, k = Math.sqrt(1 - MIN_LIGHT_ELEVATION ** 2) / flat; lightDir.set(lightDir.x * k, MIN_LIGHT_ELEVATION, lightDir.z * k); }
  const warm = smoothstep(0.03, 0.42, e);
  const lightColor = new THREE.Vector3(...SUN_GOLD).lerp(new THREE.Vector3(...SUN_WHITE), warm).multiplyScalar(sunStrength).add(new THREE.Vector3(...MOON_COLOR).multiplyScalar(moonStrength));
  const skyAmb = mix3([0.4, 0.5, 0.78], [0.5, 0.38, 0.55], NIGHT_SKY_AMB.map(v => v * nightShare(moon))); // day: blue enough for cool shade, not so blue that a sunlit white floor turns blue
  const deficit = nightUpLight(nightShare(moon), moon) - luma(skyAmb.toArray()) - luma(lightColor.toArray()) * lightDir.y; // what an upward face lacks of the night's light
  skyAmb.addScaledVector(new THREE.Vector3(...MOON_COLOR), (deficit + Math.hypot(deficit, FLOOR_SOFTNESS)) / 2 / luma(MOON_COLOR)); // blue twilight glow fills the gap, so light only falls from day to night
  const state = {
    sun, day, night, dusk, dawn, lightDir, lightColor, lightStrength: Math.max(sunStrength, moonStrength),
    zenith: mix3(linear([0.16, 0.42, 0.86]), linear([0.2, 0.23, 0.55]), linear([0.03, 0.05, 0.14])),
    horizon: mix3(linear([0.64, 0.8, 0.96]), linear(horizonDusk), linear([0.09, 0.13, 0.26])),
    sunColor: mix3([1.0, 0.93, 0.78], [1.0, 0.5, 0.2], [0, 0, 0]),
    skyAmb,
    groundAmb: mix3([0.3, 0.25, 0.18], [0.3, 0.2, 0.18], [0.06, 0.075, 0.12].map(v => v * nightShare(moon))),
    grade: mix3([1.0, 1.0, 1.0], [1.08, 0.97, 0.9], [0.92, 0.98, 1.1]), // noon is not tinted (the sun and sky colours carry the daylight), dusk warm, night cool
    sat: 1.1 * day + 1.05 * dusk + 0.95 * night,
  };
  cachedSky = {t, moon, state};
  return state;
}

/**
 * Pure function. Joins mesh layers (as the worker builds them) into one set of arrays; indices are shifted past earlier vertices.
 *
 * @param {Array<{pos: Float32Array, uvw: Float32Array, lt: Uint8Array, ed: Uint8Array, idx: Uint32Array}>} layers
 * @returns {{pos: Float32Array, uvw: Float32Array, lt: Uint8Array, ed: Uint8Array, idx: Uint32Array}}
 *
 * @example mergeLayers([{pos: new Float32Array(3), uvw: new Float32Array(3), lt: new Uint8Array(4), ed: new Uint8Array(4), idx: new Uint32Array([0, 0, 0])}, {pos: new Float32Array(6), uvw: new Float32Array(6), lt: new Uint8Array(8), ed: new Uint8Array(8), idx: new Uint32Array([0, 1, 1])}]).idx // [0, 0, 0, 1, 2, 2]
 */
export function mergeLayers(layers) {
  const vertices = layers.reduce((n, l) => n + l.pos.length / 3, 0), indices = layers.reduce((n, l) => n + l.idx.length, 0);
  const out = {pos: new Float32Array(vertices * 3), uvw: new Float32Array(vertices * 3), lt: new Uint8Array(vertices * 4), ed: new Uint8Array(vertices * 4), idx: new Uint32Array(indices)};
  let v = 0, i = 0;
  for (const l of layers) {
    out.pos.set(l.pos, v * 3); out.uvw.set(l.uvw, v * 3); out.lt.set(l.lt, v * 4); out.ed.set(l.ed, v * 4);
    for (let k = 0; k < l.idx.length; k++) out.idx[i + k] = l.idx[k] + v;
    v += l.pos.length / 3; i += l.idx.length;
  }
  return out;
}

/**
 * Command. Makes a geometry drop its CPU arrays once the GPU has them: the chunk meshes are never read or edited on the CPU again
 * (the column keeps the per-section layers it re-merges from, world.js `meshSecs`), so keeping a second copy only doubled the heap
 * (1012 MB of vertex arrays at depth -300 and view distance 12, a fifth of the page's heap there). The geometry's `boundingSphere` is set
 * by hand, so nothing needs the arrays; a re-merge builds a new geometry.
 *
 * @param {THREE.BufferGeometry} geometry - attributes and index already set
 * @param {boolean} [keepIndex] - leave the index array on the CPU (a mesh whose triangles are re-ordered each time the eye moves, blendsort.js)
 */
export function releaseArraysAfterUpload(geometry, keepIndex = false) {
  const release = function () { this.array = null; };
  for (const attribute of [...Object.values(geometry.attributes), ...(keepIndex ? [] : [geometry.index])]) attribute.onUpload(release);
}

/** Pure function. Bleeds opaque colours into fully transparent texels so mip levels do not get dark fringes. */
function bleedTransparent(tiles, count) {
  const px = TILE_SIZE * TILE_SIZE;
  for (let l = 0; l < count; l++) {
    const o = l * px * 4;
    let r = 0, g = 0, b = 0, n = 0, clear = false;
    for (let i = 0; i < px; i++) {
      if (tiles[o + i * 4 + 3] > 0) { r += tiles[o + i * 4]; g += tiles[o + i * 4 + 1]; b += tiles[o + i * 4 + 2]; n++; } else clear = true;
    }
    if (!clear || n === 0) continue;
    for (let i = 0; i < px; i++) if (tiles[o + i * 4 + 3] === 0) { tiles[o + i * 4] = r / n; tiles[o + i * 4 + 1] = g / n; tiles[o + i * 4 + 2] = b / n; }
  }
  return tiles;
}

const vec3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} opts
   * @param {number} [opts.pixelRatio]
   * @param {number} [opts.quality] - 0 Fast, 1 Balanced, 2 Fancy
   * @param {object} [opts.options] - sub-options over the preset: shadows, rays, reflections, softEdges (see `setOptions`)
   * @param {{data: Uint8Array, layout: object, materials: Uint8Array}} [opts.tiles] - the painted tile array (textures.js paintTileArray), when the caller painted it
   *   already (on a worker: textures/background.js); without it the renderer paints it on this thread
   */
  constructor(canvas, {pixelRatio = devicePixelRatio || 1, quality = DEFAULT_QUALITY, options = {}, tiles = paintTileArray()} = {}) {
    this.canvas = canvas;
    this.gl = new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: "high-performance"});
    this.gl.setPixelRatio(pixelRatio);
    this.pixelRatioWanted = pixelRatio; // the Resolution setting; the warped-noise view overrides it with device pixels while on (applyPixelRatio)
    this.gl.autoClear = false;
    /** True while the browser has taken the GL context away (memory pressure on a phone, a GPU reset): three.js draws nothing then and rebuilds its state on its own when the context comes back. `onContext("lost" | "restored")` tells the game (the memory governor). */
    this.contextLost = false; this.onContext = null;
    canvas.addEventListener("webglcontextlost", () => { this.contextLost = true; this.onContext?.("lost"); });
    canvas.addEventListener("webglcontextrestored", () => { this.contextLost = false; this.onContext?.("restored"); });
    this.gl.toneMapping = THREE.NeutralToneMapping;
    this.gl.info.autoReset = false; // one frame is two render calls (world, hand): counts are reset once per frame in render()
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xffffff, 60, 120);
    this.handScene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.06, 600);
    this.camera.rotation.order = "YXZ";
    this.scene.add(this.camera);
    this.time = 0;
    /** RENDER ORIGIN (origin.js): world position of the GPU's zero, [x, y, z] whole blocks; `originListeners` are called `(shift, origin)` when it moves. */
    this.origin = [0, 0, 0]; this.originListeners = [];
    this.prevViewWorld = new THREE.Matrix4(); this.frameToWorld = new THREE.Matrix4(); // the last water-pass view in world blocks (uPrevView is made from it); scratch
    this.options = {};
    this.dayCount = 0; this.day = 0; this.lastTime = 0;
    this.viewDistance = 8;
    this.farView = 0; // far land distance in blocks (lod/ sets it through setFarView)
    this.fogCut = 1; // weather and Age fog scale of the last frame (updateUniforms)
    this.chunkGroup = new THREE.Group();
    this.scene.add(this.chunkGroup);
    /** Cave culling of the chunk sections (cull.js); game.js attaches the world. */
    this.cull = new SectionCull();
    this.tileTextures = this.makeTileTextures(tiles);
    const info = wrapTable(buildLayerInfo(this.materialLayers), TILES.length, INFO_ROWS); // one texel per layer, wrapped to the array depth (shaders/layers.js INFO_GLSL)
    this.infoTexture = new THREE.DataTexture(info.data, info.width, info.height, THREE.RGBAFormat);
    this.infoTexture.needsUpdate = true;
    /** Uniform value objects shared by the chunk and sky materials (set once per frame in render()). */
    this.uniforms = {
      ...arrayUniforms("uTiles", this.tileTextures), uInfo: {value: this.infoTexture}, uVariants: {value: this.variantTexture}, uVariety: {value: DEFAULT_VARIETY}, uTime: {value: 0},
      uSeasonLook: {value: new THREE.Vector4(1, 1, 1, 0)}, // the season clock's leaf look (seasonclock.js): r, g, b multipliers of green deciduous leaves, share of their pixels fallen
      ...arrayUniforms("uReliefTiles", Array(TILE_ARRAYS).fill(null)), uDetail: {value: 1}, // SURFACE DETAIL: the relief arrays (built when the setting is first on, makeReliefTextures) and its strength

      uWaterLayer: {value: TILES.indexOf("water")}, uLavaLayer: {value: TILES.indexOf("lava")},
      uCamLocal: {value: vec3()}, uOrigin: {value: vec3()}, // RENDER ORIGIN (origin.js, shaders/frame.js): the camera's position minus the origin, and the origin
      uZenith: {value: vec3()}, uHorizon: {value: vec3()}, uSunDir: {value: vec3(0, 1, 0)}, uSunColor: {value: vec3(1, 1, 1)}, uDusk: {value: 0}, uNight: {value: 0}, uDay: {value: 1},
      uSkyAmb: {value: vec3(0.5, 0.6, 0.9)}, uGroundAmb: {value: vec3(0.3, 0.3, 0.2)}, uLightDir: {value: vec3(0, 1, 0)}, uLightColor: {value: vec3(1, 1, 1)},
      uTorch: {value: vec3(1.0, 0.74, 0.4)}, uBlockGain: {value: 1}, uBlockTint: {value: new THREE.Vector4(1, 1, 1, 0)}, uAmbient: {value: vec3(...SURFACE_AMBIENT)},
      uGrade: {value: vec3(1, 1, 1)}, uSat: {value: 1}, uBrightness: {value: 1}, uDarkness: {value: 1},
      uFogColor: {value: vec3(0.6, 0.75, 0.95)}, uFogNear: {value: 60}, uFogFar: {value: 120}, uFogDensity: {value: 0}, uAbsorb: {value: vec3()}, uUnder: {value: 0}, uDeep: {value: 0},
      uMist: {value: 0}, uMistLevel: {value: SEA + 2}, uPlaceFog: {value: 1}, uFogFloor: {value: SEA}, uEyeY: {value: SEA}, uWindDir: {value: new THREE.Vector2(WIND_DIR[0], WIND_DIR[1])}, uGustDrift: {value: new THREE.Vector2()}, uGustDriftWorld: {value: new THREE.Vector2()}, uPhase: {value: new Array(PHASE_NAMES.length).fill(0)},
      uLights: {value: Array.from({length: MAX_DYNAMIC_LIGHTS}, () => new THREE.Vector4(0, 0, 0, 0))},
      uSpotA: {value: Array.from({length: SPOT_SLOTS}, () => new THREE.Vector4())}, uSpotB: {value: Array.from({length: SPOT_SLOTS}, () => new THREE.Vector4())}, // the directional lights (flashlights/)
      uSpotC: {value: Array.from({length: SPOT_SLOTS}, () => new THREE.Vector4())}, uSpotD: {value: Array.from({length: SPOT_SLOTS}, () => new THREE.Vector4())},
      // light engine: beam light volume (a 1x1x1 black texture until the engine installs the real one), its window and strength
      uBeamVol: {value: new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1)}, uVolOrigin: {value: vec3()}, uVolOriginWorld: {value: vec3()}, uVolSize: {value: vec3(1, 1, 1)}, uBeamGain: {value: 0},
      // footprints (nature/footprints.js): the mask of print holes cut out of the ground's top faces, and its window (x0, z0, size, on)
      uPrintMask: {value: printMaskTexture(1, 1)}, uPrintWin: {value: new THREE.Vector4(0, 0, 1, 0)}, uPrintOrg: {value: new THREE.Vector4()},
      // shadow maps (set by ShadowMaps), water pass of screen-space reflections (set per frame)
      uShadow0: {value: null}, uShadowMat0: {value: new THREE.Matrix4()}, uShadowP0: {value: new THREE.Vector4()},
      uShadow1: {value: null}, uShadowMat1: {value: new THREE.Matrix4()}, uShadowP1: {value: new THREE.Vector4()},
      // effects: the ripples of plunge pools, splashes and wakes (effects/ripples.js fills it, effects/rush.js draws it)
      uRush: {value: 1}, // 1 = falling water shows rushing streaks and white water (setting Waterfalls)
      uWaterDebug: {value: 0}, // tests only: 1 draws water without foam, 2 paints a water mask (shaders/chunk.js)
      uFx: {value: Array.from({length: MAX_RIPPLES * 2}, () => new THREE.Vector4(0, 0, 0, 0))}, // in world blocks (effects/ripples.js writes it) ...
      uFxFrame: {value: Array.from({length: MAX_RIPPLES * 2}, () => new THREE.Vector4(0, 0, 0, 0))}, // ... and as frame positions for the shader (placeOrigin)
      uWaterY: {value: SEA + WATER_TOP}, uRes: {value: new THREE.Vector2(1, 1)}, uSceneCol: {value: null}, uProj: {value: new THREE.Matrix4()}, uSsrOn: {value: 0},
      // metal reflections, tier 2 (shaders/material.js metalReflection): the camera of the picture in uSceneCol (the last frame's), 1 while that picture is valid, and the governor's quality
      uPrevView: {value: new THREE.Matrix4()}, uPrevProj: {value: new THREE.Matrix4()}, uMetalSsr: {value: 0}, uSsrQuality: {value: 0},
    };
    /** Frame-time governor of the metal march (shaders/metalquality.js), and the size of the copy in uSceneCol the last frame left (0 while there is none). */
    this.metalQuality = new MetalQuality();
    this.metalCopySize = 0;
    /** The last drawn frame's camera, for the motion blur of particles (effects/blur.js); adds uPrevViewProj and uViewPx. */
    this.motion = new MotionFrame(this.uniforms);
    /** Blocky clouds in the world (clouds/layer.js); made before the materials, since it adds uCloudFog and uCloudFogColor to the shared uniforms. */
    this.clouds = new CloudLayer(this.scene, this.uniforms);
    installSceneFog(this.uniforms); // every material with fog (props, drops, vehicles, flags, figures) fades like the terrain (shaders/fog.js); after the cloud layer, which adds uCloudFog
    /** The warped-noise view (P; warpnoise/): draws over the finished frame while on, costs nothing while off. */
    this.warp = new WarpNoise(this);
    this.shadows = new ShadowMaps(this);
    /** The blob shadows under creatures and figures (shaders/blob.js): one instanced mesh; the creature managers put their discs there. */
    this.blobs = installBlobShadows(this.scene);
    this.uniforms.uBeamVol.value.needsUpdate = true;
    const make = (extra, transparent) => new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: CHUNK_VERT, fragmentShader: CHUNK_FRAG,
      uniforms: {...this.uniforms, ...extra}, transparent, depthWrite: !transparent, side: THREE.FrontSide,
    });
    // both materials share the same uniform value objects through the spread, except alphaTest, which differs
    this.opaqueMaterial = make({uAlphaTest: {value: 0.45}}, false);
    this.blendMaterial = make({uAlphaTest: {value: 0.02}}, true);
    this.skyMaterial = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: {...this.uniforms, uSunRight: {value: vec3(1, 0, 0)}, uSunUp: {value: vec3(0, 1, 0)}, uSunAngle: {value: 0}, uMoonPhase: {value: 0.5}, uAurora: {value: 0}, uSunGlow: {value: 1}, uBodies: {value: 1},
        // sky events (skyevents.js): meteors as three vec4 arrays, the eclipse as one vec4
        uMeteorA: {value: new Float32Array(METEOR_SLOTS * 4)}, uMeteorB: {value: new Float32Array(METEOR_SLOTS * 4)}, uMeteorC: {value: new Float32Array(METEOR_SLOTS * 4)}, uEclipse: {value: new THREE.Vector4()}},
    });
    /** Scratch for the sky events, kept between frames so nothing is allocated per frame: the eclipse of this moment, its dimmed sky, whether the meteor uniforms hold a meteor. */
    this.eclipse = new Float32Array(4); this.eclipseSkyScratch = {}; this.meteorsLit = false;
    /** The same sky with streaks (shaders/sky.js SKY_STREAK): drawn instead of skyMaterial only while the camera turns. It shares the uniforms object. */
    this.skyStreakMaterial = new THREE.ShaderMaterial({glslVersion: THREE.GLSL3, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: this.skyMaterial.uniforms});
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS, 32, 16), this.skyMaterial);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -100;
    this.scene.add(this.sky);
    this.makeOutline();
    this.makeCracks();
    this.fog = {near: 60, far: 120};
    this.post = null;
    this.photoOn = false; this.postForced = false; this.pendingCapture = null; // photo mode (setPhoto, capturePicture)
    this.blendMeshes = new Set();
    /** Orders the triangles of blended meshes that hold two or more tiles (blendsort.js). */
    this.blendSorter = new BlendSorter();
    /** Effects drawn over glass and water (particles, sprites, rain): in the water pass they wait for the second step, after the blended meshes (late). */
    this.lateMeshes = new Set();
    this.waterPass = false;
    this.portalViews = new PortalViews(this);
    this.sizeScratch = new THREE.Vector2();
    this.frustum = new THREE.Frustum(); this.viewProj = new THREE.Matrix4(); // the camera's frustum of the frame (cull.js fit)
    this.sunScratch = new THREE.Vector3();
    this.setQuality(quality, options);
  }

  /**
   * Command. Sets the quality level and its preset sub-options (GRAPHICS_PRESETS); `overrides` replace single sub-options.
   * @param {number} level - 0 Fast, 1 Balanced, 2 Fancy
   * @param {object} [overrides] - any of the sub-options of `setOptions`
   */
  setQuality(level, overrides = {}) {
    const graphics = Math.max(0, Math.min(QUALITY_NAMES.length - 1, Math.round(level)));
    this.setOptions({graphics, ...GRAPHICS_PRESETS[graphics], ...overrides});
  }

  /**
   * Command. Changes graphics options; every key is optional and the rest keep their value. Shaders recompile only when a define changes.
   * Anything that needs HDR targets (rays, bloom, SSAO, screen-space water) is switched off where the GPU lacks them.
   * @param {object} patch
   * @param {number} [patch.graphics] - 0 Fast, 1 Balanced, 2 Fancy (light count, water detail, bloom, SSAO)
   * @param {number} [patch.shadows] - 0 off, 1 one cascade, 2 two cascades
   * @param {boolean} [patch.rays] - volumetric light shafts (needs shadows; without them the old screen-space sun rays)
   * @param {number} [patch.reflections] - 0 sky only, 1 screen space (water tops reflect the scene; glass, ice and crystal refract it; metal mirrors the last frame, shaders/material.js), REFLECT_OFF (2) no reflection or highlight on metal and polished things
   * @param {boolean} [patch.softEdges] - bevel shading on outer block edges
   * @param {boolean} [patch.surfaceDetail] - a normal for every texel of every block (textures/relief.js); the array is baked the first time this is on
   * @param {boolean} [patch.volumetricClouds] - the clouds are a soft raymarched volume instead of blocky faces (clouds/volume.js)
   */
  setOptions(patch) {
    const next = {...this.options, ...patch};
    if (JSON.stringify(next) === JSON.stringify(this.options)) return;
    this.options = next;
    this.quality = next.graphics;
    const hdr = PostPass.supported(this.gl);
    const ssr = hdr && next.reflections === 1 && next.graphics >= 1;
    const defines = {Q: next.graphics, LCOUNT: LIGHTS_PER_QUALITY[next.graphics], SHADOWS: next.shadows, SSR: ssr ? 1 : 0, REFL: next.reflections === REFLECT_OFF ? 0 : ssr ? 2 : 1, SOFT_EDGES: next.softEdges ? 1 : 0, SURFACE_DETAIL: next.surfaceDetail ? 1 : 0};
    if (next.surfaceDetail && !this.uniforms.uReliefTiles.value) this.makeReliefTextures().forEach((t, a) => { this.uniforms[tileUniformName("uReliefTiles", a)].value = t; });
    for (const m of [this.opaqueMaterial, this.blendMaterial]) { m.defines = defines; m.needsUpdate = true; }
    this.skyMaterial.defines = defines; this.skyStreakMaterial.defines = {...defines, SKY_STREAK: 1};
    for (const m of [this.skyMaterial, this.skyStreakMaterial]) m.needsUpdate = true;
    this.compileSky(); // both sky programs are built now, so the first turn of the camera does not stall
    installMobShading(this.uniforms, defines); // creatures (shaders/mob.js) share the uniforms and follow the options
    this.shadows.setLevel(next.shadows);
    this.clouds.setVolumetric(next.volumetricClouds);
    const features = {bloom: hdr && next.graphics === 2, ssao: hdr && next.graphics === 2, shafts: hdr && next.rays ? next.shadows : 0, water: ssr};
    const wantRaysOnly = hdr && next.rays && next.shadows === 0;
    this.postPlan = {features: {...features, bloom: features.bloom || wantRaysOnly}, wanted: features.bloom || features.ssao || features.shafts > 0 || wantRaysOnly, ssr};
    this.applyPost();
    for (const mesh of this.blendMeshes) mesh.visible = true;
  }

  /**
   * Command. Builds or frees the post pass to match what the options want (`postPlan`) and what photo mode asks for (`setPhoto`): depth of field
   * reads the depth buffer, which only the post pass has, so photo mode keeps the pass on even where the quality tier would not.
   */
  applyPost() {
    const plan = this.postPlan, wantPost = plan.wanted || this.photoOn;
    if (wantPost && !this.post) this.post = new PostPass(this.gl, this.uniforms);
    if (!wantPost && this.post) { this.post.destroy(); this.post = null; }
    this.post?.setFeatures(plan.features);
    this.postForced = !plan.wanted && !!this.post; // the pass exists for photo mode only: no sun rays or other extras the options did not ask for
    this.waterPass = plan.ssr && !!this.post;
  }

  /**
   * Command. Photo mode needs the post pass (depth of field). Turns it on or off.
   *
   * @param {boolean} on
   * @returns {boolean} whether depth of field is available (false: this GPU has no half-float targets, so the picture is sharp everywhere)
   */
  setPhoto(on) {
    this.photoOn = on && PostPass.supported(this.gl);
    this.applyPost();
    return this.photoOn;
  }

  /**
   * Command. Asks for the next frame as a PNG: the drawing buffer is read right after that frame is drawn (a WebGL canvas without
   * preserveDrawingBuffer is only readable until the browser shows it).
   *
   * @returns {Promise<{blob: Blob, width: number, height: number}>}
   */
  capturePicture() {
    return new Promise((resolve, reject) => { this.pendingCapture = {resolve, reject}; });
  }

  /**
   * Command. Builds the tile texture arrays from the procedural tile painter: the base tiles, then the block-variety variants
   * (textures/variants.js), cut into arrays of TILE_ARRAY_LAYERS layers. Also builds the `uVariants` table texture the chunk shader reads.
   *
   * @param {{data: Uint8Array, layout: object, materials: Uint8Array}} tiles - from paintTileArray(); `data` is bled in place and kept as `tileData`
   * @returns {THREE.DataArrayTexture[]} one per tile array
   * @throws {Error} when the shaders were written for another number of arrays, or this GPU has too few layers per array or texture units
   */
  makeTileTextures({data: colour, layout, materials}) {
    this.paintedTiles = colour.slice(0, TILES.length * TILE_BYTES); // the base tiles as painted (before the bleed below): what paintTiles() returns, for the item icons
    bleedTransparent(colour, layout.total);
    const {data, layers} = packMaterialAlpha(colour, materials, layout, TILES.length); // the GPU copy: material in the alpha of flagged layers
    this.materialLayers = layers; // flagged in the layer info (buildLayerInfo)
    this.tileData = colour; // CPU copy, plain alpha: the hand and icons read it // the first TILES.length layers are the base tiles, which the hand and icons index
    this.tileLayout = layout; // the relief array (surface detail) follows it layer for layer
    const variants = wrapTable(variantTable(layout), TILES.length, 1);
    this.variantTexture = new THREE.DataTexture(variants.data, variants.width, variants.height, THREE.RGBAFormat);
    this.variantTexture.needsUpdate = true;
    const gl = this.gl.getContext(), arrays = tileArrayCount(layout.total), maxLayers = gl.getParameter(WebGL2RenderingContext.MAX_ARRAY_TEXTURE_LAYERS);
    if (arrays !== TILE_ARRAYS) throw new Error(`Penguin Voxel: the tiles need ${arrays} tile arrays but the shaders were written for ${TILE_ARRAYS} (the block registry changed after the shaders loaded)`);
    if (Math.min(layout.total, TILE_ARRAY_LAYERS) > maxLayers) throw new Error(`Penguin Voxel: tile arrays hold ${TILE_ARRAY_LAYERS} layers each but this GPU allows ${maxLayers} per texture array`);
    const units = gl.getParameter(WebGL2RenderingContext.MAX_TEXTURE_IMAGE_UNITS), fits = maxTileArrays(units, CHUNK_OTHER_SAMPLERS);
    if (arrays > fits) throw new Error(`Penguin Voxel: ${layout.total} tile layers need ${arrays} tile arrays (2 texture units each) but this GPU has ${units} texture units, which fit ${fits}`);
    return this.arrayTextures(data, layout.total, tex => {
      tex.colorSpace = THREE.SRGBColorSpace; // the GPU converts to linear light when sampling, and averages mip levels in linear light
      tex.anisotropy = Math.min(MAX_ANISOTROPY, this.gl.capabilities.getMaxAnisotropy()); // sharp ground at shallow angles
    });
  }

  /**
   * Command (allocates GPU textures, uploaded on first use). One RGBA array texture for every tile array (textures/tilearrays.js): array `a` holds
   * layers `a * TILE_ARRAY_LAYERS ..` of `data`, and the last one only the layers that exist. Mip-mapped, repeating, nearest when close up.
   *
   * @param {Uint8Array} data - `total` layers of TILE_SIZE x TILE_SIZE RGBA bytes
   * @param {number} total - layers in `data`
   * @param {(tex: THREE.DataArrayTexture) => void} setup - sets what differs between the colour and the surface detail arrays
   * @returns {THREE.DataArrayTexture[]}
   */
  arrayTextures(data, total, setup) {
    return splitTileArrays(data, TILE_BYTES, total).map(({data: part, layers}) => {
      const tex = new THREE.DataArrayTexture(part, TILE_SIZE, TILE_SIZE, layers);
      tex.format = THREE.RGBAFormat;
      tex.type = THREE.UnsignedByteType;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.generateMipmaps = true;
      setup(tex);
      tex.needsUpdate = true;
      return tex;
    });
  }

  /**
   * Command. Bakes the surface detail arrays (textures/relief.js) from the colour tiles and uploads them: one RGBA layer for every layer of
   * the colour arrays, cut into arrays the same way, so the same layer index and turn work for both. Linear data (no colour space), nearest when
   * close up so a texel stays one hard-edged slope, mip-mapped so distant ground averages to flat. Records what it cost in `reliefStats`.
   * @returns {THREE.DataArrayTexture[]} one per tile array
   */
  makeReliefTextures() {
    const t0 = performance.now(), data = paintRelief(this.tileData, this.tileLayout, TILES), bakeMs = performance.now() - t0;
    const textures = this.arrayTextures(data, this.tileLayout.total, tex => { tex.anisotropy = Math.min(RELIEF_ANISOTROPY, this.gl.capabilities.getMaxAnisotropy()); });
    this.reliefStats = {bakeMs, bytes: data.length, layers: this.tileLayout.total, arrays: textures.length};
    return textures;
  }

  /** Command. Strength of the surface detail: a multiplier of the baked slopes (1 as baked, 0 flat, no upper limit). Takes effect on the next frame. */
  setDetailStrength(strength) { this.uniforms.uDetail.value = strength; }

  /**
   * Command. Block variety: 0 off, 1 variants (several looks per terrain block, picked per block position), 2 variants and random
   * quarter turns and mirrors on blocks where that cannot be seen. Takes effect on the next frame; no chunk is rebuilt.
   */
  setVariety(level) { this.uniforms.uVariety.value = level; }

  /** Command. The black outline box shown around the block under the crosshair. */
  makeOutline() {
    const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    this.outline = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({color: 0x000000, transparent: true, opacity: 0.75, depthTest: true}));
    this.outline.visible = false;
    this.outline.renderOrder = 5;
    this.scene.add(this.outline);
  }

  /** Command. The crack overlay: a slightly larger box with one of ten crack textures. */
  makeCracks() {
    const data = paintCracks();
    this.crackTextures = Array.from({length: CRACK_STAGES}, (_, s) => {
      const t = new THREE.DataTexture(data.slice(s * TILE_SIZE * TILE_SIZE * 4, (s + 1) * TILE_SIZE * TILE_SIZE * 4), TILE_SIZE, TILE_SIZE, THREE.RGBAFormat);
      t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
      return t;
    });
    this.crackMaterial = new THREE.MeshBasicMaterial({map: this.crackTextures[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2});
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.crackMaterial);
    this.crack.visible = false;
    this.crack.renderOrder = 4;
    this.scene.add(this.crack);
  }

  /** Command. Puts the outline (and crack at a stage 0..9, or -1 for none) around a block box [x0,y0,z0,x1,y1,z1] in world units. */
  setTarget(box, stage) {
    if (!box) { this.outline.visible = false; this.crack.visible = false; return; }
    const [x0, y0, z0, x1, y1, z1] = box;
    const pad = 0.004;
    for (const obj of [this.outline, this.crack]) {
      obj.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      obj.scale.set(x1 - x0 + pad * 2, y1 - y0 + pad * 2, z1 - z0 + pad * 2);
      obj.quaternion.set(0, 0, 0, 1);
    }
    this.outline.visible = true;
    this.crack.visible = stage >= 0;
    if (stage >= 0) this.crackMaterial.map = this.crackTextures[Math.min(CRACK_STAGES - 1, stage)];
  }

  /** Command. Like `setTarget`, for a box that is turned (blocks of assemblies): world centre, size [sx, sy, sz] and rotation quaternion [x, y, z, w]. */
  setTargetOriented(centre, size, quat, stage) {
    const pad = 0.004;
    for (const obj of [this.outline, this.crack]) {
      obj.position.set(centre[0], centre[1], centre[2]);
      obj.scale.set(size[0] + pad * 2, size[1] + pad * 2, size[2] + pad * 2);
      obj.quaternion.set(quat[0], quat[1], quat[2], quat[3]);
    }
    this.outline.visible = true;
    this.crack.visible = stage >= 0;
    if (stage >= 0) this.crackMaterial.map = this.crackTextures[Math.min(CRACK_STAGES - 1, stage)];
  }

  /** Command. Sets view distance in columns: far plane, fog and camera range follow. */
  setViewDistance(columns) {
    this.viewDistance = columns;
    this.applyRange();
  }

  /**
   * Command. Far land (lod/) shows out to `blocks` (0 = none): while it does, fog and the far plane reach it instead of the edge of the
   * loaded chunks, so the near chunks are no longer fogged at their own edge.
   */
  setFarView(blocks) {
    if (blocks === this.farView) return;
    this.farView = blocks;
    this.applyRange();
  }

  /** Command. Fog distance and far plane from the view distance and the far view. */
  applyRange() {
    this.fog.far = Math.max(40, this.viewDistance * 16 - 8, this.farView);
    this.fog.near = this.fog.far * FOG_START_SHARE;
    this.camera.far = this.fog.far + 80;
    this.camera.updateProjectionMatrix();
  }

  /** Command. Resizes the canvas drawing buffer and camera aspect. */
  resize(width, height) {
    this.gl.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  /**
   * Query. Bytes the GPU holds for what this renderer made, counted from what was asked for (budget/gpu.js): the drawing buffer (colour and depth), the post pass targets, the shadow maps,
   * the portal views, the warped-noise targets, and the tile arrays (colour, and the surface detail arrays once baked). Geometry is counted by the world (its arrays), not here.
   * @returns {{framebuffer: number, post: number, shadow: number, portal: number, warp: number, tiles: number}}
   */
  gpuMemory() {
    const size = this.gl.getDrawingBufferSize(this.sizeScratch), post = this.post;
    const targets = list => list.reduce((n, t) => n + rtBytes(t), 0);
    const relief = this.uniforms.uReliefTiles.value ? 2 : 1;
    return {
      framebuffer: imageBytes(size.x, size.y, FRAMEBUFFER_BYTES_PER_PIXEL),
      post: post ? targets([post.sceneTarget, post.copyTarget, post.bloomA, post.bloomB, post.bloomC, post.aoTarget, post.shaftTarget, post.dofTarget, post.heatTarget, ...post.visTargets]) : 0,
      shadow: targets(this.shadows.cascades.map(c => c.target)),
      portal: this.portalViews.views.reduce((n, v) => n + (v ? targets([...v.targets, v.inner]) : 0), 0),
      warp: this.warp.on ? targets(Object.values(this.warp.targets ?? {}).flat().filter(t => t?.isWebGLRenderTarget)) : 0,
      tiles: arrayTextureBytes(TILE_SIZE, this.tileLayout.total) * relief,
    };
  }

  /** Command. Sets the pixel ratio (resolution setting). */
  setPixelRatio(ratio) { this.pixelRatioWanted = ratio; this.applyPixelRatio(); }

  /** Command. Applies the pixel ratio: the Resolution setting, or device pixels while the warped-noise view is on (it always works at device resolution, owner msg 194). */
  applyPixelRatio() {
    const ratio = this.warp.on ? (devicePixelRatio || 1) : this.pixelRatioWanted;
    this.gl.setPixelRatio(ratio); this.gl.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
  }

  /**
   * Command. One chunk mesh from the layers (one kind: "op" or "bl") of some sections of a column: the sections' arrays joined, with the index range of each section for the
   * cave culling (cull.js), registered with the blend set (water pass) or the shadow layer. `sorted` meshes keep their index array on the CPU and have their triangles ordered by the BlendSorter.
   * @param {Array} parts - sections of the worker result, in the order of their height
   * @param {"op"|"bl"} kind
   * @param {THREE.Material} material
   * @param {boolean} sorted
   * @returns {THREE.Mesh}
   */
  makeChunkMesh(parts, kind, material, sorted) {
    const layers = parts.map(s => s[kind]), merged = mergeLayers(layers);
    const [yLow, yHigh] = [Math.min(...parts.map(s => s.sy)) * CS, (Math.max(...parts.map(s => s.sy)) + 1) * CS];
    // index range of each section, for the cave culling (cull.js): a geometry group per run of visible sections
    let start = 0;
    const ranges = parts.map(s => { const r = {sy: s.sy, start, count: s[kind].idx.length}; start += r.count; return r; });
    const full = [{start: 0, count: merged.idx.length, materialIndex: 0}];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(merged.pos, 3));
    geo.setAttribute("uvw", new THREE.BufferAttribute(merged.uvw, 3));
    geo.setAttribute("lt", new THREE.BufferAttribute(merged.lt, 4, true));
    geo.setAttribute("ed", new THREE.BufferAttribute(merged.ed, 4, false));
    geo.setIndex(new THREE.BufferAttribute(merged.idx, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(CS / 2, (yLow + yHigh) / 2, CS / 2), Math.hypot(CS / 2, CS / 2, (yHigh - yLow) / 2));
    if (kind === "bl") { const {centre, radius} = boundsOf(merged.pos); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(...centre), radius); } // BLEND ORDER: where its faces are, not where its column is
    geo.groups = full;
    const mesh = new THREE.Mesh(geo, [material]); // a material array: three.js then draws only the geometry groups
    if (sorted) this.blendSorter.add(mesh); // reads the index and position arrays now; keeps its own copies, so the geometry may release its arrays
    releaseArraysAfterUpload(geo, sorted);
    mesh.userData = {...mesh.userData, ranges, full, culled: full, view: full};
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = material === this.blendMaterial ? BLEND_ORDER : 0;
    if (material === this.blendMaterial) { mesh.layers.enable(WATER_LAYER); this.blendMeshes.add(mesh); } else mesh.layers.enable(SHADOW_LAYER);
    return mesh;
  }

  /**
   * Command. Creates or replaces the meshes of a column from a worker result. The sections of a column are joined into one mesh
   * per layer (opaque, blended): about 5 times fewer draw calls than one mesh per section, which is what limits a browser's frame time.
   * @param {object} col - the world column (gets `col.meshes`)
   * @param {{sections: Array}} result
   */
  setColumnMeshes(col, result) {
    this.removeColumn(col);
    const group = new THREE.Group();
    group.position.set(col.cx * CS, 0, col.cz * CS);
    const lowest = Math.min(...result.sections.map(s => s.sy)), highest = Math.max(...result.sections.map(s => s.sy)) + 1;
    const [yLow, yHigh] = [lowest * CS, highest * CS];
    const blendTiles = new Set();
    for (const s of result.sections) if (s.bl) addTiles(s.bl.uvw, blendTiles);
    // BLEND ORDER: a column that blends two or more different tiles (glass and water, red and blue glass) gets a blended mesh per section, so three.js orders the sections far to near; a section with two or more of them also has its triangles sorted (blendsort.js). One tile blends the same in any order and stays one mesh.
    const orderMatters = blendTiles.size > 1;
    for (const [kind, material] of [["op", this.opaqueMaterial], ["bl", this.blendMaterial]]) {
      const parts = result.sections.filter(s => s[kind]);
      if (!parts.length) continue;
      const groups = kind === "bl" && orderMatters ? parts.map(p => [p]) : [parts];
      for (const part of groups) group.add(this.makeChunkMesh(part, kind, material, kind === "bl" && orderMatters && hasManyTiles(part[0].bl.uvw)));
    }
    col.meshes = group;
    this.shadows.markDirty();
    group.updateMatrix();
    this.chunkGroup.add(group);
  }

  /**
   * Command. Switches every chunk mesh to its `full` geometry groups (everything: the shadow maps, whose eye is elsewhere), its
   * `culled` ones (the sections the eye can see through open cells, cull.js), its `view` ones (those that also touch the camera's frustum) or its `portal` ones (those a portal view shows, shaders/portal.js).
   * @param {"full"|"culled"|"view"|"portal"} which
   */
  useChunkGroups(which) {
    for (const group of this.chunkGroup.children) for (const mesh of group.children) {
      const groups = mesh.userData[which];
      if (groups) mesh.geometry.groups = groups;
    }
  }

  /** Query. The textures no world may free: the tile arrays and tables, every texture in the shared uniforms, and the hand's (scope.js keeps them through a sweep). */
  keptTextures() {
    const out = new Set([...this.tileTextures, this.infoTexture, this.variantTexture]), visit = v => { if (v?.isTexture) out.add(v); else if (Array.isArray(v)) v.forEach(visit); };
    for (const u of Object.values(this.uniforms)) visit(u.value);
    texturesOfTree(this.handScene, out);
    return out;
  }

  /** Command. Drops this renderer's own references to an object that left the scene (its sorting lists), so the object can be freed. */
  forget(object) { this.blendMeshes.delete(object); this.blendSorter.delete(object); this.lateMeshes.delete(object); }

  /** Command. Removes and frees a column's meshes. */
  removeColumn(col) {
    if (!col.meshes) return;
    this.chunkGroup.remove(col.meshes);
    col.meshes.traverse(o => { o.geometry?.dispose(); this.blendMeshes.delete(o); this.blendSorter.delete(o); });
    col.meshes = null;
    this.shadows.markDirty();
  }

  /**
   * Command. Moves the render origin when the eye has left its step (origin.js), and writes what the shaders read of it: `uOrigin`, `uCamLocal` (the eye minus the origin),
   * the light window of the beams and the shadow matrices, all relative to the origin. Systems that keep their own frame positions register in `originListeners`
   * and are told the shift (new origin minus old) so they can move their data by it.
   * @param {number[]} eye - camera position [x, y, z] in world blocks
   */
  placeOrigin(eye) {
    const next = [originFor(eye[0], this.origin[0]), ORIGIN_Y, originFor(eye[2], this.origin[2])], u = this.uniforms;
    if (next.some((v, i) => v !== this.origin[i])) {
      const shift = next.map((v, i) => v - this.origin[i]);
      this.origin = next;
      for (const listener of this.originListeners) listener(shift, next);
    }
    u.uOrigin.value.set(...this.origin);
    u.uGustDrift.value.set(...gustDriftFrame(u.uGustDriftWorld.value, this.origin));
    phaseOffsets(this.origin, u.uWindDir.value, u.uPhase.value); // the origin part of the water patterns' phases (shaders/phases.js)
    u.uCamLocal.value.set(...toLocal(eye, this.origin));
    u.uVolOrigin.value.set(...toLocal(u.uVolOriginWorld.value.toArray(), this.origin));
    const [ox, oy, oz] = this.origin, fx = u.uFx.value, fxFrame = u.uFxFrame.value;
    for (let i = 0; i < fx.length; i++) fxFrame[i].copy(fx[i]); // a ripple is two vec4: (x, y, z, birth time) then (strength, kind, radius, life)
    for (let i = 0; i < fx.length; i += 2) fxFrame[i].set(fx[i].x - ox, fx[i].y - oy, fx[i].z - oz, fx[i].w);
    u.uPrevView.value.copy(this.prevViewWorld).multiply(this.frameToWorld.makeTranslation(...this.origin)); // the last frame's view of frame positions (the origin may have moved since)
  }

  /**
   * Command. Draws the scene from another camera (a portal's exit, a preview panel) into the current render target. The shaders read positions as frame positions, so the
   * camera's own frame position (its world position minus the origin) is the `uCamLocal` of that draw; the main camera's value comes back afterwards.
   * @param {THREE.Camera} camera - with matrixWorld and matrixWorldInverse up to date
   */
  drawFrom(camera) {
    const u = this.uniforms.uCamLocal.value, keep = u.clone(), e = camera.matrixWorld.elements;
    u.set(e[12] - this.origin[0], e[13] - this.origin[1], e[14] - this.origin[2]);
    try { this.gl.render(this.scene, camera); } finally { u.copy(keep); }
  }

  /**
   * Command. Writes this frame's time-of-day, fog and medium uniforms (and the fog of the built-in materials).
   * @param {object} f - the render() argument
   * @param {ReturnType<typeof skyState>} s
   */
  updateUniforms(f, s) {
    const u = this.uniforms, m = this.skyMaterial.uniforms;
    u.uTime.value = this.time;
    const look = f.seasonLook;
    if (look) u.uSeasonLook.value.set(look[0], look[1], look[2], look[3]); else u.uSeasonLook.value.set(1, 1, 1, 0);
    u.uZenith.value.copy(s.zenith); u.uHorizon.value.copy(s.horizon); u.uSunDir.value.copy(s.sun); u.uSunColor.value.copy(s.sunColor);
    u.uDusk.value = s.dusk; u.uNight.value = s.night; u.uDay.value = s.day; u.uDeep.value = s.deep ?? 0;
    u.uSkyAmb.value.copy(s.skyAmb); u.uGroundAmb.value.copy(s.groundAmb); u.uLightDir.value.copy(s.lightDir); u.uLightColor.value.copy(s.lightColor);
    u.uGrade.value.copy(s.grade); u.uSat.value = s.sat;
    this.gl.getDrawingBufferSize(this.sizeScratch); u.uRes.value.copy(this.sizeScratch);
    u.uDarkness.value = f.minLight ?? 1; // Settings Minimum light: how much of the least light (uAmbient) is kept (brightness.js)
    u.uBrightness.value = (f.brightness ?? 1) * (f.deep?.flicker ?? 1); // a flicker of the underground biome (deep/biomes/probe.js)
    u.uAmbient.value.set(...(f.ambient ?? caveAmbient(f.deep?.share ?? 0, f.deep?.fog ?? SURFACE_AMBIENT, f.deep?.ambient ?? 1))); // the least light: brighter in the deep band, where plain caves have no other (deep/layers.js)
    u.uMist.value = f.mist ?? MIST_BASE + MIST_MORNING * (1 - smoothstep(0, MIST_FADE_END, f.timeOfDay));
    const under = f.underLava ? 2 : f.underwater ? 1 : 0;
    u.uUnder.value = under;
    if (under === 2) { u.uFogColor.value.set(...LAVA_FOG); u.uFogDensity.value = LAVA_DENSITY; u.uAbsorb.value.set(0, 0, 0); }
    else if (under === 1) { const sea = underwaterFog(f.seaStyle ?? 0); u.uFogColor.value.set(...sea.color).multiplyScalar(0.25 + 0.75 * s.day); u.uFogDensity.value = sea.density; u.uAbsorb.value.set(...WATER_ABSORB); } // the sea's own colour and murk (waters/seas.js)
    const pf = f.placeFog; // fog by place (alive/placefog.js): the eye's share here, the rest per fragment in applyFog
    u.uPlaceFog.value = pf?.scale ?? 1; u.uFogFloor.value = pf?.floor ?? SEA; u.uEyeY.value = f.position?.[1] ?? SEA; // the Age preview and the portal view pass no position: no place fog there
    const fogScale = (f.fogScale ?? 1) * (f.deep?.haze ?? 1) * (pf ? placeScaleAt(pf.scale, pf.floor, f.position[1]) : 1); // an Age's own fog distance, an underground biome's haze (deep/biomes/probe.js), weather, place
    this.fogCut = f.fogScale ?? 1; // the most of the fog distance any fragment sees (place fog thins to nothing up high): far land past fog.far * fogCut is pure fog (plan C2, lod/)
    u.uFogNear.value = this.fog.near * fogScale; u.uFogFar.value = this.fog.far * fogScale;
    // sky only
    const right = vec3().crossVectors(s.sun, vec3(0, 1, 0)).normalize();
    m.uSunRight.value.copy(right); m.uSunUp.value.crossVectors(right, s.sun).normalize();
    m.uSunAngle.value = f.timeOfDay * Math.PI * 2;
    m.uMoonPhase.value = (0.5 + this.day / MOON_PHASES) % 1;
    m.uSunGlow.value = s.glow ?? 1; // space/sky.js: no air, no halo round the sun
    m.uBodies.value = s.bodies ?? 1; // 0 in an Age under a roof: no sun, moon, stars, meteors or aurora (ages/skyflags.js)
    m.uAurora.value = (AURORA_ANYWHERE + (1 - AURORA_ANYWHERE) * (f.cold ?? 0)) * (0.6 + 0.4 * Math.abs(Math.sin(this.day * 12.9898)));
    for (let i = 0; i < SPOT_SLOTS; i++) { // the directional lights: A (position, range), B (axis, cos outer), C (colour, cos inner), D (intensity, hit distance, normal weight); range 0 is off
      const sp = f.spots?.[i];
      if (sp) { u.uSpotA.value[i].set(sp.pos[0] - this.origin[0], sp.pos[1] - this.origin[1], sp.pos[2] - this.origin[2], sp.range); u.uSpotB.value[i].set(sp.dir[0], sp.dir[1], sp.dir[2], sp.cosOuter); u.uSpotC.value[i].set(sp.color[0], sp.color[1], sp.color[2], sp.cosInner); u.uSpotD.value[i].set(sp.intensity, sp.hit, sp.normalWeight, 0); }
      else u.uSpotA.value[i].set(0, 0, 0, 0);
    }
    const lights = u.uLights.value;
    for (let i = 0; i < MAX_DYNAMIC_LIGHTS; i++) { const l = f.lights?.[i]; if (l) lights[i].set(l[0] - this.origin[0], l[1] - this.origin[1], l[2] - this.origin[2], l[3]); else lights[i].set(0, 0, 0, 0); }
    // objects that use the built-in materials fade into the same fog: its colour here, its amount from shaders/fog.js
    const fog = this.scene.fog;
    if (under) { fog.color.setRGB(u.uFogColor.value.x, u.uFogColor.value.y, u.uFogColor.value.z); fog.near = 0; fog.far = under === 2 ? 3 : 1 / u.uFogDensity.value * 2; }
    else { fog.color.setRGB(s.horizon.x, s.horizon.y, s.horizon.z); fog.near = this.fog.near * fogScale; fog.far = this.fog.far * fogScale; }
  }

  /**
   * Command. Writes the sky events' uniforms: the meteors (only on a night, and only where the world allows them) and the eclipse (this.eclipse, set in render()).
   * Writes into arrays that stay; allocates nothing.
   * @param {object} f - the render() argument (`meteors`: whether this world has meteors)
   * @param {ReturnType<typeof skyState>} s
   */
  updateSkyEvents(f, s) {
    const m = this.skyMaterial.uniforms, e = this.eclipse, want = !!f.meteors && s.night > 0.01;
    if (want) { meteorFill(m.uMeteorA.value, m.uMeteorB.value, m.uMeteorC.value, this.time, this.day, f.timeOfDay, !!f.storm); this.meteorsLit = true; }
    else if (this.meteorsLit) { const c = m.uMeteorC.value; for (let i = 3; i < c.length; i += 4) c[i] = 0; this.meteorsLit = false; }
    m.uEclipse.value.set(e[0], e[1], e[2], e[3]);
  }

  /**
   * Command. Draws one frame.
   * @param {object} f
   * @param {number[]} f.position - camera position (eye) [x, y, z]
   * @param {number} f.yaw @param {number} f.pitch - radians, yaw 0 looks toward -z
   * @param {number} [f.roll] - radians, positive tilts the view counter-clockwise (a glider banking left)
   * @param {number} f.fov - vertical field of view in degrees
   * @param {number} f.timeOfDay - 0..1
   * @param {number} [f.day] - the world's day number (sundries `days`: it sets the moon's phase, the showers and the eclipses); without it the renderer counts the days it has seen
   * @param {boolean} [f.storm] - a meteor storm is near (meteors/runtime.js `skyActive`): the sky shows a shower
   * @param {boolean} [f.meteors] @param {boolean} [f.eclipse] - this world has shooting stars and showers / eclipses (the World Profile kinds sky:meteors, sky:eclipse); off when missing
   * @param {Float32Array} [f.seasonLook] - the season clock leaf look (seasonclock.js `look`: r, g, b multipliers, share of leaf pixels fallen); leaves as they are when missing
   * @param {boolean} f.underwater
   * @param {boolean} f.underLava
   * @param {number} f.dt - seconds since the last frame
   * @param {number[][]} [f.lights] - dynamic lights [[x, y, z, radius], ...]
   * @param {number} [f.brightness]
   * @param {boolean|number} [f.clouds] - false none; a number 0..1 how much of the clouds is seen (space/sky.js cloudShare)
   * @param {number[]} [f.ambient] - the least light as linear rgb, when a world sets its own (an Age's `look.ambient`: a world under a roof has no sky to give it); else the deep band's or the surface's
   * @param {{share: number, fog: number[], ambient?: number, flicker?: number, heat?: number, haze?: number}} [f.deep] - the eye is in the deep band: how far the sky has turned to the layer's fog (see deepSky), the layer's fog, and the biome's factor on the least light (deep/layers.js caveAmbient), its flicker, its heat shimmer strength 0..1 (shaders/heat.js) and `haze`, the factor on the fog distance (1: none)
   * @param {(camera: THREE.Camera) => void} [f.onCamera] - called after the camera is placed, before drawing (the hand follows the camera)
   */
  render(f) {
    this.time += f.dt;
    if (f.timeOfDay < this.lastTime - 0.5) this.dayCount++;
    this.lastTime = f.timeOfDay;
    const cam = this.camera;
    cam.position.set(f.position[0], f.position[1], f.position[2]);
    cam.rotation.set(f.pitch, f.yaw, f.roll ?? 0);
    f.onCamera?.(cam);
    this.placeOrigin(cam.position.toArray());
    const fov = Math.min(FOV_MAX, Math.max(FOV_MIN, f.fov));  // the final field of view, with sprint, glide and zoom added (constants.js FOV_MIN, FOV_MAX)
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    this.day = f.day ?? this.dayCount;
    const e = this.eclipse;
    if (f.eclipse) eclipseAt(e, this.day, f.timeOfDay); else e.fill(0);
    const s00 = f.sky ?? skyState(f.timeOfDay); // `f.sky`: an Age's own sky (ages/sky.js)
    const s0 = eclipseSky(s00, eclipseDim(e[0]), e[3], this.eclipseSkyScratch); // the same state when there is no eclipse
    const s = f.deep ? deepSky(s0, f.deep.share, f.deep.fog) : s0;
    this.updateUniforms(f, s);
    stepCellLights(f.dt); // the light of every creature's cell eases toward what its owner last read (shaders/mob.js)
    this.blobs.flush(f.position, s.lightDir.toArray(), s.lightStrength, this.origin);
    this.updateSkyEvents(f, s);
    this.clouds.update(f.position, f.clouds === false || f.deep?.share >= 1 ? 0 : typeof f.clouds === "number" ? f.clouds : 1, s); // how much of the clouds is seen (space/sky.js cloudShare fades them over the climb)
    const inCloud = f.underwater || f.underLava ? 0 : this.uniforms.uCloudFog.value, fog = this.scene.fog; // creatures and drops fog white inside a cloud too
    if (inCloud > 0) { const c = this.uniforms.uCloudFogColor.value; fog.color.lerp(new THREE.Color(c.x, c.y, c.z), inCloud); fog.near *= 1 - inCloud; fog.far += (3 / CLOUD_FOG_DENSITY - fog.far) * inCloud; }
    this.sky.position.copy(cam.position);
    this.gl.info.reset();
    cam.updateMatrixWorld();
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    this.gl.getDrawingBufferSize(this.sizeScratch);
    this.motion.begin(cam, this.sizeScratch.x, this.sizeScratch.y, this.origin);
    this.setSkyStreak(this.motion.sky.value.x > 1);
    this.useChunkGroups("full"); // the shadow maps see from elsewhere: every section
    this.shadows.update(s.lightDir, s.lightStrength, cam.position);
    this.shadows.writeUniforms(this.origin);
    this.uniforms.uSsrOn.value = 0;
    this.cull.update(cam.position, cam.far);
    this.portalViews.update(cam, this.quality >= 1, this.time); // after the cull: a portal the eye cannot see is skipped; each view picks its own sections
    this.cull.fit(this.frustum.setFromProjectionMatrix(this.viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))); // only the sections the camera's frustum touches
    this.useChunkGroups("view");
    this.blendSorter.orderMeshes(cam.position, this.blendMeshes); // see-through meshes, then their triangles, far to near for this eye
    this.blendSorter.update(cam.position);
    const post = this.post;
    if (post) { this.gl.getDrawingBufferSize(this.sizeScratch); post.resize(this.sizeScratch.x, this.sizeScratch.y); post.setCamera(cam, this.uniforms.uCamLocal.value); post.begin(); } else this.gl.setRenderTarget(null);
    this.gl.clear();
    const waterPass = this.waterPass && post && !f.underwater && !f.underLava;
    this.uniforms.uSsrQuality.value = this.metalQuality.frame(f.dt);
    if (waterPass) this.drawWithWaterPass(cam, post); else { this.metalCopySize = 0; this.gl.render(this.scene, cam); }
    const clear = !f.underwater && !f.underLava;
    if (post) { // the depth-reading steps run before the held item clears the depth
      const lightUp = s.sun.y > LIGHT_SWAP_ELEVATION ? 1 : -1; // the light the shafts come from: the sun, or the moon opposite it (skyState lightDir before its lift to a least elevation, so a sun behind a ridge is measured where it really is)
      const lndc = this.sunScratch.copy(s.sun).multiplyScalar(SUN_PROJECT_DISTANCE * lightUp).add(cam.position).project(cam);
      post.prepare({lightUV: [lndc.x * 0.5 + 0.5, lndc.y * 0.5 + 0.5], lightOn: lightMeasurable(lndc), dt: f.dt, shafts: clear && s.lightStrength > 0.02 && (s.glow ?? 1) > 0, dof: f.dof ?? null, heat: f.deep?.heat ?? 0, time: this.time}); // no air (space/sky.js airlessSky: glow 0): no light shafts
    }
    const handDrawn = this.handScene.children.length > 0;
    if (handDrawn) { this.gl.clearDepth(); this.gl.render(this.handScene, cam); }
    if (post) {
      const ndc = this.sunScratch.copy(s.sun).multiplyScalar(SUN_PROJECT_DISTANCE).add(cam.position).project(cam);
      const onScreen = smoothstep(2.4, 0.9, Math.max(Math.abs(ndc.x), Math.abs(ndc.y)));
      post.finish({sunUV: [ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5], sunColor: s.sunColor, sunRay: ndc.z < 1 && clear && !this.postForced ? onScreen * (1 - s.night) * (1 - (s.deep ?? 0)) * (s.glow ?? 1) : 0, time: this.time, under: f.underwater && !f.underLava, handDrawn});
    }
    if (this.warp.on) this.warp.frame(cam);
    this.motion.end(cam);
    if (this.pendingCapture) this.takeCapture();
  }

  /** Command. Hands the frame just drawn to the caller of `capturePicture` as a PNG (the blob is made from a copy taken at once; encoding finishes later). */
  takeCapture() {
    const {resolve, reject} = this.pendingCapture, {width, height} = this.canvas;
    this.pendingCapture = null;
    this.canvas.toBlob(blob => blob ? resolve({blob, width, height}) : reject(new Error("The browser could not make a picture of the canvas")), "image/png");
  }

  /**
   * Command. Picks the sky material: the streak one (stars, sun and moon drawn as streaks along the camera's turn) while the camera turns, the
   * plain one otherwise, so a still sky costs what it did before streaks. Two materials, not one with changing defines: switching is free.
   * @param {boolean} on
   */
  setSkyStreak(on) { this.sky.material = on ? this.skyStreakMaterial : this.skyMaterial; }

  /** Command. Builds both sky programs for the current defines (the sky is moved to a scene of its own for the calls and put back). */
  compileSky() {
    const solo = new THREE.Scene();
    solo.add(this.sky);
    for (const m of [this.skyStreakMaterial, this.skyMaterial]) { this.sky.material = m; this.gl.compile(solo, this.camera); }
    this.scene.add(this.sky);
  }

  /**
   * Command. Marks meshes as effects that belong in front of glass and water: particle clouds, sprites, rain and snow. They are drawn after the blended
   * meshes (their render order is higher), and the water pass, which draws everything but the blended meshes first, leaves them for its second step too.
   * @param {...THREE.Object3D} objects
   */
  late(...objects) { for (const o of objects) { o.layers.enable(WATER_LAYER); this.lateMeshes.add(o); } }

  /**
   * Command. Draws the scene in two steps so glass, ice and crystal can read what lies behind them: everything but the blended meshes (water,
   * glass), then a copy of colour and depth, then the blended meshes on top, with the glass shader reading the copy. Both steps blend: the blended
   * meshes are drawn far to near (three.js orders the meshes, blendsort.js the triangles inside one) and write no depth, so a pane behind water, behind
   * another pane or in front of water shows what it should. Glass bends the copy (opaque things only) and adds the layers already drawn behind it at the
   * pixel itself (shaders/chunk.js glassUnder). Water tops read the copy only for the colour of their reflection (sceneReflection).
   */
  drawWithWaterPass(cam, post) {
    const u = this.uniforms, copy = post.copyTarget, size = copy.width * copy.height;
    // metal reflections read the copy the LAST frame left (same size, same targets): metal is drawn in this opaque step, before this frame's copy exists
    u.uSceneCol.value = post.sceneCopy;
    u.uMetalSsr.value = this.metalCopySize === size && u.uSsrQuality.value > 0 ? 1 : 0;
    for (const mesh of this.blendMeshes) mesh.visible = false;
    const lateMasks = [...this.lateMeshes].map(o => o.layers.mask);
    for (const o of this.lateMeshes) o.layers.mask = 0; // not drawn in this step: the layer mask, not `visible`, which the weather and the effects set themselves
    this.gl.render(this.scene, cam);
    [...this.lateMeshes].forEach((o, i) => { o.layers.mask = lateMasks[i]; });
    for (const mesh of this.blendMeshes) mesh.visible = true;
    u.uMetalSsr.value = 0;
    post.copyScene();
    this.prevViewWorld.copy(cam.matrixWorldInverse); u.uPrevProj.value.copy(cam.projectionMatrix); this.metalCopySize = size;
    this.uniforms.uSceneCol.value = post.sceneCopy; this.uniforms.uProj.value.copy(cam.projectionMatrix); this.uniforms.uSsrOn.value = 1;
    cam.layers.set(WATER_LAYER);
    this.gl.render(this.scene, cam);
    cam.layers.set(0);
    this.uniforms.uSsrOn.value = 0;
  }

  /** Command. Frees GPU resources. */
  dispose() { this.warp.dispose(); this.portalViews.dispose(); this.post?.destroy(); this.shadows.dispose(); this.blobs.dispose(); this.gl.dispose(); for (const t of this.tileTextures) t.dispose(); this.infoTexture.dispose(); }
}
