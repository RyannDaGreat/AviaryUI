/*
  Extra GLSL library chunks (see lib.js for the chunk format and conventions): slope and kernel helpers for the filters,
  and small helpers for the grid patterns. Function-like macros are chunks too (a macro lets one shared loop read any
  input function): their name is in `provides`, so calling NAME(...) includes the chunk.
*/

/** @type {import("./lib.js").Chunk[]} */
export default [
  {
    name: "sobel",
    provides: ["SOBEL_SLOPE"],
    deps: [],
    code: /* glsl */ `
// SOBEL_SLOPE(READ, P, E): the gradient of the scalar field READ(vec2) at P, taps spaced E apart (uv units), as a vec2 in
// field units per uv: x grows to the right, y grows DOWN the screen (uv.y). Equal to the Normal Map node's Sobel.
// SOBEL_SLOPE(in_height, uv, u_texel.x) on a ramp that rises 0..1 left to right gives about (1.0, 0.0).
#define SOBEL_SLOPE(READ, P, E) vec2( \\
  (READ((P) + vec2((E), -(E))) + 2.0 * READ((P) + vec2((E), 0.0)) + READ((P) + vec2((E), (E))) \\
   - READ((P) + vec2(-(E), -(E))) - 2.0 * READ((P) + vec2(-(E), 0.0)) - READ((P) + vec2(-(E), (E)))) / (8.0 * (E)), \\
  (READ((P) + vec2(-(E), (E))) + 2.0 * READ((P) + vec2(0.0, (E))) + READ((P) + vec2((E), (E))) \\
   - READ((P) + vec2(-(E), -(E))) - 2.0 * READ((P) + vec2(0.0, -(E))) - READ((P) + vec2((E), -(E)))) / (8.0 * (E)))
`,
  },
  {
    name: "bevel",
    provides: ["bevelHeight"],
    deps: [],
    code: /* glsl */ `
// Height of a bevelled slab: 0 at its edge (depth 0), a smooth rise across bevel, 1 beyond. depth is the distance from the
// edge inwards, bevel the rise width (same unit), aa the pixel size: a bevel under one pixel is an antialiased step.
// bevelHeight(0.5, 1.0, 0.01) == 0.5; bevelHeight(2.0, 1.0, 0.01) == 1.0; bevelHeight(-1.0, 1.0, 0.01) == 0.0
float bevelHeight(float depth, float bevel, float aa) {
  float t = clamp(depth / max(bevel, aa), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
`,
  },
  {
    name: "evenup",
    provides: ["evenUp"],
    deps: [],
    code: /* glsl */ `
// The count rounded up to the next even number, at least 2: grids with offset rows must have an even row count to tile.
// evenUp(3) == 4; evenUp(4) == 4; evenUp(0) == 2
int evenUp(int n) { int m = max(n, 1); return m + (m & 1); }
`,
  },
  {
    name: "golden",
    provides: ["goldenDisk"],
    deps: [],
    code: /* glsl */ `
// The k-th of n points of a golden-angle spiral: they fill the unit disk evenly, whatever n is (a round kernel with a
// bounded tap count). goldenDisk(0, 1) is (0.7, 0.0); every result has length below 1.
vec2 goldenDisk(int k, int n) {
  float radius = sqrt((float(k) + 0.5) / float(n));
  float angle = float(k) * 2.3999632;  // the golden angle in radians
  return radius * vec2(cos(angle), sin(angle));
}
`,
  },
];
