/**
 * Drawing of the Portal Gun's portals (portals.js). Each portal is a square-pixel frame around an opening. The opening shows a live view
 * of the world seen out of the other portal: the scene is drawn again from a virtual camera (the player's camera carried
 * through the pair, with the plane of the exit portal as an oblique near plane so nothing behind it shows), into a target the
 * size of the opening's screen rectangle, one texel per screen pixel, so the view through matches the world around it exactly.
 *
 * Cost scales with the sliver shown (owner msg 168: "When I look at the portal I only see a thin sliver of the world. Why is it
 * lagging?"). A view is drawn only when the opening is on screen, in a section the eye can see (cull.js), and at least
 * MIN_VIEW_PIXELS across; its projection is cropped to the opening's rectangle; and only the chunk sections inside that cropped
 * frustum, in front of the exit plane and reachable through open cells from the exit's own section are drawn (one walk per exit,
 * kept until the world changes). Before this the pass drew every section of every column (a column's bounding sphere is as tall
 * as the column, so a narrow frustum still met almost all of them).
 *
 * Depth of recursion: one level. A portal seen inside its partner's view (looking through blue you see red) gets a live view of its
 * own, drawn first from the virtual camera carried through the pair once more, into a third target the size of its rectangle in the
 * view; deeper than that it shows its rings. Each level is one more scene pass, so the second level is drawn only when that inner
 * opening is at least MIN_VIEW_PIXELS across, and a third is never drawn: the rings at the bottom of a tunnel are what bounds the cost.
 * Without a live view (Fast quality, one portal only, too small, seen from behind) the opening shows animated square rings.
 *
 * A portal whose partner opened on another world (setFar, portalgun/far.js) shows that world: the same virtual camera, placed in the far
 * world's coordinates, draws the far side's own land and sky (FarSide.draw). No inner level there: the near portal is not in that world.
 */
import * as THREE from "three";
import {PORTAL_W, PORTAL_H, PORTAL_COLORS, PORTAL_NEAR, mapVector, mapPoint, toLocal} from "../portals.js";
import {CS, sectionOf} from "../constants.js";
import {joinRuns, reachableSections, inBox} from "../cull.js";
import {PostPass} from "./post.js";
import {NOISE_GLSL} from "./common.js";

/** Pixels per block of the frame art, and the frame width in blocks (4 pixels). */
const PIXELS_PER_BLOCK = 16, FRAME_WIDTH = 4 / PIXELS_PER_BLOCK;
/**
 * The quad stands this far off the wall (blocks) and is drawn with a depth offset, so it never fights the wall's depth. It must stay well
 * inside NEAR_CLEAR - PORTAL_NEAR (portals.js): an eye that close to the plane still has the quad beyond its near plane.
 */
const LIFT = 0.002;
/** Depth offset of the quad (polygonOffset factor and units, toward the camera): wins against the wall face it lies on. */
const DEPTH_OFFSET = -2;
/** Portal targets are allocated in multiples of this many pixels (so they are rarely recreated); the view uses the corner it needs. */
const VIEW_STEP = 64;
/** The view covers the opening's screen rectangle plus this many pixels on every side (the edge shimmer reads a pixel or two outside). */
const RECT_PAD_PX = 3;
/**
 * A portal whose screen rectangle is narrower than this many pixels on either side shows its rings: a view that small shows nothing
 * anyone can read, and every live view costs a scene pass. This, not a distance, is what limits live views.
 */
const MIN_VIEW_PIXELS = 6;
/** A corner closer than this in clip-space w counts as behind the camera. */
const MIN_W = 0.05;
/** The camera must be at least this far in front of a portal plane (blocks) for a live view. */
const MIN_FRONT = 0.02;
/** Within this many blocks of an opening (around its rectangle and off its plane) the camera uses PORTAL_NEAR as its near plane. */
const NEAR_REACH = 0.6;
/** Seconds the opening animation takes (shaders/portal.js uAge), and the corner cut of the portal's shape in blocks. */
export const OPEN_SECONDS = 0.38;
const CHAMFER = 0.25;
/** Glow strength of the bright inner pixels of the frame (above 1 so Fancy bloom picks them up). */
const GLOW = 2.4;
/**
 * A ring gate's horizon (portal frames with `gate: true`, gates/portal.js) is drawn without a frame (the ring blocks are the frame), on both faces: a
 * rippling pale blue water, and through it, when a live view is drawn, the far world, displaced by the ripple by up to RIPPLE_PIXELS and tinted GATE_TINT.
 */
const RIPPLE_PIXELS = 3.0, GATE_TINT = 0.3;

const VERT = `
out vec2 vLocal;
void main() { vLocal = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const FRAG = `
precision highp float;
layout(location = 0) out highp vec4 outColor;
#define gl_FragColor outColor
uniform sampler2D uView;
uniform vec2 uHalf;
uniform vec4 uRect;   // view's screen corner in pixels (xy) and its target's size in pixels (zw): one texel per screen pixel
uniform vec3 uColor;
uniform float uTime, uLive, uSeed, uAge, uGate;
in vec2 vLocal;
${NOISE_GLSL}
const float PPB = ${PIXELS_PER_BLOCK.toFixed(1)};
const float OPEN_TIME = ${OPEN_SECONDS.toFixed(2)}, CHAMFER = ${CHAMFER.toFixed(3)}, FRAME = ${FRAME_WIDTH.toFixed(4)};
const float RIPPLE_PX = ${RIPPLE_PIXELS.toFixed(1)}, GATE_TINT = ${GATE_TINT.toFixed(2)};
const vec3 GATE_DEEP = vec3(0.04, 0.2, 0.45), GATE_LIGHT = vec3(0.45, 0.88, 1.0);
// the gate's water: two crossing waves and rings from the middle in the portal's own pixel steps, a bright lip at the ring, now and then a spark
vec3 gateWater(vec2 q, vec2 cell, float edge, float flash) {
  float r = length(q / uHalf);
  float w = 0.5 + 0.25 * sin(q.y * 7.0 + uTime * 1.9) + 0.25 * sin(q.x * 9.0 - uTime * 1.4 + q.y * 3.0);
  float rings = 0.5 + 0.5 * sin(r * 16.0 - uTime * 3.0);
  vec3 col = mix(GATE_DEEP, GATE_LIGHT, clamp(0.55 * w + 0.35 * rings * (1.0 - 0.4 * r), 0.0, 1.0));
  col += GATE_LIGHT * 1.6 * step(edge, 1.5 / PPB);
  col += vec3(1.0) * step(0.985, hash21(cell + floor(uTime * 7.0)));
  return col + GATE_LIGHT * 2.0 * flash;
}
// blocks past the edge of a rectangle with its corners cut at 45 degrees (the portal's own shape: never an oval); negative inside
float cutBox(vec2 a, vec2 h) { return max(max(a.x - h.x, a.y - h.y), (a.x + a.y - h.x - h.y + CHAMFER) * 0.7071); }
// ease out with a small overshoot: the opening snaps past full size and settles
float backOut(float t) { float c = 1.7; t = clamp(t, 0.0, 1.0) - 1.0; return 1.0 + (c + 1.0) * t * t * t + c * t * t; }
void main() {
  vec2 cell = floor(vLocal * PPB);
  vec2 q = (cell + 0.5) / PPB, a = abs(q);
  float open = clamp(uAge / OPEN_TIME, 0.0, 1.0);
  // the opening irises out from a slit: its height first, then its width, both overshooting a little
  vec2 h = uHalf * vec2(max(0.04, backOut(open * 1.6 - 0.35)), max(0.08, backOut(open * 1.8)));
  float past = cutBox(a, h);
  if (past > (uGate > 0.5 ? 0.0 : FRAME * min(1.0, open * 3.0))) discard;   // the frame grows with the opening (a gate has none: the ring blocks are its frame)
  float flash = 1.0 - open;                         // the whole portal flares while it opens
  vec3 col;
  if (past >= 0.0) {
    float ring = floor(past * PPB);                  // 0 = pixel touching the opening, 3 = outer pixel
    float n = hash21(cell + uSeed);
    vec3 metal = mix(vec3(0.03, 0.04, 0.05), vec3(0.11, 0.13, 0.15), n);
    float sweep = step(fract((cell.x + cell.y) / 24.0 - uTime * 0.35), 0.14);   // a diagonal band of light runs over the frame
    if (ring < 0.5) col = uColor * (${GLOW.toFixed(1)} + 4.0 * flash);
    else if (ring < 1.5) col = mix(metal, uColor, 0.45 + 0.4 * sweep + 0.5 * flash);
    else col = metal + uColor * (0.18 * sweep * (1.0 - ring / 6.0) + 0.06 * step(0.86, n) + 0.8 * flash);
  } else {
    float edge = -past;                               // blocks to the opening's edge
    if (uGate > 1.5) {   // a door (the Tardis's, tardis/manager.js): no frame and no water, only the view through it, a soft light until it is live, and a flare while it opens
      vec3 view = uLive > 0.5 ? texture(uView, (gl_FragCoord.xy - uRect.xy) / uRect.zw).rgb : vec3(0.55, 0.65, 0.8);
      outColor = vec4(mix(view, vec3(0.7, 0.85, 1.0), flash), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
      return;
    }
    if (uGate > 0.5) {
      vec3 wave = gateWater(q, cell, edge, flash);
      if (uLive > 0.5) {
        vec2 ripple = RIPPLE_PX * vec2(sin(q.y * 9.0 + uTime * 2.1) + sin(q.x * 6.0 - uTime * 1.7), cos(q.x * 8.0 + uTime * 1.9) + sin(q.y * 5.0 + uTime * 1.3));
        vec3 view = texture(uView, (gl_FragCoord.xy - uRect.xy + ripple) / uRect.zw).rgb;
        wave = mix(wave, mix(view, wave, GATE_TINT + 0.1 * sin(uTime * 2.0 + q.y * 4.0)), smoothstep(0.55, 1.0, open));
      }
      outColor = vec4(wave, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
      return;
    }
    float rings = cutBox(a, uHalf) / max(uHalf.x, uHalf.y);
    float v = step(0.5, fract(rings * 4.0 - uTime * 0.5));
    float n = hash21(cell + floor(uTime * 3.0));
    vec3 swirl = uColor * (0.1 + 0.4 * v + 0.12 * step(0.8, n) + 1.5 * flash);
    if (uLive > 0.5) {
      float jitter = step(0.5, hash21(cell + floor(uTime * 6.0))) * step(edge, 2.0 / PPB);
      vec2 uv = (gl_FragCoord.xy - uRect.xy + jitter * vec2(2.0, -2.0)) / uRect.zw;
      col = texture(uView, uv).rgb;
      col = mix(col, uColor * 1.4, step(edge, 1.0 / PPB) * 0.5);
      col = mix(swirl, col, smoothstep(0.55, 1.0, open)); // the view fades in as the opening settles
    } else col = swirl;
  }
  outColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

/**
 * Command. Narrows a projection matrix to a rectangle of the screen [x0, y0, x1, y1] (normalised device coordinates), so the view
 * covers only that rectangle at full density and everything outside it is culled. Mutates the matrix.
 */
function cropProjection(matrix, [x0, y0, x1, y1]) {
  const m = matrix.elements, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
  for (let col = 0; col < 4; col++) {
    m[col * 4] = (m[col * 4] - cx * m[col * 4 + 3]) / hx;
    m[col * 4 + 1] = (m[col * 4 + 1] - cy * m[col * 4 + 3]) / hy;
  }
}

/**
 * Pure function. The rectangle [x0, y0, x1, y1] in whole pixels of a W x H view that a portal's quad covers (padded by RECT_PAD_PX, clipped
 * to the view), or null when it is off the view or its quad is narrower than MIN_VIEW_PIXELS either way (before the padding). A portal
 * reaching behind the camera gets the whole view.
 *
 * @param {{c: number[], r: number[], u: number[], w?: number, h?: number}} P - portal frame (centre, right, up) and opening size (the Portal Gun's, PORTAL_W by PORTAL_H, when missing)
 * @param {THREE.Matrix4} viewProj - projection times view inverse of the camera
 * @param {number} W @param {number} H - view size in pixels
 * @returns {number[]|null}
 * @example // a portal 4 blocks ahead of a 90-degree camera at the origin, looking down -z, in a 100 x 100 view:
 * // viewRect({c: [0, 0, -4], r: [1, 0, 0], u: [0, 1, 0]}, proj * view, 100, 100) // [37, 31, 63, 69]: 1.5 x 2.5 blocks with the frame at 12.5 px per block, padded by 3
 */
export function viewRect(P, viewProj, W, H) {
  const m = viewProj.elements, half = [(P.w ?? PORTAL_W) / 2 + FRAME_WIDTH, (P.h ?? PORTAL_H) / 2 + FRAME_WIDTH];
  let x0 = 1, y0 = 1, x1 = -1, y1 = -1;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const p = [0, 1, 2].map(k => P.c[k] + P.r[k] * sx * half[0] + P.u[k] * sy * half[1]);
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (w < MIN_W) return [0, 0, W, H];
    const x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if ((x1 - x0) / 2 * W < MIN_VIEW_PIXELS || (y1 - y0) / 2 * H < MIN_VIEW_PIXELS) return null;
  const px0 = Math.max(0, Math.floor((x0 + 1) / 2 * W) - RECT_PAD_PX), px1 = Math.min(W, Math.ceil((x1 + 1) / 2 * W) + RECT_PAD_PX);
  const py0 = Math.max(0, Math.floor((y0 + 1) / 2 * H) - RECT_PAD_PX), py1 = Math.min(H, Math.ceil((y1 + 1) / 2 * H) + RECT_PAD_PX);
  return px1 > px0 && py1 > py0 ? [px0, py0, px1, py1] : null;
}

/**
 * Pure function. A pixel rectangle of a W x H view in normalised device coordinates.
 * @example rectNdc([0, 25, 50, 100], 100, 100) // [-1, -0.5, 0, 1]
 */
export function rectNdc([x0, y0, x1, y1], W, H) { return [x0 / W * 2 - 1, y0 / H * 2 - 1, x1 / W * 2 - 1, y1 / H * 2 - 1]; }

/** Command. A camera whose matrices are set by hand (PortalViews.placeCamera), with room for its cropped projection. */
function virtualCamera() {
  const v = new THREE.PerspectiveCamera();
  v.matrixAutoUpdate = false; v.matrixWorldAutoUpdate = false;
  v.userData.cropped = new THREE.Matrix4();
  return v;
}

/** One portal's drawing state. */
class PortalView {
  /**
   * @param {object} P - portal frame from portals.js
   * @param {number} index - 0 or 1 (colour)
   */
  constructor(P, index) {
    this.P = P;
    this.targets = [null, null];
    this.read = 0;
    /** Target of the view through this portal as seen inside its partner's view (one level down; see the file header). */
    this.inner = null;
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, side: P.gate ? THREE.DoubleSide : THREE.FrontSide,
      polygonOffset: true, polygonOffsetFactor: DEPTH_OFFSET, polygonOffsetUnits: DEPTH_OFFSET,
      uniforms: {
        uView: {value: null}, uRect: {value: new THREE.Vector4(0, 0, 1, 1)}, uHalf: {value: new THREE.Vector2(P.w / 2, P.h / 2)},
        uColor: {value: new THREE.Vector3(...PORTAL_COLORS[index])}, uTime: {value: 0}, uLive: {value: 0}, uSeed: {value: index * 31.7}, uAge: {value: 0}, uGate: {value: P.door ? 2 : P.gate ? 1 : 0},
      },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(P.w + 2 * FRAME_WIDTH, P.h + 2 * FRAME_WIDTH), this.material);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrix.makeBasis(new THREE.Vector3(...P.r), new THREE.Vector3(...P.u), new THREE.Vector3(...P.n))
      .setPosition(P.c[0] + P.n[0] * LIFT, P.c[1] + P.n[1] * LIFT, P.c[2] + P.n[2] * LIFT);
    this.mesh.frustumCulled = false;
    this.sphere = new THREE.Sphere(new THREE.Vector3(...P.c), Math.hypot(P.w + 2 * FRAME_WIDTH, P.h + 2 * FRAME_WIDTH) / 2); // half the diagonal of the opening plus frame: whether the portal is on screen
    /** Section of the cell in front of the opening: the eye must see it for a live view, and the walk for views out of this portal starts there. */
    this.section = [0, 1, 2].map(k => sectionOf(Math.floor(P.c[k] + P.n[k] * 0.5)));
  }

  /** Command. Frees the targets, material and geometry. */
  dispose() { for (const t of [...this.targets, this.inner]) t?.dispose(); this.material.dispose(); this.mesh.geometry.dispose(); }
}

export class PortalViews {
  /** @param {import("../render.js").Renderer} renderer */
  constructor(renderer) {
    this.renderer = renderer;
    this.group = new THREE.Group();
    renderer.scene.add(this.group);
    this.views = [null, null];
    /** Far sides per slot (portalgun/far.js FarSide): the slot's portal is on another world, drawn through the other slot's portal. */
    this.farSides = [null, null];
    /** Virtual cameras: one level through a pair, and two levels (a portal seen inside its partner's view). */
    this.camera = virtualCamera(); this.innerCamera = virtualCamera();
    this.frustum = new THREE.Frustum();
    /** Projection times view inverse: of the player's camera (eyeViewProj), and scratch for the virtual cameras (viewProj). */
    this.eyeViewProj = new THREE.Matrix4(); this.viewProj = new THREE.Matrix4();
    this.size = new THREE.Vector2();
    this.scratch = {x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), plane: new THREE.Plane(), clip: new THREE.Vector4(), q: new THREE.Vector4(), n: new THREE.Vector3(), c: new THREE.Vector3(), box: new THREE.Box3()};
    this.hdr = PostPass.supported(renderer.gl);
    /** The camera's usual near plane, used away from openings. */
    this.defaultNear = renderer.camera.near;
    this.viewFrustum = new THREE.Frustum();
    /** Walks out of each exit section (key -> {box, reached}), valid for one world.cullVersion. */
    this.walks = new Map(); this.walkVersion = -1;
    /** Numbers of the last frame, for tests: live views drawn (inner ones among them) and chunk sections drawn in them. */
    this.numbers = {views: 0, inner: 0, sections: 0};
  }

  /** Command. Replaces the portals drawn (a list of two portal frames or nulls). */
  setPortals(list) {
    for (let i = 0; i < 2; i++) {
      if (this.views[i]?.P === list[i]) continue; // unchanged: keeps its targets and its opening animation
      if (this.views[i]) { this.group.remove(this.views[i].mesh); this.views[i].dispose(); }
      this.views[i] = list[i] ? new PortalView(list[i], i) : null;
      if (this.views[i]) { this.views[i].born = this.renderer.time; this.group.add(this.views[i].mesh); }
    }
  }

  /** Command. Sets the far side of a slot (a FarSide, or null): the other slot's portal then shows that world. */
  setFar(slot, side) { this.farSides[slot] = side; }

  /** Query. Number of portals placed. */
  get count() { return this.views.filter(Boolean).length; }

  /** Command. (Re)creates a view's two targets when the screen size changed. */
  ensureTargets(view, w, h) {
    if (view.targets[0]?.width === w && view.targets[0]?.height === h) return;
    for (let k = 0; k < 2; k++) view.targets[k] = this.resized(view.targets[k], w, h);
    view.material.uniforms.uView.value = view.targets[view.read].texture;
  }

  /** Command. A target of at least w x h pixels in multiples of VIEW_STEP: `old` when it already is that size, else a new one (old is freed). */
  resized(old, w, h) {
    const tw = Math.ceil(w / VIEW_STEP) * VIEW_STEP, th = Math.ceil(h / VIEW_STEP) * VIEW_STEP;
    if (old?.width === tw && old?.height === th) return old;
    old?.dispose();
    return new THREE.WebGLRenderTarget(tw, th, {type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter});
  }

  /**
   * Command. Draws the live view of every portal that is on screen. Call after the camera is placed and before the main draw.
   * @param {THREE.PerspectiveCamera} cam - the player's camera
   * @param {boolean} live - false at Fast quality: portals show their rings
   * @param {number} time
   */
  update(cam, live, time) {
    const [a, b] = this.views;
    this.nearPlane(cam);
    if (!a && !b) return;
    const gl = this.renderer.gl;
    gl.getDrawingBufferSize(this.size);
    this.eyeViewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.eyeViewProj);
    const eye = [cam.position.x, cam.position.y, cam.position.z], cull = this.renderer.cull;
    this.numbers = {views: 0, inner: 0, sections: 0};
    for (const v of this.views) if (v) { const u = v.material.uniforms; u.uTime.value = time; u.uAge.value = time - v.born; u.uLive.value = 0; }
    if (!live) return;
    for (const [i, src, dst] of [[0, a, b], [1, b, a]]) {
      const far = dst ? null : this.farSides[1 - i];
      if (!src || src.P.sealed || !(dst || far?.ready) || toLocal(src.P, eye)[2] <= MIN_FRONT || !this.frustum.intersectsSphere(src.sphere) || !cull.sees(...src.section)) continue;
      const px = viewRect(src.P, this.eyeViewProj, this.size.x, this.size.y);
      if (!px) continue;
      const u = src.material.uniforms, w = px[2] - px[0], h = px[3] - px[1];
      this.ensureTargets(src, w, h);
      const target = src.targets[1 - src.read];
      this.placeCamera(this.camera, src.P, dst?.P ?? far.P, cam, cam.projectionMatrix, rectNdc(px, this.size.x, this.size.y));
      if (far) this.drawFar(far, target, w, h);
      else this.drawNear(src, dst, target, w, h);
      src.read = 1 - src.read;
      u.uView.value = src.targets[src.read].texture; u.uRect.value.set(px[0], px[1], target.width, target.height); u.uLive.value = 1;
      this.numbers.views++;
    }
    gl.setRenderTarget(null);
  }

  /** Command. Draws the far world through a portal into the w x h corner of `target`, from this.camera (placed in that world). */
  drawFar(far, target, w, h) {
    target.viewport.set(0, 0, w, h); target.scissor.set(0, 0, w, h); target.scissorTest = true;
    this.renderer.gl.setRenderTarget(target);
    this.renderer.gl.clear();
    far.draw(this.camera);
  }

  /** Command. Draws the view through src (out of dst, this world) into the w x h corner of `target`, with one inner level (file header). */
  drawNear(src, dst, target, w, h) {
    // one level down: src as seen inside this view (its own view, out of dst again), drawn first and shown on src's quad in this view
    const u = src.material.uniforms, inner = this.innerRect(src, w, h);
    if (inner) {
      const iw = inner[2] - inner[0], ih = inner[3] - inner[1];
      src.inner = this.resized(src.inner, iw, ih);
      this.placeCamera(this.innerCamera, src.P, dst.P, this.camera, this.camera.userData.cropped, rectNdc(inner, w, h));
      this.drawView(dst, this.innerCamera, src.inner, iw, ih); // src's quad shows its rings here (uLive is 0 until below)
      u.uView.value = src.inner.texture; u.uRect.value.set(inner[0], inner[1], src.inner.width, src.inner.height); u.uLive.value = 1;
      this.numbers.views++; this.numbers.inner++;
    }
    this.drawView(dst, this.camera, target, w, h);
  }

  /**
   * Query. The rectangle, in pixels of src's view (w x h), that src's own opening covers when seen from this.camera (placed for that
   * view), or null when it does not show there or is under MIN_VIEW_PIXELS (then it shows its rings).
   */
  innerRect(src, w, h) {
    const v = this.camera, e = v.matrixWorld.elements;
    if (toLocal(src.P, [e[12], e[13], e[14]])[2] <= MIN_FRONT) return null;
    this.viewProj.multiplyMatrices(v.projectionMatrix, v.matrixWorldInverse);
    this.viewFrustum.setFromProjectionMatrix(this.viewProj);
    return this.viewFrustum.intersectsSphere(src.sphere) ? viewRect(src.P, this.viewProj, w, h) : null;
  }

  /**
   * Command. Near an opening the camera's near plane moves in to PORTAL_NEAR (the teleport keeps the eye NEAR_CLEAR off the plane,
   * portals.js), so stepping through never shows the inside of the wall; elsewhere it is the usual one (depth precision).
   */
  nearPlane(cam) {
    const eye = [cam.position.x, cam.position.y, cam.position.z];
    const close = this.views.some(v => {
      if (!v) return false;
      const [x, y, z] = toLocal(v.P, eye);
      return Math.abs(x) < v.P.w / 2 + NEAR_REACH && Math.abs(y) < v.P.h / 2 + NEAR_REACH && Math.abs(z) < NEAR_REACH;
    });
    const near = close ? PORTAL_NEAR : this.defaultNear;
    if (cam.near !== near) { cam.near = near; cam.updateProjectionMatrix(); }
  }

  /**
   * Command. Places the virtual camera `v`: `cam` carried through the pair (into frame A, out of frame B), its projection `proj` (cam's, without
   * the oblique near plane) cropped to the rectangle `rect` of cam's view (normalised device coordinates), with the exit's plane as near plane.
   * Keeps the cropped projection before the oblique plane in v.userData.cropped, for a camera placed from this one.
   */
  placeCamera(v, A, B, cam, proj, rect) {
    const s = this.scratch;
    cam.matrixWorld.extractBasis(s.x, s.y, s.z);
    const map = vec => new THREE.Vector3(...mapVector(A, B, [vec.x, vec.y, vec.z]));
    const e = cam.matrixWorld.elements, pos = mapPoint(A, B, [e[12], e[13], e[14]]);
    v.matrixWorld.makeBasis(map(s.x), map(s.y), map(s.z)).setPosition(pos[0], pos[1], pos[2]);
    v.matrix.copy(v.matrixWorld);
    v.matrixWorldInverse.copy(v.matrixWorld).invert();
    v.near = cam.near; v.far = cam.far; v.fov = cam.fov; v.aspect = cam.aspect;
    v.userData.cropped.copy(proj);
    cropProjection(v.userData.cropped, rect);
    v.projectionMatrix.copy(v.userData.cropped);
    this.obliqueNearPlane(v, B);
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
  }

  /** Command. Draws the world as the placed camera `v` sees it out of `dst` into the w x h corner of `target`. */
  drawView(dst, v, target, w, h) {
    const gl = this.renderer.gl;
    target.viewport.set(0, 0, w, h); target.scissor.set(0, 0, w, h); target.scissorTest = true;
    this.viewFrustum.setFromProjectionMatrix(this.viewProj.multiplyMatrices(v.projectionMatrix, v.matrixWorldInverse)); // its near plane is the exit's plane
    this.chooseSections(this.viewFrustum, dst);
    this.renderer.useChunkGroups("portal");
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(this.renderer.scene, v);
  }

  /**
   * Query. The walk of the cave culling (cull.js) out of a portal's front section: the sections a line through its opening can
   * reach. Kept per section until the world changes (the exit does not move, so this runs once per exit, not once per frame).
   * @returns {{box: object, reached: Uint8Array}|null} null without a world
   */
  walkFrom(view) {
    const world = this.renderer.cull.world;
    if (!world) return null;
    if (world.cullVersion !== this.walkVersion) { this.walks.clear(); this.walkVersion = world.cullVersion; }
    const [cx, sy, cz] = view.section, key = `${cx},${sy},${cz},${world.viewDistance}`;
    let walk = this.walks.get(key);
    if (!walk) {
      const box = world.cullBox(cx, cz, sy * CS, this.renderer.camera.far);
      walk = {box, reached: reachableSections(box, view.section, (x, y, z) => world.sectionJoins(x, y, z))};
      this.walks.set(key, walk);
    }
    return walk;
  }

  /**
   * Command. Writes `userData.portal` of every chunk mesh: the geometry groups of its sections that touch `frustum` (the view's
   * cropped, oblique frustum: its near plane is the exit's plane, so sections wholly behind the exit go too) and that the walk out
   * of the exit reaches. A whole column is skipped by one box test first.
   */
  chooseSections(frustum, dst) {
    const world = this.renderer.cull.world, box = this.scratch.box, walk = this.walkFrom(dst);
    if (!world) return;
    const inWalk = (cx, sy, cz) => !walk || cx < walk.box.x0 || cx >= walk.box.x0 + walk.box.w || cz < walk.box.z0 || cz >= walk.box.z0 + walk.box.d || inBox(walk.box, walk.reached, cx, sy, cz);
    let drawn = 0;
    for (const col of world.columns.values()) {
      if (!col.meshes) continue;
      const x0 = col.cx * CS, z0 = col.cz * CS;
      let lo = Infinity, hi = -Infinity;
      for (const mesh of col.meshes.children) { const r = mesh.userData.ranges; if (r?.length) { lo = Math.min(lo, r[0].sy); hi = Math.max(hi, r[r.length - 1].sy); } }
      box.min.set(x0, lo * CS, z0); box.max.set(x0 + CS, (hi + 1) * CS, z0 + CS);
      const columnSeen = lo <= hi && frustum.intersectsBox(box);
      for (const mesh of col.meshes.children) {
        const ud = mesh.userData;
        if (!ud.ranges) continue;
        ud.portal = !columnSeen ? [] : joinRuns(ud.ranges, r => {
          box.min.set(x0, r.sy * CS, z0); box.max.set(x0 + CS, (r.sy + 1) * CS, z0 + CS);
          const on = frustum.intersectsBox(box) && inWalk(col.cx, r.sy, col.cz);
          if (on) drawn++;
          return on;
        });
      }
    }
    this.numbers.sections += drawn;
  }

  /**
   * Command. Turns the camera's near plane into the exit portal's plane (Lengyel's oblique clipping), so geometry between the
   * virtual camera and the exit portal (the wall the exit sits in) is not drawn.
   */
  obliqueNearPlane(cam, P) {
    const s = this.scratch, m = cam.projectionMatrix.elements;
    s.plane.setFromNormalAndCoplanarPoint(s.n.set(...P.n), s.c.set(...P.c)).applyMatrix4(cam.matrixWorldInverse);
    s.clip.set(s.plane.normal.x, s.plane.normal.y, s.plane.normal.z, s.plane.constant);
    s.q.set((Math.sign(s.clip.x) + m[8]) / m[0], (Math.sign(s.clip.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]);
    s.clip.multiplyScalar(2 / s.clip.dot(s.q));
    m[2] = s.clip.x; m[6] = s.clip.y; m[10] = s.clip.z + 1; m[14] = s.clip.w;
  }

  /** Command. Frees everything. */
  dispose() { this.setPortals([null, null]); this.renderer.scene.remove(this.group); }
}
