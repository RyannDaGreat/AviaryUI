// A door buyer never waits silently (T34-8 step 2C). Unit, fake desk.
// D1 he stands out of reach of his seller: the card says why at once, and after BLOCK_WAIT the trip ends with that reason (old: shop() returned in silence for ever while "still walking up").
// D2 his seller is on a shop task of his own (ShopDesk.busy holds him for the rest of the frame's loop) but holds no drawn purse: the buyer is served, a door stall opens (old: "wait a frame" every frame, never served).
// D3 a seller whose pack holds his drawn purse (desk.purse): the buyer waits, nothing opens (the guard the old busy check stood for).
import assert from "node:assert/strict";
import {ShopDesk} from "../src/game/frontier/world/stallbuy.js";
import {BLOCK_WAIT} from "../src/game/frontier/world/day/run.js";

const DAY_S = 1200, SELLER = 2, BUYER = 1;
const flat = {getBlock: (x, y, z) => (y < 1 ? 1 : 0)};
const actorAt = (name, x, z) => ({name, body: {x, y: 1, z, h: 1.8, w: 0.6}, getBlock: flat.getBlock, inv: {}});
function scene(buyerX) {
  const sellerEntry = {person: {id: SELLER, name: "Ida Yarrow"}, mob: {body: {x: 0.5, z: 0.5}, doing: "walks"}}, buyerEntry = {person: {id: BUYER, name: "Cyril Wright"}, mob: {body: {x: buyerX, z: 0.5}}};
  const actors = new Map([[sellerEntry, actorAt("Ida Yarrow", 0.5, 0.5)], [buyerEntry, actorAt("Cyril Wright", buyerX, 0.5)]]), opened = [];
  const rt = {clock: 0.25, g: {ages: {daySeconds: DAY_S}}, state: {snap: {day: 3}}, avatars: {entries: new Map([[SELLER, sellerEntry], [BUYER, buyerEntry]]), notes: new Map()},
    stalls: {busy: new Set(), open: new Map(), alive: () => true, actorOf: e => actors.get(e), run: async () => { opened.push("open"); }}};
  const desk = new ShopDesk(rt); desk.target.set(BUYER, {door: SELLER, good: "plank"});
  return {rt, desk, buyerEntry, opened};
}

{ // D1
  const {rt, desk, buyerEntry} = scene(20.5);
  await desk.shop(buyerEntry);
  assert.match(rt.avatars.notes.get(BUYER) ?? "", /waits at the seller's door: too far from Ida Yarrow/, "the reason is on his card at once");
  assert.ok(!desk.over.has(BUYER), "not over before BLOCK_WAIT");
  rt.clock += (BLOCK_WAIT + 1) / DAY_S;
  await desk.shop(buyerEntry);
  assert.match(desk.over.get(BUYER), /too far from Ida Yarrow/, "the trip ends with that reason");
  assert.match(desk.said.at(-1), /Cyril Wright went to buy at the seller's door and could not: too far from Ida Yarrow/);
  console.log("ok D1 a door buyer out of reach says why and ends with the reason");
}
{ // D2
  const {desk, buyerEntry, opened} = scene(2.5);
  desk.busy.add(SELLER); // the seller's own shop job is in the air (a seller earlier in the same frame's loop)
  await desk.shop(buyerEntry);
  assert.deepEqual(opened, ["open"], "the door stall opened for the buyer although the seller is on a shop task");
  console.log("ok D2 a seller on his own shop task is served at his door");
}
{ // D3
  const {desk, buyerEntry, opened} = scene(2.5);
  desk.purse?.add(SELLER);
  await desk.shop(buyerEntry);
  assert.deepEqual(opened, [], "his purse is in his pack: nothing opens");
  console.log("ok D3 a seller whose pack holds his drawn purse is not opened on");
}
console.log("frontier_doorsilent ok");
