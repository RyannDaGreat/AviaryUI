// Sticky and bouncy grenades: the items (registered last, craftable, described), the design numbers, and the flight of a thrown grenade on a fake world
// (a sticky one clings to a wall or a creature and rides it, then lets go when its wall is gone; a bouncy one keeps its speed; both blow through game.explode).
// Run: node apps/voxel/tests/grenades.mjs   (exit code 1 on failure)
import assert from "node:assert/strict";
import * as THREE from "three";
import {items, ITEM, recipes} from "../src/game/items.js";
import {itemDesc} from "../src/game/describe.js";
import {MAX_DESC_WORDS} from "../src/game/descriptions.js";
import {iconPixels} from "../src/game/icons.js";
import {WEAPONS, LATE_WEAPONS, BASE_WEAPONS, clingPosition} from "../src/game/arsenal/designs.js";
import {ARSENAL_GUNS} from "../src/game/arsenal/models.js";
import {Shots} from "../src/game/arsenal/shots.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("both grenades are late weapons, thrown items that stack, registered after every older arsenal item", () => {
  for (const key of Object.keys(LATE_WEAPONS)) {
    assert.ok(!(key in BASE_WEAPONS) && key in WEAPONS && WEAPONS[key].kind === "grenade");
    const item = items[ITEM[key]];
    assert.equal(item.arsenal, key); assert.ok(item.stack > 1);
    assert.ok(ITEM[key] > ITEM.burst_grenade && ITEM[key] > ITEM.power_cell && ITEM[key] > ITEM.heave_gauntlet, `${key} id ${ITEM[key]}`);
    const words = itemDesc(item.id).split(/\s+/).length;
    assert.ok(words <= MAX_DESC_WORDS, `${key}: ${words} words`);
    assert.ok(iconPixels(item, 16), `${key}: icon`);
    assert.ok(ARSENAL_GUNS[key].boxes.length > 3, `${key}: hand model`);
    assert.ok(recipes.some(r => r.out === key && r.station === "bench"), `${key}: a recipe`);
  }
});

test("clingPosition adds the offset to the feet", () => assert.deepEqual(clingPosition({x: 10, y: 4, z: -2}, [0.2, 0.9, 0]), [10.2, 4.9, -2]));

/** Command. A fake game: a floor at y = 0 (and an optional wall at x = 8, which can be removed), creatures, and a log of blasts and sounds. */
function fakeGame({mobs = []} = {}) {
  const log = {blasts: [], sounds: []}, wall = {on: false};
  const g = {
    world: {
      raycast(o, d, range) {
        let best = null;
        if (d[1] < 0 && o[1] > 0) { const t = o[1] / -d[1]; if (t <= range) best = {x: Math.floor(o[0] + d[0] * t), y: -1, z: Math.floor(o[2] + d[2] * t), id: 1, nx: 0, ny: 1, nz: 0, t}; }
        if (wall.on && d[0] > 0 && o[0] < 8) { const t = (8 - o[0]) / d[0]; if (t <= range && (!best || t < best.t)) best = {x: 8, y: Math.floor(o[1] + d[1] * t), z: Math.floor(o[2] + d[2] * t), id: 1, nx: -1, ny: 0, nz: 0, t}; }
        return best;
      },
      getBlock: (x, y, z) => (y < 0 || (wall.on && x === 8)) ? 1 : 0,
    },
    mobs: {rayHit(o, d, range) {
      for (const m of mobs) {
        const b = m.body, h = b.w / 2;
        if (d[0] > 0 && o[0] < b.x - h && Math.abs(o[2] - b.z) < h && o[1] > b.y && o[1] < b.y + b.h) { const t = b.x - h - o[0]; if (t <= range) return {mob: m, t}; }
      }
      return null;
    }},
    portals: {carryShot: () => false}, // no portals here
    particles: {burst() {}, add() {}},
    sound: (name, x, y, z, o) => log.sounds.push([name, o]),
    explode: (x, y, z, r, o) => log.blasts.push({at: [x, y, z], r, damage: o.damage}),
  };
  g.rayShot = (o, d, len) => g.world.raycast(o, d, len); // the game's shot ray: world blocks and assembly blocks (no assemblies here)
  return {g, log, wall};
}

test("a sticky grenade thrown at a wall clings to it, stays put, and blows when the fuse ends", () => {
  const sc = fakeGame(); sc.wall.on = true;
  const group = new THREE.Group(), shots = new Shots(sc.g, group, {});
  const w = WEAPONS.sticky_grenade, s = shots.launch({kind: "grenade", weapon: w, pos: [0, 3, 0], vel: [14, 5, 0], gravity: w.gravity, damage: w.dmg, fuse: w.fuse});
  let clung = null;
  for (let t = 0; t < 2.9; t += 1 / 60) { shots.update(1 / 60); if (s.stuck && !clung) clung = [...s.pos]; }
  assert.ok(clung && s.stuck?.cell, "it clung to a block");
  assert.ok(Math.abs(clung[0] - 8) < 0.2, `at the wall: x ${clung[0]}`);
  assert.deepEqual(s.pos.map(v => +v.toFixed(3)), clung.map(v => +v.toFixed(3)), "it did not move after clinging");
  assert.equal(sc.log.blasts.length, 0, "no blast before the fuse ends");
  for (let t = 0; t < 0.5; t += 1 / 60) shots.update(1 / 60);
  assert.equal(sc.log.blasts.length, 1, "one blast after the fuse");
  assert.ok(Math.abs(sc.log.blasts[0].at[0] - 8) < 0.2 && sc.log.blasts[0].r === w.blast && sc.log.blasts[0].damage === w.dmg);
  assert.equal(shots.list.length, 0, "the shot is gone");
});

test("a sticky grenade lets go when the block it clings to is removed, and falls", () => {
  const sc = fakeGame(); sc.wall.on = true;
  const shots = new Shots(sc.g, new THREE.Group(), {}), w = WEAPONS.sticky_grenade;
  const s = shots.launch({kind: "grenade", weapon: w, pos: [0, 8, 0], vel: [14, 0, 0], gravity: w.gravity, damage: w.dmg, fuse: w.fuse});
  for (let t = 0; t < 1; t += 1 / 60) shots.update(1 / 60);
  assert.ok(s.stuck, "clinging");
  const y0 = s.pos[1];
  sc.wall.on = false;
  for (let t = 0; t < 0.3; t += 1 / 60) shots.update(1 / 60);
  assert.ok(!s.stuck && s.pos[1] < y0 - 0.3, `it fell: ${y0} -> ${s.pos[1]}`);
});

test("a sticky grenade clings to a creature, rides it, and blows on it", () => {
  const mob = {id: 7, removed: false, health: 8, body: {x: 6, y: 0, z: 0, w: 0.8, h: 1.2, vx: 0}};
  const sc = fakeGame({mobs: [mob]}), shots = new Shots(sc.g, new THREE.Group(), {}), w = WEAPONS.sticky_grenade;
  const s = shots.launch({kind: "grenade", weapon: w, pos: [0, 0.6, 0], vel: [14, 0, 0], gravity: 0, damage: w.dmg, fuse: w.fuse});
  for (let t = 0; t < 0.6; t += 1 / 60) shots.update(1 / 60);
  assert.ok(s.stuck?.mob === mob, "clinging to the creature");
  mob.body.x += 3;
  shots.update(1 / 60);
  assert.ok(Math.abs(s.pos[0] - (mob.body.x - 0.4)) < 0.1, `rides the creature: ${s.pos[0]} vs ${mob.body.x}`);
  for (let t = 0; t < 3; t += 1 / 60) shots.update(1 / 60);
  assert.equal(sc.log.blasts.length, 1);
  assert.ok(Math.abs(sc.log.blasts[0].at[0] - mob.body.x) < 0.6, "the blast is on the creature");
});

test("a plain grenade and a bouncy one pass creatures and do not stick", () => {
  const mob = {id: 8, removed: false, health: 8, body: {x: 6, y: 0, z: 0, w: 0.8, h: 1.2}};
  for (const key of ["burst_grenade", "bouncy_grenade"]) {
    const sc = fakeGame({mobs: [mob]}), shots = new Shots(sc.g, new THREE.Group(), {}), w = WEAPONS[key];
    const s = shots.launch({kind: "grenade", weapon: w, pos: [0, 0.6, 0], vel: [14, 0, 0], gravity: 0, damage: w.dmg, fuse: w.fuse});
    for (let t = 0; t < 1; t += 1 / 60) shots.update(1 / 60);
    assert.ok(!s.stuck && s.pos[0] > 8, `${key} flew past: ${s.pos[0]}`);
  }
});

test("a bouncy grenade keeps its height for several bounces; a burst grenade soon lies still", () => {
  const peaks = {};
  for (const key of ["burst_grenade", "bouncy_grenade"]) {
    const w = WEAPONS[key], sc = fakeGame(), shots = new Shots(sc.g, new THREE.Group(), {});
    const s = shots.launch({kind: "grenade", weapon: w, pos: [0, 4, 0], vel: [2, 0, 0], gravity: w.gravity, damage: w.dmg, fuse: 99});
    let lastVy = 0, bounces = 0, ymax = 0;
    for (let t = 0; t < 7; t += 1 / 60) { shots.update(1 / 60); if (lastVy < 0 && s.vel[1] > 0) { bounces++; ymax = Math.max(ymax, s.pos[1]); } lastVy = s.vel[1]; }
    peaks[key] = bounces;
  }
  assert.ok(peaks.bouncy_grenade > peaks.burst_grenade + 2, JSON.stringify(peaks));
});

test("a grenade that is another player's picture clings to a wall too, and hurts nothing", () => {
  const sc = fakeGame(); sc.wall.on = true;
  const shots = new Shots(sc.g, new THREE.Group(), {}), w = WEAPONS.sticky_grenade;
  const s = shots.launch({kind: "grenade", weapon: w, pos: [0, 8, 0], vel: [14, 0, 0], gravity: w.gravity, damage: 0, ghost: true, fuse: w.fuse});
  for (let t = 0; t < 1; t += 1 / 60) shots.update(1 / 60);
  assert.ok(s.stuck?.cell);
  for (let t = 0; t < 3; t += 1 / 60) shots.update(1 / 60);
  assert.equal(sc.log.blasts.length, 0, "a ghost grenade makes no real blast");
  assert.equal(shots.list.length, 0);
});

console.log(`${passed} tests passed`);
