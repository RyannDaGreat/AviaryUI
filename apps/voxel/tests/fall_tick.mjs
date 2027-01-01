// A fall hurts by the blocks fallen, not by the frame length: the same drop at frames of 0.016, 0.1 and 0.5 s costs the same (hazards.js fallenSince). Run: node tests/fall_tick.mjs
import {hazardStep, fallenSince} from "../src/game/hazards.js";
import {ID} from "../src/game/blocks.js";
import {Player} from "../src/game/player.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const GRAVITY = 26, TICKS = [0.016, 0.1, 0.5], DROPS = [4, 6, 12], AGREE = 0.15, FINE = 0.001; // GRAVITY: bodies.js; AGREE: the owner's 15 percent; FINE: the exact kinematics sub-step


const world = {getBlock: (x, y) => (y < 0 ? ID.stone : 0), minY: -64};
const mobs = {world, hooks: {particles: {burst() {}, add() {}}, sound() {}, say() {}}, cry() {}, kill(m) { m.died = true; }, time: 0, deathNoteAt: -1e9, ctx: null};

/** Command. Drops a cow from `drop` blocks above the floor by exact free fall, calling hazardStep every `tick` seconds; returns the health lost. */
function damageOf(drop, tick) {
  const m = {kind: "cow", def: {health: 1e6, name: "cow"}, health: 1e6, cueT: 0, fire: 0, lungs: 10, bubbleT: 0, drownT: 0, fall: 0, lastVy: 0, body: {x: 0.5, y: drop, z: 0.5, w: 0.6, h: 1, vx: 0, vy: 0, vz: 0, onGround: false}};
  hazardStep(mobs, m, tick); // standing in the air at the start: the first step has no height before
  for (let t = tick; ; t += tick) {
    const b = m.body;
    const time = t, y = drop - 0.5 * GRAVITY * time * time;
    b.y = Math.max(0, y); b.onGround = y <= 0; b.vy = b.onGround ? 0 : -GRAVITY * time;
    hazardStep(mobs, m, tick);
    if (b.onGround) break;
  }
  return 1e6 - m.health;
}
for (const drop of DROPS) {
  const damages = TICKS.map(tick => damageOf(drop, tick)), fine = damageOf(drop, FINE);
  check(damages.every(d => Math.abs(d - fine) <= Math.max(1, AGREE * fine)), `a ${drop}-block fall costs ${fine} at 0.001 s and ${damages.join(", ")} at ${TICKS.join(", ")} s (within 15 percent, or one point)`);
}
/** Command. A survival player dropped from `drop` blocks above a stone floor at y = FLOOR, stepped at frames of `tick` seconds until it stands; returns the health lost. */
const FLOOR = 40, PLAYER_HEALTH_FLOOR = 0;
function playerDamageOf(drop, tick) {
  const p = new Player(), input = {isDown: () => false, wasPressed: () => false, endStep() {}}, ctx = {glider: false, emit() {}}, w = {getBlock: (x, y) => (y < FLOOR ? ID.stone : 0), minY: -64};
  p.mode = "survival"; p.teleport(0.5, FLOOR + drop, 0.5); p.yaw = 0; p.pitch = 0; p.hunger = 20;
  const was = p.health;
  for (let i = 0; i < 100000 && !(i > 0 && p.body.onGround); i++) p.update(tick, w, input, ctx);
  return was - p.health + PLAYER_HEALTH_FLOOR;
}
for (const drop of DROPS) {
  const damages = TICKS.map(tick => playerDamageOf(drop, tick)), fine = playerDamageOf(drop, 0.016);
  check(damages.every(d => Math.abs(d - fine) <= Math.max(1, AGREE * fine)), `the player's ${drop}-block fall costs ${damages.join(", ")} at ${TICKS.join(", ")} s (0.016 s: ${fine}; within 15 percent, or one point)`);
}
console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
