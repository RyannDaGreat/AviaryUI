/**
 * GLSL for per-texel materials (textures/materials.js) and kinds of metal (textures/metals.js): what a texel's metal and smoothness do to its light.
 * One path for blocks (shaders/chunk.js) and creatures (shaders/mob.js).
 *
 *   unpackMaterial     (metal, smooth) from the alpha of a flagged tile texel. Costs no texture unit and no extra fetch: the chunk shader already has 16
 *                      samplers in use at the top quality level and a 17th crashed the software GL driver on load.
 *   metalFinish        the look of one KIND of metal on top of the painted tile: brushed streaks, scratches, rust, verdigris, tarnish or paint chips,
 *                      each from a noise field that is different for every wall and every block (no two panels alike). Only runs on flagged metal texels.
 *   materialSpecular   Blinn-Phong sun highlight plus an environment reflection, both scaled by a Schlick fresnel; metal tints them with its own colour.
 *                      The environment is the sky gradient above the horizon and a dark ground below it; a mirror keeps that horizon sharp (chrome has
 *                      contrast), a rough metal blurs it away. With "Reflections: Screen-space" the caller passes what the screen shows in that direction
 *                      (metalReflection below) and it replaces the environment where it found something.
 *   metalReflection    tier 2: a few ray-march steps against the copy of the previous frame (colour plus linear depth, post.js copyScene), reprojected
 *                      with the previous camera. Only metal pixels that mirror well run it. Quality 0..3 is set by the frame-time governor (render.js).
 * Needs uHorizon and uZenith (common.js SKY_GLSL), hash21 and vnoise (common.js NOISE_GLSL). The environment is the plain two-colour gradient, not
 * skyGradient (sun lobes, dusk band): a blurred reflection does not need them and they cost more per pixel.
 */
import {PACK_ALPHA_BASE as PACK_BASE, PACK_ALPHA_LEVELS as PACK_LEVELS} from "../textures/materials.js";
import {BRUSH_LEVELS, TYPE_SLOTS, WEATHER} from "../textures/metals.js";
import {SKY_DEPTH} from "./constants.js";

/** Share of its diffuse light a bare metal keeps (metal has no diffuse of its own: it shows what it reflects); a perfect mirror keeps MIRROR_DIFFUSE_KEEP (the mix follows mirror squared: brushed steel stays close to the old value). */
export const METAL_DIFFUSE_KEEP = 0.45, MIRROR_DIFFUSE_KEEP = 0.08;
/** Reflectance at a head-on view: a smooth dielectric (polished stone, glaze; stylised a little above real glass at 0.04), and a metal (times its own hue) from rough to mirror. */
const DIELECTRIC_F0 = 0.07, METAL_F0 = 0.5, MIRROR_F0 = 0.9;
/** Blinn-Phong exponent of the sun highlight: a rough (smooth 0) metal gets the wide one, a mirror (smooth 1) the narrow one. */
const LOBE_ROUGH = 8.0, LOBE_MIRROR = 140.0;
/** Normalisation of a Blinn-Phong lobe: (exponent + 8) / (8 pi). */
const EIGHT_PI = 8 * Math.PI;
/** Strength of the sun highlight after the lobe's own normalisation; of the environment reflection of a plain metal and of a mirror. */
const SUN_GAIN = 0.7, SKY_GAIN = 0.3, MIRROR_GAIN = 1.0;
/** How much of the sky reflection a texel with no skylight keeps (a cave or a room reflects only a dim, flat sky). */
const SKY_FLOOR = 0.2;
/** Below the horizon a mirror shows the ground: this share of the horizon colour, and how wide (in sin of the angle) the horizon blends for a rough surface and for a mirror. */
const GROUND_SHARE = 0.22, HORIZON_SOFT_ROUGH = 0.5, HORIZON_SOFT_MIRROR = 0.04;

/**
 * Weathering: how far a bare weather mask reaches (the mask threshold is 1 - weather * WEATHER_REACH; with 1.3 a tile that says 0.3 is covered
 * for about a third), the width of its soft edge, how much more it gathers at the edge of a block (panel seams rust first), and how far (in texels) that reaches.
 */
const WEATHER_REACH = 1.3, WEATHER_EDGE = 0.12, SEAM_GATHER = 0.22, SEAM_TEXELS = 3.0;
/** How much a block's own number pushes its weather up or down (panels differ: one is clean, the next is rusty). */
const BLOCK_SPREAD = 0.5;
/** Noise scales of the weather mask, in texels: blobs about five texels across, a finer layer, and one grain texel. */
const BLOB_SCALE = 0.21, FINE_SCALE = 0.55;
/** Strength of brushed streaks on the colour and on the smoothness, at brush 1; and of the finer streak noise along a row (texels per cycle = 1 / BRUSH_ALONG). */
const BRUSH_COLOUR = 0.3, BRUSH_SMOOTH = 0.3, BRUSH_ALONG = 0.12;
/** Scratches: the share of texels at scratch 1, how much lighter they are, and how smooth (shiny) bare metal is where a scratch shows it. */
const SCRATCH_SHARE = 0.09, SCRATCH_LIFT = 0.05, SCRATCH_SMOOTH = 0.9;
/** Weather colours (linear): rust dark and light, verdigris dark and light, tarnish (a multiplier of the metal's own colour), bare metal under a chip or a scrape. */
const RUST_DARK = [0.30, 0.11, 0.04], RUST_LIGHT = [0.50, 0.20, 0.07];
const GREEN_DARK = [0.07, 0.30, 0.22], GREEN_LIGHT = [0.12, 0.40, 0.30];
const TARNISH = [0.5, 0.42, 0.34], BARE_STEEL = [0.38, 0.39, 0.42];
/** How smooth rust (rough, flaky), verdigris, and tarnished metal are, how much smoothness tarnish takes away, and how smooth the bare metal under rust is (a scraped, not a polished, shine). */
const RUST_SMOOTH = 0.08, GREEN_SMOOTH = 0.2, TARNISH_SMOOTH_LOSS = 0.35, BARE_SMOOTH = 0.6;

/** Tier 2, the screen-space march: steps at quality 1, 2 and 3; first step and growth per step (blocks); the depth a ray may pass behind a surface; where the fade at the screen edge starts (share of the half screen); the least metal * mirror * smooth that runs a ray (below it the reflection is under 4 % of the pixel: not worth the march). */
export const SSR_STEPS_BY_QUALITY = [0, 4, 8, 16];
const SSR_JITTER = 0.3; // the first step varies by this share from pixel to pixel: it trades banding for grain, and more than this made the reflection a field of dots
const SSR_MAX_STEPS = 16, SSR_FIRST = 0.35, SSR_GROWTH = 1.3, SSR_THICKNESS = 1.0, SSR_NEAR_Z = 0.2, SSR_EDGE_FROM = 0.7, SSR_MIN_REFLECTIVITY = 0.04;
/** The blur: a rough reflection takes taps spread over a disc of this radius (share of the screen) per unit of roughness. */
const SSR_BLUR_RADIUS = 0.03;

export const MATERIAL_GLSL = `
/** (metal, smooth) from the alpha of a flagged tile texel: textures/materials.js unpackMaterial. Averaged mip levels blend the two codes, which is fine for a far glint. */
vec2 unpackMaterial(float alpha) {
  float code = clamp(alpha * 255.0 + 0.5 - ${PACK_BASE.toFixed(1)}, 0.0, ${(2 * PACK_LEVELS - 1).toFixed(1)});
  float metal = step(${PACK_LEVELS.toFixed(1)}, code);
  return vec2(metal, (code - metal * ${PACK_LEVELS.toFixed(1)}) / ${(PACK_LEVELS - 1).toFixed(1)});
}
/** The same for the skin atlas of creatures, which packs it upside down (matt is 255): textures/materials.js unpackSkinMaterial. */
vec2 unpackSkinMaterial(float alpha) { return unpackMaterial(${(PACK_BASE / 255).toFixed(6)} + 1.0 - alpha); }

/** Schlick fresnel: f0 head on, white at grazing. */
vec3 fresnelSchlick(vec3 f0, float cosine) { float k = 1.0 - clamp(cosine, 0.0, 1.0), k2 = k * k; return f0 + (1.0 - f0) * (k2 * k2 * k); } // k^5 as products: pow() costs more to compile than to run

/**
 * The finish of a kind of metal, on top of the painted tile. mk: the tile's metal bytes (layers.js METAL_ROW: weather, brush and type, mirror, scratch);
 * p: the texel position on the face (the tile coordinates times 16: continuous over a wall); inBlock: where in its block, 0..1 both ways; plane: a number
 * for the plane of the wall, block: a number 0..1 for the block (both from hashes); they make every wall and every block weather differently.
 * Changes albedo and material, returns the mirror strength 0..1. Hashes and value noise only: no derivatives, safe in any branch.
 */
float metalFinish(inout vec3 albedo, inout vec2 material, vec4 mk, vec2 p, vec2 inBlock, float plane, float block) {
  float g = floor(mk.g * 255.0 + 0.5);
  float type = mod(g, ${TYPE_SLOTS.toFixed(1)}), brush = floor(g / ${TYPE_SLOTS.toFixed(1)}) / ${BRUSH_LEVELS.toFixed(1)};
  vec2 q = floor(p) + 0.5, off = vec2(plane * 7.31, plane * 3.77 + 5.0);
  float row = floor(p.y);
  // the weather mask: blobs and a fine layer, gathering at block edges (seams), a different bias for every block
  vec2 edge = min(inBlock, 1.0 - inBlock) * 16.0;
  float seam = 1.0 - smoothstep(0.0, ${SEAM_TEXELS.toFixed(1)}, min(edge.x, edge.y));
  float n = 0.62 * vnoise(q * ${BLOB_SCALE.toFixed(2)} + off) + 0.28 * vnoise(q * ${FINE_SCALE.toFixed(2)} + off * 1.7) + 0.05 * hash21(q + off) + ${SEAM_GATHER.toFixed(2)} * seam + (block - 0.5) * ${BLOCK_SPREAD.toFixed(2)};
  float thresh = 1.0 - mk.r * ${WEATHER_REACH.toFixed(2)};
  float w = smoothstep(thresh, thresh + ${WEATHER_EDGE.toFixed(2)}, n) * smoothstep(0.0, 0.05, mk.r);
  float tone = vnoise(q * 0.4 + off.yx); // the weather's own light and dark
  // a painted tile is paint (not a metal) where it is whole; the weather type decides what the mask does
  if (type == ${WEATHER.chip.toFixed(1)}) { material.x = w; material.y = mix(material.y, 0.7, w); albedo = mix(albedo, vec3(${BARE_STEEL.map(v => v.toFixed(2)).join(", ")}), w); }
  else if (type == ${WEATHER.scrape.toFixed(1)}) { float bare = w; material.x = bare; material.y = mix(${RUST_SMOOTH.toFixed(2)}, ${BARE_SMOOTH.toFixed(2)}, bare); albedo = mix(albedo, vec3(${BARE_STEEL.map(v => v.toFixed(2)).join(", ")}) * (0.8 + 0.4 * tone), bare); }
  else if (type == ${WEATHER.verdigris.toFixed(1)}) { albedo = mix(albedo, mix(vec3(${GREEN_DARK.join(", ")}), vec3(${GREEN_LIGHT.join(", ")}), tone), w); material.x *= 1.0 - w; material.y = mix(material.y, ${GREEN_SMOOTH.toFixed(2)}, w); }
  else if (type == ${WEATHER.tarnish.toFixed(1)}) { albedo = mix(albedo, albedo * vec3(${TARNISH.join(", ")}), w); material.y -= ${TARNISH_SMOOTH_LOSS.toFixed(2)} * w; }
  else { albedo = mix(albedo, mix(vec3(${RUST_DARK.join(", ")}), vec3(${RUST_LIGHT.join(", ")}), tone), w); material.x *= 1.0 - w; material.y = mix(material.y, ${RUST_SMOOTH.toFixed(2)}, w); }
  float bareLeft = type == ${WEATHER.scrape.toFixed(1)} ? w : 1.0 - w; // streaks and scratches show on the metal that is bare
  // brushed streaks: every row of texels a little lighter or darker and shinier or duller, with the grain broken along the row
  float streak = mix(hash21(vec2(row, plane)), vnoise(vec2(q.x * ${BRUSH_ALONG.toFixed(2)}, row * 1.7 + plane)), 0.5) - 0.5;
  albedo *= 1.0 + streak * ${BRUSH_COLOUR.toFixed(2)} * brush * bareLeft;
  material.y += streak * ${BRUSH_SMOOTH.toFixed(2)} * brush * bareLeft;
  // fine scratches: single lighter, shinier texels on the bare metal
  float scratched = step(1.0 - ${SCRATCH_SHARE.toFixed(2)} * mk.a, hash21(floor(q * vec2(0.5, 1.0)) + plane * 1.3)) * bareLeft * step(0.5, material.x);
  albedo += scratched * ${SCRATCH_LIFT.toFixed(2)};
  material.y = mix(material.y, ${SCRATCH_SMOOTH.toFixed(2)}, scratched);
  material.y = clamp(material.y, 0.0, 1.0);
  return mk.b;
}

/**
 * The environment a smooth surface reflects in direction R: the sky gradient above the horizon, a dark ground below. A mirror keeps the horizon
 * line sharp, a rough surface blends it. mirror: 0 for a plain material (it sees the horizon colour below the horizon, as it always did). sky: skylight 0..1 squared.
 */
vec3 metalEnv(vec3 R, float mirror, float sky) {
  vec3 above = mix(uHorizon, uZenith, clamp(R.y, 0.0, 1.0));
  float soft = mix(${HORIZON_SOFT_ROUGH.toFixed(2)}, ${HORIZON_SOFT_MIRROR.toFixed(2)}, mirror);
  vec3 ground = mix(uHorizon, uHorizon * ${GROUND_SHARE.toFixed(2)}, mirror);
  return mix(ground, above, smoothstep(-soft, soft, R.y)) * mix(${SKY_FLOOR.toFixed(2)}, 1.0, sky);
}

/**
 * Sun (or moon) highlight and reflection of a texel with a material, added on top of its lit colour.
 *   material: (metal 0..1, smooth 0..1); Nb: the shading normal; V: unit vector to the eye; L: unit vector to the light; lightCol: the light's colour;
 *   vis: sun visibility (shadow and skylight gate); sky: skylight 0..1 (squared); albedo: the texel's linear colour;
 *   mirror: how well it mirrors 0..1 (metalFinish); screen: (rgb, weight) what the screen shows in the reflected direction (metalReflection), weight 0 for none.
 */
vec3 materialSpecular(vec2 material, vec3 albedo, vec3 Nb, vec3 V, vec3 L, vec3 lightCol, float vis, float sky, float mirror, vec4 screen) {
  float metal = material.x, smoothness = material.y;
  vec3 tint = albedo / max(max(albedo.r, albedo.g), max(albedo.b, 0.02)); // the hue at full brightness: gold stays gold, iron stays grey
  vec3 f0 = mix(vec3(${DIELECTRIC_F0.toFixed(2)} * smoothness), tint * mix(${METAL_F0.toFixed(2)}, ${MIRROR_F0.toFixed(2)}, mirror), metal);
  float lobe = mix(${LOBE_ROUGH.toFixed(1)}, ${LOBE_MIRROR.toFixed(1)}, smoothness);
  vec3 H = normalize(L + V);
  float facing = smoothstep(0.0, 0.1, dot(Nb, L)); // no highlight on a face turned from the light
  float sun = pow(max(dot(Nb, H), 0.0), lobe) * (lobe + 8.0) / ${EIGHT_PI.toFixed(4)} * facing; // normalised: a wide lobe is dim, a narrow one bright
  vec3 spec = lightCol * vis * sun * fresnelSchlick(f0, dot(V, H)) * ${SUN_GAIN.toFixed(2)};
  vec3 reflected = metalEnv(reflect(-V, Nb), mirror * metal, sky);
  reflected = mix(reflected, screen.rgb, screen.a);
  return spec + reflected * fresnelSchlick(f0, dot(Nb, V)) * smoothness * mix(${SKY_GAIN.toFixed(2)}, ${MIRROR_GAIN.toFixed(2)}, mirror); // a rough surface blurs the sky away
}
`;

/**
 * GLSL (tier 2). Needs \`uSceneCol\` (the copy of the last frame, colour and linear depth in alpha, post.js), the defines SSR, and nothing else: the
 * uniforms are the renderer's (render.js). \`metalReflection(origin, dir, rough)\` returns (rgb, trust): trust 0 means nothing was found (off the
 * screen, hidden, or the quality is 0) and the caller keeps the environment.
 */
export const METAL_SSR_GLSL = `
uniform mat4 uPrevView, uPrevProj;
uniform float uMetalSsr;  // 1 while the copy of the last frame is valid and the quality is above 0
uniform int uSsrQuality;  // 0..3, the frame-time governor's pick (render.js)
const int SSR_STEPS_BY_QUALITY[4] = int[4](${SSR_STEPS_BY_QUALITY.join(", ")});

/** Interleaved gradient noise: a cheap, even spread of jitter over the screen (a blue-noise stand-in). */
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

float reflEdgeFade(vec2 uv) {
  vec2 e = abs(uv - 0.5) * 2.0;
  return 1.0 - smoothstep(${SSR_EDGE_FROM.toFixed(2)}, 1.0, max(e.x, e.y));
}

/** Whether a surface this smooth and mirror-like is worth a ray (the caller tests this before it calls metalReflection). */
bool wantsScreenReflection(vec2 material, float mirror) { return uMetalSsr > 0.5 && material.x * mirror * material.y > ${SSR_MIN_REFLECTIVITY.toFixed(3)}; }

/**
 * What a ray from a metal point sees in the previous frame's picture. The ray marches in world space; each point is projected with the PREVIOUS
 * camera and compared with the depth stored there; a hit takes the colour (blurred by the roughness over a few taps at high quality).
 * Direction pointing at sky that was on screen takes that sky pixel. rgb colour, a trust 0..1.
 */
vec4 metalReflection(vec3 origin, vec3 dir, float rough) {
  int steps = SSR_STEPS_BY_QUALITY[clamp(uSsrQuality, 0, 3)];
  if (steps == 0) return vec4(0.0);
  float jitter = ign(gl_FragCoord.xy);
  vec3 p = origin;
  float stepLen = ${SSR_FIRST.toFixed(2)} * (${(1 - SSR_JITTER / 2).toFixed(2)} + ${SSR_JITTER.toFixed(2)} * jitter);
  vec2 hitUv = vec2(0.0); float hit = 0.0;
  for (int i = 0; i < ${SSR_MAX_STEPS}; i++) {
    if (i >= steps) break;
    p += dir * stepLen;
    stepLen *= ${SSR_GROWTH.toFixed(2)};
    vec4 vp = uPrevView * vec4(p, 1.0);
    if (vp.z > -${SSR_NEAR_Z.toFixed(2)}) break;
    vec4 cp = uPrevProj * vp;
    vec2 ruv = cp.xy / cp.w * 0.5 + 0.5;
    if (any(lessThan(ruv, vec2(0.0))) || any(greaterThan(ruv, vec2(1.0)))) break;
    float seen = texture(uSceneCol, ruv).a;
    if (-vp.z > seen && -vp.z - seen < ${SSR_THICKNESS.toFixed(2)} + stepLen) { hitUv = ruv; hit = reflEdgeFade(ruv); break; }
  }
  if (hit <= 0.0) {
    // no surface on the way: where the direction points at sky that was on screen, that pixel (clouds, the sun)
    vec4 cd = uPrevProj * vec4(mat3(uPrevView) * dir, 0.0);
    if (cd.w <= 0.0) return vec4(0.0);
    vec2 duv = cd.xy / cd.w * 0.5 + 0.5;
    float fade = reflEdgeFade(duv);
    if (fade <= 0.0 || texture(uSceneCol, duv).a < ${(SKY_DEPTH * 0.99).toFixed(1)}) return vec4(0.0);
    hitUv = duv; hit = fade;
  }
  vec3 sum = texture(uSceneCol, hitUv).rgb; float taps = 1.0;
  // the blur: extra taps around the hit (1 at quality 2, 3 at quality 3), spread by the roughness and turned per pixel by the jitter
  int extra = uSsrQuality >= 3 ? 3 : (uSsrQuality == 2 ? 1 : 0);
  float ang = 6.2831853 * jitter, radius = rough * ${SSR_BLUR_RADIUS.toFixed(3)};
  for (int k = 0; k < 3; k++) {
    if (k >= extra) break;
    float a = ang + 2.0943951 * float(k);
    sum += texture(uSceneCol, clamp(hitUv + vec2(cos(a), sin(a)) * radius, vec2(0.0), vec2(1.0))).rgb; taps += 1.0;
  }
  return vec4(sum / taps, hit);
}
`;
