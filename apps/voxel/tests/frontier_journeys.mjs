// Every end of a walk in a Frontier town has open ground to stand on. People and parties walk to spots (store, doors, workplaces, market, hall, fire ring, gates, graves...) and the
// path code (world/pathfind.js nearestOpen) throws when no cell within reach of a spot is open: that throw stops a whole frame. A painter that builds over a place people walk to, or a
// spot that lands inside a building, shows up here as a failing line with the town and the spot, before it shows up as page errors.
// Checked on every town of every plan the demo offers (the flat Frontier of v3, v6, v7, v8 and the Varied Land plans), at the demo year and 1 and 5 years later (the live plan grows).
// Run: node tests/frontier_journeys.mjs
import {iterations} from "../src/game/frontier/index.js";
import {DEMO, SIM_CHOICES} from "../src/game/frontier/world/age.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {LAND_PLANS} from "../src/game/frontier/world/land/plan.js";
import {worldPlan} from "../src/game/frontier/world/layout.js";
import {makeGround, squareSpots} from "../src/game/frontier/world/paint.js";
import {townOpen, placesOf, alarmPlace, UNSNAPPED_PLACES} from "../src/game/frontier/world/schedule.js";
import {nearestOpen} from "../src/game/frontier/world/pathfind.js";
import {zombieRoute} from "../src/game/frontier/world/scenes/stage.js";
import {fishSite} from "../src/game/frontier/world/sites.js";
import {Avatars} from "../src/game/frontier/world/life.js";
import {eventBaseDay} from "../src/game/frontier/world/scenes/clock.js";
const NO_WORLD = {getBlock: () => -1}; // nothing is loaded: bodies keep the plan's spots (these tests are about the day, not the ground); Bodies needs a world to listen to

const YEARS_LATER = [0, 1, 5];
const STORE_RADIUS = 6; // wayfarers.js pathOf: how far from a store pile its journey end may stand
const ZOMBIE_SALTS = 200; // bearings the dead come in from, tried per town
const DAY_SECONDS = 720, TIMES_OF_DAY = [0.02, 0.3, 0.45, 0.65, 0.85], FIRE_AT = 0.36, STORM_AT = 0.26, NIGHT_AT = 0.9, EVENING_AT = 0.6;

let failed = 0, checked = 0;
const bad = [];
const check = (ok, label) => { checked++; if (!ok) { failed++; bad.push(label); } };
/** Query. Whether a call returns without throwing (the throw message is what the check line reports). */
const works = (what, f) => { try { f(); check(true, what); } catch (e) { check(false, `${what}: ${e.message}`); } };
/** Query. The people of a plan town: the demo plan draws more towns (v9: 10) than the sim simulates (5); a plan-only town has none, and sim.people throws for a town the sim lacks. @example simPeople(sim, snap, 7) // [] when the sim has 5 towns */
const simPeople = (sim, snap, id) => snap.towns.some(t => t.id === id) ? sim.people(id) : [];

/** Query. The plans to check, [name, plan, sim id, sim] per set, sim id and years later; the sim is stepped once per sim id and year (shared by the flat and the land plan). */
function* plansOf() {
  for (const id of SIM_CHOICES) {
    const sim = iterations[id].create(DEMO.seed), dpy = sim.snapshot().daysPerYear;
    sim.step(DEMO.years * dpy);
    let done = 0;
    for (const later of YEARS_LATER) {
      sim.step((later - done) * dpy); done = later;
      const snap = sim.snapshot(), live = later ? worldPlan(snap) : null;
      yield {name: `flat/${id}/+${later}y`, plan: live ?? PLANS[id], id, sim, later};
      if (!later) yield {name: `land/${id}/+0y`, plan: LAND_PLANS[id], id, sim, later};
    }
  }
}

for (const {name, plan, id, sim, later} of plansOf()) {
  const snap = sim.snapshot(), goods = Object.keys(snap.towns[0].stock), ground = makeGround(plan), isRoad = (x, z) => !!ground.road(x, z);
  for (const town of plan.towns) {
    const tag = `${name} ${town.name}`, open = townOpen(town, goods, isRoad), people = simPeople(sim, snap, town.id), spots = squareSpots(town, goods);
    // the stores: the journey end of every good (wayfarers.js pathOf) and the town's middle
    for (const good of [null, ...goods]) {
      const pile = good && spots.piles.find(q => q.good === good);
      works(`${tag}: store spot of ${good ?? "no good"}`, () => nearestOpen(open, pile ? [pile.at[0] + 0.5, pile.at[1] + 0.5] : [town.cx + 0.5, town.cz + 0.5], STORE_RADIUS));
    }
    // the dead come in through a gate or the edge to a door
    for (let salt = 0; salt < ZOMBIE_SALTS; salt++) works(`${tag}: zombie route ${salt}`, () => zombieRoute(town, open, [town.cx + 0.5, town.cz + 5.5], salt));
    for (const person of people) {
      const places = placesOf(town, person, people), who = `${person.job} ${person.id}`;
      // doors, workplaces, market, evening, play, posts: every place the way life.js entry() snaps them
      for (const [k, spot] of Object.entries(places)) if (!UNSNAPPED_PLACES.test(k) && Array.isArray(spot) && spot.length === 2 && typeof spot[0] === "number") works(`${tag}: ${who} place ${k}`, () => nearestOpen(open, spot));
      // the ring round a fire at each lot
      if (person.id % 5 === 0) for (const lot of town.lots.filter(l => /^(workplace|ruin):/.test(l.kind))) { // a fire burns a workshop or its ruin (schedule.js alarmOf)
        const at = [(lot.x0 + lot.x1) / 2 + 0.5, (lot.z0 + lot.z1) / 2 + 0.5];
        works(`${tag}: ${who} fire ring round ${lot.kind}`, () => { const post = alarmPlace(places, person, {id: 1, kind: "fire", at}); if (post && !post.hidden) nearestOpen(open, post.spot); });
      }
    }
  }
  if (later) continue;
  // the day of every resident through the real Avatars: settled spots, alarms, occasions (the demo year only: it takes a while)
  const ground2 = makeGround(plan), base = eventBaseDay(snap.daysPerYear);
  const rt = {events: [], clock: 0, g: {ages: {daySeconds: DAY_SECONDS}, world: NO_WORLD}, state: {snap, people: Object.fromEntries(plan.towns.map(t => [t.id, simPeople(sim, snap, t.id)]))}, goods, ground: {road: (x, z) => ground2.road(x, z)}, sitesOf: t => ({fish: fishSite(t, ground2)})}, av = new Avatars(rt);
  for (const town of plan.towns) {
    const people = rt.state.people[town.id];
    if (people.length < 3) continue;
    const hazard = (kind, text) => [{index: 1000 + town.id, day: base, kind: "hazard", town: town.id, text, data: {hazard: kind}}];
    const jobs = [...new Set(town.lots.filter(l => l.kind.startsWith("workplace:")).map(l => l.kind.split(":")[1]))];
    const scenarios = [{what: "an ordinary day", events: [], clock: 0},
      ...jobs.map(j => ({what: `a fire in the ${j} workshop`, events: hazard("fire", `Fire in the ${j}s' workshop of ${town.name}`), clock: FIRE_AT})),
      {what: "a storm", events: hazard("storm", "A storm"), clock: STORM_AT}, {what: "zombies", events: hazard("zombies", "Zombies"), clock: NIGHT_AT},
      {what: "a festival", events: [{index: 2000, day: base, kind: "festival", town: town.id, data: {phase: "show"}}], clock: EVENING_AT},
      {what: "a wedding", events: [{index: 2001, day: base, kind: "married", town: town.id, actors: [people[0].id, people[1].id]}], clock: EVENING_AT},
      {what: "a funeral", events: [{index: 2002, day: base, kind: "died", town: town.id, actors: [people[2].id]}], clock: EVENING_AT}];
    for (const sc of scenarios) {
      rt.events = sc.events; rt.clock = sc.clock;
      for (const person of people) works(`${name} ${town.name}: ${person.job} ${person.id} through ${sc.what}`, () => { const e = av.entry(person, town); for (const tod of TIMES_OF_DAY) av.placeAt(e, tod); });
    }
  }
}

for (const line of bad.slice(0, 40)) console.log("FAIL", line);
if (bad.length > 40) console.log(`... and ${bad.length - 40} more`);
console.log(failed ? `${failed} of ${checked} journey ends have no open ground` : `all ${checked} journey ends have open ground`);
process.exit(failed ? 1 : 0);
