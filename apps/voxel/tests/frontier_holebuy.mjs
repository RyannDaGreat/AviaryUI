// The hole purchase ruling (market28, switch mendUpkeep; every number invented, not approved by the owner): holebuy.js helpers, the capped errand bid (stallbuy.js linesFor/takeFor) and the hole line (mendrun.js holeLine) against a fake desk.
// Fails on old code: an errand paid any price (linesFor gave bid Infinity), holebuy.js and holeLine did not exist.
// Run: node tests/frontier_holebuy.mjs
import assert from "node:assert/strict";
import {holeValue, holeBid, foodReserve, buyOffer, hoursOf, holeWords, DEAL_SECONDS} from "../src/game/frontier/world/holebuy.js";
import {linesFor, takeFor} from "../src/game/frontier/world/stallbuy.js";
import {MendErrands} from "../src/game/frontier/world/mendrun.js";
import {ID} from "../src/game/frontier/v9/data.js";

// helpers
assert.equal(hoursOf(30, 720), 1);
assert.ok(Math.abs(holeValue(0.5, 0.1, 2) - 0.8) < 1e-9);
assert.ok(holeValue(0.1, 0.3, 2) < 0, "the trip costs more hours than the hand work: v <= 0, by hand");
assert.equal(holeValue(0.5, 0.1, 0), 0, "no pay: nothing saved");
assert.equal(holeBid(3, 2, 1.5), 0.5, "the food reserve caps the bid");
assert.equal(holeBid(3, 1, 1.5), 0, "no spending into the food reserve");
assert.equal(foodReserve(4, 0.5), 6);
assert.equal(buyOffer([{ask: 3, bid: 2}]), null);
assert.equal(buyOffer([{ask: 3, bid: 2}, {ask: 1, bid: 2}]).ask, 1);

// the errand price: a hole line is capped at its bid, an errand without one pays any price (the other errands are unchanged)
const person = {};
assert.deepEqual(linesFor(person, "stone", {good: "stone", units: 1}), [{units: 1, bid: Infinity}]);
const capped = linesFor(person, "stone", {good: "stone", units: 1, bid: 2});
assert.deepEqual(capped, [{units: 1, bid: 2}]);
assert.ok("why" in takeFor(capped, 3, 10, false, "stone"), "a seller asking 3 for a block worth 2 to him is refused (old code: bought at any price)");
assert.ok("qty" in takeFor(capped, 1.5, 10, false, "stone"), "an ask under the bid is bought");

// the hole line against a fake desk: one stall of stone at 0.6 whose keeper stands 10 blocks away, an hour is 30 game seconds
const DAY_SECONDS = 720, ASK = 0.6, keeper = {mob: {body: {x: 10, z: 0}}};
const desk = {stallsIn: () => [{id: 9, good: "stone", ask: ASK, stock: 4}]};
const rt = {g: {ages: {daySeconds: DAY_SECONDS}}, shop: desk, state: {snap: {day: 1}}, avatars: {entries: new Map([[9, keeper]])}, mender: {householdOf: () => [{}, {}]}};
const mends = new MendErrands({rt});
const buyer = (coin, payHour) => ({person: {id: 1, income: {coin}, payHour}, town: {id: 0}, mob: {body: {x: 0, z: 0}}});
const line = (e, handSeconds) => mends.holeLine({}, e, "stone", 1, handSeconds);
ID.v9.mendUpkeep = 0;
assert.equal(line(buyer(50, 2), 60), null, "switch off: no hole line");
ID.v9.mendUpkeep = 1;
const rich = line(buyer(50, 2), 120); // 120 s by hand = 4 h; trip = 20 blocks / 4.4 + DEAL_SECONDS s
assert.ok(rich.buy && rich.v > 0 && rich.bid >= ASK, "hand work of 4 hours at 2 coin an hour is worth a 0.6 purchase: buys first");
assert.match(rich.words, /^H wants stone, would pay up to .*: v .* = \(4 h by hand - /, "the H tag prints v and its parts");
const quick = line(buyer(50, 2), 5); // 5 s by hand: the trip costs more
assert.ok(!quick.buy && quick.v < 0 && quick.bid === 0, "making it by hand costs fewer hours: no buy");
const poor = line(buyer(0.5, 2), 120);
assert.ok(!poor.buy && poor.bid <= 0.5, "his coin above the food reserve caps the bid below the ask: no buy");
const nopay = line(buyer(50, 0), 120);
assert.ok(!nopay.buy && nopay.v === 0, "no known pay: v 0: by hand");
const cannot = line(buyer(50, 2), null);
assert.ok(cannot.v === null && Number.isFinite(cannot.bid), "no hand way: v unknown, but the bid is still finite (coin less reserve)");
assert.equal(mends.holes.length, 5, "every hole line is logged with its words");
assert.ok(mends.holes.every(h => h.words.startsWith("H wants stone")), "every hole line is tagged H");
console.log(`frontier_holebuy: all checks pass (DEAL_SECONDS ${DEAL_SECONDS}, ${holeWords.name})`);
