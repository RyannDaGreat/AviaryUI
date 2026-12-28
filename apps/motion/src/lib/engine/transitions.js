// Transition registry. A transition sits at the head of a clip (clip.transition = {type, duration, ease, params}) and
// blends from the clip that ends where it starts on the same track (the outgoing clip keeps playing past its end, its last
// frame held if its source runs out) into the clip itself. With no outgoing clip it blends from transparency, so a
// transition on a lone clip reveals it over the tracks below.
//
// SHADER CONTRACT (engine/renderer.js builds the program around `glsl`):
//   `glsl` defines `vec4 transition(vec2 uv, float p)`: uv 0..1 over the frame (y up), p the eased progress (0 = all
//   outgoing, 1 = all incoming; may overshoot with overshooting eases). Both sides arrive as finished layers (transform
//   and opacity applied, premultiplied, transparent around them): `vec4 fromColor(vec2 uv)`, `vec4 toColor(vec2 uv)`
//   (transparent outside 0..1), `vec4 over(vec4 top, vec4 bottom)`. Also uniform vec2 uResolution, float uPx (output
//   pixels per project pixel), float uTime (timeline seconds), the gl/core.js GLSL_HELPERS, and one uniform per param,
//   u_<key> (float for number and bool, select = option index; params with unit "px" arrive multiplied by uPx).
//   `blurRadii(p, params)` (optional) returns [fromRadius, toRadius] in project pixels: the compositor blurs each side by
//   that much before the shader runs.
//   Params live in clip.transition.params; a missing key takes the spec default (transitionParams).

export const DEFAULT_TRANSITION_DURATION = 1;  // seconds, an editor's usual default dissolve

const DIRECTIONS = [{value: "left", label: "Left"}, {value: "right", label: "Right"}, {value: "up", label: "Up"}, {value: "down", label: "Down"}];

/** GLSL shared by the moving transitions: the unit motion vector of a DIRECTIONS index, and a motion-blurred sample. */
const MOTION_GLSL = /* glsl */ `
vec2 motionVector(float index) {
  return index < 0.5 ? vec2(-1.0, 0.0) : index < 1.5 ? vec2(1.0, 0.0) : index < 2.5 ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
}
const int MOTION_TAPS = 12;  // samples along the motion: a smooth smear at the fastest point of the move
vec4 smeared(sampler2D image, vec2 uv, vec2 smear) {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < MOTION_TAPS; i++) {
    vec2 q = uv + smear * (float(i) / float(MOTION_TAPS - 1) - 0.5);
    sum += texture(image, q) * insideUv(q);
  }
  return sum / float(MOTION_TAPS);
}`;

export const TRANSITIONS = [
  {type: "crossfade", name: "Cross dissolve", icon: "mdi:transition", params: [], glsl: /* glsl */ `
vec4 transition(vec2 uv, float p) { return mix(fromColor(uv), toColor(uv), p); }`},
  {type: "dipBlack", name: "Dip to black", icon: "mdi:circle-half-full", params: [], glsl: /* glsl */ `
vec4 transition(vec2 uv, float p) {
  vec4 a = fromColor(uv), b = toColor(uv);
  vec4 dip = vec4(0.0, 0.0, 0.0, mix(a.a, b.a, p));  // the layer's own shape goes black, the frame around it stays clear
  return p < 0.5 ? mix(a, dip, smoothstep(0.0, 0.5, p)) : mix(dip, b, smoothstep(0.5, 1.0, p));
}`},
  {type: "dipWhite", name: "Dip to white", icon: "mdi:circle-outline", params: [], glsl: /* glsl */ `
vec4 transition(vec2 uv, float p) {
  vec4 a = fromColor(uv), b = toColor(uv);
  float alpha = mix(a.a, b.a, p);
  vec4 dip = vec4(alpha);  // premultiplied white
  return p < 0.5 ? mix(a, dip, smoothstep(0.0, 0.5, p)) : mix(dip, b, smoothstep(0.5, 1.0, p));
}`},
  {type: "wipe", name: "Wipe", icon: "mdi:arrow-right-bold-box-outline", params: [
    {key: "angle", label: "Angle", kind: "number", default: 0, min: -180, max: 180, step: 1, unit: "°"},
    {key: "softness", label: "Softness", kind: "number", default: 0.08, min: 0, max: 1, step: 0.005},
  ], glsl: /* glsl */ `
vec4 transition(vec2 uv, float p) {
  vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);
  float a = radians(u_angle);
  vec2 dir = vec2(cos(a), sin(a));  // the edge travels this way: 0° = left to right, 90° = bottom to top
  float position = dot((uv - 0.5) * aspect, dir);
  float extent = 0.5 * (aspect.x * abs(dir.x) + abs(dir.y));  // the frame's half-width along dir
  float soft = max(u_softness * 0.5, 0.5 / uResolution.y);  // at least one pixel: an anti-aliased hard wipe
  float edge = mix(-extent - soft, extent + soft, p);
  return mix(fromColor(uv), toColor(uv), 1.0 - smoothstep(edge - soft, edge + soft, position));
}`},
  {type: "slide", name: "Slide", icon: "mdi:arrow-collapse-right", params: [
    {key: "direction", label: "Direction", kind: "select", default: "left", options: DIRECTIONS},
    {key: "blur", label: "Motion blur", kind: "number", default: 0.5, min: 0, max: 1, step: 0.01},
  ], glsl: MOTION_GLSL + /* glsl */ `
const float SMEAR = 0.12;  // frame widths of smear at full motion blur, at the middle of the move
vec4 transition(vec2 uv, float p) {
  vec2 motion = motionVector(u_direction);
  vec2 smear = motion * SMEAR * u_blur * sin(3.14159265 * clamp(p, 0.0, 1.0));
  vec4 b = smeared(uTo, uv + motion * (1.0 - p), smear);
  return over(b, fromColor(uv));
}`},
  {type: "push", name: "Push", icon: "mdi:arrow-expand-right", params: [
    {key: "direction", label: "Direction", kind: "select", default: "left", options: DIRECTIONS},
    {key: "blur", label: "Motion blur", kind: "number", default: 0.5, min: 0, max: 1, step: 0.01},
  ], glsl: MOTION_GLSL + /* glsl */ `
const float SMEAR = 0.12;  // frame widths of smear at full motion blur, at the middle of the move
vec4 transition(vec2 uv, float p) {
  vec2 motion = motionVector(u_direction);
  vec2 smear = motion * SMEAR * u_blur * sin(3.14159265 * clamp(p, 0.0, 1.0));
  vec4 a = smeared(uFrom, uv + motion * p, smear);
  vec4 b = smeared(uTo, uv + motion * (p - 1.0), smear);
  return over(b, a);
}`},
  {type: "zoom", name: "Zoom", icon: "mdi:magnify-plus-outline", params: [
    {key: "strength", label: "Strength", kind: "number", default: 1.5, min: 0, max: 6, step: 0.05},
    {key: "blur", label: "Motion blur", kind: "number", default: 0.6, min: 0, max: 1, step: 0.01},
  ], glsl: /* glsl */ `
const int ZOOM_TAPS = 16;  // radial samples: the zoom streaks stay smooth at full strength
const float ZOOM_SMEAR = 0.35;  // fraction of the zoom step smeared at full motion blur
vec4 radial(sampler2D image, vec2 uv, float zoom, float smear) {
  vec2 c = vec2(0.5), d = uv - c;
  vec4 sum = vec4(0.0);
  for (int i = 0; i < ZOOM_TAPS; i++) {
    float s = float(i) / float(ZOOM_TAPS - 1);
    vec2 q = c + d / (zoom * (1.0 + smear * s));
    sum += texture(image, q) * insideUv(q);
  }
  return sum / float(ZOOM_TAPS);
}
vec4 transition(vec2 uv, float p) {
  float q = clamp(p, 0.0, 1.0);
  float speed = sin(3.14159265 * q);
  float smear = ZOOM_SMEAR * u_blur * speed * u_strength / (1.0 + u_strength);
  // zoom through: the outgoing shot rushes toward us, the incoming one arrives just as magnified and settles to 1, so
  // both meet at the same zoom mid-way and the frame stays filled the whole time
  vec4 a = radial(uFrom, uv, 1.0 + u_strength * q * q, smear);
  vec4 b = radial(uTo, uv, 1.0 + u_strength * (1.0 - q) * (1.0 - q), smear);
  return mix(a, b, smoothstep(0.35, 0.65, p));
}`},
  {type: "iris", name: "Iris", icon: "mdi:circle-slice-8", params: [
    {key: "softness", label: "Softness", kind: "number", default: 0.06, min: 0, max: 1, step: 0.005},
    {key: "centerX", label: "Centre X", kind: "number", default: 0.5, min: 0, max: 1, step: 0.01},
    {key: "centerY", label: "Centre Y", kind: "number", default: 0.5, min: 0, max: 1, step: 0.01},
  ], glsl: /* glsl */ `
vec4 transition(vec2 uv, float p) {
  vec2 aspect = vec2(uResolution.x / uResolution.y, 1.0);
  vec2 centre = vec2(u_centerX, 1.0 - u_centerY);  // centre Y is measured down from the top, like the project
  vec2 far = max(centre, 1.0 - centre) * aspect;  // the farthest corner sets the final radius
  float soft = max(u_softness * 0.5, 0.5 / uResolution.y);
  float radius = mix(-soft, length(far) + soft, p);
  float r = length((uv - centre) * aspect);
  float inside = 1.0 - smoothstep(radius - soft, radius + soft, r);
  return mix(fromColor(uv), toColor(uv), inside);
}`},
  {type: "blurDissolve", name: "Blur dissolve", icon: "mdi:blur-radial", params: [
    {key: "radius", label: "Radius", kind: "number", default: 60, min: 0, max: 200, step: 0.5, unit: "px"},
  ], blurRadii: (p, params) => {
    const q = Math.min(Math.max(p, 0), 1);
    return [params.radius * Math.sqrt(q), params.radius * Math.sqrt(1 - q)];  // sqrt: the blur blooms quickly, then settles
  }, glsl: /* glsl */ `
vec4 transition(vec2 uv, float p) { return mix(fromColor(uv), toColor(uv), smoothstep(0.15, 0.85, p)); }`},
  {type: "glitch", name: "Glitch", icon: "mdi:television-classic-off", params: [
    {key: "intensity", label: "Intensity", kind: "number", default: 1, min: 0, max: 2, step: 0.01},
  ], glsl: /* glsl */ `
const float GLITCH_STEPS = 18.0;   // the corruption pattern jumps this many times over the transition (digital stutter)
const vec2 BLOCK_GRID = vec2(9.0, 26.0);  // coarse columns by thin rows: torn horizontal slabs, as in broken video
const float MAX_SHIFT = 0.18;       // widest slab displacement, in frame widths
const float RGB_SPLIT = 0.025;      // widest red/blue separation, in frame widths
vec4 transition(vec2 uv, float p) {
  float q = clamp(p, 0.0, 1.0);
  float strength = pow(sin(3.14159265 * q), 1.5) * u_intensity;  // calm at both ends, wildest in the middle
  float stutter = floor(q * GLITCH_STEPS);
  vec2 cell = floor(uv * BLOCK_GRID * vec2(1.0, 1.0 + hash12(vec2(stutter, 3.0))));
  float row = floor(uv.y * BLOCK_GRID.y);
  float rowNoise = hash12(vec2(row, stutter));
  float blockNoise = hash12(cell + stutter * 7.13);
  float shift = (rowNoise > 1.0 - 0.35 * strength ? (hash12(vec2(row, stutter + 9.0)) - 0.5) * 2.0 * MAX_SHIFT * strength : 0.0);
  vec2 g = uv + vec2(shift, 0.0);
  // incoming shot replaces the outgoing one block by block (with a ragged threshold), not as a smooth fade
  float useTo = step(blockNoise * 0.8 + 0.1, q + (rowNoise - 0.5) * 0.2 * strength);
  vec2 split = vec2(RGB_SPLIT * strength * (0.4 + hash12(vec2(stutter, 1.0))), 0.0);
  vec4 r = mix(fromColor(g + split), toColor(g + split), useTo);
  vec4 c = mix(fromColor(g), toColor(g), useTo);
  vec4 b = mix(fromColor(g - split), toColor(g - split), useTo);
  vec4 col = vec4(r.r, c.g, b.b, max(c.a, max(r.a, b.a)));
  float scan = 1.0 - 0.18 * strength * step(0.5, fract(gl_FragCoord.y * 0.5));  // dark scanlines every other pixel row pair
  float flash = step(1.0 - 0.03 * strength, blockNoise) * strength;  // a few blocks blow out to white noise
  col.rgb = col.rgb * scan + flash * hash12(gl_FragCoord.xy + stutter) * col.a;
  return col;
}`},
];

/**
 * Pure function. The registry entry of a transition type.
 *
 * @param {string} type
 * @returns {object}
 *
 * @example transitionSpec("wipe").name // "Wipe"
 */
export function transitionSpec(type) {
  const spec = TRANSITIONS.find(entry => entry.type === type);
  if (!spec) throw new Error(`Unknown transition type "${type}"`);
  return spec;
}

/**
 * Pure function. A transition's parameter values: clip.transition.params over the spec defaults.
 *
 * @param {{type: string, params?: object}} transition - clip.transition
 * @returns {object} {[key]: value}
 *
 * @example transitionParams({type: "wipe", params: {angle: 45}}) // {angle: 45, softness: 0.08}
 * @example transitionParams({type: "crossfade"}) // {}
 */
export function transitionParams(transition) {
  const spec = transitionSpec(transition.type);
  return Object.fromEntries(spec.params.map(param => [param.key, transition.params?.[param.key] ?? param.default]));
}
