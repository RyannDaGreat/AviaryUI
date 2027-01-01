// The builders' hands use the player's verbs (crew.js, crewstock.js): items of blocks, the site crate, and a headless town where every block a builder laid came from placeBlock.
// Run: cd apps/voxel && node tests/frontier_hands.mjs
import {itemKeyOfBlock, needOf, fillChest, roomFor, fitting, originOf} from "../src/game/frontier/world/crewstock.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {makeSim, makeHeadTown} from "../src/game/frontier/match/headtown.js";
import {runBuildersAtPost} from "../src/game/frontier/match/builders.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

check(itemKeyOfBlock(ID.oak_planks) === "oak_planks" && itemKeyOfBlock(ID.oak_planks_slab_top) === "oak_planks_slab" && itemKeyOfBlock(ID.water_8) === null, "a block is made by the item of its own key; a top slab by the slab item; water by none");
const need = needOf([[0, 40, 0, ID.oak_planks], [1, 40, 0, ID.oak_planks], [2, 40, 0, ID.oak_planks, 1], [3, 40, 0, ID.water_8]]);
check(need.need.get("oak_planks") === 2 && need.unmade.length === 1, "needOf counts the items of the blocks to set; a block to take out needs none; a block no item makes is listed apart");
const slots = Array(27).fill(null), left = fillChest(slots, new Map([["oak_planks", 100], ["stone_brick", 2000]]));
check(slots[0].n === 64 && slots[1].n === 36 && left.get("stone_brick") > 0 && !slots.includes(null), `a chest is stocked by the game's rules: stacks of 64 and 27 slots (${left.get("stone_brick")} stone bricks did not fit)`);
check(fillChest(slots, new Map([["oak_planks", 100]])).size === 0 && slots[0].n === 64, "stocking again adds only what is missing");
check(roomFor({slots: [null, {id: ITEM.oak_planks, n: 60}]}, "oak_planks") === 68 && roomFor({slots: [{id: ITEM.dirt, n: 1}]}, "oak_planks") === 0, "room in a pack: the free part of its stacks plus a stack for each empty slot");
check(fitting({slots: [null]}, [[0, 40, 0, ID.oak_planks], [1, 40, 0, ID.oak_planks]]).length === 2 && fitting({slots: [{id: ITEM.dirt, n: 1}]}, [[0, 40, 0, ID.oak_planks]]).length === 0, "an armful is the start of the queue that the pack holds");
{ // a bed is one item placed once from one cell; its two parts are two ops of the blueprint
  const parts = blocks.map((b, i) => [i, b]).filter(([, b]) => b && b.key.startsWith("bed_yellow:0.0.")).map(([i]) => i), ops = [[10, 41, 20, parts[0]], [10, 41, 21, parts[1]]];
  check(itemKeyOfBlock(parts[0]) === "bed_yellow" && originOf(parts[0], ops[0]).origin.join() === originOf(parts[1], ops[1]).origin.join(), "both parts of a bed are one item and one placement");
  check(needOf(ops).need.get("bed_yellow") === 1 && needOf(ops).unmade.length === 0, "two bed parts need one bed item (none is unmade)");
}

// ---------- a town with the builders put at their post (the body stands by its house; the schedule has it at the post): every block laid is recorded ----------
/**
 * Command. Runs a head town's builders for some days with the fixture that stands each builder at their post when the day has them there. @returns {{head: object, sc: object, laid: number[][]}} laid: the ops the verbs placed
 */
function runTown(townId, days, opts) {
  const {sim} = makeSim("v7"), head = makeHeadTown({simId: "v7", townId, sim, builders: true}), sc = head.rt.sitecrews, laid = [];
  const strike = sc.strike.bind(sc);
  sc.strike = (job, m, tr, k) => { const op = tr.cells[k], n = sc.tally.verbs.place; strike(job, m, tr, k); if (sc.tally.verbs.place > n) laid.push(op); };
  opts?.before?.(head);
  runBuildersAtPost(head, days, opts);
  return {head, sc, laid};
}
const GLENROCK = 2, BRIGHTFIELD = 6, GLENROCK_DAYS = 3, BRIGHTFIELD_DAYS = 8; // Brightfield's house lot has a bed and a door in its blueprint
const {head, sc, laid} = runTown(GLENROCK, GLENROCK_DAYS), world = head.world;
const t = sc.tally;
check(t.verbs.place > 0, `blocks were placed with placeBlock (${t.verbs.place}), ${t.verbs.take} take verbs from the crate, ${t.verbs.break} blocks dug out first`);
check(laid.every(op => world.getBlock(op[0], op[1], op[2]) === op[3]), `every block placed is the planned block (${laid.length} of ${laid.length} match)`);
{ // what was dug out ends in the crate (or the pack): none of it lies on the ground round the dug cells, and the crate holds the spoil
  const spoil = [...sc.spoil.values()].flatMap(s => [...s]), lying = spoil.filter(d => !d.removed).length + t.spoilLeft; // jobs that are over are swept (their record goes): t.spoilLeft counts what was lying then
  check(t.spoilMade > 0 && lying === 0, `no spoil lies on the ground (${t.spoilMade} drops made by digging, ${lying} still lying)`);
  console.log(`(for the record: ${t.verbs.put ?? 0} put verbs; the rest of the spoil went into the builders' packs by pick-up as you go)`);
}
check(t.painted === 0, "no block was removed any other way than a verb in this run");
{ // a bed and a door are placed by the player's verb from their item: both parts stand, one placement each, in the blueprint's own blocks
  const b = runTown(BRIGHTFIELD, BRIGHTFIELD_DAYS), parts = b.laid.filter(op => /Bed|Door/.test(blocks[op[3]].name));
  check(b.sc.tally.verbs.place > 0 && parts.length >= 2 && parts.every(op => b.head.world.getBlock(op[0], op[1], op[2]) === op[3]), `a bed and a door were placed by the verb (${parts.map(op => blocks[op[3]].name).join(", ")}) and stand as the plan has them`);
  check(!b.sc.tally.refusals["no item makes this block"], "no block is refused for want of an item");
}
console.log(failed ? `${failed} FAILED` : "all frontier hands checks pass");
process.exit(failed ? 1 : 0);
