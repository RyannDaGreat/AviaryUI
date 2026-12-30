// House forms and civic silhouettes (palette.js form/yard/patched, homepaint.js ridgeOf/patchCells/yardWall, buildings.js belfry/veranda/portico):
// a cottage turns its gable to the lane and a long house its eaves; the rich fence their yard, the poor patch their roof; the hall, tavern and library each carry a feature a house never has,
// and the hall stands higher than any house.
import {paintLot, GROUND_Y, LOT_TOP, idOf} from "../src/game/frontier/world/paint.js";
import {LIBRARY_H} from "../src/game/frontier/world/buildings.js";
import {paletteOf, TIER} from "../src/game/frontier/world/palette.js";
import {ridgeOf, patchCells} from "../src/game/frontier/world/homepaint.js";
import {lotSizeOf} from "../src/game/frontier/world/layout.js";
import {placesOf} from "../src/game/frontier/world/places.js";
import {venueLayout} from "../src/game/frontier/world/venues.js";
import {NEIGHBOURS, cellKey, reachable} from "../src/game/frontier/world/meals/grid.js";

let failed = 0;
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) failed++; };
const town = {name: "Testford", biome: "plains", stock: {wood: 5, stone: 0}, lots: []};
const home = (tier, n) => ({tier, people: Array.from({length: n}, (_, i) => ({id: i, age: 30, slot: i, partner: null}))});
const lotOf = (kind, size, home_) => ({kind, x0: 100, z0: 100, x1: 100 + size.w - 1, z1: 100 + size.d - 1, face: "s", home: home_});
const paint = (lot, biomeTown = town) => { const cells = new Map(); paintLot((x, y, z, id) => cells.set(`${x},${y},${z}`, id), biomeTown, lot); return cells; };
const topOf = cells => Math.max(...[...cells].filter(([, id]) => id).map(([k]) => Number(k.split(",")[1])));
const has = (cells, id) => [...cells.values()].includes(id);

const poor = paletteOf(town, {tier: TIER.POOR, distance: 50, residents: 2}), avg = paletteOf(town, {tier: TIER.AVERAGE, distance: 50, residents: 3}), rich = paletteOf(town, {tier: TIER.RICH, distance: 50, residents: 6});
check(poor.form === "cottage" && avg.form === "house" && rich.form === "long house", "the form follows the household: cottage, house, long house");
check([poor, rich].every(p => p.reasons.some(r => /gable|eaves/.test(r.why))), "the cottage and the long house each say why in their reasons");
check(rich.yard !== null && avg.yard === null && poor.yard === null, "only the rich fence their yard");
check(poor.patched && !avg.patched && !rich.patched, "only the poor patch their roof");
check(ridgeOf("cottage", 7, 7, false) === false && ridgeOf("long house", 13, 9, false) === true && ridgeOf("house", 9, 9, true) === false, "a cottage turns its gable to the lane, a long house its eaves");
check(ridgeOf("cottage", 11, 7, false) === true, "a cottage wider than a roof can be held up keeps the plot's way");
check(patchCells(7, 7, 11).length === 3 && patchCells(7, 7, 11).every(p => p.a >= 1 && p.a <= 5 && p.c !== 3), "patches lie off the ridge and the gable ends");

const stoneTown = {...town, biome: "hills"}, richHouse = paint(lotOf("house", lotSizeOf("house", home(TIER.RICH, 6)), home(TIER.RICH, 6)), stoneTown), poorHouse = paint(lotOf("house", lotSizeOf("house", home(TIER.POOR, 2)), home(TIER.POOR, 2)), stoneTown);
check(has(richHouse, idOf("stone_wall")), `a rich house has its yard wall`);
check(!has(poorHouse, idOf("stone_wall")), "a poor house has no yard wall");
check(has(poorHouse, idOf("oak_planks")) && [...poorHouse.keys()].filter(k => Number(k.split(",")[1]) > GROUND_Y + 3 && poorHouse.get(k) === idOf("oak_planks")).length >= 1, "a poor roof has plank patches over the walls");

const hall = paint(lotOf("venue:hall", lotSizeOf("venue:hall")), {...town, lots: []}), tavern = paint(lotOf("venue:tavern", lotSizeOf("venue:tavern"))), library = paint(lotOf("library", lotSizeOf("library")));
check(has(hall, idOf("stone_brick_slab")), "the hall has a stone belfry cap on its ridge");
check(has(hall, idOf("red_brick_stair_n")) || has(hall, idOf("red_brick_stair_s")), "the hall has a red clay tile roof");
check(["n", "s", "e", "w"].some(f => has(library, idOf(`slate_tile_stair_${f}`))), "the library has a slate roof (the 9x13 library's ridge runs along its depth, so its stairs face east and west)");
check(has(tavern, idOf("thatch_slab")), "the tavern has a veranda of roof slabs along its front");
check([...library.entries()].filter(([k, id]) => id === idOf("stone_brick") && Number(k.split(",")[1]) === GROUND_Y + LIBRARY_H && Number(k.split(",")[2]) === 100 + lotSizeOf("library").d).length >= 5, "the library has a beam on pillars in front of its door");
const libSize = lotSizeOf("library");
check(library.get(`${100 + ((libSize.w - 1) >> 1)},${GROUND_Y + LIBRARY_H + 2},${100 + libSize.d}`) === idOf("stone_brick"), "the library has a stepped pediment over the beam, its apex over the door");
check(has(hall, idOf("lantern")) && has(tavern, idOf("lantern_chained")), "the hall spire and the tavern veranda carry lanterns");
check(topOf(hall) - GROUND_Y <= LOT_TOP, `a lot repaint clears the whole hall (${topOf(hall) - GROUND_Y} over the ground, LOT_TOP ${LOT_TOP})`);
check(topOf(hall) > topOf(richHouse) + 2, `the hall (${topOf(hall) - GROUND_Y} over the ground) stands higher than the tallest house (${topOf(richHouse) - GROUND_Y})`);
// the inside of the tavern and the hall: furniture at the published places, every seat and the cook's place reached from the door over open cells
for (const [kind, lot, cells] of [["tavern", lotOf("venue:tavern", lotSizeOf("venue:tavern")), tavern], ["hall", lotOf("venue:hall", lotSizeOf("venue:hall")), hall]]) {
  const places = placesOf(lot), W = lot.x1 - lot.x0 + 1, D = lot.z1 - lot.z0 + 1, lay = venueLayout(kind, W, D);
  check(places.seats.length === lay.seats.length && places.table.length === lay.tables.length && places.seats.length >= 20, `the ${kind} publishes ${places.seats.length} seats at ${places.table.length} table cells through placesOf`);
  check(places.seats.every(s => cells.get(`${Math.floor(s.x)},${GROUND_Y + 1},${Math.floor(s.z)}`)), `the ${kind}: a stool stands on every published seat`);
  check(places.table.every(t => cells.get(`${Math.floor(t.x)},${GROUND_Y + 1},${Math.floor(t.z)}`)), `the ${kind}: a table stands on every published table cell`);
  check(!!cells.get(`${Math.floor(places.food.x)},${GROUND_Y + 1},${Math.floor(places.food.z)}`) && !!cells.get(`${Math.floor(places.hearth.x)},${GROUND_Y + 1},${Math.floor(places.hearth.z)}`), `the ${kind}: the pantry counter and the hearth stand where published`);
  const blocked = new Set([...lay.tables, ...lay.seats.map(s => [s.u, s.v]), lay.pantry, lay.sink, ...lay.store].map(cellKey)), open = (u, v) => u >= 1 && u <= W - 2 && v >= 1 && v <= D - 2 && !blocked.has(cellKey([u, v]));
  const reach = reachable(open, [lay.doorU, 1]), near = c => NEIGHBOURS.some(([du, dv]) => reach.has(cellKey([c[0] + du, c[1] + dv])));
  check(lay.seats.every(s => near([s.u, s.v])) && reach.has(cellKey(lay.cook)), `the ${kind}: every seat and the cook's place are reached from the door over open cells`);
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
