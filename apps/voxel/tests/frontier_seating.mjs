// Stable seating (frontier/world/seating.js, schedule.js placesOf for the farmer's field): nobody who still holds his place is moved when another person joins or leaves; the old rankSlot moved everyone above.
// Run: node tests/frontier_seating.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import {seatPeople, turnAt, holdersAt} from "../src/game/frontier/world/seating.js";
import {rankSlot} from "../src/game/frontier/world/schedule.js";

const ids = [3, 5, 8, 11, 12, 20], FIELDS = 2;
const first = seatPeople(new Map(), ids, FIELDS);
assert.deepEqual([...first], [[3, 0], [5, 1], [8, 0], [11, 1], [12, 0], [20, 1]], "no memory: the spread of the id order (the same as the rank rule gave)");
assert.deepEqual(ids.map(id => rankSlot(ids.map(i => ({id: i})), {id}, FIELDS).at), ids.map(id => first.get(id)), "first time: equal to rankSlot");
// the property: the lowest id leaves; no other farmer moves (rankSlot moved every one of them)
const without = ids.filter(id => id !== 3), after = seatPeople(first, without, FIELDS);
for (const id of without) assert.equal(after.get(id), first.get(id), `farmer ${id} keeps his field when the lowest id leaves`);
const moved = without.filter(id => rankSlot(without.map(i => ({id: i})), {id}, FIELDS).at !== first.get(id));
assert.equal(moved.length, without.length, "the old rank rule moved all 5 of them (this is the bug)");
// a newcomer (lowest id: the old rule moved everybody) takes the field with fewer holders and moves nobody
const grown = seatPeople(after, [1, ...without], FIELDS);
assert.equal(grown.get(1), 0, "field 0 lost a farmer: the newcomer takes it");
for (const id of without) assert.equal(grown.get(id), first.get(id), "nobody else moves when a newcomer arrives");
assert.equal(holdersAt(grown, 0) + holdersAt(grown, 1), 6);
// a field whose farmer left is taken by the next newcomer first, even with a lower index elsewhere
const lopsided = seatPeople(new Map([[1, 0], [2, 0], [3, 0]]), [1, 2, 3, 9], 3);
assert.equal(lopsided.get(9), 1, "the empty field with the lowest index");
// places that are gone: the holder is a newcomer again
assert.equal(seatPeople(new Map([[7, 5]]), [7], 2).get(7), 0, "a seat for a place that no longer exists is not kept");
assert.deepEqual([...seatPeople(new Map(), [1, 2], 0)], [], "no places: no seats");
assert.equal(turnAt(grown, 12), [...grown].filter(([id, at]) => at === grown.get(12) && id < 12).length, "turn = order by id among the holders");
// the town side: placesOf puts a farmer on the field he holds (workLot) whatever the ids around him do; Avatars.farmSeats keeps the Map while the town goes far and near again.
import "../src/game/summon/register.js";
import {placesOf} from "../src/game/frontier/world/schedule.js";
import {Avatars} from "../src/game/frontier/world/life.js";
const lot = (x0, z0) => ({kind: "workplace:farmer", x0, z0, x1: x0 + 8, z1: z0 + 8, face: "s"}), town = {id: 0, cx: 0, cz: 0, lots: [lot(20, 0), lot(40, 0), {kind: "house", x0: -9, z0: 0, x1: -3, z1: 6, face: "e"}]};
const folk = n => Array.from({length: n}, (_, i) => ({id: 10 + 3 * i, job: "farmer", age: 30, home: 0}));
const avatars = Object.create(Avatars.prototype);
avatars.seated = new Map(); avatars.rt = {state: {people: {0: folk(4)}}};
const lotOf = (people, seats, p) => placesOf(town, p, people, new Map(), null, seats).workLot;
const before = new Map(folk(4).map(p => [p.id, lotOf(folk(4), avatars.farmSeats(town), p)]));
avatars.rt.state.people[0] = folk(4).slice(1); // the lowest id (10) dies
const seats2 = avatars.farmSeats(town);
for (const p of folk(4).slice(1)) assert.equal(lotOf(avatars.rt.state.people[0], seats2, p), before.get(p.id), `farmer ${p.id} works the same field after the lowest id left`);
const oldRule = folk(4).slice(1).filter(p => placesOf(town, p, avatars.rt.state.people[0]).workLot !== before.get(p.id)).length;
assert.ok(oldRule > 0, `without seats the rank rule moves ${oldRule} of them`);
assert.deepEqual([...avatars.farmSeats(town)], [...seats2], "the town far and near again (same Avatars): the same seats");
console.log("ok  stable seating: removing the lowest id moves nobody (rankSlot moved all 5), a newcomer fills the emptier field, first time = rank spread");
