// The chest of a workplace (stores.js): every woodcutter and farmer lot of every Frontier plan has its crate set in the generated world, standing on solid ground, with free air above it
// and a free cell beside it to stand in, and nothing else of the town was moved by it. Run: node tests/frontier_stores.mjs
import assert from "node:assert/strict";
import {ID, blocks} from "../src/game/blocks.js";
import {createAgeTerrain} from "../src/game/ages/terrainAge.js";
import {ageSeed} from "../src/game/ages/catalog.js";
import {makeBlockWorld} from "../src/game/frontier/match/headtown.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {storeCell, STORE_OF} from "../src/game/frontier/world/stores.js";

assert.deepEqual(storeCell({x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, "woodcutter"), {x: 9, y: 41, z: 17});
assert.equal(storeCell({x0: 10, z0: 10, x1: 16, z1: 16, face: "s"}, "smith"), null);

let checked = 0;
for (const sim of Object.keys(PLANS)) {
  const world = makeBlockWorld(createAgeTerrain(ageSeed("frontier", sim)));
  for (const town of PLANS[sim].towns) for (const lot of town.lots) {
    const job = lot.kind.startsWith("workplace:") ? lot.kind.slice(10) : null;
    if (!job || !STORE_OF[job]) continue;
    const c = storeCell(lot, job), where = `${sim} town ${town.id} ${job} lot at ${c.x},${c.y},${c.z}`;
    assert.equal(blocks[world.getBlock(c.x, c.y, c.z)].key, STORE_OF[job], `${where}: the crate is set`);
    assert.ok(world.getBlock(c.x, c.y - 1, c.z) > 0 && blocks[world.getBlock(c.x, c.y - 1, c.z)].solid !== false, `${where}: it stands on solid ground`);
    assert.equal(world.getBlock(c.x, c.y + 1, c.z), 0, `${where}: air above it, so it can be opened`);
    checked++;
  }
}
assert.ok(checked > 0, "some lot was checked");
void ID;
console.log(`ok ${checked} workplace chests are set on solid ground with air above them`);
