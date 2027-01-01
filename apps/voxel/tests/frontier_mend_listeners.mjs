// Who is told of a hole, and whose reason the house card gives (mendrun.js tellTargets, waitedFor). Pure functions, runs in a second.
// A child of the household who saw a hole must walk to a member who can mend (the same walked, spoken tell an outside witness does); the card names the adult who is waited for, never the child.
// Run: node tests/frontier_mend_listeners.mjs
import assert from "node:assert/strict";
import {tellTargets, waitedFor} from "../src/game/frontier/world/mendrun.js";

const person = (id, able, reachable = true) => ({id, able, reachable});
const ids = list => list.map(p => p.id);
const family = [person(1, false), person(2, false), person(3, true), person(4, true, false)];

assert.deepEqual(ids(tellTargets(family, {id: 1, member: true, able: false})), [3], "a child of the house tells only a member who can mend, and one who is about (not 4, indoors)");
assert.deepEqual(ids(tellTargets(family, {id: 3, member: true, able: true})), [1, 2], "an adult of the house who saw it tells anyone about (he mends it himself: the caller learns at once)");
assert.deepEqual(ids(tellTargets(family, {id: 9, member: false, able: false})), [1, 2, 3], "an outside witness tells anyone about, whatever the age");
assert.deepEqual(ids(tellTargets([person(1, false), person(2, false)], {id: 1, member: true, able: false})), [], "no member who can mend is about: nobody to walk to (the caller waits at the door)");

const at = (id, x, able) => ({id, x, z: 0, able, knows: true});
assert.equal(waitedFor([at(1, 1, false), at(2, 9, true)], {x: 0, z: 0}).id, 2, "the card names the adult at work, not the nearer child");
assert.equal(waitedFor([at(1, 1, true), at(2, 9, true)], {x: 0, z: 0}).id, 1, "two who can mend: the nearer");
assert.equal(waitedFor([{...at(1, 1, true), knows: false}], {x: 0, z: 0}), null, "nobody knows: nobody is waited for");
console.log("frontier_mend_listeners: all checks pass");
