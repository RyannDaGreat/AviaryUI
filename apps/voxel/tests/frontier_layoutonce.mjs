// worldPlan runs for every state the sim sends and laid every town's parcels again each time (layoutParcels: 1.3 s a state on the page, 59 states in 95 s with ?real=1: 82 percent of the main thread, 0 of 49 columns
// meshed). layoutOnce keeps a town's layout while its centre, roads, parcel sizes, the other towns' claims and the ground are the same. Over 6 sim days of plans (one a day) the plans with the layout kept are
// the same plans as with it laid afresh every time, and a plan whose layout is kept is at least 3 times faster than the first. Fails on the old code (no layoutOnce, no speedup).
// Run: node tests/frontier_layoutonce.mjs
import {layoutOnce, townPlan, worldPlan} from "../src/game/frontier/world/layout.js";
import {claim, rectKeys} from "../src/game/frontier/world/claims.js";
import {createDemoSim} from "../src/game/frontier/world/demosim.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {createAgeTerrain} from "../src/game/ages/terrainAge.js";
import {ageSeed} from "../src/game/ages/catalog.js";

const SIM = "v9", DAYS = 6, MIN_SPEEDUP = 3; // measured about 20 times (1.3 s to 60 ms a plan, on the page); a loose bar for a loaded machine. Not an owner number.
let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

{ // the keeper: town 0 asked the claims about the box [0, 0, 9, 9]
  const ledger = {}, claims = new Map(); let site = {}, n = 0;
  const make = () => ({result: {n: ++n}, box: [0, 0, 9, 9]}), ask = key => layoutOnce(ledger, claims, site, 0, key, make).n;
  const first = ask("a"), again = ask("a"), otherKey = ask("b");
  site = {};
  const otherSite = ask("b");
  claim(claims, 1, [], [[50, 50, 51, 51]]);
  const farAway = ask("b"); // a claim of another town outside the box
  claim(claims, 2, [], [[5, 5, 6, 6]]);
  const inside = ask("b"); // a claim of another town inside the box
  const insideAgain = ask("b");
  claim(claims, 0, [], [[7, 7, 8, 8]]);
  const own = ask("b"); // the town's own claims do not count
  check([first, again, otherKey, otherSite, farAway, inside, insideAgain, own].join() === "1,1,2,3,3,4,4,4", `layoutOnce keeps the layout until the key, the site or a foreign claim inside its box changes (${[first, again, otherKey, otherSite, farAway, inside, insideAgain, own]})`);
  const owner = new Map(), keys = claim(owner, 0, [], [[0, 0, 1, 1]]), stamp = owner.stamps.get(0);
  check(claim(owner, 0, keys, [[0, 0, 1, 1]]) === keys && owner.stamps.get(0) === stamp, "claim of the same cells again changes nothing and keeps the stamp");
}

{ // a real town: another town claims cells where this town's layout put a parcel: the layout is laid again and keeps clear of them
  const sim0 = createDemoSim(SIM, DEMO.seed, PLANS[SIM].simOptions);
  sim0.step(DEMO.years * sim0.snapshot().daysPerYear);
  const town = sim0.snapshot().towns[0], ledger = {entries: []}, claims = new Map(), site0 = {};
  const a = townPlan(town, [], site0, ledger, claims), kept = ledger.layout, b = townPlan(town, [], site0, ledger, claims);
  check(ledger.layout === kept && JSON.stringify(a.lots) === JSON.stringify(b.lots), "the same town, claims and site: the second plan keeps the layout and is the same plan");
  const p = a.lots.find(l => l.kind === "house"), FOREIGN_SIZE = 3; // a small claim on free cells right of the house, beyond the town's own parcels
  let foreignRect = null;
  for (let dx = 2; dx < 60 && !foreignRect; dx++) { const r = [p.x1 + dx, p.z0, p.x1 + dx + FOREIGN_SIZE - 1, p.z0 + FOREIGN_SIZE - 1]; if (!rectKeys(r).some(k => claims.has(k))) foreignRect = r; }
  if (!foreignRect) throw new Error("test: no free cells right of the house");
  claim(claims, 99, [], [foreignRect]);
  const c = townPlan(town, [], site0, ledger, claims);
  const clash = c.lots.some(l => l.x0 <= foreignRect[2] && l.x1 >= foreignRect[0] && l.z0 <= foreignRect[3] && l.z1 >= foreignRect[1]);
  check(ledger.layout !== kept && !clash, `another town's claim inside the box: the layout is laid again (${ledger.layout !== kept}) and no lot stands on the claimed cells (clash ${clash})`);
}

const terrain = createAgeTerrain(ageSeed("frontier", SIM)), site = terrain.frontierSite;
const sim = createDemoSim(SIM, DEMO.seed, PLANS[SIM].simOptions), perYear = sim.snapshot().daysPerYear;
sim.step(DEMO.years * perYear);
const kept = new Map(), afresh = new Map();
let same = 0, differ = 0, example = "", firstMs = 0, laterMs = 0, later = 0;
for (let d = 0; d <= DAYS; d++) {
  if (d) sim.step(1);
  const snap = sim.snapshot();
  const t0 = performance.now(), a = worldPlan(snap, null, site, kept), t1 = performance.now();
  const b = worldPlan(snap, null, {...site}, afresh); // a new site object every time: the layout is never kept
  if (d === 0) firstMs = t1 - t0; else { laterMs += t1 - t0; later++; }
  if (JSON.stringify(a) === JSON.stringify(b)) same++; else { differ++; example ||= `day ${d}`; }
}
check(differ === 0, `${same} of ${same + differ} plans with the layout kept equal the plans laid afresh${example ? ", first difference " + example : ""}`);
const meanLater = laterMs / later;
check(meanLater * MIN_SPEEDUP < firstMs, `a plan after the first is at least ${MIN_SPEEDUP} times faster: first ${firstMs.toFixed(0)} ms, later ${meanLater.toFixed(0)} ms a plan`);
{ // states that change nothing the layout reads (a pack, a tab, coin: what ?real=1 sends 170 times a minute) lay nothing again
  const layoutsBefore = [...kept.values()].map(l => l.layout), STATES = 20, snap = sim.snapshot();
  for (let i = 0; i < STATES; i++) { const s = JSON.parse(JSON.stringify(snap)); s.towns.forEach(t => { t.coinNote = i; }); worldPlan(s, null, site, kept); }
  const layoutsAfter = [...kept.values()].map(l => l.layout), laid = layoutsAfter.filter((l, i) => l !== layoutsBefore[i]).length;
  check(layoutsBefore.length > 0 && layoutsBefore.every(Boolean) && laid === 0, `${STATES} states that change nothing the layout reads: ${laid} of ${layoutsAfter.length} town layouts laid again`);
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
