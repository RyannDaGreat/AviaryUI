/**
 * Sky shader: gradient with scattering toward the sun, a square pixel sun with stepped square glow, a square moon with pixel
 * phases, square pixel stars that turn with the sky, aurora (the clouds are the cloud layer, clouds/layer.js), and an underwater view up through a square window.
 * Nothing here is round: discs are squares, halos are stepped squares, noise is snapped to cell grids.
 */
import {NOISE_GLSL, SKY_GLSL} from "./common.js";
import {METEOR_SLOTS, eclipseMoonHalf} from "../skyevents.js";

/** Sun and moon half-width in tangent units (tan of the angle from the centre to the edge of the square): about 4 and 3 degrees. */
const SUN_HALF = 0.07, MOON_HALF = 0.055;
/** Glow around the sun and moon: reach in body half-widths, and steps of brightness (the steps are dithered into each other). */
const SUN_GLOW = 10, MOON_GLOW = 8, GLOW_STEPS = 24;
/** Pixels per side of the sun and moon squares (cells of the grid). */
const BODY_CELLS = 8;
/** Brightness of the sun's disc with no air (uSunGlow 0) as a share of its brightness in air: still white after tone mapping, but it does not throw a bloom halo over the black sky. */
const BARE_DISC = 0.45;
/** Star grid: cells per unit of direction. Cells are about three screen pixels at 1080p. */
const STAR_GRID = 190;
/** Share of star cells that hold a star. */
const STAR_CHANCE = 0.0045;
/**
 * Aurora: pixel cells per radian along the curtain (one cell is one ray) and up the sky; how long the rays are, in radians of elevation;
 * how fast the folds drift (noise units per second); how many brightness steps the pixel glow has; the overall gain.
 */
const AURORA_RAYS = 85, AURORA_ROWS = 95, AURORA_HEIGHT = 0.5, AURORA_DRIFT = 0.035, AURORA_STEPS = 7, AURORA_GAIN = 1.15;
/**
 * Meteors (skyevents.js fills the uniforms): one pixel cell wide, in cells of METEOR_CELL radians (a few screen pixels at 1080p); the head's brightness; the trail's
 * brightness at its start.
 */
const METEOR_CELL = 0.0055, METEOR_HEAD = 6.0, METEOR_TRAIL = 3.0;
/** Meteors fade out under this sine of the elevation (they burn up in the air, not behind the ground). */
const METEOR_HORIZON = 0.1;
/**
 * Eclipse (skyevents.js eclipseAt): the dim of the sun's glow at full cover, the dark of the moon's square, the corona ring (its reach in moon half-widths,
 * brightness, and the cover it begins to show at), and the copper of a lunar eclipse.
 */
const ECLIPSE_GLOW_LOST = 0.97, ECLIPSE_DARK = [0.012, 0.014, 0.024], CORONA_REACH = 0.7, CORONA_GAIN = 2.2, CORONA_FROM = 0.9, COPPER_MOON = [0.72, 0.24, 0.1], COPPER_GLOW_LOST = 0.8;
/** Aurora ribbons hung one behind the other: each has its own fold phase and height above the horizon. */
const AURORA_LAYERS = 2;
/** The ribbon is lowest in the north (azimuth 0 = toward -z); this much of the full strength still shows in the south. */
const AURORA_SOUTH_SHARE = 0.05;

export const SKY_VERT = `
out vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`;

export const SKY_FRAG = `
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform vec3 uSunRight, uSunUp, uFogColor;
uniform vec4 uMeteorA[${METEOR_SLOTS}], uMeteorB[${METEOR_SLOTS}], uMeteorC[${METEOR_SLOTS}]; // skyevents.js meteorFill: (start p, head angle), (heading t, trail), (circle normal n, brightness)
uniform vec4 uEclipse; // skyevents.js eclipseAt: x share of the sun covered, yz the dark moon's centre against the sun (tangent units), w how far the full moon is copper
uniform float uTime, uSunAngle, uMoonPhase, uAurora, uUnder, uDeep, uCloudFog, uSunGlow, uBodies; // uSunGlow: 1 in air, 0 with no air (the sun is a bare disc); uBodies: 0 under a roof (no sun, moon or stars)
uniform vec3 uCloudFogColor;
uniform mat3 uSkyTurn; // the camera's turn since the last frame, as a rotation of directions (effects/blur.js)
uniform vec2 uSkyStreak; // x: samples along a streak (1: no streak), y: share of the turn they cover
in vec3 vDir;
${NOISE_GLSL}
${SKY_GLSL}
const float SUN_HALF = ${SUN_HALF.toFixed(3)}, MOON_HALF = ${MOON_HALF.toFixed(3)}, BODY_CELLS = ${BODY_CELLS.toFixed(1)}, ECLIPSE_HALF = ${eclipseMoonHalf().toFixed(4)};
const vec3 ECLIPSE_DARK_COLOR = vec3(${ECLIPSE_DARK.join(", ")}), COPPER_MOON_COLOR = vec3(${COPPER_MOON.join(", ")});
const float ECLIPSE_GLOW_LOST = ${ECLIPSE_GLOW_LOST.toFixed(2)}, CORONA_REACH = ${CORONA_REACH.toFixed(2)}, CORONA_GAIN = ${CORONA_GAIN.toFixed(2)}, CORONA_FROM = ${CORONA_FROM.toFixed(2)}, COPPER_GLOW_LOST = ${COPPER_GLOW_LOST.toFixed(2)};

/** Ordered 4x4 dither threshold (0..1) for a pixel: stepped glows break into a fine pixel pattern instead of nested hard squares. */
float bayer4(vec2 p) {
  const float B[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  ivec2 q = ivec2(mod(p, 4.0));
  return (B[q.x + q.y * 4] + 0.5) / 16.0;
}

#if Q >= 1
/** Elevation (radians) of the lower edge of aurora ribbon k at azimuth az: a slow arc, drifting folds and small curls. */
float auroraBase(float az, float k) {
  float t = uTime * ${AURORA_DRIFT.toFixed(3)};
  float arc = 0.18 + 0.09 * k + 0.07 * cos(az * 1.3 + k * 2.0);
  float fold = (vnoise(vec2(az * 1.9 + k * 7.0, t + k * 3.0)) - 0.5) * 0.8;
  float curl = 0.035 * sin(az * 6.0 + t * 20.0 + k * 4.0) * vnoise(vec2(az * 2.0 + 9.0, t * 2.0 + k));
  return arc + fold + curl;
}

/**
 * Light of aurora ribbon k in one pixel cell, as colour. Rays are the columns: each has its own length and flicker. The lower edge is
 * sharp and bright, the light fades upward over the ray, green low and red/purple high. Where the ribbon folds (its edge runs steeply)
 * the curtain is seen edge-on and glows brighter.
 */
vec3 auroraLayer(float az, float column, float el, float k) {
  float base = auroraBase(az, k);
  float fold = abs(auroraBase(az + 0.02, k) - base) / 0.02;
  float h = el - base;
  float ray = hash21(vec2(column, k + 3.0));
  float rayLength = ${AURORA_HEIGHT.toFixed(2)} * (0.4 + 0.9 * ray);
  float up = h / rayLength;
  if (h < 0.0 || up > 1.0) return vec3(0.0);
  float flicker = vnoise(vec2(column * 0.55 + k * 13.0, uTime * (1.1 + ray)));
  float gapMask = 0.1 + 0.9 * smoothstep(0.35, 0.62, vnoise(vec2(az * 1.3 + k * 5.0, uTime * 0.02 + k)));
  float strength = (0.25 + 1.1 * flicker * flicker) * (0.65 + 0.35 * ray) * gapMask;
  float body = pow(1.0 - up, 1.8) * 0.7 + exp(-h * 55.0);
  float high = smoothstep(0.25, 0.95, h / ${AURORA_HEIGHT.toFixed(2)});
  vec3 c = mix(vec3(0.12, 1.0, 0.38), vec3(0.85, 0.2, 0.5), high);
  c = mix(c, vec3(0.55, 1.0, 0.85), exp(-h * 90.0) * 0.5);
  return c * body * strength * (1.0 + 1.5 * min(fold, 1.0));
}
#endif

#if Q >= 1
/**
 * Light of the meteors in direction d: per live slot, the pixel cell d falls in on the meteor's circle (across: one cell wide; along: the angle behind the head).
 * The trail is a falling ramp in cells with a bright head. Costs one dot product per slot for nearly every pixel (the rest of the work is behind that test).
 */
vec3 meteorLayer(vec3 d) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${METEOR_SLOTS}; i++) {
    vec4 c = uMeteorC[i];
    if (c.w <= 0.0 || floor(dot(d, c.xyz) / ${METEOR_CELL}) != 0.0) continue;
    vec4 a = uMeteorA[i], b = uMeteorB[i];
    float behind = a.w - atan(dot(d, b.xyz), dot(d, a.xyz));
    behind = mod(behind + 3.14159265, 6.2831853) - 3.14159265;
    float cells = floor(behind / ${METEOR_CELL}), reach = b.w / ${METEOR_CELL};
    if (cells < 0.0 || cells > reach) continue;
    float ramp = 1.0 - cells / reach;
    vec3 tint = mix(vec3(0.7, 0.85, 1.0), vec3(1.0, 0.95, 0.85), ramp);
    sum += tint * (cells < 1.0 ? ${METEOR_HEAD.toFixed(1)} : ${METEOR_TRAIL.toFixed(1)} * ramp * ramp) * c.w;
  }
  return sum;
}
#endif

/** 1 inside the dark square the new moon draws over the sun in an eclipse (stars and meteors do not show through it), else 0. */
float eclipseMoon(vec3 d) {
  float sd = dot(d, uSunDir);
  if (uEclipse.x <= 0.0 || sd <= 0.05) return 0.0;
  vec2 qm = vec2(dot(d, uSunRight), dot(d, uSunUp)) / sd - uEclipse.yz;
  return step(max(abs(qm.x), abs(qm.y)), ECLIPSE_HALF);
}

/** The sun in direction d over the sky colour col: an 8 x 8 pixel square (white core, orange rim) inside stepped square halos. */
vec3 sunLayer(vec3 d, vec3 col) {
  if (uBodies < 0.5) return col;
  float sd = dot(d, uSunDir);
  if (sd > 0.05) {
    vec2 q = vec2(dot(d, uSunRight), dot(d, uSunUp)) / sd;
    float cheb = max(abs(q.x), abs(q.y));
    vec3 tint = mix(vec3(1.0, 0.97, 0.82), vec3(1.0, 0.55, 0.2), uDusk);
    if (cheb < SUN_HALF) {
      vec2 cell = floor(q / SUN_HALF * BODY_CELLS * 0.5);
      float ring = max(abs(cell.x + 0.5), abs(cell.y + 0.5));
      col = tint * mix(4.2, 2.6, step(BODY_CELLS * 0.5 - 1.0, ring)) * mix(${BARE_DISC.toFixed(2)}, 1.0, uSunGlow);
    } else {
      // glow: a long falloff in square rings, 24 steps dithered into each other
      float g = pow(clamp(1.0 - cheb / (SUN_HALF * ${SUN_GLOW.toFixed(1)}), 0.0, 1.0), 2.6);
      g = floor(g * ${GLOW_STEPS.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${GLOW_STEPS.toFixed(1)};
      col += uSunColor * g * 0.8 * uSunGlow * (1.0 - ECLIPSE_GLOW_LOST * uEclipse.x);
    }
    if (uEclipse.x > 0.0) {
      // an eclipse: the new moon's dark square slides over the sun; at totality a stepped corona shows round it
      vec2 qm = q - uEclipse.yz;
      float cm = max(abs(qm.x), abs(qm.y));
      if (cm < ECLIPSE_HALF) col = ECLIPSE_DARK_COLOR;
      else {
        float r = (cm - ECLIPSE_HALF) / (ECLIPSE_HALF * CORONA_REACH);
        float g = floor(pow(clamp(1.0 - r, 0.0, 1.0), 2.0) * 8.0 + bayer4(gl_FragCoord.xy)) / 8.0;
        col += vec3(0.85, 0.9, 1.0) * g * CORONA_GAIN * smoothstep(CORONA_FROM, 1.0, uEclipse.x);
      }
    }
  }
  return col;
}

/** The moon in direction d over the sky colour col: an 8 x 8 pixel square with a ragged terminator and a few dark crater pixels. */
vec3 moonLayer(vec3 d, vec3 col) {
  if (uBodies < 0.5) return col;
  float md = -dot(d, uSunDir);
  if (md > 0.05 && uNight > 0.01) {
    vec2 q = vec2(dot(d, uSunRight), -dot(d, uSunUp)) / md;
    float cheb = max(abs(q.x), abs(q.y));
    if (cheb < MOON_HALF) {
      vec2 cell = floor(q / MOON_HALF * BODY_CELLS * 0.5);
      float xn = (cell.x + 0.5) / (BODY_CELLS * 0.5);
      float w = uMoonPhase < 0.5 ? uMoonPhase * 2.0 : (1.0 - uMoonPhase) * 2.0;
      float edge = 1.0 - 2.0 * w + (hash21(vec2(cell.y, 3.0)) - 0.5) * 0.4;
      bool lit = uMoonPhase < 0.5 ? xn > edge : xn < -edge;
      float crater = step(0.78, hash21(cell + 7.0));
      vec3 c = lit ? mix(vec3(0.85, 0.9, 1.0), COPPER_MOON_COLOR, uEclipse.w) * (1.9 - 0.5 * crater) : vec3(0.05, 0.07, 0.13);
      col = mix(col, c, uNight);
    } else {
      float g = pow(clamp(1.0 - cheb / (MOON_HALF * ${MOON_GLOW.toFixed(1)}), 0.0, 1.0), 2.4);
      g = floor(g * ${GLOW_STEPS.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${GLOW_STEPS.toFixed(1)};
      col += vec3(0.35, 0.5, 1.0) * g * 0.55 * uNight * (0.3 + 0.7 * sin(uMoonPhase * 3.14159)) * (1.0 - COPPER_GLOW_LOST * uEclipse.w);
    }
  }
  return col;
}

#ifdef SKY_STREAK
/** Direction of sample i of the streak of direction d: d turned back toward where it was last frame (uSkyTurn), a share uSkyStreak.y of the way. */
vec3 streakDir(vec3 d, int i) {
  float t = uSkyStreak.y * float(i) / max(uSkyStreak.x - 1.0, 1.0);
  return normalize(mix(d, uSkyTurn * d, t));
}
#endif

/** Light of the star cell that direction e falls in (black where it holds none), before the night fade. c, s: cos and sin of the sky's turn with the sun. */
vec3 starAt(vec3 e, float c, float s) {
  float h = hash31(floor(vec3(c * e.x + s * e.y, -s * e.x + c * e.y, e.z) * ${STAR_GRID.toFixed(1)}));
  float star = step(1.0 - ${STAR_CHANCE.toFixed(4)}, h);
  float twinkle = 0.55 + 0.45 * step(0.5, fract(h * 91.0 + uTime * 0.6));
  vec3 tint = mix(vec3(1.0, 0.9, 0.78), vec3(0.78, 0.88, 1.0), fract(h * 37.0));
  return tint * star * twinkle * (1.0 + 4.0 * fract(h * 53.0)) * smoothstep(-0.05, 0.12, e.y);
}

/** Within this cosine of the sun or moon (53 degrees) a pixel takes the streak samples: the glow reaches 45 degrees at its corners, plus the longest streak. */
const float BODY_STREAK_COS = 0.6;

void main() {
  vec3 d = normalize(vDir);
  vec3 col = d.y < 0.0 ? fogSky(d) : skyGradient(d);
#ifdef SKY_STREAK
  // the camera is turning (render.js picks this program only then; a still sky runs the plain program below, which costs what the sky did
  // before streaks). Sun and moon: the sky colour averaged with the body drawn at each sample of the streak.
  int steps = int(uSkyStreak.x);
  vec3 skyCol = col;
  if (dot(d, uSunDir) > BODY_STREAK_COS) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < steps; i++) sum += sunLayer(streakDir(d, i), skyCol);
    col = sum / float(steps);
  } else col = sunLayer(d, col);
  if (-dot(d, uSunDir) > BODY_STREAK_COS) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < steps; i++) sum += moonLayer(streakDir(d, i), col);
    col = sum / float(steps);
  } else col = moonLayer(d, col);
#else
  col = moonLayer(d, sunLayer(d, col));
#endif

  // stars: single square cells that turn with the sun's path; stepped twinkle. While the camera turns each star is its square swept along
  // the turn: the pixel averages the stars it passes over, so a star keeps its light, spread over its streak.
  if (uNight * uBodies > 0.01 && d.y > -0.1) {
    float c = cos(uSunAngle), s = sin(uSunAngle);
#ifdef SKY_STREAK
    // the far end of the streak, and the step between samples (the direction is not normalised: the error stays under a tenth of a star cell)
    vec3 perStep = (mix(d, uSkyTurn * d, uSkyStreak.y) - d) / float(max(steps - 1, 1));
    vec3 stars = vec3(0.0);
    for (int i = 0; i < steps; i++) stars += starAt(d + perStep * float(i), c, s);
    col += stars * uNight / float(steps) * (1.0 - eclipseMoon(d));
#else
    col += starAt(d, c, s) * uNight * (1.0 - eclipseMoon(d));
#endif
  }

#if Q >= 1
  // meteors: only at night, and none behind the ground or in the haze at the horizon
  if (uNight * uBodies > 0.01 && d.y > 0.0) col += meteorLayer(d) * uNight * smoothstep(0.0, ${METEOR_HORIZON.toFixed(2)}, d.y);
  // aurora: tall rays hanging from a ribbon that folds across the northern sky, in square pixels
  if (uNight * uBodies > 0.01 && uAurora > 0.0 && d.y > 0.02) {
    float az = atan(d.x, -d.z), el = asin(clamp(d.y, 0.0, 1.0));
    float elQ = (floor(el * ${AURORA_ROWS.toFixed(1)}) + 0.5) / ${AURORA_ROWS.toFixed(1)}, col0 = floor(az * ${AURORA_RAYS.toFixed(1)});
    vec3 glow = vec3(0.0);
    for (int k = 0; k < ${AURORA_LAYERS}; k++) glow += auroraLayer((col0 + 0.5) / ${AURORA_RAYS.toFixed(1)}, col0, elQ, float(k));
    float north = mix(${AURORA_SOUTH_SHARE.toFixed(2)}, 1.0, smoothstep(0.1, 0.8, cos(az)));
    float pulse = 0.8 + 0.4 * smoothstep(0.55, 1.0, sin(uTime * 0.23 + az * 1.7));
    vec3 lit = glow * north * pulse * uAurora * uNight * ${AURORA_GAIN.toFixed(2)} * smoothstep(0.02, 0.12, d.y);
    // brightness in a few dithered steps so the curtain is made of visible pixels
    float peak = max(lit.g, max(lit.r, lit.b)) + 1e-4;
    float q = floor(peak * ${AURORA_STEPS.toFixed(1)} + bayer4(gl_FragCoord.xy)) / ${AURORA_STEPS.toFixed(1)};
    col += lit / peak * q;
  }
#endif

  // underwater: the sky is only seen through a square window straight up, and the rest is the water colour
  if (uUnder > 0.5) {
    float window = 1.0 - step(1.15, max(abs(d.x), abs(d.z)) / max(d.y, 0.001));
    col = mix(uFogColor * 0.8, col * 0.6 + uFogColor * 0.5, window * 0.85);
  }
  // in the deep band the dome is the layer's fog: no sun, moon, stars or clouds (render.js deepSky)
  col = mix(col, uHorizon, uDeep);
  col = mix(col, uCloudFogColor, uCloudFog); // inside a cloud of the cloud layer
  outColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  outColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}`;
