// Hailing a passing shuttle (space/hail.js): the nearest shuttle in range is found, its card reads, its trade window sells fuel and buys the worlds' goods at the price table's prices.
// Run: node tests/hail.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {nearestShip, cardOf, tradeOffers, HAIL_RANGE} from "../src/game/space/hail.js";
import {trafficAt} from "../src/game/space/traffic.js";
import {valueOf} from "../src/game/shops/value.js";
import {ID} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";

const ok = name => console.log("ok  ", name);

// the lanes of the home world: a ship that is in the sky is found from a place beside it, and not from one far away
const ships = trafficAt(1000, 0, 0, "home");
assert.ok(ships.length > 0, "the sky has ships");
const s = ships[0];
const beside = [s.x + 100, s.y, s.z];
const found = nearestShip(ships, beside);
assert.equal(found.ship, s);
assert.ok(Math.abs(found.distance - 100) < 1e-6);
assert.equal(nearestShip(ships, [s.x + HAIL_RANGE + 1, s.y, s.z + 1e6]), null, "nothing far away");
assert.equal(nearestShip([], [0, 0, 0]), null);
ok("nearestShip finds a shuttle in range and none out of it");

// the card: a title, two lines; the same ship says the same, the compass follows the heading
const card = cardOf(s);
assert.equal(card.lines.length, 2);
assert.deepEqual(cardOf(s), card);
assert.match(cardOf({lane: "0,0,0", yaw: 0}).lines[1], /Flying north/);
assert.match(cardOf({lane: "0,0,0", yaw: Math.PI / 2}).lines[1], /Flying west/);
assert.match(cardOf({lane: "0,0,0", yaw: -Math.PI / 2}).lines[1], /Flying east/);
assert.match(cardOf({lane: "0,0,0", yaw: Math.PI}).lines[1], /Flying south/);
ok("cardOf names the heading");

// the offers: fuel and cells for coins, every good a real item at the table's price
const offers = tradeOffers();
assert.ok(offers.some(o => o.get[0] === "fuel_can" && o.give[0] === "gnome_coin"));
assert.ok(offers.some(o => o.get[0] === "power_cell"));
assert.ok(offers.some(o => o.give[0] === "regolith" && o.get[0] === "gnome_coin"), "it buys the Moon's regolith");
for (const o of offers) for (const [item, n] of [o.give, o.get]) { assert.ok(ITEM[item] !== undefined || ID[item] !== undefined, `item ${item} exists`); assert.ok(n >= 1); }
const fuel = offers.find(o => o.get[0] === "fuel_can");
assert.ok(fuel.give[1] >= valueOf("fuel_can"), "fuel is not sold under its value");
ok("tradeOffers sells fuel and cells, buys what the other worlds give");
