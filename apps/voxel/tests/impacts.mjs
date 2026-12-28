// Bullets landing and passing (src/game/military/impacts.js): the look of each material, the per-frame budget, the whistle of a miss, and the Impacts class with a fake game.
// Run: node tests/impacts.mjs     Exit code 1 on a failure.
import {impactLook, FrameBudget, FRAME_LIMITS, whistleOf, ricochetEnd, Impacts, WHISTLE_RANGE} from "../src/game/military/impacts.js";
import {ID} from "../src/game/blocks.js";

let failed = 0;
const eq = (a, b, label) => { if (JSON.stringify(a) !== JSON.stringify(b)) { failed++; console.log("FAIL", label, JSON.stringify(a), "!=", JSON.stringify(b)); } else console.log("ok  ", label); };

eq(impactLook("metal").sparks > 5, true, "metal throws sparks");
eq(impactLook("dirt").dust > impactLook("stone").dust, true, "dirt is punched up more than stone");
eq([impactLook("sand").hole, impactLook("water").hole, impactLook("leaves").hole], [null, null, null], "sand, water and leaves keep no hole");
eq(impactLook("brick"), impactLook("stone"), "brick is stone");
eq(impactLook("unheard of"), impactLook("stone"), "an unlisted material is stone");

const budget = new FrameBudget({bursts: 2});
eq([budget.take("bursts"), budget.take("bursts"), budget.take("bursts")], [true, true, false], "the budget gives its share and then says no");
budget.reset();
eq(budget.take("bursts"), true, "a new frame renews the budget");

eq(whistleOf([0, 0, 0], [1, 0, 0], 20, [10, 1, 0], 3).miss, 1, "a bullet 1 block from the head whistles");
eq(whistleOf([0, 0, 0], [1, 0, 0], 20, [10, 5, 0], 3), null, "a far miss is silent");
eq(whistleOf([0, 0, 0], [1, 0, 0], 5, [10, 1, 0], 3), null, "a bullet that stops short is silent");
eq(whistleOf([0, 0, 0], [1, 0, 0], 20, [-10, 1, 0], 3), null, "a bullet flying away is silent");
eq(ricochetEnd([0, 0, 0], [Math.SQRT1_2, -Math.SQRT1_2, 0], [0, 1, 0], [0, 0, 0]).map(v => +v.toFixed(2)), [2.12, 2.12, 0], "a skimming bullet leaves upward and on");

/** A fake game that records what the impacts ask for. */
function fakeGame() {
  const log = {bursts: 0, sounds: [], decals: 0, tracers: 0};
  const game = {player: {dead: false, body: {x: 0, y: 0, z: 0}}, settings: {fxStreaks: true}, interact: {chipColor: () => [0.5, 0.5, 0.5]},
    particles: {burst: () => { log.bursts++; }}, sound: (name, x, y, z, o) => log.sounds.push([name, o?.volume])};
  const fx = {decal: () => { log.decals++; }, tracer: () => { log.tracers++; }};
  return {game, fx, log, impacts: new Impacts(game, fx)};
}
const hit = id => ({id, nx: 0, ny: 1, nz: 0});
{
  const {impacts, log} = fakeGame();
  impacts.land(hit(ID.stone), [3, 0, 0], [0, -1, 0]);
  eq([log.decals, log.bursts > 0, log.sounds.length > 0], [1, true, true], "a bullet on stone: a hole, a burst, a sound");
}
{
  const {impacts, log} = fakeGame();
  for (let i = 0; i < 200; i++) impacts.land(hit(ID.stone), [3, 0, 0], [0, -1, 0]);
  eq([log.decals <= FRAME_LIMITS.decals, log.bursts <= FRAME_LIMITS.bursts * 3, log.sounds.length <= FRAME_LIMITS.sounds], [true, true, true], "200 bullets in one frame stay inside the budget");
}
{
  const {impacts, log} = fakeGame();
  impacts.land(hit(ID.stone), [500, 0, 0], [0, -1, 0]);
  eq([log.decals, log.bursts, log.sounds.length], [0, 0, 0], "an impact far away is not made");
}
{
  const {impacts, log} = fakeGame();
  impacts.passed([-20, 1.6, 1], [1, 0, 0], 40);
  eq(log.sounds[0]?.[0], "bullet_whiz", "a bullet by the head whistles");
  impacts.budget.reset(); log.sounds.length = 0;
  impacts.passed([-20, 1.6, WHISTLE_RANGE + 2], [1, 0, 0], 40);
  eq(log.sounds.length, 0, "a wide miss does not");
}

console.log(failed ? `${failed} failed` : "impacts: ok");
process.exit(failed ? 1 : 0);
