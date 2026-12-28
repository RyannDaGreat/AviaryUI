/*
  Patterns and gradients (categories Pattern and Gradient). Every one tiles: counts are whole numbers, grids wrap, and the
  per-cell random values come from the wrapped cell index. Distances (gap, bevel) are in texture units (0..1), so a 512
  preview matches a 4K export. Cells hash with `p_seed + u_seed * 101.0`.
*/

const SEED_ARG = "p_seed + u_seed * 101.0";  // node seed plus the graph-wide seed
const SEED = {id: "seed", name: "Seed", kind: "seed", default: 0};
const GRAY_OUT = [{id: "out", name: "Out", type: "gray"}];
/** Outputs of the brick and tile generators: height 0 in the gap rising over the bevel, mask 1 on tiles, id random per tile. */
const TILE_OUTS = [
  {id: "height", name: "Height", type: "gray"},
  {id: "mask", name: "Mask", type: "gray"},
  {id: "id", name: "ID", type: "gray"},
];

export default [
  {
    type: "uniform",
    name: "Uniform Color",
    category: "Gradient",
    icon: "mdi:square",
    keywords: "solid flat constant fill",
    inputs: [],
    outputs: [{id: "out", name: "Out", type: "color"}],
    params: [{id: "color", name: "Color", kind: "color", default: [0.5, 0.5, 0.5, 1]}],
    glsl: `return p_color;`,
  },
  {
    type: "gradient",
    name: "Gradient",
    category: "Gradient",
    icon: "mdi:gradient-horizontal",
    keywords: "ramp linear radial angular conic diamond reflected sawtooth",
    inputs: [],
    outputs: GRAY_OUT,  // out: 0..1 ramp
    params: [
      {id: "shape", name: "Shape", kind: "enum", options: ["Linear", "Radial", "Angular", "Diamond", "Reflected"], default: 0},
      {id: "angle", name: "Angle", kind: "angle", min: 0, max: 360, default: 0},
      {id: "repeat", name: "Repeat", kind: "int", min: 1, max: 16, default: 1},
      {id: "offset", name: "Offset", kind: "float", min: -1, max: 1, default: 0},
    ],
    // Linear and Reflected are sawtooth ramps. To tile, their direction vector must cross a whole number of ramps over
    // the texture in x and in y, so (cos, sin) * repeat is rounded to whole numbers: at repeat 1 the direction snaps to
    // the nearest of 8 directions, and a higher repeat gives finer angles. Linear at angle 0 rises 0..1 left to right.
    // Radial, Diamond and Angular are per cell of a repeat x repeat grid: Radial and Diamond are 1 at the cell centre and
    // 0 at distance 0.5 (a cell edge); Angular turns 0..1 once round the centre, counter-clockwise from Angle.
    // Offset shifts the ramp (a fraction of a ramp for Linear, Reflected and Angular; added to the value for Radial and Diamond).
    glsl: `
  const float TAU = 6.2831853;
  float repeats = float(max(p_repeat, 1));
  vec2 yUp = vec2(uv.x, 1.0 - uv.y);
  vec2 cell = fract(uv * repeats) - 0.5;
  cell.y = -cell.y;
  if (p_shape == 1) return clamp(1.0 - 2.0 * length(cell) + p_offset, 0.0, 1.0);
  if (p_shape == 3) return clamp(1.0 - 2.0 * (abs(cell.x) + abs(cell.y)) + p_offset, 0.0, 1.0);
  if (p_shape == 2) return fract((atan(cell.y, cell.x) - p_angle) / TAU + p_offset);
  vec2 wholeCycles = floor(repeats * vec2(cos(p_angle), sin(p_angle)) + 0.5);  // never (0, 0): its length is at least 1
  float ramp = fract(dot(wholeCycles, yUp) + p_offset);
  return p_shape == 4 ? 1.0 - abs(2.0 * ramp - 1.0) : ramp;`,
  },
  {
    type: "bricks",
    name: "Bricks",
    category: "Pattern",
    icon: "mdi:wall",
    keywords: "brick wall masonry stagger tile mortar running bond",
    inputs: [],
    outputs: TILE_OUTS,
    params: [
      {id: "columns", name: "Columns", kind: "int", min: 1, max: 16, default: 4},
      {id: "rows", name: "Rows", kind: "int", min: 2, max: 32, default: 8},
      {id: "stagger", name: "Stagger", kind: "float", min: 0, max: 1, default: 0.5},
      {id: "gap", name: "Gap", kind: "float", min: 0, max: 0.1, default: 0.015},
      {id: "bevel", name: "Bevel", kind: "float", min: 0, max: 0.1, default: 0.015},
      {id: "variation", name: "Height Variation", kind: "float", min: 0, max: 1, default: 0.3},
      SEED,
    ],
    // height: 0 in the mortar gap, a smooth rise across the bevel, then flat, times (1 - variation * random per brick).
    // mask: 1 on bricks, 0 in the gap (antialiased). id: random 0..1 per brick.
    // Odd rows shift by Stagger bricks. That is row parity based, so the rows must be an even number to tile: Rows is
    // rounded up to even (3 gives 4). Gap is the full mortar width, half taken from each brick, in uv units.
    helpers: `
// (distance to the nearest brick edge in uv units, id 0..1 of the brick) at uv.
vec2 brickAt(vec2 uv) {
  float rows = float(evenUp(p_rows)), columns = float(max(p_columns, 1));
  float y = uv.y * rows, row = floor(y);
  float x = uv.x * columns + p_stagger * mod(row, 2.0);
  vec2 inside = vec2(fract(x), fract(y));
  vec2 toEdge = min(inside, 1.0 - inside) / vec2(columns, rows);
  vec2 key = vec2(mod(floor(x), columns), mod(row, rows));
  return vec2(min(toEdge.x, toEdge.y), hash21(key, ${SEED_ARG}));
}`,
    glsl: {
      height: `
  vec2 brick = brickAt(uv);
  return bevelHeight(brick.x - 0.5 * p_gap, p_bevel, u_texel.x) * (1.0 - p_variation * brick.y);`,
      mask: `return clamp((brickAt(uv).x - 0.5 * p_gap) / u_texel.x + 0.5, 0.0, 1.0);`,
      id: `return brickAt(uv).y;`,
    },
  },
  {
    type: "tilegen",
    name: "Tile Generator",
    category: "Pattern",
    icon: "mdi:view-comfy",
    keywords: "stones cobble paving tiles irregular hexagon rounded random flagstone mosaic",
    inputs: [],
    outputs: TILE_OUTS,
    params: [
      {id: "countX", name: "Count X", kind: "int", min: 1, max: 32, default: 5},
      {id: "countY", name: "Count Y", kind: "int", min: 1, max: 32, default: 5},
      {id: "shape", name: "Shape", kind: "enum", options: ["Square", "Rounded", "Hexagon", "Circle"], default: 1},
      {id: "gap", name: "Gap", kind: "float", min: 0, max: 0.1, default: 0.012},
      {id: "bevel", name: "Bevel", kind: "float", min: 0, max: 0.1, default: 0.02},
      {id: "jitter", name: "Jitter", kind: "float", min: 0, max: 1, default: 0.3},
      {id: "sizeVariation", name: "Size Variation", kind: "float", min: 0, max: 1, default: 0.3},
      {id: "rotation", name: "Rotation", kind: "angle", min: 0, max: 90, default: 8},
      {id: "variation", name: "Height Variation", kind: "float", min: 0, max: 1, default: 0.3},  // extra to the contract: per-tile height
      SEED,
    ],
    // One tile per grid cell, shrunk by Size Variation, moved by Jitter (up to half a cell at 1) and turned by up to
    // +-Rotation degrees, all random per cell. Hexagon offsets odd rows by half a cell and packs them (a hexagon's rows
    // interlock at 0.866 of its width), which only tiles for an even Count Y, so Count Y is rounded up to even for Hexagon.
    // Each pixel looks at the 3x3 cells around it (a tile never reaches further: it stays inside its own cell
    // plus the jitter) and takes the tile it is deepest in. Where two tiles overlap, depth is the difference of the two
    // depths, so they never merge: a crease of zero width opens between them. Gap and Bevel are in uv units, measured
    // along the longer grid direction.
    // height: 0 in the gap, rising over the bevel to a flat top, times (1 - variation * random per tile).
    // mask: 1 on tiles (antialiased). id: random 0..1 per tile.
    helpers: `
const float ROUND_FRACTION = 0.35;       // corner radius of Rounded tiles, as a fraction of the tile half size
const float HEX_ROW_HEIGHT = 0.8660254;  // row spacing of interlocking pointy hexagons, over their width
vec2 gridCount() { return vec2(float(max(p_countX, 1)), float(p_shape == 2 ? evenUp(p_countY) : max(p_countY, 1))); }
// (depth in uv units, id 0..1, random height 0..1) of the tile that owns uv; depth is positive on a tile, 0 on its edge.
vec3 tileAt(vec2 uv) {
  vec2 count = gridCount();
  float perUv = max(count.x, count.y);
  vec2 g = uv * count, base = floor(g);
  float seed = ${SEED_ARG};
  float best = -1.0e3, second = -1.0e3, id = 0.0, high = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cell = base + vec2(float(i), float(j));
    vec2 key = mod(cell, count);
    vec3 h = hash23(key, seed), r = hash23(key, seed + 1.0);
    float rowShift = p_shape == 2 ? 0.5 * mod(cell.y, 2.0) : 0.0;
    vec2 centre = cell + 0.5 + vec2(rowShift, 0.0) + (h.xy - 0.5) * p_jitter;
    float halfSize = 0.5 * (1.0 - 0.5 * p_sizeVariation * h.z);
    vec2 local = g - centre;
    if (p_shape == 2) local.y *= HEX_ROW_HEIGHT;
    local = rotate2(local, (r.x * 2.0 - 1.0) * p_rotation);
    local.y = -local.y;  // shapes have +y up
    float sd = p_shape == 0 ? sdRoundRect(local, vec2(halfSize), 0.0)
             : p_shape == 1 ? sdRoundRect(local, vec2(halfSize), ROUND_FRACTION * halfSize)
             : p_shape == 2 ? sdPolygonN(local, halfSize, 6) : length(local) - halfSize;
    float depth = -sd - 0.5 * p_gap * perUv;
    if (depth > best) { second = best; best = depth; id = hash21(key, seed + 7.0); high = r.y; }
    else if (depth > second) second = depth;
  }
  return vec3((best - max(second, 0.0)) / perUv, id, high);
}`,
    glsl: {
      height: `
  vec3 tile = tileAt(uv);
  return bevelHeight(tile.x, p_bevel, u_texel.x) * (1.0 - p_variation * tile.z);`,
      mask: `return clamp(tileAt(uv).x / u_texel.x + 0.5, 0.0, 1.0);`,
      id: `return tileAt(uv).y;`,
    },
  },
  {
    type: "checker",
    name: "Checker",
    category: "Pattern",
    icon: "mdi:checkerboard",
    keywords: "checkerboard chess squares grid tiles",
    inputs: [],
    outputs: GRAY_OUT,  // out: 0 and 1 squares, the top-left square is 0
    params: [
      {id: "count", name: "Count", kind: "int", min: 2, max: 64, default: 8},
      {id: "softness", name: "Softness", kind: "float", min: 0, max: 1, default: 0},
    ],
    // Count is the number of squares per side and is rounded up to even (an odd count cannot tile). Each axis is a square
    // wave made from a triangle wave z (0.5 at every cell edge, below 0.5 in even cells), then thresholded around 0.5;
    // Softness widens that threshold (1 = a full triangle ramp) and at least one pixel is always smoothed (antialiasing).
    // The two waves combine as XOR: a + b - 2ab.
    helpers: `
float checkerWave(float cells) {
  float z = abs(fract(cells * 0.5 + 0.25) * 2.0 - 1.0);
  float width = 0.5 * p_softness + 0.75 * u_texel.x * float(evenUp(p_count));
  return smoothstep(0.5 - width, 0.5 + width, z);
}`,
    glsl: `
  float n = float(evenUp(p_count));
  float a = checkerWave(uv.x * n), b = checkerWave(uv.y * n);
  return a + b - 2.0 * a * b;`,
  },
  {
    type: "tilesampler",
    name: "Tile Sampler",
    category: "Pattern",
    icon: "mdi:scatter-plot",
    keywords: "scatter stamp instances random scale rotate bombing splatter grid cells",
    inputs: [
      {id: "pattern", name: "Pattern", type: "any", default: 1},
      {id: "scaleMap", name: "Scale Map", type: "gray", default: 1},
    ],
    outputs: [{id: "out", name: "Out", type: "any"}],  // out: the stamped pattern (colour when the pattern is colour)
    params: [
      {id: "countX", name: "Count X", kind: "int", min: 1, max: 32, default: 8},
      {id: "countY", name: "Count Y", kind: "int", min: 1, max: 32, default: 8},
      {id: "scale", name: "Scale", kind: "float", min: 0, max: 2, default: 0.8},
      {id: "scaleVariation", name: "Scale Variation", kind: "float", min: 0, max: 1, default: 0.2},
      {id: "rotation", name: "Rotation", kind: "angle", min: 0, max: 360, default: 0},
      {id: "rotationVariation", name: "Rotation Variation", kind: "angle", min: 0, max: 180, default: 15},
      {id: "jitter", name: "Jitter", kind: "float", min: 0, max: 1, default: 0.2},
      {id: "brightnessVariation", name: "Brightness Variation", kind: "float", min: 0, max: 1, default: 0.3},
      {id: "rowOffset", name: "Row Offset", kind: "float", min: 0, max: 1, default: 0},
      {id: "blend", name: "Blend", kind: "enum", options: ["Max", "Add", "Over"], default: 0},
      SEED,
    ],
    // Each grid cell stamps the whole Pattern input (its 0..1 square) at the cell centre, scaled by Scale, then by up to
    // +-Scale Variation, then by the Scale Map read at the cell centre; turned by Rotation plus up to +-Rotation Variation
    // (counter-clockwise); moved by up to +-Jitter / 2 cells; darkened by up to Brightness Variation (rgb only).
    // Scale 1 fills the cell. A pixel reads the 3x3 cells around it, so a stamp may reach into neighbours and the
    // result tiles; a stamp reaching further than about one cell past its own cell is cut (nothing beyond the 3x3 is read).
    // Row Offset shifts odd rows by that fraction of a cell, which needs an even Count Y to tile, so Count Y is rounded up
    // to even whenever Row Offset is not 0. Blend of overlapping stamps: Max keeps the larger value per channel,
    // Add sums them, Over draws later cells (row by row, left to right) on top by the stamp's alpha: an opaque pattern
    // (every gray one) replaces what is under its whole square.
    glsl: `
  vec2 count = vec2(float(max(p_countX, 1)), float(p_rowOffset != 0.0 ? evenUp(p_countY) : max(p_countY, 1)));
  vec2 g = uv * count, base = floor(g);
  float seed = ${SEED_ARG};
  vec4 result = vec4(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cell = base + vec2(float(i), float(j));
    vec2 key = mod(cell, count);
    vec3 h = hash23(key, seed), r = hash23(key, seed + 1.0);
    vec2 centre = cell + 0.5 + vec2(p_rowOffset * mod(cell.y, 2.0), 0.0) + (h.xy - 0.5) * p_jitter;
    float size = p_scale * max(1.0 + p_scaleVariation * (h.z * 2.0 - 1.0), 0.0) * in_scaleMap((key + 0.5) / count);
    float turn = p_rotation + p_rotationVariation * (r.x * 2.0 - 1.0);
    vec2 stamp = rotate2(g - centre, turn) / max(size, 1.0e-4) + 0.5;
    if (any(lessThan(stamp, vec2(0.0))) || any(greaterThan(stamp, vec2(1.0)))) continue;
    vec4 v = in_pattern(stamp);
    v.rgb *= 1.0 - p_brightnessVariation * r.y;
    if (p_blend == 0) result = max(result, v);
    else if (p_blend == 1) result += v;
    else result = mix(result, v, v.a);
  }
  return result;`,
  },
];
