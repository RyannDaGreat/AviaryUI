// Measures the surface share and the vividness of every overworld biome (owner msg 295: "The more vibrant something looks, the more special and thus rare it should be").
//   share: columns of a 5000 x 5000 block square (step 50) on 6 seeds that fall in the biome (the same sampling as tests/vivid_rarity.mjs).
//   vividness (src/game/vividness.js): over real generated land, the mean of saturation x brightness of the block colours a player sees from above (the visible top block; a plant over
//   its ground counts half and half, trees and mushrooms are the visible block where they stand) x (1 + the light that block gives, 0..1).
// Run: node tests/vivid_measure.mjs     Prints a table; changes nothing. PER_BIOME=n sets the generated columns per biome (default 24, each read at 16 cells).
import {createTerrain} from "../src/game/terrain.js";
import {BIOMES} from "../src/game/biomes.js";
import {blocks} from "../src/game/blocks.js";
import {CS, SEA} from "../src/game/constants.js";
import {surfaceVividness, hexToRgb} from "../src/game/vividness.js";

const SEEDS = ["penguin", "a", "b", "c", "d", "e"], HALF = 2500, STEP = 50, GRID = (2 * HALF) / STEP;
const PER_BIOME = Number(process.env.PER_BIOME ?? 24), LATTICE = 4;
/** The strongest light a block gives (blocks.js: lava and the lumen block give 15). */
const MAX_LIGHT = 15;
const colourOf = id => hexToRgb(blocks[id].color);

const counts = {}, sums = {};
let total = 0;
for (const seed of SEEDS) {
  const gen = createTerrain(seed), where = {};
  for (let iz = 0; iz < GRID; iz++) for (let ix = 0; ix < GRID; ix++) {
    const x = -HALF + ix * STEP, z = -HALF + iz * STEP, b = gen.biomeAt(x, z);
    counts[b] = (counts[b] ?? 0) + 1; total++;
    (where[b] ??= []).push([x, z]);
  }
  for (const [b, list] of Object.entries(where)) {
    const take = Math.max(1, Math.round(PER_BIOME / SEEDS.length)), stride = Math.max(1, Math.floor(list.length / take));
    const s = sums[b] ??= {n: 0, sv: 0, lit: 0};
    for (let i = 0; i < list.length && i < take * stride; i += stride) {
      const [x, z] = list[i], cx = Math.floor(x / CS), cz = Math.floor(z / CS), col = gen.generateColumn(cx, cz).blocks, colH = col.length / (CS * CS);
      for (let j = 0; j < LATTICE; j++) for (let k = 0; k < LATTICE; k++) {
        const lx = (j * CS) / LATTICE, lz = (k * CS) / LATTICE, at = y => col[(y * CS + lz) * CS + lx];
        let y = colH - 1; while (y > 0 && at(y) === 0) y--;
        if (y < SEA) continue; // the sea and lake floors are not the land's look
        const top = at(y), ground = !blocks[top].solid && y > 0 ? at(y - 1) : top;
        const seen = top === ground ? [colourOf(top)] : [colourOf(top), colourOf(ground)];
        s.sv += seen.reduce((sum, c) => sum + surfaceVividness(c, blocks[top].light / MAX_LIGHT), 0) / seen.length; s.n++;
        if (blocks[top].light > 0) s.lit++;
      }
    }
  }
}
const rows = Object.entries(counts).map(([b, n]) => {
  const s = sums[b] ?? {n: 0, sv: 0, lit: 0};
  return [BIOMES[b]?.name ?? b, b, (100 * n / total).toFixed(2), s.n ? (s.sv / s.n).toFixed(3) : "-", s.n ? (s.lit / s.n).toFixed(2) : "-", s.n];
}).sort((a, b) => b[3] - a[3]);
console.log(["biome", "id", "share%", "vividness", "glowing share", "land cells"].join("\t"));
for (const r of rows) console.log(r.join("\t"));
console.log("total columns", total);
