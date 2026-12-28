// Node checks (no browser) for game/waterline.js: its doctest examples, the mesher's corner height equals the shared one, and a column that is
// not loaded (block id -1) counts as air instead of crashing.
// Usage (from apps/voxel):  node tests/waterline.mjs
import {ID} from "../src/game/blocks.js";
import {cornerHeightBy, mediumAt, cameraMedium, topHeight, surfaceY} from "../src/game/waterline.js";
import {cornerHeight} from "../src/game/mesher.js";
import {RW, RSY} from "../src/game/light.js";
// ---- water line
{
const eq = (a, b, label) => { if (Math.abs(a - b) > 1e-9 && a !== b) throw new Error(`${label}: ${a} != ${b}`); console.log("ok", label, a); };
eq(cornerHeightBy((dx, dy) => dy === 0 ? ID.water_8 : 0, 0, "water"), 0.9, "pool");
eq(cornerHeightBy(() => ID.water_8, 0, "water"), 1, "water above");
eq(cornerHeightBy((dx, dy, dz) => dx === 0 && dy === 0 && dz === 0 ? ID.water_8 : 0, 3, "water"), 9 / 13, "lone source");
const pool = (x, y) => y === 5 ? ID.water_8 : 0;
eq(mediumAt(pool, 3.5, 5.5, 3.5), "water", "inside");
eq(mediumAt(pool, 3.5, 5.95, 3.5), null, "above the surface in the cell");
// the same region read through the mesher's cornerHeight and through cornerHeightBy, on random cells and kinds
const region = new Uint16Array(RSY * 3), ids = [0, ID.water_8, ID.water_5, ID.water_2, ID.stone, ID.lava_8, ID.lava_3];
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let trial = 0; trial < 2000; trial++) {
  for (let j = 0; j < region.length; j++) region[j] = ids[Math.floor(rnd() * ids.length)];
  const i = RSY + RW + 1 + Math.floor(rnd() * 10);
  for (const kind of ["water", "lava"]) for (let k = 0; k < 4; k++)
    eq(cornerHeightBy((dx, dy, dz) => region[i + dx + dz * RW + dy * RSY], k, kind), cornerHeight(region, i, k, kind), `trial ${trial} ${kind} k${k}`);
}
const flat = (x, y, z) => y <= 5 ? ID.water_8 : 0;
eq(surfaceY(flat, 3.5, 3.5, 6.2), 5.9, "surfaceY of a wide pool"); // a lone column: the neighbours are water too
eq(surfaceY(() => 0, 3.5, 3.5, 6.2), null, "no water");
eq(mediumAt(flat, 3.5, 5.95, 3.5), null, "above the surface in the cell");
eq(mediumAt(flat, 3.5, 4.5, 3.5), "water", "water below");

}
// ---- a column that is not loaded (block id -1) is air, never a crash
{
  const unloaded = () => -1, ok = (c, label) => { if (!c) throw new Error("FAILED " + label); console.log("ok", label); };
  ok(mediumAt(unloaded, 3.5, 5.5, 3.5) === null, "mediumAt: unloaded is not a liquid");
  ok(surfaceY(unloaded, 3.5, 3.5, 6.2) === null, "surfaceY: unloaded has no surface");
  ok(topHeight((x, y, z) => x < 3 ? -1 : ID.water_8, 3, 5, 3, 3.5, 3.5, "water") > 0, "topHeight: an unloaded neighbour counts as air");
  ok(cornerHeightBy(() => -1, 0, "water") === 0, "cornerHeightBy: all unloaded");
  ok(cameraMedium({getBlock: unloaded}, [3.5, 5.5, 3.5]) === null, "cameraMedium: unloaded");
  ok(cameraMedium({getBlock: (x, y, z) => y === 5 ? -1 : ID.water_8}, [3.5, 4.5, 3.5]) === "water", "cameraMedium: water under an unloaded cell");
}
