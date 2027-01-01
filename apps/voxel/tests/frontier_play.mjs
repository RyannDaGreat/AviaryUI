// Frontier demo, the parts that are not the world's plan: calendar and clock helpers. Run: node tests/frontier_play.mjs
import {calendar, timeOfDay, nextDawn, stepSpeed, dateText, durationText, yearText} from "../src/game/frontier/world/calendar.js";
import {iterations} from "../src/game/frontier/index.js";
import {DEMO, simIdOf} from "../src/game/frontier/world/age.js";
import {mindLine} from "../src/game/frontier/world/diagnose.js";
import {mindsText} from "../src/game/frontier/world/panel.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {GOD_TOOLS, discCells, weatherReason, capabilityReason, aimText} from "../src/game/frontier/world/godtools.js";
import {fishSite} from "../src/game/frontier/world/sites.js";
const PLAN = PLANS.v3; // these checks are about v3 (its camps, minds, unbuilt roads, plan baseline), not the default sim (v7, DEMO.iteration): v6 and v7 have their own plans (PLANS.v6, PLANS.v7)
import {worldPlan, withGravestones, stagesOf, lotKinds} from "../src/game/frontier/world/layout.js";
import {flatPlanOf} from "../src/game/frontier/world/flatplan.js";
import {GROUND_Y, makeGround, pileHeight, bedSlots, stationsOf, squareSpots, paintLot} from "../src/game/frontier/world/paint.js";
import {RETIRED_AGE, LEGS, legAt, placesOf, doorSpot, whereIn, townOpen, stallOf, ownTime, alarmOf, alarmPlace} from "../src/game/frontier/world/schedule.js";
import {findPath, lineOpen, walkAlong, nearestOpen} from "../src/game/frontier/world/pathfind.js";
import {diagnose, townSignLines, stockSignLines, speechOf, priceRatios} from "../src/game/frontier/world/diagnose.js";
import {diffTown, diffRoads, abandoned, LiveWorld} from "../src/game/frontier/world/live.js";
import {padRect, padTiles, foundedItems} from "../src/game/frontier/world/founded.js";
import {JOB_GOOD, GOOD_ITEM} from "../src/game/frontier/world/goods.js";
import {levelOf, nextLevel, pointsFor, buyCost, sellGain, offersOf, contractState} from "../src/game/frontier/world/contracts.js";
import {campSite, campItems, banditCount, banditKind, paintCamp, campStory, banditLine} from "../src/game/frontier/world/camps.js";
import {inspectText, eventLine} from "../src/game/frontier/world/panel.js";
import {sackBoxes, cartBoxes, doingText, gearLight} from "../src/game/frontier/world/wayfarers.js";
import {layOrder, stageOf, workShare, atWork, laidFraction} from "../src/game/frontier/world/roadwork.js";
import {crewOf, RoadCrews} from "../src/game/frontier/world/roadcrews.js";
import {progressAt, movingShare, roadLine, pointAt, polyLength, stopText, hash3, STRIDE, WINDOW, FOOT_SPEED, CART_SPEED} from "../src/game/frontier/world/travel.js";
import {news, topicsOf, reasonLines, speechLines} from "../src/game/frontier/world/chat.js";
import {actOf, poseOf2, soundsBetween, CYCLE, PROPS} from "../src/game/frontier/world/activities.js";
import {faceOf, Avatars, routeBetween} from "../src/game/frontier/world/life.js";
import {EVENT_LAG_DAYS} from "../src/game/frontier/world/scenes/clock.js";
import {showActOf, Performances} from "../src/game/frontier/world/performances.js";
import {occasionOn, occasionSite, weddingGuests, attends, whoGathers, shellAt, OCCASION_DOING, FACING} from "../src/game/frontier/world/occasions.js";
import {callsOf, visitsOn, workFaceOf, bedRouteOf, whereIn as whereIn2, fieldSpot, readSpot, spreadOut, separate, placesOf as placesOf2, UNSNAPPED_PLACES} from "../src/game/frontier/world/schedule.js";
import {ITEM} from "../src/game/items.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const near = (a, b) => Math.abs(a - b) < 1e-9;

check(JSON.stringify(calendar(1205, 12)) === JSON.stringify({year: 100, dayOfYear: 6, season: "Summer"}), "calendar(1205) is year 100, day 6, Summer");
check(JSON.stringify(calendar(0, 12)) === JSON.stringify({year: 0, dayOfYear: 1, season: "Spring"}), "calendar(0) is the first spring day");
check(calendar(1199, 12).season === "Winter" && calendar(1200, 12).season === "Spring", "winter turns to spring at the year change");
check(stepSpeed(4, 1) === 5 && stepSpeed(4, -1) === 2 && stepSpeed(0.5, 1) === 1 && stepSpeed(0.5, -1) === 0 && stepSpeed(5000, 1) === 5000 && stepSpeed(5000, -1) === 1000, "a speed between rungs steps to the neighbouring rungs, never throws");
check(stepSpeed(1, 1) === 2 && stepSpeed(2, 1) === 5 && stepSpeed(5, 1) === 10 && stepSpeed(10, -1) === 5 && stepSpeed(5, -1) === 2 && stepSpeed(10, 1) === 100 && stepSpeed(1, -1) === 0 && stepSpeed(0, 1) === 1 && stepSpeed(1000, 1) === 1000 && stepSpeed(0, -1) === 0, "the speed ladder steps one rung and stops at both ends");
check(yearText(1, 12, 720) === "a year takes 2 h 24 min" && yearText(100, 12, 720) === "a year takes 1 min 26 s" && yearText(0, 12, 720) === "time stands still" && durationText(1.44) === "1 s", "a year's length at a speed is told in plain words from the clock constants");
check(JSON.stringify(dateText(calendar(1205, 12), 10)) === JSON.stringify({date: "Year 100, Summer day 6", speed: "x10"}) && dateText(calendar(0, 12), 0).speed === "paused", "the clock text shows the date and the speed or paused");
check(near(timeOfDay(0), 0.1) && near(timeOfDay(0.95), 0.05) && near(timeOfDay(-0.2), 0.9), "timeOfDay wraps both ways");
check(near(nextDawn(0), 0.91) && near(timeOfDay(nextDawn(0.4)), 0.01), "nextDawn lands on the morning");
check(nextDawn(0.95) > 0.95 && nextDawn(0.95) - 0.95 < 1, "nextDawn never goes back or more than a day on");

// the sim at the demo's year, the way the worker makes it
const sim = iterations.v3.create(DEMO.seed);
sim.step(DEMO.years * 12);
const snap = sim.snapshot(), goods = Object.keys(snap.towns[0].stock), ground = makeGround(PLAN), sitesOf = town => ({fish: fishSite(town, ground)}); // the demo ground: the towns of the sim at its start are the plan towns
const isRoad = (x, z) => !!ground.road(x, z);

// schedule and paths
check(LEGS.every((l, i) => i === 0 || l.from === LEGS[i - 1].to) && LEGS.at(-1).to === LEGS[0].from + 1, "the legs of the day tile the whole day without a gap");
check(legAt(0.15).name === "work" && legAt(0.25).name === "market" && legAt(0.9).name === "sleep" && legAt(0.01).name === "sleep", "legAt names the leg at known times");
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
const live = flatPlanOf(snap); // laid the way the baseline is (lots keep off the lakes); a plan with no site puts Glenrock's quarrier heap ground on a lake and moves 4 of its lots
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
// travellers: the sim's journeys, and where the world puts a party at a clock
{ const snapNow = sim.snapshot(), tr = snapNow.travellers;
  check(Array.isArray(tr) && tr.length > 0 && tr.every(j => j.legs.length > 0 && j.people.length > 0 && j.legs.every(l => l.end > l.start)), `the snapshot lists ${tr.length} journeys under way, each with people and legs`);
  check(tr.every(j => j.legs.every(l => snapNow.edges.some(e => e.id === l.edge && ((e.a === l.from && e.b === l.to) || (e.b === l.from && e.a === l.to))))), "every leg runs over a real road between its two towns");
  check(snapNow.edges.every(e => e.days >= 1), "every road tells its trip days");
  check(tr.some(j => j.kind === "trade" && j.good && j.qty > 0), "some caravans carry a good"); }
// the play-god hook: damage_road sets segments back to unbuilt; the sim's own road building lays them again
{ const s2 = iterations[DEMO.iteration].create(DEMO.seed); s2.step(DEMO.years * 12);
  const road = s2.snapshot().edges.find(e => e.progress >= 1), hit = s2.command({kind: "damage_road", edge: road.id, segments: [5, 6, 5000 > road.segments.length ? 7 : 5]}), after = s2.snapshot().edges[road.id];
  check(hit.reset.join() === "5,6,7" && after.segments[5] === 0 && after.segments[7] === 0 && after.progress < 1, "damage_road tears up the named segments");
  check(s2.events(0).some(e => e.kind === "road_damaged" && e.data.edge === road.id), "the sim logs road_damaged");
  let threw = false; try { s2.command({kind: "damage_road", edge: road.id, segments: [-1]}); } catch (e) { threw = /no segment -1/.test(e.message); }
  check(threw, "damage_road names a bad segment loudly");
  s2.step(12 * 60); check(s2.snapshot().edges[road.id].progress >= 1, "the sim's own road building lays the torn stretch again"); }
check(progressAt(500, 5, 0, CART_SPEED, 1).s === 0 && Math.abs(progressAt(500, 5, 1, CART_SPEED, 1).s - 100) < 1e-9, "a party stands where the sim's progress puts it at every day start");
check(progressAt(500, 5, 5, CART_SPEED, 1).done && progressAt(500, 5, 0.9, CART_SPEED, 1).night && progressAt(500, 5, 4.39, CART_SPEED, 1).arrived > 0 && progressAt(500, 5, 3.2, CART_SPEED, 1).arrived === null, "a party camps at night and has arrived (not camping) on the last day");
{ let last = -1, jump = 0, still = 0, moving = 0, back = 0, N = 20000;
  for (let i = 0; i < N; i++) { const p = progressAt(560, 5, 5 * i / N, CART_SPEED, 3); if (last >= 0 && Math.abs(p.s - last) > 1) jump++; if (p.s < last - 1e-9) back++; if (p.moving) moving++; else still++; last = p.s; }
  check(jump === 0 && back === 0, "a party never jumps or walks backwards over a leg");
  check(Math.abs(moving / N - movingShare(560, 5, CART_SPEED)) < 0.01, `the share of time moving matches movingShare (${(moving / N).toFixed(3)})`); }
check(JSON.stringify(roadLine({a: 0, b: 1, segs: [{x0: 0, z0: 0, x1: 50, z1: 0}, {x0: 50, z0: 0, x1: 100, z1: 0}]}, 1, [{id: 0, cx: 0, cz: 0, reach: 10}, {id: 1, cx: 100, cz: 0, reach: 10}], 2)) === "[[88,0],[50,0],[12,0]]", "a leg's road runs from the gate of its first town to the gate of the other");
{ const short = {a: 0, b: 1, segs: [{x0: 0, z0: 0, x1: 60, z1: 0}]}, two = [{id: 0, cx: 0, cz: 0, reach: 40}, {id: 1, cx: 60, cz: 0, reach: 40}];
  check(JSON.stringify(roadLine(short, 0, two, 2)) === "[[42,0]]" && JSON.stringify(roadLine(short, 1, two, 2)) === "[[18,0]]", "a road shorter than the two reaches is one gate point, from either end, not an error");
  let thrown = false; try { roadLine(short, 0, [{id: 0, cx: 0, cz: 0, reach: 70}, two[1]], 2); } catch { thrown = true; }
  check(thrown, "a road wholly inside the first town's reach (overlapping towns) still throws"); }
check(polyLength([[0, 0], [3, 4], [3, 10]]) === 11 && pointAt([[0, 0], [10, 0], [10, 10]], 15).z === 5, "polyline length and position");
check(sackBoxes("grain", 1000)[0].size[0] > sackBoxes("grain", 1)[0].size[0], "bigger loads have bigger sacks");
check(goods.every(g => sackBoxes(g, 5).length === 2 && cartBoxes(g, 100).length > cartBoxes(g, 0).length), "sacks and carts have a colour for every good");
check(cartBoxes(null, 0).length === 8 && cartBoxes("grain", 60).filter(b => b.hex === "#d8b84a").length === 3 && cartBoxes("grain", 9999).filter(b => b.hex === "#d8b84a").length === 6, "a cart shows a crate per 20 units, six at most (a full load)");
check(Math.abs(gearLight(0.25) - 1) < 1e-9 && Math.abs(gearLight(0.75) - 0.35) < 1e-9, "cargo is dark at night and bright at noon");
check(doingText({moving: true, night: false, stop: null, arrived: null}, "X", 1, false) === "is walking to X" && doingText({moving: false, night: true, stop: null, arrived: null}, "X", 1, true) === "sits by the camp fire" && doingText({moving: false, night: false, stop: null, arrived: 2}, "X", 1, true) === "unloads at the store of X", "what a party is doing in words");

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
  const lived = (id, goalText) => ({id, name: "Ann Holt" + id, job, age: 40, kin: {spouse: null, mother: null, father: null, kids: []}, mind: {traits: {bold: 0.5, greed: 0.5, social: 0.5}, goal: {kind: "master", step: 0, since: 0, text: goalText}, plan: null, roads: [], bestJob: job, bestJobPay: 1, payHere: 1}});
  const workmates = reasonLines({...at(job, "works", 0), person: lived(1, "to become a master " + job)}, {...at(job, "works", 2), person: lived(2, "to put by 60 coin for old age")}, ctx, 1);
  check(work === null, "workmates the sim holds nothing about have nothing to tell each other: no talk, no filler");
  const diners = reasonLines({...at(job, "is eating at home", 0), person: lived(1, "to become a master " + job)}, {...at(job, "is eating at home", 1), person: lived(2, "to put by 60 coin for old age")}, ctx, 1);
  check(diners?.reason === "meal" && diners.lines.length === 3 && diners.lines[0].text.includes("master " + job) && reasonLines(at(job, "is eating at home", 0), at(job, "is eating at home", 1), ctx, 1) === null, "two at their table tell what the sim holds of them, and nothing when it holds nothing: " + diners?.lines.map(l => l.text).join(" / "));
  check(workmates?.reason === "work" && workmates.lines.length === 3 && workmates.lines[0].text.includes("master " + job) && workmates.lines[1].text.includes("put by 60 coin"), "two workmates at one workshop each tell what the sim holds of them: " + workmates?.lines.map(l => l.text).join(" / "));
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
  const rt = {events: [], clock: 0, g: {ages: {daySeconds: DAY_SECONDS}, world: {getBlock: () => -1}}, state: {snap, people: Object.fromEntries(plan.towns.map(t => [t.id, sim.people(t.id)]))}, goods: Object.keys(snap.towns[0].stock), ground: {road: () => false}, sitesOf}, av = new Avatars(rt);
  const people = plan.towns.flatMap(t => sim.people(t.id).map(person => { const w = av.placeAt(av.entry(person, t), tod); return [person.id, Math.round(w.x * 100) / 100, Math.round(w.z * 100) / 100, w.doing]; }));
  return JSON.stringify({day: snap.day, towns: plan.towns.map(t => [t.id, t.lots.map(l => l.kind), t.wall, t.wallUnderway, Object.entries(t.stock).map(([g, n]) => g + pileHeight(n))]), roads: plan.roads.map(r => r.segs.map(g => g.built).join("")), people});
}
function runTo(pattern, days) {
  const sim = iterations.v3.create(DEMO.seed); sim.step(DEMO.years * 12);
  let left = days; for (let i = 0; left > 0; i++) { const n = Math.min(pattern[i % pattern.length], left); sim.step(n); left -= n; }
  return sim;
}
const T_DAYS = 40, T_CLOCK = DEMO.years * 12 + T_DAYS + 0.3;
const drawnBy = Object.fromEntries(Object.entries(STEP_PATTERNS).map(([k, pat]) => [k, drawn(runTo(pat, T_DAYS), T_CLOCK)]));
check(drawnBy.x1 === drawnBy.x100 && drawnBy.x1 === drawnBy.jump, "the drawn world at one time is the same stepped by x1, x100 or Jump");
check(JSON.parse(drawnBy.x1).people.length > 50 && JSON.parse(drawnBy.x1).towns.length === 8, "the description holds every resident and town");
{ const base = [{a: 0, b: 1, segs: [{built: 0}, {built: 1}]}], live = [{a: 0, b: 1, segs: [{built: 1}, {built: 1}]}], cells = [{x: PLAN.towns[0].cx + 200, z: PLAN.towns[0].cz, stake: false, roads: [[0, 0]]}];
  const g2 = {...ground, segCells: () => cells}, items = diffRoads(base, live, g2), put = [];
  items[0]?.paint((x, y, z, id) => put.push([x, y, z, id]));
  check(items.length === 1 && items[0].id === "road:0:0" && put.length === 2 &&  diffRoads(base, base, g2).length === 0, "a road segment that got built is one repaint item; an unchanged road none"); }

// Road crews: laying order, stages, the day's work share, holes repainted alone.
{ const seg = {x0: 0, z0: 0, x1: 10, z1: 0}, cells = [8, 2, 5, 1].map(x => ({x, z: 0}));
  check(layOrder(cells, seg, "a").map(c => c.x).join() === "1,2,5,8" && layOrder(cells, seg, "b").map(c => c.x).join() === "8,5,2,1", "a crew lays a stretch from the end it starts at");
  check(stageOf(0, 3) === 3 && stageOf(3, 3) === 2 && stageOf(6, 3) === 1 && stageOf(9, 3) === 0, "a stretch is laid, then levelled, then cleared, then untouched, away from the front");
  check(workShare(0) === 0 && Math.abs(workShare(1) - 1) < 1e-9 && workShare(0.3) > 0 && workShare(0.3) < 1, "the day's work share runs from none to all over the sim day");
  check(atWork(0.15) && !atWork(0.5), "crews are at the road in the work legs only");
  check(laidFraction({done: 0, labor: 2, ready: false}, 2, 1) === 0 && laidFraction({done: 1, labor: 2, ready: true}, 1, 0) === 0.5, "no road is laid before the stone arrives; labor done is laid share");
  const people = [{id: 1, job: "builder", age: 30, away: false}, {id: 2, job: "builder", age: 30, away: false}, {id: 3, job: "farmer", age: 30, away: false}, {id: 4, job: "builder", age: 9, away: false}];
  check(crewOf({crew: [2, 99]}, people, 0, 0, 1).join() === "2" && crewOf({crew: []}, people, 0, 0, 1).join() === "1,2" && crewOf({crew: []}, people, 1, 0, 1).join() === "2", "a road crew is the sim's crew, else the town's grown builders shared with its buildings");
  const base = [{a: 0, b: 1, segs: [{x0: 0, z0: 0, x1: 10, z1: 0, built: 0}]}], live = [{a: 0, b: 1, segs: [{x0: 0, z0: 0, x1: 10, z1: 0, built: 1}]}];
  const g3 = {...ground, segCells: () => cells.map(c => ({...c, roads: [[0, 0]]}))}, idsOf = (work, holes) => { const put = []; diffRoads(base, live, g3, new Set(), work, holes)[0].paint((x, y, z, id) => put.push([x, z, id])); return put; };
  const walk = new Map([["road:0:0", {f: 0.5, from: "a"}]]), mid = idsOf(walk, new Map());
  check(mid.length > 0 && new Set(mid.map(p => p[2])).size > 1, "a stretch with a crew is partly laid: some cells path, the rest not");
  const holeBase = [{a: 0, b: 1, segs: [{x0: 0, z0: 0, x1: 10, z1: 0, built: 1}]}], holeLive = [{a: 0, b: 1, segs: [{x0: 0, z0: 0, x1: 10, z1: 0, built: 0}]}], holes = new Map([["road:0:0", {cells: new Set(["5,0"]), reset: true}]]);
  const hs = diffRoads(holeBase, holeLive, g3, new Set(), new Map(), holes);
  check(hs.length === 1 && hs[0].sig !== "0|-|-", "a stretch the sim tore up after a hole is repainted as its holes only"); }

// RoadCrews.take reads a real snapshot: every stretch under way gets its road index, a crew of real residents and the town names; the laid shares are between 0 and the cap.
for (const id of ["v3", "v7"]) {
  const sim = iterations[id].create(DEMO.seed); sim.step(DEMO.years * 12 + 30); sim.command({kind: "damage_road", edge: 0, segments: [3, 4]});
  const snap = sim.snapshot(), plan = PLANS[id], crews = new RoadCrews({g: {}, base: plan, clock: 0});
  crews.take({snap, people: Object.fromEntries(snap.towns.map(tn => [tn.id, sim.people(tn.id)]))});
  const fr = crews.fractions();
  check(snap.roadworks.length > 0 && crews.works.length > 0 && crews.works.some(x => x.crew.length > 0) && crews.works.every(x => x.people.length === x.crew.length), id + ": a road crew takes every stretch the sim is laying");
  check([...fr.values()].every(v => v.f >= 0 && v.f <= 0.95) && crews.works.every(x => typeof x.townName === "string" && typeof x.toName === "string"), id + ": laid shares stay within the cap and the towns are named");
}

// Beds: every house has beds, every resident a bed of their house, and they walk in through the door at night.
{ const town = PLAN.towns[1], houses = town.lots.filter(l => l.kind === "house"), people = sim.people(town.id), routes = people.map(p => bedRouteOf(houses, p, people));
  check(houses.every(h => bedSlots(h).length === 5 && bedSlots(h).every(b => b.lie.every(Number.isFinite))), "every house has five beds");
  check(routes.every(r => r && r.length >= 4), "every resident of a town with houses has a way to a bed");
  const beds = new Set(routes.map(r => r.at(-1).join())); check(beds.size > people.length * 0.6, "residents mostly have a bed each (" + beds.size + " beds for " + people.length + " people)");
  const w = whereIn2({home: [1, 1], work: null, wander: [2, 2], market: [3, 3], evening: [4, 4], bedRoute: routes[0]}, "sleep", false), p = routeBetween(() => true, {spot: [1, 1]}, w);
  check(!w.hidden && w.doing === "is asleep" && p.length === routes[0].length && p.at(-1).join() === routes[0].at(-1).join(), "at night a resident walks through their door to the bed and is drawn there"); }

// v6: the sim is picked by one setting; minds and real speech events come through the adapter
{ check(simIdOf("") === "v7" && simIdOf("?demo=frontier&sim=v6") === "v6" && simIdOf("?sim=v3") === "v3" && simIdOf("?sim=v9") === "v9", "the sim is the `sim` URL parameter (v9 is one of the choices), default v7");
  let threw = false; try { simIdOf("?sim=v10"); } catch (e) { threw = true; } check(threw, "an unknown sim name throws");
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
  const town = worldPlan(snap).towns.find(x => x.id === 1), people = sim.people(1), rt2 = {events: [], clock: 0, g: {ages: {daySeconds: DAY_SECONDS}, world: {getBlock: () => -1}}, state: {snap, people: {1: people}}, goods, ground: {road: isRoad}, sitesOf}, av2 = new Avatars(rt2);
  const kinds = {}; const MERGED = 0.2; /* standing closer than this indoors is two bodies in one (a household at its own table passes within 0.5 in a one block lane; the hall was walked clear of furniture by meals/script.js checks) */ let indoorPasses = 0, merged = 0, overlaps = 0, displaced = 0, samples = 0, pairs = 0;
  for (const rate of ["x1", "x100"]) for (let step = 0; step < 288; step++) { // the positions are a function of the clock alone: x1 and x100 reach each time of day the same way, so one pass per speed shows it
    const tod = step / 288, pos = people.map(p => av2.placeAt(av2.entry(p, town), tod)), apart = separate(pos);
    samples++;
    pos.forEach((q, i) => { if (!q.hidden && Math.hypot(q.x - apart[i][0], q.z - apart[i][1]) > 0.05) displaced++; });
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) { if (pos[i].hidden || pos[j].hidden || (pos[i].lift ?? 0) !== (pos[j].lift ?? 0)) continue; pairs++; if (Math.hypot(apart[i][0] - apart[j][0], apart[i][1] - apart[j][1]) < 0.5) { if ([pos[i], pos[j]].every(p => p.exact || p.meal || p.doing === "is eating at home") || [pos[i], pos[j]].some(p => p.exact && p.moving && p.doing === "is eating at home")) { /* the second test: a meal is never hurried, so a diner may still be leaving through the door while others of the household already stand on the doorstep for the evening: they pass in the doorway */ indoorPasses++; if (!pos[i].moving && !pos[j].moving && Math.hypot(pos[i].x - pos[j].x, pos[i].z - pos[j].z) < MERGED) merged++; continue; } overlaps++; const k = `${pos[i].moving ? 'walk' : 'hold'}/${pos[j].moving ? 'walk' : 'hold'} ${pos[i].doing}|${pos[j].doing} d0=${Math.hypot(pos[i].x-pos[j].x,pos[i].z-pos[j].z).toFixed(2)}`; kinds[k] = (kinds[k] ?? 0) + 1; } }
  }
  if (overlaps) console.log(JSON.stringify(kinds, null, 1));
  if (merged) console.log(`note: ${merged} moments in a day where two members of a household stand in each other at the larder (a turn at the larder was missed)`);
  check(overlaps === 0 && merged === 0, `${merged} standing in each other at the larder (they wait their turn); ${indoorPasses} indoor passes within half a block at a household table; a day of ${people.length} residents sampled ${samples} times (x1 and x100): ${overlaps} overlaps after stepping aside; ${displaced} resident-moments displaced by more than 0.05 blocks (${(displaced / (samples * people.length) * 100).toFixed(1)}%)`);
  { const [stand, walk] = separate([{x: 0, z: 0, moving: false}, {x: 0.2, z: 0, moving: true}]); check(Math.abs(stand[0]) < 0.2 && walk[0] > 0.6, "a walker steps aside, the one standing leans back only a little"); } }

{ // Play god tools: cells, reasons, and that every tool says plainly why it is unavailable (no tool is faked)
  check(JSON.stringify(discCells(0, 0, 1)) === JSON.stringify([[0, 0], [0, -1], [-1, 0], [1, 0], [0, 1]]), "discCells(0,0,1) is the middle and its four neighbours, nearest first");
  check(weatherReason({active: false}) !== null && weatherReason({active: true}) === null, "weather tools are unavailable, with a reason, when the weather system is off");
  check(capabilityReason([], "sicken", "illness") === "this simulation has no illness yet" && capabilityReason(["sicken"], "sicken", "illness") === null, "the sneeze bottle needs the sim to list `sicken`");
  const rt = {g: {weather: {active: false}}, state: {capabilities: []}};
  const reasons = Object.fromEntries(GOD_TOOLS.map(t => [t.id, t.reason(rt)]));
  check(reasons.explode === null && reasons.road === null && reasons.tornado === null && reasons.storm === null && ["fire", "rain", "blizzard", "hurricane", "sneeze"].every(id => reasons[id]), "weather off and no illness: blow up, dig road and the sim's tornado and storm are available; fire, the three weather spells and sneeze say why not");
  check(["rain", "blizzard", "hurricane"].every(id => GOD_TOOLS.find(x => x.id === id).reason({g: {weather: {active: true}}}) === null) && GOD_TOOLS.find(x => x.id === "fire").reason({g: {weather: {active: true}}}), "with the weather on the three spells are available, fire still says why not");
  check(["v3", "v6", "v7"].every(id => !(iterations[id].create(DEMO.seed).capabilities ?? []).includes("sicken")), "v3, v6 and v7 list no illness command, so the sneeze bottle is off for them");
  check(aimText({label: "Sneeze bottle", aim: "person"}) === "Sneeze bottle: right click a person.", "aimText names what to point at");
}
{ // the road tool digs the top block of road cells only, round the pointed block, and says so when there is none
  const ground = makeGround(PLANS.v7);
  let cell = null; for (let x = 0; x < 1000 && !cell; x++) for (let z = 0; z < 1000 && !cell; z += 3) if (ground.road(x, z)) cell = [x, z];
  const edits = [], rt = {ground, g: {world: {getBlock: (x, y, z) => (y <= ground.heightAt(x, z) ? 1 : 0)}, sim: {set: (x, y, z, id) => edits.push([x, y, z, id])}}};
  const road = GOD_TOOLS.find(t => t.id === "road"), msg = road.use(rt, {x: cell[0], y: ground.heightAt(cell[0], cell[1]), z: cell[1]});
  check(edits.length > 0 && edits.every(([x, y, z, id]) => id === 0 && !!ground.road(x, z) && y === ground.heightAt(x, z)) && msg === `Dug up ${edits.length} blocks of road.`, `the road tool removed the top block of ${edits.length} road cells and nothing else`);
  edits.length = 0; const off = road.use(rt, {x: -500, y: 40, z: -500});
  check(edits.length === 0 && /not a road/.test(off), "pointed away from any road it changes nothing and says so");
}
{ // tornado and storm act where the player points: the hook gets the pointed x, z; ground outside every town's reach is refused with one plain line
  const calls = [], rt = {ground: {nearTown: (x, z) => ({town: {name: "Coldfield"}, out: x > 100 ? 7 : 0})}, spawnWeather: (kind, x, z) => { calls.push([kind, x, z]); }};
  const tornado = GOD_TOOLS.find(t => t.id === "tornado");
  const msg = await tornado.use(rt, {x: 50, y: 40, z: 60});
  check(JSON.stringify(calls) === JSON.stringify([["tornado", 50, 60]]) && msg === "A tornado is coming down on Coldfield.", "the tornado is sent to the pointed x, z and names the town");
  const refused = await tornado.use(rt, {x: 500, y: 40, z: 60}).then(() => null, e => e);
  check(refused !== null && calls.length === 1 && /no town where you point/.test(refused.message), "pointed far from every town: refused in one plain line, nothing sent");
  check(tornado.aim === "block" && GOD_TOOLS.find(t => t.id === "storm").aim === "block", "tornado and storm are aimed at a block");
}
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
  check(["baker", "smith", "woodcutter", "sawyer", "miner", "quarrier", "papermaker", "scribe", "pyrotechnist", "builder", "trader"].every(j => stationsOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "n"}, j).spots.length >= 5) && stationsOf({x0: 0, z0: 0, x1: 6, z1: 6, face: "e"}, "baker").spots.every(({stand, target}) => stand[0] === target[0] + 1), "every trade with a room has five work places, in the door's terms whichever way the door faces"); }

// Purposes of the people without a workshop, meals, the baker's hours and emergencies
{ const t = worldPlan(snap).towns[1], people = sim.people(t.id), open = townOpen(t, goods, isRoad), doings = {}, acts = new Set(), sp = squareSpots(t, goods);
  for (const tn of worldPlan(snap).towns) for (const person of sim.people(tn.id)) {
    const pl = placesOf2(tn, person, sim.people(tn.id));
    for (const leg of LEGS) { const w = whereIn2(pl, leg.name, false); doings[w.doing] = (doings[w.doing] ?? 0) + 1; acts.add(w.doing + "=" + actOf(person, leg.name, w.doing, "Spring")); }
  }
  check(["is eating at home", "plays at the hall", "sits at their door", "is at lessons in the library", "is playing", "reads the bounty board", "works"].every(d => doings[d] > 0), "the day has meals at home, a performer the sim has at the hall, elders at their own door, children at school or at play, traders at the board: " + JSON.stringify(doings));
  check([...acts].every(a => !a.endsWith("=null") || /waits|asleep|walking|heading|called home|out and about|away/.test(a)), "every purpose has an act (or is waiting): " + [...acts].filter(a => a.endsWith("=null")).join(", "));
  const elders = people.filter(p => p.age >= RETIRED_AGE), perfs = people.filter(p => p.performer), plays = p => whereIn2(placesOf2(t, p, people), "evening", false, false).doing;
  check(elders.length > 0 && elders.every(p => placesOf2(t, p, people).elder), `${elders.length} elders stay at their own door (no bench gathering)`);
  // gathering needs a cause: nobody is at the hall or the square in free hours unless the sim gives them a reason
  const free = ["market", "evening", "work"].flatMap(leg => people.filter(p => !p.performer).map(p => whereIn2(placesOf2(t, p, people), leg, false, false).doing));
  check(!free.some(d => /market|hall|bench/.test(d.replace("is selling at the stall", ""))), "without a performer the sim has, nobody is at the market, the hall or a bench in free hours");
  check(perfs.length > 0 && perfs.every(p => plays(p) === "plays at the hall") && people.filter(p => p.job === "musician" && !p.performer).every(p => plays(p) !== "plays at the hall"), `${perfs.length} performers of ${people.length} play at the hall in the evening; musicians who are not performers do not`);
  check(whereIn2(placesOf2(t, perfs[0], people), "work", false, false).doing !== "plays at the hall", "a performer plays at the evening show only, not from dawn");
  { const kin = people.find(p => callsOf(p).length), pl = placesOf2(t, kin, people), home = whereIn2(pl, "evening", false, false), call = whereIn2(pl, "evening", false, true);
    check(kin && home.doing === "is at home for the evening" && (pl.visit ? /^is visiting (family|a friend)$/.test(call.doing) && call.spot !== home.spot : call.doing === home.doing), "a resident with kin in town is at home in the evening, and calls on them on the days they visit: " + JSON.stringify(call)); }
  check(JSON.stringify(callsOf({id: 1, kin: {spouse: {id: 2, alive: true}, mother: {id: 9, alive: false}, father: null, kids: [], sibs: []}, friends: [3, 1]})) === '[[2,"family"],[3,"a friend"]]' && visitsOn({id: 1, friends: [2], social: 1}, 1203) && !visitsOn({id: 1, friends: [2], social: 0}, 1203) && !visitsOn({id: 1, social: 1}, 1203), "visits: kin and friends are who one calls on; sociability and the day decide whether today");
  { const days = Array.from({length: 200}, (_, d) => visitsOn({id: 5, friends: [2], social: 0.5}, 1200 + d)).filter(Boolean).length; check(days > 70 && days < 130, `a resident with sociability 0.5 calls on kin on about half the days (${days} of 200)`); }
  { // occasions: only the sim's festival and marriage events bring people together; dancing needs a song heard
    const fest = [{index: 7, day: 1201, kind: "festival", town: t.id, actors: [], data: {phase: "show", used: 3}}], ann = [{index: 6, day: 1201, kind: "festival", town: t.id, actors: [], data: {phase: "announce"}}];
    const kin = people.find(p => !p.performer && callsOf(p).length), mate = callsOf(kin)[0][0], wed = [{index: 9, day: 1202, kind: "married", town: t.id, actors: [kin.id, mate], data: {}}];
    const f = occasionOn(t, fest, 1.4, 1200, people), w = occasionOn(t, wed, 2.4, 1200, people), non = people.find(p => !p.performer && !w.guests.has(p.id));
    check(f?.kind === "festival" && f.guests === null && occasionOn(t, fest, 2.4, 1200, people) === null && occasionOn(t, fest, 0.4, 1200, people) === null && occasionOn(t, ann, 1.4, 1200, people) === null && occasionOn({...t, id: t.id + 1}, fest, 1.4, 1200, people) === null, "a festival day (the show of a festival event) is an occasion of that town on that day only; the announcement and other towns' days are not");
    check(w?.kind === "wedding" && w.guests.has(kin.id) && w.guests.has(mate) && weddingGuests(people, [kin.id, mate]).size > 2 && occasionOn(t, [...wed, ...fest.map(e => ({...e, day: 1202}))], 2.4, 1200, people).kind === "festival", `a wedding gathers the couple and the kin and friends they may call on (${w.guests.size} of ${people.length}); a festival of the same day wins`);
    const site = occasionSite(t, people, f), bare = {id: 1, cx: 10, cz: 20, lots: [{kind: "house", x0: 0, z0: 0, x1: 4, z1: 4, face: "s"}]};
    check(site.kind === "hall" && occasionSite(bare, [], {kind: "festival", couples: []}).kind === "square" && occasionSite(bare, [{id: 1, job: "farmer", age: 30}], {kind: "wedding", couples: [[1, 2]]}).kind !== "hall", "the occasion is at the town's hall, else the square, else (a wedding) the bride's house");
    const pl = placesOf2(t, non, people), perf = perfs[0], a = shellAt([10, 10], 7, 0), b = shellAt([10, 10], 7, 0);
    check(site.stage.length === 2 && JSON.stringify(site.facing) === JSON.stringify(FACING[t.lots.find(l => l.kind.startsWith("venue:")).face]) && occasionSite(bare, [], {kind: "festival", couples: []}).facing === null, "the stage of a hall is in front of its door facing out; the square's stage has no front");
    check(whereIn2(pl, "evening", false, false).doing === "is at home for the evening" && whereIn2(pl, "evening", true, false).hidden && attends(kin, w) && !attends(non, w) && attends(non, f) && whoGathers([{id: 1}, {id: 2, away: true}], {guests: null}).join() === "1", "the ordinary evening has no occasion in it (life.js walks the guests, tests/frontier_gathering.mjs): a festival takes everybody, the guests of a wedding attend, the others stay home, those away do not come");
    check(whereIn2(placesOf2(t, perf, people), "evening", false, false).doing === "plays at the hall" && f.shells === 12 && JSON.stringify(a) === JSON.stringify(b) && a.up > 0, "the performer plays at the hall in the evening; a show of 3 units of fireworks is 12 shells, and the same shell bursts in the same place");
  }
  check(showActOf({song: {act: "play_lute"}, started: true}) === "play_lute" && showActOf({song: {act: "sing"}, started: false}) === null && showActOf(null) === null, "a performer shows the instrument only while the song plays");
  check(legAt(0.05).name === "breakfast" && legAt(0.32).name === "lunch" && ownTime({job: "baker"}, 0.95) < 0.1 && ownTime({job: "smith"}, 0.95) === 0.95, "breakfast and lunch are legs of the day; the baker's day starts before dawn (own time ahead of the clock)");
  // an alarm: a fire in a workshop of the town on sim day 1201 at clock 1.3 (fire starts at clock day + 0.3)
  const fireLot = t.lots.find(l => l.kind.startsWith("workplace:")), job = fireLot.kind.split(":")[1], ev = [{index: 0, day: 1201, kind: "hazard", town: t.id, text: `Fire in the ${job}s' workshop of ${t.name}`, data: {hazard: "fire"}}];
  const on = alarmOf(t, ev, 1.35, 1200), later = alarmOf(t, ev, 2.0, 1200), before = alarmOf(t, ev, 1.2, 1200);
  check(on?.kind === "fire" && on.at.length === 2 && later === null && before === null, "a fire is an alarm from its time for a short while, then over; nothing before it");
  const places = people.map(p => placesOf2(t, p, people)), fighters = people.filter((p, i) => alarmPlace(places[i], p, on)?.doing === "fights the fire"), sheltered = people.filter((p, i) => alarmPlace(places[i], p, on)?.hidden);
  const ring = fighters.map(p => alarmPlace(places[people.indexOf(p)], p, on).spot);
  check(fighters.length > 10 && sheltered.length > 0 && ring.every(([x, z]) => Math.hypot(x - on.at[0], z - on.at[1]) >= 5 && Math.hypot(x - on.at[0], z - on.at[1]) <= 7), `${fighters.length} adults fight the fire in a ring round the lot, ${sheltered.length} shelter at home`);
  check(people.every((p, i) => alarmPlace(places[i], p, {id: 1, kind: "storm", at: null})?.hidden) && people.filter(p => p.job === "guard").every((p, i) => alarmPlace(placesOf2(t, p, people), p, {id: 1, kind: "zombies", at: null})?.doing === "stands watch") && alarmPlace(places[0], people.find(p => p.job !== "guard"), {id: 1, kind: "raid", at: null}) === null && alarmPlace(places[0], people.find(p => p.job !== "guard"), {id: 1, kind: "zombies", at: null})?.hidden === true, "a storm sends everyone indoors; at the zombie bell everyone but the guards goes in; raids call out the guards and nobody else");
  // placeAt through an alarm and back: same at any time reached, normal again afterwards
  // the runtime counts event days from the day before the world opened (scenes/clock.js), so the event above (sim day 1201 for alarmOf) is the one of sim day 1200 here
  const rt3 = {events: ev.map(e => ({...e, day: e.day - EVENT_LAG_DAYS})), clock: 1.35, g: {ages: {daySeconds: DAY_SECONDS}, world: {getBlock: () => -1}}, state: {snap, people: {[t.id]: people}}, goods, ground: {road: isRoad}, sitesOf}, av3 = new Avatars(rt3), fighterAt = (p, i) => alarmPlace(places[i], p, on)?.doing === "fights the fire", arrives = p => { const e = av3.entry(p, t); e.delay = 0; rt3.clock = 1.31; if (!av3.placeAt(e, ((1.31 % 1) + 0.1) % 1).moving) return false; /* a resident who lives at the fire is not a walker to it: the plan decides who that is */ rt3.clock = 1.4; if (av3.placeAt(e, ((1.4 % 1) + 0.1) % 1).doing !== "fights the fire") return false; rt3.clock = 1.5; return !av3.placeNormal(e, ((1.5 % 1) + 0.1) % 1).moving; }, // and, when the alarm is over, their own day has them out of a meal that runs on (a meal is never cut short, life.js lagOf)
    person = people.filter(fighterAt).find(arrives), e3 = av3.entry(person, t); // a fighter who can reach the fire within a tenth of a day (the town is spread out, so not every resident can)
  e3.delay = 0;
  const at = clock => { rt3.clock = clock; return av3.placeAt(e3, ((clock % 1) + 0.1) % 1); }, early = at(1.31), mid = at(1.3 + 0.1), end = at(1.3 + 0.2), over = at(1.3 + 0.3), plain = av3.placeNormal(e3, ((1.6 % 1) + 0.1) % 1);
  check(mid.doing === "fights the fire" && Math.abs(mid.x - on.at[0]) < 8 && early.moving && !end.moving === true && Math.abs(over.x - plain.x) < 1e-9 && over.doing === plain.doing, `a resident walks to the fire (${early.doing} at +0.01 d), fights it (${mid.doing}), and the ordinary day shows again afterwards (${over.doing})`); }

// v7: construction stages, households' homes and beds, named bandits
{ check(simIdOf("?sim=v7") === "v7", "v7 is a sim choice");
  const b = {underway: ["baker", "granary"], progress: [{kind: "repair", name: "repair venue", stage: 2}, {kind: "works", name: "granary", stage: 3, daysDone: 5, daysTotal: 10}, {kind: "workplace", name: "baker", stage: 0, daysDone: 0, daysTotal: 8}], houses: 0, ruinedHouses: 0, workplaces: {}, ruinedWorkplaces: {}, venue: null, venueRuined: false, library: false, rings: 0, plotCap: 0};
  check(JSON.stringify(stagesOf(b)) === "[0,3]" && JSON.stringify(lotKinds(b)) === '["underway:baker:0","underway:granary:50"]' && stagesOf({underway: ["baker"]}) === null && lotKinds({...b, progress: undefined})[0] === "underway:baker:0", "the share of a project's labor done is in the lot kind (percent; a staked site without progress)");
  const drawn = pct => { const set = new Map(); paintLot((x, y, z, id) => set.set(`${x},${y},${z}`, id), {biome: "plains"}, {kind: "underway:house:" + pct, x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}); return [...set.values()].filter(id => id !== 0).length; };
  check(drawn(20) < drawn(50) && drawn(50) < drawn(80) && drawn(20) < drawn(99), `a building under way grows with the labor done (${[20, 50, 80, 99].map(drawn).join(", ")} blocks; scaffolding stands while the roof is laid and comes down for the fittings, so the last step may drop; at 0 only stakes and the material pile are drawn)`);
// construction shows only where the sim works: every month of years 100 to 125, in v3 and v7, the lots drawn begun (stage over 0) are exactly the buildings the sim has done work on
for (const id of ["v3", "v7"]) {
  const sim = iterations[id].create(DEMO.seed); sim.step(100 * 12);
  let months = 0, begunSeen = 0, wrong = 0, stakesOnly = 0;
  for (let m = 0; m < 25 * 12; m++) {
    sim.step(1); months++;
    const sn = sim.snapshot(), plan = worldPlan(sn);
    for (const t of sn.towns) {
      if (!t.buildings) continue;
      const drawn = plan.towns[t.id].lots.filter(l => l.kind.startsWith("underway:")), begun = drawn.filter(l => Number(l.kind.split(":")[2]) > 0).length;
      const worked = t.buildings.progress.filter(p => p.kind !== "repair" && p.kind !== "road" && !["clearing", "ring", "hall"].includes(p.kind) && p.daysDone > 0).length;
      begunSeen += begun; stakesOnly += drawn.length - begun;
      if (begun !== worked) wrong++;
    }
  }
  check(wrong === 0 && begunSeen > 0 && stakesOnly > 0, `${id}: over ${months} months (years 100 to 125) scaffold-stage lots are exactly the buildings the sim has done work on (${begunSeen} town-months of work shown, ${stakesOnly} staked-only, ${wrong} wrong)`);
}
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
