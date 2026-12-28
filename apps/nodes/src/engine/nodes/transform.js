/*
  Coordinate transforms (category Transform): they read their input at moved coordinates. Textures repeat, so every
  transform of a tileable input stays tileable when its offsets and repeat counts are whole. Rotation is counter-clockwise
  on screen; offsets move the content in uv units (x to the right, y down the screen).
*/

const ANY_IN = [{id: "in", name: "In", type: "any", default: 0}];
const ANY_OUT = [{id: "out", name: "Out", type: "any"}];  // out: the input, moved; gray stays gray, colour stays colour

export default [
  {
    type: "transform",
    name: "Transform 2D",
    category: "Transform",
    icon: "mdi:rotate-orbit",
    keywords: "move translate rotate scale offset zoom",
    inputs: ANY_IN,
    outputs: ANY_OUT,
    params: [
      {id: "offset", name: "Offset", kind: "vec2", min: -1, max: 1, default: [0, 0]},
      {id: "rotation", name: "Rotation", kind: "angle", min: 0, max: 360, default: 0},
      {id: "scale", name: "Scale", kind: "vec2", min: 0, max: 4, default: [1, 1]},
      {id: "wrap", name: "Wrap", kind: "bool", default: true},
    ],
    // Order: scale and rotate about the centre of the texture, then offset. Scale 2 makes the content twice as big.
    // The result tiles for any offset (a shift of a periodic texture is periodic), 90-degree rotations and scales of 1 / N (N whole: the content repeats N times).
    // Zooming in (scale 2) shows half of the input, so it does not tile; any other rotation angle cuts the corners.
    // Without Wrap, what is outside the input is transparent black.
    glsl: `
  vec2 scale = mix(p_scale, vec2(1.0e-4), vec2(equal(p_scale, vec2(0.0))));  // a zero scale would divide by zero
  vec2 p = rotate2(uv - 0.5 - p_offset, p_rotation) / scale + 0.5;
  if (!p_wrap && (any(lessThan(p, vec2(0.0))) || any(greaterThan(p, vec2(1.0))))) return vec4(0.0);
  return in_in(p);`,
  },
  {
    type: "tile",
    name: "Tile",
    category: "Transform",
    icon: "mdi:view-grid",
    keywords: "repeat array grid offset brick pattern",
    inputs: ANY_IN,
    outputs: ANY_OUT,
    params: [
      {id: "repeatX", name: "Repeat X", kind: "int", min: 1, max: 16, default: 2},
      {id: "repeatY", name: "Repeat Y", kind: "int", min: 1, max: 16, default: 2},
      {id: "rowOffset", name: "Row Offset", kind: "float", min: 0, max: 1, default: 0},
      {id: "columnOffset", name: "Column Offset", kind: "float", min: 0, max: 1, default: 0},
    ],
    // Repeats the whole input Repeat X x Repeat Y times. Row Offset shifts every other row sideways by that fraction of
    // a tile, Column Offset every other column down. Odd rows need an even Repeat Y to meet the top row again, so Repeat Y is
    // rounded up to even when Row Offset is not 0 (Repeat X likewise for Column Offset). Always tiles.
    glsl: `
  vec2 count = vec2(float(p_columnOffset != 0.0 ? evenUp(p_repeatX) : max(p_repeatX, 1)), float(p_rowOffset != 0.0 ? evenUp(p_repeatY) : max(p_repeatY, 1)));
  vec2 g = uv * count;
  vec2 shifted = g - vec2(p_rowOffset * mod(floor(g.y), 2.0), p_columnOffset * mod(floor(g.x), 2.0));
  return in_in(fract(shifted));`,
  },
  {
    type: "mirror",
    name: "Mirror",
    category: "Transform",
    icon: "mdi:flip-horizontal",
    keywords: "flip symmetry reflect fold",
    inputs: ANY_IN,
    outputs: ANY_OUT,
    params: [
      {id: "axis", name: "Axis", kind: "enum", options: ["Horizontal", "Vertical", "Both"], default: 2},
      {id: "offset", name: "Offset", kind: "float", min: 0, max: 1, default: 0},
    ],
    // Folds the input about the middle: the result shows the first half of the input and its mirror image (Horizontal
    // folds left-right, Vertical folds top-bottom). The fold is symmetric and period 1 in the folded axis, so it tiles.
    // Offset moves the fold axes (and the half of the input that is shown) by that fraction of the texture, wrapping.
    helpers: `float fold(float x) { return 0.5 - abs(fract(x - p_offset) - 0.5) + p_offset; }`,
    glsl: `return in_in(vec2(p_axis != 1 ? fold(uv.x) : uv.x, p_axis != 0 ? fold(uv.y) : uv.y));`,
  },
  {
    type: "kaleidoscope",
    name: "Kaleidoscope",
    category: "Transform",
    icon: "mdi:hexagram-outline",
    keywords: "mirror symmetry radial slices mandala polar fold",
    inputs: ANY_IN,
    outputs: ANY_OUT,
    params: [
      {id: "slices", name: "Slices", kind: "int", min: 1, max: 24, default: 6},
      {id: "angle", name: "Angle", kind: "angle", min: 0, max: 360, default: 0},
      {id: "zoom", name: "Zoom", kind: "float", min: 0.1, max: 4, default: 1},
      {id: "center", name: "Center", kind: "vec2", min: 0, max: 1, default: [0.5, 0.5]},
    ],
    // Polar fold about Center: the plane is cut into Slices wedges (starting at Angle) and every wedge shows the input
    // along one wedge-wide strip, mirrored in turn, so neighbours meet without a seam. The input is read around Center,
    // magnified by Zoom. It does NOT tile: the folding is round, not periodic in x and y.
    glsl: `
  const float TAU = 6.2831853;
  float wedge = TAU / float(max(p_slices, 1));
  vec2 d = uv - p_center;
  float turn = mod(atan(d.y, d.x) - p_angle, wedge);
  float folded = wedge * 0.5 - abs(turn - wedge * 0.5) + p_angle;
  return in_in(p_center + length(d) / max(p_zoom, 1.0e-4) * vec2(cos(folded), sin(folded)));`,
  },
  {
    type: "warp",
    name: "Warp",
    category: "Transform",
    icon: "mdi:waves",
    keywords: "distort displace height gradient slope bend",
    inputs: [{id: "in", name: "In", type: "any", default: 0}, {id: "map", name: "Map", type: "gray", default: 0.5}],
    outputs: ANY_OUT,
    params: [
      {id: "intensity", name: "Intensity", kind: "float", min: -0.5, max: 0.5, default: 0.02},
      {id: "blurRadius", name: "Blur Radius", kind: "float", min: 0, max: 0.05, default: 0.004},
    ],
    // Reads In at uv + slope * Intensity, where slope is the Sobel gradient of Map (map height per uv, so a steep map moves
    // the content further and the result does not depend on resolution). Blur Radius is the tap spacing of the Sobel
    // kernel in uv (never less than a pixel): larger smooths the slope. Tiles when In and Map tile.
    glsl: `
  vec2 slope = SOBEL_SLOPE(in_map, uv, max(p_blurRadius, u_texel.x));
  return in_in(uv + slope * p_intensity);`,
  },
  {
    type: "dirwarp",
    name: "Directional Warp",
    category: "Transform",
    icon: "mdi:wave",
    keywords: "distort displace push shift slide directional",
    inputs: [{id: "in", name: "In", type: "any", default: 0}, {id: "map", name: "Map", type: "gray", default: 0.5}],
    outputs: ANY_OUT,
    params: [
      {id: "intensity", name: "Intensity", kind: "float", min: -1, max: 1, default: 0.2},
      {id: "angle", name: "Angle", kind: "angle", min: 0, max: 360, default: 0},
    ],
    // Reads In at uv + (Map - 0.5) * Intensity along Angle (0 = to the right, counter-clockwise), so a mid-gray map moves
    // nothing, white pulls content from further along the direction and black from the opposite side. Tiles when In and Map tile.
    glsl: `return in_in(uv + (in_map(uv) - 0.5) * p_intensity * vec2(cos(p_angle), -sin(p_angle)));`,
  },
];
