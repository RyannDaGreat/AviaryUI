// The climb from the ground to space is one continuous picture (owner msgs 245, 104): the pure parts of it (space/sky.js). No browser.
// Run: node tests/space_transition.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {ownBodyShare, landVanish, settleShare, wrapAngle, blendSun, spaceShare, groundShare, spaceSky} from "../src/game/space/sky.js";
import {skyState} from "../src/game/render.js";
import {HOME_BODY, CUBE_WORLDS} from "../src/game/space/worlds.js";
import {SEA} from "../src/game/constants.js";

const ok = name => console.log("ok", name);
const bodies = [HOME_BODY, ...CUBE_WORLDS];

/** The sky share of a ship that climbs straight up from the ground (sea share, or the share over the ground, whichever is more: space/index.js skyShare). */
const climbShare = (body, height) => Math.max(spaceShare(body, height), groundShare(body, height));

// every picture-making value of a climb moves smoothly: no step bigger than STEP per block of climb, from the ground up to the entry height and past it
for (const body of bodies) {
  const STEP = 0.03, top = body.entry + 200;
  let prev = null;
  for (let h = 0; h <= top; h += 5) {
    const k = climbShare(body, h);
    const now = {k, cube: ownBodyShare(h, k, true, body === HOME_BODY), land: landVanish(h, body.entry, true), settle: settleShare(k)};
    if (prev) for (const key of Object.keys(now)) assert.ok(Math.abs(now[key] - prev[key]) <= STEP * 5, `${body.id} ${key} jumps ${prev[key]} -> ${now[key]} at ${h}`);
    prev = now;
  }
  // by the entry height the land is gone, the cube is whole and the view has settled: the switch to space changes nothing you see
  const k = climbShare(body, body.entry);
  assert.equal(landVanish(body.entry, body.entry, true), 1, `${body.id} land gone at the entry height`);
  assert.equal(ownBodyShare(body.entry, k, true, body === HOME_BODY), 1, `${body.id} cube whole at the entry height`);
  assert.equal(settleShare(k), 1, `${body.id} view settled at the entry height`);
  // and a ship that comes down arrives (ENTRY_DROP = 40 under the entry height) with the land still gone and the cube whole: it comes back in as the ship sinks
  assert.ok(landVanish(body.entry - 40, body.entry, true) > 0.99);
}
ok("a climb is continuous and ends settled at the entry height");

// a walker is not changed: the home world shows no cube from its mountains, a cube world shows it from 300 blocks as it did
{
  for (const h of [0, 1000, 8880]) assert.equal(ownBodyShare(h, spaceShare(HOME_BODY, h), false, true), 0);
  assert.equal(ownBodyShare(100, 1, false, false), 0);
  assert.equal(ownBodyShare(540, 1, false, false), 1);
  assert.equal(landVanish(1500, 1200, false), 0);
  ok("walkers see what they saw");
}

// from the ground a ship in the first part of a climb sees the plain world
{
  assert.equal(ownBodyShare(500, climbShare(HOME_BODY, 500), true, true), 0);
  assert.equal(landVanish(500, HOME_BODY.entry, true), 0);
  assert.equal(settleShare(0), 0);
  ok("low flight is unchanged");
}

// the day's turn is scaled without sweeping a circle; the sun blend ends at spaceSky's sun and light
{
  assert.ok(Math.abs(wrapAngle(5.65) + 0.633) < 0.001);
  assert.equal(wrapAngle(1), 1);
  const base = skyState(0.4), sun = [0.62, 0.55, 0.56], norm = Math.hypot(...sun), unit = sun.map(c => c / norm);
  const none = blendSun(base, sun, 0), full = blendSun(base, sun, 1), ref = spaceSky(base, 1, sun);
  assert.equal(none, base);
  for (const key of ["sun", "lightDir"]) for (let i = 0; i < 3; i++) assert.ok(Math.abs(full[key].toArray()[i] - unit[i]) < 1e-9, `${key} at w = 1`);
  for (const key of ["lightColor", "sunColor"]) assert.ok(full[key].distanceTo(ref[key]) < 1e-9, `${key} at w = 1 is space light`);
  assert.equal(full.day, 1); assert.equal(full.night, 0); assert.equal(full.dusk, 0); assert.equal(full.lightStrength, 1);
  const half = blendSun(base, sun, 0.5);
  assert.ok(half.sun.dot(base.sun) > 0 && Math.abs(half.sun.length() - 1) < 1e-9, "half way is a unit vector between the two");
  ok("the sun settles onto the belt's sun");
}

console.log(`(sea level ${SEA}) space transition checks pass`);
