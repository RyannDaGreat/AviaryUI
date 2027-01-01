// crate_outside (kernel10; main's ruling, NOT approved by the owner): the player puts goods into a villager household's crate (a gift from outside into the owner's store) and takes goods out (a theft from it), on a real v9 world with a strict ledger.
// CO1 put 3: the store gains 3, ledger event player_put, audit clean; CO2 take 2: the store loses 2, ledger event player_theft and a log row, audit clean; CO3 a take of more than the store holds throws and changes nothing; bad calls throw.
// Run: node tests/frontier_crate_outside.mjs
import assert from "node:assert/strict";
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";

Object.assign(ID.v9, {packs: 1}); ID.v9.ledger.on = 0;
const sim = iterations.v9.create("t-crate-outside"), w = sim.world, owner = w.living.find(p => p.alive && p.job >= 0);
startLedger(w, {strict: true, keepEvents: true});
const cmd = c => sim.command({kind: "crate_outside", owner: owner.id, good: "plank", qty: 1, into: true, ...c}), store = () => owner.hold[G.plank];
const before = store();
assert.deepEqual(cmd({qty: 3}), {units: (before + 3 * Q) / Q}); assert.equal(store(), before + 3 * Q);
assert.equal(endOfDay(w).length, 0); assert.ok(ledgerOf(w).byKind.get("player_put").n === 1, "CO1 the put is a named ledger move"); assert.equal(ledgerOf(w).violations.count, 0);
cmd({qty: 2, into: false}); assert.equal(store(), before + Q);
assert.ok(ledgerOf(w).byKind.get("player_theft").n === 1, "CO2 the taking is the ledger event player_theft"); assert.ok(w.events.some(e => e.kind === "player_theft"), "and a log row");
assert.equal(endOfDay(w).length, 0); assert.equal(ledgerOf(w).violations.count, 0);
assert.throws(() => cmd({qty: store() / Q + 1, into: false}), /holds less/); assert.equal(store(), before + Q, "CO3 nothing changed");
assert.throws(() => cmd({qty: 0}), /whole number/); assert.throws(() => cmd({good: "nothing"}), /unknown good/); assert.throws(() => cmd({into: 1}), /true or false/);
console.log("frontier_crate_outside: 3 ok");
process.exit(0);
