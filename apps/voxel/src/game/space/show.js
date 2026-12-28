/**
 * The yard's show ship: a shuttle that now and then comes down on the second pad of the launch yard, waits, and lifts off again, so a ship is
 * seen (and heard, and felt as a tremble) from the spawn: something goes up into the sky before anyone has told you ships exist.
 *
 * Coming down and climbing it is only drawn (no blocks, like the ships overhead in traffic.js: one draw call and a few particles). On the ground,
 * parked and warming its engines, it is a real ship of blocks (crew/hull.js): solid, with steps and a door, and the console can be taken. It follows
 * a cycle of time since the yard was built (`showState`), so it needs no saved state and the first landing comes at once, with two holds: it hovers
 * rather than come down on the player, and it does not lift off while the player is aboard or in its exhaust (the clock waits).
 */
import * as THREE from "three";
import {skyState} from "../render.js";
import {quatFromYaw} from "../assembly/math.js";
import {shuttleBlocks, SHIP_TYPES, emitExhaust, emitDust, DUST_HEIGHT} from "./ship.js";
import {shipGeometry} from "./traffic.js";
import {EngineVoice, remoteMix, engineMix, panAt, FAR_RANGE} from "./engine.js";
import {restingY} from "./yard.js";
import {engineShake} from "./shake.js";
import {buildVisitor, playerInZone, parkedOn, flownByPlayer, release, standsOn, LANDING_CLEAR} from "./crew/hull.js";
import {Crew} from "./crew/index.js";
import {useSeat, RIDE} from "./crew/ride.js";

/**
 * Seconds of each part of the cycle: coming down, parked, engines up, climbing, away. The cycle repeats from the start of the coming down. A landed ship
 * stays 3 minutes (long enough to walk to it from anywhere in the yard and look it over); with one pad that makes a landing about every 5 minutes.
 */
export const SHOW = {descent: 30, park: 180, ignite: 7, ascent: 36, away: 45};
/** Climb: height = (CLIMB_BASE / CLIMB_GROWTH) * (e^(CLIMB_GROWTH * s) - 1), the same law as a flown ship's climb (flight.js: 14 blocks per second, growing 0.08 per block). */
const CLIMB_BASE = 14, CLIMB_GROWTH = 0.08;
/** Blocks the ship drifts sideways per block of height gained, along its heading. */
const DRIFT = 0.3;
/** The ship is not drawn above this height (blocks): at a few pixels it is noise. */
const SIGHT_HEIGHT = 3200;
/** A coming ship hovers this high (blocks) while the player stands within LANDING_CLEAR of the pad, instead of coming down on them. */
const HOVER_HEIGHT = 30;
/** Nothing is done (no drawing, no sound) while the player is farther than this from the pad (blocks). */
const ACTIVE_RANGE = FAR_RANGE;
/** Engine power: the lowest while coming down and climbing, and the burn of the last moments before touchdown and the first of the climb. */
const POWER_LOW = 0.6, POWER_HIGH = 1;
/** Seconds between puffs of exhaust at full power, and the climb speed (blocks per second) the exhaust trails behind. */
const EXHAUST_PERIOD = 0.05, TRAIL_SPEED = 30;
/** Light on the ship's colours at night (a drawn ship has no lighting pass), and the day brightness it follows. */
const NIGHT_LIGHT = 0.3;

/** Seconds of one full cycle. */
export const SHOW_CYCLE = SHOW.descent + SHOW.park + SHOW.ignite + SHOW.ascent + SHOW.away;

/**
 * Pure function. Height over the pad after s seconds of climbing.
 * @example climbHeight(0) // 0
 * @example Math.round(climbHeight(20)) // 681
 */
export const climbHeight = s => CLIMB_BASE / CLIMB_GROWTH * (Math.exp(CLIMB_GROWTH * s) - 1);

/**
 * Pure function. What the show ship does at a time since the yard was built: the part of the cycle, its height over the pad, how far along its
 * heading it has drifted, the engine power 0..1, and whether it is drawn.
 *
 * @param {number} t - seconds since the yard was built (the cycle starts with a ship coming down)
 * @returns {{phase: "descent"|"park"|"ignite"|"ascent"|"away", height: number, along: number, power: number, shown: boolean}}
 * @example showState(0).phase // "descent" (a ship arrives at once)
 * @example showState(SHOW.descent + 1).height // 0 (parked)
 * @example showState(SHOW.descent + SHOW.park + SHOW.ignite + 5).phase // "ascent"
 */
export function showState(t) {
  const c = ((t % SHOW_CYCLE) + SHOW_CYCLE) % SHOW_CYCLE, d = SHOW.descent, p = d + SHOW.park, i = p + SHOW.ignite, a = i + SHOW.ascent;
  const at = height => ({height, along: height * DRIFT});
  if (c < d) { // coming down: the climb law backwards, slowed to nothing at touchdown
    const left = 1 - c / d, s = SHOW.ascent * left ** 1.5;
    return {phase: "descent", ...at(climbHeight(s)), power: POWER_LOW + (POWER_HIGH - POWER_LOW) * (1 - left), shown: true};
  }
  if (c < p) return {phase: "park", ...at(0), power: 0, shown: true};
  if (c < i) return {phase: "ignite", ...at(0), power: POWER_HIGH * (c - p) / SHOW.ignite, shown: true};
  if (c < a) { const h = climbHeight(c - i); return {phase: "ascent", ...at(h), power: POWER_HIGH + (POWER_LOW - POWER_HIGH) * Math.min(1, h / SIGHT_HEIGHT), shown: h < SIGHT_HEIGHT}; }
  return {phase: "away", ...at(0), power: 0, shown: false};
}

export class ShowShip {
  /**
   * @param {object} game
   * @param {{x: number, y: number, z: number}} pad - the show pad's middle and floor height
   * @param {number} heading - yaw of the ship on the pad and its way off (radians, 0 faces north)
   */
  constructor(game, pad, heading) {
    this.g = game; this.pad = pad; this.heading = heading; this.t = 0; this.state = showState(0); this.voice = null; this.exhaustClock = 0;
    /** The real ship of blocks while one stands on the pad (crew/hull.js), else null; the number of the cycle whose ship the player took; the cycle a hold was announced in. */
    this.asm = null; this.taken = -1; this.told = -1;
    /** The paid ride in progress (crew/ride.js), or null; seconds this ship has run (the fare stands until `fareUntil` on this clock). While a ride runs the visit's clock stands still. */
    this.ride = null; this.clock = 0; this.fareUntil = -Infinity;
    /** The astronauts of each landing (crew/index.js): they step out of the real ship, and the takeoff waits for them. */
    this.crew = new Crew(game, this);
    /** Whether the ship hovered this step (see `holds`): it burns without shaking the view. */
    this.hovering = false;
    this.mesh = new THREE.Mesh(shipGeometry(shuttleBlocks()), new THREE.MeshBasicMaterial({vertexColors: true}));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    game.renderer.scene.add(this.mesh);
  }

  /** Query. Distance (blocks) from the player to the pad. */
  distance() { const b = this.g.player.body, p = this.pad; return Math.hypot(b.x - p.x, b.z - p.z); }

  /**
   * Command. One step: the cycle's clock (it may wait, see `holds`), the ship's place (drawn in the air, a real ship on the ground), its exhaust
   * and dust, the sound and the tremble.
   * @param {number} dt - seconds
   */
  update(dt) {
    const g = this.g, d = this.distance(), active = d < ACTIVE_RANGE;
    this.clock += dt;
    if (this.asm && (this.asm.dead || flownByPlayer(g, this.asm))) { this.endRide(); this.letGo(); }
    if (this.ride) { this.rideStep(dt); return; }
    const foreign = active && parkedOn(g, this.pad) || this.taken === this.cycle(); // a ship of the player's stands on the pad (or took off from it): no visitor this cycle
    if (!active || !this.holds(dt, foreign)) this.t += dt;
    const s = this.state = showState(this.t), grounded = s.phase === "park" || s.phase === "ignite";
    this.keepSolid(active && grounded && !foreign && !g.space.inSpace);
    this.crew.update(dt, s.phase, this.asm, d, this.t % SHOW_CYCLE - SHOW.descent, this.cycle());
    const shown = active && s.shown && !foreign && !g.space.inSpace;
    this.mesh.visible = shown && !this.asm;
    this.hear(shown ? s : {...s, power: 0}, d);
    if (!shown) return;
    const {pad} = this, up = restingY(pad.y), dir = [-Math.sin(this.heading), -Math.cos(this.heading)];
    const x = pad.x + dir[0] * s.along, y = up + s.height, z = pad.z + dir[1] * s.along;
    if (this.mesh.visible) {
      const shade = NIGHT_LIGHT + (1 - NIGHT_LIGHT) * skyState(g.timeOfDay).day;
      this.mesh.material.color.setScalar(shade);
      this.mesh.position.set(x, y, z); this.mesh.quaternion.set(...quatFromYaw(this.heading));
    }
    if (s.power > 0) this.burn(dt, s, [x, y, z]);
  }

  /** Query. The number of the cycle the clock is in. */
  cycle() { return Math.floor(this.t / SHOW_CYCLE); }

  /**
   * Command. One step of a paid ride (crew/ride.js): the real ship flies, so the drawn ship, the cycle's clock and the crew all stand still. The engine's
   * sound is the pilot's own mix (the player sits in the ship); the view trembles at the lift-off. When the ride is over the ship is on the pad again
   * and waits there a little (the clock is set back into the park), or, if it came down elsewhere, it is the player's ship from then on.
   * @param {number} dt - seconds
   */
  rideStep(dt) {
    const g = this.g, ride = this.ride;
    this.mesh.visible = false;
    if (ride.update(dt)) { this.hearRide(); g.shakeView(engineShake({distance: 0, height: ride.height(), power: this.asm.controller.thrust})); return; }
    this.ride = null;
    this.voice?.dispose(); this.voice = null;
    if (standsOn(this.asm, this.pad)) this.t = this.cycle() * SHOW_CYCLE + SHOW.descent + RIDE.returnPark;
    else this.letGo();
  }

  /** Command. The ride's engine sound: the mix a pilot hears (engine.js engineMix), from inside the ship. */
  hearRide() {
    const g = this.g, I = g.audio.internals;
    if (!I || !g.audio.running) return;
    const asm = this.asm, c = asm.controller;
    this.voice ??= new EngineVoice(I, I.bus.sfx);
    this.voice.set(engineMix({thrust: c.thrust, air: 1 - g.space.skyShare(asm.pos[1], null), speed: Math.hypot(...asm.speed), boost: false}), 0, I.now());
  }

  /** Command. The autopilot lets go of the ship (the player took the console, or the world is going away). */
  endRide() { this.ride?.end(); this.ride = null; }

  /**
   * Query. Whether the clock waits this step (a ship that is shown only; `foreign` ships never wait):
   * a coming ship hovers above the pad while the player stands within LANDING_CLEAR of it; a parked ship does not start its engines while the
   * player is aboard or in its exhaust (and, with an engine already warming, goes back to waiting if the player steps in).
   *
   * @param {number} dt - seconds @param {boolean} foreign
   * @returns {boolean}
   */
  holds(dt, foreign) {
    if (foreign) return false;
    const g = this.g, s = this.state, next = showState(this.t + dt), b = g.player.body;
    if (s.phase === "descent" && next.height < HOVER_HEIGHT) {
      if (Math.hypot(b.x - this.pad.x, b.z - this.pad.z) >= LANDING_CLEAR) return false;
      this.tell("A shuttle is coming in. Step off the pad");
      this.hovering = true;
      return true;
    }
    const waiting = this.asm && playerInZone(this.asm, b);
    if (s.phase === "ignite" && waiting) { this.t = SHOW.descent + SHOW.park - 0.001; return true; } // the player stepped aboard with the engines warming: they stop
    if (s.phase === "park" && next.phase === "ignite" && this.crew.outside()) return true; // the crew is still out: the engines wait for them
    if (s.phase === "park" && next.phase === "ignite" && waiting) { this.tell("The shuttle waits while you are aboard or behind it"); return true; }
    return false;
  }

  /** Command. Says a line once per cycle (a hold lasts many steps). @param {string} line */
  tell(line) { if (this.told !== this.cycle()) { this.told = this.cycle(); this.g.say(line); } }

  /** Command. Stands the real ship on the pad while `want`, and takes it down when not (it is then drawn, or nobody is near). */
  keepSolid(want) {
    const g = this.g;
    if (want && !this.asm) { this.asm = buildVisitor(g, this.pad, this.heading); this.asm.onSeat = () => useSeat(this); }
    else if (!want && this.asm) { g.assemblies.remove(this.asm); this.asm = null; }
  }

  /** Command. The player took the helm of the visiting ship (or it was removed): it is theirs now, and this cycle's ship is gone from the show. */
  letGo() {
    if (!this.asm.dead) release(this.asm);
    this.asm = null; this.taken = this.cycle();
  }

  /** Command. Exhaust (and dust near the ground) from the nozzles, at the ship's own pace; a tremble of the view near the pad. */
  burn(dt, s, at) {
    const g = this.g, c = Math.cos(this.heading), n = Math.sin(this.heading);
    if (!this.hovering) g.shakeView(engineShake({distance: this.distance(), height: s.height, power: s.power})); // felt only near the engines (shake.js); a hovering ship waits and does not shake the view
    this.hovering = false;
    this.exhaustClock += dt * s.power;
    if (this.exhaustClock < EXHAUST_PERIOD) return;
    this.exhaustClock = 0;
    const toWorld = p => [at[0] + p[0] * c + p[2] * n, at[1] + p[1], at[2] - p[0] * n + p[2] * c], back = [n, 0, c];
    emitExhaust(g, {thrusters: SHIP_TYPES.shuttle.thrusters, toWorld, back, vel: [0, s.phase === "ascent" ? TRAIL_SPEED : 0, 0], thrust: s.power});
    if (s.height < DUST_HEIGHT) emitDust(g, {at: toWorld([0.5, 0, 6]), groundY: this.pad.y, height: s.height, thrust: s.power});
  }

  /** Command. The engine's sound, heard from where the player stands; the voice is made when first needed and let go when far. */
  hear(s, d) {
    const I = this.g.audio.internals;
    if (!I || !this.g.audio.running) return;
    if (!this.voice) { if (s.power <= 0) return; this.voice = new EngineVoice(I, I.bus.sfx); }
    const l = I.listener, at = this.at(s), pan = panAt(l, at[0], at[2]);
    this.voice.set(remoteMix(s.power, Math.hypot(at[0] - l.x, at[1] - l.y, at[2] - l.z)), pan, I.now());
    if (s.phase === "away" || d > ACTIVE_RANGE) { this.voice.dispose(); this.voice = null; }
  }

  /** Query. The ship's world position in a state. */
  at(s) {
    const {pad} = this, dir = [-Math.sin(this.heading), -Math.cos(this.heading)];
    return [pad.x + dir[0] * s.along, restingY(pad.y) + s.height, pad.z + dir[1] * s.along];
  }

  /** Command. Frees the mesh, the voice and the visiting ship. */
  dispose() {
    this.endRide();
    this.crew.dispose();
    if (this.asm && !this.asm.dead) this.g.assemblies.remove(this.asm);
    this.asm = null;
    this.g.renderer.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose();
    this.voice?.dispose(); this.voice = null;
  }
}
