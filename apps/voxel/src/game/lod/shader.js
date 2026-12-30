/**
 * Far terrain shader: box columns of plain colour lit like the chunks, with the same sky and ground ambient, sun or moon, colour grade
 * and fog (shaders/lighting.js), so the far land meets the near chunks without a change of colour.
 *
 * What differs from the chunk shader, and why: no tiles (one average colour per cell; the tile detail is far below a pixel there, though
 * close cells get a faint brightness speckle per block like Distant Horizons' noise texture), no shadow lookups (the shadow maps cover
 * only the near chunks; the cells carry a baked shade for crowns instead), no block light (the samples have no caves or lamps).
 *
 * Flicker-free by construction:
 * - Normals come from the vertex (a top faces up, a wall faces its stored direction), not from screen derivatives, which break into
 *   speckles along every edge and change from frame to frame.
 * - Each vertex blends to its parent by its distance from the camera (`uMorph`, mesh.js), so cells handed between levels look the same.
 * - Positions are local to the level (small numbers), drawn with the model-view matrix (made in double precision on the CPU); the mask
 *   is looked up in whole columns (`uOriginCol`) plus a small local part, so the seam does not shimmer far from the world's origin.
 * - The mask (`uLodMask`, one texel per chunk column) drops far land where the real chunk is drawn. A column that has just been meshed
 *   fades its far land out through a fixed 4 x 4 dither over a fraction of a second (each pixel switches once; nothing blinks).
 * - The lower edge of a wall drops by `uSeamDepth` where the column across it shows a chunk, so a chunk whose real surface lies under the
 *   far cell leaves no crack. A wall of a masked cell stays where it faces a column that is not masked, closing the step from that side.
 *
 * Needs the defines Q and LCOUNT (the chunk materials' defines are copied onto it) for LIGHTING_GLSL.
 */
import {FRAME_GLSL} from "../shaders/frame.js";
import {NOISE_GLSL, SKY_GLSL} from "../shaders/common.js";
import {LIGHTING_GLSL} from "../shaders/lighting.js";
import {CS} from "../constants.js";

/** Far water: share of the lit water colour kept under the reflection (the sea bed does not show from far away), and the most sky it reflects at a grazing view (chunk.js FRESNEL_SEA). */
const WATER_BODY = 0.55, WATER_FRESNEL_MAX = 0.58;
/** Far ice: how much sky it reflects at a grazing view. */
const ICE_FRESNEL_MAX = 0.3;
/**
 * The far land is dithered away over the last share of the camera's far plane: the far plane cuts the land in a straight line across the screen, and fog does not reach it
 * from a climbing ship (the fog distance grows with height, render.js fogScale, past the far plane). What is behind shows through: the sky, or the drawn cube of the world
 * (a colour fade to the sky would cover the cube). Depth is along the view axis, like the far plane.
 */
const EDGE_FADE_FROM = 0.8;
/**
 * A wall turns its normal toward up between these distances (blocks): from far above a wall is one or two pixels wide, and its own shading (dark on the side away from the sun)
 * made a grid of thin dark lines along the cell edges that flickered as the camera moved and stood still on the screen when it did not. Up there it is lit like the tops around it.
 */
const WALL_FLAT_FROM = 800, WALL_FLAT_TO = 2400;
/** Every wall's foot reaches this far under the land it stands on, plus this much per block of distance (about a pixel at 1:1): closes the T-junction cracks where cells of two levels meet. */
const FOOT_OVERLAP = 0.01, FOOT_OVERLAP_PER_BLOCK = 0.0015;
/** Brightness speckle per block (a share of the colour, either way), and the distances over which it fades out (a block under about 3 pixels would shimmer). */
const SPECKLE = 0.06, SPECKLE_FROM = 48, SPECKLE_TO = 160;

/** GLSL. The mask lookup shared by both stages: the fade value (0 none .. 1 full chunk) of the chunk column holding a level-local point. */
const MASK_GLSL = `
uniform highp sampler2D uLodMask;
uniform vec4 uLodMaskWin; // first column x, z of the window, its width in columns, unused
uniform ivec2 uOriginCol; // the level's first cell: whole columns, and the rest in blocks (0 .. ${CS})
uniform vec2 uOriginRem;
float maskAt(vec2 local) {
  ivec2 c = uOriginCol + ivec2(floor((uOriginRem + local) / ${CS.toFixed(1)})) - ivec2(uLodMaskWin.xy);
  int w = int(uLodMaskWin.z);
  if (c.x < 0 || c.y < 0 || c.x >= w || c.y >= w) return 0.0;
  return texelFetch(uLodMask, c, 0).r;
}
`;

export const LOD_VERT = `
${FRAME_GLSL}
in float aAlt; in vec4 aColor; in vec4 aAltColor; in vec4 aSeam;
uniform float uSeamDepth;
uniform vec2 uMorph; // blend into the parent from uMorph.x (none) to uMorph.y (all), Chebyshev blocks from the camera
uniform vec3 uCamLevel; // the camera in level-local blocks (not the frame's uCamLocal, shaders/frame.js)
uniform float uCell; // the level's cell width in blocks
${MASK_GLSL}
/**
 * Whether this vertex's face lies wholly under columns that show their chunk (mask fully on): a top whose cell is inside one such
 * column, or a wall with such a column on both sides. Only cells no wider than a column fit in one. A face's four vertices are
 * consecutive (mesh.js: tops corner by corner from (x0, z0) to (x0, z1), (x1, z1), (x1, z0); walls foot a, top a, top b, foot b),
 * so each finds its face's middle from gl_VertexID.
 */
bool hiddenFace(vec2 local, bool wall) {
  if (uCell > ${CS.toFixed(1)}) return false;
  if (wall) {
    vec2 mid = local + aSeam.zw * (0.5 * uCell);
    return min(maskAt(mid - aSeam.xy * 0.25), maskAt(mid + aSeam.xy * 0.25)) >= 1.0;
  }
  int corner = gl_VertexID % 4;
  vec2 from = vec2(corner >= 2 ? 1.0 : 0.0, corner == 1 || corner == 2 ? 1.0 : 0.0);
  return maskAt(local + (vec2(0.5) - from) * uCell) >= 1.0;
}
out vec3 vWorld; out float vDist; out float vDepth; out vec3 vColor; out float vShade; out vec2 vLocal;
flat out float vKind; flat out vec2 vSide; flat out vec3 vNormal; flat out vec3 vUp;
void main() {
  vec3 p = position;
  // a face under the chunks makes no fragments at all: every vertex of it goes to the same point outside the view
  if (hiddenFace(p.xz, aSeam.x != 0.0 || aSeam.y != 0.0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float code = floor(aColor.a * 255.0 + 0.5);
  bool bottom = code >= 4.0;
  vKind = mod(code, 4.0);
  vec2 off = abs(p.xz - uCamLevel.xz);
  float t = clamp((max(off.x, off.y) - uMorph.x) / (uMorph.y - uMorph.x), 0.0, 1.0);
  p.y = mix(p.y, aAlt, t);
  // the lower edge of a wall drops when the column across it shows a chunk (probe a quarter block across, nudged away from the corner)
  if (bottom && maskAt(p.xz + (aSeam.xy + aSeam.zw) * 0.25) > 0.0) p.y -= uSeamDepth;
  if (bottom) p.y -= ${FOOT_OVERLAP.toFixed(3)} + ${FOOT_OVERLAP_PER_BLOCK.toFixed(4)} * length(p - uCamLevel);
  vColor = mix(aColor.rgb, aAltColor.rgb, t);
  vShade = aAltColor.a;
  vSide = aSeam.xy;
  // the face's normal in the world: a second world (the view from space) may turn the whole far land (FarTerrain.group)
  vNormal = normalize(mat3(modelMatrix) * (aSeam.x != 0.0 || aSeam.y != 0.0 ? vec3(aSeam.x, 0.0, aSeam.y) : vec3(0.0, 1.0, 0.0)));
  vUp = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
  vLocal = p.xz;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vWorld = frameFromView(mv.xyz); // the frame position (world minus the render origin, shaders/frame.js): a level sits far out, its model matrix is a huge float
  vDist = length(mv.xyz); vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

export const LOD_FRAG = `
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
${FRAME_GLSL}
uniform float uTime;
uniform float uFarPlane; // the camera's far plane (blocks); huge until the first update, so nothing fades
uniform float uVanish; // a climbing ship: the share of the far land dithered away so the drawn world under it shows through (space/sky.js landVanish)
in vec3 vWorld; in float vDist; in float vDepth; in vec3 vColor; in float vShade; in vec2 vLocal;
flat in float vKind; flat in vec2 vSide; flat in vec3 vNormal; flat in vec3 vUp;
${NOISE_GLSL}
${SKY_GLSL}
${LIGHTING_GLSL}
${MASK_GLSL}
vec3 srgbToLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
/** Threshold of a fixed 4 x 4 ordered dither at this pixel, in (0, 1). */
float bayer4(vec2 frag) {
  ivec2 q = ivec2(mod(frag, 4.0));
  int i = q.x + q.y * 4;
  int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[i]) + 0.5) / 16.0;
}
/** Integer hash of a block, 0..1 (exact far from the origin, unlike sin hashes). */
float blockHash(ivec3 b) {
  uvec3 u = uvec3(b) * uvec3(0x8da6b343u, 0xd8163841u, 0xcb1ab31fu);
  uint h = u.x ^ u.y ^ u.z;
  h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15;
  return float(h & 0xffffu) / 65535.0;
}
void main() {
  bool wall = vSide.x != 0.0 || vSide.y != 0.0;
  // the real chunk is drawn here; a wall survives where it faces a column without one (it closes the step from that side)
  float owner = maskAt(vLocal - vSide * 0.25);
  if (owner > 0.0) {
    float hide = wall ? min(owner, maskAt(vLocal + vSide * 0.25)) : owner;
    if (hide > 0.0 && bayer4(gl_FragCoord.xy) < hide) discard;
  }
  if (uVanish > 0.0 && bayer4(gl_FragCoord.xy) < uVanish) discard;
  if (bayer4(gl_FragCoord.xy) < smoothstep(${EDGE_FADE_FROM.toFixed(2)}, 1.0, vDepth / uFarPlane)) discard;
  vec3 V = (uCamLocal - vWorld) / max(vDist, 0.0001);
  // A wall whose top morphed below its foot (its cell and the one across blend past each other) is turned inside out: it then faces
  // the other way and lies in the plane of the wall the cell across draws there, fighting it in stripes, lit from the wrong side.
  // Seen from behind its own normal it is such a wall: the other wall shows instead.
  if (wall && dot(V, vNormal) < 0.0) discard;
  vec3 N = wall ? normalize(mix(vNormal, vUp, smoothstep(${WALL_FLAT_FROM.toFixed(1)}, ${WALL_FLAT_TO.toFixed(1)}, vDist))) : vNormal;
  vec3 albedo = srgbToLinear(vColor);
  bool water = vKind > 0.5 && vKind < 1.5, ice = vKind > 1.5;
  if (!water) {
    albedo = albedoCeiling(albedo);
    float near = wall ? 0.0 : 1.0 - smoothstep(${SPECKLE_FROM.toFixed(1)}, ${SPECKLE_TO.toFixed(1)}, vDist); // tops only: on tall walls a speckle per block reads as rows of windows
    if (near > 0.0) {
      ivec3 b = ivec3(uOriginCol * ${CS} + ivec2(floor(uOriginRem + vLocal)), 0);
      albedo *= 1.0 + (blockHash(b) * 2.0 - 1.0) * ${SPECKLE.toFixed(2)} * near;
    }
  }
  // open sky everywhere: the chunk shader's light with sky light 1, no block light, no shadow; the cell's shade stands for its crowns' shadows
  vec3 hemi = mix(uGroundAmb, uSkyAmb, N.y * 0.5 + 0.5);
  vec3 light = ambientFloor(hemi + uLightColor * clamp(dot(N, uLightDir), 0.0, 1.0)) * uBrightness;
  vec3 col = albedo * light * vShade;
  if ((water || ice) && !wall) {
    float cosT = clamp(V.y, 0.0, 1.0);
    vec3 R = reflect(-V, N);
    float fres = min(0.03 + 0.97 * pow(1.0 - cosT, 5.0), water ? ${WATER_FRESNEL_MAX.toFixed(2)} : ${ICE_FRESNEL_MAX.toFixed(2)});
    if (water) col *= ${WATER_BODY.toFixed(2)};
    col = mix(col, skyGradient(R), fres);
  }
  col = applyFog(gradeColour(col), vWorld, V, vDist, 1.0);
  outColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
