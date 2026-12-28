/*
  Shape generators (category Shape). The signed distance functions live in glsl/chunks-noise.js (shapeSdf and friends).
*/

export default [
  {
    type: "shape",
    name: "Shape",
    category: "Shape",
    icon: "mdi:shape-outline",
    keywords: "circle square star polygon ring cross triangle hexagon dome cone pyramid bevel sdf",
    inputs: [],
    outputs: [{id: "out", name: "Out", type: "gray"}],  // out: 0..1 height of the shape (0 outside), see Profile
    params: [
      {id: "shape", name: "Shape", kind: "enum", options: ["Circle", "Square", "Rounded Square", "Ring", "Polygon", "Star", "Cross", "Triangle", "Hexagon"], default: 0},
      {id: "size", name: "Size", kind: "float", min: 0, max: 1, default: 0.35},
      {id: "sides", name: "Sides", kind: "int", min: 3, max: 16, default: 5},
      {id: "thickness", name: "Thickness", kind: "float", min: 0, max: 1, default: 0.35},
      {id: "profile", name: "Profile", kind: "enum", options: ["Flat", "Bevel", "Linear", "Dome"], default: 0},
      {id: "softness", name: "Softness", kind: "float", min: 0, max: 0.5, default: 0.02},
      {id: "rotation", name: "Rotation", kind: "angle", min: 0, max: 360, default: 0},
      {id: "offset", name: "Offset", kind: "vec2", min: -0.5, max: 0.5, default: [0, 0]},
      {id: "repeat", name: "Repeat", kind: "int", min: 1, max: 16, default: 1},
    ],
    // The shape sits in the middle of each cell of a Repeat x Repeat grid, so it tiles. Size is its radius in cell units
    // (the same as uv at Repeat 1); a shape larger than its cell is cut at the cell border, and Rotation may cut the
    // corners of a large square. Rotation turns it counter-clockwise; Offset moves it by that many cells (wrapping).
    // Sides: Polygon sides and Star points. Thickness: Ring width, Cross arm width, Star fatness (0 spiky, 1 a polygon).
    // Profile: Flat is 1 inside and 0 outside with an edge Softness wide (never less than one pixel, so it is antialiased);
    // Bevel rises from the edge to 1 over Softness; Linear rises straight to 1 at the deepest point (cone, pyramid);
    // Dome rises round (a hemisphere on a circle).
    glsl: `
  float cells = float(max(p_repeat, 1));
  vec2 local = fract(uv * cells - p_offset) - 0.5;
  vec2 q = rotate2(local, p_rotation);
  q.y = -q.y;  // shapes have +y up
  float sd = shapeSdf(p_shape, q, p_size, p_sides, p_thickness);
  return shapeProfile(sd, p_profile, p_softness, shapeDepth(p_shape, p_size, p_sides, p_thickness), u_texel.x * cells);`,
  },
];
