// Bar PD1 (need19, not approved by the owner). Purse drift: "shopsync: the pack's coin is not what the sim holds for the purse" (person 734 pack 62, sim 44; person 793 pack 25, sim 15).
// CAUSE (rig4 ring, frontier-5 town 1): a baker's shop trip drew his purse into his pack (shop_open, answered 2 s later), and in that window the stall desk's update() opened HIS stall (stall_open): the stall's coin (18) went into the same pack,
// and putCoinBack took pack coin = purse + stall coin: 62 against the sim's 44. stallbuy.js marked the purse out only AFTER the shop_open answer, and update() had no purse check at all.
// PD1 update() opens no stall on a person whose purse is out (`shop.purse`), and opens it when the purse is back (control).
// PD2 openStall on a person whose purse is out throws, naming the person (the invariant: the next ordering bug says itself), before any sim command.
// Setup (said so): the stall desk's own update() and openStall on made-up entries; rt.stalls.alive and rt.sim.command are replaced for the test (restored after); no sim is stepped.
// Run: node tests/frontier_purseopen.mjs
import assert from "node:assert/strict";
import {makeNearTown} from "../src/game/frontier/match/neartown.js";
import {STALL_DOING} from "../src/game/frontier/world/stallsale.js";

const SEED = "frontier-6", TOWN = 2, KEEPER_ID = 987654 /* a made-up person id */;
const head = await makeNearTown({seed: SEED, townId: TOWN}), {rt} = head, stalls = rt.stalls, shop = rt.shop;
const keeper = {person: {id: KEEPER_ID, name: "Test Keeper", job: "baker", forSale: {good: "bread", units: 3}}, town: {id: TOWN}, mob: {doing: STALL_DOING, body: {x: 0, y: 0, z: 0, h: 1}}};
const commands = [], entries0 = rt.avatars.entries, alive0 = stalls.alive, command0 = rt.sim.command, open0 = stalls.openStall;
rt.avatars.entries = new Map([[KEEPER_ID, keeper]]); stalls.alive = () => true; rt.sim.command = cmd => { commands.push(cmd.kind); return Promise.reject(new Error("the test asked the sim for " + cmd.kind)); };
const opened = []; stalls.openStall = async e => { opened.push(e.person.id); };
try {
  shop.purse.add(KEEPER_ID);
  await Promise.all(stalls.update());
  assert.deepEqual(opened, [], "PD1: no stall opens on a person whose purse is out");
  shop.purse.delete(KEEPER_ID);
  await Promise.all(stalls.update());
  assert.deepEqual(opened, [KEEPER_ID], "PD1 control: the stall opens when the purse is back");
  stalls.openStall = open0; shop.purse.add(KEEPER_ID);
  await assert.rejects(() => stalls.openStall(keeper), new RegExp(`${KEEPER_ID}.*purse`), "PD2: openStall on a purse person throws, naming him");
  assert.deepEqual(commands, [], "PD2: it threw before any sim command");
} finally { rt.avatars.entries = entries0; stalls.alive = alive0; rt.sim.command = command0; stalls.openStall = open0; shop.purse.delete(KEEPER_ID); }
console.log("ok frontier_purseopen");
