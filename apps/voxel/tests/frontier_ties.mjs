// The family and friends of a resident (src/game/frontier/world/ties.js): only what the sim holds, the v7 single closest tie worded as such, the v8 list.
// Run: node tests/frontier_ties.mjs     Exit code 1 on a failure.
import {tiesOf, friendsText} from "../src/game/frontier/world/ties.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const kin = {kin: {parents: [{id: 1, name: "Ann", alive: false}], spouse: [], children: [{id: 5, name: "Eve", alive: true}]}};

const v7 = tiesOf(kin, {mind: {friend: {id: 2, name: "Bo Fry", trust: 0.62}, ties: 4}});
check(v7.friends.length === 1 && v7.friends[0].friend && !v7.complete, "v7: one closest tie, a friend at trust 0.62, not the whole list");
check(friendsText(v7) === "Closest friend: Bo Fry (trust 0.62). The sim keeps only the closest of their 4 ties.", `v7 wording (${friendsText(v7)})`);
check(v7.kin.map(k => k.label).join() === "Parents,Children", "kin: parents and children listed, the empty partner left out");
check(tiesOf(kin, {mind: {friend: {id: 3, name: "Cy", trust: 0.1}, ties: 1}}).friends[0].friend === false, "a tie under the friend line is an acquaintance");
check(friendsText(tiesOf(undefined, {mind: {friend: null, ties: 0}})) === "No friends: they know nobody well yet.", "no tie: says so");
const v8 = tiesOf(kin, {identity: {loved: [{id: 3, name: "Cy", kind: "friend", weight: 0.3}, {id: 4, name: "Di", kind: "child", weight: 0.9}]}});
check(v8.complete && v8.friends.length === 1 && v8.friends[0].trust === 0.5, "v8: the list of friends from identity.loved, the child left to the kin");
console.log(failed ? `${failed} failed` : "frontier ties: ok");
process.exit(failed ? 1 : 0);
