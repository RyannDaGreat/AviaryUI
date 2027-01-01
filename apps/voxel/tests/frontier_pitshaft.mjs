// A pit of a CONVERTED job (the body digs it by errand, pitdig.js) gets its shaft, ladder and chamber painted by the page's live-world items (pitview.js items): PitView must ASK for them.
// Found by acts25: the head-town rig and the page never painted the shaft of a converted pit unless something else (a felled tree) dirtied WorkView, because update() skips a converted pit before it sets `dirty`.
// S1 after the first snapshot and frame, a converted job's pits have their items (shaft and chamber rings) and the view says it is dirty (workview.js update then calls pushItems).
// S2 once the items were pushed (items() clears dirty) the view is quiet again: no repaint every frame.
// Run: node tests/frontier_pitshaft.mjs   (seconds)
import assert from "node:assert/strict";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {PitView} from "../src/game/frontier/world/pitview.js";
import {GROUND_Y} from "../src/game/frontier/world/paint.js";

const JOB = "miner", plan = PLANS.v7, townWithMine = plan.towns.find(t => t.lots.some(l => l.kind === `workplace:${JOB}`));
const rt = {g: {player: {body: {x: 0, z: 0}}, particles: {burst() {}}}, ground: {heightAt: () => GROUND_Y}, work: {routeOf: (town, a, b) => [b]}, plan, state: {people: {}}, avatars: {acts: {now: 0}}, timeOfDay: () => 0.15, actors: {converted: () => true}}; // every pit job is converted, as on the page (a pit of another job, not converted, would set dirty by itself)
const pits = new PitView(rt, {crack() {}});
const snap = {day: 1200, towns: plan.towns.map(t => ({id: t.id, produced: {wood: 0, stone: 0, ore: 100}, stock: {stone: 0, ore: 100}}))};
pits.take(snap); pits.update(0.1);
const mine = pits.pitsOf(townWithMine.id, JOB);
assert.ok(mine.length > 0, "the plan has a mine to test");
assert.strictEqual(pits.dirty, true, "S1 a new pit of a converted job asks for its items to be pushed");
const items = pits.items();
assert.ok(items.some(i => i.id.startsWith(`pit:${mine[0].key}:r`)), "S1 the converted pit has shaft and chamber items");
pits.update(0.1);
assert.strictEqual(pits.dirty, false, "S2 nothing changed: no repaint asked for");
console.log(`pitshaft ok (${items.length} items, ${mine.length} mines of town ${townWithMine.id})`);
