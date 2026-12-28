// Which world takes a ship flown by hand in (space/flight.js enteredWorld). Owner msg 295: going to a planet's Moon loaded another world, and grazing a planet loaded it.
// The Moon's orbit lies inside the home world's entry height (the height is measured to the nearest face plane of the cube, so over a corner it is small), so the old rule
// (the nearest world under its entry height) took a ship on its way to the Moon into the home world.
// Run: node tests/enter_world.mjs
import assert from "node:assert/strict";
import {BODIES, bodyById, bodyCentre, bodyQuat, nearestBody, overBody, qrot, add, sub, scale, norm, vcross} from "../src/game/space/belt.js";
import {enteredWorld, bodyVelocity} from "../src/game/space/flight.js";

const home = bodyById("home"), moon = bodyById("moon"), PHASES = 12, HOUR = 3600, MARGIN = 20;
/** Pure function. The old rule: the nearest world, when the ship is under its entry height. */
const oldRule = (pos, t) => { const n = nearestBody(pos, t); return n.h < n.body.entry - MARGIN ? n.body.id : null; };
/** Pure function. A point `up` blocks over the middle of a body's face (belt space), and that face's outward direction. */
const overFace = (body, face, up, t) => {
  const n = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][face], q = bodyQuat(body, t), out = qrot(q, n);
  return {pos: add(bodyCentre(body, t), scale(out, body.N / 2 + up)), out};
};

/** Pure function. A unit vector across a unit direction. */
const tangent = out => norm(vcross(out, Math.abs(out[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
// 1. straight down onto a face of every world enters that world; level flight at the same place enters nothing
for (const body of BODIES) for (let face = 0; face < 6; face++) {
  const t = 1234, {pos, out} = overFace(body, face, body.entry / 2, t);
  const sinking = enteredWorld(null, pos, scale(out, -100), t), level = enteredWorld(null, pos, add(scale(tangent(out), 100), bodyVelocity(body, t)), t);
  if (body === home || !BODIES.some(b => b !== body && overBody(b, pos, t).h < b.entry)) assert.equal(sinking?.body.id, body.id, `${body.id} face ${face}: sinking over it must enter it`);
  assert.equal(level?.body.id === body.id ? level : null, null, `${body.id} face ${face}: level flight must only graze`);
}

// 2. the Moon: a ship that is under the Moon's entry height and closing on it enters the Moon, at every phase of its orbit and over every face, whatever the home world's height is
let homeInside = 0, oldWrong = 0, total = 0;
for (let k = 0; k < PHASES; k++) for (let face = 0; face < 6; face++) {
  const t = k * HOUR / PHASES, {pos, out} = overFace(moon, face, moon.entry / 2, t), vel = add(scale(out, -80), bodyVelocity(moon, t));
  total++; if (overBody(home, pos, t).h < home.entry) homeInside++; if (oldRule(pos, t) !== "moon") oldWrong++;
  assert.equal(enteredWorld(null, pos, vel, t)?.body.id, "moon", `moon phase ${k} face ${face}: closing on the Moon must enter the Moon`);
}
assert.ok(homeInside > 0, "the test must include places where the Moon lies inside the home world's entry height");

// 3. the way to the Moon crosses the home world's air: flying from just over the home world toward the Moon, the ship must reach the Moon's entry and enter no other world on the way
let wrongOnTheWay = 0, runs = 0, oldWrongOnTheWay = 0;
for (let k = 0; k < PHASES; k++) {
  const t0 = k * HOUR / PHASES, start = overFace(home, overBody(home, bodyCentre(moon, t0), t0).face, home.entry + 100, t0).pos; // over the face the Moon lies over
  let pos = start, t = t0, entered = null, old = null;
  for (let step = 0; step < 4000 && !entered; step++, t += 0.1) {
    const dir = norm(sub(bodyCentre(moon, t), pos)), near = nearestBody(pos, t), speed = Math.min(6000, Math.max(60, 0.25 * Math.max(0, near.h)));
    const vel = scale(dir, speed);
    old ??= oldRule(pos, t); entered = enteredWorld(null, pos, vel, t);
    pos = add(pos, scale(vel, 0.1));
  }
  runs++; if (old !== "moon") oldWrongOnTheWay++; if (entered?.body.id !== "moon") { wrongOnTheWay++; console.log("run", k, "entered", entered?.body.id, "t", (t - t0).toFixed(0), "home h", Math.round(overBody(home, pos, t).h), "moon h", Math.round(overBody(moon, pos, t).h)); }
}
assert.equal(wrongOnTheWay, 0, `${wrongOnTheWay} of ${runs} flights toward the Moon were taken into ${"another world"}`);

// 4. a ship flying past the Moon's face, level, is not taken in; the same ship sinking is
{ const t = 100, {pos} = overFace(moon, 2, 500, t), side = qrot(bodyQuat(moon, t), [1, 0, 0]);
  assert.equal(enteredWorld(null, pos, add(scale(side, 150), bodyVelocity(moon, t)), t), null, "a level pass over the Moon loads nothing"); }

// 5. a cruise enters its target and nothing else
{ const t = 0, {pos} = overFace(moon, 2, 400, t); assert.equal(enteredWorld("moon", pos, [0, 0, 0], t)?.body.id, "moon"); assert.equal(enteredWorld("garden", pos, [0, 0, 0], t), null); }

console.log(`ok worlds are entered by the course: of ${total} places under the Moon's entry height the Moon lay inside the home world's entry height in ${homeInside}, where the old rule picked the wrong world ${oldWrong} times; of ${runs} flights from the home world toward the Moon the old rule took ${oldWrongOnTheWay} into another world, the new one none`);
