// The civil airport (airport/site.js): natural plans exist, are rare, era gated and repeatable; a built airport has real blocks, a flat clear runway with numbers and lights, no hovering ground,
// every place of it can be walked to from the entrance, its signs are readable, its people and shops are declared, and no other structure overlaps it.
// Run: node tests/airport295.mjs      (exit code 1 on a failed check; about 5 minutes: it builds whole airports)
import {createTerrain} from "../src/game/terrain.js";
import {blocks, ID} from "../src/game/blocks.js";
import {planAt} from "../src/game/structures.js";
import {ERA_AIRPORT} from "../src/game/world/era.js";
import {GRID, localToWorld, inPlan} from "../src/game/airport/site.js";
import {PAD, SKIRT, RUNWAY, GATES, TOWER, ARRIVAL, FORECOURT, HANGARS, AIRCRAFT, numberCells, runwayNumbers} from "../src/game/airport/layout.js";
import {aircraftSlots} from "../src/game/airport/runtime.js";
import {SIGNS} from "../src/game/airport/lore.js";
import {judge, LEGIBLE} from "../src/game/signs/layout.js";
import {CohWorld, columnsOfRect} from "./coherence/world.mjs";
import {Walker} from "./coherence/walk.mjs";
import {gatherPlans, checkOverlaps} from "./coherence/plans.mjs";
import {groundingReport} from "../src/game/structures/grounding.js";
import {allows, worldIds, HOME} from "../src/game/universe/profiles.js";
import {SHOPS} from "../src/game/trades.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };
const SEEDS = ["penguin", "tide", "mondrian", "a", "b"], CELLS = 8, BUILD_PER_SEED = 1, MAX_BUILT = 3;
/** The shops the airport's gnomes carry (airport/shops.js). */
const AIRPORT_SHOP_KEYS = ["airport_cafe", "airport_gifts", "airport_pilot", "airport_crew", "airport_tower"];

// ---- natural plans: found, rare, era gated, repeatable
const found = [];
for (const seed of SEEDS) {
  const gen = createTerrain(seed, ERA_AIRPORT), old = createTerrain(seed, ERA_AIRPORT - 1), again = createTerrain(seed, ERA_AIRPORT);
  let oldFound = 0;
  for (let iz = -CELLS; iz <= CELLS; iz++) for (let ix = -CELLS; ix <= CELLS; ix++) {
    const plan = planAt(gen, "airport", ix, iz);
    if (planAt(old, "airport", ix, iz)) oldFound++;
    if (!plan) continue;
    const twin = planAt(again, "airport", ix, iz);
    check(twin && twin.x === plan.x && twin.z === plan.z && twin.rot === plan.rot && twin.L === plan.L && twin.name === plan.name, `${seed} ${ix},${iz}: the plan repeats on a fresh terrain`);
    check(Number.isInteger(plan.L) && plan.rect && plan.parts.length >= 8, `${seed} ${ix},${iz}: a level and parts`, `${plan.name} L${plan.L} rot${plan.rot}${plan.city ? " city" : ""}`);
    found.push({seed, ix, iz, plan, gen});
  }
  check(oldFound === 0, `${seed}: no airports in the era before`);
}
const cells = SEEDS.length * (2 * CELLS + 1) ** 2;
check(found.length >= 1, "natural airports exist in the sample", `${found.length} in ${cells} cells of ${GRID.cell} (${(100 * found.length / cells).toFixed(1)} percent)`);
check(found.length / cells < 0.05, "and they are rare (under 5 percent of cells)");
check(allows(HOME, "structure:airport") && worldIds().filter(id => id !== HOME).every(id => !allows(id, "structure:airport")), "World Profile: airports are in the home world only (no other world allows structure:airport)");
check(AIRPORT_SHOP_KEYS.every(k => SHOPS[k]), "the airport shops are registered in trades.js");

// ---- pure layout
for (const rot of [0, 1, 2, 3]) { const [a, b] = runwayNumbers(rot); check(/^\d\d$/.test(a) && /^\d\d$/.test(b) && Math.abs(Number(a) - Number(b)) === 18, `runway numbers for rot ${rot} are two headings 180 degrees apart`, `${a}/${b}`); }
check(numberCells("27").length > 20, "the runway number font draws cells");
check(AIRCRAFT.length === 5 && aircraftSlots({x: 0, z: 0, rot: 2, L: 50}).every(s => s.y === 51 && Number.isFinite(s.yaw)), "five aircraft slots with a height and a heading");

// ---- build whole airports
const BLOCK_ABOVE = 60, EDGE_MARGIN = 10;
/** A step between neighbouring columns of the skirt that counts as a wall (the survey's default is 3; the airport's own check, site.js WALL_STEP, is 6 per 4 blocks; one 8 block step of a natural ledge was seen in the sample). */
const WALL_STEP = 8;
const toWalk = (plan, u, v, up = 1) => { const [x, z] = localToWorld(plan, u, v); return [x, plan.L + up, z]; };

/** Command. Breadth first walk from a standing cell over the whole plan rectangle (the Walker's own moves, no cap). @returns {Set<string>} "x,y,z" of every reached cell */
function reach(walker, start, rect) {
  const seen = new Set([start.join(",")]), queue = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const n of walker.moves(...queue[i])) {
      if (n[0] < rect[0] || n[0] > rect[2] || n[2] < rect[1] || n[2] > rect[3]) continue;
      const k = n.join(",");
      if (!seen.has(k)) { seen.add(k); queue.push(n); }
    }
  }
  return seen;
}

/** Query. Whether a cell or one of the cells just beside it (a counter, a desk) is in the reached set at the given heights. */
const reached = (seen, x, y, z, r = 2, ups = [0, 1, 2]) => { for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) for (const dy of ups) if (seen.has(`${x + dx},${y + dy},${z + dz}`)) return true; return false; };

function buildAndCheck({seed, plan}, label) {
  const world = new CohWorld(seed, undefined, ERA_AIRPORT), top = plan.L + BLOCK_ABOVE, [x0, z0, x1, z1] = plan.rect;
  for (const [cx, cz] of columnsOfRect(plan.rect)) world.surface(cx, cz);
  const at = (u, v, y) => { const [x, z] = localToWorld(plan, u, v); return world.getBlock(x, y, z); };
  const bad = [], count = {};
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) for (let y = 1; y <= top; y++) {
    const id = world.getBlock(x, y, z);
    if (id === undefined || !blocks[id]) bad.push(`${x},${y},${z}:${id}`);
    else if (id) { const k = blocks[id].key; count[k] = (count[k] ?? 0) + 1; }
  }
  check(bad.length === 0, `${label}: every block is a real block`, bad.slice(0, 3).join("; "));

  // the runway: flat at L, paved, clear above, straight (every row of it the same), with its centre line and its numbers
  const open = id => id === 0 || blocks[id]?.key.startsWith("snow_layer"); // a season's snow lies on the paving, as on every flat surface
  let wrong = 0, blocked = 0;
  for (let u = RUNWAY.u0; u <= RUNWAY.u1; u++) for (let v = -RUNWAY.half + 1; v <= RUNWAY.half - 1; v++) {
    if (!blocks[at(u, v, plan.L)]?.solid) wrong++;
    else if (!open(at(u, v, plan.L + 1)) || !open(at(u, v, plan.L + 2)) || !open(at(u, v, plan.L + 12))) blocked++;
  }
  check(wrong === 0, `${label}: the runway is solid and flat at the pad level over its whole length`, `${wrong} cells wrong`);
  check(blocked === 0, `${label}: the runway is clear of blocks above it`, `${blocked} cells blocked`);
  const lengthOk = [RUNWAY.u0, RUNWAY.u1].every(u => blocks[at(u, 0, plan.L)]?.solid) && !blocks[at(RUNWAY.u0 - 1, 0, plan.L + 1)]?.solid;
  check(RUNWAY.u1 - RUNWAY.u0 >= 120 && lengthOk, `${label}: the runway is ${RUNWAY.u1 - RUNWAY.u0 + 1} blocks long`);
  const lights = Object.entries(count).filter(([k]) => blocks[ID[k]]?.light > 0).reduce((n, [, c]) => n + c, 0);
  check(lights >= 60, `${label}: the runway, the apron and the approach carry lights that glow`, `${lights} light blocks`);

  // nothing hovers and the skirt meets the land (the coherence pads check, as for a fixed site)
  const bare = new CohWorld(seed, [], ERA_AIRPORT - 1); // the same land without the airport
  const ground = groundingReport(world, {rect: plan.pad, floorY: plan.L, margin: SKIRT.reach + EDGE_MARGIN, stride: 4, maxStep: WALL_STEP, baseline: bare});
  check(ground.floating.length === 0, `${label}: no hovering ground`, `${ground.floating.length} of ${ground.columns} pad columns`);
  const walls = ground.cliffs.filter(c => !world.terrain.profile(c.x, c.z).isl); // a sky island over the survey's reach reads as a wall: it is the land's own
  check(walls.length === 0, `${label}: the skirt joins the land without a wall`, `${walls.length} of ${ground.walks} walks out of the pad meet one (up to ${Math.max(0, ...walls.map(c => c.step))} blocks)`);

  // no other structure overlaps it
  const overlaps = [];
  checkOverlaps(gatherPlans(world.terrain, plan.rect, []), v => overlaps.push(v));
  check(!overlaps.some(v => v.note.includes("airport@")), `${label}: no other structure overlaps it`, overlaps.map(v => v.note).filter(n => n.includes("airport@")).join("; "));

  // reachability on foot
  const walker = new Walker(world), start = walker.stand(...toWalk(plan, ARRIVAL.u, ARRIVAL.v));
  check(!!start, `${label}: there is standing room at the arrival spot`);
  if (start) {
    const seen = reach(walker, start, plan.rect);
    const goals = [
      ["the terminal hall", toWalk(plan, 0, -66)], ["the runway's near end", toWalk(plan, RUNWAY.u0 + 4, 0)], ["the runway's far end", toWalk(plan, RUNWAY.u1 - 4, 0)],
      ["the windsock", toWalk(plan, -20, 10)], ["the tower's cab", toWalk(plan, TOWER.u, TOWER.v + 1, TOWER.shaft + 1)],
      ...GATES.u.map((u, i) => [`gate ${i + 1}`, toWalk(plan, u, GATES.bridgeV1 - 1)]),
      ...HANGARS.map((h, i) => [`hangar ${i + 1}`, toWalk(plan, (h.u0 + h.u1) / 2 | 0, (h.v0 + h.v1) / 2 | 0)]),
      ...AIRCRAFT.map(a => [`the ${a.key} aircraft`, toWalk(plan, a.u, a.v + 4)]),
    ];
    for (const [name, [x, y, z]] of goals) check(reached(seen, x, y, z), `${label}: ${name} can be walked to from the entrance`);
  }

  // signs and people
  const records = [];
  for (const [cx, cz] of columnsOfRect(plan.rect)) records.push(...world.spawnsOf(cx, cz));
  const inside = r => inPlan(plan, Math.floor(r.x), Math.floor(r.z));
  const boards = records.filter(r => r.prop === "textplane" && inside(r)), gnomes = records.filter(r => r.kind === "gnome" && inside(r));
  const texts = boards.flatMap(b => b.texts ?? [b.text]).join("\n"), flat = texts.toUpperCase().replace(/\n/g, " ");
  check(flat.includes(plan.name.toUpperCase()), `${label}: a sign carries the airport's name`, plan.name);
  const heads = [["check-in", SIGNS.checkin], ["tower", SIGNS.tower], ["fuel", SIGNS.fuel], ["runway", SIGNS.runway], ["arrivals", SIGNS.arrivals], ["shuttle", plan.city ? SIGNS.shuttle : SIGNS.shuttleFar], ["gate 1", SIGNS.gates(1)], ["hangar", SIGNS.hangar(1)]];
  for (const [key, text] of heads) check(texts.includes(text.split("\n")[0]), `${label}: the ${key} sign is in the world`, text.split("\n")[0]);
  const unreadable = boards.map(b => ({b, j: judge(b)})).filter(({j}) => !j.ok);
  check(unreadable.length === 0, `${label}: every board is readable at ${LEGIBLE.distance} blocks`, unreadable.slice(0, 2).map(({b, j}) => `${JSON.stringify(b.text ?? b.texts)} ${j.why.join(",")}`).join(" | "));
  for (const shop of AIRPORT_SHOP_KEYS) check(gnomes.some(g => g.shop === shop), `${label}: a gnome of ${shop} stands in the airport`);
  const waiting = gnomes.filter(g => !g.shop).length;
  check(waiting >= 3, `${label}: passengers and staff stand about`, `${waiting} gnomes without a shop`);
  check(boards.some(b => /arrivals|departures/i.test((b.texts ?? [b.text]).join(" "))) , `${label}: an arrivals and departures board`);
}

const byKey = new Map();
for (const f of found) if (!byKey.has(f.seed)) byKey.set(f.seed, []);
let built = 0;
for (const f of found) {
  if (built >= MAX_BUILT || byKey.get(f.seed).length > BUILD_PER_SEED) continue;
  byKey.get(f.seed).push(f);
  buildAndCheck(f, `${f.seed} ${f.ix},${f.iz} ${f.plan.name}`);
  built++;
}
check(built >= 1, "at least one airport was built and checked", String(built));
console.log(failures ? `airport295: ${failures} FAILED` : "airport295: ok");
process.exit(failures ? 1 : 0);
