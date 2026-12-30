/**
 * The light of the world as GLSL functions, shared by the chunk shader, the creature shader (mob.js) and the footprint shader, so a sheep,
 * a footprint and the grass under them get the same light: sky and ground ambient, the sun or moon, red, green and blue block light
 * (rgblight.js), the held torch and other dynamic lights, the light engine's coloured volume, then the colour grade and the fog.
 *
 * The shaders that include it need the defines LCOUNT (dynamic lights looped) and Q (quality level), and `NOISE_GLSL`, `SKY_GLSL` before it.
 * Every uniform here is one of the renderer's shared uniforms (render.js `this.uniforms`).
 */
import {MAX_DYNAMIC_LIGHTS} from "./constants.js";
import {EDGE_FADE} from "../light/constants.js";
import {FOG_UNIFORMS_GLSL, FOG_AMOUNT_GLSL, HAZE_SKY_FROM, HAZE_SKY_TO} from "./fog.js";
import {BLOCK_CURVE, QUARTER, MAX_LEVEL} from "../rgblight.js";
import {SPOT_SOFT, SPOT_ROLL, SPOT_SLACK} from "../flashlights/beam.js";

/** Most quarter levels a channel of the `lt` attribute holds (rgblight.js packVertexLight): level 15. */
const LT_FULL = QUARTER * MAX_LEVEL;

/**
 * GLSL (vertex shader). Unpacks the chunk geometry's `lt` attribute (u8x4 read normalized; rgblight.js packVertexLight) into
 * lt4 = (sky 0..1, brightest block light channel 0..1, occlusion 0..1, face shade 0..1) and rgb = block light levels 0..1 per channel.
 */
export const LT_DECODE_GLSL = `
void decodeLt(vec4 lt, out vec4 lt4, out vec3 rgb) {
  vec4 bytes = floor(lt * 255.0 + 0.5), hi = floor(bytes / 64.0), lo = bytes - hi * 64.0;
  rgb = lo.yzw / ${LT_FULL.toFixed(1)};
  lt4 = vec4(lo.x / ${LT_FULL.toFixed(1)}, max(rgb.r, max(rgb.g, rgb.b)), hi.x / 3.0, dot(hi.yzw, vec3(16.0, 4.0, 1.0)) / 63.0);
}`;

/**
 * Block light against daylight: block light is a share of what the sky gives in full sun, as in a block game's light map, not a sum on top of it.
 * Where the sky is open at noon, block light (torches, lamps, lava) and dynamic lights keep 1 - BLOCK_DAY_MASK of their strength, so a white
 * wall next to a torch stays white in the sun; in caves and at night they are at full strength.
 */
export const BLOCK_DAY_MASK = 0.85;
/** Strength of block light and dynamic lights (light at level 15 next to the lamp, before the AO term). */
const BLOCK_GAIN = 1.5;
/** Firework flash light (sky light after its curve) starts to fall at FLASH_SKY_FROM and falls in full at FLASH_SKY_TO: under a roof there is none. */
const FLASH_SKY_FROM = 0.05, FLASH_SKY_TO = 0.4;
/**
 * Soft ceiling for diffuse albedo (linear luminance): above ALBEDO_KNEE brightness rolls off toward ALBEDO_MAX, so sunlit white surfaces (salt, snow,
 * sand, white stone, a white sheep) stay below the point where the tone mapper clips them. Fresh snow lands near 0.7, salt a little under.
 */
const ALBEDO_KNEE = 0.4, ALBEDO_MAX = 0.7;

/** Spots the renderer keeps (flashlights/index.js: a light in hand and a lit hotbar lamp): the size of the spot uniform arrays. */
export const SPOT_SLOTS = 2;

/** GLSL. Uniforms and functions of the world light. */
export const LIGHTING_GLSL = `
#if Q == 0
#define SCOUNT 1
#else
#define SCOUNT ${SPOT_SLOTS}
#endif
uniform float uDay, uBrightness, uDarkness, uSat;
${FOG_UNIFORMS_GLSL}uniform vec3 uCloudFogColor;
uniform float uDeep; // 0..1 how deep the eye is in the deep band (render.js): the layers' own fog colour is kept there
uniform vec3 uSkyAmb, uGroundAmb, uLightDir, uLightColor, uTorch, uAmbient, uGrade, uFogColor, uAbsorb;
uniform vec4 uLights[${MAX_DYNAMIC_LIGHTS}];
// The directional lights (flashlights/): per spot A = (position, range; 0 = off), B = (axis, cos outer angle), C = (colour, cos inner angle), D = (peak intensity, hit distance, normal weight)
uniform vec4 uSpotA[${SPOT_SLOTS}], uSpotB[${SPOT_SLOTS}], uSpotC[${SPOT_SLOTS}], uSpotD[${SPOT_SLOTS}];
uniform highp sampler3D uBeamVol;
uniform vec3 uVolOrigin, uVolSize;
uniform float uBeamGain, uBlockGain;
uniform vec4 uBlockTint;

/** Soft ceiling for a diffuse albedo (linear): bright colours roll off toward ALBEDO_MAX with their hue kept. */
vec3 albedoCeiling(vec3 c) {
  float l0 = dot(c, vec3(0.2126, 0.7152, 0.0722)), span = ${(ALBEDO_MAX - ALBEDO_KNEE).toFixed(2)};
  float l1 = l0 > ${ALBEDO_KNEE.toFixed(2)} ? ${ALBEDO_KNEE.toFixed(2)} + span * (1.0 - exp(-(l0 - ${ALBEDO_KNEE.toFixed(2)}) / span)) : l0;
  return c * (l1 / max(l0, 0.0001));
}

/** Window coordinates (0..1) of a point one step out along the normal in a light window at origin, and the fade toward the window edge. */
vec3 windowAt(vec3 p, vec3 n, vec3 origin, out float fade) {
  vec3 q = (p + n * 0.6 - origin) / uVolSize;
  vec3 edge = min(q, 1.0 - q) * uVolSize;
  fade = clamp(min(edge.x, min(edge.y, edge.z)) / ${EDGE_FADE.toFixed(1)}, 0.0, 1.0);
  return q;
}

/** windowAt for the light volume of the beams. */
vec3 volumeAt(vec3 p, vec3 n, out float fade) { return windowAt(p, n, uVolOrigin, fade); }

/**
 * Coloured light of the beams, coloured point lights and firework flashes next to a surface point (the light engine's volume). Alpha is the
 * flash share of the light: flashes fall only where the sky is open (sky: sky light after its curve).
 */
vec3 beamLight(vec3 p, vec3 n, float sky) {
  if (uBeamGain <= 0.0) return vec3(0.0);
  float fade; vec3 q = volumeAt(p, n, fade);
  vec4 v = texture(uBeamVol, q);
  return v.rgb * mix(1.0, smoothstep(${FLASH_SKY_FROM.toFixed(2)}, ${FLASH_SKY_TO.toFixed(2)}, sky), v.a) * uBeamGain * fade;
}

/**
 * Block light (red, green, blue: 0..1 per channel) from the three channel levels (0..1 of level 15), each through the block light curve
 * (rgblight.js BLOCK_CURVE): a torch's blue and green fade out nearer to it than its red, so its light turns deeper orange far away.
 */
vec3 blockCurve(vec3 levels) { return pow(levels, vec3(${BLOCK_CURVE.toFixed(2)})); }

/** How much of their strength block light and dynamic lights keep under the open sky by day (sky: sky light 0..1 after its curve). */
float blockDayGain(float sky) { return 1.0 - ${BLOCK_DAY_MASK.toFixed(2)} * sky * uDay; }

/**
 * Light of the directional lights (flashlights/) on a point with normal Nb: the same sum as beam.js spotIrradiance (keep the two equal): peak intensity over distance squared
 * (softened near the lamp), the soft cone, a window that ends the light at its range, a soft shoulder, the cosine of the surface to the lamp, and the cut behind the wall the
 * beam hit. A uniform branch skips it all when no light is on; Fast keeps only the first spot.
 * SEMANTIC BINDING: spot-shoulder (SPOT_ROLL, SPOT_SOFT and SPOT_SLACK are beam.js's)
 */
vec3 spotLight(vec3 p, vec3 Nb) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < SCOUNT; i++) {
    vec4 A = uSpotA[i];
    if (A.w <= 0.0) continue;
    vec3 toP = p - A.xyz; float d2 = dot(toP, toP), d = sqrt(d2);
    vec4 B = uSpotB[i], C = uSpotC[i], D = uSpotD[i];
    float along = dot(toP, B.xyz), cone = smoothstep(B.w, C.w, along / max(d, 0.001));
    float r = d / A.w, win = clamp(1.0 - r * r * r * r, 0.0, 1.0);
    float e = D.x / (d2 + ${(SPOT_SOFT * SPOT_SOFT).toFixed(2)}) * cone * win * win;
    e /= 1.0 + e * ${SPOT_ROLL.toFixed(2)};
    float facing = clamp(dot(Nb, -toP / max(d, 0.001)), 0.0, 1.0);
    e *= mix(1.0, facing, D.z) * (1.0 - smoothstep(D.y, D.y + ${SPOT_SLACK.toFixed(2)}, along));
    sum += C.rgb * e;
  }
  return sum;
}

/** Light of the dynamic lights (held torch, flares, explosions) on a point with normal Nb. */
vec3 dynamicLight(vec3 p, vec3 Nb) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < LCOUNT; i++) {
    vec4 L = uLights[i];
    if (L.w > 0.0) {
      vec3 toL = L.xyz - p; float d = length(toL);
      float f = clamp(1.0 - d / L.w, 0.0, 1.0);
      sum += uTorch * f * f * ${BLOCK_GAIN.toFixed(2)} * (0.55 + 0.45 * clamp(dot(Nb, toL / max(d, 0.001)), 0.0, 1.0));
    }
  }
  return sum;
}

/**
 * The light that falls on a point, everything but the sun (the caller adds its direct sun term, which differs per surface kind).
 * p: world position, n: geometric normal, Nb: shading normal, sky: sky light 0..1 after its curve, blk: red, green, blue block light 0..1
 * after its curve (blockCurve), ao: ambient occlusion 0..1 (1 open). uBlockGain dims all block light (the Yellow Rooms' flicker); uBlockTint
 * (rgb colour, a share) turns that share of it to the tint colour at the same brightness (a dungeon's mood). Returns linear light.
 */
vec3 ambientLight(vec3 p, vec3 n, vec3 Nb, float sky, vec3 blk, float ao) {
  vec3 hemi = mix(uGroundAmb, uSkyAmb, Nb.y * 0.5 + 0.5);
  vec3 light = hemi * sky * ao * ao;
  float flick = 1.0 + 0.06 * sin(uTime * 8.0 + hashCell2(ivec2(floor(p.xz * 0.5)) + originCells(0.5).xz) * 40.0); // each 2 x 2 block cell flickers in its own phase: an integer hash of the world's cell (shaders/frame.js)
  float dayGain = blockDayGain(sky);
  const vec3 W = vec3(0.2126, 0.7152, 0.0722);
  vec3 bl = blk * flick * uBlockGain;
  bl = mix(bl, uBlockTint.rgb * (dot(bl, W) / dot(uBlockTint.rgb, W)), uBlockTint.a);
  light += bl * ${BLOCK_GAIN.toFixed(2)} * mix(1.0, ao, 0.7) * dayGain;
  light += dynamicLight(p, Nb) * dayGain;
  light += spotLight(p, Nb) * dayGain;
  // LIGHT-VOLUME HOOK: coloured light from the light engine's beam volume (beams, coloured point lights)
  light += beamLight(p, n, sky) * mix(1.0, ao, 0.5);
  return light;
}

/**
 * The least light anywhere (uAmbient scaled by uDarkness, a dark neutral grey) added where the light is dimmer than it, by brightness, not per channel: a per-channel
 * max(light, uAmbient) keeps the red of dim torch light and any tint of the ambient and turns the edge of a torch's light magenta.
 */
vec3 ambientFloor(vec3 light) {
  // SEMANTIC BINDING: ambient-floor (brightness.js floorLight is the same sum; uDarkness = Settings Minimum light, 0 = no floor, 1 = normal)
  const vec3 W = vec3(0.2126, 0.7152, 0.0722);
  vec3 floorLight = uAmbient * uDarkness;
  return light + floorLight * clamp(1.0 - dot(light, W) / max(dot(floorLight, W), 1e-6), 0.0, 1.0); // the 1e-6 guards 0 / 0 at darkness 0, where the floor added is 0 anyway
}

/** The colour grade: saturation, time-of-day balance and a gentle S-curve around mid grey. */
vec3 gradeColour(vec3 col) {
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(lum), col, uSat) * uGrade;
  return 0.18 * pow(max(col, vec3(0.0)) / 0.18, vec3(1.1));
}

${FOG_AMOUNT_GLSL}
/**
 * Fog: the amount comes from fogAmount (shaders/fog.js, the one fog of every surface); the colour is the medium's own under water or lava, in the air
 * the sky at the horizon below the view direction (a cave fades to dark, not to the sky's blue; the deep layers' own fog stays), white inside a cloud.
 * sky: the point's sky light 0..1 (rooms and caves get no haze). V: unit vector from the point to the eye, dist: distance to the eye.
 */
vec3 applyFog(vec3 col, vec3 p, vec3 V, float dist, float sky) {
  float open = smoothstep(${HAZE_SKY_FROM.toFixed(2)}, ${HAZE_SKY_TO.toFixed(2)}, sky);
  float f = fogAmount(dist, p.y, open);
  if (uUnder > 0.5) return mix(col * exp(-dist * uAbsorb), uFogColor, f);
  vec3 fogc = mix(fogSky(-V) * max(open, uDeep), uCloudFogColor, uCloudFog);
  return mix(col, fogc, f);
}
`;
