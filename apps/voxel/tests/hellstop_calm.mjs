// The Glow Grotto stop of a hell coaster that a world holds as a forced structure (the Spiral Hell Coaster and Sky to Hell and Back demos): no hostile creature appears there by itself, so a seated rider is not bitten.
// A public-build play-tester was "Killed by Mudmaw" 6 s after the cart reached this stop: the forced coaster is not a vast/ site of the creature manager's check (vast sitesAt was asked without the world's structure requests),
// and a hell plan is calm only above the ground (enemies/calm.js), so the grotto 470 blocks down was an ordinary dark cave. Also: a rider who dies is dismounted at once (game.js playerEvent "die"), because the death card pauses the world and rails.update never runs again.
// Run: node tests/hellstop_calm.mjs     Exit code 1 when a check fails.
import * as THREE from "three";
import {readFileSync} from "node:fs";
import {Mobs} from "../src/game/mobs.js";
import {createTerrain} from "../src/game/terrain.js";
import {forcedPlan} from "../src/game/structures/kinds.js";
import {calmPlace} from "../src/game/enemies/calm.js";
import {SPIRAL_REQUEST, HELL_REQUEST} from "../src/game/coasters/demos.js";
import {Rails} from "../src/game/rails/runtime.js";
import {installMobShading} from "../src/game/shaders/mob.js";

installMobShading({}, {Q: 1, LCOUNT: 1, SHADOWS: 0}); // the renderer installs the shared creature uniforms; the models need them, the checks do not draw

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/** Blocks of air over the floor of the cavern the test puts round the stop. */
const CAVERN_HEIGHT = 12;
/** Attempts of random spawning, and seconds the creatures run: enough that a Mudmaw (a "plain" or "lush" cave pool kind) would have been made. */
const SPAWN_TRIES = 3000, RUN_SECONDS = 20, DT = 0.05;

/** A world whose cave floor everywhere is the height of the stop, dark, under real terrain with the demo's structure request. */
class StopWorld {
  constructor(terrain, extras, floorY) { Object.assign(this, {terrain, extras, floorY, minY: -1024, seed: "penguin"}); }
  getBlock(x, y, z) { return y < this.floorY ? 2 : y < this.floorY + CAVERN_HEIGHT ? 0 : 2; }
  getLight() { return {sky: 0, block: 0}; }
  column() { return {ready: true, biomes: new Uint8Array(256)}; }
  topY() { return 100; }
  raycast() { return null; }
  setBlock() {}
}

/** Command. Spawn attempts and a 20 s run with the rider seated at the stop; returns {hostiles: number of hostile creatures made, bites: hits on the player}. */
function visit(request) {
  const terrain = createTerrain("penguin"), plan = forcedPlan(terrain, request), stop = plan.hell.frames.grotto, y = stop.L + 1;
  const world = new StopWorld(terrain, [request], stop.L), log = {bites: 0};
  const mobs = new Mobs(new THREE.Scene(), world, {sound: () => {}, drop: () => {}, particles: {add: () => {}, burst: () => {}}, shoot: () => {}, hurtPlayer: () => { log.bites++; }});
  const player = {x: stop.cx + 0.5, y, z: stop.cz + 0.5, w: 0.6, h: 1.8, yaw: 0, dead: false}, ctx = {player, timeOfDay: 0.25, day: 1, lamp: 0, heldKey: null, spawning: true};
  let hostiles = 0;
  for (let i = 0; i < SPAWN_TRIES; i++) { mobs.randomSpawn(ctx); for (const m of [...mobs.list]) { if (m.def.hostile) hostiles++; mobs.remove(m); } }
  for (let t = 0; t < RUN_SECONDS; t += DT) mobs.update(DT, ctx);
  return {hostiles, bites: log.bites, calm: calmPlace(world, Math.floor(player.x), y, Math.floor(player.z))};
}

for (const [name, request] of [["Spiral Hell Coaster", SPIRAL_REQUEST], ["Sky to Hell and Back", HELL_REQUEST]]) {
  const r = visit(request);
  check(`${name}: the Glow Grotto stop is a calm place`, r.calm);
  check(`${name}: no hostile creature is made at the stop in ${SPAWN_TRIES} spawn attempts`, r.hostiles === 0, `${r.hostiles} made`);
  check(`${name}: the rider is not bitten in ${RUN_SECONDS} s at the stop`, r.bites === 0, `${r.bites} bites`);
}

{ // a rider who dies is dismounted by the "die" event, not by the next frame of rails.update (the death card pauses the world)
  const player = {dead: true, locked: {x: 1, y: 2, z: 3}, yaw: 0, pitch: 0, teleport() {}, push() {}}, parked = [];
  const cart = {heading: () => [1, 0, 0], v: 5, frame: {p: [0, 0, 0]}, track: {flags: {coaster: true}}, station: {}, derailed: false}, mesh = {disposed: false, dispose() { this.disposed = true; }};
  const rails = Object.assign(Object.create(Rails.prototype), {ride: {cart, mesh}, g: {player}, parked, sound() {}, rideAudio: {stop() {}}, roll: 1, jolt: 1});
  rails.dismount(false);
  check("rails.dismount releases a dead rider: no ride, body unpinned", rails.ride === null && player.locked === null && mesh.disposed);
  const game = readFileSync(new URL("../src/game/game.js", import.meta.url), "utf8"), die = game.split('case "die":')[1].split("\n")[0];
  check('game.js playerEvent "die" ends the ride (rails?.dismount)', die.includes("this.rails?.dismount("), die.trim().slice(0, 160));
}
console.log(failed ? `${failed} check(s) failed` : "all checks pass");
process.exit(failed ? 1 : 0);
