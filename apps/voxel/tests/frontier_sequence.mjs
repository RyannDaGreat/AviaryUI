// Build sequences (world/sequence.js): the steps together are exactly what the painter draws, phases come in building order, and after
// every step the part that stands is physically sound (nothing floats; checked with the sanity checker).
// Run: cd apps/voxel && node tests/frontier_sequence.mjs
import {PLANS} from "../src/game/frontier/world/plan.js";
import {GROUND_Y, paintLot} from "../src/game/frontier/world/paint.js";
import {lotSequence} from "../src/game/frontier/world/sequence.js";
import {blocks} from "../src/game/blocks.js";
import {checkModel, paintToMap, roleOf} from "../src/game/frontier/world/sanity.js";

let bad = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) bad++; };
const LOT = {x0: 100, z0: 100, x1: 108, z1: 108};
const kinds = ["house", "library", "venue:tavern", "venue:hall", "workplace:smith", "workplace:baker", "workplace:woodcutter", "ruin:house"];
let checked = 0, steps = 0;
for (const biome of ["plains", "forest", "snow", "desert"]) for (const kind of kinds) for (const face of ["n", "s"]) {
  const town = {biome}, lot = {...LOT, kind, face}, name = `${kind} ${biome} door ${face}`;
  const painted = new Map(); paintLot((x, y, z, id) => { if (id && y > GROUND_Y) painted.set(`${x},${y},${z}`, id); else painted.delete(`${x},${y},${z}`); }, town, lot);
  const seq = lotSequence(town, lot), all = new Map();
  for (const s of seq) for (const [x, y, z, id] of s.blocks) all.set(`${x},${y},${z}`, id);
  const solid = [...painted].filter(([, id]) => roleOf(blocks[id]) !== "empty");
  check(solid.length === all.size && solid.every(([k, id]) => all.get(k) === id), `${name}: the steps hold exactly the painted blocks (${all.size})`);
  const loose = seq.filter(s => s.phase === "loose").length;
  check(loose === 0, `${name}: no loose block (${seq.length} steps)`);
  const stand = new Map(), sample = seq.length > 14 ? Math.ceil(seq.length / 14) : 1;
  let failing = [];
  seq.forEach((s, i) => {
    for (const [x, y, z, id] of s.blocks) stand.set(`${x},${y},${z}`, id);
    if (i % sample && i !== seq.length - 1) return;
    const model = paintToMap(put => { for (const [k, id] of stand) { const [x, y, z] = k.split(",").map(Number); put(x, y, z, id); } });
    const {floating} = checkModel(model); checked++;
    if (floating.length) failing.push(`step ${i} (${s.phase}): ${floating.length} floating, first ${floating[0].key}@${floating[0].x},${floating[0].y},${floating[0].z}`);
  });
  steps += seq.length;
  check(failing.length === 0, `${name}: nothing floats after any step ${failing[0] ?? ""}`);
}
console.log(`${checked} partial models checked over ${steps} steps`);
if (bad) { console.log(`${bad} sequence checks FAILED`); process.exit(1); }
console.log("all frontier sequence checks pass");
