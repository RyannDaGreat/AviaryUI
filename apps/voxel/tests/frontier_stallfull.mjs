// A stall that opens on a full pack (market14; Dunfell day 6, a baker whose draw had filled his pack with 2304 wheat): stall_open hands the goods and coin over, none fits, openStall sends them all back (stall_close),
// and the sim then has NO stall (v9/stallsync.js closeStall removes an empty stall). The desk kept a record of an open stall anyway, so the next close of it died: "no such stall is open".
// F0 the pure rule (everythingReturned). F1 a keeper with a full pack: openStall says false, no record, the words say why, exactly one stall_close went to the sim. F2 control: an empty pack opens the stall, with a record.
// Run: node tests/frontier_stallfull.mjs   (seconds; fake sim answers, real Inventory and StallDesk)
import assert from "node:assert/strict";
import {ITEM} from "../src/game/items.js";
import "../src/game/summon/register.js";
import {Inventory} from "../src/game/inventory.js";
import {StallDesk, everythingReturned} from "../src/game/frontier/world/stallsale.js";

const OPENED = {units: 1803, coin: 236, ask: 1}, FULL_PACK_WHEAT = 36 * 64 /* 36 slots of a 64 stack: the pack of a villager (packs.js) */;
let passed = 0;
const test = (name, fn) => Promise.resolve(fn()).then(() => { passed++; console.log("ok", name); });

/** A desk on a fake runtime: the sim answers stall_open with OPENED and records every command; the keeper's pack is `inv`. */
function scene(inv) {
  const sent = [], actor = {inv, name: "Otto", body: {x: 0, y: 0, z: 0}}, entry = {person: {id: 7, job: "baker", name: "Otto"}, town: {id: 4}, mob: {body: actor.body}};
  const rt = {sim: {command: async cmd => { sent.push(cmd); return cmd.kind === "stall_open" ? OPENED : {}; }}, actors: {actorOfPerson: () => actor, byPerson: new Map([[7, actor]])}, avatars: {entries: new Map([[7, entry]])}};
  return {desk: new StallDesk(rt), entry, sent};
}

await test("F0 the pure rule", () => {
  assert.equal(everythingReturned({units: 1803, coin: 236}, {units: 0, coin: 0}), true);
  assert.equal(everythingReturned({units: 1803, coin: 236}, {units: 1500, coin: 236}), false);
  assert.equal(everythingReturned({units: 0, coin: 0}, {units: 0, coin: 0}), false);
});

await test("F1 a full pack: the stall does not open, the desk keeps no record, the sim got everything back once", async () => {
  const inv = new Inventory(); inv.add(ITEM.wheat, FULL_PACK_WHEAT);
  const {desk, entry, sent} = scene(inv), opened = await desk.openStall(entry, "grain");
  assert.equal(opened, false, "no stall opened");
  assert.equal(desk.open.size, 0, "no record of a stall the sim does not have");
  assert.match(desk.stale.at(-1), /no room in the pack for the grain/);
  assert.deepEqual(sent.map(c => c.kind), ["stall_open", "stall_close"], "the goods and the coin went back");
  assert.deepEqual([sent[1].units, sent[1].coin], [OPENED.units, OPENED.coin]);
});

await test("F2 control: an empty pack opens the stall, with a record of what it holds", async () => {
  const {desk, entry, sent} = scene(new Inventory()), opened = await desk.openStall(entry, "grain");
  assert.equal(opened, true);
  assert.deepEqual(desk.open.get(7).from, {units: OPENED.units, coin: OPENED.coin});
  assert.deepEqual(sent.map(c => c.kind), ["stall_open"], "nothing came back");
});
console.log(`${passed} passed`);
