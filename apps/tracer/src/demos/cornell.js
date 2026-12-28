/** Cornell box: the classic test scene, with a glass sphere, a gold sphere and a tall mirror block under a ceiling light. */
import {emptyDoc, material, object} from "../lib/scene/doc.js";

const SIZE = 2;                // the box is 2 m on each side
const LIGHT_WIDTH = 0.55;      // the panel is about a quarter of the ceiling across, like the original 1984 box
const LIGHT_DEPTH = 0.45;
const LIGHT_RADIANCE = 34;     // with the white walls' inter-reflection this puts the floor near a sunlit white
const LIGHT_DROP = 0.001;      // hangs 1 mm under the ceiling so the panel never z-fights with it
const GLASS_RADIUS = 0.34;
const GOLD_RADIUS = 0.21;
const MIRROR_YAW = 45;         // turned 45°, the two faces the camera sees mirror the red and the green wall

export default {
  id: "cornell",
  name: "Cornell box",
  description: "Colour bleeding, soft shadows, a mirror block and a glass caustic",
  order: 1,
  /**
   * Pure function. The Cornell box document.
   *
   * Returns:
   *   object: document
   *
   * Examples:
   *   >>> // build().objects.length -> 9
   */
  build() {
    const doc = emptyDoc();
    doc.name = "Cornell box";
    doc.camera = {...doc.camera, position: [0, 1, 3.3], target: [0, 1, 0], focalLength: 38};
    doc.world = {...doc.world, preset: "studio", intensity: 0, background: "color", backgroundColor: "#000000"};
    doc.render = {...doc.render, bounces: 8, exposure: 1, toneMapping: "aces", filterGlossy: 0.15};  // ACES keeps the red and green walls saturated
    doc.materials = [
      material({id: "white", name: "White wall", color: "#d9d3c7", roughness: 0.95}),
      material({id: "red", name: "Red wall", color: "#b0180e", roughness: 0.95}),
      material({id: "green", name: "Green wall", color: "#1f8a2c", roughness: 0.95}),
      material({id: "glass", name: "Glass", color: "#ffffff", transmission: 1, roughness: 0, ior: 1.5, thickness: GLASS_RADIUS * 2}),
      material({id: "gold", name: "Gold", color: "#ffc45e", metalness: 1, roughness: 0.22}),
      material({id: "mirror", name: "Mirror", color: "#eceff2", metalness: 1, roughness: 0.02}),
    ];
    const wall = (id, name, mat, position, rotation) => object({id, name, type: "plane", params: {width: SIZE, height: SIZE}, position, rotation, material: mat});
    doc.objects = [
      wall("floor", "Floor", "white", [0, 0, 0], [-90, 0, 0]),
      wall("ceiling", "Ceiling", "white", [0, SIZE, 0], [90, 0, 0]),
      wall("back", "Back wall", "white", [0, SIZE / 2, -SIZE / 2], [0, 0, 0]),
      wall("left", "Left wall", "red", [-SIZE / 2, SIZE / 2, 0], [0, 90, 0]),
      wall("right", "Right wall", "green", [SIZE / 2, SIZE / 2, 0], [0, -90, 0]),
      object({id: "light", name: "Ceiling light", type: "light", params: {shape: "rect", width: LIGHT_WIDTH, height: LIGHT_DEPTH, color: "#ffe6c4", intensity: LIGHT_RADIANCE}, position: [0, SIZE - LIGHT_DROP, 0]}),
      object({id: "tall", name: "Mirror block", type: "box", params: {width: 0.56, height: 1.2, depth: 0.56, bevel: 0.012}, position: [-0.36, 0.6, -0.3], rotation: [0, MIRROR_YAW, 0], material: "mirror"}),
      object({id: "ball", name: "Glass sphere", type: "sphere", params: {radius: GLASS_RADIUS}, position: [0.38, GLASS_RADIUS, 0.3], material: "glass"}),
      object({id: "goldball", name: "Gold sphere", type: "sphere", params: {radius: GOLD_RADIUS}, position: [-0.42, GOLD_RADIUS, 0.52], material: "gold"}),
    ];
    return doc;
  },
};
