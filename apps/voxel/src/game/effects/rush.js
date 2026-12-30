/**
 * Water that rushes and foams: GLSL for the chunk shader, all drawn on the 1/16 block pixel grid like the rest of the water.
 *   fallWater():    the vertical faces of falling water (fast streaks, white water that grows with the fall, a boil above the landing);
 *   waterFx():      rings on water tops from the ripple array `uFx` (plunge pools of falls, splashes, wakes): their brightness, their slope (a normal map) and the brief foam of a splash;
 *   surfaceFoam():  how much foam a water top carries, from the flow data: white water where the mesher found it (falls landing, fast
 *                   water breaking on rocks: the churn in the occlusion bits, see mesher.js churnSources), breaking waves on a sea shore,
 *                   white caps in a strong wind. Still and slow water carries none;
 *   foamCover():    turns a foam density into pixels.
 * The chunk shader includes `RUSH_GLSL` and calls these in its water branch (see the hook comments in shaders/chunk.js). It colours foam
 * with the light of the spot (sun, moon, sky, lamps), so foam is never white at night or in a dark cave.
 */
/**
 * Ripples the water shader draws at once. The array is a fixed uniform array in the fragment shader (2 vec4 per ripple), and
 * the loop over it runs per water pixel, so the count stays small.
 */
export const MAX_RIPPLES = 12;
/** Fall speed of the streaks on a falling face, in blocks per second: the slowest column and the spread to the fastest. */
const FALL_SPEED_MIN = 9, FALL_SPEED_SPAN = 7;
/** A fall of this many blocks and more shows white water; the white grows with the length up to the second number. */
const WHITE_FROM = 2, WHITE_FULL = 6;
/** Blocks above the landing that boil with foam at full strength, and how far the boil reaches up. */
const BOIL_HEIGHT = 1.8;
/** Ripple kinds in `uFx[2i+1].y`: a plunge pool never ends, a ring grows and fades. */
export const RIPPLE = {PLUNGE: 1, RING: 2};
/** Foam a splash leaves inside its ring, at its strongest (0..1 of a full cover). */
const SPLASH_FOAM = 0.5;
/** Churn (0..1 from the mesher) below this makes no foam; above it the foam density grows to full at 1. A one block step (churn about 0.33) gives a faint trace. */
const CHURN_FROM = 0.1;
/** The plant sway gain (`uWindGain`) in calm air and in a full gale: the same numbers as SWAY in weather/index.js, which sets it. */
const WIND_GAIN_CALM = 0.7, WIND_GAIN_GALE = 2.6;
/** Breaking waves on the open sea: their share in calm air (swell from far away), and the blocks from the shore over which they break. */
const SURF_CALM = 0.35, SURF_REACH = 2.2;
/** Foam density of a breaking wave at its crest. */
const SURF_DENSITY = 0.7;
/** Wind (0..1) from which a lake starts to break on its shore, and from which white caps form on open water; the caps' top density. */
const LAKE_SURF_WIND = 0.55, CAPS_WIND = 0.5, CAPS_DENSITY = 0.5;
/** Width of the soft edge of a foam pixel in density units: a pixel just over its threshold is only faintly covered. */
const FOAM_SOFT = 0.35;

const f = n => n.toFixed(2);

/** GLSL. Needs `hash21` (shaders/common.js NOISE_GLSL) declared before it. */
export const RUSH_GLSL = `
uniform vec4 uFxFrame[${MAX_RIPPLES * 2}]; // the ripples as frame positions (render.js placeOrigin writes it from the world positions in uFx)
uniform float uRush;
uniform float uWindGain;

/**
 * A random 0..1 per cell, re-rolled rate times a second with each cell on its own clock, so the pattern changes in place. (Adding the clock
 * to the cell coordinates instead slides the whole pattern one cell per tick: it crawls in one direction.)
 */
float cellClock(vec2 cell, float rate, float t) {
  float phase = hash21(cell);
  return hash21(vec2(phase * 157.31, floor(t * rate + phase * 7.0)));
}

/**
 * Falling water on a vertical face. Returns (streak, foam, dark), each 0..1, to be mixed over the water colour.
 * across: coordinate along the face (blocks); above: falling cells above this cell; total: blocks in the whole fall.
 */
vec3 fallWater(vec3 W, float across, float above, float total, float t) {
  float fromTop = above + (floor(W.y - 0.001) + 1.0 - W.y);
  float toFloor = max(total - fromTop, 0.0);
  float col = floor(across * 16.0);
  float speed = ${f(FALL_SPEED_MIN)} + ${f(FALL_SPEED_SPAN)} * hash21(vec2(col, 3.7));
  float shift = hash21(vec2(col, 9.1));
  // long streaks that slide down (the pattern moves with y + t * speed, so it travels toward -y), and a slower, thinner second set
  float yy = W.y + t * speed;
  float streak = step(0.5, hash21(vec2(col, floor(yy * 3.0 + shift * 7.0))));
  float thin = step(0.72, hash21(vec2(col * 1.3 + 17.0, floor((W.y + t * speed * 0.6) * 5.0 + shift * 11.0)))) * 0.7;
  streak = max(streak, thin);
  float dark = step(0.55, hash21(vec2(col + 50.0, floor(yy * 2.0)))) * (1.0 - streak) * 0.5;
  // white water: single bright pixels that fall faster than the streaks, more of them the longer the fall and the further down
  float white = smoothstep(${f(WHITE_FROM)}, ${f(WHITE_FULL)}, total) * smoothstep(0.5, 3.0, fromTop);
  float fleck = step(1.0 - 0.3 * white, hash21(vec2(col + 7.0, floor((W.y + t * speed * 1.4) * 16.0))));
  // the lip is a smooth sheet; the last blocks above the landing boil
  float lip = 1.0 - smoothstep(0.0, 0.8, fromTop);
  float churn = 1.0 - smoothstep(0.0, ${f(BOIL_HEIGHT)}, toFloor);
  float boil = step(hash21(vec2(col * 1.9, floor(W.y * 16.0) + floor(t * 10.0))), churn * (0.35 + 0.65 * smoothstep(1.0, ${f(WHITE_FULL)}, total)));
  return vec3(streak * (1.0 - 0.6 * lip), max(fleck, boil), dark * (1.0 - lip));
}

/**
 * Rings and splash foam on the top of the water at a point, from the ripple array. Returns (foam, ring, slope x, slope z): foam and ring 0..1,
 * the slope the rings tilt the surface by (the crest is flat, the front of a ring tilts outward and the back inward: a water normal map).
 * A ripple is two vec4: (x, y, z, birth time) and (strength 0..1, kind, radius, life); strength 0 means the slot is empty.
 * A plunge pool draws only its travelling rings: its white water comes from the mesher's churn, which follows the real pool.
 */
vec4 waterFx(vec3 W, float t) {
  vec2 pg = floor(W.xz * 16.0) / 16.0;
  float foam = 0.0, ring = 0.0;
  vec2 slope = vec2(0.0);
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 A = uFxFrame[i * 2], B = uFxFrame[i * 2 + 1];
    if (B.x <= 0.0 || abs(W.y - A.y) > 0.9) continue;
    vec2 d = pg - A.xz;
    float r = length(d);
    float line, tilt; // the ring's strength 0..1 at this point, and which way it tilts the surface (-1 behind the crest, 1 in front)
    if (B.y < 1.5) {
      // plunge pool: rings that travel outward for a few radii
      if (r > B.z * 3.0) continue;
      float wave = fract(r * 0.8 - t * 0.7);
      line = smoothstep(0.0, 0.08, wave) * (1.0 - smoothstep(0.08, 0.2, wave));
      line *= (1.0 - smoothstep(B.z, B.z * 3.0, r)) * B.x * step(B.z * 0.6, r);
      tilt = clamp((0.1 - wave) * 10.0, -1.0, 1.0); // the wave front is at the small end of wave
    } else {
      // splash or wake ring: grows with the square root of its age, thins and fades
      float k = (t - A.w) / B.w;
      if (k < 0.0 || k > 1.0) continue;
      float rad = B.z * (0.2 + 0.8 * sqrt(k)), band = 0.1 + 0.12 * k;
      line = (1.0 - smoothstep(0.0, band, abs(r - rad))) * (1.0 - k) * B.x;
      tilt = clamp((r - rad) / band, -1.0, 1.0);
      foam = max(foam, step(cellClock(pg * 16.0, 9.0, t), (1.0 - k) * (1.0 - smoothstep(0.0, rad * 0.6, r)) * B.x * ${f(SPLASH_FOAM)}));
    }
    ring = max(ring, line);
    slope += d / max(r, 0.001) * (line * tilt);
  }
  return vec4(foam, ring, slope);
}

/** Wind strength 0..1, read from the plant sway gain the weather sets (calm air about 0.15 when the weather is off). */
float windNow() { return clamp((uWindGain - ${f(WIND_GAIN_CALM)}) / ${f(WIND_GAIN_GALE - WIND_GAIN_CALM)}, 0.0, 1.0); }

/**
 * Foam density 0..1 on a water top. churn: white water from the mesher, 0..1; sea: open water measure 0..1 (0 for ponds and troughs);
 * ocean: the same, but only on water at sea level; shoreD: blocks to the shore; wind 0..1. Waves break on a shore: always a little on
 * the open sea (swell), on a lake only in a strong wind; white caps need a strong wind. Still, sheltered water gets 0.
 */
float surfaceFoam(vec2 pg, float churn, float sea, float ocean, float shoreD, float wind, float t) {
  float white = smoothstep(${f(CHURN_FROM)}, 1.0, churn);
  float waves = max(ocean * mix(${f(SURF_CALM)}, 1.0, wind), sea * smoothstep(${f(LAKE_SURF_WIND)}, 1.0, wind));
  // wave crests roll toward the shore (shoreD falls as the phase advances) and break in the last blocks
  float crest = smoothstep(0.6, 1.0, 0.5 + 0.5 * sin(shoreD * 2.4 - t * 1.5 + hash21(floor(pg * 0.5)) * 1.5));
  float surf = waves * (1.0 - smoothstep(0.4, ${f(SURF_REACH)}, shoreD)) * crest * ${f(SURF_DENSITY)};
  float caps = smoothstep(0.82, 1.0, hash21(floor(pg * 3.0) + floor(t * 0.7))) * smoothstep(4.0, 12.0, shoreD) * sea * smoothstep(${f(CAPS_WIND)}, 1.0, wind) * ${f(CAPS_DENSITY)};
  return max(white, max(surf, caps));
}

/**
 * Foam cover 0..1 of one pixel of the 1/16 block grid for a foam density 0..1. The pattern is fixed to the water (it has moved \`drift\`
 * blocks) and each pixel re-rolls \`rate\` times a second at its own moment, so churning foam boils and calm foam slides. A pixel just
 * over its threshold is only partly covered: thin foam is faint, not a scatter of hard white dots.
 */
float foamCover(vec2 p, vec2 drift, float density, float rate, float t) {
  if (density <= 0.0) return 0.0;
  vec2 cell = floor((p - drift) * 16.0);
  float h = cellClock(cell * 0.73 + 5.1, rate, t);
  return smoothstep(h, h + ${f(FOAM_SOFT)}, density * ${f(1 + FOAM_SOFT)});
}
`;
