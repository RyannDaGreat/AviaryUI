// Every resident can be placed when the lots of the plan move between days. Run: node tests/frontier_settle.mjs   (DAYS=60 by default)
//
// Root cause of "frontier pathfind: no open cell within 3 blocks" (found 2026-12-30, Dunfell and Ashglade): a meal plan reads the entry of every member of the household, and the entry of a resident not looked at
// since the plan changed still holds the TOWN of the old plan. Avatars.settle worked the day's table of standing spots out of `entry.town`, so the spots were those of the OLD lots (a doorstep, a stall, a
// child's game at the workshop) tested against the walkable cells of the NEW ones: a spot stood in the middle of a house that stands there now. The table is shared by everyone for the day, so the
// resident who asked first failed. Lots that move between plans (as they did before the lot ledger, lotledger.js) are what makes the old and the new town differ: here the plans are laid WITHOUT the ledger.
// Before the fix (master 98a7956b0) this check failed: 7 of 17781 residents on days 30 (Dunfell), 47 (Hollowmouth) and 54 (Ashglade, five at one child's game at a farm); after it, 0.
import {iterations} from "../src/game/frontier/index.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {worldPlan, homeSig} from "../src/game/frontier/world/layout.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {makeGround} from "../src/game/frontier/world/paint.js";
import {fishSite} from "../src/game/frontier/world/sites.js";
import {Avatars} from "../src/game/frontier/world/life.js";
import {DAY_SECONDS} from "../src/game/frontier/world/travel.js";
const NO_WORLD = {getBlock: () => -1}; // nothing is loaded: bodies keep the plan's spots (these tests are about the day, not the ground); Bodies needs a world to listen to

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
/** The sim days placed: the failures came on days 30 to 54 after the pre-sim, so the default reaches past them. */
const DAYS = Number(process.env.DAYS ?? 60), TIMES_OF_DAY = 10, REPORT_FIRST = 4;

/**
 * Command. Places every resident of every town at TIMES_OF_DAY times of day on each sim day, with ONE Avatars kept across the days like the runtime keeps it (planChanged only when the plan's signature
 * changes: kinds, where the lots stand, households). The plans are laid without the lot ledger, so lots move between them. Advances a fresh sim of the demo; prints the first failures.
 *
 * @param {number} days - sim days to place after the pre-sim
 * @returns {{placed: number, unplaced: number}} residents placed on a day, and residents that threw
 * @example placeEveryone(3) // {placed: 1100, unplaced: 0}
 */
function placeEveryone(days) {
  const PLAN = PLANS[DEMO.iteration], ground = makeGround(PLAN), goods = Object.keys(PLAN.towns[0].stock);
  const sim = iterations[DEMO.iteration].create(DEMO.seed), perYear = sim.snapshot().daysPerYear;
  sim.step(DEMO.years * perYear);
  const rt = {events: [], clock: 0, g: {ages: {daySeconds: DAY_SECONDS}, world: NO_WORLD}, state: null, goods, ground: {road: (x, z) => !!ground.road(x, z)}, sitesOf: town => ({fish: fishSite(town, ground)})}, av = new Avatars(rt);
  let signaturePrev = null, unplaced = 0, placed = 0;
  for (let d = 0; d <= days; d++) {
    if (d) sim.step(1);
    const snap = sim.snapshot(), plan = worldPlan(snap), people = {};
    for (const t of plan.towns) people[t.id] = sim.people(t.id);
    rt.state = {snap, people}; rt.clock = d;
    const signature = JSON.stringify(plan.towns.map(t => [t.id, t.lots.map(l => `${l.kind}@${l.x0},${l.z0}${l.home ? homeSig(l.home) : ""}`)]));
    if (signature !== signaturePrev) { signaturePrev = signature; av.planChanged(); }
    for (const t of plan.towns) for (const p of people[t.id]) {
      try { const e = av.entry(p, t); for (let tod = 0; tod < 1; tod += 1 / TIMES_OF_DAY) av.placeAt(e, tod); placed++; } catch (err) { unplaced++; if (unplaced <= REPORT_FIRST) console.log("UNPLACED day", d, "town", t.id, "person", p.id, p.job, err.message); }
    }
  }
  return {placed, unplaced};
}

const t0 = performance.now(), {placed, unplaced} = placeEveryone(DAYS);
check(unplaced === 0, `plans laid without the ledger (lots move between days): every resident is placed at ${TIMES_OF_DAY} times of day on each of ${DAYS + 1} days (${placed} placed, ${unplaced} not, ${((performance.now() - t0) / 1000).toFixed(0)} s)`);
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
