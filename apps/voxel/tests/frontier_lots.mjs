// A building never moves: over 50 simulated years of the demo sims, the live plan of every sim day (laid with the lot ledger, lotledger.js) has every lot where it was first laid, at its size,
// no two lots overlap, and the first plan is exactly the plan laid without a ledger. Run: node tests/frontier_lots.mjs   (YEARS=50 by default, SIMS=v7,v8)
import {iterations} from "../src/game/frontier/index.js";
import {DEMO, SIM_CHOICES} from "../src/game/frontier/world/age.js";
import {worldPlan, homeSig} from "../src/game/frontier/world/layout.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {makeGround} from "../src/game/frontier/world/paint.js";
import {fishSite} from "../src/game/frontier/world/sites.js";
import {Avatars} from "../src/game/frontier/world/life.js";
import {DAY_SECONDS} from "../src/game/frontier/world/travel.js";
import {assignLots, classOf, lotIds, stateOf} from "../src/game/frontier/world/lotledger.js";
const NO_WORLD = {getBlock: () => -1}; // nothing is loaded: bodies keep the plan's spots (these tests are about the day, not the ground); Bodies needs a world to listen to

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const YEARS = Number(process.env.YEARS ?? 50), SIMS = (process.env.SIMS ?? DEMO.iteration).split(",");
const rectOf = l => [l.x0, l.z0, l.x1, l.z1, l.face].join();
const overlaps = (a, b) => a.x0 <= b.x1 + 1 && b.x0 <= a.x1 + 1 && a.z0 <= b.z1 + 1 && b.z0 <= a.z1 + 1; // the margin of one block between two lots

// the ledger's rules on small cases
{
  const entries = [], big = {w: 9, d: 9}, small = {w: 7, d: 7};
  assignLots(entries, [{kind: "house", id: "4", size: big, rank: 0}, {kind: "workplace:smith", id: "9", size: small, rank: 1}, {kind: "plot", id: null, size: small, rank: 2}]);
  const again = assignLots(entries, [{kind: "plot", id: null, size: small, rank: 2}, {kind: "workplace:smith", id: "9", size: {w: 11, d: 7}, rank: 1}, {kind: "house", id: "4", size: {w: 13, d: 9}, rank: 0}]);
  check(again.slots.join() === "2,1,0" && entries.length === 3 && entries[0].size.w === 9, "a lot found by its sim id keeps its parcel and its size, whatever its place in the list or the size now wanted");
  const burnt = assignLots(entries, [{kind: "ruin:smith", id: null, size: small, rank: 1}, {kind: "house", id: "4", size: big, rank: 0}]);
  check(burnt.slots.join() === "1,0" && burnt.extra.join() === "2", "a trade's burnt workshop is a ruin on the parcel whose building vanished; the parcel nobody claims is an empty plot");
  const rebuilt = assignLots(entries, [{kind: "workplace:smith", id: "9", size: small, rank: 1}, {kind: "house", id: "4", size: big, rank: 0}]);
  check(rebuilt.slots.join() === "1,0" && entries.length === 3, "a building the sim brings back under its id stands on its old parcel");
  assignLots(entries, [{kind: "underway:house:10", id: null, size: big, rank: 3}, {kind: "house", id: "4", size: big, rank: 0}, {kind: "workplace:smith", id: "9", size: small, rank: 1}]);
  const site = entries.findIndex(e => e.state === "underway");
  const done = assignLots(entries, [{kind: "house", id: "77", size: big, rank: 0}, {kind: "house", id: "4", size: big, rank: 0}, {kind: "workplace:smith", id: "9", size: small, rank: 1}]);
  check(done.slots[0] === site, "a finished project's building stands where its site was");
  check(classOf("ruin:tavern") === "venue" && stateOf("underway:house:3") === "underway" && lotIds(["house", "workplace:smith"], [{id: 4, kind: "house"}, {id: 9, kind: "workplace", job: "smith"}]).join() === "4,9", "classOf, stateOf and lotIds read the kinds as documented");
}

for (const simId of SIMS) {
  const sim = iterations[simId].create(DEMO.seed), perYear = sim.snapshot().daysPerYear;
  sim.step(DEMO.years * perYear);
  const ledgers = new Map(), first = new Map(), t0 = performance.now();
  let days = 0, moved = 0, grew = 0, touching = 0, firstLaid = null, lotsSeen = 0, kindChanges = 0;
  const kindAt = new Map();
  for (let d = 0; d <= YEARS * perYear; d++) {
    if (d) sim.step(1);
    const snap = sim.snapshot(), plan = worldPlan(snap, null, undefined, ledgers);
    if (d === 0) firstLaid = JSON.stringify(plan.towns.map(t => t.lots));
    days++;
    for (const t of plan.towns) {
      const slots = ledgers.get(t.id).slots, entries = ledgers.get(t.id).entries;
      t.lots.forEach((lot, i) => {
        const slot = slots[i];
        const key = `${t.id}:${slot}`, was = first.get(key);
        if (!was) { first.set(key, {rect: rectOf(lot), size: `${lot.x1 - lot.x0},${lot.z1 - lot.z0}`}); lotsSeen++; return; }
        if (was.rect !== rectOf(lot)) { if (was.size !== `${lot.x1 - lot.x0},${lot.z1 - lot.z0}`) grew++; moved++; if (moved < 4) console.log("MOVED", key, was.rect, "->", rectOf(lot), "day", d); }
      });
      for (let a = 0; a < t.lots.length; a++) for (let b = a + 1; b < t.lots.length; b++) if (overlaps(t.lots[a], t.lots[b])) { touching++; if (touching < 4) console.log("TOUCH", t.id, JSON.stringify(t.lots[a]), JSON.stringify(t.lots[b]), "day", d); }
      slots.forEach((slot, i) => { const k = `${t.id}:${slot}`, was = kindAt.get(k); if (was && was !== t.lots[i].kind.split(":")[0]) kindChanges++; kindAt.set(k, t.lots[i].kind.split(":")[0]); });
    }
  }
  console.log(`${simId}: ${YEARS} years, ${days} plans, ${lotsSeen} parcels, ${[...ledgers.values()].map(l => l.entries.length).join("/")} ledger entries per town, ${kindChanges} kind changes on a parcel, ${(performance.now() - t0).toFixed(0)} ms`);
  check(moved === 0, `${simId}: no lot moved or changed its size in ${YEARS} years (${moved} moves)`);
  check(touching === 0, `${simId}: no two lots touch in any of the ${days} plans (${touching} touching)`);
  const fresh = iterations[simId].create(DEMO.seed); fresh.step(DEMO.years * perYear);
  check(JSON.stringify(worldPlan(fresh.snapshot()).towns.map(t => t.lots)) === firstLaid, `${simId}: the first plan with a ledger is the plan without one`);
}
// every resident can be placed: ONE Avatars is kept across the days like the runtime keeps it (planChanged only when the plan's signature changes: kinds, where the lots stand, households). When lots moved
// between plans without the signature changing, five residents of Ashglade and one of Dunfell had places inside blocked cells ("frontier pathfind: no open cell within 3 blocks"), found by this check.
{
  const PLACE_YEARS = Number(process.env.PLACE_YEARS ?? 3), TOD_STEP = 0.1, simId = DEMO.iteration, PLAN = PLANS[simId], ground = makeGround(PLAN), goods = Object.keys(PLAN.towns[0].stock);
  const sim = iterations[simId].create(DEMO.seed), perYear = sim.snapshot().daysPerYear, ledgers = new Map();
  sim.step(DEMO.years * perYear);
  const rt = {events: [], clock: 0, g: {ages: {daySeconds: DAY_SECONDS}, world: NO_WORLD}, state: null, goods, ground: {road: (x, z) => !!ground.road(x, z)}, sitesOf: town => ({fish: fishSite(town, ground)})}, av = new Avatars(rt);
  av.stayPlace = (e, error) => { throw error; }; av.report = () => {}; // a resident whose day throws is not hidden by the fallback here: it is counted as not placed below
  let sigPrev = null, unplaced = 0, placed = 0;
  for (let d = 0; d <= PLACE_YEARS * perYear; d++) {
    if (d) sim.step(1);
    const snap = sim.snapshot(), plan = worldPlan(snap, null, undefined, ledgers), people = {};
    for (const t of plan.towns) people[t.id] = sim.people(t.id);
    rt.state = {snap, people}; rt.clock = d;
    const sig = JSON.stringify(plan.towns.map(t => [t.id, t.lots.map(l => `${l.kind}@${l.x0},${l.z0}${l.home ? homeSig(l.home) : ""}`)]));
    if (sig !== sigPrev) { sigPrev = sig; av.planChanged(); }
    for (const t of plan.towns) for (const p of people[t.id]) {
      try { const e = av.entry(p, t); for (let tod = 0; tod < 1; tod += TOD_STEP) av.placeAt(e, tod); placed++; } catch (err) { unplaced++; if (unplaced < 4) console.log("UNPLACED day", d, t.id, p.id, p.job, err.message); }
    }
  }
  check(unplaced === 0, `every resident of every town is placed at ten times of day on each of ${PLACE_YEARS * perYear + 1} days, with one Avatars kept across the days (${placed} residents placed, ${unplaced} not)`);
}
if (!SIM_CHOICES.includes(DEMO.iteration)) throw new Error("the default sim is not a choice");
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
