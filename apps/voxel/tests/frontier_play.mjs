// Frontier demo, the parts that are not the world's plan: calendar and clock helpers. Run: node tests/frontier_play.mjs
import {calendar, timeOfDay, nextDawn} from "../src/game/frontier/world/calendar.js";
import {iterations} from "../src/game/frontier/index.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {PLAN} from "../src/game/frontier/world/plan.js";
import {worldPlan} from "../src/game/frontier/world/layout.js";
import {makeGround, pileHeight, bedSlots} from "../src/game/frontier/world/paint.js";
import {LEGS, legAt, placesOf, doorSpot, whereIn, townOpen} from "../src/game/frontier/world/schedule.js";
import {findPath, lineOpen, walkAlong, nearestOpen} from "../src/game/frontier/world/pathfind.js";
import {diagnose, townSignLines, stockSignLines, speechOf, priceRatios} from "../src/game/frontier/world/diagnose.js";
import {diffTown, diffRoads} from "../src/game/frontier/world/live.js";
import {JOB_GOOD, GOOD_ITEM} from "../src/game/frontier/world/goods.js";
import {levelOf, nextLevel, pointsFor, buyCost, sellGain, offersOf, contractState} from "../src/game/frontier/world/contracts.js";
import {campSite, campItems, banditCount, banditKind, paintCamp} from "../src/game/frontier/world/camps.js";
import {inspectText, eventLine} from "../src/game/frontier/world/panel.js";
import {originOf, routeOf, caravanAt, sackBoxes, walkerTime, stillWalking} from "../src/game/frontier/world/caravans.js";
import {news, topicsOf, convoLines} from "../src/game/frontier/world/chat.js";
import {actOf, poseOf2, soundsBetween, CYCLE, PROPS} from "../src/game/frontier/world/activities.js";
import {faceOf, Avatars, routeBetween} from "../src/game/frontier/world/life.js";
import {workFaceOf, bedRouteOf, whereIn as whereIn2} from "../src/game/frontier/world/schedule.js";
import {ITEM} from "../src/game/items.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const near = (a, b) => Math.abs(a - b) < 1e-9;

check(JSON.stringify(calendar(1205, 12)) === JSON.stringify({year: 100, dayOfYear: 6, season: "Summer"}), "calendar(1205) is year 100, day 6, Summer");
check(JSON.stringify(calendar(0, 12)) === JSON.stringify({year: 0, dayOfYear: 1, season: "Spring"}), "calendar(0) is the first spring day");
check(calendar(1199, 12).season === "Winter" && calendar(1200, 12).season === "Spring", "winter turns to spring at the year change");
check(near(timeOfDay(0), 0.1) && near(timeOfDay(0.95), 0.05) && near(timeOfDay(-0.2), 0.9), "timeOfDay wraps both ways");
check(near(nextDawn(0), 0.91) && near(timeOfDay(nextDawn(0.4)), 0.01), "nextDawn lands on the morning");
check(nextDawn(0.95) > 0.95 && nextDawn(0.95) - 0.95 < 1, "nextDawn never goes back or more than a day on");

// the sim at the demo's year, the way the worker makes it
const sim = iterations[DEMO.iteration].create(DEMO.seed);
sim.step(DEMO.years * 12);
const snap = sim.snapshot(), goods = Object.keys(snap.towns[0].stock), ground = makeGround(PLAN);
const isRoad = (x, z) => !!ground.road(x, z);

// schedule and paths
check(LEGS.every((l, i) => i === 0 || l.from === LEGS[i - 1].to) && LEGS.at(-1).to === LEGS[0].from + 1, "the legs of the day tile the whole day without a gap");
check(legAt(0.1).name === "work" && legAt(0.25).name === "market" && legAt(0.9).name === "sleep" && legAt(0.01).name === "sleep", "legAt names the leg at known times");
check(findPath(() => true, [0.5, 0.5], [3.5, 0.5]).length === 1, "findPath goes straight when the way is open");
const wall = (x, z) => !(x === 2 && z >= -3 && z <= 3), round = findPath(wall, [0.5, 0.5], [4.5, 0.5]);
check(round && round.length >= 2 && round.every((p, i) => lineOpen(wall, i ? round[i - 1] : [0.5, 0.5], p)), "findPath goes round a wall in open straight stretches");
check(findPath((x, z) => x < 1 || x > 2, [0.5, 0.5], [4.5, 0.5]) === null, "findPath says null when the way is shut");
check(walkAlong([0, 0], [[10, 0], [10, 10]], 15).z === 5, "walkAlong turns the corner");
check(doorSpot({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, 5, 1, 0)[0] === 3.5, "doorSpot without spread is the cell outside the door");
check(nearestOpen((x, z) => x !== 3, [3.5, 2.5]).join() === "2.5,2.5", "nearestOpen steps out of a closed cell");
let people = 0, stuck = 0, spotsShut = 0, legsChecked = 0;
for (const t of snap.towns.filter(x => x.pop > 0)) {
  const town = worldPlan(snap).towns.find(x => x.id === t.id), open = townOpen(town, goods, isRoad);
  for (const person of sim.people(t.id)) {
    people++;
    const places = Object.fromEntries(Object.entries(placesOf(town, person)).filter(([k]) => k !== "bedRoute").map(([k, v]) => [k, v && nearestOpen(open, v)])), again = Object.fromEntries(Object.entries(placesOf(town, person)).filter(([k]) => k !== "bedRoute").map(([k, v]) => [k, v && nearestOpen(open, v)]));
    if (JSON.stringify(places) !== JSON.stringify(again)) stuck++;
    for (const leg of LEGS) {
      const spot = whereIn(places, leg.name, false).spot, was = whereIn(places, LEGS[(LEGS.indexOf(leg) + 5) % 6].name, false).spot;
      if (!open(Math.floor(spot[0]), Math.floor(spot[1]))) spotsShut++;
      legsChecked++;
      if (findPath(open, was, spot) === null) stuck++;
    }
  }
}
check(people > 300 && stuck === 0, `places are stable and every leg of ${people} residents has a path (${stuck} stuck, ${legsChecked} legs)`);
check(spotsShut === 0, `every spot a resident stands at is a walkable cell (${spotsShut} inside a building or a pile)`);

// words
const lines = snap.towns.filter(t => t.pop > 0).map(t => townSignLines(t, snap));
check(lines.every(l => l.length >= 3 && l.every(x => typeof x === "string" && x.length > 0 && !x.includes("undefined") && !x.includes("NaN"))), "every town sign has a name, a stage line and a diagnosis, with no undefined or NaN");
console.log(lines.map(l => "    " + l.join(" | ")).join("\n"));
check(stockSignLines("grain", 335.04, 0.98, 0.4).join("|") === "GRAIN|335 IN STORE|0.98 COIN|CHEAP", "stock sign reads like its example");
const speeches = snap.towns.filter(t => t.pop > 0).flatMap(t => sim.people(t.id).slice(0, 6).map(p => speechOf(p, t, snap, JOB_GOOD)));
check(speeches.every(x => typeof x === "string" && x.length > 5 && !x.includes("undefined") && !x.includes("NaN")), "residents' lines are real sentences");
console.log("    e.g.", speeches.slice(0, 3).join(" / "));
check(Object.keys(JOB_GOOD).every(j => goods.includes(JOB_GOOD[j])) && goods.every(g => ITEM[GOOD_ITEM[g]] !== undefined), "every good has a pack item and every job's good is a sim good");

// live repaint list
const live = worldPlan(snap);
check(live.towns.every(t => diffTown(PLAN.towns.find(x => x.id === t.id), t, goods, ground).length === 0), "the plan at the demo year differs from the baseline in nothing");
sim.step(12 * 30);
const later = worldPlan(sim.snapshot()), items = later.towns.filter(t => PLAN.towns.some(x => x.id === t.id)).flatMap(t => diffTown(PLAN.towns.find(x => x.id === t.id), t, goods, ground));
check(items.length > 0, `30 more years change the picture: ${items.length} repaint items (${[...new Set(items.map(i => i.id.split(":")[0]))].join(", ")})`);
const calls = [];
for (const i of items.slice(0, 50)) i.paint((x, y, z, id) => calls.push(id));
check(calls.length > 100 && calls.every(Number.isInteger), "repaint items paint blocks (ids are integers)");

// contracts
check(levelOf(0).name === "Stranger" && levelOf(15).name === "Trusted" && levelOf(999).name === "Friend" && nextLevel(999) === null && nextLevel(0).name === "Known", "standing levels");
check(buyCost(3, 1.1) === 4 && sellGain(3, 1.1) === 3 && pointsFor(0) === 1 && pointsFor(25) === 3, "buy rounds up, sell rounds down, points grow with reward");
const offers = snap.towns.filter(t => t.pop > 0).map(t => offersOf(t, snap, 0));
check(offers.every(o => Array.isArray(o)) && offers.some(o => o.length > 0), `towns offer jobs (${offers.map(o => o.length).join(",")})`);
const anyOffer = offers.flat()[0];
check(anyOffer && typeof contractState === "function", "an offer exists");

// camps
const edgeIds = (snap.camps ?? []).map(c => c.edge), seen = new Map();
check(edgeIds.length > 0, `the sim has ${edgeIds.length} camps at the demo year`);
const citems = campItems(snap, ground, seen);
check(citems.length === seen.size && seen.size > 0 && citems.every(i => i.sig === "active"), `camps get sites (${seen.size}) and draw active`);
const ccalls = [];
for (const i of citems) i.paint((x, y, z, id) => ccalls.push(id));
check(ccalls.length > 20 && ccalls.every(Number.isInteger), "a camp paints blocks (ids are integers)");
check(campItems({...snap, camps: []}, ground, seen).every(i => i.sig === "ashes"), "a cleared camp draws as ashes");
check(banditCount(4) === 2 && banditCount(10.5) === 6 && banditKind(0) !== undefined, "bandit counts follow strength");

// debug panel text
check(inspectText({name: "A", stage: "town", pop: 40, treasury: 100.4, jobs: {farmer: 8}, stock: {grain: 50.2}, price: {grain: 0.98}, bounties: [{text: "Builders wanted", reward: 20}]}) === "A, town, 40 people, treasury 100\njobs: farmer 8\ngrain 50 at 0.98\nbounty: Builders wanted (20 coin)", "inspector text");
check(eventLine({day: 1199, text: "x"}, 12) === "Y99 d12  x", "event line");
check(snap.towns.every(t => inspectText(t).startsWith(t.name)), "inspector reads every real town");

// caravans
const caravanEvents = sim.events(0).filter(e => e.kind === "caravan_arrived"), nowTowns = sim.snapshot().towns; // the sim has run on since `snap`: later towns exist
check(caravanEvents.length > 100 && caravanEvents.every(e => originOf(e, nowTowns)?.to === e.town), `every one of ${caravanEvents.length} caravan events names its origin town`);
const rt1 = routeOf({cx: 0, cz: 0, reach: 20}, {cx: 400, cz: 0, reach: 30}, 300);
check(rt1.len === 300 && Math.abs(rt1.x1 - 368) < 1e-9 && Math.abs(rt1.x0 - 68) < 1e-9, "route ends at the destination's gate and starts a lead before it");
check(routeOf({cx: 0, cz: 0, reach: 20}, {cx: 100, cz: 0, reach: 30}, 300).len === 46, "a short road shortens the lead");
check(caravanAt(rt1, 10).phase === "in" && caravanAt(rt1, 300 / 1.7 + 5).phase === "inside" && caravanAt(rt1, 300 / 1.7 + 25).phase === "out" && caravanAt(rt1, 1e5).phase === "done", "caravan phases in time order");
check(caravanAt(rt1, 300 / 1.7 + 20 + 100 / 1.7).x < rt1.x1 && caravanAt(rt1, 300 / 1.7 + 25).dx < 0, "the way back runs against the way in");
check(sackBoxes("grain", 1000)[0].size[0] > sackBoxes("grain", 1)[0].size[0], "bigger loads have bigger sacks");
check(goods.every(g => sackBoxes(g, 5).length === 2), "sacks have a colour for every good");

// talk between residents (the sim is 30 years on from `snap` here, so use its present)
const snapNow = sim.snapshot(), eventsNow = sim.events(0), peopleNow = snapNow.towns.filter(t => t.pop > 0).map(t => ({t, ps: sim.people(t.id)}));
const gossip = news(eventsNow, snapNow.day, 0);
check(gossip.length > 0 && gossip.every(g => g.startsWith("Did you hear? ")), `there is news to tell (${gossip.length} items), e.g. ${gossip[0]}`);
check(news([{day: 1, kind: "married", text: "x", town: 0}], 1000, 0).length === 0 && news([{day: 999, kind: "job_change", text: "x", town: 0}], 1000, 0).length === 0, "old events and dull kinds are not news");
check(peopleNow.every(({t, ps}) => ps.every(p => topicsOf(p, snapNow.towns[t.id], snapNow, [], JOB_GOOD).length > 0)), "every resident of every town has something to say");
let convos = 0, bad = 0;
for (const {t, ps} of peopleNow) for (let i = 0; i + 1 < ps.length; i += 7) {
  const lines = convoLines({person: ps[i], town: snapNow.towns[t.id]}, {person: ps[i + 1], town: snapNow.towns[t.id]}, {snap: snapNow, events: eventsNow, jobGood: JOB_GOOD}, i);
  convos++; if (lines.length !== 3 || lines.map(l => l.who).join() !== "0,1,0" || lines.some(l => !l.text || /undefined|NaN/.test(l.text))) bad++;
}
check(convos > 20 && bad === 0, `${convos} sample talks are three clean lines, speakers 0,1,0`);
const sampleTalk = convoLines({person: peopleNow[0].ps[0], town: snapNow.towns[peopleNow[0].t.id]}, {person: peopleNow[0].ps[1], town: snapNow.towns[peopleNow[0].t.id]}, {snap: snapNow, events: eventsNow, jobGood: JOB_GOOD}, 5);
console.log("    e.g.", sampleTalk.map(l => l.text).join(" / "));
check(JSON.stringify(sampleTalk) === JSON.stringify(convoLines({person: peopleNow[0].ps[0], town: snapNow.towns[peopleNow[0].t.id]}, {person: peopleNow[0].ps[1], town: snapNow.towns[peopleNow[0].t.id]}, {snap: snapNow, events: eventsNow, jobGood: JOB_GOOD}, 5)), "the same seed gives the same talk");

// activities
const jobs = Object.keys(JOB_GOOD).concat(["scribe", "builder", "trader", "guard", "musician", "idle"]);
check(jobs.every(j => ["Spring", "Summer", "Autumn", "Winter"].every(season => { const a = actOf({id: 3, job: j}, "work", j === "idle" ? "is out and about" : "works", season); return a && CYCLE[a]; })), "every job has an act that has a cycle, in every season");
check(actOf({id: 1, job: "farmer"}, "work", "works", "Summer") === "reap" && actOf({id: 1, job: "farmer"}, "work", "works", "Spring") === "sow" && actOf({id: 1, job: "woodcutter"}, "work", "works", "Winter") === "chop", "farmers sow in spring and reap in summer, woodcutters chop");
check(actOf({id: 1, job: "farmer"}, "home", "is heading home", "Spring") === null && actOf({id: 1, job: "baker"}, "market", "is at the market", "Spring") === "offer", "walkers have no act; a baker at the market offers goods");
const finite = pose => ["body", "head", "armL", "armR", "legL", "legR"].every(k => pose[k].every(Number.isFinite)) && Number.isFinite(pose.drop);
check(Object.keys(CYCLE).every(a => [0, 0.37, 1.1, CYCLE[a] / 2, CYCLE[a] - 0.01].every(t => finite(poseOf2(a, t)))), "every act has a finite pose across its cycle");
check(poseOf2("chop", 0.3 * CYCLE.chop).armR[0] > poseOf2("chop", 0.8 * CYCLE.chop).armR[0] && poseOf2("saw", 0.6).armR[0] !== poseOf2("saw", 1.2).armR[0], "the axe is up before it falls; the saw moves");
check(poseOf2("rest", 3).drop > 0 && poseOf2("talk", 1, {speaking: true}).armR[0] > poseOf2("talk", 1, {speaking: false}).armR[0], "rest sits low; the speaker gestures more");
check(JSON.stringify(soundsBetween("chop", 0.5, 2.5)) === '[["dig_wood",0.7]]' && soundsBetween("chop", 2.5, 3.3).length === 0 && soundsBetween("chop", 2.9, CYCLE.chop + 0.5).length === 0 && soundsBetween("chop", 2.9, CYCLE.chop + 2.5).length === 1, "contact sounds fall in their moment, across a cycle wrap too");
check(Object.values(PROPS).every(boxes => boxes.every(b => b.size.length === 3 && b.at.length === 3 && /^#[0-9a-f]{6}$/.test(b.hex))), "props are well-formed boxes");
check(JSON.stringify(faceOf({workFace: [10, 0]}, {doing: "works"}, {x: 4, z: 0, dx: 0, dz: 1})) === '{"dx":6,"dz":0}' && JSON.stringify(workFaceOf({lots: [{kind: "workplace:smith", x0: 10, z0: 0, x1: 16, z1: 6}]}, {id: 1, job: "smith", age: 30})) === "[13,3]", "workers face their workshop");

// One clock, one state: the drawn world is a function of (snapshot, clock) however the clock got there (x1: day by day, x100: many days a frame, Jump: all at once).
const DAY_SECONDS = 720, STEP_PATTERNS = {x1: [1], x100: [8, 5, 7], jump: [Infinity]};
/** The drawn-world description at a snapshot and clock: each town's lot kinds, wall and pile heights, the road segments built, and every resident's place on the schedule. */
function drawn(sim, clock) {
  const snap = sim.snapshot(), plan = worldPlan(snap), tod = timeOfDay(clock);
  const rt = {g: {ages: {daySeconds: DAY_SECONDS}}, state: {people: Object.fromEntries(plan.towns.map(t => [t.id, sim.people(t.id)]))}, goods: Object.keys(snap.towns[0].stock), ground: {road: () => false}}, av = new Avatars(rt);
  const people = plan.towns.flatMap(t => sim.people(t.id).map(person => { const w = av.placeAt(av.entry(person, t), tod); return [person.id, Math.round(w.x * 100) / 100, Math.round(w.z * 100) / 100, w.doing]; }));
  return JSON.stringify({day: snap.day, towns: plan.towns.map(t => [t.id, t.lots.map(l => l.kind), t.wall, t.wallUnderway, Object.entries(t.stock).map(([g, n]) => g + pileHeight(n))]), roads: plan.roads.map(r => r.segs.map(g => g.built).join("")), people});
}
function runTo(pattern, days) {
  const sim = iterations[DEMO.iteration].create(DEMO.seed); sim.step(DEMO.years * 12);
  let left = days; for (let i = 0; left > 0; i++) { const n = Math.min(pattern[i % pattern.length], left); sim.step(n); left -= n; }
  return sim;
}
const T_DAYS = 40, T_CLOCK = DEMO.years * 12 + T_DAYS + 0.3;
const drawnBy = Object.fromEntries(Object.entries(STEP_PATTERNS).map(([k, pat]) => [k, drawn(runTo(pat, T_DAYS), T_CLOCK)]));
check(drawnBy.x1 === drawnBy.x100 && drawnBy.x1 === drawnBy.jump, "the drawn world at one time is the same stepped by x1, x100 or Jump");
check(JSON.parse(drawnBy.x1).people.length > 50 && JSON.parse(drawnBy.x1).towns.length === 8, "the description holds every resident and town");
{ const w = {route: routeOf(PLAN.towns[0], PLAN.towns[1], 300), e: {day: 10}}, d = caravanAt(w.route, walkerTime(w, 10.2, DAY_SECONDS));
  check(Math.abs(walkerTime(w, 10.2, DAY_SECONDS) - 144) < 1e-6 && stillWalking(w, 10.01, DAY_SECONDS) && !stillWalking(w, 40, DAY_SECONDS) && d.phase !== "done", "a caravan's place is a function of the clock (no walker timer)"); }
{ const base = [{a: 0, b: 1, segs: [{built: 0}, {built: 1}]}], live = [{a: 0, b: 1, segs: [{built: 1}, {built: 1}]}], cells = [{x: PLAN.towns[0].cx + 200, z: PLAN.towns[0].cz, stake: false, roads: [[0, 0]]}];
  const g2 = {...ground, segCells: () => cells}, items = diffRoads(base, live, g2), put = [];
  items[0]?.paint((x, y, z, id) => put.push([x, y, z, id]));
  check(items.length === 1 && items[0].id === "road:0:0" && put.length === 2 &&  diffRoads(base, base, g2).length === 0, "a road segment that got built is one repaint item; an unchanged road none"); }

// Beds: every house has beds, every resident a bed of their house, and they walk in through the door at night.
{ const town = PLAN.towns[1], houses = town.lots.filter(l => l.kind === "house"), people = sim.people(town.id), routes = people.map(p => bedRouteOf(houses, p, people));
  check(houses.every(h => bedSlots(h).length === 5 && bedSlots(h).every(b => b.lie.every(Number.isFinite))), "every house has five beds");
  check(routes.every(r => r && r.length === 4), "every resident of a town with houses has a way to a bed");
  const beds = new Set(routes.map(r => r.at(-1).join())); check(beds.size > people.length * 0.6, "residents mostly have a bed each (" + beds.size + " beds for " + people.length + " people)");
  const w = whereIn2({home: [1, 1], work: null, wander: [2, 2], market: [3, 3], evening: [4, 4], bedRoute: routes[0]}, "sleep", false), p = routeBetween(() => true, {spot: [1, 1]}, w);
  check(!w.hidden && w.doing === "is asleep" && p.length === 4 && p.at(-1).join() === routes[0].at(-1).join(), "at night a resident walks through their door to the bed and is drawn there"); }

if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all frontier play checks pass");
