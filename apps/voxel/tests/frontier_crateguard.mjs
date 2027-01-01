// The crate guard (crateladder.js crateGuard) tells the pack desk about a work crate that ALREADY stands. Found on the page (acts21 rig, town 9, f1696b3a5): miner Agnes Smith put coal in the crate of her lot (a crate the town was built with) and the desk threw
// "frontier packs: a near item lost needs the place used or lost (-1 coal, person 1114, place undefined)": the guard returned before registering the crate, so actor.crateOf gave no place. Coal is the one item a pit worker puts in that the sim books (a near item).
// G1 a standing work crate and a standing house crate are registered with the desk (crateOf gives a place: the shared key for the work crate, "store" for the person's own house crate).
// G2 a work crate in the air is registered too, and the guard hands back the steps that make it (the old behaviour).
// Fails on the old code at G1 (crateOf undefined). Run: node tests/frontier_crateguard.mjs   (seconds)
import assert from "node:assert/strict";
import {ID, blocks} from "../src/game/blocks.js";
import {crateGuard} from "../src/game/frontier/world/crateladder.js";
import {PackDesk} from "../src/game/frontier/world/packdesk.js";

const WORK = {x: 4, y: 10, z: 4}, HOUSE = {x: 9, y: 10, z: 9}, PERSON = 7;
const keyOf = c => `${c.x},${c.y},${c.z}`;

/** Command. A pack desk of a stand-in runtime (no sim, packs on), and a stand-in world whose cells are the given blocks. */
const makeRt = standing => {
  const cells = new Map(standing.map(c => [keyOf(c), ID.crate]));
  const world = {getBlock: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0};
  const rt = {g: {world, ages: {daySeconds: 1}}, events: [], clock: 0, packsOn: true, sim: {command: () => ({})}};
  rt.packs = new PackDesk(rt);
  return rt;
};
const entry = {person: {id: PERSON, name: "Ada", home: {head: PERSON}}, town: {id: 1}};
const guard = rt => crateGuard({rt, e: entry, s: {}, chest: WORK, houseCrate: HOUSE, near: () => [], buyLogs: () => []});
assert.ok(blocks[ID.crate].container, "a crate is a container");

{ // G1
  const rt = makeRt([WORK, HOUSE]), actor = {inv: {}};
  assert.equal(guard(rt), null, "G1 both crates stand: no steps");
  assert.deepEqual(rt.packs.sharedCrates.has(keyOf(WORK)), true, "G1 the work crate is registered as a shared crate");
  assert.equal(rt.packs.houseCrates.get(keyOf(HOUSE))?.owner, PERSON, "G1 the house crate is his own store");
}
{ // G2
  const rt = makeRt([HOUSE]), steps = guard(rt);
  assert.ok(steps?.length, "G2 no crate at the work cell: the guard gives the steps that make it");
  assert.deepEqual(rt.packs.sharedCrates.has(keyOf(WORK)), true, "G2 the work crate is registered");
}
console.log("frontier_crateguard: ok");
