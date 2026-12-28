/**
 * Camera math for the viewport. A view is a plain state, independent of the projection:
 *
 *   {target: Vector3, quaternion: Quaternion, height: number, persp: number}
 *
 * target: the point the view orbits and centres; quaternion: camera orientation (camera looks along its local -Z, local
 * +Y is screen up); height: world size of the viewport's height at the target (mm); persp: 1 = perspective, 0 =
 * orthographic, in between = a narrowing field of view (a dolly zoom), so switching projection animates smoothly.
 * Every function here returns new objects; none mutates its inputs unless it says "Command".
 */
import * as THREE from "three";

export const FOV_DEGREES = 35;  // perspective vertical field of view: a calm, product-shot lens
const MIN_FOV_DEGREES = 0.5;  // persp 0+ε renders through this fov; distortion within the model is then invisible
const NEAR_FRACTION = 0.01;  // the near plane never comes closer than 1% of the target distance (keeps depth precision)
const DEPTH_MARGIN = 2;  // near/far keep this many content radii of room around the content

/** Standard views: back = direction from the target to the camera, up = screen up. Z-up world; front looks along +Y. */
export const STANDARD_VIEWS = {
  front: {back: [0, -1, 0], up: [0, 0, 1]},
  back: {back: [0, 1, 0], up: [0, 0, 1]},
  right: {back: [1, 0, 0], up: [0, 0, 1]},
  left: {back: [-1, 0, 0], up: [0, 0, 1]},
  top: {back: [0, 0, 1], up: [0, 1, 0]},
  bottom: {back: [0, 0, -1], up: [0, -1, 0]},
  iso: {back: [1, -1, 1], up: [0, 0, 1]},
};

/**
 * Pure function. Camera orientation looking along -back with the given up (up is made orthogonal to back).
 *
 * @param {number[]} back - [x, y, z] from target toward the camera (any length)
 * @param {number[]} up - [x, y, z] screen up (must not be parallel to back)
 * @returns {THREE.Quaternion}
 *
 * @example viewQuaternion([0, 0, 1], [0, 1, 0]) // identity: the camera looks down -Z with +Y up (top view)
 */
export function viewQuaternion(back, up) {
  const z = new THREE.Vector3(...back).normalize();
  const x = new THREE.Vector3(...up).cross(z).normalize();
  const y = z.clone().cross(x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/**
 * Pure function. Up vector for looking along -back: world Z, or ±Y when back is (nearly) vertical.
 *
 * @param {number[]} back
 * @returns {number[]}
 *
 * @example defaultUp([1, -1, 1]) // [0, 0, 1]
 * @example defaultUp([0, 0, -1]) // [0, -1, 0]
 */
export function defaultUp(back) {
  const VERTICAL = 0.999;  // closer to vertical than this, Z cannot be screen up
  const z = new THREE.Vector3(...back).normalize().z;
  if (z > VERTICAL) return [0, 1, 0];
  if (z < -VERTICAL) return [0, -1, 0];
  return [0, 0, 1];
}

/**
 * Pure function. Camera basis of a state.
 *
 * @param {{quaternion: THREE.Quaternion}} state
 * @returns {{right: THREE.Vector3, up: THREE.Vector3, back: THREE.Vector3}} unit vectors
 *
 * @example cameraBasis({quaternion: new THREE.Quaternion()}).back // Vector3(0, 0, 1)
 */
export function cameraBasis(state) {
  const q = state.quaternion;
  return {
    right: new THREE.Vector3(1, 0, 0).applyQuaternion(q),
    up: new THREE.Vector3(0, 1, 0).applyQuaternion(q),
    back: new THREE.Vector3(0, 0, 1).applyQuaternion(q),
  };
}

/**
 * Pure function. Vertical field of view (degrees) for a perspective amount.
 *
 * @param {number} persp - 0..1
 * @returns {number}
 *
 * @example fovFor(1) // 35
 * @example fovFor(0) // 0.5
 */
export function fovFor(persp) {
  return MIN_FOV_DEGREES + (FOV_DEGREES - MIN_FOV_DEGREES) * persp;
}

/**
 * Pure function. Distance from the target to the eye that shows `height` world units over the viewport height.
 *
 * @param {number} height
 * @param {number} fovDegrees
 * @returns {number}
 *
 * @example distanceFor(100, 90) // 50
 */
export function distanceFor(height, fovDegrees) {
  return height / (2 * Math.tan(THREE.MathUtils.degToRad(fovDegrees) / 2));
}

/**
 * Pure function. A copy of a state.
 *
 * @param {Object} state
 * @returns {Object}
 *
 * @example cloneState(s).target !== s.target // true
 */
export function cloneState(state) {
  return {target: state.target.clone(), quaternion: state.quaternion.clone(), height: state.height, persp: state.persp};
}

/**
 * Pure function. Interpolates two states: target linearly, orientation by slerp, height geometrically.
 *
 * @param {Object} a
 * @param {Object} b
 * @param {number} t - 0..1
 * @returns {Object}
 *
 * @example lerpState(a, b, 0.5).height // sqrt(a.height * b.height)
 */
export function lerpState(a, b, t) {
  return {
    target: a.target.clone().lerp(b.target, t),
    quaternion: a.quaternion.clone().slerp(b.quaternion, t),
    height: a.height * Math.pow(b.height / a.height, t),
    persp: a.persp + (b.persp - a.persp) * t,
  };
}

/**
 * Pure function. Smooth ease in and out for animations.
 *
 * @param {number} t - 0..1
 * @returns {number}
 *
 * @example easeInOutCubic(0.5) // 0.5
 * @example easeInOutCubic(0.25) // 0.0625
 */
export function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Pure function. The state of a standard view around a target, keeping height and persp.
 *
 * @param {Object} state - current state
 * @param {number[]} back
 * @param {number[]} [up]
 * @returns {Object}
 *
 * @example viewState(s, [0, -1, 0]).quaternion // front view orientation
 */
export function viewState(state, back, up = defaultUp(back)) {
  return {...cloneState(state), quaternion: viewQuaternion(back, up)};
}

/**
 * Pure function. The locked sketch view: orthographic, looking along -frame.normal with frame.yDir up, such that
 * sketch point (x, y) appears at viewport pixel (x·zoom + panX, −y·zoom + panY).
 *
 * Derivation: the view centre (width/2, height/2) shows sketch point (cx, cy) with width/2 = cx·zoom + panX and
 * height/2 = −cy·zoom + panY; the orthographic frustum spans width/zoom × height/zoom world units.
 *
 * @param {{origin: number[], xDir: number[], yDir: number[], normal: number[]}} frame - orthonormal
 * @param {{zoom: number, panX: number, panY: number}} view - zoom in CSS px per mm, pan in CSS px
 * @param {number} width - viewport CSS px
 * @param {number} height - viewport CSS px
 * @returns {Object} state with persp 0
 *
 * @example lockedState(STD_XY, {zoom: 2, panX: 100, panY: 50}, 200, 100).target // (0, 0, 0): (0,0) maps to (100, 50), the centre
 */
export function lockedState(frame, view, width, height) {
  const cx = (width / 2 - view.panX) / view.zoom;
  const cy = (view.panY - height / 2) / view.zoom;
  const [o, x, y, n] = [frame.origin, frame.xDir, frame.yDir, frame.normal].map(v => new THREE.Vector3(...v));
  const target = o.add(x.clone().multiplyScalar(cx)).add(y.clone().multiplyScalar(cy));
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n));
  return {target, quaternion, height: height / view.zoom, persp: 0};
}

/**
 * Pure function. A state that frames a sphere, keeping orientation and persp.
 *
 * @param {Object} state
 * @param {THREE.Sphere} sphere
 * @param {number} aspect - viewport width / height
 * @returns {Object}
 *
 * @example fitState(s, new THREE.Sphere(new THREE.Vector3(), 10), 1).height // 2·10·margin
 */
export function fitState(state, sphere, aspect) {
  const MARGIN = 1.25;  // leaves a quarter of air around the model
  return {...cloneState(state), target: sphere.center.clone(), height: (2 * sphere.radius * MARGIN) / Math.min(1, aspect)};
}

/**
 * Pure function. Orbits a state about a pivot: yaw about world Z, then pitch about the camera's right axis.
 *
 * @param {Object} state
 * @param {THREE.Vector3} pivot
 * @param {number} yaw - radians
 * @param {number} pitch - radians
 * @returns {Object}
 *
 * @example orbitState(s, s.target, Math.PI / 2, 0) // same target, view turned a quarter turn about Z
 */
export function orbitState(state, pivot, yaw, pitch) {
  const {right} = cameraBasis(state);
  const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), yaw)
    .multiply(new THREE.Quaternion().setFromAxisAngle(right, pitch));
  const target = state.target.clone().sub(pivot).applyQuaternion(rotation).add(pivot);
  return {...cloneState(state), target, quaternion: rotation.multiply(state.quaternion).normalize()};
}

/**
 * Pure function. Pans a state by a screen offset.
 *
 * @param {Object} state
 * @param {number} dx - CSS px, positive = content moves right
 * @param {number} dy - CSS px, positive = content moves down
 * @param {number} worldPerPixel - at the depth being dragged
 * @returns {Object}
 *
 * @example panState(s, 10, 0, 0.5).target // s.target moved 5 mm to the camera's left
 */
export function panState(state, dx, dy, worldPerPixel) {
  const {right, up} = cameraBasis(state);
  const target = state.target.clone().addScaledVector(right, -dx * worldPerPixel).addScaledVector(up, dy * worldPerPixel);
  return {...cloneState(state), target};
}

/**
 * Pure function. Zooms by a factor about a world point that stays under the cursor (a homothety centred on it).
 *
 * @param {Object} state
 * @param {THREE.Vector3} point - on the ray through the cursor
 * @param {number} factor - < 1 zooms in
 * @returns {Object}
 *
 * @example zoomState(s, s.target, 0.5).height // s.height / 2, same target
 */
export function zoomState(state, point, factor) {
  const target = state.target.clone().sub(point).multiplyScalar(factor).add(point);
  return {...cloneState(state), target, height: state.height * factor};
}

/**
 * Pure function. World units per CSS pixel at a world point.
 *
 * @param {Object} state
 * @param {THREE.Vector3} point
 * @param {number} viewHeight - viewport CSS px
 * @returns {number}
 *
 * @example worldPerPixel(s, s.target, 500) // s.height / 500
 */
export function worldPerPixel(state, point, viewHeight) {
  const atTarget = state.height / viewHeight;
  if (state.persp <= 0) return atTarget;
  const distance = distanceFor(state.height, fovFor(state.persp));
  const {back} = cameraBasis(state);
  const depth = distance - point.clone().sub(state.target).dot(back);
  return atTarget * Math.max(depth, distance * NEAR_FRACTION) / distance;
}

/**
 * Command. Places the two cameras for a state and returns the one to render with.
 *
 * @param {Object} state
 * @param {{perspective: THREE.PerspectiveCamera, orthographic: THREE.OrthographicCamera}} cameras - mutated
 * @param {number} aspect - viewport width / height
 * @param {THREE.Sphere} content - bounds of everything drawn (sets near/far)
 * @returns {THREE.Camera}
 */
export function placeCamera(state, cameras, aspect, content) {
  const {back} = cameraBasis(state);
  const reach = content.center.distanceTo(state.target) + content.radius;  // content radius seen from the target
  if (state.persp <= 0) {
    const cam = cameras.orthographic;
    const offset = DEPTH_MARGIN * reach + state.height;
    cam.position.copy(state.target).addScaledVector(back, offset);
    cam.quaternion.copy(state.quaternion);
    Object.assign(cam, {left: -state.height * aspect / 2, right: state.height * aspect / 2, top: state.height / 2,
      bottom: -state.height / 2, near: 0, far: offset + DEPTH_MARGIN * reach});
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    return cam;
  }
  const cam = cameras.perspective;
  const fov = fovFor(state.persp);
  const distance = distanceFor(state.height, fov);
  cam.position.copy(state.target).addScaledVector(back, distance);
  cam.quaternion.copy(state.quaternion);
  Object.assign(cam, {fov, aspect, near: Math.max(distance - DEPTH_MARGIN * reach, distance * NEAR_FRACTION),
    far: distance + DEPTH_MARGIN * reach});
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return cam;
}

/**
 * Pure function. A state as plain JSON (what onview reports and getCameraState returns).
 *
 * @param {Object} state
 * @param {string} projection - "perspective" | "orthographic"
 * @returns {{target: number[], quaternion: number[], height: number, projection: string}}
 *
 * @example stateToJSON(s, "perspective").quaternion // [x, y, z, w]
 */
export function stateToJSON(state, projection) {
  return {target: state.target.toArray(), quaternion: state.quaternion.toArray(), height: state.height, projection};
}

/**
 * Pure function. A state from its JSON form.
 *
 * @param {{target: number[], quaternion: number[], height: number, projection?: string}} json
 * @returns {Object}
 *
 * @example stateFromJSON({target: [0, 0, 0], quaternion: [0, 0, 0, 1], height: 100, projection: "orthographic"}).persp // 0
 */
export function stateFromJSON(json) {
  return {target: new THREE.Vector3(...json.target), quaternion: new THREE.Quaternion(...json.quaternion),
    height: json.height, persp: json.projection === "orthographic" ? 0 : 1};
}
