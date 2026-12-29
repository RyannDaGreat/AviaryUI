// Lantern City skylines (variety295): the district character is pure and deterministic, the styles differ, every tower is within the width and sky limits, and planned cities differ from each other.
// Usage: node apps/voxel/tests/skyline295.mjs
import assert from "node:assert/strict";
import {cityCharacter, towerFloors, crownOf, SKYLINE_STYLES, BLOCK_MIXES, CROWNS, MAST_MIN, MAST_SPAN} from "../src/game/structures/skyline.js";
import {blockKind} from "../src/game/structures/city.js";
import {planAt} from "../src/game/structures.js";
import {createTerrain} from "../src/game/terrain.js";
import {CURRENT_ERA} from "../src/game/world/era.js";

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };
const PIERS = 5, DISTRICTS = 4000;
// doctests of skyline.js
assert.equal(cityCharacter(12345, PIERS).style, "ridge"); assert.equal(cityCharacter(12345, PIERS).piers.length, 2);
assert.equal(towerFloors({style: "downtown", h: 0}, 0, 0, 0), 12); assert.equal(towerFloors({style: "downtown", h: 0}, 3, 3, 0), 3);
assert.equal(crownOf(0).kind, "none"); assert.equal(crownOf(500).kind, "mast"); assert.equal(crownOf(999).kind, "beacon");
checks += 7;
// determinism and spread
assert.deepEqual(cityCharacter(777, PIERS), cityCharacter(777, PIERS)); checks++;
const styles = new Map();
for (let i = 0; i < DISTRICTS; i++) {
  const c = cityCharacter(i * 7919, PIERS);
  styles.set(c.style, (styles.get(c.style) ?? 0) + 1);
  ok(c.piers[0] !== c.piers[1] && c.piers.every(p => p >= 0 && p < PIERS), "two different piers");
  ok(c.hwBase === 5 || c.hwBase === 6, "base width 5 or 6, so a tower is 5..7 wide (a block is 8 + 3 wide)");
  ok(BLOCK_MIXES.includes(c.mix), "mix is one of the mixes");
}
ok(styles.size === Object.keys(SKYLINE_STYLES).length, "every style occurs");
ok(Math.max(...styles.values()) / DISTRICTS < 0.4, "no style is a large majority");
// heights: peaks are taller than the edge in every style; a low-rise district is lower than a high-rise one
for (const name of Object.keys(SKYLINE_STYLES)) {
  const c = {style: name, h: 3}, peaks = SKYLINE_STYLES[name].peaks(3), peak = towerFloors(c, ...peaks[0], 0), edge = towerFloors(c, 3, 3, 0);
  ok(peak >= edge, `${name}: peak ${peak} is not below the corner ${edge}`);
}
ok(towerFloors({style: "lowrise", h: 0}, 0, 0, 3) < towerFloors({style: "highrise", h: 0}, 0, 0, 0) + 1, "lowrise is lower than highrise");
// crowns
const crowns = new Set();
for (let r = 0; r < 1000; r++) { const c = crownOf(r * 1000003 % 4294967296); crowns.add(c.kind); ok(CROWNS.some(([k]) => k === c.kind) && c.mast >= MAST_MIN && c.mast < MAST_MIN + MAST_SPAN, "crown in range"); }
ok(crowns.size === CROWNS.length, "every crown kind occurs");
// blockKind with the default mix is unchanged
ok(blockKind(1, 1, 5) === "tower" && blockKind(0, 0, 5) === "lantern" && blockKind(2, 2, 39) === "tower" && blockKind(2, 2, 40) === "rows", "blockKind default mix");
ok(blockKind(2, 2, 40, [55, 70, 85]) === "tower", "blockKind takes a mix");
// planned cities: seeds differ in their skyline; towers within the width and the sky limits
const gen = [...Array(6).keys()].map(s => createTerrain(`sky295-${s}`, CURRENT_ERA)), seen = new Set();
let cities = 0;
for (const g of gen) for (let ix = -4; ix < 4; ix++) for (let iz = -4; iz < 4; iz++) {
  const p = planAt(g, "city", ix, iz); if (!p) continue;
  cities++; seen.add(JSON.stringify(p.blocks.filter(b => b.floors).map(b => [b.bi, b.bj, b.floors])));
  for (const b of p.blocks.filter(b => b.floors)) { ok(b.hw >= 5 && b.hw <= 7, "tower width 5..7"); ok(b.floors >= 2 && p.level + 5 * b.floors <= 118, `tower under the sky limit (level ${p.level}, ${b.floors} floors)`); }
}
ok(cities >= 4, `planned some cities (${cities})`);
ok(seen.size === cities, "every planned city has its own skyline");
console.log(`skyline295: ok, ${checks} checks, ${cities} cities, styles ${JSON.stringify(Object.fromEntries(styles))}`);
