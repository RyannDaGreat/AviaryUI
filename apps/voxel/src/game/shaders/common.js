/**
 * GLSL snippets shared by the chunk shader, the sky shader and the post pass. Everything is plain strings, spliced into
 * the shaders with template literals. All colours in the shaders are linear light; the renderer's tone mapping and output
 * encoding (three.js `tonemapping_fragment` and `colorspace_fragment` chunks) turn them into what the screen shows.
 */

/** GLSL. Hash and value noise on 2D and 3D points. */
export const NOISE_GLSL = `
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash31(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

/**
 * GLSL. The sky colour in a direction (no sun disc, moon, stars or clouds), driven by the time-of-day uniforms.
 * The chunk shader uses the same function for distance fog, so far terrain melts into exactly the colour behind it.
 */
export const SKY_GLSL = `
uniform vec3 uZenith, uHorizon, uSunDir, uSunColor;
uniform float uDusk, uNight;
vec3 skyGradient(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  float sd = max(dot(d, uSunDir), 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));
  col = mix(col, uHorizon * 1.08, (1.0 - h) * (1.0 - h) * 0.35);
  // scattering toward the sun: a wide warm lobe and a tighter one, strongest low in the sky and at dusk
  col += uSunColor * (0.10 * pow(sd, 3.0) + 0.22 * pow(sd, 14.0)) * (1.0 - 0.5 * h) * (0.65 + 0.65 * uDusk);
  // dusk: the side away from the sun takes a dusty violet band at the horizon
  col = mix(col, vec3(0.16, 0.09, 0.26), uDusk * 0.4 * (1.0 - sd) * pow(1.0 - h, 3.0));
  return col;
}
/** The fog colour seen along a view direction: the sky at the horizon below that direction. */
vec3 fogSky(vec3 d) { return skyGradient(normalize(vec3(d.x, max(d.y, 0.0) * 0.5, d.z))); }
`;
