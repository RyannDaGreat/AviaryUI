// A door buyer does not stand beside a seller for hours buying nothing (market20/21; page: 3-8 h stands, 2 of 41 sessions ended in a purchase).
// W1 unit: doorGone ends a trip whose seller is dead, has no body, or sleeps (a said line, over set, tried set), and a trip to a seller who is about is left alone; a seller now at his stall ends it unspent.
// W2 RIG, page conditions, 1 day, town 6: every door session ends with a cause, none lasts over DOOR_SESSION_MAX_H, and the time a buyer spends within DOOR_NEAR blocks of his seller without reaching him is small.
// Old code (e56f84ce5): sessions of 3-8 h and about 14 person-hours a day of "near, not reached"; fixed: longest 1.67 h.
// Run: node tests/frontier_doorwait.mjs   (about 9 minutes: it runs one game day of a 24-farmer town)
import assert from "node:assert/strict";
import {ShopDesk} from "../src/game/frontier/world/stallbuy.js";
import {StallDesk} from "../src/game/frontier/world/stallsale.js";
import {makeNearTown, runNearDays, NEAR_SWITCHES} from "../src/game/frontier/match/neartown.js";
import {createDemoSim, demoSettingsOf, setBodySettings} from "../src/game/frontier/world/demosim.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {listsOf} from "../src/game/frontier/v9/stallsync.js";
import {currentOf} from "../src/game/frontier/world/day/run.js";
import {keeperReached} from "../src/game/actor/stall.js";
import {eyeOf} from "../src/game/actor/reach.js";
import {DEMO} from "../src/game/frontier/world/age.js";

const SEED = "frontier-6", TICK_S = 0.25, DAYS = 1, RANK = 1; // RANK 1: the second most populous town with a lister, the town the page farmers match (market20's probe)
const DOOR_SESSION_MAX_H = 3; // game hours; not approved by the owner: the page stands were 3-8 h, the fixed rig's longest 1.67 h
const DOOR_NEAR = 3; // blocks: "beside the seller" (the sale needs keeperReached: 5 blocks and line of sight)
const NEAR_NOT_REACHED_MAX_H = 1; // person-hours a day; not approved by the owner: old code 14 h, fixed code about 0
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

await test("W1 doorGone: a seller who is not about ends the trip once and says so", () => {
  const sellerEntry = {person: {id: 2, name: "Ida Yarrow"}, mob: {body: {x: 0, z: 0}, doing: "walks"}};
  const entries = new Map([[2, sellerEntry]]), alive = {value: true};
  const rt = {avatars: {entries}, stalls: {alive: () => alive.value}, state: {snap: {day: 7}}};
  const desk = new ShopDesk(rt), buyer = {person: {id: 1, name: "Cyril Wright"}};
  assert.equal(desk.doorGone(buyer), null, "no trip: nothing to end");
  desk.target.set(1, "someone's stall id"); assert.equal(desk.doorGone(buyer), null, "a trip to a stall is not a door trip");
  desk.target.set(1, {door: 2, good: "plank"});
  assert.equal(desk.doorGone(buyer), null, "the seller walks about: the trip goes on");
  assert.equal(desk.over.size, 0);
  sellerEntry.mob.doing = "is selling at the stall";
  assert.equal(StallDesk.selling(sellerEntry), true, "the stall doing string");
  assert.match(desk.doorGone(buyer), /at his stall/); assert.ok(!desk.tried.has(1), "unspent: the next look picks the stall spot");
  desk.over.clear(); sellerEntry.mob.doing = "asleep in bed";
  assert.match(desk.doorGone(buyer), /not about/); assert.ok(desk.tried.has(1), "a spent trip: tried today");
  assert.match(desk.said.at(-1), /Cyril Wright went to buy plank from Ida Yarrow and found they are not about/);
  desk.over.clear(); desk.tried.clear(); sellerEntry.mob.doing = "walks"; sellerEntry.mob.body = null;
  assert.match(desk.doorGone(buyer), /not about/, "no body");
  desk.over.clear(); desk.tried.clear(); sellerEntry.mob.body = {x: 0, z: 0}; alive.value = false;
  assert.match(desk.doorGone(buyer), /not about/, "dead");
});

const settings = demoSettingsOf("v9", "?sim=v9&real=1&hunger=1");
setBodySettings("v9", {...settings, actors: null});
Object.assign(ID.v9, NEAR_SWITCHES); ID.market.on = 1; ID.market.stores = 1;
const sim = createDemoSim("v9", SEED, undefined, settings);
Object.assign(ID.v9, NEAR_SWITCHES, {tabs: settings.tabs, tabHouse: settings.tabs, wantsHeld: settings.tabs});
sim.step(DEMO.years * sim.snapshot().daysPerYear);
const w = sim.world;
const townId = sim.snapshot().towns.filter(t => t.alive !== false && sim.people(t.id).some(p => listsOf(w, w.npcs[p.id]).length)).sort((a, b) => b.pop - a.pop)[RANK]?.id;
const head = await makeNearTown({seed: SEED, townId, sim, farming: true}), {rt} = head, shop = rt.shop;
const hoursOf = ticks => ticks * TICK_S / rt.g.ages.daySeconds * 24;
const sessions = new Map(), durations = [], ends = [];
let nearNotReached = 0, doorTicks = 0;
const endSession = (id, why) => { const s = sessions.get(id); if (s) { durations.push(hoursOf(s)); ends.push(why); } sessions.delete(id); };
const setOver = shop.over.set.bind(shop.over);
shop.over.set = (id, why) => { endSession(id, why); return setOver(id, why); };
const doorSellerOf = e => { const t = shop.target.get(e.person.id); return typeof t === "object" ? rt.avatars.entries.get(t.door) : undefined; };
/** Query. Whether this person is on a shop duty with a door target, and whether he stands beside the seller without being able to buy. @returns {{door: boolean, stuck: boolean}} */
const look = e => {
  const task = e.day && currentOf(e.day), seller = doorSellerOf(e);
  if (task?.duty !== "shop" || !seller?.mob?.body || !e.mob?.body || shop.over.has(e.person.id)) return {door: false, stuck: false};
  const dist = Math.hypot(seller.mob.body.x - e.mob.body.x, seller.mob.body.z - e.mob.body.z);
  const reached = keeperReached(rt.stalls.actorOf(seller), eyeOf(rt.stalls.actorOf(e).body));
  return {door: true, stuck: dist < DOOR_NEAR && (task.kind !== "work" || !reached)}; // still "go" beside the seller (the walk never ended: the shop never ran) or at work but out of his sight
};
await runNearDays(head, DAYS, {tick: TICK_S, marks: true, onTick: () => { for (const e of head.entries) { const {door, stuck} = look(e); if (!door) continue; doorTicks++; nearNotReached += stuck; sessions.set(e.person.id, (sessions.get(e.person.id) ?? 0) + 1); } }});
for (const [id, ticks] of sessions) durations.push(hoursOf(ticks)); // sessions still going at the end count by what they have lasted so far
durations.sort((a, b) => b - a);
console.log(`town ${townId}: ${doorTicks} door person-ticks, ${durations.length} sessions (${ends.length} ended), longest ${durations[0]?.toFixed(2)} h, near-not-reached ${hoursOf(nearNotReached).toFixed(2)} person-hours`);

const refusals = new Map(); // why a trip ended without a purchase, by the said line, numbers masked
for (const line of shop.said) { const why = line.match(/did not buy: (.*?) \(holds/)?.[1] ?? line.match(/(found they are not about|sold out of \w+)/)?.[1]; if (why) refusals.set(why.replace(/[\d.,]+/g, "#"), (refusals.get(why.replace(/[\d.,]+/g, "#")) ?? 0) + 1); }
console.log("ends by cause:", JSON.stringify(Object.fromEntries([...ends.map(w => w.replace(/[\d.,]+/g, "#")).reduce((m, w) => m.set(w, (m.get(w) ?? 0) + 1), new Map())])), "refusals by said line:", JSON.stringify([...refusals]));

await test("W2 a door buyer never stands beside his seller for hours", () => {
  assert.ok(durations.length > 0, "the rig has door sessions at all");
  assert.ok(durations[0] <= DOOR_SESSION_MAX_H, `longest door session ${durations[0].toFixed(2)} h over ${DOOR_SESSION_MAX_H} h`);
  assert.ok(hoursOf(nearNotReached) <= NEAR_NOT_REACHED_MAX_H, `${hoursOf(nearNotReached).toFixed(2)} person-hours within ${DOOR_NEAR} blocks of the seller, not reached`);
  assert.ok(ends.every(Boolean), "every ended session names its cause");
});

console.log(`${passed} passed`);
