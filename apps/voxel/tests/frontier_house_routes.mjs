// Every house is walkable inside: on the real painted blocks a body (walk.js) can walk from the doorstep to every place of the house (each sim bed slot, the seats, the table, the larder's standing cell, the tool place,
// the firewood stand), ending on the place's own cell or on a free cell right beside it (the use side of the furniture).
// Forms: every size (poor, poor family, average, rich, rich large) x households of 1..5 (single adults, couples, children) x every biome style x the four door sides; and every house of every Frontier plan (flat and varied land) as the plan holds it.
// Run: cd apps/voxel && node tests/frontier_house_routes.mjs   (HOUSE_ROUTES_SHOW=1 lists the failures)
import {ID, blocks} from "../src/game/blocks.js";
import {isMovingPart} from "../src/game/multiblock/define.js";
import {paintLot, doorOf, bedSlots, GROUND_Y, HOUSE_BED_SLOTS} from "../src/game/frontier/world/paint.js";
import {houseBedRoute} from "../src/game/frontier/world/homeroute.js";
import {housePlaces} from "../src/game/frontier/world/places.js";
import {lotSizeOf} from "../src/game/frontier/world/layout.js";
import {findRoute, lineWalkable} from "../src/game/frontier/world/walk.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {LAND_PLANS} from "../src/game/frontier/world/land/plan.js";

const BIOMES = ["plains", "forest", "hills", "coast", "desert", "snow"], FACES = ["s", "n", "e", "w"], TIERS = [0, 1, 2];
const NEAR_ENOUGH = 1.5; // bodies.js: a body that ends this close to its plan spot is at it (the bed block itself is no place to stand)
const ORIGIN = 200, BESIDE = 1; // BESIDE: cells (Manhattan) between the end of the route and the place that still count as "a free cell beside it"
/** Households by size: who is in the house (age, partner = the id of the other of a couple). A couple with children, a lone adult, three adults, five mixed. */
const HOUSEHOLDS = {
  1: [{age: 30}], 2: [{age: 30, partner: 1}, {age: 29, partner: 0}], 3: [{age: 30, partner: 1}, {age: 29, partner: 0}, {age: 5}],
  4: [{age: 30, partner: 1}, {age: 29, partner: 0}, {age: 8}, {age: 3}], 5: [{age: 30, partner: 1}, {age: 29, partner: 0}, {age: 12}, {age: 8}, {age: 2}],
};
let checked = 0, bad = 0, houses = 0, noPlace = 0;
const failures = [];

/** Query. A block world of flat ground at GROUND_Y (top block y = GROUND_Y) plus everything one painted house puts over it. */
function paintedWorld(lot, biome) {
  const map = new Map(), put = (x, y, z, id) => map.set(x + "," + y + "," + z, id);
  paintLot(put, {biome, name: "T", stock: {}, lots: [lot]}, lot);
  return {getBlock: (x, y, z) => map.get(x + "," + y + "," + z) ?? (y <= GROUND_Y ? ID.stone : 0)};
}
const isDoor = isMovingPart; // the walker's own test (bodies.js doorAt): a part of a moving construct. The shape "door" is no door since the doors are multiblocks: the leaf at the doorway border closed every way in (found when findRoute began to look at borders)

/** Command. Paints a house lot (at the flat level) and checks a route from its doorstep to each of its places; counts into `checked`, `bad` and `failures`. */
function checkHouse(lot, biome, label) {
  houses++;
  const flat = {...lot, y: undefined}, world = paintedWorld(flat, biome), places = housePlaces(flat), {out} = doorOf(flat), n = (flat.home?.people ?? []).length;
  const targets = [["tool", places.tool], ["larder", places.food.stand], ["table", places.table[0]], ["firewood stand", places.stack.stand], ...places.seats.map((s, i) => [`seat ${i}`, s]), ...bedSlots(flat).slice(0, Math.max(n, 1)).map((b, i) => [`bed ${i}`, {x: b.lie[0], z: b.lie[1]}])];
  for (const [what, p] of targets) {
    if (!p) { noPlace++; continue; } // a 7x7 house with a full household has no table: housePlaces answers undefined (not a bed route; counted and printed below)
    checked++;
    const r = findRoute(world, {x: out[0] + 0.5, y: GROUND_Y + 1, z: out[1] + 0.5}, [p.x, p.z], {doorAt: (x, y, z) => isDoor(world.getBlock(x, y, z))}), end = r.points.at(-1);
    const gap = Math.abs(Math.floor(end[0]) - Math.floor(p.x)) + Math.abs(Math.floor(end[2]) - Math.floor(p.z));
    if (!(r.complete || gap <= BESIDE)) { bad++; failures.push(`${label}: no route to ${what} at ${Math.floor(p.x)},${Math.floor(p.z)}; ends ${gap} cells away`); }
  }
  // the walk the schedule sends a sleeper on (schedule.js bedRouteOf = homeroute.js houseBedRoute): every straight stretch of it, up to the bed itself, is open floor (it never cuts through a partition wall),
  // and the bed's lie spot is within a body's NEAR_ENOUGH of the last open stretch's end
  for (let k = 0; k < HOUSE_BED_SLOTS; k++) {
    checked++;
    const way = houseBedRoute(flat, k), open = way.slice(1, -1); // from the door on: the lane cell outside is a path block a little lower than the floor, which the body's own route search steps over
    const shut = open.slice(1).findIndex((q, i) => !lineWalkable(world, [open[i][0], open[i][1]], [q[0], q[1]], GROUND_Y + 1, (x, y, z) => isDoor(world.getBlock(x, y, z))));
    const [ex, ez] = open.at(-1), [bx, bz] = way.at(-1), r = findRoute(world, {x: ex, y: GROUND_Y + 1, z: ez}, [bx, bz], {doorAt: (x, y, z) => isDoor(world.getBlock(x, y, z))}), end = r.points.at(-1) ?? [ex, 0, ez];
    const reach = Math.hypot(bx - end[0], bz - end[2]); // how close the body's own search gets to the lie spot (bodies.js reports a body that stays further than NEAR_ENOUGH)
    if (shut >= 0 || reach > NEAR_ENOUGH) { bad++; failures.push(`${label}: the walk to bed ${k} ${shut >= 0 ? `is shut at stretch ${shut}` : `ends ${reach.toFixed(2)} blocks from the lie spot (${end[0]},${end[2]} to ${bx},${bz})`}`); }
  }
}

for (const tier of TIERS) for (const n of Object.keys(HOUSEHOLDS).map(Number)) for (const biome of BIOMES) for (const face of FACES) {
  const people = HOUSEHOLDS[n].map((p, i) => ({id: i, slot: i, partner: null, ...p})), home = {people, tier};
  const {w, d} = lotSizeOf("house", home), alongZ = face === "n" || face === "s";
  checkHouse({kind: "house", x0: ORIGIN, z0: ORIGIN, x1: ORIGIN + (alongZ ? w : d) - 1, z1: ORIGIN + (alongZ ? d : w) - 1, face, home}, biome, `form tier ${tier} x${n} ${biome} face ${face} (${w}x${d})`);
}
/** Pure function (seeded). A household of 1..5 people of every age, some of them couples: what the sim can make of a house over the days (births, deaths, lodgers, a family moving in). */
const lcg = seed => () => (seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32;
function randomHome(rnd) {
  const people = Array.from({length: 1 + Math.floor(rnd() * HOUSE_BED_SLOTS)}, (_, i) => ({id: 1 + Math.floor(rnd() * 999), slot: i, age: Math.floor(rnd() * 70), partner: null}));
  for (let i = 0; i + 1 < people.length; i++) if (rnd() < 0.4 && !people[i].partner && people[i].age > 16 && people[i + 1].age > 16) { people[i].partner = people[i + 1].id; people[i + 1].partner = people[i].id; }
  return {people, tier: Math.floor(rnd() * 3)};
}
const rnd = lcg(7), LIVE_HOMES_PER_LOT = 2; // the plan's own lots, each with households the sim can grow into
for (const plan of Object.values(PLANS)) for (const t of plan.towns) for (const lot of t.lots) if (lot.kind === "house") for (let k = 0; k < LIVE_HOMES_PER_LOT; k++) { const home = randomHome(rnd); checkHouse({...lot, home}, t.biome, `flat ${t.name} house at ${lot.x0},${lot.z0} with a grown household of ${home.people.length} (${k}) ${JSON.stringify({lot: [lot.x0, lot.z0, lot.x1, lot.z1, lot.face], home})}`); };
for (const [set, plans] of [["flat", PLANS], ["land", LAND_PLANS]]) for (const [sim, plan] of Object.entries(plans)) for (const t of plan.towns) for (const lot of t.lots) {
  if (lot.kind === "house") checkHouse(lot, t.biome, `${set} ${sim} ${t.name} house at ${lot.x0},${lot.z0}`);
}
if (process.env.HOUSE_ROUTES_SHOW) console.log(failures.join("\n"));
const byWhat = new Map(); for (const f of failures) { const k = f.replace(/^.*: no route to /, "").replace(/ at .*/, ""); byWhat.set(k, (byWhat.get(k) ?? 0) + 1); }
console.log(`${houses} houses, ${checked} places checked, ${bad} unreachable${bad ? ": " + [...byWhat].map(e => e.join(" x")).join(", ") : ""}`);
console.log(`${noPlace} places a house does not have (a table in a crowded small house)`);
if (bad) { console.log("FAIL houses with a place no body can walk to"); process.exit(1); }
console.log("ok   every place of every house can be walked to from the doorstep");
