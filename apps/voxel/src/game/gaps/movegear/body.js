/**
 * Movement gear applied to the player's body (player.js calls these three: `walkOnWater` before it reads the surroundings, `stepAirGear` after it
 * has set the vertical speed of the frame). The rules and numbers are in rules.js. The sounds the gear makes are queued as events on the player
 * (`player.air.events`) and played by runtime.js, so nothing here needs the game.
 *
 * Per frame each call costs O(1): `walkOnWater` reads at most two or three blocks and only while Water Walking Boots are worn; `stepAirGear` is a
 * dozen comparisons, plus one small object when Rocket Boots are worn.
 */
import {blocks} from "../../blocks.js";
import {fitsAt} from "../../physics.js";
import {SPECTATOR} from "../../spectator.js";
import {rocketStep, rocketLift, airJumpStep, holdsFall, AIR_JUMP_SHARE} from "./rules.js";

/** How far above the feet the "feet cell" is read, and how far under them the cell the body stands on (physics.js `surroundings` reads the feet at 0.15 too). */
const FEET_PROBE = 0.15, STAND_PROBE = 0.05;
/** The body is put on the water surface when its feet are at most this far above it (a hair of float) or below it (one block: wading on the bottom of a one-deep pool). */
const SNAP_UP = 0.05, SNAP_DOWN = 1;
/** Full height of a liquid cell is its level out of this many (physics: block `level` 1..8). */
const LEVELS = 8;
/** Seconds between two sounds of the claws on a wall, and of the skates on ice. */
const CLAW_SOUND_PERIOD = 0.35, SKATE_SOUND_PERIOD = 0.3;
/** Skates are heard above this horizontal speed (blocks per second). */
const SKATE_SOUND_SPEED = 2;

/** A rocket that is not burning and not cooling down. */
const IDLE_ROCKET = Object.freeze({burst: 0, cooldown: 0});

/**
 * Pure function. A fresh movement gear state for a player: what the last frame saw, the extra jumps used, the rocket, and the queue of sound events.
 *
 * @example newAirState().jumpsUsed // 0
 * @example newAirState().events // []
 */
export const newAirState = () => ({
  grounded: false, jumpsUsed: 0, rocket: IDLE_ROCKET, thrust: false, onWater: false, clawing: false, clawTime: 0, skateTime: 0,
  carried: false, sprinting: false, lastY: null, surfaceY: 0, events: [],
});

/**
 * Query. The height of the water surface the body can stand on (blocks, world y), or null when there is none within reach.
 * A cell counts when it holds water and the cell above it holds none and nothing solid; the top of a thin flowing cell is lower than a full one.
 * The surface is within reach when the feet are at most SNAP_DOWN under it, or when they were above it at `fromY` (a fast fall crosses it in one frame).
 *
 * @param {{getBlock: Function, overlayLiquid?: Function}} world - block ids by cell (0 air); overlayLiquid: water that is a level, not blocks (Low Tide)
 * @param {{x: number, y: number, z: number}} body - the feet position
 * @param {number} [fromY] - where the feet were a moment ago (the start of the move that brought them here)
 * @returns {number|null}
 *
 * @example waterTop(poolWorld, {x: 0.5, y: 9.6, z: 0.5}) // 10: feet 0.4 under the surface of a pool whose top cell is y = 9
 * @example waterTop(poolWorld, {x: 0.5, y: 12, z: 0.5}) // null: above the water, in the air
 * @example waterTop(poolWorld, {x: 0.5, y: 7, z: 0.5}) // null: three blocks down, water above (swimming)
 * @example waterTop(poolWorld, {x: 0.5, y: 7, z: 0.5}, 11) // 10: it fell from 11 to 7 in one frame, through the surface
 */
export function waterTop(world, body, fromY = body.y) {
  const x = Math.floor(body.x), z = Math.floor(body.z);
  const defAt = y => { const id = world.getBlock(x, y, z); return id > 0 ? blocks[id] : id === 0 && world.overlayLiquid ? world.overlayLiquid(x, y, z) : null; };
  const highCell = Math.floor(Math.max(fromY, body.y) + FEET_PROBE), lowCell = Math.floor(body.y - STAND_PROBE);
  for (let cell = highCell; cell >= lowCell; cell--) {
    const d = defAt(cell), above = defAt(cell + 1);
    if (d?.liquid !== "water" || above?.liquid === "water" || above?.solid) continue;
    const top = cell + (d.level ?? LEVELS) / LEVELS;
    if (body.y - top <= SNAP_UP && (top - body.y <= SNAP_DOWN || fromY >= top - SNAP_UP)) return top;
  }
  return null;
}

/**
 * Command. Water Walking Boots: puts the body on the water surface under it, standing, so the frame reads it as ground. Not while sneaking (sneak
 * sinks), flying, rising (a jump leaves the surface), in spectator mode, or where a roof leaves no room to stand. Sets `player.air.onWater` (`settleOnWater` puts the body back on the
 * surface after the move), clears the fall and queues "water_land" when the body first touches down.
 *
 * @param {object} player - needs body {x, y, z, vy, onGround}, gear {waterwalk}, air, flying, mode, fallDistance
 * @param {object} world - see `waterTop`
 * @param {boolean} sneaking - the sneak key is held
 * @param {number} dt - seconds of the frame (a fall is followed back this far: at most what the body's speed covers in a frame)
 */
export function walkOnWater(player, world, sneaking, dt) {
  const b = player.body, a = player.air;
  const fromY = Math.min(a.lastY ?? b.y, b.y - b.vy * dt + SNAP_UP); // where the move that ended here began, but never farther back than the body's own speed reaches
  let top = player.gear.waterwalk > 0 && !sneaking && !player.flying && b.vy <= 0 && player.mode !== SPECTATOR ? waterTop(world, b, fromY) : null;
  if (top !== null && !fitsAt(world, b, 0, top - b.y, 0)) top = null; // a low roof over the water: no room to stand on it
  const was = a.onWater;
  a.onWater = top !== null;
  if (a.onWater) {
    b.y = top; b.vy = 0; b.onGround = true; player.fallDistance = 0; a.surfaceY = top;
    if (!was) a.events.push({type: "water_land", x: b.x, y: b.y, z: b.z});
  }
  a.lastY = b.y;
}

/**
 * Command. Water Walking Boots, after the body has moved: gravity pulled it a hair below the surface and the move left `onGround` false, so it is put
 * back on the surface and counts as standing (footsteps, no landing). A jump this frame (rising speed) is left alone.
 *
 * @param {object} player - needs body {y, vy, onGround} and air {onWater, surfaceY}
 */
export function settleOnWater(player) {
  const b = player.body, a = player.air;
  if (!a.onWater || b.vy > 0) return;
  b.y = a.surfaceY; b.vy = 0; b.onGround = true;
}

/**
 * Command. The gear that acts in the air, after the frame's vertical speed is set: the Jump Boots' sound, the Umbrella's slow fall (a fall at its
 * speed is no fall), the Jump Bottle's extra jump, Rocket Boots' burst, and the sounds of claws, skates and speed boots. Queues sound events.
 *
 * @param {object} player - needs body, gear, air, flying, gliding, swimming, sprinting, fallDistance
 * @param {object} env - physics.js `surroundings` of this frame
 * @param {{press: boolean, held: boolean, jumpSpeed: number, dt: number}} now - jump went down this frame, jump is held, the take-off speed of a
 *   ground jump with this gear (blocks per second), seconds of the frame
 */
export function stepAirGear(player, env, {press, held, jumpSpeed, dt}) {
  const b = player.body, a = player.air, g = player.gear;
  const note = type => a.events.push({type, x: b.x, y: b.y, z: b.z});
  const free = !player.gliding && !player.flying && !player.swimming && !a.clawing && !env.water && !env.lava && !env.climb;
  const tookOff = a.grounded && !b.onGround && b.vy > 0; // this frame's press was the jump off the ground
  if (tookOff && g.jump > 0) note("spring_jump");
  if (player.sprinting && !a.sprinting && g.speed > 0) note("speed_zip");
  // umbrella: falling at its speed is not a fall
  const carried = free && !b.onGround && holdsFall(g, b.vy);
  if (carried) player.fallDistance = 0;
  if (carried && !a.carried) note("umbrella_open");
  a.carried = carried;
  // jump bottle: extra jumps in the air, given back on landing
  const air = airJumpStep(a.jumpsUsed, {press: press && free && !tookOff, grounded: b.onGround}, g.airjumps);
  a.jumpsUsed = air.used;
  if (air.jump) { b.vy = jumpSpeed * AIR_JUMP_SHARE; player.fallDistance = 0; note("air_jump"); }
  // rocket boots: a burst of lift
  if (g.rocket > 0) {
    const r = rocketStep(a.rocket, {press: press && free && !tookOff && !air.jump, held, airborne: free && !b.onGround}, dt);
    a.rocket = r.rocket; a.thrust = r.thrust;
    if (r.started) { player.fallDistance = 0; note("rocket_start"); }
    if (r.thrust) { b.vy = rocketLift(b.vy, dt); player.fallDistance = 0; }
    if (r.ended) note("rocket_end");
  } else if (a.rocket !== IDLE_ROCKET) { a.rocket = IDLE_ROCKET; a.thrust = false; }
  // claws on a wall, skates on ice: a sound now and then
  a.clawTime = a.clawing ? a.clawTime + dt : CLAW_SOUND_PERIOD;
  if (a.clawing && a.clawTime >= CLAW_SOUND_PERIOD) { a.clawTime = 0; note("claw_grip"); }
  const skating = g.skate > 0 && b.onGround && !!env.under?.slip && Math.hypot(b.vx, b.vz) > SKATE_SOUND_SPEED;
  a.skateTime = skating ? a.skateTime + dt : SKATE_SOUND_PERIOD;
  if (skating && a.skateTime >= SKATE_SOUND_PERIOD) { a.skateTime = 0; note("skate_scrape"); }
  a.grounded = b.onGround; a.sprinting = player.sprinting;
}
