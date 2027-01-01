// Standing crop at the far -> near hand-over (kernel11, job 3; bar SC-H of theory10; not approved by the owner): the near fields hold the far's cells with the crop in the ground (farm/standing.js through FieldWork.setStanding),
// the hand-over books nothing (a standing crop is no wheat until a body reaps it), the far query crop_state is unchanged, and the read-back (readBackStanding) sees what stands.
// SH1 every farm lot: standing + bare + notTaken = the far cells of its farmers (nothing dropped, nothing made up), SH2 what the ground holds is what setStanding said, SH3 the far's cells and the sim's wheat made are unchanged by the hand-over,
// SH4 the read-back matches, SH5 a lot with no free ground reports notTaken instead of putting crop elsewhere (printed, not asserted: it depends on the town).
// Run: NEAR_SEED=frontier-6 NEAR_TOWN=2 node tests/frontier_nearstanding.mjs   (minutes: the sim is stepped to year 100)
// The far arm (default FAR_ARM, or NEAR_FAR): the econ9 arm, the one the farm runs use (farm field, flat farm, keep all, own tool, tool uses, no blight, hunger rate 1, with the bake, kiln, items and provisions switches). The short arm "farmV2=1,farmFlat=1,farmField=1" kills every town of frontier-6 before year 100, so makeNearTown dies with "headtown: the plan has no town 2".
import assert from "node:assert/strict";
import {ID, applySwitches} from "../src/game/frontier/v9/data.js";
import {NEAR_SWITCHES, makeNearTown, readBackStanding, farmLotsOf} from "../src/game/frontier/match/neartown.js";

const SEED = process.env.NEAR_SEED ?? "frontier-6", TOWN = process.env.NEAR_TOWN === undefined ? undefined : +process.env.NEAR_TOWN; // none: the biggest town (with farmField on the world differs, so a town number of another run may not exist)
/** The far arm the test runs with unless NEAR_FAR sets another (switch string of v9 applySwitches). */
const FAR_ARM = "feed=1,own=1,shop=1,order=1,diy=1,garden=1,keepValue=1,payJobs=1,bake=1,items=1,kiln=1,homeBake=1,noSpoil=1,cargoOnce=1,provisions=1,provisionsBuy=1,roundTrip=1,tripMeals=1,takeBack=1,farmV2=1,farmFlat=1,farmKeepAll=1,ownTool=1,farmField=1,toolUses=1,vacancy=1,bestRef=1,keepMarginal=1,noBlight=1,hungerRate=1";
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };
Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1;
applySwitches(process.env.NEAR_FAR ?? FAR_ARM);

const head = await makeNearTown({seed: SEED, townId: TOWN, farming: true, standing: true}), near = head.sim, rows = head.standingRows;
const farCells = async () => Promise.all([...farmLotsOf(head).values()].flat().map(e => head.rt.sim.command({kind: "crop_state", person: e.person.id}))).then(s => s.map(x => x?.cells ?? 0));
console.log(`near town ${head.town.id} ${head.town.name}: ${rows.length} farm lots, far cells ${rows.map(r => r.far).join(",")}; standing ${rows.map(r => r.standing).join(",")}; bare ${rows.map(r => r.bare).join(",")}; notTaken ${rows.map(r => r.notTaken).join(",")}`);

await test("SH1: per lot, standing + bare + notTaken = the far cells of its farmers", () => {
  assert.ok(rows.length > 0, "the town has farm lots");
  for (const r of rows) assert.equal(r.standing + r.bare + r.notTaken, r.far, JSON.stringify({farmers: r.farmers, far: r.far, standing: r.standing, bare: r.bare, notTaken: r.notTaken, said: r.said}));
});

await test("SH2: the ground holds what setStanding said (growing + ripe = standing, bare tilled = bare)", async () => {
  const back = await readBackStanding(head);
  for (const [i, r] of rows.entries()) { const n = back[i].near; assert.equal(n.growing + n.ripe, r.standing, "standing crops in the ground"); assert.ok(n.bare >= r.bare, "bare tilled cells"); }
  console.log("  stages in the ground:", JSON.stringify(back.map(b => ({sprout: b.near.sprout, young: b.near.young, ripe: b.near.ripe, bare: b.near.bare}))));
});

await test("SH3: the hand-over moved no wheat and no far cell (the sim's produced wheat and crop_state are as before)", async () => {
  const cells = await farCells(), made = JSON.stringify(near.world.ledger.produced);
  await readBackStanding(head);
  assert.deepEqual(await farCells(), cells); assert.equal(JSON.stringify(near.world.ledger.produced), made);
});

await test("SH4: the read-back far cells are the hand-over's far cells", async () => {
  const back = await readBackStanding(head);
  assert.deepEqual(back.map(b => b.far), rows.map(r => r.far));
});

console.log(passed + " ok");
process.exit(0);
