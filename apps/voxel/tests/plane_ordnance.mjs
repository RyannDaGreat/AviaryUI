// Plane rocket pods and camouflage liveries (owner msg 293), no browser: the pod layout, the livery paint (mirrored, only the team's body and wing blocks), a plane built in a livery keeps it
// when a wing is lost and mended, and a rocket salvo flies straight, falls a little and blows up on the first block.
// Run: node tests/plane_ordnance.mjs
import assert from "node:assert/strict";
import {ID} from "../src/game/blocks.js";
import {LIVERIES, PLAYER_LIVERY, camoBlock, camoCells, cellNoise} from "../src/game/fleet/livery.js";
import {PALETTE} from "../src/game/fleet/palette.js";
import {PLANES, PlaneController, buildPlane, planeCells, planeType} from "../src/game/fleet/plane.js";
import {Rockets, ROCKET, podOffsets} from "../src/game/fleet/combat.js";

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok", name); };

test("podOffsets: alternate sides, outward", () => {
  assert.deepEqual(podOffsets(4), [-1.5, 1.5, -2.9, 2.9]);
  assert.deepEqual(podOffsets(1), [-1.5]);
  assert.deepEqual(podOffsets(0), []);
});

test("cellNoise is repeatable and spreads over [0, 1)", () => {
  assert.equal(cellNoise(4, 5, 6), cellNoise(4, 5, 6));
  const values = Array.from({length: 400}, (_, i) => cellNoise(i, i * 3, i * 7));
  assert.ok(values.every(v => v >= 0 && v < 1));
  const mean = values.reduce((a, b) => a + b) / values.length;
  assert.ok(Math.abs(mean - 0.5) < 0.1, `mean ${mean}`);
});

test("camoBlock: mirrored, three colours all used, an unknown livery throws", () => {
  for (const name of Object.keys(LIVERIES)) {
    const seen = new Set();
    for (let x = -12; x <= 12; x++) for (let z = -10; z <= 10; z++) {
      const id = camoBlock(name, x, 1, z, 1);
      assert.equal(id, camoBlock(name, -x, 1, z, 1), `${name} mirrors at x ${x}`);
      assert.ok(LIVERIES[name].includes(id));
      seen.add(id);
    }
    assert.ok(seen.size >= new Set(LIVERIES[name]).size, `${name} uses every colour`);
  }
  assert.throws(() => camoBlock("zebra", 0, 0, 0, 0), /unknown livery/);
});

test("camoCells repaints only the team's body and wing blocks; enemies and 'none' stay as built", () => {
  const {body, wing, mark} = PALETTE.player;
  const cells = [[0, 0, 0, body], [3, 0, 0, wing], [6, 0, 0, mark], [0, 1, 0, ID.pilot_seat], [0, 1, 1, ID.ship_glass]];
  assert.equal(camoCells(cells, "player", "none"), cells);
  assert.equal(camoCells(cells, "enemy", "woodland"), cells);
  const out = camoCells(cells, "player", "woodland");
  assert.ok(LIVERIES.woodland.includes(out[0][3]) && LIVERIES.woodland.includes(out[1][3]));
  assert.deepEqual(out.slice(2), cells.slice(2));
});

test("a plane built in a livery is painted, keeps it in JSON, and its wing comes back in the same paint", () => {
  PLAYER_LIVERY.name = "desert";
  const c = new PlaneController({type: "fighter"});
  assert.equal(c.livery, "desert");
  assert.equal(new PlaneController(JSON.parse(JSON.stringify(c.toJSON()))).livery, "desert");
  PLAYER_LIVERY.name = "none";
  assert.equal(new PlaneController({type: "fighter"}).livery, "none");
  assert.equal(new PlaneController({type: "fighter", team: "enemy"}).livery, "none");
  const type = planeType("fighter"), plain = type.blocks("player"), painted = planeCells(type, "player", "desert");
  assert.equal(plain.length, painted.length);
  assert.ok(painted.some((cell, i) => cell[3] !== plain[i][3]), "some cell changed colour");
  assert.deepEqual(planeCells(type, "player", "desert"), painted, "repeatable, so a mended wing matches");
  const asm = buildPlane({x: 0, y: 0, z: 0, state: {type: "fighter", livery: "arctic"}});
  assert.equal(asm.controller.livery, "arctic");
});

test("pods: the fighter, the jets without stealth, helicopters, the blimp and the biplane carry them; the bomber, glider and transport do not", () => {
  for (const id of ["fighter", "attack_jet", "seaplane", "vtol_jet", "helicopter", "blimp", "biplane"]) assert.ok(PLANES[id].pods > 0, id);
  for (const id of ["stealth_jet", "bomber", "glider", "transport_heli"]) assert.ok(!PLANES[id].pods, id);
});

/** A game with a floor at y = 0 for a rocket to meet and a record of its blasts. */
function airGame() {
  const blasts = [], planes = [];
  return {blasts, planes, sound() {}, particles: {add() {}}, explode: (...a) => blasts.push(a), say() {}, assemblies: {list: planes, helm: null},
    rayShot: (from, dir, len) => from[1] + dir[1] * len <= 0 ? {t: from[1] / -dir[1], asm: null} : null};
}
/** A stand-in plane assembly: position, velocity, a local to world map, and the controller of a fighter. */
function fakePlane(game, at, yaw = 0) {
  const controller = new PlaneController({type: "fighter", yaw});
  controller.pitch = 0;
  const asm = {pos: [...at], vel: [0, 0, -40], controller, kind: "plane", manager: {g: game}, toWorld: p => [at[0] + p[0], at[1] + p[1], at[2] + p[2]]};
  game.assemblies.list.push(asm);
  return asm;
}

test("Rockets: a salvo leaves the pods together, with a clock between salvos; it flies on, drops a little and blows up on the ground", () => {
  const game = airGame(), rockets = new Rockets(game), asm = fakePlane(game, [0, 60, 0]);
  assert.equal(rockets.fire(asm), true);
  assert.equal(rockets.list.length, PLANES.fighter.pods);
  assert.equal(rockets.fire(asm), false, "the clock holds the second salvo back");
  const xs = rockets.list.map(r => r.pos[0] - 0.5).sort((a, b) => a - b);
  assert.deepEqual(xs, podOffsets(PLANES.fighter.pods).sort((a, b) => a - b));
  const z0 = rockets.list[0].pos[2];
  for (let i = 0; i < 6; i++) rockets.update(1 / 30);
  assert.ok(rockets.list[0].pos[2] < z0 - 20, "it flew toward the nose");
  assert.ok(rockets.list[0].vel[1] < 0, "gravity pulls it down a little");
  for (let i = 0; i < 300 && rockets.list.length; i++) rockets.update(1 / 30);
  assert.equal(rockets.list.length, 0);
  assert.equal(game.blasts.length, PLANES.fighter.pods);
  assert.ok(game.blasts.every(b => b[3] === ROCKET.radius && b[1] <= 1), "each blows up on the ground with the rocket blast");
});

test("Rockets: a plane without pods fires nothing; the blast hurts a plane near it", () => {
  const game = airGame(), rockets = new Rockets(game), bomber = fakePlane(game, [0, 60, 0]);
  bomber.controller = new PlaneController({type: "bomber"});
  assert.equal(rockets.fire(bomber), false);
  const target = fakePlane(game, [50, 3, 50]);
  const hp = target.controller.hp;
  rockets.blast([50, 3, 51]);
  assert.ok(target.controller.hp < hp, "the plane in the blast took harm");
});

console.log(`${passed} passed`);
