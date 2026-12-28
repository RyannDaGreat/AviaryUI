// Space combat: the pure rules (space/combatrules.js) and the runtime (space/combat.js) against a stub game. No browser.
// Run: node tests/space_combat.mjs     Exit code 1 when a check fails.
import assert from "node:assert/strict";
import {GUNS, DEFENCE, RAIDER, FIGHT, LAIR, SAFE, lairClear, lairAt, lairsAround, waypoint, raiderAt, leadDir, raiderStep, hunts, isSafe, boltStep, boltHits,
  hit, recharge, fullDefence, fireFrom, shipCentre, lootSeeds, ROCKET, rocketFrom, blastDamage, STATION_DEFENCE, stationMounts, nearestWithin} from "../src/game/space/combatrules.js";
import {BODIES, bodyCentre, len, sub, add, qrot, qaxis} from "../src/game/space/belt.js";
import {STATION} from "../src/game/space/worlds.js";
import {Combat} from "../src/game/space/combat.js";
import {PIRATE_TABLES} from "../src/game/space/piratesloot.js";
import {ITEM} from "../src/game/items.js";
import {TABLES} from "../src/game/loot.js";

const ok = name => console.log("ok", name);

// lairs: none near a world or the station's orbit, a fair number in the open belt, the same each time
{
  const seen = [];
  const R = 6;
  for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) { const l = lairAt(i, j, k, "penguin"); if (l) seen.push(l); }
  assert.ok(seen.length > 5, `lairs in a 13 cube block: ${seen.length}`);
  for (const l of seen) {
    assert.ok(lairClear(l.pos), `lair ${l.id} clear`);
    for (const b of BODIES) assert.ok(len(sub(l.pos, bodyCentre(b, 0))) > b.N * 0.87 + b.entry + LAIR.clear - 1, `lair ${l.id} is off ${b.id}`);
    assert.ok(len(l.pos) > STATION.orbit.radius + LAIR.clear, `lair ${l.id} is outside the station's orbit`);
    assert.ok(l.crew >= LAIR.crew[0] && l.crew <= LAIR.crew[1]);
  }
  assert.deepEqual(lairAt(seen[0].id.split(",")[0] * 1, seen[0].id.split(",")[1] * 1, seen[0].id.split(",")[2] * 1, "penguin"), seen[0]);
  const cubes = (2 * R + 1) ** 3;
  console.log(`   ${seen.length} lairs in ${cubes} squares (${(100 * seen.length / cubes).toFixed(1)}%), nearest to home ${Math.round(Math.min(...seen.map(l => len(l.pos))))} blocks`);
  assert.equal(lairsAround([0, 0, 0], "penguin").filter(l => !lairClear(l.pos)).length, 0);
  assert.ok(lairAt(0, 0, 0, "penguin") === null, "home square has no lair");
  ok("lairs stand in the open belt only, repeatably");
}

// the safe water of a port
{
  assert.equal(isSafe(bodyCentre(STATION, 0), 0), true);
  const moon = BODIES.find(b => b.id === "moon"), c = bodyCentre(moon, 0);
  assert.equal(isSafe([c[0], c[1] + moon.N / 2 + moon.entry + SAFE.world - 10, c[2]], 0), true);
  assert.equal(isSafe([c[0], c[1] + moon.N * 3, c[2]], 0), isSafe([c[0], c[1] + moon.N * 3, c[2]], 0));
  assert.equal(isSafe([0, 400000, 0], 0), false);
  ok("ports are safe water");
}

// aim: a lead shot meets a moving target
{
  const d = leadDir([0, 0, 0], [1000, 0, 0], [0, 500, 0], 1000);
  assert.ok(Math.abs(d[1] - 0.5) < 1e-6, `lead ${d}`);
  const ahead = leadDir([0, 0, 0], [3000, 0, 0], [0, 0, 0], 9000);
  assert.deepEqual(ahead.map(Math.round), [1, 0, 0]);
  // a target faster than the bolt cannot be led: aim at it, never NaN
  assert.ok(leadDir([0, 0, 0], [1000, 0, 0], [5000, 0, 0], 1000).every(Number.isFinite));
  // simulate: shoot where leadDir says, the bolt reaches the target
  const from = [0, 0, 0], to = [2000, 300, -500], v = [-300, 400, 200], speed = 6500;
  const dir = leadDir(from, to, v, speed);
  let bolt = {pos: from, vel: dir.map(c => c * speed), life: 3}, tgt = to, hits = false;
  for (let i = 0; i < 90 && !hits; i++) { const n = boltStep(bolt, 1 / 30), t1 = tgt.map((c, a) => c + v[a] / 30); hits = boltHits(bolt.pos, n.pos, tgt, t1, 5); bolt = n; tgt = t1; }
  assert.ok(hits, "a led shot hits a target that keeps its course");
  ok("lead aim");
}

// bolts cannot skip a thin target in one step
{
  assert.equal(boltHits([0, 0, 100], [0, 0, -100], [0, 0, 0], [0, 0, 0], 10), true);
  assert.equal(boltHits([50, 0, 100], [50, 0, -100], [0, 0, 0], [0, 0, 0], 10), false);
  assert.equal(boltHits([0, 0, 100], [0, 0, -100], [0, 0, 150], [0, 0, -150], 10), true);
  assert.equal(boltHits([0, 0, 100], [0, 0, 80], [0, 0, 0], [0, 0, 0], 10), false);
  ok("bolt sweep");
}

// shield first, then hull; the shield recharges after a pause; the hull mends only in calm
{
  let d = fullDefence();
  d = hit(d, 60); assert.deepEqual([d.shield, d.hull], [40, 100]);
  d = hit(d, 60); assert.deepEqual([d.shield, d.hull], [0, 80]);
  d = hit(d, 500); assert.equal(d.hull, 0);
  let e = hit(fullDefence(), 50);
  e = recharge(e, 2, false); assert.equal(e.shield, 50, "no recharge right after a hit");
  e = recharge(e, 3, false); assert.ok(e.shield > 50, "recharge after the pause");
  for (let i = 0; i < 100; i++) e = recharge(e, 1, false);
  assert.equal(e.shield, DEFENCE.shield);
  const worn = {shield: 100, hull: 50, since: 99};
  assert.equal(recharge(worn, 10, false).hull, 50); assert.ok(recharge(worn, 10, true).hull > 50);
  ok("shield and hull");
}

// a raider hunts, shoots when lined up, breaks off before it rams, and patrols when it has nothing to hunt
{
  const lair = {id: "t", pos: [0, 0, 0], crew: 1};
  let r = raiderAt(lair, 0, 0);
  const target = {pos: [0, 0, -4000], vel: [0, 0, 0]};
  let shots = 0, phases = new Set(), nearest = Infinity;
  for (let i = 0; i < 30 * 40; i++) {
    const s = raiderStep(r, target, waypoint(lair, 0, i / 30), 1 / 30);
    r = s.raider; phases.add(r.phase); if (s.shot) { shots++; assert.ok(s.shot.damage > 0 && s.shot.life > 0); }
    nearest = Math.min(nearest, len(sub(target.pos, r.pos)));
    assert.ok(r.pos.every(Number.isFinite));
    assert.ok(len(r.vel) <= RAIDER.top * 1.001, `speed ${len(r.vel)}`);
  }
  assert.ok(phases.has("attack") && phases.has("break"), `phases ${[...phases]}`);
  assert.ok(shots >= 5, `shots ${shots}`);
  console.log(`   a raider fired ${shots} shots in 40 s and came within ${Math.round(nearest)} blocks`);
  const calm = raiderStep(raiderAt(lair, 0, 0), null, waypoint(lair, 0, 0), 0.1).raider;
  assert.equal(calm.phase, "patrol");
  ok("raider flight");
}

// hunting range, safe water
{
  const raider = {phase: "patrol", pos: [0, 0, 0]}, ship = (z, extra = {}) => ({pos: [0, 0, z], safe: false, disabled: false, ...extra});
  assert.equal(hunts(raider, ship(FIGHT.aggro - 10)), true);
  assert.equal(hunts(raider, ship(FIGHT.aggro + 10)), false);
  assert.equal(hunts({...raider, phase: "attack"}, ship(FIGHT.aggro + 10)), true);
  assert.equal(hunts({...raider, phase: "attack"}, ship(FIGHT.lose + 10)), false);
  assert.equal(hunts(raider, ship(100, {safe: true})), false);
  assert.equal(hunts(raider, ship(100, {disabled: true})), false);
  ok("who is hunted");
}

// guns and the hit sphere sit on the ship; loot seeds are stable
{
  const f = fireFrom([100, 0, 0], qaxis([0, 1, 0], Math.PI / 2));
  assert.equal(f.muzzles.length, GUNS.muzzles.length);
  assert.deepEqual(f.nose.map(c => Math.round(c) + 0), [-1, 0, 0]);
  assert.deepEqual(shipCentre([0, 0, 0], [0, 0, 0, 1]), DEFENCE.centre);
  assert.deepEqual(lootSeeds("a#0", "penguin", 3), lootSeeds("a#0", "penguin", 3));
  assert.notDeepEqual(lootSeeds("a#0", "penguin", 3), lootSeeds("a#0", "penguin", 4));
  assert.ok(lootSeeds("a#0", "penguin", 3).length >= 1);
  assert.ok(qrot([0, 0, 0, 1], [1, 2, 3]).length === 3);
  ok("guns, hit sphere, loot seeds");
}

// the runtime against a stub game
const stub = (pos, quat = [0, 0, 0, 1], seed = "penguin") => {
  const log = {say: [], sound: [], packed: []}, controller = {mode: "space", space: {pos, vel: [0, 0, 0], quat}, keys: {fire: 0}};
  const g = {seed, hurtFlash: 0, sound: n => log.sound.push(n), say: m => log.say.push(m), shakeView() {}, inventory: {add: (id, n) => { log.packed.push([id, n]); return 0; }}};
  const space = {g, clock: 100, flown: {controller}, get piloted() { return this.flown; }};
  return {combat: new Combat(space), space, controller, log};
};
const run = (rig, seconds, dt = 1 / 30) => { for (let i = 0; i < seconds / dt; i++) { rig.space.clock += dt; rig.combat.update(dt); } };

// loot: every item in the pirate table exists, and the table is wired into loot.js
{
  for (const [table, rows] of Object.entries(PIRATE_TABLES)) {
    assert.equal(TABLES[table], rows, `${table} is in the loot tables`);
    for (const roll of rows) for (const row of roll.rows) assert.ok(ITEM[row[0]] !== undefined, `item ${row[0]} exists`);
  }
  ok("pirate loot table is wired in");
}

// a crew comes into play near an outpost, goes out again far away
{
  const lair = lairsAround([0, 0, 0], "penguin").find(l => len(l.pos) < 200000) ?? lairsAround([0, 0, 0], "penguin")[0];
  const rig = stub([lair.pos[0], lair.pos[1], lair.pos[2] + LAIR.orbit * 4]);
  run(rig, 2);
  assert.ok(rig.combat.raiders.size >= 1, "a crew near the outpost");
  assert.ok(rig.combat.radar().some(b => b.id.startsWith("lair:")), "the outpost is on the radar");
  rig.controller.space.pos = [lair.pos[0] + 1e7, lair.pos[1], lair.pos[2]];
  run(rig, 2);
  assert.ok([...rig.combat.raiders.values()].every(r => r.lair !== lair.id), "a far crew is out of play");
  rig.controller.mode = "air"; run(rig, 0.1);
  assert.equal(rig.combat.active, false);
  ok("crews come and go with the ship");
}

// a ship left in front of a raider is shot until its shield and hull are down; it is then disabled, left alone, and comes back
{
  const lair = lairsAround([0, 0, 0], "penguin")[0];
  const rig = stub([lair.pos[0], lair.pos[1], lair.pos[2] + 3000]);
  run(rig, 1);
  let disabled = false, min = {shield: 1, hull: 1};
  for (let i = 0; i < 400 && !disabled; i++) { run(rig, 1); const st = rig.combat.status(); min = {shield: Math.min(min.shield, st.shield), hull: Math.min(min.hull, st.hull)}; disabled = rig.combat.disabled; }
  assert.ok(disabled, `ship never disabled (shield ${min.shield} hull ${min.hull})`);
  assert.ok(rig.log.say.some(m => m.startsWith("Ship disabled")));
  run(rig, 5);
  assert.equal(rig.combat.status().hull, 0, "no more hits while adrift");
  run(rig, DEFENCE.limp.seconds - 5 + 0.1);
  assert.ok(rig.log.say.some(m => m.startsWith("Systems are back")), "the limp ends");
  rig.combat.repair(); assert.equal(rig.combat.status().hull, 1);
  ok("a ship is shot, disabled, left adrift, and comes back");
}

// the guns: a raider dead ahead is shot down; its salvage is picked up by flying through it
{
  const lair = lairsAround([0, 0, 0], "penguin")[0];
  const rig = stub([lair.pos[0], lair.pos[1], lair.pos[2] + 8000]);
  rig.combat.scan(rig.controller.space.pos, rig.space.clock);
  const [id, r] = [...rig.combat.raiders][0];
  assert.ok(r, "a raider to shoot");
  rig.combat.raiders.set(id, {...r, pos: [0 + rig.controller.space.pos[0], rig.controller.space.pos[1], rig.controller.space.pos[2] - 2000], vel: [0, 0, 0], prev: undefined});
  rig.combat.dead.clear();
  rig.controller.keys.fire = 1;
  let n = 0;
  while (rig.combat.raiders.has(id) && n++ < 600) { const w = rig.combat.raiders.get(id); w.vel = [0, 0, 0]; w.pos = [rig.controller.space.pos[0], rig.controller.space.pos[1] + 2, rig.controller.space.pos[2] - 2000]; w.phase = "patrol"; run(rig, 1 / 30); }
  assert.ok(!rig.combat.raiders.has(id), "the raider was shot down");
  assert.ok(rig.combat.canisters.length >= 1, "it left salvage");
  assert.ok(rig.log.sound.includes("gun_zap") && rig.log.sound.includes("explosion"));
  rig.controller.keys.fire = 0;
  rig.controller.space.pos = [...rig.combat.canisters[0].pos];
  run(rig, 0.2);
  assert.ok(rig.log.packed.length >= 1, "salvage went into the pack");
  assert.ok(rig.log.say.some(m => m.startsWith("Salvage taken")));
  ok("guns kill a raider, salvage is picked up");
}

// the rocket launcher: a rocket flies slowly, goes off near a raider, and hurts every raider in the blast by its distance; the next one is loaded after ROCKET.every seconds
{
  assert.deepEqual(rocketFrom([0, 0, 0], [0, 0, 0, 1]).nose, [0, 0, -1]);
  assert.equal(blastDamage(0, 60, 200), 60); assert.equal(blastDamage(200, 60, 200), 30); assert.equal(blastDamage(201, 60, 200), 0);
  const lair = lairsAround([0, 0, 0], "penguin")[0];
  const rig = stub([lair.pos[0], lair.pos[1], lair.pos[2] + 8000]);
  rig.combat.scan(rig.controller.space.pos, rig.space.clock);
  const [id, r] = [...rig.combat.raiders][0];
  assert.ok(r, "a raider to hit");
  const ahead = z => [rig.controller.space.pos[0], rig.controller.space.pos[1] - 1, rig.controller.space.pos[2] - z];
  const hold = (key, at) => { const w = rig.combat.raiders.get(key); if (w) { w.vel = [0, 0, 0]; w.pos = at; w.prev = at; w.phase = "patrol"; } };
  rig.combat.dead.clear();
  rig.controller.keys.rocket = 1;
  run(rig, 1 / 30);
  assert.equal(rig.combat.bolts.filter(b => b.rocket).length, 1, "one rocket launched");
  rig.controller.keys.rocket = 1; run(rig, 1 / 30); rig.controller.keys.rocket = 0;
  assert.equal(rig.combat.bolts.filter(b => b.rocket).length, 1, "the launcher is loading: no second rocket");
  const before = rig.combat.raiders.get(id).hull;
  let blasted = false;
  for (let i = 0; i < 4 * 30 && rig.combat.bolts.some(b => b.rocket); i++) { hold(id, ahead(2000)); run(rig, 1 / 30); blasted ||= rig.combat.blasts.some(b => b.kind === "rocket"); }
  const w = rig.combat.raiders.get(id), hullNow = w ? w.hull : 0;
  assert.ok(hullNow < before, `the rocket hurt the raider (hull ${before} to ${hullNow})`);
  assert.ok(blasted, "a rocket blast was shown");
  assert.ok(rig.log.sound.includes("explosion"));
  run(rig, ROCKET.every);
  rig.controller.keys.rocket = 1; run(rig, 1 / 30); rig.controller.keys.rocket = 0;
  assert.equal(rig.combat.bolts.filter(b => b.rocket).length, 1, "loaded again after ROCKET.every seconds");
  ok("a rocket flies, goes off near a raider, hurts it, and reloads");
}

// the station's turrets and rocket batteries shoot a raider within range, guns first (it is near), and a raider out of range is left alone
{
  assert.deepEqual(stationMounts([100, 0, 0], 160, [[0.5, 0.1, -0.5]]), [[180, 16, -80]]);
  assert.equal(nearestWithin([0, 0, 0], [{pos: [0, 0, 500]}, {pos: [0, 0, 100]}], 1000).pos[2], 100);
  assert.equal(nearestWithin([0, 0, 0], [{pos: [0, 0, 5000]}], 1000), null);
  const lair = lairsAround([0, 0, 0], "penguin")[0];
  const rig = stub([lair.pos[0], lair.pos[1], lair.pos[2] + 8000]);
  rig.combat.scan(rig.controller.space.pos, rig.space.clock);
  const [id] = [...rig.combat.raiders][0], centre = bodyCentre(STATION, rig.space.clock);
  const place = off => { const w = rig.combat.raiders.get(id); if (w) { w.pos = add(centre, off); w.prev = w.pos; w.vel = [0, 0, 0]; w.phase = "patrol"; } };
  rig.combat.dead.clear();
  place([0, 0, STATION_DEFENCE.range + 3000]);
  rig.combat.stepStation(0.1, rig.space.clock);
  assert.equal(rig.combat.bolts.filter(b => b.station).length, 0, "out of range: no shot");
  place([0, 0, 6000]);
  rig.combat.stepStation(0.1, rig.space.clock);
  const shots = rig.combat.bolts.filter(b => b.station);
  assert.equal(shots.filter(b => !b.rocket).length, STATION_DEFENCE.guns.mounts.length, "every gun fires");
  assert.equal(shots.filter(b => b.rocket).length, STATION_DEFENCE.rockets.mounts.length, "every battery fires");
  rig.combat.stepStation(0.1, rig.space.clock);
  assert.equal(rig.combat.bolts.filter(b => b.station).length, shots.length, "they are loading");
  let dead = false;
  for (let i = 0; i < 20 * 30 && !dead; i++) { place([0, 0, 6000]); run(rig, 1 / 30); dead = !rig.combat.raiders.has(id); }
  assert.ok(dead, "the station shot the raider down");
  ok("the station's guns and rockets shoot a raider in range");
}

console.log("space combat rules pass");
