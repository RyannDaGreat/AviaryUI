// ovenRent step 1 (bread2): the toll of an oven firing is worked out from the books (ovenToll), the books come from the sim query oven_books (ovenbooks.js), the switch ovenRent is off by default.
// Run: node tests/frontier_oventoll.mjs  (pure: a second). The old code has neither the helper nor the switch: the first assert fails on the switch (ID.v9.ovenRent is undefined there).
import assert from "node:assert/strict";
import {ID, J} from "../src/game/frontier/v9/data.js";
import {ovenToll, ovenWorth} from "../src/game/frontier/world/homekiln.js";
import {realized, ovenBooks, ovenHour} from "../src/game/frontier/v9/ovenbooks.js";

assert.equal(ID.v9.ovenRent, 0, "the switch ovenRent exists and is off by default");
const base = {logs: 3, woodPrice: 2, hours: 3, payHour: 1, wheatPrice: 1.5};
assert.deepEqual(ovenToll({...base, loaves: 10, firingLoaves: 10}).wheat, 6, "a lone owner pays the whole firing: 9 coin at 1.5 a wheat");
assert.equal(ovenToll({...base, loaves: 3, firingLoaves: 12}).wheat, 2, "a quarter of the firing, 1.5 wheat, whole items rounded up");
assert.equal(ovenToll({...base, loaves: 9, firingLoaves: 12}).wheat + ovenToll({...base, loaves: 3, firingLoaves: 12}).wheat >= 6, true, "the owners together pay at least the firing");
assert.ok(ovenToll({...base, loaves: 3, firingLoaves: 3}).wheat > ovenToll({...base, loaves: 3, firingLoaves: 30}).wheat, "a fuller firing is cheaper a loaf");
assert.ok(ovenToll({...base, woodPrice: 4, loaves: 3, firingLoaves: 3}).wheat > ovenToll({...base, loaves: 3, firingLoaves: 3}).wheat, "dearer wood makes a dearer toll: it is the books, not a number");
assert.throws(() => ovenToll({...base, wheatPrice: 0, loaves: 1, firingLoaves: 1}), /wheat price is 0/, "no wheat price: loud");
assert.throws(() => ovenToll({...base, loaves: 5, firingLoaves: 4}), /5 loaves of 4/, "more loaves than the firing holds: loud");

ID.v9.realPay = 0;
assert.deepEqual(realized({mk: {units: [200], value: [6]}}, 0), {price: 3, basis: "realized: 6 coin for 2 units sold so far"});
assert.equal(realized({mk: {units: [0], value: [0]}}, 0), null, "nothing sold yet: no realized price (the caller says so and lists the price)");
assert.throws(() => ovenBooks({npcs: {7: {alive: false, town: 0}}}, {kind: "oven_books", baker: 7}), /not alive/);
const town = {price: Array.from({length: 40}, () => 2)}, negative = {job: J.baker, bp: Array.from({length: 40}, () => -9)}, rich = {job: J.baker, bp: Array.from({length: 40}, () => 800)};
assert.ok(ovenHour(negative, town, 8).payHour > 0, "a baker whose pay belief is negative is worth a day's meals an hour: never a negative toll");
assert.equal(ovenHour(rich, town, 8).payHour, 100, "a baker whose pay belief is above the meals: his belief over the hours of the day");
console.log("ok oven toll from the books");
