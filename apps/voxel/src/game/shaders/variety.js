/**
 * GLSL for block variety (the Graphics setting "Block variety"). `tileSample(uv, layer)` replaces the plain tile lookup in the chunk
 * fragment shader: for a tile that has extra variants it picks one per block by a hash of the block's position, and for a tile that may
 * be turned (isotropic ground, leaves) it also applies a random quarter turn and mirror. The mesher is not involved, so greedy quads
 * stay merged and the setting changes at once. The table `uVariants` and the layer layout are described in textures/variants.js.
 *
 * Needs `vUvw`, `vWorld`, `vRel`, `vOwn`, `ownPos()` (varyings of the chunk shader), the tile array functions `tileTexel`, `tileTexelGrad` and (with SURFACE_DETAIL) `reliefTexelGrad`
 * (textures/tilearrays.js tileArrayGlsl) and `layerCell` (shaders/layers.js INFO_GLSL). `uVariety` is 0 off, 1 variants, 2 variants and turns.
 */

import {SLOPE_RANGE} from "../textures/relief.js";

export const VARIETY_GLSL = `
precision highp int;
uniform sampler2D uVariants;
uniform float uVariety;

/** 32 bit integer hash (PCG): a good spread even for neighbouring cells, unlike sin() hashes which break down at large coordinates. */
uint pcgHash(uint v) {
  uint s = v * 747796405u + 2891336453u;
  uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
uint cellHash(ivec3 c, int axis) { return pcgHash(uint(c.x) + pcgHash(uint(c.y) + pcgHash(uint(c.z) + pcgHash(uint(axis))))); }

/** Quarter turns about the tile centre (counter-clockwise, k = 0..3) and the mirror of x. */
const mat2 TURN[4] = mat2[4](mat2(1.0, 0.0, 0.0, 1.0), mat2(0.0, 1.0, -1.0, 0.0), mat2(-1.0, 0.0, 0.0, -1.0), mat2(0.0, -1.0, 1.0, 0.0));
const mat2 MIRROR_X = mat2(-1.0, 0.0, 0.0, 1.0);

/** The block that owns the face under this fragment: its cell in the world grid. The in-plane cell comes from the (never swayed) tile
 *  coordinates, so wind on leaves cannot flip a pixel to the neighbour's variant; the cell along the normal from the world position. */
ivec3 faceCell(vec3 normal) {
  vec3 a = abs(normal);
  int axis = a.x > a.y && a.x > a.z ? 0 : (a.y > a.z ? 1 : 2);
  vec3 own = ownPos();
  float sgn = axis == 0 ? normal.x : (axis == 1 ? normal.y : normal.z), along = axis == 0 ? own.x : (axis == 1 ? own.y : own.z);
  int k = int(floor(along - 0.5 * sign(sgn))) + (vOwn.w < 0.5 ? 0 : originCells(1.0)[axis]); // the world's cell: the frame's plus the origin (shaders/frame.js)
  // tile coordinates as the mesher writes them: x faces (s, t) = (z, -y), y faces (x, z), z faces (x, -y)
  int s = int(floor(vUvw.x)), nt = int(floor(-vUvw.y)), t = int(floor(vUvw.y));
  return axis == 0 ? ivec3(k, nt, s) : (axis == 1 ? ivec3(s, k, t) : ivec3(s, nt, k));
}

/** The surface detail texel at the same place as a tile lookup: (slope along u, slope along v); zero when SURFACE_DETAIL is off. */
vec2 reliefAt(vec3 uvw, vec2 dx, vec2 dy) {
#if SURFACE_DETAIL
  return (reliefTexelGrad(uvw, dx, dy).rg * 255.0 - 128.0) / 127.0 * ${SLOPE_RANGE.toFixed(1)};
#else
  return vec2(0.0);
#endif
}

/**
 * The tile colour at uv: the plain lookup when variety is off or the tile has no variants and no turn. relief is the tile's surface detail
 * at the same texel (reliefAt), in the face's own u and v directions: turned and mirrored with the tile.
 */
vec4 tileSample(vec2 uv, float layer, out vec2 relief) {
  // derivatives are taken here, in uniform control flow, because uVariety is a uniform
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  if (uVariety < 0.5) { relief = reliefAt(vec3(uv, layer), dx, dy); return tileTexel(vec3(uv, layer)); }
  vec3 normalWorld = cross(dFdx(vRel), dFdy(vRel)); // camera-relative: exact far from the origin (chunk.js vRel)
  vec3 normalOwn = cross(dFdx(vOwn.xyz), dFdy(vOwn.xyz)); // the same face in an assembly's own cells (a rigid move turns it with the assembly)
  vec3 normal = vOwn.w < 0.5 ? normalOwn : normalWorld;
  vec4 row = texelFetch(uVariants, layerCell(layer, 0, 1), 0);
  int extra = int(row.r * 255.0 + 0.5);
  bool turn = uVariety > 1.5 && row.a > 0.5;
  if (extra == 0 && !turn) { relief = reliefAt(vec3(uv, layer), dx, dy); return tileTexelGrad(vec3(uv, layer), dx, dy); }
  int axis = abs(normal.x) > abs(normal.y) && abs(normal.x) > abs(normal.z) ? 0 : (abs(normal.y) > abs(normal.z) ? 1 : 2);
  uint h = cellHash(faceCell(normal), axis);
  int pick = extra > 0 ? int((h >> 8u) % uint(extra + 1)) : 0;
  float picked = pick == 0 ? layer : float(int(row.g * 255.0 + 0.5) + int(row.b * 255.0 + 0.5) * 256 + pick - 1);
  if (!turn) { relief = reliefAt(vec3(uv, picked), dx, dy); return tileTexelGrad(vec3(uv, picked), dx, dy); }
  uint o = (h >> 20u) & 7u;
  mat2 m = TURN[o & 3u] * ((o & 4u) != 0u ? MIRROR_X : mat2(1.0));
  vec3 turned = vec3(m * (fract(uv) - 0.5) + 0.5, picked);
  relief = reliefAt(turned, m * dx, m * dy);
  relief = transpose(m) * relief; // a slope is a gradient: it turns back to the face's directions with the transpose
  return tileTexelGrad(turned, m * dx, m * dy);
}
`;
