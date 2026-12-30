/**
 * GLSL for the render origin (origin.js): world positions in a shader are `origin + local`, and the shader only ever holds the small `local` part
 * (the "frame position"). A float32 world position at 1e7 blocks is 1 block wide per step; a frame position is good to 1 / 2000 block anywhere.
 *
 * - `uOrigin` is the origin in whole blocks, `uCamLocal` the camera's frame position (its world position minus the origin, worked out in JS float64).
 * - A vertex gets its frame position from the view-space position that three.js builds in float64 on the CPU (`modelViewMatrix`, camera-relative):
 *   `frameFromView(modelViewMatrix * vec4(position, 1.0))`. Never from `modelMatrix * position` (a float32 world position).
 * - Every uniform that holds a world position must be given as a frame position too (render.js writes them minus the origin).
 * - A hash of a world cell must be a hash of the world's integer cell: add `originCells(scale)` to the cell worked out in the frame.
 */
export const FRAME_GLSL = `
uniform vec3 uCamLocal;
uniform vec3 uOrigin;
/** The frame position of a point from its view-space position. */
vec3 frameFromView(vec3 v) { return transpose(mat3(viewMatrix)) * v + uCamLocal; }
/** The view-space position of a frame position. */
vec3 viewFromFrame(vec3 p) { return mat3(viewMatrix) * (p - uCamLocal); }
/** The frame position of a world point given as (hi, lo) (origin.js splitPoint): exact, and right whatever origin the frame has now. */
vec3 frameFromSplit(vec3 hi, vec3 lo) { return (hi - uOrigin) + lo; }
/** A hash of an integer cell, 0..1 (exact at any distance, unlike a hash of float positions): hashCell2(frame cell + originCells(scale).xz) is the world cell's. */
float hashCell2(ivec2 c) {
  uvec2 q = uvec2(c);
  uint k = q.x * 0x8da6b343u ^ q.y * 0xd8163841u;
  k = (k ^ (k >> 16)) * 0x7feb352du; k = (k ^ (k >> 15)) * 0x846ca68bu; k ^= k >> 16;
  return float(k & 0xffffu) / 65535.0;
}
/** The origin as integer cells of size 1 / scale: cell_in_world = cell_in_frame + originCells(scale) (exact: the origin is a multiple of the origin step). */
ivec3 originCells(float scale) { return ivec3(uOrigin * scale); }
`;
