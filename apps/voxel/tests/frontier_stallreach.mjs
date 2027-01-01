// The one test of a deal at a stall (actor/stall.js keeperReachWhy; the player's buy and sell and the villager's shop all ask it): the keeper's own counter column does not block the deal's sight, any OTHER block does,
// and says so in words; a buyer who cannot reach the keeper ends the trip with that reason after BLOCK_WAIT game seconds (no silent wait).
import assert from "node:assert/strict";
import {keeperReachWhy, keeperReached, counterCells} from "../src/game/actor/stall.js";
import {BLOCK_WAIT} from "../src/game/frontier/world/day/run.js";
import {ShopDesk} from "../src/game/frontier/world/stallbuy.js";

const COUNTER = 1239, DAY_SECONDS = 720; // block 1239 is Oak Counter (solid)

// 1. the words and the counter column (stand-in world: keeper feet y 41 at 5.5,2.5; his counter at cell 5,3; the buyer's eye at y 42)
const keeper = {name: "Tomas Stone", body: {x: 5.5, y: 41, z: 2.5, h: 1.8}}, EYE = [5.5, 42, 4.5], counter = counterCells([5.5, 3.5], keeper.body);
assert.deepEqual(counter, [{x: 5, y: 41, z: 3}, {x: 5, y: 42, z: 3}], "the counter column: the cells the keeper's body fills (feet y 41 to head y 42.6)");
keeper.getBlock = (x, y, z) => (x === 5 && z === 3 && y >= 41 && y <= 42 ? COUNTER : 0); // the counter (a 2 high column: both sight lines cross it)
assert.equal(keeperReachWhy(keeper, EYE), "a block is in the way of Tomas Stone", "without the exception the counter cuts both lines");
assert.equal(keeperReachWhy(keeper, EYE, counter), null, "over his own counter he is reached");
assert.ok(keeperReached(keeper, EYE, counter));
keeper.getBlock = (x, y, z) => ((x === 5 && z === 3) || (x === 5 && z === 4) ? COUNTER : 0); // a second block, not the counter, between them (cell 5,4)
assert.equal(keeperReachWhy(keeper, [5.5, 42, 4.9], counter), "a block is in the way of Tomas Stone", "any OTHER block still refuses the deal, with the words");
assert.equal(keeperReachWhy(keeper, [5.5, 42, 9.5], counter), "too far from Tomas Stone");

// 2. no silent wait (stand-in runtime)
const notes = new Map(), rt = {clock: 10, g: {ages: {daySeconds: DAY_SECONDS}}, avatars: {notes, entries: new Map([[7, {person: {name: "Mara"}}]])}, stalls: {actorOf: e => ({name: e.person.name})}, state: {snap: {day: 10}}};
const desk = new ShopDesk(rt);
desk.waitUnreached(7, "a block is in the way of Tomas Stone");
assert.equal(notes.get(7), "waits at the stall: a block is in the way of Tomas Stone", "the card says why at once");
assert.equal(desk.over.has(7), false, "not over before BLOCK_WAIT");
rt.clock += (BLOCK_WAIT + 1) / DAY_SECONDS;
desk.waitUnreached(7, "a block is in the way of Tomas Stone");
assert.equal(desk.over.get(7), "a block is in the way of Tomas Stone", "over after BLOCK_WAIT, with the reason");
assert.equal(notes.has(7), false, "the card note goes with the trip");
assert.match(desk.said.at(-1), /could not: a block is in the way of Tomas Stone/);
console.log("frontier_stallreach ok");
