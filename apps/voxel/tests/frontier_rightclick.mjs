// The right click on a resident of the Frontier (runtime.js talk): on a sim with stalls (v9) it opens the person menu (game event "frontier-person" with the person id; ui/App.svelte opens FrontierPerson, which offers Buy and Sell food);
// on an old sim (v3 to v8) it opens the card of the left click (story.pick) and the event does not fire. The click path is run on the real FrontierRuntime methods with stand-in fields (no browser).
// Run: node tests/frontier_rightclick.mjs
import assert from "node:assert/strict";
import {FrontierRuntime} from "../src/game/frontier/world/runtime.js";

const PERSON = 42;
/** Query. A stand-in runtime for the real talk(): a ready sim with (or without) stalls; records the events emitted and the cards picked. @param {boolean} stallsOn */
function standIn(stallsOn) {
  const emitted = [], picked = [], rt = Object.create(FrontierRuntime.prototype);
  Object.defineProperty(rt, "stallsOn", {value: stallsOn});
  Object.assign(rt, {state: {snap: {}}, armedTool: () => undefined, wayfarers: {cardOf: () => null}, roadcrews: {cardOf: () => null}, sitecrews: {cardOf: () => null}, story: {pick: mob => { picked.push(mob.frontier.id); return true; }}, g: {emit: (name, data) => emitted.push([name, data]), say() {}}});
  return {rt, emitted, picked};
}
const mob = {frontier: {id: PERSON}};

{
  const {rt, emitted, picked} = standIn(true);
  assert.equal(rt.talk(mob), true, "the click is ours");
  assert.deepEqual(emitted, [["frontier-person", {id: PERSON, mob}]], "v9: the person menu event fires with the person id");
  assert.deepEqual(picked, [], "v9: the plain card is not picked");
  console.log("ok right click on v9 opens the person menu");
}
{
  const {rt, emitted, picked} = standIn(false);
  assert.equal(rt.talk(mob), true);
  assert.deepEqual(emitted, [], "old sim: no menu event");
  assert.deepEqual(picked, [PERSON], "old sim: the card of the left click");
  console.log("ok right click on an old sim keeps the card");
}
console.log("2 passed");
