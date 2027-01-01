// Standing crops at the far-to-near hand-over (farm/standing.js; not approved by the owner): a field is put into the ground with its stages spread over sprout, young and ripe, claims first,
// bare in winter, cells the ground cannot give reported and not put in the ground; the reader counts what stands; the ripening timers run. Real Sim on a stand-in world; no browser.
// Run: node tests/farm_standing.mjs   Exit code 1 on a failure.
import assert from "node:assert/strict";
import "../src/game/summon/register.js";
import {ID} from "../src/game/blocks.js";
import {Sim} from "../src/game/sim.js";
import {Claims, cellsOfLot} from "../src/game/farm/land.js";
import {setStanding, readStanding, standingStages} from "../src/game/farm/standing.js";

const GROUND = 0, LOT = {x0: 0, z0: 0, x1: 6, z1: 6}, SAND_FROM = 9;
const key = (x, y, z) => `${x},${y},${z}`;

/** Grass for x < SAND_FROM, sand beyond: the field can grow until the sand. */
const makeWorld = () => {
  const cells = new Map(), world = {cells, minY: -64, getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? (y === GROUND ? (x < SAND_FROM && x >= -2 && z >= -2 && z < SAND_FROM ? ID.grass : ID.sand) : y < GROUND ? ID.dirt : 0), setBlock: (x, y, z, id) => { const old = world.getBlock(x, y, z); cells.set(key(x, y, z), id); return old; }, getLight: () => ({sky: 15, block: 0})};
  return world;
};
const setup = () => {
  const world = makeWorld(), sim = new Sim(world, {onBreak() {}, sound() {}, quench() {}}), getBlock = (x, y, z) => world.getBlock(x, y, z);
  const soils = cellsOfLot(LOT, GROUND), claims = new Claims();
  claims.claim("me", soils);
  return {world, sim, soils, ctx: {getBlock, claims, holder: "me", field: soils, closed: () => null, opens: () => false, outside: true, near: {x: 3, z: 3}, reach: 30, aroundY: GROUND}};
};

assert.deepEqual(standingStages(6, 9), ["crop_wheat_sprout", "crop_wheat_sprout", "crop_wheat_young", "crop_wheat_young", "crop_wheat", "crop_wheat"], "stages spread evenly");
assert.deepEqual(standingStages(3, 1.6), [null, "crop_wheat_young", "crop_wheat"], "a sprout too late for the frost is bare");
assert.deepEqual(standingStages(3, 0), [null, null, null], "winter: bare");
assert.deepEqual(standingStages(0, 9), [], "no cells");

{ // a field of 25 cells set to 25 standing: thirds, all tilled, read back the same
  const {world, sim, soils, ctx} = setup();
  const out = setStanding({sim, ctx, wanted: 25, growthLeft: 9});
  assert.deepEqual([out.field, out.standing, out.bare, out.notTaken], [25, 25, 0, 0]);
  const r = readStanding(ctx.getBlock, soils);
  assert.equal(r.cells, 25); assert.equal(r.untilled, 0); assert.equal(r.bare, 0);
  assert.equal(r.sprout + r.young + r.ripe, 25);
  assert.ok(Math.max(r.sprout, r.young, r.ripe) - Math.min(r.sprout, r.young, r.ripe) <= 1, `spread evenly: ${r.sprout}/${r.young}/${r.ripe}`);
  assert.equal(r.growing, r.sprout + r.young);
  // the ripening timers run: after enough game seconds the young and the sprouts ripen
  for (let t = 0; t < 4000; t += 0.5) sim.update(0.5);
  assert.equal(readStanding(ctx.getBlock, soils).ripe, 25, "every crop ripens by its timer");
}

{ // more than the lot holds: the field takes the ground it is short of (claimed first), up to the sand; the rest is reported, not put in the ground
  const {world, sim, soils, ctx} = setup();
  const out = setStanding({sim, ctx, wanted: 200, growthLeft: 9});
  assert.ok(out.field > 25 && out.field < 200, `the field grew to ${out.field}`);
  assert.equal(out.notTaken, 200 - out.field, "the cells the ground could not give are reported");
  assert.equal(out.standing, out.field);
  assert.ok(out.said.length > 0, "it says why it stopped");
  assert.ok(soils.every(c => c.x < SAND_FROM && c.z < SAND_FROM && ctx.claims.holderOf(c) === "me"), "every cell of the field is claimed and on grass");
  assert.equal(readStanding(ctx.getBlock, soils).cells, out.field);
  assert.equal(world.getBlock(SAND_FROM, GROUND + 1, 3), 0, "nothing stands on the sand");
}

{ // winter: tilled and bare
  const {sim, soils, ctx} = setup();
  const out = setStanding({sim, ctx, wanted: 25, growthLeft: 0});
  assert.deepEqual([out.standing, out.bare], [0, 25]);
  const r = readStanding(ctx.getBlock, soils);
  assert.deepEqual([r.bare, r.untilled, r.growing + r.ripe], [25, 0, 0]);
}

{ // a second call leaves the crops it set alone and counts them
  const {sim, ctx} = setup();
  setStanding({sim, ctx, wanted: 25, growthLeft: 9});
  const again = setStanding({sim, ctx, wanted: 25, growthLeft: 9});
  assert.deepEqual([again.standing, again.bare, again.notTaken], [25, 0, 0]);
}
console.log("ok: standing crops set by stage, claimed first, bare in winter, the cells not taken reported, timers ripen them");
