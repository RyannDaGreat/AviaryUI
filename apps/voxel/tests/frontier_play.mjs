// Frontier demo, the parts that are not the world's plan: calendar and clock helpers. Run: node tests/frontier_play.mjs
import {calendar, timeOfDay, nextDawn} from "../src/game/frontier/world/calendar.js";
import {iterations} from "../src/game/frontier/index.js";
import {DEMO, simIdOf} from "../src/game/frontier/world/age.js";
import {mindLine} from "../src/game/frontier/world/diagnose.js";
import {mindsText} from "../src/game/frontier/world/panel.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
const PLAN = PLANS.v3; // the default sim's plan; v6 has its own (PLANS.v6)
import {worldPlan, withGravestones, stagesOf, lotKinds} from "../src/game/frontier/world/layout.js";
import {GROUND_Y, makeGround, pileHeight, bedSlots, stationsOf, squareSpots, paintLot} from "../src/game/frontier/world/paint.js";
import {LEGS, legAt, placesOf, doorSpot, whereIn, townOpen, stallOf, ownTime, alarmOf, alarmPlace} from "../src/game/frontier/world/schedule.js";
import {findPath, lineOpen, walkAlong, nearestOpen} from "../src/game/frontier/world/pathfind.js";
import {diagnose, townSignLines, stockSignLines, speechOf, priceRatios} from "../src/game/frontier/world/diagnose.js";
import {diffTown, diffRoads, abandoned, LiveWorld} from "../src/game/frontier/world/live.js";
import {padRect, padTiles, foundedItems} from "../src/game/frontier/world/founded.js";
import {JOB_GOOD, GOOD_ITEM} from "../src/game/frontier/world/goods.js";
import {levelOf, nextLevel, pointsFor, buyCost, sellGain, offersOf, contractState} from "../src/game/frontier/world/contracts.js";
import {campSite, campItems, banditCount, banditKind, paintCamp, campStory, banditLine} from "../src/game/frontier/world/camps.js";
import {inspectText, eventLine} from "../src/game/frontier/world/panel.js";
import {originOf, routeOf, caravanAt, sackBoxes, walkerTime, stillWalking} from "../src/game/frontier/world/caravans.js";
import {news, topicsOf, reasonLines, speechLines} from "../src/game/frontier/world/chat.js";
import {actOf, poseOf2, soundsBetween, CYCLE, PROPS} from "../src/game/frontier/world/activities.js";
import {faceOf, Avatars, routeBetween} from "../src/game/frontier/world/life.js";
import {workFaceOf, bedRouteOf, whereIn as whereIn2, fieldSpot, readSpot, spreadOut, separate, placesOf as placesOf2, UNSNAPPED_PLACES} from "../src/game/frontier/world/schedule.js";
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
    const places = Object.fromEntries(Object.entries(placesOf(town, person)).filter(([k]) => !UNSNAPPED_PLACES.test(k)).map(([k, v]) => [k, v && nearestOpen(open, v)])), again = Object.fromEntries(Object.entries(placesOf(town, person)).filter(([k]) => !UNSNAPPED_PLACES.test(k)).map(([k, v]) => [k, v && nearestOpen(open, v)]));
    if (JSON.stringify(places) !== JSON.stringify(again)) stuck++;
    for (const leg of LEGS) {
      const spot = whereIn(places, leg.name, false).spot, was = whereIn(places, LEGS[(LEGS.indexOf(leg) + LEGS.length - 1) % LEGS.length].name, false).spot;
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
{ // talk only for a reason: work talk at the same trade, haggling at the stall, a warning after a raid; never just for standing close
  const town = snapNow.towns.find(t => t.pop > 0), ctx = {snap: snapNow, events: [], jobGood: JOB_GOOD}, job = Object.keys(JOB_GOOD).find(j => town.price[JOB_GOOD[j]] !== undefined);
  const at = (j, doing, x) => ({person: {id: 1, job: j}, town, doing, x, z: 0});
  const haggle = reasonLines(at(job, "is selling at the stall", 0), at("scribe", "is at the market", 2), ctx, 1), work = reasonLines(at(job, "works", 0), at(job, "works", 2), ctx, 1);
  check(haggle?.reason === "haggle" && haggle.lines.map(l => l.who).join() === "0,1,0" && haggle.lines.every(l => l.text && !/undefined|NaN/.test(l.text)), "a seller and a buyer at the market haggle: " + haggle?.lines.map(l => l.text).join(" / "));
  check(work?.reason === "work" && work.lines.length === 3, "two workmates at one workshop talk shop: " + work?.lines.map(l => l.text).join(" / "));
  check(reasonLines(at(job, "is out and about", 0), at("scribe", "is out and about", 1), ctx, 1) === null && reasonLines(at(job, "is at the market", 0), at(job, "is at the market", 1), ctx, 1) === null, "standing close is no reason: no talk when out and about, or when two sellers of the same trade meet");
  check(reasonLines(at(job, "works", 0), at(job, "works", 30), ctx, 1) === null && reasonLines(at(job, "is at the market", 0), at("scribe", "is at the market", 30), ctx, 1) === null, "a talk needs the same workshop or stall: far apart there is none");
  const raid = [{kind: "raid", day: snapNow.day - 2, town: town.id, text: "Bandits raided the road to Dunfell"}], warned = reasonLines(at("guard", "is out and about", 0), at("scribe", "is out and about", 2), {...ctx, events: raid}, 1);
  check(warned?.reason === "warning" && /Bandits raided/.test(warned.lines[0].text) && reasonLines(at("farmer", "is out and about", 0), at("scribe", "is out and about", 2), {...ctx, events: raid}, 1) === null, "a guard warns of the road after a raid; a farmer does not"); }
// activities
const jobs = Object.keys(JOB_GOOD).concat(["scribe", "builder", "trader", "guard", "musician", "idle"]);
check(jobs.every(j => ["Spring", "Summer", "Autumn", "Winter"].every(season => { const a = actOf({id: 3, job: j}, "work", j === "idle" ? "is out and about" : "works", season); return a && CYCLE[a]; })), "every job has an act that has a cycle, in every season");
check(actOf({id: 1, job: "farmer"}, "work", "works", "Summer") === "reap" && actOf({id: 1, job: "farmer"}, "work", "works", "Spring") === "sow" && actOf({id: 1, job: "woodcutter"}, "work", "works", "Winter") === "chop", "farmers sow in spring and reap in summer, woodcutters chop");
check(actOf({id: 1, job: "farmer"}, "home", "is heading home", "Spring") === null && actOf({id: 1, job: "baker"}, "market", "is selling at the stall", "Spring") === "offer" && actOf({id: 1, job: "baker"}, "market", "is at the market", "Spring") === "idle", "walkers have no act; a seller behind a stall offers goods, a shopper does not");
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
  const rt = {events: [], clock: 0, g: {ages: {daySeconds: DAY_SECONDS}}, state: {snap, people: Object.fromEntries(plan.towns.map(t => [t.id, sim.people(t.id)]))}, goods: Object.keys(snap.towns[0].stock), ground: {road: () => false}}, av = new Avatars(rt);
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

// v6: the sim is picked by one setting; minds and real speech events come through the adapter
{ check(simIdOf("") === "v3" && simIdOf("?demo=frontier&sim=v6") === "v6", "the sim is the `sim` URL parameter, default v3");
  let threw = false; try { simIdOf("?sim=v9"); } catch (e) { threw = true; } check(threw, "an unknown sim name throws");
  const v6 = iterations.v6.create(DEMO.seed); v6.step(12 * 40);
  const town = v6.snapshot().towns.find(t => t.pop > 0), people = v6.people(town.id), events = v6.events(0).map((e, i) => ({...e, index: i}));
  check(people.every(p => mindLine(p, events)?.includes("I hear")) && mindLine(people[0], events) !== null, "every v6 resident has something on their mind: " + mindLine(people.find(p => p.mind.plan) ?? people[0], events));
  check(mindLine({name: "x"}, events) === null && mindsText(sim.people(0), []) === "" && mindsText(people, events).startsWith("on their minds:"), "no mind for v3 residents; the inspector sums up v6 minds");
  const speech = events.filter(e => e.kind === "speech");
  check(speech.length > 0 && speech.every(e => { const l = speechLines(e); return l.length >= 1 && l.every(x => x.text && !/undefined|NaN/.test(x.text) && (x.who === 0 || x.who === 1)); }), `${speech.length} real speech events all give clean lines, e.g. ` + speechLines(speech.at(-1)).map(l => l.text).join(" / "));
  const v6snap = v6.snapshot(), base6 = PLANS.v6.towns, dropped = v6snap.towns.slice(0, -1), fixed = withGravestones(dropped, base6); // a sim that drops a town it had at the start (a later iteration may)
  check(base6.length === v6snap.towns.length && base6.every((t, i) => t.id === v6snap.towns[i].id && t.name === v6snap.towns[i].name), `v6 draws its own ${base6.length} towns (not v3's ${PLAN.towns.length}), the ones the v6 sim starts with`);
  check(fixed.every((t, i) => t.id === i) && fixed.length === base6.length && fixed.filter(t => t.alive === false).length === 1, "towns are indexed by id, with a gravestone for a town the sim dropped");
  check(worldPlan({...v6snap, towns: fixed}).towns.length === v6snap.towns.filter(t => t.pop > 0).length - 1, "gravestones are not drawn as living towns");
  const ruined = abandoned(PLAN.towns[0]); check(ruined.lots.length === PLAN.towns[0].lots.length && ruined.lots.every(l => l.kind === "plot" || l.kind.startsWith("ruin:")) && Object.keys(ruined.stock).length === 0, "an abandoned town is all ruins"); }

// Every activity is played at a valid place: sowing and reaping in the field on a furrow facing a crop row, reading beside the library shelf, sleeping on a bed; nobody overlaps
{ const lotAt = (town, kind, x, z) => town.lots.find(l => l.kind === kind && x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1);
  let farmers = 0, readers = 0, idleAtWork = 0, bad = [], byJob = {};
  for (const t of worldPlan(snap).towns) {
    const people = sim.people(t.id), open = townOpen(t, goods, isRoad), solid = (x, z) => !open(Math.floor(x), Math.floor(z));
    for (const person of people) {
      const pl = placesOf2(t, person, people);
      if (pl.workRoute && person.job === "farmer") { farmers++; const [x, z] = pl.workRoute.at(-1), field = lotAt(t, "workplace:farmer", x, z), [tx, tz] = pl.workTarget;
        if (!field || (Math.floor(z) - field.z0) % 2 !== 1 || Math.abs(tz - z) !== 1 || tx !== x || !pl.workRoute.slice(0, 3).every(([cx, cz]) => cx > 0)) bad.push(["field", person.id, x, z]); }
      else if (pl.workRoute) { // any other trade: stands on a free cell of its room, facing the work object (or the water), and the way in goes through the door
        const [x, z] = pl.workRoute.at(-1), lot = lotAt(t, "workplace:" + person.job, x, z), [tx, tz] = pl.workTarget, st = lot && stationsOf(lot, person.job);
        const blockAt = (cx, cz) => st.blocks.some(b => b.cell[0] === Math.floor(cx) && b.cell[1] === Math.floor(cz));
        byJob[person.job] = (byJob[person.job] ?? 0) + 1;
        if (!lot || !blockAt(tx, tz) || blockAt(x, z) || Math.abs(tx - x) + Math.abs(tz - z) !== 1) bad.push(["station", person.job, person.id, x, z]); }
      else if (pl.work && !pl.post) idleAtWork++; // a worker whose job has a room and no free place there: stands about, no act
      if (pl.readRoute) { readers++; const [x, z] = pl.readRoute.at(-1), lib = lotAt(t, "library", x, z), [tx, tz] = pl.readTarget;
        if (!lib || tx !== lib.x0 + 1.5 || tz !== z || x <= tx) bad.push(["library", person.id, x, z]); }
    }
  }
  check(farmers > 20 && readers > 5 && bad.length === 0, `${Object.entries(byJob).map(([j, n]) => n + " " + j).join(", ")} work at their work object (${idleAtWork} wait for a free place); ${farmers} farmers work on a furrow inside their field facing a crop row, ${readers} readers stand beside the library shelf (${bad.length} bad${bad[0] ? ": " + JSON.stringify(bad[0]) : ""})`);
  const f = fieldSpot({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, 9); check(readSpot({x0: 0, z0: 0, x1: 6, z1: 6, face: "w"}, 1) === null && f.route.length === 4 && fieldSpot({x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}, 99) === null, "a library with its door on the shelf side is not used for reading");
  const crowd = spreadOut(Array.from({length: 30}, (_, i) => [i % 3 * 0.1, Math.floor(i / 3) * 0.1])), tooClose = crowd.flatMap((p, i) => crowd.slice(i + 1).filter(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5));
  check(tooClose.length === 0, "a crowd on one spot is spread out, nobody on top of another");
  // a day of the biggest town, every 5 game minutes: nobody stands on top of anybody (stationary pairs closer than half a block); crossing walkers are counted
  const town = worldPlan(snap).towns.find(x => x.id === 1), people = sim.people(1), rt2 = {events: [], clock: 0, g: {ages: {daySeconds: DAY_SECONDS}}, state: {snap, people: {1: people}}, goods, ground: {road: isRoad}}, av2 = new Avatars(rt2);
  const kinds = {}; let overlaps = 0, displaced = 0, samples = 0, pairs = 0;
  for (const rate of ["x1", "x100"]) for (let step = 0; step < 288; step++) { // the positions are a function of the clock alone: x1 and x100 reach each time of day the same way, so one pass per speed shows it
    const tod = step / 288, pos = people.map(p => av2.placeAt(av2.entry(p, town), tod)), apart = separate(pos);
    samples++;
    pos.forEach((q, i) => { if (!q.hidden && Math.hypot(q.x - apart[i][0], q.z - apart[i][1]) > 0.05) displaced++; });
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) { if (pos[i].hidden || pos[j].hidden || (pos[i].lift ?? 0) !== (pos[j].lift ?? 0)) continue; pairs++; if (Math.hypot(apart[i][0] - apart[j][0], apart[i][1] - apart[j][1]) < 0.5) { overlaps++; const k = `${pos[i].moving ? 'walk' : 'hold'}/${pos[j].moving ? 'walk' : 'hold'} ${pos[i].doing}|${pos[j].doing} d0=${Math.hypot(pos[i].x-pos[j].x,pos[i].z-pos[j].z).toFixed(2)}`; kinds[k] = (kinds[k] ?? 0) + 1; } }
  }
  if (overlaps) console.log(JSON.stringify(kinds, null, 1));
  check(overlaps === 0, `a day of ${people.length} residents sampled ${samples} times (x1 and x100): ${overlaps} overlaps after stepping aside; ${displaced} resident-moments displaced by more than 0.05 blocks (${(displaced / (samples * people.length) * 100).toFixed(1)}%)`);
  { const [stand, walk] = separate([{x: 0, z: 0, moving: false}, {x: 0.2, z: 0, moving: true}]); check(Math.abs(stand[0]) < 0.2 && walk[0] > 0.6, "a walker steps aside, the one standing leans back only a little"); } }

console.log("all frontier play checks pass");

// A bandit tells its camp's story from the sim's own events (no invented names)
{ const v3 = iterations.v3.create(DEMO.seed); v3.step(100 * 12);
  const events = v3.events(0).map((e, i) => ({...e, index: i})), camp = v3.snapshot().camps[0], story = campStory(camp.edge, events, 12, camp.strength);
  check(typeof story === "string" && /in year \d+\./.test(story) && /robbed \d+ trader/.test(story) && !/undefined|NaN/.test(story), "a bandit's camp has a story: " + story);
  check(campStory(999, events, 12, 1) === null, "a camp the events never formed has no story"); }
// Market stalls: counters inside the square clear of piles, signs and fire; a seller stands behind their trade's counter facing it; only sellers with a stall offer goods
{ const t = worldPlan(snap).towns[1], sp = squareSpots(t, goods), [sx0, sz0, sx1, sz1] = t.square, key = c => c.join(), taken = new Set([...sp.piles.flatMap(p => [key(p.at), key(p.sign)]), key(sp.sign), key(sp.board), key(sp.fire), ...sp.lamps.map(key)]);
  const counters = sp.stalls.flatMap(x => x.counter), stands = sp.stalls.flatMap(x => x.stand);
  check(sp.stalls.length === Object.keys(JOB_GOOD).length && [...counters, ...stands].every(([x, z]) => x >= sx0 && x <= sx1 && z >= sz0 && z <= sz1 && !taken.has(key([x, z]))) && stands.every(c => !counters.some(k => key(k) === key(c))), `${sp.stalls.length} market stalls (one per good) stand inside the square, clear of piles, signs and fire, with a seller's cell behind each counter`);
  const open = townOpen(t, goods, isRoad), people = sim.people(t.id), sellers = people.map(p => ({p, st: stallOf(t, p, people)})).filter(x => x.st);
  check(sellers.length > 5 && sellers.every(({p, st}) => open(Math.floor(st.spot[0]), Math.floor(st.spot[1])) && counters.some(k => key(k) === key([Math.floor(st.target[0]), Math.floor(st.target[1])])) && Math.abs(st.target[1] - st.spot[1]) === 1 && sp.stalls.find(x => x.job === p.job)), `${sellers.length} of ${people.length} residents sell behind their trade's stall, on an open cell facing its counter (the counters are not walkable)`);
  check(!open(counters[0][0], counters[0][1]) && stallOf(t, {id: 1, job: "trader", age: 30}, []) === null, "a counter is solid; a trade with no good has no stall");
  check(["baker", "smith", "woodcutter", "sawyer", "miner", "quarrier", "fisher", "papermaker", "scribe", "pyrotechnist", "builder", "trader"].every(j => stationsOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "n"}, j).spots.length >= 5) && stationsOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "e"}, "baker").spots.every(({stand, target}) => stand[0] === target[0] + 1), "every trade with a room has five work places, in the door's terms whichever way the door faces"); }

// Purposes of the people without a workshop, meals, the baker's hours and emergencies
{ const t = worldPlan(snap).towns[1], people = sim.people(t.id), open = townOpen(t, goods, isRoad), doings = {}, acts = new Set(), sp = squareSpots(t, goods);
  for (const tn of worldPlan(snap).towns) for (const person of sim.people(tn.id)) {
    const pl = placesOf2(tn, person, sim.people(tn.id));
    for (const leg of LEGS) { const w = whereIn2(pl, leg.name, false); doings[w.doing] = (doings[w.doing] ?? 0) + 1; acts.add(w.doing + "=" + actOf(person, leg.name, w.doing, "Spring")); }
  }
  check(["is eating at home", "plays at the hall", "sits on a bench", "is at school", "is playing", "reads the bounty board", "works"].every(d => doings[d] > 0), "the day has meals at home, musicians at the hall, elders on benches, children at school or at play, traders at the board: " + JSON.stringify(doings));
  check([...acts].every(a => !a.endsWith("=null") || /waits|asleep|walking|heading|out and about|away/.test(a)), "every purpose has an act (or is waiting): " + [...acts].filter(a => a.endsWith("=null")).join(", "));
  const elders = people.filter(p => p.age >= 65).map(p => placesOf2(t, p, people)), seated = elders.filter(p => p.benchRoute).map(p => p.benchRoute.at(-1).map(Math.floor).join());
  check(elders.length > 0 && new Set(seated).size === seated.length && seated.every(k => sp.benches.some(b => b.at.join() === k)), `${seated.length} of ${elders.length} elders sit on a bench each, on a bench cell of the square`);
  check(legAt(0.05).name === "breakfast" && legAt(0.32).name === "lunch" && ownTime({job: "baker"}, 0.95) < 0.1 && ownTime({job: "smith"}, 0.95) === 0.95, "breakfast and lunch are legs of the day; the baker's day starts before dawn (own time ahead of the clock)");
  // an alarm: a fire in a workshop of the town on sim day 1201 at clock 1.3 (fire starts at clock day + 0.3)
  const fireLot = t.lots.find(l => l.kind.startsWith("workplace:")), job = fireLot.kind.split(":")[1], ev = [{index: 0, day: 1201, kind: "hazard", town: t.id, text: `Fire in the ${job}s' workshop of ${t.name}`, data: {hazard: "fire"}}];
  const on = alarmOf(t, ev, 1.35, 1200), later = alarmOf(t, ev, 2.0, 1200), before = alarmOf(t, ev, 1.2, 1200);
  check(on?.kind === "fire" && on.at.length === 2 && later === null && before === null, "a fire is an alarm from its time for a short while, then over; nothing before it");
  const places = people.map(p => placesOf2(t, p, people)), fighters = people.filter((p, i) => alarmPlace(places[i], p, on)?.doing === "fights the fire"), sheltered = people.filter((p, i) => alarmPlace(places[i], p, on)?.hidden);
  const ring = fighters.map(p => alarmPlace(places[people.indexOf(p)], p, on).spot);
  check(fighters.length > 10 && sheltered.length > 0 && ring.every(([x, z]) => Math.hypot(x - on.at[0], z - on.at[1]) >= 5 && Math.hypot(x - on.at[0], z - on.at[1]) <= 7), `${fighters.length} adults fight the fire in a ring round the lot, ${sheltered.length} shelter at home`);
  check(people.every((p, i) => alarmPlace(places[i], p, {id: 1, kind: "storm", at: null})?.hidden) && people.filter(p => p.job === "guard").every((p, i) => alarmPlace(placesOf2(t, p, people), p, {id: 1, kind: "zombies", at: null})?.doing === "stands watch") && alarmPlace(places[0], people.find(p => p.job !== "guard"), {id: 1, kind: "zombies", at: null}) === null, "a storm sends everyone indoors; zombies and raids call out the guards and nobody else");
  // placeAt through an alarm and back: same at any time reached, normal again afterwards
  const rt3 = {events: ev, clock: 1.35, g: {ages: {daySeconds: DAY_SECONDS}}, state: {snap, people: {[t.id]: people}}, goods, ground: {road: isRoad}}, av3 = new Avatars(rt3), person = people.find((p, i) => alarmPlace(places[i], p, on)?.doing === "fights the fire"), e3 = av3.entry(person, t);
  e3.delay = 0;
  const at = clock => { rt3.clock = clock; return av3.placeAt(e3, ((clock % 1) + 0.1) % 1); }, early = at(1.31), mid = at(1.3 + 0.1), end = at(1.3 + 0.2), over = at(1.3 + 0.3), plain = av3.placeNormal(e3, ((1.6 % 1) + 0.1) % 1);
  check(mid.doing === "fights the fire" && Math.abs(mid.x - on.at[0]) < 8 && early.moving && !end.moving === true && Math.abs(over.x - plain.x) < 1e-9 && over.doing === plain.doing, `a resident walks to the fire (${early.doing} at +0.01 d), fights it (${mid.doing}), and the ordinary day shows again afterwards (${over.doing})`); }

// v7: construction stages, households' homes and beds, named bandits
{ check(simIdOf("?sim=v7") === "v7", "v7 is a sim choice");
  const b = {underway: ["baker", "granary"], progress: [{kind: "repair", name: "repair venue", stage: 2}, {kind: "works", name: "granary", stage: 3}, {kind: "workplace", name: "baker", stage: 0}], houses: 0, ruinedHouses: 0, workplaces: {}, ruinedWorkplaces: {}, venue: null, venueRuined: false, library: false, rings: 0, plotCap: 0};
  check(JSON.stringify(stagesOf(b)) === "[0,3]" && JSON.stringify(lotKinds(b)) === '["underway:baker:0","underway:granary:3"]' && stagesOf({underway: ["baker"]}) === null && lotKinds({...b, progress: undefined})[0] === "underway:baker", "the sim's stage of a project is in the lot kind (3 stages and the old look without stages)");
  const drawn = stage => { const set = new Map(); paintLot((x, y, z, id) => set.set(`${x},${y},${z}`, id), {biome: "plains"}, {kind: "underway:house:" + stage, x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}); return [...set.values()].filter(id => id !== 0).length; };
  check(drawn(0) < drawn(1) && drawn(1) < drawn(2) && drawn(2) < drawn(3), `a building under way grows by stage (${[0, 1, 2, 3].map(drawn).join(" < ")} blocks)`);
  const v7 = iterations.v7.create(DEMO.seed); v7.step(100 * 12);
  const sn = v7.snapshot(), towns = worldPlan(sn).towns; let households = 0, shared = 0, bad = 0;
  for (const t of towns) {
    const people = v7.people(t.id), houses = t.lots.filter(l => l.kind === "house"), byHome = new Map();
    for (const person of people) if (person.home && houses.length) { if (person.home.bed == null || person.home.house == null) continue; const r = bedRouteOf(houses, person, people), lot = houses[person.home.house % houses.length], inLot = r.at(-1)[0] > lot.x0 && r.at(-1)[0] < lot.x1 + 1 && r.at(-1)[1] > lot.z0 && r.at(-1)[1] < lot.z1 + 1; if (!inLot) bad++; const key = person.home.building + ":" + person.home.house; (byHome.get(key) ?? byHome.set(key, []).get(key)).push(person); }
    for (const members of byHome.values()) if (members.length > 1) { households++; const beds = members.filter(m => m.home.bed != null).map(m => bedRouteOf(houses, m, people).at(-1).join()); if (new Set(beds).size === beds.length) shared++; }
  }
  check(households > 3 && shared === households && bad === 0, `${households} multi-person households sleep in their own house, each in a bed of their own, the bedless outside (${bad} beds outside their house)`);
  const sn2 = (() => { const s2 = iterations.v7.create(DEMO.seed); for (let y = 0; y < 110 * 12 && !s2.snapshot().camps.some(c => c.members?.length); y += 12) s2.step(12); return s2; })(), camp = sn2.snapshot().camps.find(c => c.members?.length);
  if (camp) { const m = {...camp.members[0], story: sn2.person(camp.members[0].id).story}, line = banditLine(m, sn2.snapshot().towns[m.fromTown].name);
    check(line.includes(m.name) && !/undefined|NaN|the sim does not say/.test(line) && line.split(", then ").length >= 2, "a bandit is named with the chain that brought them to the camp: " + line); }
  else check(false, "the v7 sim made a camp with members within 110 years"); }

// Founded towns: a pad of flat ground and a camp that grows, with a kill switch that leaves the plan's towns exactly as they were
{ const later = iterations.v3.create(DEMO.seed); later.step(125 * 12); const plan2 = worldPlan(later.snapshot()), baseIds = new Set(PLAN.towns.map(t => t.id)), news = plan2.towns.filter(t => !baseIds.has(t.id));
  const itemsOf = founded => { const ground = makeGround(PLAN), lw = new LiveWorld({world: {on() {}}}, ground, goods, PLAN, founded); lw.setPlan(plan2); return {ground, ids: [...lw.planItems.keys()], lw}; };
  const on = itemsOf(true), off = itemsOf(false), isNew = id => news.some(t => id.includes(`:${t.id}:`) || id.endsWith(`:${t.id}`));
  check(news.length >= 2 && on.ids.some(id => id.startsWith("pad:")) && !off.ids.some(id => id.startsWith("pad:") || id.startsWith("square:")), `${news.length} towns founded after year 100 get pad, square and lots (${on.ids.length - off.ids.length} more repaint items); with the kill switch none do`);
  const newIds = new Set(news.flatMap(t => foundedItems(t, goods, makeGround(PLAN), new Set(), new Map()).map(i => i.id)));
  const roadIds = on.ids.filter(id => id.startsWith("road:") && +id.split(":")[1] >= PLAN.roads.length); check(roadIds.length > 0 && !off.ids.some(id => roadIds.includes(id)), `${roadIds.length} road pieces to the founded towns are drawn, none with the kill switch`);
  check(JSON.stringify(on.ids.filter(id => !newIds.has(id) && !(id.startsWith("road:") && +id.split(":")[1] >= PLAN.roads.length))) === JSON.stringify(off.ids), "every repaint item of the plan's own towns and roads is the same with founded towns on or off");
  const t = news[0], [x0, z0, x1, z1] = padRect(t), inside = on.ground.heightAt(t.cx, t.cz), natural = on.ground.naturalHeightAt(t.cx, t.cz), beyond = on.ground.heightAt(x1 + 6, z1 + 6), farNatural = on.ground.naturalHeightAt(x1 + 6, z1 + 6);
  check(inside === GROUND_Y && beyond === farNatural && off.ground.heightAt(t.cx, t.cz) === natural && JSON.stringify(padTiles([14, 0, 17, 1])) === "[[14,0,15,1],[16,0,17,1]]", `the pad makes the founded town's ground flat (natural ${natural}, pad ${inside}) and nothing outside it; without founded towns the ground is untouched`);
  const puts = new Map(); on.lw.planItems.forEach((item, id) => { if (id.startsWith(`pad:${t.id}:`)) item.paint((x, y, z, b) => puts.set(`${x},${y},${z}`, b)); });
  const columns = new Set([...puts.keys()].map(k => k.split(",").filter((_, i) => i !== 1).join())), stepped = [...columns].every(k => puts.has(`${k.split(",")[0]},${GROUND_Y},${k.split(",")[1]}`));
  check(columns.size > 1000 && stepped, `the pad paints ${columns.size} columns, each with ground at the pad height and the land above it cleared`); }

if (failed) { console.log(failed, "FAILED"); process.exit(1); }
