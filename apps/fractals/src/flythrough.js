/**
 * The built-in animated demo: a flight round and into a Mandelbulb while its power changes.
 * Keyframes are written as eye and target pairs and turned into camera keyframes here.
 */
import {buildScene} from "./demos.js";
import {snapshotNumbers, applyNumbers} from "./engine/scene.js";
import {lookAt} from "./engine/camera.js";

/** Seconds of the fly-through. */
const DURATION = 28;

/**
 * Stops of the flight: time, camera eye and target, and number changes at that stop.
 * The sun azimuth follows the camera's side of the bulb (azimuth 0 is the +Z side, turning toward +X), a little ahead of it, so the
 * surface in view is always lit; a sun that turns all the way round leaves the close pass in shadow.
 */
const STOPS = [
  {t: 0, eye: [0, 1.2, 5.5], target: [0, 0, 0], surface: 4.2, nums: {"a.power": 3, sunAz: 25, colorOffset: 0}},
  {t: 6, eye: [3.8, 1.5, 3.2], target: [0, 0, 0], surface: 3.0, nums: {"a.power": 5.5, sunAz: 75, colorOffset: 0.2}},
  {t: 12, eye: [1.9, 0.5, 1.9], target: [0, 0, 0], surface: 1.4, nums: {"a.power": 8, sunAz: 70, colorOffset: 0.4}},
  {t: 18, eye: [0.55, 0.45, 1.25], target: [0, 0.1, 0], surface: 0.25, nums: {"a.power": 8, sunAz: 50, colorOffset: 0.6}},
  {t: 24, eye: [-1.8, 0.9, 2.4], target: [0, 0, 0], surface: 1.5, nums: {"a.power": 8, sunAz: -12, colorOffset: 0.8}},
  {t: 28, eye: [0, 1.2, 5.5], target: [0, 0, 0], surface: 4.2, nums: {"a.power": 8, sunAz: 25, colorOffset: 1}},
];

export const FLYTHROUGH = {
  id: "flythrough",
  name: "Around and into a Mandelbulb",
  note: "A 28 second flight. Press Space to pause, drag the timeline to scrub.",
  /** Query. The document for this animation: a scene, its keyframes and the animation settings. */
  build() {
    const scene = buildScene({name: "Around and into a Mandelbulb", a: "mandelbulb", palette: "ember", lighting: "cave", eye: STOPS[0].eye, target: STOPS[0].target, n: {colorScale: 1, fogDensity: 0.1}});
    const keyframes = STOPS.map(stop => {
      const nums = {...snapshotNumbers(applyNumbers(scene, stop.nums))};
      return {t: stop.t, pos: stop.eye, quat: lookAt(stop.eye, stop.target), nums, d: stop.surface};
    });
    return {scene, keyframes, animation: {duration: DURATION, loop: false, ease: "flow", fps: 30}};
  },
};
