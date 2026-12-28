/** Caustics pool: a sunlit swimming pool whose rippled water focuses sunlight into dancing caustics on the tiles. */
import {emptyDoc, material, object} from "../lib/scene/doc.js";

const POOL_WIDTH = 4.5;       // a small residential pool: 4.5 x 7 m, 1 m deep (shallow water keeps the caustics sharp)
const POOL_LENGTH = 7;
const POOL_DEPTH = 1;
const WATER_LEVEL = -0.1;     // the water sits 10 cm under the rim, as in a skimmer pool
const COPING_OVERHANG = 0.04; // the stone edge juts 4 cm over the water
const COPING_BAND = 0.32;
const DECK_SIZE = 60;         // wide enough that its edge stays below the top of the frame
const TILE_LIFT = 0.002;      // lane lines and bands sit 2 mm proud of the tiles so they never z-fight
const BAND_HEIGHT = 0.25;     // the darker waterline band of mosaic, 25 cm tall
const LANE_WIDTH = 0.25;      // competition lane lines are 25 cm wide and stop 2 m short of the walls; this pool is short, so 1 m
const LANE_STOP = 1;
const LANE_T = 1;             // the T at each end of the lane line is 1 m across
const RING_FLOAT = 0.05;      // an inflated ring rides with its centre 5 cm above the water
const SUN_SIZE = 3;           // degrees; the real sun is 0.5°. Caustics are found only when a ray bounced off the floor happens
                              // to refract into the sun, so a bigger sun converges much faster; 3° blurs the lines by ~5 cm at 1 m
const TILES_PER_METRE = 8;    // 12.5 cm tiles: smaller ones shimmer into noise through the ripples

export default {
  id: "pool",
  name: "Caustics pool",
  description: "Sunlight refracted by rippled water into caustics",
  order: 4,
  /**
   * Pure function. The pool document.
   *
   * Returns:
   *   object: document
   *
   * Examples:
   *   >>> // build().objects.find(o => o.id === "water").params.name -> "pool-water"
   */
  build() {
    const doc = emptyDoc();
    const halfW = POOL_WIDTH / 2, halfL = POOL_LENGTH / 2, floorY = -POOL_DEPTH + TILE_LIFT, bandY = -BAND_HEIGHT / 2;
    const sizes = {width: POOL_WIDTH, length: POOL_LENGTH, depth: POOL_DEPTH};
    doc.name = "Caustics pool";
    doc.camera = {...doc.camera, position: [1.0, 2.6, 3.6], target: [-0.7, -1.0, 0.0], focalLength: 24};
    doc.world = {...doc.world, preset: "sky", intensity: 1, sunElevation: 70, sunAzimuth: 40, sunSize: SUN_SIZE, background: "environment"};
    // transmissiveBounces: every water crossing and total internal reflection spends one; 5 left a third of the floor
    // pixels black. filterGlossy 0: it roughens the water for paths that already bounced off the floor, blurring the caustics.
    doc.render = {...doc.render, bounces: 5, transmissiveBounces: 20, exposure: 0.85, toneMapping: "agx", filterGlossy: 0, glassShadows: false};  // glass shadows on (physically exact: light reaches the floor only as caustics) needs thousands of samples; off reads better within a few hundred
    const tiles = {name: "tiles", scale: 1, count: TILES_PER_METRE, grout: 0.07, jitter: 0.07, glaze: 0.08, bump: 2};
    doc.materials = [
      material({id: "tiles", name: "Aqua mosaic", color: "#82c9d3", roughness: 1, pattern: {...tiles, color2: "#eef2ee"}}),
      material({id: "lane", name: "Navy mosaic", color: "#1c3d72", roughness: 1, pattern: {...tiles, color2: "#d9e1e4"}}),
      material({id: "band", name: "Waterline mosaic", color: "#2a6c96", roughness: 1, pattern: {...tiles, color2: "#dfe8ea"}}),
      material({id: "water", name: "Water", color: "#ffffff", transmission: 1, roughness: 0, ior: 1.333, thickness: 1, attenuationColor: "#86d9cf", attenuationDistance: 5}),
      material({id: "coping", name: "Travertine", color: "#e6dccb", roughness: 0.55}),
      material({id: "deck", name: "Stone pavers", color: "#cdbea6", roughness: 1, pattern: {name: "tiles", scale: 1, count: 2, color2: "#9c9080", grout: 0.025, jitter: 0.08, glaze: 0.75, bump: 1}}),
      material({id: "chrome", name: "Chrome", color: "#f1f3f5", metalness: 1, roughness: 0.04}),
      material({id: "ringRed", name: "Red vinyl", color: "#e0392c", roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08}),
      material({id: "ringWhite", name: "White vinyl", color: "#f3efe6", roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08}),
    ];
    const strip = (id, name, mat, width, length, position, rotation) => object({id, name, type: "generator", params: {name: "pool-strip", width, length}, position, rotation, material: mat});
    const ring = (id, part, mat) => object({id, name: `Swim ring (${part ? "white" : "red"})`, type: "generator", params: {name: "pool-ring", part}, position: [0.55, WATER_LEVEL + RING_FLOAT, 0.35], rotation: [3, 20, -2], material: mat});
    doc.objects = [
      object({id: "basin", name: "Pool tiles", type: "generator", params: {name: "pool-basin", ...sizes}, material: "tiles"}),
      object({id: "water", name: "Water", type: "generator", params: {name: "pool-water", ...sizes, level: WATER_LEVEL}, material: "water"}),
      strip("lane", "Lane line", "lane", LANE_WIDTH, POOL_LENGTH - 2 * LANE_STOP, [0, floorY, 0], [0, 0, 0]),
      strip("laneFar", "Lane T (far)", "lane", LANE_T, LANE_WIDTH, [0, floorY, -halfL + LANE_STOP], [0, 0, 0]),
      strip("laneNear", "Lane T (near)", "lane", LANE_T, LANE_WIDTH, [0, floorY, halfL - LANE_STOP], [0, 0, 0]),
      strip("bandFar", "Waterline band (far)", "band", POOL_WIDTH, BAND_HEIGHT, [0, bandY, -halfL + TILE_LIFT], [90, 0, 0]),
      strip("bandNear", "Waterline band (near)", "band", POOL_WIDTH, BAND_HEIGHT, [0, bandY, halfL - TILE_LIFT], [-90, 0, 0]),
      strip("bandLeft", "Waterline band (left)", "band", BAND_HEIGHT, POOL_LENGTH, [-halfW + TILE_LIFT, bandY, 0], [0, 0, -90]),
      strip("bandRight", "Waterline band (right)", "band", BAND_HEIGHT, POOL_LENGTH, [halfW - TILE_LIFT, bandY, 0], [0, 0, 90]),
      object({id: "coping", name: "Coping", type: "generator", params: {name: "pool-coping", innerWidth: POOL_WIDTH - 2 * COPING_OVERHANG, innerLength: POOL_LENGTH - 2 * COPING_OVERHANG, band: COPING_BAND}, material: "coping"}),
      object({id: "deck", name: "Deck", type: "generator", params: {name: "pool-deck", size: DECK_SIZE, holeWidth: POOL_WIDTH + 2 * (COPING_BAND - COPING_OVERHANG) - TILE_LIFT, holeLength: POOL_LENGTH + 2 * (COPING_BAND - COPING_OVERHANG) - TILE_LIFT}, material: "deck"}),
      object({id: "ladder", name: "Ladder", type: "generator", params: {name: "pool-ladder", bottom: POOL_DEPTH}, position: [-halfW, 0, 1.4], rotation: [0, 90, 0], material: "chrome"}),
      ring("ringRed", 0, "ringRed"),
      ring("ringWhite", 1, "ringWhite"),
    ];
    return doc;
  },
};
