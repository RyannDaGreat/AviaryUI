/**
 * Watch product shot: a 40 mm steel dress watch with a blue fumé sunburst dial, faceted dauphine hands and a stitched
 * leather strap, standing on its strap loop on a black acrylic plinth against a dark backdrop with a pool of light
 * behind it. No world light: every highlight is a softbox. Long strip softboxes draw clean highlights down the
 * polished case, an overhead softbox lights the hands' upper facets; the lens is focused on the dial.
 */
import * as THREE from "three";
import {emptyDoc, material, object} from "../lib/scene/doc.js";
import {aimAt} from "./chess.js";
import strapGenerator from "../lib/scene/generators/watch-strap.js";
import {DIAL_Y} from "../lib/scene/generators/watch-case.js";
import {MM} from "../lib/scene/generators/chess-base.js";

const STAND = 90;          // degrees about X: the watch stands up, dial towards +Z
const TILT_BACK = 14;      // degrees: leaning back on its strap, the dial looks a little up
const YAW = -24;           // degrees about Y: a three-quarter view that shows the crown
const PLINTH_RADIUS = 0.1; // m
const PLINTH_HEIGHT = 0.035; // m
const TIME = {hour: 10, minute: 9, second: 36};  // hands at ten past ten: the classic, symmetric product-shot time

const CAMERA_DISTANCE = 0.38;  // m from the dial centre: the whole watch fits a 16:10 frame
const CAMERA_ELEVATION = 10;   // degrees above the dial centre
const CAMERA_AZIMUTH = -8;     // degrees about Y from straight in front of the dial
const AIM_BELOW_DIAL = 0.012;  // m: the camera looks this far below the dial centre
const BACKDROP_DISTANCE = 0.6;  // m behind the watch: far enough that the lens melts it into a soft glow
const BACKDROP_LIGHT = [0, 0.45, -0.3];  // m: above the frame, washing the backdrop with a pool of light that fades downwards
const CANOPY_DISTANCE = 0.6;    // m from the dial to the big overhead softbox, on the camera's side
const CANOPY_ELEVATION = 52;    // degrees: it spans ~30-75° up, so hand facets tilted up mirror it while the flat dial (which mirrors ~18°) stays deep blue
const CANOPY_SIZE = {width: 0.9, height: 0.5};  // m

/**
 * Pure function. The watch's rotation as document Euler XYZ degrees: stand it up, lean it back, then turn it.
 *
 * Returns:
 *   [rx, ry, rz] degrees
 *
 * Examples:
 *   >>> // watchRotation() -> about [76, -24, 0] (the exact values mix because the turn happens last)
 */
function watchRotation() {
  const quaternion = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(YAW))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(STAND - TILT_BACK)));
  const euler = new THREE.Euler().setFromQuaternion(quaternion, "XYZ");
  return [euler.x, euler.y, euler.z].map(angle => THREE.MathUtils.radToDeg(angle));
}

/**
 * Pure function. The hand angles (degrees clockwise from 12) for a time.
 *
 * Examples:
 *   >>> // handAngles({hour: 10, minute: 9, second: 36}) -> {hour: 304.8, minute: 57.6, second: 216}
 */
function handAngles({hour, minute, second}) {
  return {hour: ((hour % 12) + minute / 60 + second / 3600) * 30, minute: (minute + second / 60) * 6, second: second * 6};
}

/**
 * Pure function. Where the watch must sit so its lowest point (the strap loop) rests on a surface at height `floor`.
 *
 * Args:
 *   rotation ([rx, ry, rz]): document degrees
 *   floor (number): height of the surface, m
 *
 * Returns:
 *   [x, y, z] m
 *
 * Examples:
 *   >>> // restingPosition(watchRotation(), 0.035) -> [0, ~0.074, 0]
 */
function restingPosition(rotation, floor) {
  const strap = strapGenerator.build(strapGenerator.params);
  strap.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation.map(THREE.MathUtils.degToRad), "XYZ")));
  strap.computeBoundingBox();
  return [0, floor - strap.boundingBox.min.y, 0];
}

/**
 * Pure function. A point at a distance from a centre, in a direction given by azimuth (from +Z towards +X) and elevation.
 *
 * Args:
 *   centre ([x, y, z]): m
 *   distance (number): m
 *   azimuth, elevation (number): radians
 *
 * Returns:
 *   [x, y, z] m
 *
 * Examples:
 *   >>> // orbitPoint([0, 0, 0], 2, 0, 0) -> [0, 0, 2]
 *   >>> // orbitPoint([0, 1, 0], 1, Math.PI / 2, 0) -> [1, 1, 0]
 */
function orbitPoint(centre, distance, azimuth, elevation) {
  return [centre[0] + distance * Math.cos(elevation) * Math.sin(azimuth), centre[1] + distance * Math.sin(elevation), centre[2] + distance * Math.cos(elevation) * Math.cos(azimuth)];
}

/**
 * Pure function. The camera: slightly above and in front of the dial, focused on the dial's centre.
 *
 * Args:
 *   dialCentre ([x, y, z]): m
 *   dialNormal (THREE.Vector3): the way the dial faces
 *
 * Returns:
 *   document camera
 *
 * Examples:
 *   >>> // heroCamera([0, 0.08, 0], new THREE.Vector3(0, 0.2, 1).normalize()).focusDistance -> 0.38
 */
function heroCamera(dialCentre, dialNormal) {
  const azimuth = Math.atan2(dialNormal.x, dialNormal.z) + THREE.MathUtils.degToRad(CAMERA_AZIMUTH);
  const position = orbitPoint(dialCentre, CAMERA_DISTANCE, azimuth, THREE.MathUtils.degToRad(CAMERA_ELEVATION));
  const target = [dialCentre[0], dialCentre[1] - AIM_BELOW_DIAL, dialCentre[2]];  // frame the whole watch down to the plinth; focus stays on the dial
  return {position, target, focalLength: 100, fStop: 4.5, focusDistance: CAMERA_DISTANCE, apertureBlades: 9, dof: true};
}

export default {
  id: "watch",
  name: "Watch",
  description: "Steel watch with a sunburst dial on a black plinth, studio lit",
  order: 3,
  /**
   * Pure function. The watch product-shot document.
   *
   * Returns:
   *   object: document
   *
   * Examples:
   *   >>> // build().objects.length -> 11 watch parts + backdrop, plinth and lights
   */
  build() {
    const doc = emptyDoc();
    const rotation = watchRotation(), position = restingPosition(rotation, PLINTH_HEIGHT), angles = handAngles(TIME);
    const turn = new THREE.Euler(...rotation.map(THREE.MathUtils.degToRad), "XYZ");
    const dialCentre = new THREE.Vector3(0, DIAL_Y * MM, 0).applyEuler(turn).add(new THREE.Vector3(...position)).toArray();
    const dialNormal = new THREE.Vector3(0, 1, 0).applyEuler(turn);
    doc.name = "Watch";
    doc.camera = heroCamera(dialCentre, dialNormal);
    doc.world = {...doc.world, preset: "studio", intensity: 0, rotation: 0, background: "color", backgroundColor: "#000000"};
    doc.render = {...doc.render, bounces: 8, transmissiveBounces: 10, exposure: 1.0, toneMapping: "agx", lightsVisible: false};
    doc.materials = [
      material({id: "steel", name: "Polished steel", color: "#d2d4d7", metalness: 1, roughness: 0.07}),
      material({id: "steel_bright", name: "Mirror steel", color: "#eceef0", metalness: 1, roughness: 0.03}),
      material({id: "hand_steel", name: "Hand steel", color: "#e4e6e9", metalness: 1, roughness: 0.08}),  // a touch of blur, so a hand never mirrors exactly the dial's own tone and vanishes
      material({id: "dial", name: "Sunburst dial", color: "#2458c4", metalness: 0.2, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.03, pattern: {name: "sunburst", scale: 1, color2: "#040a1e", bump: 2.5}}),  // a gentle bump: strong brushing sparkles like glitter
      material({id: "sapphire", name: "Sapphire", color: "#ffffff", transmission: 1, roughness: 0, ior: 1.77, thickness: 0.002}),
      material({id: "leather", name: "Cognac leather", color: "#4a220d", roughness: 0.62, sheen: 0.25, sheenColor: "#c9875a", sheenRoughness: 0.5, pattern: {name: "leather", scale: 2, color2: "#2a1207"}}),
      material({id: "thread", name: "Waxed thread", color: "#e6dcc4", roughness: 0.6, sheen: 0.6}),
      material({id: "backdrop", name: "Backdrop paper", color: "#202024", roughness: 0.95}),
      material({id: "acrylic", name: "Black acrylic", color: "#040404", roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02}),
    ];
    const cameraAzimuth = Math.atan2(doc.camera.position[0] - dialCentre[0], doc.camera.position[2] - dialCentre[2]);
    const canopy = orbitPoint(dialCentre, CANOPY_DISTANCE, cameraAzimuth, THREE.MathUtils.degToRad(CANOPY_ELEVATION));
    const part = (id, name, generator, mat, params = {}) => object({id, name, type: "generator", params: {name: generator, ...params}, position, rotation, material: mat});
    const light = (id, name, params, at, target) => object({id, name, type: "light", params: {shape: "rect", ...params}, position: at, rotation: aimAt(at, target)});
    doc.objects = [
      object({id: "backdrop", name: "Backdrop", type: "plane", params: {width: 2.4, height: 1.4}, position: [0, 0.5, -BACKDROP_DISTANCE], material: "backdrop"}),
      object({id: "plinth", name: "Plinth", type: "cylinder", params: {radiusTop: PLINTH_RADIUS, radiusBottom: PLINTH_RADIUS, height: PLINTH_HEIGHT}, position: [0, PLINTH_HEIGHT / 2, 0], material: "acrylic"}),
      part("case", "Case", "watch-case", "steel"),
      part("bezel", "Bezel", "watch-bezel", "steel_bright"),
      part("crown", "Crown", "watch-crown", "steel"),
      part("dial", "Dial", "watch-dial", "dial"),
      part("indices", "Indices", "watch-indices", "steel_bright"),
      part("hour", "Hour hand", "watch-hand", "hand_steel", {kind: "hour", angle: angles.hour}),
      part("minute", "Minute hand", "watch-hand", "hand_steel", {kind: "minute", angle: angles.minute}),
      part("second", "Seconds hand", "watch-hand", "hand_steel", {kind: "second", angle: angles.second}),
      part("crystal", "Crystal", "watch-crystal", "sapphire"),
      part("strap", "Strap", "watch-strap", "leather"),
      part("stitches", "Stitches", "watch-stitches", "thread"),
      light("strip_left", "Left strip softbox", {width: 0.12, height: 0.7, color: "#ffffff", intensity: 30}, [-0.4, 0.2, -0.08], dialCentre),
      light("strip_right", "Right strip softbox", {width: 0.12, height: 0.7, color: "#ffffff", intensity: 24}, [0.3, 0.16, 0.2], dialCentre),
      light("canopy", "Overhead softbox", {...CANOPY_SIZE, color: "#fff8f0", intensity: 2.5}, canopy, dialCentre),
      light("glow", "Backdrop light", {width: 0.25, height: 0.25, color: "#dfe6f2", intensity: 10}, BACKDROP_LIGHT, [0, 0.12, -BACKDROP_DISTANCE]),
      light("rim", "Warm rim", {width: 0.5, height: 0.15, color: "#ffcf9a", intensity: 12}, [0.1, 0.6, -0.45], dialCentre),
    ];
    return doc;
  },
};
