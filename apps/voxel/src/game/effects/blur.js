/**
 * Motion blur for particles (snow, sprites, fireflies, chips and sparks). Each particle is one quad: its square, swept on the
 * screen from where it was in the last drawn frame to where it is now (its own motion and the camera's), with its opacity multiplied by
 * square size / swept length, so a moving particle spreads the same light over the streak instead of getting brighter. A particle that did
 * not move on screen draws exactly its old square. No extra pass: the stretch happens in the particle's own vertex shader.
 *
 * Use: the particle material takes `motionUniforms(renderer.motion)` and puts STREAK_VERT_GLSL / STREAK_FRAG_GLSL before its main();
 * the vertex shader calls streakCorner(), the fragment shader reads streakCoord() in place of gl_PointCoord and multiplies its alpha by
 * vStreakShare. The geometry is particleQuads(count), per-particle values copied to the four corners (cornerAttributes, uploadCorners).
 */
import * as THREE from "three";

/**
 * A camera that moved more than this many blocks between two drawn frames was placed, not moved (a teleport, a respawn, a portal, a demo
 * start): that frame draws no streaks, or every particle would smear across the screen.
 */
export const CUT_DISTANCE = 8;

/**
 * GLSL for the vertex shader (three's GLSL1 style: `varying`). Needs three's projectionMatrix and viewMatrix.
 * streakCorner(world, prevWorld, sizePx, corner, snap): clip position of one corner of the quad. corner.x: +1 the leading end, -1 the trailing
 * end; corner.y: -1 / +1 across. sizePx: the square's side in pixels. snap: 1 puts the square's centre on the pixel grid (pixel art that
 * steps from pixel to pixel).
 */
export const STREAK_VERT_GLSL = `
uniform mat4 uPrevViewProj;
uniform vec2 uViewPx;
uniform float uStreakOn; // 0 turns every streak off (setting Motion blur)
varying vec4 vStreak; // x: along the motion, pixels from the head (negative toward the tail); y: across, pixels; z: streak length; w: half the square
varying vec2 vStreakDir; // screen direction of the motion (x right, y up)
varying float vStreakShare; // square size / swept size: the opacity factor that keeps the light of a moving particle the same
vec4 streakFrom(vec4 cur, vec4 prv, float sizePx, vec2 corner, float snap) {
  vec2 halfPx = 0.5 * uViewPx;
  vec2 head = cur.xy / max(cur.w, 1e-4) * halfPx;
  if (snap > 0.5) head = floor(head + 0.5);
  // a point behind either camera has no meaningful screen motion
  vec2 moved = cur.w > 0.05 && prv.w > 0.05 ? head - prv.xy / prv.w * halfPx : vec2(0.0);
  moved *= uStreakOn;
  float len = length(moved);
  vec2 dir = len > 0.5 ? moved / len : vec2(1.0, 0.0);
  len = len > 0.5 ? len : 0.0;
  // the square reaches this far along and across a slanted direction (h at 0 degrees, h * 1.41 at 45)
  float h = 0.5 * sizePx, e = h * (abs(dir.x) + abs(dir.y));
  float along = corner.x > 0.0 ? e : -(len + e);
  vec2 px = head + dir * along + vec2(-dir.y, dir.x) * corner.y * e;
  vStreak = vec4(along, corner.y * e, len, h);
  vStreakDir = dir;
  vStreakShare = 2.0 * e / (2.0 * e + len);
  return vec4(px / halfPx * cur.w, cur.z, cur.w);
}
vec4 streakCorner(vec3 world, vec3 prevWorld, float sizePx, vec2 corner, float snap) {
  return streakFrom(projectionMatrix * viewMatrix * vec4(world, 1.0), uPrevViewProj * vec4(prevWorld, 1.0), sizePx, corner, snap);
}`;

/**
 * GLSL: streakCorner for frame positions (the world position minus the render origin: small numbers). Goes after STREAK_VERT_GLSL and FRAME_GLSL
 * (shaders/frame.js, for viewFromFrame) in a shader whose positions are kept relative to the renderer's origin (origin.js).
 */
export const STREAK_FRAME_GLSL = `
uniform mat4 uPrevViewProjFrame; // the previous camera, for frame positions
vec4 streakCornerFrame(vec3 framePos, vec3 prevFramePos, float sizePx, vec2 corner, float snap) {
  return streakFrom(projectionMatrix * vec4(viewFromFrame(framePos), 1.0), uPrevViewProjFrame * vec4(prevFramePos, 1.0), sizePx, corner, snap);
}`;

/**
 * GLSL for the fragment shader. streakCoord(): the coordinate on the particle's square (0..1, y down like gl_PointCoord) of the nearest
 * point of the swept path; outside 0..1 the pixel is not on the particle (discard it).
 */
export const STREAK_FRAG_GLSL = `
varying vec4 vStreak;
varying vec2 vStreakDir;
varying float vStreakShare;
vec2 streakCoord() {
  float u = vStreak.x - clamp(vStreak.x, -vStreak.z, 0.0);
  vec2 off = vStreakDir * u + vec2(-vStreakDir.y, vStreakDir.x) * vStreak.y;
  return vec2(off.x, -off.y) / (2.0 * vStreak.w) + 0.5;
}`;

/**
 * Command (allocates). Quads for `count` particles: 4 corners each (position.xy = corner, -1..1) and 6 indices, draw range 0. Plain quads, not
 * instancing: the software renderer (SwiftShader) runs an instanced draw per instance and took 50 ms for 3000 flakes, against under 10 for the
 * same work as plain quads. Per-particle values go to every corner (cornerAttributes, uploadCorners).
 * @param {number} count
 * @returns {THREE.BufferGeometry}
 */
export function particleQuads(count) {
  const corners = new Float32Array(count * 12), index = new Uint32Array(count * 6);
  for (let i = 0; i < count; i++) {
    corners.set(QUAD_CORNERS, i * 12);
    const b = i * 4;
    index.set([b, b + 1, b + 2, b + 1, b + 3, b + 2], i * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(corners, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.setDrawRange(0, 0);
  return geo;
}
/** The four corners of a particle quad (x along the motion: -1 tail, +1 head; y across), as position xyz. */
const QUAD_CORNERS = [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0];

/**
 * Pure function (writes `out`). Copies per-particle values of particles from..to-1 onto their four corners.
 * @param {Float32Array} src - `size` floats per particle
 * @param {number} size
 * @param {Float32Array} out - 4 * `size` floats per particle
 * @param {number} from @param {number} to
 * @returns {Float32Array} out
 * @example spreadToCorners(new Float32Array([7, 8]), 1, new Float32Array(8), 0, 2) // [7, 7, 7, 7, 8, 8, 8, 8]
 * @example spreadToCorners(new Float32Array([1, 2, 3]), 3, new Float32Array(12), 0, 1) // [1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 2, 3]
 */
export function spreadToCorners(src, size, out, from, to) {
  for (let i = from; i < to; i++) for (let k = 0; k < 4; k++) for (let c = 0; c < size; c++) out[(i * 4 + k) * size + c] = src[i * size + c];
  return out;
}

/**
 * Command (allocates). Per-particle attributes of a particle quad geometry: each gets a per-corner array (4 x its particle array) as a dynamic
 * vertex attribute.
 * @param {THREE.BufferGeometry} geo
 * @param {Object<string, [Float32Array, number]>} arrays - attribute name -> [per-particle array, floats per particle]
 * @returns {Array<{src: Float32Array, size: number, attr: THREE.BufferAttribute}>}
 */
export function cornerAttributes(geo, arrays) {
  return Object.entries(arrays).map(([name, [src, size]]) => {
    const attr = new THREE.BufferAttribute(new Float32Array(src.length * 4), size);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, attr);
    return {src, size, attr};
  });
}

/**
 * Command. Copies the first `n` particles of every attribute onto their corners, uploads that part, and draws `n` quads.
 * @param {THREE.BufferGeometry} geo
 * @param {Array<{src: Float32Array, size: number, attr: THREE.BufferAttribute}>} attrs - from cornerAttributes
 * @param {number} n
 */
export function uploadCorners(geo, attrs, n) {
  for (const {src, size, attr} of attrs) {
    spreadToCorners(src, size, attr.array, 0, n);
    attr.clearUpdateRanges(); attr.addUpdateRange(0, n * 4 * size); attr.needsUpdate = true;
  }
  geo.setDrawRange(0, n * 6);
}

/**
 * Sky streaks (stars, sun, moon): the longest streak, in pixels; a turn shorter than this many pixels draws none; the most samples a sky pixel
 * takes along its streak (a bound on the fragment cost of the sky); and the gap between samples in radians, a little under one star cell
 * (1 / STAR_GRID, shaders/sky.js) so a star's streak has no holes.
 */
export const SKY_STREAK_MAX_PX = 24, SKY_STREAK_MIN_PX = 0.5, SKY_STREAK_MAX_STEPS = 16, SKY_SAMPLE_GAP = 0.004;

/**
 * Pure function. The angle of a rotation matrix.
 * @param {ArrayLike<number>} e - 3x3 elements (three's Matrix3.elements, column-major)
 * @returns {number} radians, 0..PI
 * @example rotationAngle([1, 0, 0, 0, 1, 0, 0, 0, 1]) // 0
 * @example rotationAngle([0, 0, -1, 0, 1, 0, 1, 0, 0]) // PI / 2 (a quarter turn about y)
 */
export function rotationAngle(e) { return Math.acos(Math.min(1, Math.max(-1, (e[0] + e[4] + e[8] - 1) / 2))); }

/**
 * Pure function. How the sky shader draws a streak for a camera turn: the number of samples along the path of a sky point, and the share of
 * the turn those samples cover (the streak is cut to SKY_STREAK_MAX_PX, measured at the middle of the screen). One sample means no streak.
 * @param {number} turn - the camera's turn since the last drawn frame, radians
 * @param {number} pxAngle - angle of one pixel at the middle of the screen, radians
 * @returns {[number, number]} [samples, span]
 * @example skyStreak(0, 0.0013) // [1, 0]
 * @example skyStreak(0.01, 0.0013) // [4, 1] (7.7 px long, one sample per 0.004 rad and one more for the ends)
 * @example skyStreak(0.2, 0.0013) // [9, 0.156] (a fast turn is cut to 24 px, 0.031 rad, of the 0.2)
 */
export function skyStreak(turn, pxAngle) {
  if (turn < pxAngle * SKY_STREAK_MIN_PX) return [1, 0];
  const reach = Math.min(turn, pxAngle * SKY_STREAK_MAX_PX);
  return [Math.min(SKY_STREAK_MAX_STEPS, Math.ceil(reach / SKY_SAMPLE_GAP) + 1), reach / turn];
}

/**
 * Shot streaks (bullets, shells, grenades, rockets): the longest streak in blocks (about a gun tracer's length); a move longer than this in one
 * frame was a placement (a shot that just spawned, a world change), not a flight, and draws no streak.
 */
export const SWEEP_MAX = 2.5, SWEEP_CUT = 8;

/**
 * Pure function. How a box that is `baseLen` long (along its z axis) and sat at `to` is stretched to cover its flight from `from`: its centre,
 * the direction of flight, and the factor for its z scale. The head stays at the box's old head, the tail reaches back up to SWEEP_MAX blocks.
 * A move shorter than the box, or longer than SWEEP_CUT, gives null (no streak).
 * @param {number[]} from - [x, y, z] last frame
 * @param {number[]} to - [x, y, z] now
 * @param {number} baseLen - the box's length along its flight (blocks)
 * @returns {{center: number[], dir: number[], scale: number} | null}
 * @example sweepSpan([0, 0, 0], [0, 0, -1], 0.1) // {center: [0, 0, -0.5], dir: [0, 0, -1], scale: 11}
 * @example sweepSpan([0, 0, 0], [0, 0, -0.05], 0.1) // null (it moved less than its own length)
 * @example sweepSpan([0, 0, 0], [0, 0, -4], 0.1).scale // 26 (cut to 2.5 blocks)
 */
export function sweepSpan(from, to, baseLen) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], len = Math.hypot(...d);
  if (len < baseLen || len > SWEEP_CUT) return null;
  const extra = Math.min(len, SWEEP_MAX), dir = d.map(v => v / len);
  return {center: to.map((v, i) => v - dir[i] * extra / 2), dir, scale: (baseLen + extra) / baseLen};
}

/**
 * Pure function. Which leg of a flight that bounced inside one frame is drawn as the streak: the way in (start to bounce) or the way out
 * (bounce to end), whichever is longer. Returns where the streak starts. No bounce: the start.
 * @param {number[]} start - [x, y, z] last frame
 * @param {number[] | null} bounce - where it last bounced this frame, or null
 * @param {number[]} end - [x, y, z] now
 * @returns {number[]} start or bounce
 * @example streakLeg([0, 0, 0], [0, -3, 0], [1, -3, 0]) // [0, 0, 0] (it came in 3 blocks and left 1: the way in)
 * @example streakLeg([0, 0, 0], [0, -1, 0], [2, 0, 0]) // [0, -1, 0] (the way out is longer)
 * @example streakLeg([0, 0, 0], null, [2, 0, 0]) // [0, 0, 0]
 */
export function streakLeg(start, bounce, end) {
  if (!bounce) return start;
  return Math.hypot(bounce[0] - start[0], bounce[1] - start[1], bounce[2] - start[2]) > Math.hypot(end[0] - bounce[0], end[1] - bounce[1], end[2] - bounce[2]) ? start : bounce;
}

/**
 * Command. Draws a shot's box mesh as the streak of its flight from `from` to `to` (moves it, points it and stretches its z scale), or puts its
 * z scale back when there is no streak. The caller has set the mesh's position to `to` already.
 * @param {THREE.Mesh} mesh - a box whose length runs along z
 * @param {number[]} from @param {number[]} to
 * @param {number} baseLen - the box's length in blocks when not stretched
 * @param {boolean} on - the Motion blur setting
 * @returns {boolean} whether it streaks
 */
export function sweepMesh(mesh, from, to, baseLen, on) {
  const baseZ = mesh.userData.baseZ ??= mesh.scale.z, span = on ? sweepSpan(from, to, baseLen) : null;
  if (!span) { mesh.scale.z = baseZ; return false; }
  mesh.position.set(...span.center);
  mesh.lookAt(span.center[0] + span.dir[0], span.center[1] + span.dir[1], span.center[2] + span.dir[2]);
  mesh.scale.z = baseZ * span.scale;
  return true;
}

/**
 * The camera of the last drawn frame, for the streaks. The renderer calls begin() before it draws and end() after; particle systems
 * register onEnd() to copy their positions into their "previous" arrays at that moment.
 */
export class MotionFrame {
  /** @param {object} uniforms - the renderer's shared uniforms; uPrevViewProj and uViewPx are added */
  constructor(uniforms) {
    this.prev = uniforms.uPrevViewProj = {value: new THREE.Matrix4()};
    this.prevFrame = uniforms.uPrevViewProjFrame = {value: new THREE.Matrix4()}; // `prev` times the translation by the render origin (begin)
    this.shift = new THREE.Matrix4();
    this.view = uniforms.uViewPx = {value: new THREE.Vector2(1, 1)};
    this.on = uniforms.uStreakOn = {value: 1};
    /** For the sky (stars, sun, moon): the camera's turn since the last frame as a rotation of directions (uSkyTurn), and [samples, span] of the streak (uSkyStreak). */
    this.turn = uniforms.uSkyTurn = {value: new THREE.Matrix3()};
    this.sky = uniforms.uSkyStreak = {value: new THREE.Vector2(1, 0)};
    this.nowRot = new THREE.Matrix3(); this.prevRot = new THREE.Matrix3();
    this.now = new THREE.Matrix4();
    this.lastPos = new THREE.Vector3();
    this.started = false;
    this.enabled = true;
    this.listeners = [];
  }

  /** The uniforms a particle material shares (the same objects, so they follow every frame). */
  get uniforms() { return {uPrevViewProj: this.prev, uPrevViewProjFrame: this.prevFrame, uViewPx: this.view, uStreakOn: this.on}; }

  /** Command. Turns every streak on or off at once (setting Motion blur); off draws every particle as its plain square. @param {boolean} on */
  setEnabled(on) { this.on.value = on ? 1 : 0; this.enabled = on; }

  /**
   * Command. Before drawing: the camera matrices are final. A first frame or a camera cut makes the previous view the current one (no streaks).
   * @param {THREE.Camera} camera - with matrixWorldInverse up to date
   * @param {number} width @param {number} height - drawing buffer size in pixels
   * @param {number[]} origin - the render origin [x, y, z] (render.js): the previous camera is also given for frame positions
   */
  begin(camera, width, height, origin) {
    this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.nowRot.setFromMatrix4(camera.matrixWorldInverse);
    if (!this.started || camera.position.distanceTo(this.lastPos) > CUT_DISTANCE) { this.prev.value.copy(this.now); this.prevRot.copy(this.nowRot); }
    this.view.value.set(width, height);
    this.prevFrame.value.copy(this.prev.value).multiply(this.shift.makeTranslation(...origin));
    // a sky direction d seen now at view v = nowRot d was at prevRot^T v last frame: turn = prevRot^T nowRot
    this.turn.value.copy(this.prevRot).transpose().multiply(this.nowRot);
    const pxAngle = 2 / (camera.projectionMatrix.elements[5] * height);
    this.sky.value.set(...(this.enabled ? skyStreak(rotationAngle(this.turn.value.elements), pxAngle) : [1, 0]));
  }

  /** Command. After drawing: this frame becomes the previous one, and every registered particle system copies its positions. */
  end(camera) {
    this.prev.value.copy(this.now);
    this.prevRot.copy(this.nowRot);
    this.lastPos.copy(camera.position);
    this.started = true;
    for (const fn of this.listeners) fn();
  }

  /** Command. Registers a function called after every drawn frame. @param {() => void} fn */
  onEnd(fn) { this.listeners.push(fn); }

  /** Command. Removes a function given to onEnd (a particle system that is disposed). @param {() => void} fn */
  offEnd(fn) { this.listeners = this.listeners.filter(f => f !== fn); }
}
