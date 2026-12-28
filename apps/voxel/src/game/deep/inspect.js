/**
 * Inspect lines of the deep (inspect/registry.js): the two new blocks, each depth layer (any block you look at in that layer), the old mine
 * levels and the shafts. Plain words, short, specific; no words from agents/ai_words.txt.
 */
import {block, where} from "../inspect/registry.js";
import {layerAt} from "./index.js";
import {levelOf, galleryCell} from "./mine.js";
import {shaftsNear, shaftCell, SHAFT_NONE} from "./shafts.js";
import {BIOMES, worldBiomeAt} from "./biomes/index.js";

/** Query. The id of the depth layer of an aimed block, or null above the deep band. */
const layerOf = (t, game) => layerAt(game.world.terrain.seed, t.x, t.y, t.z)?.id ?? null;

block("cinder_glass", [
  "Lava that cooled too fast to turn into rock. It breaks in curves, like a shell.",
  "Black glass. Hold it to the lava light and the edges go faintly violet.",
]);
block("ash", [
  "Grey ash, soft as flour. Every step leaves a print and lifts a little cloud.",
  "Ash from fires older than anything up top.",
]);

// The old mine levels and the shafts first: they are more specific than the layer they sit in.
where("deep_mine", (t, game) => t.y < 0 && levelOf(t.y) >= 0 && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => galleryCell(game.world.terrain.seed, t.x + dx, t.y, t.z + dz)), [
  "An old gallery, far below the last mine anyone remembers. The timbers still hold.",
  "Rails, frames and a lantern hook. Somebody dug this deep on purpose and came back up the same way.",
  "The lower levels are under water now. The water came in slowly, and nobody stopped it.",
]);
where("deep_shaft", (t, game) => t.y < 8 && t.y > -112 && shaftsNear(game.world.terrain.seed, t.x, t.z, t.x, t.z).some(s => shaftCell(s, t.x, t.y, t.z) !== SHAFT_NONE), [
  "A shaft into the dark. The ramp of rock round its wall goes down further than the light does.",
  "Drop a pebble and count. You lose count before it lands.",
]);
// A biome's own lines come before its layer's: any block looked at inside the biome (deep/biomes/index.js `inspect`).
for (const b of BIOMES) {
  if (!b.inspect) continue;
  where(`deep_biome_${b.id}`, (t, game) => worldBiomeAt(game.world.terrain, t.x, t.y, t.z)?.biome === b, b.inspect);
}
where("deep_flooded", (t, game) => t.y < 0 && layerOf(t, game) === "flooded", [
  "The Flooded Deep. The water here is so still it looks like a floor.",
  "Every lake down here sits at the same height, as if they all agree on something.",
  "The drips keep time. Somewhere below, the water is deeper.",
]);
where("deep_crystal", (t, game) => t.y < 0 && layerOf(t, game) === "crystal", [
  "Deepstone, dark grey. This part of the Crystal Depths has no crystal in it.",
  "The crystal grows in gardens, not everywhere. Look for violet light through a side tunnel.",
]);
where("deep_glowcap", (t, game) => t.y < 0 && layerOf(t, game) === "glowcap", [
  "Slate, cold and dry. The glowing mushrooms grow in forests, and this is not one.",
  "Somewhere near, the air smells of spores.",
]);
where("deep_basalt", (t, game) => t.y < 0 && layerOf(t, game) === "basalt", [
  "Basalt, dark and dry. The rock is warm, and the lava is somewhere else.",
  "These tunnels were made by lava running through, the way a river makes a valley.",
]);
where("deep_underworld", (t, game) => t.y < 0 && layerOf(t, game) === "underworld", [
  "The Underworld, at the bottom of everything: a sea of lava, islands of black glass, ribs of stone arching over it.",
  "The heat comes up in waves. Under the lava there is only core rock.",
  "Lava pours from the roof in thin bright ropes and hisses into the sea.",
]);
