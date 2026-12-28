// Helpers of tests/portalgun.mjs for far shots (portalgun/gun.js farBody and farLink): a Space (space/index.js) with just enough game round it to
// aim from any world of the belt, and a check that the world a far link leads to loads (its ground is solid under the portal, the opening is clear).
// A node run has no browser: the Space module wants addEventListener (the escape stack), so it is stubbed before the import.
import assert from "node:assert/strict";
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
const {Space} = await import("../src/game/space/index.js");
import {BODIES, bodyCentre, bodyById, qrot, sub, norm} from "../src/game/space/belt.js";
import {STATION, cubeWorld} from "../src/game/space/worlds.js";
import {makeChart} from "../src/game/space/cube.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {blocks, ID} from "../src/game/blocks.js";
import {PortalGun} from "../src/game/portalgun/gun.js";
import {PORTAL_H} from "../src/game/portals.js";
import {PEDESTAL_RISE} from "../src/game/space/pedestals.js";
import {groundTop} from "../src/game/portalgun/ground.js";

export const SEED = "penguin";
/** Terrain generators by seed, shared by every fake Space and the load checks (a generator is slow to make). */
const TERRAINS = new Map();
/** Every body a far shot can meet: the belt's bodies (home and the cube worlds) and the station. */
export const TARGETS = [...BODIES.map(b => b.id), STATION.id];
/** A belt time (seconds) and the player's eye height over the world they stand in (the sea is at 32). */
const BELT_TIME = 1000, EYE_Y = 70;

/**
 * Command (builds a terrain). A Space standing in world `fromId` ("home", a cube world id or "station") at belt time BELT_TIME, with the parts of the
 * game its portal API reads: the world's terrain, the Ages' saved worlds and seed, the player's body.
 */
export function fakeSpace(fromId) {
  const s = Object.create(Space.prototype), cube = cubeWorld(fromId) ?? null;
  s.g = {timeOfDay: 0.3, seed: SEED, assemblies: {helm: null}, player: {body: {}}, ages: {homeSpec: {seed: SEED, extras: [], edits: new Map()}, saved: {}, homeSeed: SEED, id: fromId === "home" ? null : fromId}};
  Object.defineProperty(s, "clock", {value: BELT_TIME}); // fixed: the station moves 160 blocks a second, so a clock that runs would carry it out of the aimed ray
  s.farTerrains = TERRAINS;
  s.body = bodyById(fromId); s.W = cube; s.chart = cube ? makeChart(cube.N, cube.arrival.face) : null;
  if (cube) s.g.world = {terrain: createTerrain(`age:${fromId}:${SEED}`)};
  return s;
}

/** Query. [eye, dir] aiming from `space` at the middle of body `id`. */
export function aimAt(space, id) {
  const eye = [0, EYE_Y, 0], f = space.frameOfView(eye), centre = bodyCentre(bodyById(id), space.clock);
  return [eye, qrot(f.toView, norm(sub(centre, f.eyeBelt)))];
}

/** Query. The block at a cell of a far link's world, from its generator (the way the far world is streamed: terrain, extras and saved edits). */
export function farWorld(spec) { return new GenWorld(TERRAINS.get(spec.seed) ?? (TERRAINS.set(spec.seed, createTerrain(spec.seed)), TERRAINS.get(spec.seed)), spec.extras); }

/**
 * Assert that a far link leads to a world that loads: the generated land under the far portal is solid, its two opening cells are open, and the
 * portal stands on the ground the spec's height says.
 * @param {{world: string, P: object, hit: object}} link
 * @param {object} spec - space.surfaceSpec(link.hit)
 */
export function assertLoads(link, spec, label) {
  const w = farWorld(spec), [x, y, z] = link.P.c.map(Math.floor), bottom = Math.round(link.P.c[1] - PORTAL_H / 2);
  const under = blocks[w.getBlock(x, bottom - 1, z)], open = [0, 1].map(k => blocks[w.getBlock(x, bottom + k, z)]);
  assert.ok(spec.afloat ? under?.liquid : under?.solid, `${label}: under the far portal is ${spec.afloat ? "water (open sea, none within reach)" : "solid ground"} (got ${under?.key})`);
  for (const [k, b] of open.entries()) assert.ok(!b || !b.solid, `${label}: the far portal's cell ${k} is open (got ${b?.key})`);
  assert.equal(y, bottom + 1, `${label}: the opening is two cells tall from the ground`);
}

/** Query. The gun's far body and link for a ray, as `PortalGun.fire` makes them. */
export function gunShot(space, eye, dir, yaw = 0) {
  const gun = Object.create(PortalGun.prototype); gun.g = {space};
  const body = gun.farBody(eye, dir);
  return {body, link: body && gun.farLink(body, yaw)};
}

/**
 * Assert that a far link on a cube world stands on a portal pedestal (space/pedestals.js) as generated: the dais under the portal (trim round a glowing middle),
 * the corner posts, and level ground out to the edge of the plaza.
 */
export function assertPedestal(link, spec, label) {
  const w = farWorld(spec), W = cubeWorld(spec.id), [cx, , cz] = link.P.c.map(Math.floor), feet = Math.round(link.P.c[1] - PORTAL_H / 2), h0 = feet - PEDESTAL_RISE - 1;
  const id = key => ID[W.pillar[key]];
  assert.ok(link.hit.site, `${label}: the far portal is on a pedestal`);
  assert.equal(w.getBlock(cx, feet - 1, cz), id("glow"), `${label}: the dais has a glowing middle`);
  assert.equal(w.getBlock(cx + 1, feet - 1, cz), id("trim"), `${label}: the dais is trim`);
  assert.equal(w.getBlock(cx + 2, h0 + 1, cz + 1), id("trim"), `${label}: the step is trim`);
  for (const [dx, dz] of [[-3, -3], [3, -3], [3, 3], [-3, 3]]) {
    for (let dy = 0; dy <= 3; dy++) assert.equal(w.getBlock(cx + dx, h0 + dy, cz + dz), id("wall"), `${label}: corner post ${dx},${dz} at ${dy}`);
    assert.equal(w.getBlock(cx + dx, h0 + 4, cz + dz), id("glow"), `${label}: corner post ${dx},${dz} is lit`);
  }
  for (const [dx, dz] of [[-6, 0], [6, 0], [0, -6], [0, 6], [-5, 5], [5, -5]]) assert.equal(groundTop(w, cx + dx, cz + dz), h0, `${label}: the plaza is level at ${dx},${dz}`);
}
