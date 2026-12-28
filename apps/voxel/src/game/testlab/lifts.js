/**
 * Moving platforms of the annex, built on the assembly system: the lifts between floors and the shuttle of chamber 7.
 * Each is a 3 x 3 plate of lift blocks (an assembly the player can ride) that the runtime drives by setting its velocity and
 * snapping it to its stops. Nothing here is saved: the plan makes them again.
 */
import {ID} from "../blocks.js";
import {labCue} from "./cues.js";
import {LIFT_WAIT, LIFT_SPEED, LIFT_CALL_WAIT, LIFT_ROOM_HALF, SHUTTLE_SPEED, SHUTTLE_DWELL, DEEP_LIFT_SPEED} from "./constants.js";

/** How far above the plate top (blocks) a pair of feet still counts as standing on it. */
const STAND_HEIGHT = 0.6;
/** Rooms above and below a stop count this high (blocks over the floor). */
const ROOM_HEIGHT = 6;
/** The motor loop (a 2.8 s sound) is played again every RUN_PERIOD seconds, so each play overlaps the last; wind is played on the same beat. */
const RUN_PERIOD = 2.2;
/** Blocks between two joints of the shaft (the height of a tier, constants.js TIER_Y): a clunk goes by at each. */
const JOINT_SPACING = 13;
/** Seconds between two rattles of the car: a random time within this range. */
const RATTLE_GAP = [3, 7];
/** Where in a trip the motor is at its highest pitch: it rises over the first RAMP_UP of the way and falls over the last RAMP_DOWN. */
const RAMP_UP = 0.2, RAMP_DOWN = 0.25;
/** Motor pitch at the start and end of a trip, and how far above that it climbs at cruise; its volume at the ends (1 at cruise). */
const PITCH_ENDS = 0.85, PITCH_RISE = 0.3, VOLUME_ENDS = 0.55;
/**
 * Pure function. How far into its cruise a trip is: 0 at either end, 1 from RAMP_UP to 1 - RAMP_DOWN of the way.
 *
 * @param {number} progress - 0..1 of the trip travelled
 * @returns {number} 0..1
 *
 * @example cruise(0) // 0
 * @example cruise(0.5) // 1
 * @example cruise(0.1) // 0.5
 * @example cruise(0.875) // 0.5
 */
export const cruise = progress => Math.max(0, Math.min(1, progress / RAMP_UP, (1 - progress) / RAMP_DOWN));

/**
 * Pure function. The motor's pitch (a playback rate) and volume at a point of a trip: low and soft at the ends, higher and fuller at cruise.
 *
 * @param {number} progress - 0..1 of the trip travelled
 * @returns {{pitch: number, volume: number}}
 *
 * @example motorAt(0) // {pitch: 0.85, volume: 0.55}
 * @example motorAt(0.5) // {pitch: 1.15, volume: 1}
 */
export const motorAt = progress => { const c = cruise(progress); return {pitch: PITCH_ENDS + PITCH_RISE * c, volume: VOLUME_ENDS + (1 - VOLUME_ENDS) * c}; };

/**
 * Pure function. How loud the wind in the shaft is for a car moving at `speed` blocks per second, at a point of the trip: the Deep Lift at cruise is 1.
 *
 * @param {number} speed - blocks per second
 * @param {number} progress - 0..1 of the trip travelled
 * @returns {number}
 *
 * @example windAt(11, 0.5) // 1
 * @example windAt(5.5, 0.5) // 0.25
 */
export const windAt = (speed, progress) => (speed / DEEP_LIFT_SPEED) ** 2 * cruise(progress);

/**
 * Command. Makes a 3 x 3 plate assembly of lift blocks whose lower corner cell is (x0, y, z0).
 *
 * @param {object} game
 * @param {number} x0 @param {number} y @param {number} z0 - world cell of the plate's lowest corner
 * @param {number} side - cells per side
 * @param {string} name
 * @returns {object} the assembly (not saved: `owner` is set)
 */
export function makePlate(game, x0, y, z0, side, name) {
  const cells = [];
  for (let dz = 0; dz < side; dz++) for (let dx = 0; dx < side; dx++) cells.push([x0 + dx, y, z0 + dz, ID.lab_lift]);
  const asm = game.assemblies.createAssembly(cells, [x0, y, z0], {kind: "labplate", name});
  asm.owner = "testlab";
  return asm;
}

/**
 * Pure function. Whether feet at (x, y, z) stand on a plate whose lower corner is `pos` and whose side is `side` cells.
 *
 * @example standsOn([10, 5, 20], 3, [11.5, 6, 21.5]) // true
 * @example standsOn([10, 5, 20], 3, [14, 6, 21.5]) // false
 */
export const standsOn = (pos, side, [x, y, z]) => x >= pos[0] && x <= pos[0] + side && z >= pos[2] && z <= pos[2] + side && y >= pos[1] + 1 - 0.2 && y <= pos[1] + 1 + STAND_HEIGHT;

export class Lift {
  /**
   * @param {object} game
   * @param {{name: string, x: number, z: number, half: number, yTopFloor: number, yBotFloor: number, cells: number}} spec - from the plan
   */
  constructor(game, spec) {
    this.g = game; this.spec = spec;
    this.side = spec.cells;
    this.x0 = spec.x - spec.half; this.z0 = spec.z - spec.half;
    /** plate heights (the plate's lower face): the plate lies one under the floor surface it serves */
    this.topY = spec.yTopFloor - 1; this.botY = spec.yBotFloor - 1;
    this.asm = makePlate(game, this.x0, this.topY, this.z0, this.side, `Lift ${spec.name}`);
    this.at = "top"; this.moving = null; this.wait = 0; this.call = 0;
    /** Seconds until the next motor, wind and rattle sounds; the trip's start (y) and its joint count so far, for the joint clunks. */
    this.runIn = 0; this.rattleIn = 0; this.startY = 0; this.joints = 0;
    /** A rider must step off after an arrival before the plate takes them back (else it would shuttle forever). */
    this.armed = true;
  }

  /** Query. The middle of the plate's top: where the car's sounds come from. */
  get centre() { return [this.pos[0] + this.side / 2, this.pos[1] + 1, this.pos[2] + this.side / 2]; }

  /** Query. The middle of a stop's floor at the shaft (where the car stands there, or will). */
  stopAt(stop) { return [this.x0 + this.side / 2, (stop === "top" ? this.spec.yTopFloor : this.spec.yBotFloor) + 0.1, this.z0 + this.side / 2]; }

  /** Query. Plate lower corner. */
  get pos() { return this.asm.pos; }

  /** Query. Whether the player stands in the room at a stop ("top" or "bot"): around the shaft, on that floor. */
  inRoom(stop) {
    const p = this.g.player.body, floor = stop === "top" ? this.spec.yTopFloor : this.spec.yBotFloor;
    return Math.abs(p.x - this.spec.x - 0.5) <= LIFT_ROOM_HALF[0] + this.spec.half && Math.abs(p.z - this.spec.z - 0.5) <= LIFT_ROOM_HALF[1] && p.y >= floor - 0.5 && p.y <= floor + ROOM_HEIGHT;
  }

  /** Command. One frame: ride, call and travel. Returns "up" or "down" the frame a trip starts, else null. */
  update(dt) {
    const p = this.g.player.body, feet = [p.x, p.y, p.z];
    if (this.moving) {
      const target = this.moving === "top" ? this.topY : this.botY, y = this.pos[1];
      const arrived = this.moving === "top" ? y >= target : y <= target;
      if (arrived) { this.asm.setPose([this.x0, target, this.z0]); this.asm.setMotion({vel: [0, 0, 0]}); this.at = this.moving; this.moving = null; this.wait = 0; this.call = 0; this.armed = false; labCue(this.g, "lift_arrive", this.centre); }
      else this.travel(dt, y, target);
      return null;
    }
    const on = standsOn(this.pos, this.side, feet);
    const other = this.at === "top" ? "bot" : "top";
    if (!on) this.armed = true;
    const waited = this.wait, called = this.call;
    this.wait = on && this.armed ? this.wait + dt : 0;
    this.call = !on && this.inRoom(other) ? this.call + dt : 0;
    if (waited === 0 && this.wait > 0) labCue(this.g, "lift_board", this.centre); // the doors chime as you step on
    if (called === 0 && this.call > 0) labCue(this.g, "lift_call", this.stopAt(this.at === "top" ? "bot" : "top")); // ...and when you call it
    if (this.wait >= LIFT_WAIT) return this.send(other);
    if (this.call >= LIFT_CALL_WAIT) return this.send(other);
    return null;
  }

  /** Command. Starts a trip to a stop ("top" or "bot"). Returns the direction word for the caller's sound. */
  send(stop) {
    if (stop === this.at) return null;
    this.moving = stop;
    this.startY = this.pos[1]; this.joints = 0; this.runIn = 0; this.rattleIn = RATTLE_GAP[0];
    labCue(this.g, "lift_depart", this.centre);
    const speed = this.spec.speed ?? LIFT_SPEED; // the Deep Lift is faster (plan.js)
    this.asm.setMotion({vel: [0, stop === "top" ? speed : -speed, 0]});
    return stop === "top" ? "up" : "down";
  }

  /**
   * Command. The sounds of a car on its way: the motor loop and the wind on a beat, a clunk at every joint of the shaft, a rattle now and then.
   *
   * @param {number} dt - seconds
   * @param {number} y - the plate's height now
   * @param {number} target - the plate's height at the end of the trip
   */
  travel(dt, y, target) {
    const progress = Math.min(1, Math.abs(y - this.startY) / Math.abs(target - this.startY)), speed = this.spec.speed ?? LIFT_SPEED, at = this.centre;
    this.runIn -= dt; this.rattleIn -= dt;
    if (this.runIn <= 0) {
      this.runIn = RUN_PERIOD;
      labCue(this.g, "lift_run", at, motorAt(progress));
      labCue(this.g, "lift_wind", at, {volume: windAt(speed, progress)});
    }
    const joints = Math.floor(Math.abs(y - this.startY) / JOINT_SPACING);
    if (joints > this.joints) { this.joints = joints; labCue(this.g, "lift_joint", at); }
    if (this.rattleIn <= 0) { this.rattleIn = RATTLE_GAP[0] + Math.random() * (RATTLE_GAP[1] - RATTLE_GAP[0]); labCue(this.g, "lift_rattle", at); }
  }

  /** Command. Removes the plate. */
  dispose() { this.g.assemblies.remove(this.asm); }
}

export class Shuttle {
  /**
   * @param {object} game
   * @param {{chamber: number, y: number, z: number, west: number, east: number, side: number}} spec - from the plan: `west` is the x of the start centre, `east` the x of the other end
   */
  constructor(game, spec) {
    this.g = game; this.spec = spec;
    const half = spec.side >> 1;
    this.z0 = spec.z - half;
    this.start = spec.west - half; this.end = spec.east - half; // lower corner x at each end
    this.asm = makePlate(game, this.start, spec.y, this.z0, spec.side, "Shuttle");
    this.goal = null; this.dwell = SHUTTLE_DWELL; this.heading = this.end;
  }

  /** Command. One frame: wait at an end, then drive to the other. */
  update(dt) {
    if (this.goal === null) {
      this.dwell -= dt;
      if (this.dwell > 0) return;
      this.goal = this.heading; this.heading = this.goal === this.end ? this.start : this.end;
      this.dir = Math.sign(this.goal - this.asm.pos[0]);
      this.asm.setMotion({vel: [this.dir * SHUTTLE_SPEED, 0, 0]});
      labCue(this.g, "shuttle_depart", this.centre);
      return;
    }
    if ((this.goal - this.asm.pos[0]) * this.dir <= SHUTTLE_SPEED * dt) this.arrive();
  }

  /** Command. Snaps to the end it reached and starts the wait. */
  arrive() {
    this.asm.setPose([this.goal, this.spec.y, this.z0]);
    this.asm.setMotion({vel: [0, 0, 0]});
    this.goal = null; this.dwell = SHUTTLE_DWELL;
    labCue(this.g, "shuttle_arrive", this.centre);
  }

  /** Query. The middle of the plate's top. */
  get centre() { return [this.asm.pos[0] + this.spec.side / 2, this.asm.pos[1] + 1, this.asm.pos[2] + this.spec.side / 2]; }

  /** Command. Removes the plate. */
  dispose() { this.g.assemblies.remove(this.asm); }
}
