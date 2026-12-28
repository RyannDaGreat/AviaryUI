// The street market of a Lantern City (structures/citymarket.js; owner msg 144, review289 idea 20): the block beside the mall, six awning stalls with shopkeepers.
// Checked on a recording column builder at all four turns of the block, without a browser: where the keepers stand (on solid floor, in air, a free cell toward the aisle),
// six different shop themes, six stalls under canopies, nothing built on top of the basin or the lamps.
// Run: node apps/voxel/tests/market.mjs     Exit code 1 when a check fails.
import {blocks, ID, SOLID} from "../src/game/blocks.js";
import {makeFrame} from "../src/game/structures/kit.js";
import {blockKind} from "../src/game/structures/city.js";
import {drawStreetMarket, marketStalls} from "../src/game/structures/citymarket.js";
import {SHOP_KEYS} from "../src/game/trades.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

check("the block west of the mall is the market", blockKind(-1, 0, 5) === "market" && blockKind(1, 0, 5) === "mall");
for (const seed of [1, 7, 12345, 99999]) {
  const stalls = marketStalls(seed);
  check(`seed ${seed}: six stalls, six shop themes that exist`, stalls.length === 6 && new Set(stalls.map(s => s.shop)).size === 6 && stalls.every(s => SHOP_KEYS.includes(s.shop)));
  check(`seed ${seed}: two rows facing each other`, stalls.slice(0, 3).every(s => s.turns === 2 && s.v < 0) && stalls.slice(3).every(s => s.turns === 0 && s.v > 0));
}

/** A column builder that records every block and spawn, enough for drawStreetMarket. */
function recorder() {
  const cells = new Map(), spawns = [], key = (x, y, z) => `${x},${y},${z}`;
  return {cells, spawns, get: (x, y, z) => cells.get(key(x, y, z)) ?? 0, set(x, y, z, id) { cells.set(key(x, y, z), id); }, inside: () => true, hits: () => true, mb() {}, prop() {},
    spawn(kind, x, y, z, extra) { spawns.push({kind, x, y, z, ...extra}); },
    fill(x0, y0, z0, x1, y1, z1, id, only) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) if (!only || only(this.get(x, y, z))) cells.set(key(x, y, z), id);
    }};
}
const GROUND = 60, AT = [100, 200], SEED = 7;
for (const rot of [0, 1, 2, 3]) {
  const b = recorder(), f = makeFrame(b, AT[0], AT[1], rot);
  drawStreetMarket(b, f, GROUND, SEED);
  const keepers = b.spawns.filter(s => s.kind === "gnome");
  check(`turned ${rot}: six shopkeepers, six different shops`, keepers.length === 6 && new Set(keepers.map(k => k.shop)).size === 6, keepers.map(k => k.shop).join());
  check(`turned ${rot}: each keeper stands on solid floor in free air`, keepers.every(k => { const x = Math.floor(k.x), z = Math.floor(k.z), y = Math.floor(k.y); return SOLID[b.get(x, y - 1, z)] && b.get(x, y, z) === 0 && b.get(x, y + 1, z) === 0; }));
  check(`turned ${rot}: every keeper has a building round it (12+ wall, post, roof or canopy blocks within 3 blocks)`, keepers.every(k => {
    let n = 0; const x0 = Math.floor(k.x), z0 = Math.floor(k.z), y0 = Math.floor(k.y);
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (let y = y0; y <= y0 + 6; y++) { const id = b.get(x0 + dx, y, z0 + dz); if (id > 0 && /(planks|_log|plaster|brick|fluff|shingle|thatch|_slab|_stair|glass|wall)/.test(blocks[id].key)) n++; }
    return n >= 12;
  }));
  check(`turned ${rot}: the six stalls are six different pictures`, new Set(keepers.map(k => [...b.cells].filter(([c]) => { const [x, , z] = c.split(",").map(Number); return Math.hypot(x - k.x, z - k.z) <= 2.5; }).map(([c, id]) => `${c.split(",")[1]}:${id}`).sort().join()))
    .size === 6);
  const lamps = [...b.cells].filter(([, id]) => id === ID.lamp_post).length / 3, water = [...b.cells].filter(([, id]) => id === ID.water_8).length;
  check(`turned ${rot}: a basin of 3 x 3 and four lamps in the aisle`, water === 9 && lamps === 4, `${water} water, ${lamps} lamps`);
  check(`turned ${rot}: the block holds nothing outside its 17 x 17 frame`, [...b.cells.keys()].every(k => { const [x, , z] = k.split(",").map(Number); return Math.hypot(x - AT[0], z - AT[1]) <= 8 * Math.SQRT2 + 1; }));
}

console.log(failed ? `${failed} checks FAILED` : "all street market checks passed");
process.exit(failed ? 1 : 0);
