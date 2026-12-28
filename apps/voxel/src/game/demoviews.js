/**
 * Where each demo of the sample world ("penguin") starts and what it shows. A demo must start where it shows what it is about, facing it, safely: on
 * solid ground, no drop or lava in the first steps, no wall in the face, the subject in view and not hidden. The numbers were found with the node checker
 * (tests/demos_node.mjs, and src/game/startcheck.js for the rules) on the generated world, so a change in the world's terrain or structures can break one:
 * `node tests/demos_node.mjs` says which.
 *
 * `start` is [x, y, z, yaw, pitch]: feet position (y is the first free block above the ground), yaw 0 looks toward -z and positive turns left, pitch positive looks up.
 * `subject` is what the view is about: `{at: [x, y, z], within, size}` (a point; `within` the farthest it may be, `size` how far in front of it a block may stand
 * before it counts as hiding it), or `{open: true}` for a view over open space (a cavern, a field).
 */

/** Open Clover Flats north-east of the spawn, clear of every fixed site (the old start, 263.5 -137.5, stood inside the Coaster Park's fence once the park
 * became a fixed site of the universe; found by agents/.scratchpad/voxel_atlas/find_flats.mjs: same biome, open view, 60 blocks from any site). */
const FLATS = {start: [438.5, 40, -330.5, 3.6, 0.05], subject: {open: true}};

/** The views of the demos that start at a fixed place. Demos whose start comes from the world (city, sky island, airship, camps) compute theirs in demos.js. */
export const VIEWS = {
  crossing: {start: [1103.5, 41, -1944.5, Math.PI / 2, -0.1], subject: {at: [1079, 48, -1944], within: 60}},
  cavern: {start: [108.5, 26, 12.5, 0, 0.1], subject: {open: true}},
  doors: {start: [760.5, 63, 1086.5, 0, 0.05], subject: {at: [760.5, 64, 1078.5], within: 30}},
  rift: {start: [0.5, 40, 446.5, 0, 0.15], subject: {at: [0.5, 42, 440.5], within: 30}},
  tower: {start: [242.5, 48, -366.5, 0, 0.3], subject: {at: [242.5, 62, -381], within: 40}},
  ruin: {start: [496.5, 48, 245.5, -0.142, 0.35], subject: {at: [498.5, 56, 235], within: 30}},
  market: {start: [-110.5, 62, 107.5, 0.184, 0.08], subject: {at: [-116, 66, 78], within: 60}},
  countryside: {start: [39.5, 55, 72.5, -0.146, 0.14], subject: {at: [45, 62, 35], within: 60}}, // 12 blocks west of the old start: the town by the spawn is in Clover Flats now (seasons.js), and a house of its new style stood in the old line of sight
  explorer: {start: [273.5, 52, -4.5, -2.79, 0.18], subject: {at: [282, 92, 47], within: 90}}, // the Stairs to Nowhere: the fossil giant of the old start is gone since the rare vivid biomes moved (the old start was in Bloom Meadow)
  festival: {start: [-146.5, 41, -52.5, 0, 0.35], subject: {at: [-146.5, 72, -99.5], within: 90}},
  superstore: {start: [1140.5, 57, -445.5, -Math.PI / 2, 0.05], subject: {at: [1160.5, 59, -445.5], within: 40}},
  skyraft: {start: [-123.5, 103, -438.5, 2.1, -0.05], subject: {open: true}},
  fireflies: FLATS,
  zombies: {start: [430.5, 59, 430.5, 1.57, 0.05], subject: {open: true}}, // the heart of the nearest Rust Mesa (findBiomeHeart; Mesa is rare now, so the old start at -32.5 -560.5 is not Mesa any more): open treeless Rust Mesa, away from calm built places: no shade, so the sunrise burns the zombies
  storm: FLATS,
  music: FLATS,
  tornado: {start: [-1434.5, 55, -479.5, Math.PI / 2, 0.05], subject: {open: true}}, // open Clover Flats with room for a tornado to come down and live ahead of you for two minutes (found with the weather places finder, weather/places.js stormFinder)
  supercell: {start: [795.5, 60, 1165.5, 0, 0.05], subject: {open: true}}, // likewise, for a severe thunderstorm
  sandstorm: {start: [-91.5, 56, 108.5, Math.PI, 0.05], subject: {open: true}}, // open Salt Dunes near the origin, facing a clear view (tests/storm295_start.mjs in the scratchpad)
  blizzard: {start: [-1105.5, 50, -3296.5, Math.PI, 0.05], subject: {open: true}}, // open Frostbite Shelf in the winter lands north of the Old Lands (seasons.js): the old start by the spawn is summer now; moved 29 blocks from the earlier start, where pines now stand in front
  ember: {start: [-358.5, 11, 362.5, 5.4, -0.05], subject: {open: true}},
  hollow: {start: [764.5, 34, -338.5, 6.224, -0.05], subject: {open: true}}, // the heart of the nearest Moonspore Fen (findBiomeHeart): the fen is rare, so the old start is not fen any more
  crystals: {start: [64.5, 20, 160.5, 0.6, 0.05], subject: {open: true}},
  keep: {start: [726.5, 61, -1821.5, 0, 0.13], subject: {at: [726.5, 66, -1848], within: 70}},
  ages: {start: [120.5, 41, -306.5, Math.PI, 0], subject: {at: [120.5, 42, -300], within: 30}},
  sunset: {start: [-64.5, 43, 415.5, 1.93, -0.05], subject: {at: [-73.5, 44, 418.5], within: 30, size: 4}},
  wizards: {start: [-838.5, 39, 35.5, -2.099, 0.24], subject: {at: [-826.5, 44, 42.5], within: 40, size: 10}},
  trail: {start: [288.5, 39, -233.5, Math.PI, 0.1], subject: {at: [288.5, 41, -228.5], within: 30, size: 4}},
  mine: {start: [-98.5, 46, 284.5, 0, 0.24], subject: {at: [-99, 50, 272], within: 30, size: 5}},
  lattice: {start: [-152.5, 13, 116.5, -Math.PI / 2, 0], subject: {at: [-142.5, 14.6, 116], within: 40}},
  coaster_park: {start: [256.5, 40, -76.5, 0, 0.2], subject: {at: [256.5, 52, -127], within: 70}},
  test_facility: {start: [300.5, 48, 210.5, 0, 0.05], subject: {at: [300.5, 50, 200.5], within: 20}},
  deep_mine_line: {start: [-3.5, 45, 272.5, Math.PI / 2, -0.15], subject: {at: [-13.5, 42.5, 272.5], within: 25}}, // the surface station of the forced decline (demos.js DEEP_MINE_SITE), looking down the line
  mountain: {start: [64552.5, 2568, 41223.5, -2.784, 0.25], subject: {open: true}}, // beside the base camp of the real-size mountain, facing the summit 19 km away (found by agents/.scratchpad/voxel22/mtn_demospot.mjs; moved 58 blocks west when pines grew in front of the first spot)
  summit: {start: [71338.5, 8890, 59231.5, 0.6, -0.3], subject: {open: true}}, // in flight just over the summit, looking out and down
  underworld: {start: [24.5, -957, 132.5, Math.PI, 0.12], subject: {open: true}}, // an ash shore of an underworld island: a gallery of basalt rib arches with its spine, a lava fall behind it and the lava sea to the right (found by agents/.scratchpad/voxel22/deep/demospot.mjs; moved from -55.5 -183.5 when that spot became the Glass Spires)
  beams: {start: [128.5, 60, 269.5, 0, -0.12], subject: {open: true}}, // the workshop build levels its pad round here (light/workshop.js); flat dry land with no structure (agents/.scratchpad/voxel_atlas/find_pads.mjs)
  signals: {start: [5.5, 37, 370.5, 0, 0], subject: {open: true}}, // the signal workshop's pad, likewise
  millyard: {start: [15.5, 47, -393.5, 0, -0.12], subject: {open: true}}, // the Mill Yard build's pad (light/poweryard.js), found like the workshops' (agents/.scratchpad/voxel_watermill/find_mill_pad.mjs)
  rec_hall: {start: [15.5, 47, -393.5, 0, 0], subject: {open: true}}, // the Rec Hall build's pad (leisure/hall.js): the Mill Yard's pad, since each demo is its own world
  labyrinth: {start: [15.5, 47, -393.5, 0, 0], subject: {open: true}}, // the Stone Maze build's pad (labyrinth/build.js): the Mill Yard's pad, since each demo is its own world
  fresh: {start: [18.5, 56, 68.5, -Math.PI / 2, -0.12], subject: {at: [23.5, 57, 68.5], within: 12, size: 2}}, // an oak five blocks ahead on level ground, 70 blocks from the spawn (agents/.scratchpad/voxel_atlas/find_fresh.mjs)
  wanderer: {start: [-2.5, 62, 4.5, 1.35, 0.05], subject: {open: true}}, // the default spawn is a mountain top at a cliff edge
};

/**
 * Pure function. The `player` start of a demo's spec from its view.
 *
 * @param {string} id - a key of VIEWS
 * @returns {{x: number, y: number, z: number, yaw: number, pitch: number}}
 * @example startOf("cavern") // {x: 108.5, y: 26, z: 12.5, yaw: 0, pitch: 0.1}
 */
export function startOf(id) {
  const [x, y, z, yaw, pitch] = VIEWS[id].start;
  return {x, y, z, yaw, pitch};
}
