// The cruise drive end to end, as space/index.js stepShip runs it: a ship that has just left one world (at rest, at the entry height over its top face)
// cruises to every other world at twelve belt times spread over the Moon's hour. Each cruise must come down on its own target (no world on the
// way may take the ship in), keep clear of the cubes on the way, and take well under a minute.
// Run: node tests/cruise.mjs
import assert from "node:assert/strict";
import {BODIES, bodyCentre, bodyQuat, nearestBody, overBody, qrot} from "../src/game/space/belt.js";
import {spaceStep, cruiseAim, landingWorld} from "../src/game/space/flight.js";

/** Seconds of game time per step, the drop under the entry height at which stepShip lands (space/index.js ENTRY_DROP / 2), the longest a cruise may take, belt times tried. */
const DT = 1 / 30, LAND_MARGIN = 20, LIMIT = 60, PHASES = 12, HOUR = 3600;
/** A cruise must pass at least this many blocks from the surface of every world on the way (the cube itself: no flying through a world). */
const KEEP_OFF = 50;

/** Pure function. A ship at rest over a world's top face at its entry height, belt time t. @example startAt(bodyById("home"), 0).pos[1] // 29384 */
const startAt = (body, t) => ({pos: bodyCentre(body, t).map((c, i) => c + qrot(bodyQuat(body, t), [0, body.N / 2 + body.entry, 0])[i]), vel: [0, 0, 0], quat: bodyQuat(body, t)});

/** Command (runs a simulation). One cruise; returns where it landed, how long it took and how close it came to another world's cube. */
function cruise(from, to, t0) {
  let st = startAt(from, t0), t = t0, closest = Infinity;
  for (let n = 0; n < LIMIT / DT; n++, t += DT) {
    const near = nearestBody(st.pos, t), land = landingWorld(to.id, st.pos, t, near);
    if (land.h < land.body.entry - LAND_MARGIN) return {on: land.body.id, seconds: t - t0, closest};
    const dir = cruiseAim(st.pos, bodyCentre(to, t), BODIES.filter(b => b.id !== to.id), t, qrot(st.quat, [1, 0, 0]));
    st = {...st, ...spaceStep(st, {fwd: 1, turn: 0, climb: 0, boost: 0, cruise: {dir}}, Math.max(0, near.h), DT)};
    for (const b of BODIES) if (b !== to && b !== from) closest = Math.min(closest, overBody(b, st.pos, t).h);
  }
  return {on: null, seconds: LIMIT, closest};
}

let worst = 0;
const failures = [];
for (const from of BODIES) for (const to of BODIES) {
  if (from === to) continue;
  for (let k = 0; k < PHASES; k++) {
    const r = cruise(from, to, k * HOUR / PHASES);
    if (r.on !== to.id) failures.push(`${from.id} to ${to.id} at ${k}: landed on ${r.on} after ${r.seconds.toFixed(1)} s`);
    else if (r.closest <= KEEP_OFF) failures.push(`${from.id} to ${to.id} at ${k}: came within ${Math.round(r.closest)} blocks of another world's cube`);
    worst = Math.max(worst, r.seconds);
  }
}
assert.equal(failures.length, 0, `${failures.length} cruises went wrong:\n${failures.join("\n")}`);
console.log(`ok every cruise between ${BODIES.length} worlds lands on its target at ${PHASES} belt times; the longest took ${worst.toFixed(1)} s`);
