// A shopper at his house crate whom the sim has not marked near_eat yet (packdesk.js mustWaitForMark: the sim would refuse his put) waits: the shopping stays in his pack, his card says what he waits for, the page says it once a day, the duty goes on and the next look puts the shopping in (kernel26).
// Before, ShopDesk.stow threw the refusal of the put ("shopper Yara Smith could not put 3 wood in the house crate: waits to be counted in before he stores oak_log", stallbuy.js:624 @8ad2af60d) and the trip died; frontier_woodcrate and frontier_tradecrates (FARMING=1) died there.
// A fast unit test over a stub body: the stub's put refuses exactly as actor.js carry does (mustWait). Other refusals of a put still throw.
// W1 unmarked: no throw, no put, still carrying, card note and said line; W2 once a day; W3 marked: the put goes through, note gone, trip done; W4 another refusal (no room) still throws.
// Run: node tests/frontier_stowwait.mjs
import assert from "node:assert/strict";
import {ID as BLOCK} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {ShopDesk} from "../src/game/frontier/world/stallbuy.js";
import {GOOD_ITEM} from "../src/game/frontier/world/goods.js";

const CELL = {x: 5, y: 40, z: 5}, UNITS = 3, PERSON = 7, NAME = "Yara Smith";
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("ok", name); };

/** A shop desk over stubs: one shopper at an empty crate who carries UNITS wood; `state.marked` says whether the sim counted him in, `state.refuse` another reason the put fails. */
function scene() {
  const state = {marked: false, refuse: null, puts: [], day: 1}, notes = new Map();
  const actor = {
    name: NAME, job: null, touchProblem: () => null, getBlock: () => BLOCK.crate,
    mustWait: () => !state.marked,
    put(cell, item, n) {
      if (state.refuse) return {ok: false, why: state.refuse};
      if (!state.marked) return {ok: false, why: `waits to be counted in before he stores ${item}`}; // actor.js carry
      state.puts.push({cell, item, n}); return {ok: true};
    },
  };
  const rt = {stalls: {actorOf: () => actor}, packs: {registerHouseCrate() {}, told: () => UNITS}, avatars: {notes}, g: {crateSlots: () => Array(27).fill(null)}, state: {snap: {get day() { return state.day; }}}};
  const desk = new ShopDesk(rt), e = {person: {id: PERSON, name: NAME, home: {head: PERSON}}, places: {}};
  desk.stowCells = () => ({food: CELL, tool: CELL});
  desk.carrying.set(PERSON, [{good: "wood", units: UNITS}]);
  desk.errands.set(PERSON, {state: "carrying"});
  return {state, notes, desk, e};
}

await test("W1: not counted in yet: no throw, nothing put, still carrying, the card and the page say what he waits for", async () => {
  const {state, notes, desk, e} = scene();
  await desk.stow(e);
  assert.deepEqual(state.puts, []); assert.ok(desk.carrying.has(PERSON), "the shopping is still to be put away");
  assert.match(notes.get(PERSON), /waits to be counted in/); assert.match(desk.said.at(-1), new RegExp(`${NAME}.*waits to be counted in`));
});

await test("W2: the page says it once a day", async () => {
  const {state, desk, e} = scene();
  await desk.stow(e); await desk.stow(e); assert.equal(desk.said.length, 1);
  state.day = 2; await desk.stow(e); assert.equal(desk.said.length, 2);
});

await test("W3: counted in: the put goes through, the note goes, the trip is done", async () => {
  const {state, notes, desk, e} = scene();
  await desk.stow(e); state.marked = true; await desk.stow(e);
  assert.deepEqual(state.puts, [{cell: CELL, item: GOOD_ITEM.wood, n: UNITS}]);
  assert.equal(notes.has(PERSON), false); assert.equal(desk.carrying.has(PERSON), false); assert.equal(desk.errands.get(PERSON).state, "done");
});

await test("W4: another refusal of the put is still thrown, loudly", async () => {
  const {state, desk, e} = scene();
  state.marked = true; state.refuse = "no room to put oak_log";
  await assert.rejects(() => desk.stow(e), /could not put 3 wood in the house crate: no room to put oak_log/);
});

console.log(passed + " ok");
