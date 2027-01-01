// A door's swing runs on GAME time: MultiBlocks.update(dt, gameSpeed). On the real page (Frontier at x10) mb.update ran on the frame's real seconds while villagers walk on game seconds, so a swing took ten times as long
// in their time: for the whole swing the door's cells are mb_moving and the pose of a door that has not begun is a wall (realpage6: 255 samples of a body standing in an mb_moving cell over 3 game days).
// Run: node tests/frontier_door_game_time.mjs   Exit code 1 on a failure. The real MultiBlocks.update on a bare instance (no renderer) with one running swing; the game seconds the swing takes must not depend on the speed.
import {MultiBlocks} from "../src/game/multiblock/manager.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

const FRAME = 1 / 60, SWING_SECONDS = 0.6, MESH_WAIT_SECONDS = 0.4; // MESH_WAIT is manager.js's wait for the new mesh before a swing begins; the door's duration is a castle door's (doors/kinds.js)
const SPEEDS = [1, 10, 100], FRAMES_OFF = 2, ONE_FRAME_AT = speed => FRAMES_OFF * FRAME * speed; // the most a count of whole frames can be off by: one frame ends the wait for the mesh, another ends the swing (each worth `speed` frames of game time)

/** Command. Runs one swing (not begun, waiting for a mesh that never comes) frame by frame at `speed`; returns the game seconds until it is over. */
function swingGameSeconds(speed) {
  const g = {world: {nextId: 0, column: () => null}, net: {isClient: true}, player: {body: {x: 0, y: 41, z: 0, w: 0.6, h: 1.8}}, mobs: {list: []}, sound() {}};
  const mb = Object.assign(Object.create(MultiBlocks.prototype), {g, anims: new Map(), cellAnim: new Map(), releases: [], specials: new Map(), pending: new Map()});
  const anim = {c: {kind: {duration: SWING_SECONDS}, anchor: [0, 41, 0]}, key: "0,41,0", to: 1, t: 0, wait: 0, cells: new Map([["0,41,0", {x: 0, y: 41, z: 0, id: 1}]]), started: false, sound: "wood"};
  mb.anims.set(anim.key, anim); mb.cellAnim.set("0,41,0", anim);
  let frames = 0;
  while (mb.anims.size) { mb.update(FRAME, speed); if (++frames > 1e6) throw new Error("the swing never ended"); }
  return frames * FRAME * speed;
}

const atX1 = swingGameSeconds(1);
check(Math.abs(atX1 - (MESH_WAIT_SECONDS + SWING_SECONDS)) <= ONE_FRAME_AT(1), `at x1 the swing takes the wait and the duration: ${atX1.toFixed(2)} s`);
for (const speed of SPEEDS.slice(1)) {
  const took = swingGameSeconds(speed);
  check(Math.abs(took - atX1) <= ONE_FRAME_AT(speed), `at x${speed} the swing takes the same game time (${took.toFixed(2)} s against ${atX1.toFixed(2)} s at x1, off by at most one frame of ${ONE_FRAME_AT(speed).toFixed(2)} s)`);
}
console.log(failed ? failed + " FAILED" : "all ok");
process.exit(failed ? 1 : 0);
