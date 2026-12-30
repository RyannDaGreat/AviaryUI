/**
 * Chunk shader: the terrain, plants, water and everything else baked into chunk meshes.
 *
 * Compiled with these defines (see render.js `applyOptions`):
 *   Q (0 Fast, 1 Balanced, 2 Fancy), LCOUNT (dynamic lights looped), SHADOWS (0 off, 1 one cascade, 2 two cascades),
 *   SSR (1: Fancy: ice, crystal and glass bend the opaque scene behind them, and water tops reflect it; water never refracts it), SOFT_EDGES (1: bevel shading on outer block edges).
 *
 * Lighting, every level: a normal rebuilt from screen derivatives; direct light (warm sun or cool moon) with lambert, shadow map and
 * the skylight gate; sky and ground ambient tinted cool; baked per-vertex ambient occlusion; block light in the colour of its lamp (dimmed under
 * the open sky by day) and dynamic lights; the light engine's beam volume; grade and fog. The shared parts are in shaders/lighting.js
 * (the creature and footprint shaders use them too). Inside footprints the top face is cut away (nature/footprints.js PRINT_MASK_GLSL).
 *   Q 0: that, flat tinted water, no sway.
 *   Q 1: adds wind sway (plants lean downwind and gusts roll across them, wind/index.js), animated pixel-grid water (sea swell and surf, still glassy ponds, moving streaks, foam only where the flow data says the water churns), sky reflection and glints,
 *        caustics on the lake bed, mist.
 *   Q 2: more dynamic lights; with SSR glass, ice and crystal refract the real scene and water tops reflect it (shore, trees, clouds, sun).
 *
 * Vertex attributes come from the mesher: `uvw` (s, t, tile layer), `lt` (sky light, red, green and blue block light, occlusion or, on water tops, white water from the flow data, face shade; bit packed, unpacked by decodeLt into vLt and vBlk)
 * and `ed` (u8x4 as floats 0..255: soft edge distances for solid blocks, water body data for water, see mesher.js). A per-layer info
 * texture `uInfo` (one RGBA texel per tile layer, see layers.js) tells the shaders which tiles sway, glow or shine.
 */
import {PHASE_GLSL} from "./phases.js";
import {EMIT_MASK_FROM, EMIT_MASK_TO, SKY_DEPTH} from "./constants.js";
import {NOISE_GLSL, SKY_GLSL} from "./common.js";
import {FRAME_GLSL} from "./frame.js"; // RENDER ORIGIN: positions here are frame positions (origin.js), never float32 world positions
import {SHADOW_GLSL} from "./shadow.js";
import {LIGHTING_GLSL, LT_DECODE_GLSL} from "./lighting.js";
import {VARIETY_GLSL} from "./variety.js";
import {SEASON_ROW, INFO_GLSL, TILE_ARRAYS} from "./layers.js";
import {tileArrayGlsl} from "../textures/tilearrays.js"; // TILE ARRAYS: the block tiles are TILE_ARRAYS array textures
import {DETAIL_GLSL} from "./detail.js"; // SURFACE DETAIL: texel normals (textures/relief.js)
import {MATERIAL_GLSL, METAL_SSR_GLSL, METAL_DIFFUSE_KEEP, MIRROR_DIFFUSE_KEEP} from "./material.js"; // MATERIALS: per-texel metal and smoothness (textures/materials.js), kinds of metal (textures/metals.js)
import {METAL_ROW} from "../textures/metals.js";
import {WET_GLSL, WET_DARKEN_GLSL} from "../weather/wet.js";
import {WIND_GLSL} from "../wind/index.js";
import {RUSH_GLSL} from "../effects/rush.js"; // EFFECTS HOOK: rushing water and foam (falls, rings, foam from the flow data), see agents/.scratchpad/voxel2/changes2.md "effects"
import {PRINT_MASK_GLSL} from "../nature/footprints.js";
import {LAVA_FLOW_GLSL} from "./lavaflow.js"; // LAVA FLOW: shear-free flow-map crawl of lava tops and sides
import {glslSeaTable, DEPTH_LEVELS, MAX_DEPTH} from "../waters/seas.js"; // SEAS: the look of each kind of water (colours, visibility, swell), read from the water faces' `ed` byte x

/** Largest wind push in blocks at a sway amount of 1 (layers store amount / this). */
export const MAX_SWAY_BLOCKS = 0.25;
/** Leaves (the whole quad sways) bend this many times their sway amount: a crown leans as one piece when a gust rolls over it (the warped-noise motion pass sways the same way, warpnoise/index.js). */
export const LEAF_BEND = 2;
/** Soft block edges: how many texels deep the bevel band is, and how far the shading normal tilts in it (weight of the outward direction). */
const BEVEL_TEXELS = 1, BEVEL_TILT = 0.9;
/**
 * Glow (blocks that give light): only texels whose strongest colour channel is above EMIT_MASK_FROM glow (full at EMIT_MASK_TO), so flames, spots and veins glow and sticks, stems and stone do not; the glow is added on top of the lit block, so
 * shade, AO and face direction still shape it. Faces turned down glow EMIT_SIDE_SHARE as much, creases EMIT_AO_SHARE of the way toward their AO.
 * The glow depends on the angle to the eye: a core of EMIT_CORE of the colour where the face looks at you, rising to full colour plus EMIT_RIM_GAIN
 * of the saturated hue at grazing angles (EMIT_RIM_POWER sets how narrow the rim is). Toward the border of each block face the glow dims to EMIT_EDGE_DIM,
 * so a glowing block reads as a lit volume, not a flat colour. EMIT_GAIN is the overall strength. The strongest channel of a glowing texel is capped at EMIT_PEAK (hue kept), because the tone mapper bleaches anything far above 1 toward white:
 * flames stay orange at noon instead of washing out to pink.
 */
const EMIT_PEAK = 1.5, EMIT_SIDE_SHARE = 0.5, EMIT_AO_SHARE = 0.85, EMIT_CORE = 0.5, EMIT_RIM_GAIN = 1.0, EMIT_RIM_POWER = 2.0, EMIT_GAIN = 2.0, EMIT_EDGE_DIM = 0.5;
/** Lava: brightness of the face that looks at you, and how much brighter it gets at grazing angles. */
/** Water tops slope now (effects: corner heights in the mesher): how much of the surface's own horizontal normal tilts the shading normal. */
const SLOPE_TILT = 1.5;
const LAVA_CORE = 1.25, LAVA_RIM = 0.5;
/** Lava flow (effects; the crawl speed is in lavaflow.js): the crust: dark square plates
 * (cells per block, brightness left, share of cells that are crust) that ride the flow and break up the glow. */
const LAVA_CRUST_CELLS = 3.0, LAVA_CRUST_LEFT = 0.3, LAVA_CRUST_SHARE = 0.34;
/**
 * WATER KINDS (owner msg 340: "a lot of the water is really opaque looking ... like there's some chemical in it"). Water was one flat tint at one flat opacity
 * (about 0.5 to 0.97 whatever the depth). Now the surface is thin where the water is shallow and thick where it is deep, Beer-Lambert style: the share of what lies behind
 * that the water hides is 1 - exp(-WATER_VIS_K * thickness / visibility), so at the kind's visibility (a block count in waters/seas.js) 95 percent is hidden. The thickness is the
 * depth under the surface (a vertex value) along the ray in the water, which light bends toward the vertical on the way in (index of refraction WATER_IOR). The colour goes
 * from the kind's shallow colour to its deep colour by 1 - exp(-WATER_COLOUR_K * thickness / visibility) and the deep water is darker, down to WATER_DEEP_LIGHT of the light.
 * WATER_ALPHA_MIN keeps a clear shallow surface visible (its sheen and ripples show through the reflection); a camera under the surface sees the surface at UNDER_SURFACE_ALPHA, as before.
 */
const WATER_VIS_K = 3.0, WATER_COLOUR_K = 1.5, WATER_DEEP_LIGHT = 0.55, WATER_ALPHA_MIN = 0.14, WATER_IOR = 1.33, UNDER_SURFACE_ALPHA = 0.5;
/** Thickness assumed where a water face has no data (a flat sea mesh that no mesher made): blocks. */
const NO_DATA_DEPTH = 12.0;
/** The most sky a water surface reflects at a grazing view: still water is nearly a mirror, the sea keeps more of its own colour. */
const FRESNEL_STILL = 0.85, FRESNEL_SEA = 0.58;
/**
 * What water reflects where no sky reaches (a cave; also where a screen-space reflection finds nothing): the light around it times this grey
 * albedo, faded in as the sky light drops. The sky gradient was reflected there before (35 % of it in the darkest cave), so cave water turned
 * into a glowing blue sheet at grazing angles and wherever a reflection ran off the screen: it changed with every turn of the head.
 */
const CAVE_REFLECT = 0.25;
/**
 * Screen-space reflection on water tops (Fancy, Water reflections "Screen"): ray march steps, the first step and the growth per step in blocks (the ray
 * reaches about 110 blocks), how far behind the depth buffer a ray may pass and still count as a hit (blocks, plus the step), the nearest depth a ray may
 * reach (it stops behind the eye), and where the fade to the sky starts at the screen edge (share of the half screen; a reflection that runs off the
 * screen changes with every turn of the head, so it fades out instead). SSR_FRES_FROM: below this Fresnel weight the surface is nearly clear
 * (looking down into it, where the reflection is under 5 % of the colour), so no ray is marched there; the reflection is faded in up to twice that.
 */
const SSR_STEPS = 22, SSR_STEP_FIRST = 0.4, SSR_STEP_GROWTH = 1.2, SSR_THICKNESS = 1.2, SSR_NEAR_Z = 0.2, SSR_EDGE_FROM = 0.7, SSR_FRES_FROM = 0.05;
/**
 * Streaks on moving water (a lift of the water's own brightness, never white): the lift on slow and on fast water, the flow speed that
 * counts as fast (mesher units: 1 = the surface drops a block per block), and their speed in blocks per second plus per unit of flow speed.
 */
const STREAK_SLOW = 0.12, STREAK_FAST = 0.45, SPEED_FAST = 0.6, STREAK_DRIFT = 1.2, STREAK_DRIFT_GAIN = 4.0;
/** Foam colour: the share of white in its tint (the rest is the water's own hue), its albedo (lit like the ground by sun, moon, sky and lamps), and how much of the water a full cover hides. */
const FOAM_WHITE = 0.6, FOAM_ALBEDO = 0.75, FOAM_COVER = 0.75;
/** Share of the open sky's light (skyGradient straight up, times the sky light of the spot) that foam adds to the ground's light; 0 in a cave, dark at night. */
const FOAM_SKY = 0.8;
/** Foam pixels re-roll this often per second on calm water and in full white water; foam drifts with the flow by this many blocks per second per unit of flow speed. */
export const FOAM_RATE_CALM = 0.7, FOAM_RATE_BOIL = 9, FOAM_DRIFT = 3; // exported: the warped-noise motion pass moves water tops at FOAM_DRIFT (warpnoise/index.js)
/** Plunge and splash rings lift the water's brightness by this share; the streaks of a falling face move toward the foam colour by this share. */
const RING_GAIN = 0.35, FALL_STREAK_MIX = 0.8;
/**
 * Sun and moon highlight on water: a smooth lobe on the rippled normal (the ripples break it up like real water, with no white flecks painted
 * on), its sharpness on a pond and on the open sea, and its gain. Ripples fade out with the distance (from RIPPLE_FADE_FROM to RIPPLE_FADE_TO
 * blocks, down to RIPPLE_FAR of their size): ripples smaller than a pixel only alias into shimmer.
 */
const SUN_POWER_POND = 90.0, SUN_POWER_SEA = 45.0, SUN_GAIN = 4.0;
const RIPPLE_FADE_FROM = 24.0, RIPPLE_FADE_TO = 90.0, RIPPLE_FAR = 0.15;
/** Rain rings and splash rings (uFx) tilt a water top's normal by these shares of their own slope (weather/wet.js rainRings, effects/rush.js waterFx). */
const RAIN_WATER_SLOPE = 0.6, SPLASH_WATER_SLOPE = 0.5;
/** A footstep's ring tilts a puddle's mirror by this share of its slope (wetShine then scales it again by its own RING_SLOPE). */
const PUDDLE_RING_SLOPE = 0.5;
/**
 * Wet rock (`shiny` between WET_SHINE_FROM and WET_SHINE_TO): darkened by WET_DARKEN, plus a grazing sky sheen, a light highlight and a torch glisten.
 * Glass, ice and crystal (`shiny` above WET_SHINE_TO): ice and crystal sit below GLASS_SHINE_FROM and bend the
 * view behind them REFRACT_SHIFT (screen share per block of distance, by the face slope) plus REFRACT_WOBBLE (by the tile's own streaks), tinted ICE_TINT,
 * with at least ICE_MIN_COVER of their own colour kept on top; glass bends GLASS_REFRACT of that. ICE_RIM is the bright edge at grazing angles.
 */
const WET_SHINE_FROM = 0.2, WET_SHINE_TO = 0.5, GLASS_SHINE_FROM = 0.9, GLASS_REFRACT = 0.3;
const WET_DARKEN = 0.14, WET_SKY_GAIN = 0.35, WET_SPEC_POWER = 18.0, WET_SPEC_GAIN = 0.55, WET_TORCH_GAIN = 0.45;
const ICE_TINT_RGB = [0.78, 0.9, 1.0], ICE_RIM_RGB = [0.7, 0.9, 1.0];
const REFRACT_SHIFT = 0.09, REFRACT_WOBBLE = 0.05, ICE_MIN_COVER = 0.3, ICE_RIM_POWER = 2.5, ICE_RIM_GAIN = 0.5;
/** Share of the leaf pixels on an outer leaf edge that are dropped, and of the other leaf pixels facing open sky: ragged, see-through crowns. */
const LEAF_EDGE_DROP = 0.4, LEAF_SKY_DROP = 0.05;
/** SEASON CLOCK: how fast a pixel's colour follows how green it is (a pixel whose green leads red and blue by 1 / this is fully green; baked autumn leaves are not green and stay as they are). */
const LEAF_GREEN_GAIN = 6.0;
/**
 * PLANTS FROM ABOVE (items 2.3.3, owner: "Sometimes the plants have X's on the top of them"). Every floor plant's two crossed planes are
 * turned about the middle of its cell by a hash of the cell (0 to 90 degrees: the cross repeats every quarter turn) and moved up to
 * PLANT_NUDGE blocks, so a meadow seen from above is no longer a grid of identical X shapes. A plant plane seen nearly edge-on (from
 * above, |normal . view| under PLANT_HIDE) is cut away, and between PLANT_HIDE and PLANT_HIDE + PLANT_FADE it thins out in a
 * screen-door pattern: the squashed slivers that drew the X are gone. From the side one of the two planes always faces you (|cos| of
 * at least 0.7), so a plant never vanishes there. Costs a hash in the vertex shader and a dot product per plant pixel; no geometry.
 */
const PLANT_NUDGE = 0.1, PLANT_HIDE = 0.18, PLANT_FADE = 0.3;

export const CHUNK_VERT = `
in vec3 uvw; in vec4 lt; in vec4 ed;
in vec4 own; // OWN FRAME: (x, y, z, 0) the cell-space position of an assembly's vertex; absent (w = 1) on world chunks (assembly/meshing.js)
out vec4 vOwn;
uniform float uTime;
uniform vec2 uWindDir;
${FRAME_GLSL}
${PHASE_GLSL}
${WIND_GLSL}
${INFO_GLSL}
out vec3 vUvw; out vec4 vLt; out vec3 vWorld; out vec3 vRest; out float vDist; out vec4 vEd;
out vec3 vBlk; // red, green, blue block light levels 0..1 (decodeLt)
${LT_DECODE_GLSL}
out vec3 vRel; // the position from the camera: small numbers, so its screen derivatives stay exact far from the origin (see the normal below)
const float MAX_SWAY = ${MAX_SWAY_BLOCKS.toFixed(3)};
void main() {
  vUvw = uvw; vEd = ed; vOwn = own;
  decodeLt(lt, vLt, vBlk);
  vec4 wp = vec4(frameFromView((modelViewMatrix * vec4(position, 1.0)).xyz), 1.0); // the frame position: exact far from the origin (the view-space position is camera-relative, built in float64)
  // PLANTS FROM ABOVE: a floor plant's planes turned and nudged by a hash of the cell (see PLANT_NUDGE)
  vec4 pinfo = infoAt(uvw.z, 0);
  if (pinfo.r > 0.0 && pinfo.g > 0.75) {
    // in an assembly the cell, the turn and the nudge belong to the block, not to where the island is: they are worked out in its own cells (own) and carried over by its rotation,
    // so a plant keeps its look while the island sways (from the world position every sway step re-hashed it: plants spun and jumped)
    bool inOwn = own.w < 0.5;
    vec2 at = inOwn ? own.xz : wp.xz;
    vec2 cell = floor(at), mid = cell + 0.5;
    uvec2 q = uvec2(ivec2(cell) + (inOwn ? ivec2(0) : originCells(1.0).xz)); // the world's cell, not the frame's: the same plant turns after the origin moves
    uint k = q.x * 0x8da6b343u ^ q.y * 0xd8163841u;
    k = (k ^ (k >> 16)) * 0x7feb352du; k = (k ^ (k >> 15)) * 0x846ca68bu; k ^= k >> 16; // integer hash: steady at any distance, unlike sin()
    vec2 h = vec2(float(k & 0xffffu), float(k >> 16)) / 65535.0;
    float a = h.x * 1.5707963, ca = cos(a), sa = sin(a);
    vec2 d = at - mid, moved = mid + vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y) + (h.yx - 0.5) * ${(2 * PLANT_NUDGE).toFixed(2)};
    if (inOwn) wp.xyz += mat3(modelMatrix) * vec3(moved.x - at.x, 0.0, moved.y - at.y); else wp.xz = moved;
  }
  vRest = wp.xyz; // before the wind: the shadow map is drawn without sway, so shadows are looked up here
#if Q >= 1
  vec4 info = infoAt(uvw.z, 0);
  if (info.r > 0.0) {
    // info.r: sway amount, info.g: 1 = only the top moves (floor plants), 0.5 = only the bottom moves (hanging), 0 = the whole quad
    float weight = info.g > 0.75 ? 1.0 - uvw.y : (info.g > 0.25 ? uvw.y : ${LEAF_BEND.toFixed(1)});
    wp.xyz += windSway(wp.xyz) * (info.r * MAX_SWAY * weight); // the gust field: a lean downwind, gusts rolling over, a slow flutter (wind/index.js)
  }
#endif
  vWorld = wp.xyz;
  vRel = wp.xyz - uCamLocal; // the position from the camera, small numbers
  vec4 mv = vec4(mat3(viewMatrix) * vRel, 1.0);
  vDist = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

export const CHUNK_FRAG = `
precision highp float; precision highp sampler2DArray; precision highp sampler2D; precision highp sampler2DShadow;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
${tileArrayGlsl(TILE_ARRAYS, "uTiles", "tileTexel")}
#if SURFACE_DETAIL
${tileArrayGlsl(TILE_ARRAYS, "uReliefTiles", "reliefTexel")}
#endif
${INFO_GLSL}
uniform float uTime, uWaterLayer, uLavaLayer, uAlphaTest, uWaterY;
uniform vec4 uSeasonLook; // SEASON CLOCK: rgb multiplier of green deciduous leaves, share of their pixels fallen (seasonclock.js)
uniform float uWaterDebug; // tests (render.js): 0 normal; 1 no foam, streaks or rings; 2 paints water: still tops red, moving tops green, sides blue, all else black
uniform vec2 uWindDir;
in vec3 vUvw; in vec4 vLt; in vec3 vWorld; in vec3 vRest; in float vDist; in vec4 vEd; in vec4 vOwn;
/** OWN FRAME: where the fragment is in the frame its block belongs to: the assembly's own cells (so a block's variant, turn and sparkle do not change while the assembly moves), the world otherwise. */
vec3 ownPos() { return vOwn.w < 0.5 ? vOwn.xyz : vWorld; }
in vec3 vBlk;
in vec3 vRel;
${FRAME_GLSL}
${PHASE_GLSL}
${NOISE_GLSL}
${SKY_GLSL}
${LIGHTING_GLSL}
${VARIETY_GLSL}
${LAVA_FLOW_GLSL}
${MATERIAL_GLSL}
#if SURFACE_DETAIL
${DETAIL_GLSL}
#endif
${WET_GLSL}
${WET_DARKEN_GLSL}
${RUSH_GLSL}
${PRINT_MASK_GLSL}
#if SHADOWS > 0
${SHADOW_GLSL}
#endif
#if SSR
uniform sampler2D uSceneCol;
uniform mat4 uProj;
uniform vec2 uRes;
uniform float uSsrOn;

/** Screen-space fade: 1 inside the screen, 0 at its edge, from SSR_EDGE_FROM of the half screen. */
float screenEdgeFade(vec2 uv) {
  vec2 e = abs(uv - 0.5) * 2.0;
  return 1.0 - smoothstep(${SSR_EDGE_FROM.toFixed(2)}, 1.0, max(e.x, e.y));
}

/**
 * What a ray from a water point sees in the opaque scene (the copy of the frame without water and glass): the colour of the first pixel the ray
 * passes behind, else, where the ray's direction points at sky that is on screen, that sky pixel (clouds, the sun). rgb is the colour, a how far
 * to trust it (0: nothing found or off the screen, use the sky gradient). The alpha of the copy is the linear depth (SKY_DEPTH for sky).
 */
vec4 sceneReflection(vec3 origin, vec3 dir) {
  vec3 p = origin;
  float stepLen = ${SSR_STEP_FIRST.toFixed(2)};
  for (int i = 0; i < ${SSR_STEPS}; i++) {
    p += dir * stepLen;
    stepLen *= ${SSR_STEP_GROWTH.toFixed(2)};
    vec4 vp = vec4(viewFromFrame(p), 1.0);
    if (vp.z > -${SSR_NEAR_Z.toFixed(2)}) break;
    vec4 cp = uProj * vp;
    vec2 ruv = cp.xy / cp.w * 0.5 + 0.5;
    if (any(lessThan(ruv, vec2(0.0))) || any(greaterThan(ruv, vec2(1.0)))) break;
    vec4 sc = texture(uSceneCol, ruv);
    if (-vp.z > sc.a && -vp.z - sc.a < ${SSR_THICKNESS.toFixed(2)} + stepLen) return vec4(sc.rgb, screenEdgeFade(ruv));
  }
  vec4 cd = uProj * vec4(mat3(viewMatrix) * dir, 0.0); // the direction as a point at infinity
  if (cd.w <= 0.0) return vec4(0.0);
  vec2 duv = cd.xy / cd.w * 0.5 + 0.5;
  float fade = screenEdgeFade(duv);
  if (fade <= 0.0) return vec4(0.0);
  vec4 sky = texture(uSceneCol, duv);
  return sky.a >= ${(SKY_DEPTH * 0.99).toFixed(1)} ? vec4(sky.rgb, fade) : vec4(0.0);
}
${METAL_SSR_GLSL}
#endif

// WATER KINDS (waters/seas.js): a water face's ed.x is kind * ${DEPTH_LEVELS} + depth code (0..${DEPTH_LEVELS - 1}); SEA_DEEP and SEA_SHALLOW = tile colour multipliers, SEA_OPT = (visibility in blocks, wave gain, swell)
${glslSeaTable()}

const vec3 ICE_TINT = vec3(${ICE_TINT_RGB.join(", ")});
const vec3 ICE_RIM = vec3(${ICE_RIM_RGB.join(", ")});

/** Net of bright lines that drifts over floors under water, snapped to a 1/12 block grid. SEMANTIC BINDING: wave-phase-terms */
float caustic(vec3 p, float t) {
  // p is a frame position: the phases of the origin part come from uPhase (shaders/phases.js), so the net does not jump when the origin moves
  vec2 q = floor(p.xz * 12.0) / 12.0 * 1.3;
  float a = sin(q.x * 2.1 + sin(q.y * 1.7 + t * 0.9 + uPhase[PH_CAUSTIC_A_IN]) * 1.6 + t * 0.6 + uPhase[PH_CAUSTIC_A]);
  float b = sin(q.y * 2.3 + sin(q.x * 1.9 - t * 0.7 + uPhase[PH_CAUSTIC_B_IN]) * 1.6 - t * 0.5 + uPhase[PH_CAUSTIC_B]);
  return smoothstep(0.84, 1.0, 1.0 - abs(a * b));
}

/** SEMANTIC BINDING: wave-phase-terms (the wave vectors K_<name> and the phases uPhase[PH_<name>] come from shaders/phases.js) */
/**
 * Slope of the water surface at a point snapped to a 1/16 block grid (one pixel of the water tile).
 * Still water gets a faint ripple; sea water (sea 0..1) adds swell running with the wind, bigger away from the shore (shoreD in blocks);
 * wave is the sea's own gain on that swell (SEA_WAVE: 0.4 a flat lagoon, 1.7 a grey rolling sea).
 */
vec2 waterSlope(vec2 p, float t, float sea, float shoreD, float wave, float po) {
  // po: 1 when p is a frame position (the phases of the origin part, uPhase, are added), 0 in an assembly's own space (shaders/phases.js)
  vec2 g = vec2(cos(dot(K_WAVE_0, p) + t * 1.3 + po * uPhase[PH_WAVE_0]) * 0.5 + cos(dot(K_WAVE_1, p) + t * 2.1 + po * uPhase[PH_WAVE_1]) * 0.3 + cos(dot(K_WAVE_2, p) + t * 2.9 + po * uPhase[PH_WAVE_2]) * 0.15,
                cos(dot(K_WAVE_3, p) - t * 1.1 + po * uPhase[PH_WAVE_3]) * 0.5 + cos(dot(K_WAVE_4, p) + t * 1.7 + po * uPhase[PH_WAVE_4]) * 0.3 + cos(dot(K_WAVE_5, p) - t * 2.5 + po * uPhase[PH_WAVE_5]) * 0.15);
  float swell = sea * (0.5 + 0.5 * smoothstep(1.0, 10.0, shoreD));
  float phLocal = dot(p, uWindDir) * 0.9 - t * 1.6, ph = phLocal + po * uPhase[PH_SWELL];
  vec2 along = uWindDir * (cos(ph) * 0.9 + cos(phLocal * 2.3 + p.y * 0.5 + po * uPhase[PH_SWELL_2] - t * 0.8) * 0.4);
  return mix(g * 0.22, g + along * 1.6 * wave, swell);
}

/**
 * The outer-edge band of a solid block face: 1 for each side (-u, +u, -v, +v of the face) whose outermost texel row this pixel is in.
 * \`outward\` is the world direction pointing out of the block over those sides.
 */
vec4 edgeBand(vec3 N, out vec3 outward) {
  vec3 a = abs(N);
  int axis = a.x > a.y ? (a.x > a.z ? 0 : 2) : (a.y > a.z ? 1 : 2);
  vec3 uDir = axis == 0 ? vec3(0.0, 1.0, 0.0) : axis == 1 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
  vec3 vDir = axis == 0 ? vec3(0.0, 0.0, 1.0) : axis == 1 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec4 band = step(floor(vEd * 16.0), vec4(${(BEVEL_TEXELS - 1).toFixed(1)}));
  outward = -uDir * band.x + uDir * band.y - vDir * band.z + vDir * band.w;
  return band;
}

void main() {
  float layer = floor(vUvw.z + 0.5);
  vec2 uv = vUvw.xy;
  bool water = abs(layer - uWaterLayer) < 0.5;
  bool lava = abs(layer - uLavaLayer) < 0.5;
  if (water) uv += vec2(sin(uTime * 0.7 + uv.y * 6.0) * 0.03 + uTime * 0.03, uTime * 0.05);
  // LAVA FLOW (shaders/lavaflow.js): a top carries its downhill flow in vEd.zw (the mesher, from the level steps), a side runs down. The tile is slid
  // by a flow that resets every LAVA_PERIOD seconds, two copies half a period apart cross-faded, so the shear of a changing flow never grows.
  vec2 uvDx = dFdx(vUvw.xy), uvDy = dFdy(vUvw.xy); // from the unshifted coordinates, in uniform control flow, for the second copy below
  vec2 lavaFlow = vec2(0.0), uvB = uv; float blendB = 0.0, phaseA = 0.0, phaseB = 0.0;
  if (lava) {
    lavaFlow = lavaFlowOf(vEd.z < 255.0 ? (vec2(vEd.z, vEd.w) - 128.0) / 127.0 : vec2(0.0), vLt.w);
    phaseA = fract(uTime / LAVA_PERIOD); phaseB = fract(phaseA + 0.5); blendB = abs(2.0 * phaseA - 1.0);
    uv += vec2(uTime * 0.012, sin(uTime * 0.4) * 0.02 + uTime * 0.02); // the same slow wobble everywhere: no pixel moves differently from its neighbour
    uvB = uv + lavaPhaseOffset(lavaFlow, phaseB);
    uv += lavaPhaseOffset(lavaFlow, phaseA);
  }
  vec4 info = infoAt(layer, 0);
  vec2 relief; // SURFACE DETAIL: slope along u and along v of this texel (zero with the define off)
  vec4 tex = tileSample(uv, layer, relief);
  if (lava) tex = mix(tex, tileTexelGrad(vec3(uvB, layer), uvDx, uvDy), blendB);
  // MATERIALS: a tile layer flagged in the layer info (shine below WET_SHINE_FROM, shaders/layers.js) carries each texel's metal and smoothness in its alpha (textures/materials.js packMaterial); the rest are matt
  bool hasMaterial = info.a > 0.0 && info.a < ${WET_SHINE_FROM.toFixed(2)};
  vec2 material = vec2(0.0); // (metal, smooth)
  if (hasMaterial && tex.a > 0.0) { material = unpackMaterial(tex.a); tex.a = 1.0; } // a cut-out hole keeps alpha 0
  if (tex.a < uAlphaTest) discard;
  if (info.b <= 0.0 && !water && !lava) tex.rgb = albedoCeiling(tex.rgb); // sunlit white surfaces keep their texture instead of clipping
  bool sways = info.r > 0.0;
  bool leaf = sways && info.g < 0.25;
  bool plant = sways && !leaf;
  vec3 V = -vRel / max(vDist, 0.0001); // toward the camera
  float s = vLt.x;
  vec3 blkRgb = blockCurve(vBlk);
  float sky = pow(s, 2.0), blk = max(blkRgb.r, max(blkRgb.g, blkRgb.b));
  float occ = water ? 0.0 : vLt.z;
  float ao = 1.0 - 0.78 * occ * (0.55 + 0.45 * occ);
  float alpha = tex.a;
  vec3 col;
  float gate = smoothstep(0.2, 0.55, s);

  // geometric normal from derivatives; plants are lit like the ground they stand on. From vRel, not vWorld: 90 km out (the real-size
  // mountain) a float holds a world position to 1/128 block, close faces move less than that between two pixels, and the normal of
  // vWorld's derivatives broke into black and white speckles that changed with every turn
  vec3 Ng = normalize(cross(dFdx(vRel), dFdy(vRel)));
  // water faces are told apart by the mesher's face shade (tops 1, sides 0.8 and 0.9, bottoms 0.5), not by this screen-space normal: with
  // the eye at the surface the top is seen edge-on, dFdx and dFdy are almost parallel and the normal is noise in 2 x 2 pixel blocks (it
  // used to turn whole stretches of a top into falling-water speckles). A top never tilts below 0.7, so a lower value is that noise.
  bool waterTop = water && vLt.w > 0.95;
  if (waterTop && Ng.y < 0.6) Ng = vec3(0.0, 1.0, 0.0);
  // PLANTS FROM ABOVE: a plant plane seen nearly edge-on is cut away, thinning out in a screen-door pattern (see PLANT_HIDE)
  if (plant && abs(dot(Ng, V)) < ${PLANT_HIDE.toFixed(2)} + ${PLANT_FADE.toFixed(2)} * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
  if (inPrintHole(vWorld, Ng)) discard; // FOOTPRINTS: the top face is cut away inside a print; nature/footprints.js draws the hole below it
  vec3 N = plant ? normalize(mix(Ng, vec3(0.0, 1.0, 0.0), 0.65)) : Ng;
  // METAL KINDS (textures/metals.js): brushed streaks, scratches and rust, verdigris, tarnish or paint chips from noise seeded by the wall and the block
  float mirror = 0.0; // how well this texel mirrors its surroundings
  if (hasMaterial && material.x > 0.0) {
    vec4 mk = infoAt(layer, ${METAL_ROW});
    if (mk.r + mk.g + mk.b + mk.a > 0.0) {
      vec3 an = abs(Ng);
      int axis = an.x > an.y && an.x > an.z ? 0 : (an.y > an.z ? 1 : 2);
      vec3 own = ownPos();
      float along = axis == 0 ? own.x : (axis == 1 ? own.y : own.z);
      int alongCell = int(floor(along)) + (vOwn.w < 0.5 ? 0 : originCells(1.0)[axis]); // the world's cell along the normal
      float plane = float(pcgHash(uint(axis) * 977u + uint(alongCell + 65536)) & 1023u);
      float block = float(cellHash(faceCell(Ng), axis) & 1023u) / 1023.0;
      mirror = metalFinish(tex.rgb, material, mk, mod(vUvw.xy, 256.0) * 16.0, fract(vUvw.xy), plane, block);
    }
  }
  vec2 pg = floor(ownPos().xz * 16.0) / 16.0; // water's pixel grid: in an assembly it sways with the island (ownPos)
  // WEATHER: wet ground (weather/wet.js): dampness and puddles on surfaces open to the sky
  vec2 wetM = vec2(0.0);
  if (uWetness.x + uWetness.y > 0.002 && !water && !lava && !plant && !leaf) { wetM = wetMasks(ownPos(), Ng, s); tex.rgb = wetDarken(tex.rgb, wetM); }

  // water body data from the mesher: sea 0 (still pond, trough) .. 1 (open sea), shore distance in blocks, flow (direction times speed,
  // 1 = the surface drops a block per block; water spreading on flat ground is about 0.11)
  float sea = 0.0, shoreD = 64.0, wave = 1.0, waterA = 0.5; vec2 flow = vec2(0.0);
  vec4 ringFx = vec4(0.0); // (foam, ring, slope x, slope z) of the splash rings on a water top (effects/rush.js waterFx)
  if (water) {
    // the kind and the depth code from the one byte (+ 0.01: interpolated equal values can land a hair under the integer)
    bool hasKind = vEd.x < 255.0;
    float seaStyle = hasKind ? floor(vEd.x / ${DEPTH_LEVELS}.0 + 0.01) : 0.0;
    vec3 seaOpt = SEA_OPT[int(seaStyle)].xyz;
    sea = hasKind ? seaOpt.z : 1.0; wave = seaOpt.y;
    float depthCode = hasKind ? clamp(vEd.x - seaStyle * ${DEPTH_LEVELS}.0, 0.0, ${DEPTH_LEVELS - 1}.0) : 0.0;
    float depth = hasKind ? ${MAX_DEPTH.toFixed(1)} * pow(depthCode / ${(DEPTH_LEVELS - 1).toFixed(1)}, 2.0) : ${NO_DATA_DEPTH.toFixed(1)};
    // a top is seen through its depth along the ray bent toward the vertical by the water; a side (a sheet of falling water, a cut wall) through about its own depth
    float cosG = clamp(abs(V.y), 0.0, 1.0);
    float thick = depth * (waterTop ? inversesqrt(1.0 - (1.0 - cosG * cosG) / ${(WATER_IOR * WATER_IOR).toFixed(4)}) : 1.0);
    float hidden = 1.0 - exp(-${WATER_VIS_K.toFixed(1)} * thick / seaOpt.x), deepMix = 1.0 - exp(-${WATER_COLOUR_K.toFixed(1)} * thick / seaOpt.x);
    waterA = uUnder > 0.5 ? ${UNDER_SURFACE_ALPHA.toFixed(2)} : ${WATER_ALPHA_MIN.toFixed(2)} + (1.0 - ${WATER_ALPHA_MIN.toFixed(2)}) * hidden;
    int kindIx = int(seaStyle);
    tex.rgb *= mix(SEA_SHALLOW[kindIx], SEA_DEEP[kindIx], deepMix) * mix(1.0, ${WATER_DEEP_LIGHT.toFixed(2)}, deepMix);
    shoreD = vEd.y < 255.0 ? vEd.y * 0.25 : 64.0;
    flow = vEd.z < 255.0 ? (vec2(vEd.z, vEd.w) - 128.0) / 127.0 : vec2(0.0);
    if (waterTop) {
      vec2 g = waterSlope(pg, uTime, sea, shoreD, wave, vOwn.w < 0.5 ? 0.0 : 1.0) * mix(1.0, ${RIPPLE_FAR.toFixed(2)}, smoothstep(${RIPPLE_FADE_FROM.toFixed(1)}, ${RIPPLE_FADE_TO.toFixed(1)}, vDist));
      vec2 tilt = g * -0.1;
#if Q > 0
      // rings of splashes, wakes and plunge pools, and raindrops under an open sky, tilt the surface: a moving normal map
      ringFx = waterFx(vWorld, uTime) * (abs(uWaterDebug - 1.0) < 0.5 ? 0.0 : 1.0);
      vec2 drops = s > 0.55 ? rainRings(pg, uTime) * smoothstep(0.55, 0.9, s) : vec2(0.0); // under a roof there is no rain: no rings (and no cost)
      ringFx.y = max(ringFx.y, length(drops)); // the same lift of the water's own colour as a splash ring
      tilt -= ringFx.zw * ${SPLASH_WATER_SLOPE.toFixed(2)} + drops * ${RAIN_WATER_SLOPE.toFixed(2)};
#endif
      N = normalize(vec3(tilt.x + Ng.x * ${SLOPE_TILT.toFixed(2)}, 1.0, tilt.y + Ng.z * ${SLOPE_TILT.toFixed(2)}));
    }
  }

  // soft block edges and ragged leaf crowns share the outer-edge band
  float bevel = 0.0; vec3 outward = vec3(0.0); vec4 band = vec4(0.0);
  if (!water && !plant) { band = edgeBand(Ng, outward); bevel = min(dot(band, vec4(1.0)), 1.0); }
  if (leaf) {
    // SEASON CLOCK: the leaves of a deciduous tree (row ${SEASON_ROW} of the layer info) lose pixels and turn colour as far as they are green
    float turning = infoAt(layer, ${SEASON_ROW}).r;
    if (turning > 0.0) {
      if (hash21(floor(uv * 16.0) + layer * 5.3 + 17.0) < uSeasonLook.w) discard;
      float green = clamp((tex.g - max(tex.r, tex.b)) * ${LEAF_GREEN_GAIN.toFixed(1)}, 0.0, 1.0);
      tex.rgb = mix(tex.rgb, min(tex.rgb * uSeasonLook.rgb, vec3(1.0)), green);
    }
    // outer leaf pixels drop out so the crown is not a solid box; the pattern is fixed to the pixel grid
    float h = hash21(floor(uv * 16.0) + layer * 3.1);
    if (bevel > 0.0 && h < ${LEAF_EDGE_DROP.toFixed(2)}) discard;
    if (h > 0.5 && h < 0.5 + ${LEAF_SKY_DROP.toFixed(2)} * smoothstep(0.7, 1.0, s)) discard;
    bevel = 0.0;
  }
#if SOFT_EDGES
  vec3 Nb = bevel > 0.0 ? normalize(N + outward * ${BEVEL_TILT.toFixed(2)}) : N;
#else
  vec3 Nb = N;
  bevel = 0.0;
#endif
  // SURFACE DETAIL: the texel's own normal for shading (rock, ground, wood, brick, metal: not plants, water, glass or glowing tiles); Nw is the same tilt on the face normal, for sheen
  vec3 Nw = N; float detailGate = 1.0; bool detailOn = false;
#if SURFACE_DETAIL
  detailOn = !water && !lava && !plant && !leaf && info.b <= 0.0 && info.a <= ${WET_SHINE_TO.toFixed(2)};
  vec3 tilt = detailTilt(Ng, uv, relief);
  if (detailOn) { Nb = normalize(Nb + tilt); Nw = normalize(N + tilt); detailGate = detailFacing(Ng, uLightDir); }
#endif

  // direct light (sun by day, moon at night): lambert (wrapped for plants), shadow map, skylight gate
  float ndl = dot(Nb, uLightDir) * detailGate;
  float sunTerm = plant ? clamp((ndl + 0.45) / 1.45, 0.0, 1.0) : clamp(ndl, 0.0, 1.0);
  float lightOn = step(0.02, uLightColor.r + uLightColor.g + uLightColor.b);
  float shadow = 1.0, shadowBack = 1.0;
#if SHADOWS > 0
  if (gate > 0.0 && lightOn > 0.0) {
    vec3 Ns = water ? vec3(0.0, 1.0, 0.0) : Ng;
    float ndg = dot(Ng, uLightDir);
    // leaves are lit from behind too: ask the shadow map about the side of the leaf that faces the light
    if (sunTerm > 0.0 || (leaf && ndg < 0.0)) shadow = sunShadow(vRest, ndg < 0.0 && leaf ? -Ns : Ns, abs(ndg), 1.0);
  }
#endif
  float vis = gate * shadow;
  vec3 direct = uLightColor * sunTerm * vis * mix(1.0, ao, 0.4);
  if (leaf) {
    // back-lit leaves: light through the leaf, warm and green
    float back = clamp(-dot(Ng, uLightDir), 0.0, 1.0);
    direct += uLightColor * vec3(1.15, 1.35, 0.45) * back * vis * 0.75;
  }
  // sky and ground ambient, red, green and blue block light, dynamic lights and the light volume (shaders/lighting.js; LIGHT-VOLUME HOOK there)
  vec3 light = ambientLight(vWorld, N, Nb, sky, blkRgb, ao) + direct;
  float bl = blk; // the wet-rock glisten below reads the block light
  light = ambientFloor(light) * uBrightness;
  col = tex.rgb * light * (1.0 - (1.0 - mix(${METAL_DIFFUSE_KEEP.toFixed(2)}, ${MIRROR_DIFFUSE_KEEP.toFixed(2)}, mirror * mirror)) * material.x); // a metal keeps only part of its diffuse light, it shows what it reflects
  float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
  if (info.b > 0.0) {
    float facingE = clamp(dot(Nb, V), 0.0, 1.0), rimE = pow(1.0 - facingE, ${EMIT_RIM_POWER.toFixed(1)});
    float maskE = smoothstep(${EMIT_MASK_FROM.toFixed(2)}, ${EMIT_MASK_TO.toFixed(2)}, max(tex.r, max(tex.g, tex.b)));
    vec2 inFace = abs(fract(vUvw.xy) - 0.5) * 2.0;
    float shapeE = mix(${EMIT_SIDE_SHARE.toFixed(2)}, 1.0, Nb.y * 0.5 + 0.5) * mix(1.0, ao, ${EMIT_AO_SHARE.toFixed(2)}) * mix(1.0, ${EMIT_EDGE_DIM.toFixed(2)}, smoothstep(0.55, 1.0, max(inFace.x, inFace.y)));
    vec3 pureE = tex.rgb / max(max(tex.r, max(tex.g, tex.b)), 0.05); // the same hue at full brightness
    col += (tex.rgb * mix(${EMIT_CORE.toFixed(2)}, 1.0, rimE) + pureE * rimE * ${EMIT_RIM_GAIN.toFixed(2)}) * info.b * maskE * shapeE * ${EMIT_GAIN.toFixed(2)};
    col *= mix(1.0, min(1.0, ${EMIT_PEAK.toFixed(2)} / max(max(col.r, max(col.g, col.b)), 0.0001)), maskE);
  }
  if (wetM.x + wetM.y > 0.002) {
    vec2 stepRings = vec2(0.0); // footsteps and splashes make rings in a puddle, from the same ripple array as water tops (effects/ripples.js)
#if Q > 0
    if (wetM.y > 0.0) stepRings = waterFx(vWorld, uTime).zw * ${PUDDLE_RING_SLOPE.toFixed(2)};
#endif
    col = wetShine(col, wetM, Nb, V, ownPos(), s, vis, stepRings);
  }
  // the bevel tilts the shading normal only: its catch light is the material highlight below, so matt blocks (hay, wood, stone, grass) never glint at an edge
  // MATERIALS: sun highlight and sky reflection of metal flecks and polished texels, on the shading normal (the texel's own slope with surface detail, the bevel's tilt at an edge)
#if REFL > 0
  if (hasMaterial && material.x + material.y > 0.0) {
    vec4 screen = vec4(0.0); // tier 2 (Reflections: Screen-space): what the last frame shows in the reflected direction
#if SSR
    if (wantsScreenReflection(material, mirror)) screen = metalReflection(vWorld, reflect(-V, Nb), 1.0 - material.y);
#endif
    col += materialSpecular(material, tex.rgb, Nb, V, uLightDir, uLightColor, vis, sky, mirror, screen);
  }
#endif

  // BLEND ORDER (glassUnder): bent glass blends over what is already drawn (far panes, water) instead of covering it, see the end of main
  bool glassBent = false; float glassCover = 1.0; vec3 glassUnder = vec3(0.0);
#if Q == 0
  if (water) alpha = waterA;
#else
  if (water) {
    bool side = !waterTop;
    float cosT = clamp(dot(N, V), 0.0, 1.0);
    // still water is a better mirror than choppy sea
    float fres = min(0.03 + 0.97 * pow(1.0 - cosT, mix(4.0, 5.0, sea)), mix(${FRESNEL_STILL.toFixed(2)}, ${FRESNEL_SEA.toFixed(2)}, sea)); // capped so the sea keeps its own colour at a grazing view
    vec3 Rm = reflect(-V, N), R = vec3(Rm.x, abs(Rm.y), Rm.z); // R: the reflected ray turned up, the sky gradient is looked up with it; Rm, the true mirror ray, for the screen-space march
    vec3 refl = skyGradient(R) * sky + light * ${CAVE_REFLECT.toFixed(2)} * (1.0 - sky); // see CAVE_REFLECT
    float reflW = 0.0; // how much of this pixel's reflection came from the scene (0: the sky gradient only)
#if SSR
    // Fancy: the shore, trees, clouds and sun seen in the water top. Where the ray finds nothing the sky gradient above stays. The copy holds the scene without
    // water, so this only picks the colour of the reflection: the surface stays translucent in every frame (owner msg 214: opaque flashes)
    if (uUnder < 0.5 && uSsrOn > 0.5 && waterTop && fres > ${SSR_FRES_FROM.toFixed(2)}) {
      vec4 seen = sceneReflection(vWorld, Rm);
      reflW = seen.a * smoothstep(${SSR_FRES_FROM.toFixed(2)}, ${(SSR_FRES_FROM * 2).toFixed(2)}, fres);
      refl = mix(refl, seen.rgb, reflW);
    }
#endif
    float fxOn = abs(uWaterDebug - 1.0) < 0.5 ? 0.0 : 1.0; // test view 1: no foam, streaks or rings
    float speed = length(flow);
    // moving water: streaks of brighter water slide along the flow, brighter and quicker the faster it runs (a lift of the water's own colour, never white)
    float streak = 0.0;
    if (speed > 0.0 && !side) {
      vec2 fdir = flow / speed;
      float along = dot(pg, fdir) - uTime * (${STREAK_DRIFT.toFixed(2)} + ${STREAK_DRIFT_GAIN.toFixed(2)} * speed), across = dot(pg, vec2(-fdir.y, fdir.x));
      streak = step(0.72, hash21(vec2(floor(along * 3.0), floor(across * 16.0)))) * mix(${STREAK_SLOW.toFixed(2)}, ${STREAK_FAST.toFixed(2)}, smoothstep(0.05, ${SPEED_FAST.toFixed(2)}, speed)) * fxOn;
    }
    // EFFECTS HOOK: falling water (the mesher stores the fall in vEd: length, falling cells above) streaks and whitens fast
    vec3 rush = vec3(0.0);
    bool fall = uRush > 0.5 && side && vEd.y < 254.5;
    if (fall) rush = fallWater(vWorld, dot(vWorld.xz, vec2(abs(Ng.z), abs(Ng.x))), vEd.z, vEd.y, uTime) * fxOn;
    // foam is a matte surface lit like the ground (sun, moon, sky, lamps): tinted by the water, dim at night and in caves
    // (plus the open sky above it, which the ground's ambient term undercounts for a bright froth: in the shade of a cliff foam must not read darker than the water)
    vec3 foamCol = mix(tex.rgb / max(max(tex.r, max(tex.g, tex.b)), 0.05), vec3(1.0), ${FOAM_WHITE.toFixed(2)}) * ${FOAM_ALBEDO.toFixed(2)} * (light + skyGradient(vec3(0.0, 1.0, 0.0)) * sky * ${FOAM_SKY.toFixed(2)});
    // one path, the same for every graphics level above Fast and for every camera: the water colour mixed toward the reflection (the sky, in a cave the light
    // around, on Fancy the scene above) by the fresnel term, drawn translucent. No screen-space refraction: it replaced the colour by the copy of the frame, and
    // any frame where the copy, the camera medium or the pass order disagreed made the whole surface opaque (owner msg 214). A reflection only picks a colour.
    vec3 body = col;
    col = mix(body, refl, fres * 0.9);
    alpha = clamp(waterA + fres * 0.5, 0.0, 0.97);
    if (reflW > 0.0) {
      // a mirror covers the surface by its Fresnel share, whatever lies under it (blending a mirror in at the water's own coverage halved it and showed the bed through)
      float mirror = fres * 0.9, cover = waterA, alphaM = mirror + (1.0 - mirror) * cover;
      col = mix(col, (mirror * refl + (1.0 - mirror) * cover * body) / alphaM, reflW);
      alpha = mix(alpha, alphaM, reflW);
    }
    // sun and moon highlight: a smooth lobe on the rippled normal (R comes from N), so the ripples break it up and move it; nothing is painted on
    float spec = pow(max(dot(R, uLightDir), 0.0), mix(${SUN_POWER_POND.toFixed(1)}, ${SUN_POWER_SEA.toFixed(1)}, sea)) * vis;
    col += uLightColor * spec * ${SUN_GAIN.toFixed(2)};
    col += col * streak;
    // EFFECTS HOOK: foam from the flow data (effects/rush.js surfaceFoam): white water where the mesher found it (vLt.z: falls landing,
    // fast water at rocks, fading with the distance), waves breaking on a sea shore, white caps in a strong wind. Still water: none.
    float foam = 0.0;
    if (!side) {
      float ocean = sea * min(wave, 1.5) * (1.0 - smoothstep(0.3, 1.0, abs(vWorld.y - uWaterY))); // open water at sea level, rougher or calmer by the sea's swell
      float density = surfaceFoam(pg, vLt.z, sea, ocean, shoreD, windNow(), uTime);
      foam = foamCover(pg, flow * uTime * ${FOAM_DRIFT.toFixed(2)}, density, mix(${FOAM_RATE_CALM.toFixed(2)}, ${FOAM_RATE_BOIL.toFixed(2)}, vLt.z), uTime);
      // plunge pool and splash rings (uFx): a lift of the water's brightness; a splash leaves brief foam
      vec2 fx = ringFx.xy; // already zero in test view 1
      foam = max(foam, fx.x);
      col += col * fx.y * ${RING_GAIN.toFixed(2)};
    }
    foam *= fxOn;
    col = mix(col, col * 0.6, rush.z);
    col = mix(col, foamCol, rush.x * ${FALL_STREAK_MIX.toFixed(2)});
    foam = max(foam, rush.y);
    if (fall) alpha = max(alpha, 0.88);
    col = mix(col, foamCol, foam * ${FOAM_COVER.toFixed(2)});
    alpha = max(alpha, max(foam * ${FOAM_COVER.toFixed(2)}, rush.x * 0.8));
  }
  if (info.a > ${WET_SHINE_FROM.toFixed(2)} && info.a <= ${WET_SHINE_TO.toFixed(2)} && !water) {
    // wet rock (stalactites, flowstone: shiny 0.4): a little darker, a stepped sky and light sheen at grazing angles
    float cosW = clamp(abs(dot(Nw, V)), 0.0, 1.0);
    float fresW = pow(1.0 - cosW, 3.0);
    vec3 RW = reflect(-V, Nw);
    col *= 1.0 - ${WET_DARKEN.toFixed(2)};
    col += skyGradient(RW) * (0.3 + 0.7 * sky) * fresW * ${WET_SKY_GAIN.toFixed(2)};
    col += uLightColor * pow(max(dot(RW, uLightDir), 0.0), ${WET_SPEC_POWER.toFixed(1)}) * vis * ${WET_SPEC_GAIN.toFixed(2)};
    col += blkRgb * pow(1.0 - cosW, 2.0) * ${WET_TORCH_GAIN.toFixed(2)};
  }
  if (info.a > ${WET_SHINE_TO.toFixed(2)}) {
    // shining glass, ice and crystal: sky reflection that grows toward grazing angles, a stepped diagonal sheen, a sun glint, a firmer pane.
    // With SSR the view behind is bent by the face's slope and the tile's own streaks, tinted blue and thicker toward grazing angles (ice and crystal
    // bend fully, glass GLASS_REFRACT of that); nothing white is added to the pane
    float cosG = clamp(abs(dot(N, V)), 0.0, 1.0);
    float fresG = 0.12 + 0.88 * pow(1.0 - cosG, 3.0);
    vec3 RG = reflect(-V, N);
    vec3 reflG = skyGradient(RG) * (0.45 + 0.55 * sky);
    float sheen = step(0.82, fract((ownPos().x + ownPos().z + ownPos().y) * 0.25)) * 0.5;
    float glint = pow(max(dot(RG, uLightDir), 0.0), 40.0) * vis;
    float refr = info.a < ${GLASS_SHINE_FROM.toFixed(2)} ? 1.0 : ${GLASS_REFRACT.toFixed(2)};
    float rim = pow(1.0 - cosG, ${ICE_RIM_POWER.toFixed(1)});
    bool bent = false;
#if SSR
    if (uUnder < 0.5 && uSsrOn > 0.5) {
      bent = true;
      vec2 suv = gl_FragCoord.xy / uRes;
      float fragZG = -viewFromFrame(vWorld).z;
      vec3 Nv = mat3(viewMatrix) * N;
      float streaks = dot(tex.rgb, vec3(0.299, 0.587, 0.114)) - 0.5;
      vec2 offset = (Nv.xy * ${REFRACT_SHIFT.toFixed(3)} + streaks * ${REFRACT_WOBBLE.toFixed(3)}) * refr / max(vDist, 2.0);
      vec4 behind = texture(uSceneCol, suv + offset);
      if (behind.a < fragZG) behind = texture(uSceneCol, suv);
      vec3 seen = behind.rgb * mix(vec3(1.0), ICE_TINT, refr * (0.55 + 0.45 * (1.0 - cosG)));
      float cover = clamp(alpha, ${ICE_MIN_COVER.toFixed(2)}, 1.0);
      col = mix(seen, col, cover);
      alpha = cover; glassBent = true; glassCover = cover; glassUnder = texture(uSceneCol, suv).rgb;
    }
#endif
    if (!bent) alpha = clamp(max(alpha, 0.18 + fresG * 0.55) + sheen * 0.2 + glint, 0.0, 0.95);
    col = mix(col, reflG, fresG * (bent ? 0.55 : 0.75)) + reflG * sheen * 0.35 + uLightColor * glint * 3.0;
    col += ICE_RIM * rim * (0.4 + 0.6 * sky + 0.4 * blk) * refr * ${ICE_RIM_GAIN.toFixed(2)};
  }
  // caustics: the net of light on whatever lies under the water surface, in the open (shadowed and skylight-gated like the sun)
  if (!water && vWorld.y < uWaterY && N.y > 0.2) {
    float depthBelow = uWaterY - vWorld.y;
    col += tex.rgb * caustic(vWorld, uTime) * vis * uLightColor * sunTerm * 1.6 * exp(-depthBelow * 0.22);
  }
#endif

  if (lava) {
    col = tex.rgb * (${LAVA_CORE.toFixed(2)} + ${LAVA_RIM.toFixed(2)} * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0));
    // EFFECTS HOOK: crust plates on the top face drift with the flow (still lava: they creep in place); square cells, no round blobs
    if (Ng.y > 0.7) {
      // the plates ride the flow the same way as the tile: two phases cross-faded, so a plate is never sheared out
      vec2 cell = vWorld.xz * ${LAVA_CRUST_CELLS.toFixed(1)} - vec2(uTime * 0.02, 0.0);
      // integer hash of the world's cell (the frame's cell plus the origin's, shaders/frame.js): the same plates wherever the origin is
      ivec2 plateOrigin = originCells(${LAVA_CRUST_CELLS.toFixed(1)}).xz;
      float plateA = step(1.0 - ${LAVA_CRUST_SHARE.toFixed(2)}, hashCell2(ivec2(floor(cell + lavaPhaseOffset(lavaFlow, phaseA) * ${LAVA_CRUST_CELLS.toFixed(1)})) + plateOrigin));
      float plateB = step(1.0 - ${LAVA_CRUST_SHARE.toFixed(2)}, hashCell2(ivec2(floor(cell + lavaPhaseOffset(lavaFlow, phaseB) * ${LAVA_CRUST_CELLS.toFixed(1)})) + plateOrigin));
      float plate = mix(plateA, plateB, blendB);
      col *= mix(1.0, ${LAVA_CRUST_LEFT.toFixed(2)}, plate);
    }
  }
  // grade: saturation, time-of-day colour balance, and a gentle S-curve around mid grey so shadows deepen and lit faces keep their punch
  col = applyFog(gradeColour(col), vWorld, V, vDist, s);
  outColor = vec4(col, alpha);
  // bent glass used to cover the layers drawn before it (alpha 1, the copy has opaque things only). Blending with alpha = cover gives cover * out + (1 - cover) * F, F being the frame so far;
  // the colour below makes that cover * col + (1 - cover) * (seen + F - copy), which is the old picture wherever F is the copy and adds far panes and water where it is not
  if (glassBent) outColor = vec4((col - (1.0 - glassCover) * glassUnder) / glassCover, glassCover);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  // test view 2 (uWaterDebug): which pixels are water, and what kind (tests count foam on still water with it)
  if (uWaterDebug > 1.5) outColor = !water ? vec4(0.0, 0.0, 0.0, 1.0) : !waterTop ? vec4(0.0, 0.0, 1.0, 1.0) : length(flow) > 0.004 ? vec4(0.0, 1.0, 0.0, 1.0) : vec4(1.0, 0.0, 0.0, 1.0);
}`;
