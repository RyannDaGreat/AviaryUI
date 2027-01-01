// A builder is in one place: a road crew (the road, drawn there) or a site crew (the house), never both. Run: node tests/frontier_onebuilder.mjs
// Real sim, real RoadCrews.take (the road crews are NOT stubbed); the site crews see a fake building job in each town.
import {iterations} from "../src/game/frontier/index.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {RoadCrews} from "../src/game/frontier/world/roadcrews.js";
import {SiteCrews} from "../src/game/frontier/world/crew.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const sim = iterations.v7.create(DEMO.seed); sim.step(DEMO.years * 12 + 30);
const snap = sim.snapshot(), plan = PLANS.v7, people = Object.fromEntries(snap.towns.map(tn => [tn.id, sim.people(tn.id)]));
const roads = new RoadCrews({g: {}, base: plan, clock: 0});
roads.take({snap, people});
const job = townId => ({townId, key: "lot:" + townId, dead: () => false, remaining: () => [[0, 0, 0, 1]], stalled: () => null});
const jobs = snap.towns.map(tn => job(tn.id));
const rt = {g: {}, state: {people}, roadcrews: roads, mender: {jobs: () => []}, works: {jobs: () => jobs}};
const sites = new SiteCrews(rt); sites.refresh();
let both = 0, roadBuilders = 0;
for (const x of roads.works.filter(x => x.w.ready)) for (const id of x.crew) { // a stretch whose stone has not come has no crew at work
  const p = people[x.w.town].find(q => q.id === id);
  if (p?.job !== "builder") continue;
  roadBuilders++;
  if (sites.assigned.has(id) || (sites.byJob.get("lot:" + x.w.town) ?? []).some(q => q.id === id)) { both++; console.log("both:", id, p.name, "road", x.key, "site", "lot:" + x.w.town); }
}
check(roadBuilders > 0, `the test has builders in road crews (${roadBuilders})`);
check(both === 0, `no builder is in a road crew and at a house site (${both} are)`);
process.exit(failed ? 1 : 0);
