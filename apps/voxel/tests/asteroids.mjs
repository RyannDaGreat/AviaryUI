// Asteroid fields of the belt (space/asteroids.js rules, combat.js runtime): fields stand in the open belt, a rock is shot apart for Asteroid Ore, the ore is picked up, a rock comes back.
// Run: node tests/asteroids.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {FIELD, fieldAt, fieldsAround, rockAt, oreFor} from "../src/game/space/asteroids.js";
import {lairClear} from "../src/game/space/combatrules.js";
import {BODIES, bodyCentre, len, sub, add} from "../src/game/space/belt.js";
import {Combat} from "../src/game/space/combat.js";
import {ITEM} from "../src/game/items.js";

const ok = name => console.log("ok", name);

// fields: some in the open belt, none near a world, the same each time; a rock is the same each time
{
  const seen = [];
  const R = 5;
  for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) { const f = fieldAt(i, j, k, "penguin"); if (f) seen.push(f); }
  assert.ok(seen.length > 20, `fields in an 11 cube block: ${seen.length}`);
  for (const f of seen) {
    assert.ok(lairClear(f.pos), `field ${f.id} is clear of the worlds`);
    for (const b of BODIES) assert.ok(len(sub(f.pos, bodyCentre(b, 0))) > b.N * 0.87 + b.entry, `field ${f.id} is off ${b.id}`);
    assert.ok(f.count >= FIELD.count[0] && f.count <= FIELD.count[1]);
  }
  assert.deepEqual(fieldAt(...seen[0].id.slice(1).split(",").map(Number), "penguin"), seen[0]);
  assert.deepEqual(rockAt(seen[0], 3, "penguin"), rockAt(seen[0], 3, "penguin"));
  const rock = rockAt(seen[0], 3, "penguin");
  assert.ok(rock.radius >= FIELD.radius[0] && rock.radius <= FIELD.radius[1] && rock.hull > 0 && len(sub(rock.pos, seen[0].pos)) < FIELD.spread * Math.sqrt(3) + 1);
  assert.ok(oreFor(FIELD.radius[0]) >= 1 && oreFor(FIELD.radius[1]) >= oreFor(FIELD.radius[0]));
  ok("fields stand in the open belt, repeatably; rocks are inside their field");
}

// the runtime against a stub game
const stub = (pos, quat = [0, 0, 0, 1]) => {
  const log = {say: [], sound: [], packed: []}, controller = {mode: "space", space: {pos, vel: [0, 0, 0], quat}, keys: {fire: 0, rocket: 0}};
  const g = {seed: "penguin", hurtFlash: 0, sound: n => log.sound.push(n), say: m => log.say.push(m), shakeView() {}, inventory: {add: (id, n) => { log.packed.push([id, n]); return 0; }}};
  const space = {g, clock: 100, flown: {controller}, get piloted() { return this.flown; }};
  return {combat: new Combat(space), space, controller, log};
};
const run = (rig, seconds, dt = 1 / 30) => { for (let i = 0; i < seconds / dt; i++) { rig.space.clock += dt; rig.combat.update(dt); } };
const field = fieldsAround([0, 200000, 0], "penguin")[0] ?? fieldsAround([0, 0, 400000], "penguin")[0];

// a ship near a field brings its rocks into play and the field is on the radar; far away they go out of play
{
  const rig = stub(add(field.pos, [0, 0, 9000]));
  run(rig, 2);
  assert.ok(rig.combat.rocks.size >= FIELD.count[0], `rocks in play: ${rig.combat.rocks.size}`);
  assert.ok(rig.combat.radar().some(b => b.id === `field:${field.id}`), "the field is on the radar");
  rig.controller.space.pos = add(field.pos, [1e7, 0, 0]);
  run(rig, 2);
  assert.equal(rig.combat.rocks.size, 0, "a far field is out of play");
  ok("rocks come and go with the ship");
}

// the guns break a rock: ore canister, picked up by flying through it; the rock is gone, and back after FIELD.respawn seconds
{
  const rig = stub(add(field.pos, [0, 0, 9000]));
  run(rig, 1);
  const [id, rock] = [...rig.combat.rocks][0], ship = () => rig.controller.space.pos;
  const place = () => { const w = rig.combat.rocks.get(id); if (w) w.pos = [ship()[0], ship()[1] + 1, ship()[2] - 1500]; };
  rig.controller.keys.fire = 1;
  let n = 0;
  while (rig.combat.rocks.has(id) && n++ < 900) { place(); run(rig, 1 / 30); }
  rig.controller.keys.fire = 0;
  assert.ok(!rig.combat.rocks.has(id), "the rock was shot apart");
  assert.equal(rig.combat.canisters.length, 1);
  assert.deepEqual(rig.combat.canisters[0].cargo, [{id: ITEM.mt_ore, n: oreFor(rock.radius)}]);
  assert.ok(rig.log.say.some(m => m.startsWith("Asteroid cracked open")));
  rig.controller.space.pos = [...rig.combat.canisters[0].pos];
  run(rig, 0.3);
  assert.deepEqual(rig.log.packed[0], [ITEM.mt_ore, oreFor(rock.radius)], "the ore went into the pack");
  run(rig, 3);
  assert.ok(!rig.combat.rocks.has(id), "still gone a few seconds later");
  run(rig, FIELD.respawn);
  assert.ok(rig.combat.rocks.has(id), "the rock is back after the respawn time");
  ok("a rock is shot apart for ore, the ore is picked up, the rock comes back");
}

// a rocket's blast breaks the rocks near its middle too
{
  const rig = stub(add(field.pos, [0, 0, 9000]));
  run(rig, 1);
  const rocks = [...rig.combat.rocks.values()].slice(0, 2);
  rocks.forEach((r, i) => { r.pos = add(field.pos, [i * 30, 0, 0]); r.hull = 1; r.radius = 25; });
  rig.combat.explode(field.pos, 60);
  assert.ok(rocks.every(r => !rig.combat.rocks.has(r.id)), "both small rocks broke in the blast");
  assert.equal(rig.combat.canisters.length, 2);
  ok("a rocket blast breaks rocks");
}

console.log("asteroid checks pass");
