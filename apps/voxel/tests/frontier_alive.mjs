// The Frontier's life: ages drawn at the real age, babies carried, children's games, residents' answer to rain and snow. Run: node tests/frontier_alive.mjs
import {iterations} from "../src/game/frontier/index.js";
import {DEMO} from "../src/game/frontier/world/age.js";
import {worldPlan} from "../src/game/frontier/world/layout.js";
import {classOf, parentOf, parentsFromEvents, AGE_CLASSES} from "../src/game/frontier/world/ages.js";
import {kidOptions, kidPick, kidOrbit, groupKey} from "../src/game/frontier/world/kids.js";
import {episodeOf, wetKind, shelterPlace, wetDoing, RAIN_SEEK} from "../src/game/frontier/world/shelter.js";
import {placesOf, whereIn, dayCtx, LEGS, alarmOn, backSince} from "../src/game/frontier/world/schedule.js";

import {occasionOn, gatheringFor, attends, OCCASION_DOING, ringAround, FUNERAL_RING_NEAR, FUNERAL_RING_SPREAD} from "../src/game/frontier/world/occasions.js";
import {graveSpot} from "../src/game/frontier/world/graves.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

check(["baby", "child", "youth", "adult", "old"].every((n, i) => AGE_CLASSES[i].name === n) && [0, 2, 3, 13, 14, 17, 18, 59, 60, 95].map(a => classOf(a).name).join() === "baby,baby,child,child,youth,youth,adult,adult,old,old", "five age classes by age");
check(classOf(4).look === "child" && classOf(16).look === "adult" && classOf(70).look === "elder" && classOf(70).walk < classOf(30).walk && classOf(8).walk > classOf(30).walk, "looks follow the class; the old walk slower, children faster");
check(parentsFromEvents([{kind: "born", actors: [9, 3, 4]}, {kind: "died", actors: [3]}]).get(9).join() === "3,4", "the sim's birth events name the parents");

const sim = iterations.v7.create(DEMO.seed);
sim.step(DEMO.years * 12);
const snap = sim.snapshot(), town = worldPlan(snap).towns.find(t => t.name === "Coldfield"), people = sim.people(town.id);
const babies = people.filter(p => classOf(p.age).name === "baby"), kids = people.filter(p => classOf(p.age).name === "child");
check(babies.length > 0 && kids.length > 0, `Coldfield has ${babies.length} babies and ${kids.length} children`);
check(babies.every(b => { const par = parentOf(b, people); return par && par.age >= 14; }), "every baby has a grown-up to carry it");
check(babies.every(b => parentOf(b, people).id === parentOf(b, people).id), "the same parent every time");

// children's games: varied over days and children, all of them from the options, the same on a re-run
const kid = kids[0], pl = placesOf(town, kid, people), day = snap.day;
const games = new Set(), forDay = d => kidPick(kidOptions({...pl.kidCtx, day: d, half: 1, group: groupKey(pl.kidCtx.person, d)}), kid.id, d, 1).place.doing;
for (let d = day; d < day + 40; d++) games.add(forDay(d));
check(games.size >= 3 && [...games].every(g => typeof g === "string") && forDay(day) === forDay(day), `a child plays ${games.size} different ways over 40 days: ${[...games].join("; ")}`);
const all = new Set(); for (const k of kids) { const p = placesOf(town, k, people); all.add(whereIn(p, "work", false, false, dayCtx(day, LEGS[4])).doing); }
check(all.size >= 3, `the town's children are busy in ${all.size} ways in one afternoon`);
check(kidOrbit({c: [0, 0], r: 2, a0: 0}, 0).x === 2 && Math.abs(Math.hypot(kidOrbit({c: [5, 5], r: 2, a0: 1}, 3.3).x - 5, kidOrbit({c: [5, 5], r: 2, a0: 1}, 3.3).z - 5) - 2) < 1e-9, "the chase stays on its circle");
check(groupKey({id: 4, age: 7, home: {head: 2}}, 10) === groupKey({id: 5, age: 11, home: {head: 2}}, 10), "brothers and sisters play together");
const lib = {...pl}; check(whereIn({...pl, readRoute: [[1, 1]], readTarget: [0, 0]}, "work", false, false, {day, half: 0}).doing.includes("lessons") && !whereIn({...pl, readRoute: [[1, 1]], readTarget: [0, 0]}, "work", false, false, {day, half: 1}).doing.includes("lessons"), "lessons in the morning, play in the afternoon");
check(whereIn(pl, "home", false).doing === "was called home at dusk", "children are called home at dusk");

// weather rule
const sample = c => ({rain: c > 1 && c < 1.3 ? 0.8 : 0, snow: 0});
const e = episodeOf(sample, 1.2), end = episodeOf(sample, 1.3 + 0.07), gone = episodeOf(sample, 1.3 + 0.3);
check(e && alarmOn(e) && e.kind === "rain" && end && !alarmOn(end) && backSince(end) > 0 && gone === null, "an episode of rain starts, ends, is followed on the way back, then is forgotten");
check(episodeOf(c => ({rain: c % 0.1 < 0.065 ? 0.8 : 0, snow: 0}), 1.57).over === null, "a short dry gap does not end a rain");
check(wetKind({rain: RAIN_SEEK, snow: 0}) === "rain" && wetKind({rain: 0, snow: 0.3}) === null && wetKind({rain: 0, snow: 0.7}) === "snow", "light snow is played in; rain and a blizzard send people in");
const adult = people.find(p => classOf(p.age).name === "adult" && p.job === "smith") ?? people.find(p => classOf(p.age).name === "adult"), ap = placesOf(town, adult, people), rain = {id: 77, wetKind: "rain"};
const inside = people.map(p => shelterPlace(placesOf(town, p, people), p, rain, "is out and about")).filter(Boolean);
check(inside.length > 0.5 * people.length && inside.every(i => i.route && /rain/.test(i.doing)), `${inside.length} of ${people.length} loiterers go in out of the rain, each with a route through a door and a reason`);
check(shelterPlace(ap, adult, rain, "works") === null && shelterPlace(ap, adult, rain, "is asleep") === null && shelterPlace(ap, adult, rain, "is selling at the stall") === null, "work, sleep and the stall carry on in the rain");
check(shelterPlace(placesOf(town, kid, people), kid, rain, "chases the other children")?.doing === "was called in: it is raining", "children are called in");
check(wetDoing("works", "farmer", "rain") === "works on in the rain" && wetDoing("works", "smith", "rain") === "works", "outdoor workers work on, wet");
{ // funerals go through the one occasion function (occasions.js), at the newest grave, in the evening
  const gt = {id: 2, cx: 100, cz: 200, reach: 40, wall: 0, lots: []}, folk = Array.from({length: 40}, (_, i) => ({id: i + 1})), died = [{index: 1, day: 1200, kind: "died", town: 2, actors: [90]}, {index: 7, day: 1201, kind: "died", town: 2, actors: [91]}];
  const fu = occasionOn(gt, died, 1.4, 1200, folk), none = occasionOn(gt, died, 2.4, 1200, folk), at = graveSpot(gt, 1).map(c => c + 0.5);
  check(fu?.kind === "funeral" && fu.id === 7 && JSON.stringify(fu.site) === JSON.stringify({kind: "grave", spot: at}), "a death of the day is a funeral at the newest grave");
  check(none === null, "no funeral on a later day");
  const mourners = folk.filter(p => attends(p, fu)), where = gatheringFor({evening: [0, 0], market: [0, 0]}, mourners[0], fu);
  check(mourners.length > 5 && mourners.length < 30 && where.doing === OCCASION_DOING.funeral && Math.hypot(where.spot[0] - at[0], where.spot[1] - at[1]) <= FUNERAL_RING_NEAR + FUNERAL_RING_SPREAD + 1e-9, "a share of the town stands round the grave (" + mourners.length + " of 40)");
  check(ringAround([10, 10], 3, 7).every(c => Math.abs(c - 10) <= FUNERAL_RING_NEAR + FUNERAL_RING_SPREAD), "the ring stays near the grave");
}
console.log(failed ? `${failed} FAILED` : "all frontier life checks pass");
process.exit(failed ? 1 : 0);
