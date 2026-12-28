/*
  Channel tools (category Channel): split and combine RGBA, and blend normal maps.
*/

export default [
  {
    type: "split",
    name: "Split Channels",
    category: "Channel",
    icon: "mdi:call-split",
    keywords: "separate rgb red green blue alpha channels extract",
    inputs: [{id: "in", name: "In", type: "color", default: [0.5, 0.5, 0.5, 1]}],
    // outputs: the four channels of In, each as a gray map (a gray input has r = g = b and a = 1)
    outputs: [
      {id: "r", name: "R", type: "gray"},
      {id: "g", name: "G", type: "gray"},
      {id: "b", name: "B", type: "gray"},
      {id: "a", name: "A", type: "gray"},
    ],
    params: [],
    glsl: {
      r: `return in_in(uv).r;`,
      g: `return in_in(uv).g;`,
      b: `return in_in(uv).b;`,
      a: `return in_in(uv).a;`,
    },
  },
  {
    type: "combine",
    name: "Combine Channels",
    category: "Channel",
    icon: "mdi:call-merge",
    keywords: "merge rgb red green blue alpha channels pack",
    inputs: [
      {id: "r", name: "R", type: "gray", default: 0},
      {id: "g", name: "G", type: "gray", default: 0},
      {id: "b", name: "B", type: "gray", default: 0},
      {id: "a", name: "A", type: "gray", default: 1},
    ],
    outputs: [{id: "out", name: "Out", type: "color"}],  // out: colour with the four gray inputs as r, g, b, a
    params: [],
    glsl: `return vec4(in_r(uv), in_g(uv), in_b(uv), in_a(uv));`,
  },
  {
    type: "normalblend",
    name: "Normal Blend",
    category: "Channel",
    icon: "mdi:layers-plus",
    keywords: "normal map combine detail whiteout reoriented tangent",
    inputs: [
      {id: "base", name: "Base", type: "color", default: [0.5, 0.5, 1, 1]},
      {id: "detail", name: "Detail", type: "color", default: [0.5, 0.5, 1, 1]},
      {id: "mask", name: "Mask", type: "gray", default: 1},
    ],
    outputs: [{id: "out", name: "Out", type: "color"}],  // out: tangent-space normal map (0.5, 0.5, 1 is flat), alpha 1
    params: [{id: "strength", name: "Detail Strength", kind: "float", min: 0, max: 4, default: 1}],
    // Whiteout blend of two tangent-space normals n1 (Base) and n2 (Detail): normalize(n1.xy + n2.xy, n1.z * n2.z), with
    // the detail's x and y scaled by Strength first. Mask 1 uses the blend, 0 keeps Base. Both maps are read as
    // 0..1 packed normals (x * 2 - 1); the Y convention (OpenGL or DirectX) of both must match, and stays.
    glsl: `
  vec3 base = in_base(uv).xyz * 2.0 - 1.0;
  vec3 detail = in_detail(uv).xyz * 2.0 - 1.0;
  vec3 blended = normalize(vec3(base.xy + detail.xy * p_strength, base.z * detail.z));
  return vec4(normalize(mix(base, blended, in_mask(uv))) * 0.5 + 0.5, 1.0);`,
  },
];
