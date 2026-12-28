/**
 * Sitting on furniture. Use (right button) on a block with a `seat` height sits the player down, facing the way the piece faces.
 * The seat is a pin on the body (`player.seat`), not the zip line lock, so the HUD stays quiet. Any move key stands the player up.
 */
import {blocks} from "../blocks.js";
import {seatPose, HELM_EYE_DROP} from "../assembly/pilot.js";
import {multiblockInfo} from "../multiblock/define.js";

/** How far the eye sinks when seated, in blocks. */
export const SEAT_EYE_DROP = 0.6;
/** Standing up lifts the body this much, so it clears the seat block. */
const STAND_LIFT = 0.1;
const QUARTER_TURN = Math.PI / 2;

/**
 * Pure function. The facing (0 n, 1 e, 2 s, 3 w) a furniture block key carries.
 *
 * @example facingOfKey("chair_oak@2") // 2
 * @example facingOfKey("chair_oak") // 0
 */
export const facingOfKey = key => Number(key.split("@")[1] ?? 0);

/**
 * Pure function. Seat pin for a block: body position (the middle of the seat top) and the yaw that looks out of the piece's front.
 *
 * @param {{key: string, seat: number}} def - furniture block def
 * @param {{x: number, y: number, z: number}} t - block position
 * @returns {{x: number, y: number, z: number, yaw: number}}
 * @example seatPin({key: "chair_oak@1", seat: 8}, {x: 4, y: 10, z: 6}) // {x: 4.5, y: 10.5, z: 6.5, yaw: -Math.PI / 2}
 */
export const seatPin = (def, t) => ({x: t.x + 0.5, y: t.y + def.seat / 16, z: t.z + 0.5, yaw: -(multiblockInfo(def.id)?.facing ?? facingOfKey(def.key)) * QUARTER_TURN}); // a part of a long sofa or bench carries its facing in the multiblock table, not in its key

/**
 * Command. Sits the player on the targeted block when it has a seat. Returns whether it did (so `use` can stop).
 *
 * @param {object} g - game (reads `player`, calls `say`)
 * @param {{id: number, x: number, y: number, z: number}} t - targeted block
 */
export function sitOn(g, t) {
  const def = blocks[t.id], p = g.player;
  if (!def.seat) return false;
  const pin = seatPin(def, t);
  p.seat = {x: pin.x, y: pin.y, z: pin.z};
  p.yaw = pin.yaw;
  p.teleport(pin.x, pin.y, pin.z);
  g.sound("chair_scrape", pin.x, pin.y, pin.z);
  g.say("Sitting. Move to stand up");
  return true;
}

/** Command. Stands the player up (lifts the body off the seat). */
export function standUp(p) { p.seat = null; p.body.y += STAND_LIFT; }

/**
 * Command. Sits the player on a seat block of an assembly (a ship). The pin is the same `player.seat`, but it carries the assembly and the seat's
 * local point, and `followSeat` moves it with the assembly every step, so the seat rides along. Facing is the assembly's nose.
 *
 * @param {object} g - game @param {object} asm - the assembly
 * @param {{id: number, x: number, y: number, z: number}} t - the targeted block, in the assembly's local cells
 */
export function sitInAssembly(g, asm, t) {
  const def = blocks[t.id], p = g.player, local = [t.x + 0.5, t.y + def.seat / 16, t.z + 0.5], at = asm.toWorld(local);
  p.seat = {x: at[0], y: at[1], z: at[2], asm, local};
  p.body.ride = null; // the pin carries the body now: the ride's own turn of the view (assembly/manager.js) would turn it twice
  p.yaw = asm.yaw;
  p.teleport(...at);
  g.sound("chair_scrape", at[0], at[1], at[2]);
  g.say("Sitting. Move to stand up");
}

/**
 * Command. Moves the seat pin of a player seated in an assembly to where the seat is now, and turns the view with the assembly. Called by the
 * assembly manager each step after the assemblies moved and before the player's own step reads the pin. An assembly that is gone stands the player up.
 * @param {object} p - the player
 */
export function followSeat(p) {
  const s = p.seat;
  if (!s?.asm) return;
  if (s.asm.dead) { standUp(p); return; }
  const steered = Boolean(s.helm && s.asm.controller?.aim); // a craft the mouse steers turns toward the look: the look stays
  const pose = seatPose(s.asm, s.local, {yaw: p.yaw, yawDelta: s.asm.yawDelta ?? 0, steered}); // yawDelta is undefined until the assembly has stepped once
  s.x = pose.x; s.y = pose.y; s.z = pose.z; p.yaw = pose.yaw;
}

/**
 * Command. The player takes the pilot's seat of a craft: the body goes to the seat (the controller's `seat`, else where the player stands) and is pinned there in the craft's frame
 * until the helm is let go (`Assemblies.update` ends the pin when the helm is gone). The eye stays at standing height.
 *
 * @param {object} p - the player @param {object} asm - the craft (an assembly) @param {number[]} local - the seat's feet point in the craft's frame
 */
export function pinToHelm(p, asm, local) {
  const at = asm.toWorld(local);
  p.seat = {x: at[0], y: at[1], z: at[2], asm, local, helm: true, eyeDrop: HELM_EYE_DROP};
  p.body.ride = null; // the pin carries the body: a ride would carry it a second time
  p.teleport(...at);
}

/** Pure function. How far the eye sinks for a seat pin (0 for none). @example eyeDropOf({}) // 0.6 @example eyeDropOf({eyeDrop: 0}) // 0 @example eyeDropOf(null) // 0 */
export const eyeDropOf = seat => seat ? seat.eyeDrop ?? SEAT_EYE_DROP : 0;
