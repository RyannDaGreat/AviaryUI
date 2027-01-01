// A wall block nobody sells (mend4, not approved by the owner): a Stone Wall has no good of the town, so it cannot be bought; the household makes it by the player's own recipes (rubble -> stone by hand, stone -> stone brick at
// a bench, stone brick -> stone wall at a bench) from stone it holds, or buys the raw stone from the quarrier; with no bench in the house the card says so. Three houses of the page's near town 0 (mend_page_world.mjs) whose wall
// has a Stone Wall block, each with a different lack: (1) a workbench by the crate and 8 rubble in the crate; (2) 8 rubble, no workbench; (3) a workbench, no rubble.
// Run: node tests/frontier_mend_stonewall.mjs   (a few minutes: makes a year-100 sim)
import assert from "node:assert/strict";
import {ITEM} from "../src/game/items.js";
import {inventoryOver} from "../src/game/inventory.js";
import {ID} from "../src/game/blocks.js";
import {makePageTown} from "./mend_page_world.mjs";

/** Game hours each case is watched, and the rubble that makes one stone wall: 8 rubble = 4 stone = 1 craft of 4 bricks = 1 craft of 4 walls (the player's recipes, items.js). */
const WATCH_HOURS = 24 /* one game day: the adults of a house are at work for about 9 hours of it (measured: tod 0.10 to 0.48), then mend or say what they lack; the watch ends early once every case holds its card */,RUBBLE_FOR_A_WALL = 8, SECONDS_PER_HOUR = 30;

const {rt, world, houses, play, hours} = await makePageTown(), mends = rt.actors.mends;
/** Query. The cell of a stone wall block one above the ground of a house's model that stands, or undefined. */
const stoneWallAt = h => { const m = rt.mender.modelOf(h), ground = Math.min(...m.map(b => b[1])); return m.find(b => b[3] === ID.stone_wall && rt.mender.covers(h, b[0], b[2]) && world.getBlock(b[0], b[1], b[2]) === b[3] && b[1] === ground + 1)?.slice(0, 3); };
/** Command. Sets a workbench on the free floor cell inside the lot at the crate's level nearest the crate (mutates the world). @returns {number[]} the cell */
const placeBench = (crate, lot) => {
  const cells = []; for (let x = lot.x0; x <= lot.x1; x++) for (let z = lot.z0; z <= lot.z1; z++) if (world.getBlock(x, crate.y, z) === 0 && world.getBlock(x, crate.y - 1, z) !== 0) cells.push([x, crate.y, z]);
  const cell = cells.sort((a, b) => Math.hypot(a[0] - crate.x, a[2] - crate.z) - Math.hypot(b[0] - crate.x, b[2] - crate.z))[0];
  if (!cell) throw new Error(`no free floor cell in the lot for a workbench by the crate ${crate.x},${crate.y},${crate.z}`);
  world.setBlock(...cell, ID.workbench); return cell;
};
const count = (crate, name) => rt.g.crateSlots(crate.x, crate.y, crate.z).reduce((n, st) => n + (st && st.id === ITEM[name] ? st.n : 0), 0);

const CASES = [{name: "bench and 8 rubble", bench: true, rubble: RUBBLE_FOR_A_WALL}, {name: "8 rubble, no workbench", bench: false, rubble: RUBBLE_FOR_A_WALL}, {name: "a bench, no rubble", bench: true, rubble: 0}];
const wallHouses = houses.filter(stoneWallAt);
assert.ok(wallHouses.length >= CASES.length, `the town has ${CASES.length} houses with a stone wall block (has ${wallHouses.length})`);
CASES.forEach((c, i) => { c.s = wallHouses[i]; c.cell = stoneWallAt(c.s); });
for (const c of CASES) {
  const members = rt.mender.householdOf(c.s), crate = mends.cratesOf(c.s)[0], head = members[0].home?.head ?? members[0].id, was = world.getBlock(...c.cell);
  c.crate = crate; if (c.bench) c.benchAt = placeBench(crate, c.s.pair.lot);
  if (c.rubble) { inventoryOver(rt.g.crateSlots(crate.x, crate.y, crate.z)).add(ITEM.rubble, c.rubble); /* kernel17: add to a free slot, never overwrite slot 0 (the household's stocked food) */ rt.packs.playerCrate(crate, head, ITEM.rubble, c.rubble, true); await rt.packs.settle(); }
  world.setBlock(...c.cell, 0); rt.mender.onBlock(...c.cell, was, 0, true); c.block = was;
  console.log(`${c.name}: house ${c.s.pair.lot.x0},${c.s.pair.lot.z0}, hole ${c.cell}, bench ${c.benchAt ?? "none"}, crate ${crate.x},${crate.y},${crate.z} holds ${count(crate, "rubble")} rubble`);
}
const start = Number(hours());
for (let sec = 0; sec < WATCH_HOURS * SECONDS_PER_HOUR && CASES.some(c => c.s.holes.size && !c.s.mendWhy); sec++) {
  await play(1);
  for (const c of CASES) if (!c.s.holes.size && c.closedAt === undefined) c.closedAt = Number(hours()) - start;
}
for (const c of CASES) console.log(`${c.name}: holes ${c.s.holes.size}, block ${world.getBlock(...c.cell)}, closed after ${c.closedAt?.toFixed(2) ?? "never"} h, rubble left ${count(c.crate, "rubble")}, card: "${c.s.mendWhy ?? c.s.mendWait ?? ""}"`);
const [made, noBench, noRubble] = CASES;
assert.equal(made.s.holes.size, 0, "with a workbench and the rubble the household makes the wall and sets it"); assert.equal(world.getBlock(...made.cell), made.block, "the stone wall block is back");
assert.ok(count(made.crate, "rubble") === 0, "the 8 rubble went into the wall");
assert.ok(noBench.s.holes.size === 1 && /workbench/.test(noBench.s.mendWhy ?? ""), `with no workbench the card says it needs one (card: ${noBench.s.mendWhy})`);
assert.ok(noRubble.s.holes.size === 1 && /goes to buy stone|lack 8 rubble/.test(noRubble.s.mendWhy ?? ""), `with no rubble the household buys stone from the quarrier, or the card says what is lacking (card: ${noRubble.s.mendWhy})`);
console.log("frontier_mend_stonewall: all checks pass");
process.exit(0);
