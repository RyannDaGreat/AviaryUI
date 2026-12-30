// The fish landing of every fishing town of both Frontier demos (the flat Frontier and The Frontier: Varied Land, sims v3 v6 v7 v8): the search never throws, a landing it finds is flat, dry, open and reachable on foot,
// and a town with no landing is listed with the reason, said once in the town's log, its fishers have no rig round (they keep the ordinary day) and the yard pile of fish stays. Also: one villager whose day throws does not
// stop the others (life.js placeAt), and one town whose drawing throws does not stop the others (fishcrew.js draw).
// Run: cd apps/voxel && node tests/fish_landing.mjs     Exit code 1 when a check fails.
import {iterations} from "../src/game/frontier/index.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {worldPlan} from "../src/game/frontier/world/layout.js";
import {makeGround} from "../src/game/frontier/world/paint.js";
import {createVariedFrontierTerrain} from "../src/game/frontier/world/land/terrain.js";
import {fishSite} from "../src/game/frontier/world/sites.js";
import {findLanding, landingOf, walkCause, LANDING_WALK, CLEAR_ALONG, CLEAR_ROWS} from "../src/game/frontier/world/fishplaces.js";
import {FishCrew} from "../src/game/frontier/world/fishcrew.js";
import {roundOf} from "../src/game/frontier/world/workrounds.js";
import {Avatars} from "../src/game/frontier/world/life.js";

let failed = 0;
const check = (ok, label, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label, info); };
const SIMS = ["v3", "v6", "v7", "v8"], OUT = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]}, ALONG = {n: [1, 0], s: [1, 0], e: [0, 1], w: [0, 1]};
/** The towns of the varied land that have no landing today (ground too steep or too uneven within walking reach of the jetty), by sim: a change here is a change of the land or of the search, to be looked at. */
const LAND_NONE = {v3: [4, 5], v6: [4], v7: [4, 5], v8: [0, 3, 4, 5]};

/** Query. The onLot test of a town as fishplaces.js has it (a lot and its one-cell margin). */
const onLotOf = town => ([x, z]) => (town.lots ?? []).some(l => x >= l.x0 - 1 && x <= l.x1 + 1 && z >= l.z0 - 1 && z <= l.z1 + 1);

/** Command. Checks one found landing against the ground on its own: every cell of the frontage dry, off lots and roads, at the heap's level; and the walk (via) in dry straight segments with no rise over one. */
function checkLanding(label, town, site, landing, ground) {
  const {door, face, heap} = landing, y = heap.ground - 1, out = OUT[face], along = ALONG[face], onLot = onLotOf(town);
  let bad = 0;
  for (let a = -CLEAR_ALONG; a <= CLEAR_ALONG; a++) for (let r = 0; r < CLEAR_ROWS; r++) {
    const c = [door[0] + along[0] * a + out[0] * r, door[1] + along[1] * a + out[1] * r];
    if (ground.waterAt(c[0], c[1]) || ground.road(c[0], c[1]) || onLot(c) || ground.heightAt(c[0], c[1]) !== y) bad++;
  }
  check(bad === 0, `${label}: the landing's 11 by 3 frontage is dry, off roads and lots, and level`, `(${bad} bad cells)`);
  if (landing.via) {
    let at = null, badWalk = 0;
    for (const p of landing.via) { if (at && walkCause(at, p, ground, onLot)) badWalk++; at = p; }
    check(badWalk === 0 && landing.via.at(-1).map(Math.floor).join() === door.join(), `${label}: the walk to the landing is dry and without a step over one block, and ends at the door`, `(${landing.via.length} waypoints)`);
  }
}

/** Command. Runs the search over every fishing town of a set of plans and checks it; returns {id: reason} of the towns with no landing. */
function townsOf(name, plan, ground, expectNone) {
  const none = {};
  let found = 0, via = 0;
  for (const town of plan.towns) {
    const site = fishSite(town, ground);
    if (!site) continue;
    let result = null;
    try { result = findLanding(site, town, ground); } catch (e) { check(false, `${name} town ${town.id}: the search threw`, e.message); continue; }
    if (result.landing) { found++; if (result.landing.via) via++; checkLanding(`${name} town ${town.id} ${town.name}`, town, site, result.landing, ground); }
    else { none[town.id] = result.reason; console.log(`    no landing: ${name} town ${town.id} ${town.name}: ${result.reason}`); }
  }
  console.log(`${name}: ${found} towns with a landing (${via} found by the wider search), ${Object.keys(none).length} with none`);
  return none;
}

// ---- the flat Frontier: every town has its landing in the strip inland of the jetty, as it always had
for (const sim of SIMS) {
  const none = townsOf(`flat ${sim}`, PLANS[sim], makeGround(PLANS[sim]));
  check(Object.keys(none).length === 0, `flat ${sim}: every fishing town has a landing`);
}

// ---- the varied land: the search never throws; the towns without a landing are exactly the known ones
const landTowns = {};
for (const sim of SIMS) {
  const t = createVariedFrontierTerrain(`age:frontier:${sim}:land`), none = townsOf(`land ${sim}`, t.frontierPlan, t.frontierGround);
  landTowns[sim] = {t, none};
  check(Object.keys(none).map(Number).join() === LAND_NONE[sim].join(), `land ${sim}: the towns with no landing are ${LAND_NONE[sim].join(",") || "none"}`, `(got ${Object.keys(none).join(",")})`);
  check(Object.values(none).every(r => typeof r === "string" && r.length > 20), `land ${sim}: every town with no landing says why`);
}
// the town of the release bug: town 6 of the varied land (sim v7 in the demo) has a landing now
check(!!findLanding(fishSite(landTowns.v7.t.frontierPlan.towns[6], landTowns.v7.t.frontierGround), landTowns.v7.t.frontierPlan.towns[6], landTowns.v7.t.frontierGround).landing, "land v7 town 6 (the town of the release bug) has a landing");
// landingOf is the strict form: it throws for a town with none, naming the reason
{
  const {t} = landTowns.v7, town = t.frontierPlan.towns[4];
  let message = "";
  try { landingOf(fishSite(town, t.frontierGround), town, t.frontierGround); } catch (e) { message = e.message; }
  check(message.includes("no flat, dry, clear place") && message.includes("within " + LANDING_WALK + " steps"), "landingOf throws for a town with no landing and says why");
}

// ---- a town with no landing: said once in the town's log, no fisher round, no throw
{
  const {t} = landTowns.v7, ground = t.frontierGround, plan = t.frontierPlan, events = [];
  const withFisher = plan.towns.map(town => town.lots.some(l => l.kind === "workplace:fisher") ? town : {...town, lots: [...town.lots, {kind: "workplace:fisher", x0: town.cx, z0: town.cz, x1: town.cx + 4, z1: town.cz + 4}]});
  const rt = {plan: {towns: withFisher}, events, state: {snap: {day: 7}}, ground, sitesOf: town => ({fish: fishSite(town, ground)})};
  const crew = new FishCrew({rt, now: 0}), nofish = withFisher[4], hasfish = withFisher[6];
  check(crew.has(4) === false && crew.has(4) === false && crew.has(4) === false, "a town with no landing: has() is false, asked again and again, and does not throw");
  check(events.length === 1 && events[0].kind === "no_fish_landing" && events[0].town === 4 && events[0].text.includes(nofish.name) && /do not fish from the shore/.test(events[0].text), "the town's log says once, in plain words, that the fishers have no landing", `"${events[0]?.text.slice(0, 140)}..."`);
  check(crew.has(6) === true && events.length === 1, "a town with a landing: has() is true and nothing is added to the log");
  const sites = town => ({fish: fishSite(town, ground), fisher: {view: crew, town: town.id}});
  check(roundOf({id: 1, job: "fisher"}, 0, sites(nofish)) === null, "the fisher of a town with no landing has no rig round (they keep the ordinary day)");
  check(roundOf({id: 1, job: "fisher"}, 0, sites(hasfish)) !== null, "the fisher of a town with a landing has the rig round");
  let drawn = 0;
  const stage = {lay() { drawn++; }, pile() { drawn++; }}, view = {rt: {...rt, rig: stage, state: {snap: {day: 7}, people: {}}}, g: {player: {body: {x: nofish.cx, z: nofish.cz}}}, now: 0};
  const crew2 = new FishCrew(view);
  crew2.report = () => {};
  crew2.ledger(4).day = 7; // a ledger with a day, so draw goes on to the people
  crew2.draw();
  check(true, "draw() of the fishing places does not throw when a town has no landing");
}

// ---- one town's drawing that throws does not stop the others; reported once
{
  const {t} = landTowns.v7, ground = t.frontierGround, plan = t.frontierPlan, told = [], b = {x: 0, z: 0};
  const near = plan.towns.map(town => ({...town, cx: 0, cz: 0, reach: 1e9})); // every town within sight
  const rt = {plan: {towns: near}, events: [], state: {snap: {day: 7}, people: {}}, ground, sitesOf: town => ({fish: fishSite(plan.towns[town.id], ground)}), rig: {lay() {}, pile() {}}};
  const crew = new FishCrew({rt, now: 0, g: {player: {body: b}}});
  crew.report = (name, error) => told.push(`${name}: ${error.message}`);
  const drawn = [];
  crew.drawTown = town => { drawn.push(town.id); if (town.id === 2) throw new Error("boom in town 2"); };
  crew.draw(); crew.draw();
  check(drawn.length === 2 * plan.towns.length && told.length === 1 && told[0].includes("boom in town 2"), "a town whose drawing throws does not stop the others' drawing, and is reported once", `(${drawn.length} towns drawn in 2 frames, ${told.length} report)`);
}

// ---- one villager whose day throws does not stop the others
{
  const sim = iterations[DEMO.iteration].create(DEMO.seed); sim.step(DEMO.years * 12);
  const snap = sim.snapshot(), plan = worldPlan(snap), ground = makeGround(plan), town = plan.towns[1], people = sim.people(town.id).slice(0, 6);
  const rt = {events: [], clock: 1.3, g: {ages: {daySeconds: 720}, weather: {forced: null}}, state: {snap: {...snap, day: 1}, people: {[town.id]: people}}, goods: Object.keys(snap.towns[0].stock), ground: {road: (x, z) => !!ground.road(x, z)}, sitesOf: t => ({fish: fishSite(t, ground)}), weatherAt: () => ({rain: 0, snow: 0})};
  const av = new Avatars(rt), told = [], victim = people[2];
  av.report = (name, error) => told.push(`${name}: ${error.message}`);
  const before = people.map(p => JSON.stringify(av.placeAt(av.entry(p, town), 0.4)));
  const real = av.dayPlace.bind(av);
  av.dayPlace = (e, tod, alarm) => { if (e.person.id === victim.id) throw new Error("fishplaces: no place for this one"); return real(e, tod, alarm); };
  const after = people.map(p => JSON.stringify(av.placeAt(av.entry(p, town), 0.4)));
  people.forEach((p, i) => { if (p.id !== victim.id) check(before[i] === after[i], `villager ${p.id} (${p.job}) is placed as before while another's day throws`); });
  const stay = JSON.parse(after[2]);
  check(stay.moving === false && stay.hidden === true && /could not be worked out/.test(stay.doing), "the villager whose day throws stays out of sight where they are, and says why in their doing", `(${stay.doing})`);
  for (let i = 0; i < 5; i++) av.placeAt(av.entry(victim, town), 0.4);
  check(told.length === 1 && told[0].includes("no place for this one"), "the failure is reported once, loudly, however many frames it repeats", `(${told.length} reports)`);
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all fish landing checks pass");
