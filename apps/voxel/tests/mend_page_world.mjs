// The world of the page check for the mend (mend3/mend4, not approved by the owner), shared by frontier_mend_page.mjs and frontier_mend_tell.mjs: a near town 0 with the page's switches (packs 1, emergent all, near 1), the builders' layer,
// the page's own light (src/game/frontier/match/reallight.js, installed by headtown.js) and tick 0.1 s. Makes a year-100 sim: a few minutes.
import {makeNearTown, runNearDays} from "../src/game/frontier/match/neartown.js";
import {switchSpecOf} from "../src/game/frontier/world/demosim.js";
import {iterations} from "../src/game/frontier/index.js";
import {itemKeyOfBlock} from "../src/game/frontier/world/crewstock.js";
import {blocks} from "../src/game/blocks.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {ID, applySwitches} from "../src/game/frontier/v9/data.js";
import {setDaylight} from "../src/game/frontier/match/daycycle.js";
export const TOWN = 0, TICK_S = 0.1;

/**
 * Command (makes a sim and a town; sets the module switches of the v9 iteration). The page's near town 0.
 * @returns {Promise<{head: object, rt: object, DS: number, world: object, houses: object[], play: (seconds: number) => Promise<void>, hours: () => string, dig: (house: object) => number[]}>} houses: the structures of the houses with a household, nearest the plaza first; play: runs the town that many game seconds, the mender looking each tick; hours: game hours since the call; dig: the cell of a wall block one above the ground (not a door) of a house, which the caller then removes
 */
export async function makePageTown() {
  applySwitches(`${switchSpecOf("v9")},packs=1`); Object.assign(ID.v9, {nearWork: 1, nearEat: 1, tabs: 1, tabHouse: 1, wantsHeld: 1}); // the demo settings (demosim.js): packs 1, near 1, tabs 1, hunger 3; all before the sim is made
  const demo = iterations.v9.create(DEMO.seed); demo.step(DEMO.years * demo.snapshot().daysPerYear);
  const head = await makeNearTown({townId: TOWN, builders: true, sim: demo}), {rt} = head, DS = rt.g.ages.daySeconds, world = rt.g.world;
  setDaylight(head); // the head town's world has the page's own light (match/reallight.js): no stand-in here
  const houses = [...rt.mender.structs.values()].filter(s => s.kind === "lot" && s.pair.name === "house" && s.planTown.id === TOWN && rt.mender.householdOf(s).length).sort((a, b) => Math.hypot(a.pair.lot.x0 - head.town.cx, a.pair.lot.z0 - head.town.cz) - Math.hypot(b.pair.lot.x0 - head.town.cx, b.pair.lot.z0 - head.town.cz));
  const play = seconds => runNearDays(head, seconds / DS, {tick: TICK_S, marks: true, onTick: async () => { rt.actors.update(TICK_S); await rt.mender.notice(); }}); // marks: the page's rt.nearMarks (a baker in the town: worksBread throws without them)
  const start = rt.clock, hours = () => ((rt.clock - start) * 24).toFixed(2);
  const dig = house => { const model = rt.mender.modelOf(house), ground = Math.min(...model.map(b => b[1])); return model.find(b => rt.mender.covers(house, b[0], b[2]) && world.getBlock(b[0], b[1], b[2]) === b[3] && itemKeyOfBlock(b[3]) && b[1] === ground + 1 && !/door/i.test(blocks[b[3]].name)).slice(0, 3); };
  console.log(`near town ${head.town.id} ${head.town.name}: ${head.entries.length} people, day = ${DS} s; houses with a household ${houses.length}`);
  return {head, rt, DS, world, houses, play, hours, dig};
}
