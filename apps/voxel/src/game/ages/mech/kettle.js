/**
 * Kettle Isles machines. One boiler makes pressure (one unit per PRESSURE_SECONDS, up to PRESSURE_MAX). In the Pressure Hall the
 * selector dial picks a machine and the release wheel sends one unit of steam into its tank. The machines:
 *   bridge  - lowers the drawbridge (latches: one unit, once)
 *   rotunda - holds up to two units; the lever inside turns the room a quarter turn per unit (the east door needs two turns)
 *   tram    - holds one unit; the station lever rides the car over the sea; the dock pump gives a unit back for the return
 *   gate    - opens the sea gate for good so the sub can leave its slip
 * Lamps tell the state everywhere: the hall (pressure, selection, tanks) and at each machine.
 */
import {AgeRuntime} from "./base.js";
import {putBlock, setLamp} from "./util.js";
import {RailCar} from "../vehicles.js";
import {bridgeCells, trackY, rotateOffset, ROTUNDA_CUBE} from "../gen/kettleShapes.js";
import {KETTLE_BRIDGE, KETTLE_HALL, KETTLE_MACHINES, KETTLE_TRAM, KETTLE_SUB, KETTLE_ROTUNDA, KETTLE_DOME} from "../layouts.js";

/** Seconds for one unit of boiler pressure, and the most the boiler holds. */
const PRESSURE_SECONDS = 12, PRESSURE_MAX = 3;
/** Units each tank holds. */
const TANK_CAP = {bridge: 1, rotunda: 2, tram: 1, gate: 1};
/** Seconds between drawbridge steps. */
const BRIDGE_STEP_SECONDS = 0.45;
/** Tram and sub cruising speed, blocks per second. */
const TRAM_SPEED = 7, SUB_SPEED = 6;
/** Seconds the screen is covered while the rotunda turns (the cover is half this long on each side of the turn). */
const TURN_COVER = 0.7;
/** The car sits this far above the rail surface. */
const CAR_LIFT = 0.3;

const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const AIR = 0;

/** Pure function. The tram's path: every rail column from the station to the dock. @example tramPath()[0][0] // 108 */
export function tramPath() {
  const pts = [];
  for (let x = KETTLE_TRAM.x0; x <= KETTLE_TRAM.x1; x += 2) pts.push([x + 0.5, trackY(x) + CAR_LIFT, KETTLE_TRAM.z + 0.5]);
  return pts;
}

export class KettleRuntime extends AgeRuntime {
  constructor(game, state) {
    super(game);
    const s = state ?? {};
    this.pressure = s.pressure ?? PRESSURE_MAX; this.pt = 0;
    this.sel = s.sel ?? 0;
    this.tanks = s.tanks ?? {bridge: 0, rotunda: 0, tram: 0, gate: 0};
    this.bridgeStep = s.bridgeStep ?? 0; this.bridgeTarget = this.bridgeStep; this.bridgeTimer = 0;
    this.rot = s.rot ?? 0;
    this.gateOpen = s.gateOpen ?? false;
    this.tramAt = s.tramAt ?? "station"; this.subAt = s.subAt ?? "slip";
    this.turning = false;
    this.tram = new RailCar(game, {path: tramPath(), speed: TRAM_SPEED, size: [1.8, 1.5, 2.6], color: "#2f8a86", trim: "#d29a46", skin: "metal"});
    if (this.tramAt === "dock") this.tram.s = this.tram.length; this.tram.place();
    this.sub = new RailCar(game, {path: KETTLE_SUB.path, speed: SUB_SPEED, size: [1.8, 1.5, 2.8], color: "#c8783a", trim: "#e8d6a0", sealed: true, skin: "metal"});
    if (this.subAt === "dome") this.sub.s = this.sub.length; this.sub.place();
  }

  toJSON() { return {pressure: this.pressure, sel: this.sel, tanks: this.tanks, bridgeStep: this.bridgeStep, rot: this.rot, gateOpen: this.gateOpen, tramAt: this.tramAt, subAt: this.subAt}; }
  dispose() { this.tram.dispose(); this.sub.dispose(); }

  update(dt) {
    this.tickTimers(dt);
    if (!this.synced) { this.synced = true; this.sync(); }
    this.pt += dt;
    if (this.pt >= PRESSURE_SECONDS) { this.pt = 0; if (this.pressure < PRESSURE_MAX) { this.pressure++; this.sync(); } }
    if (this.bridgeStep !== this.bridgeTarget) {
      this.bridgeTimer -= dt;
      if (this.bridgeTimer <= 0) { this.bridgeTimer = BRIDGE_STEP_SECONDS; this.stepBridge(); }
    }
    this.tram.update(dt); this.sub.update(dt);
  }

  /** Command. Lights the lamps in the hall and at the machines to match the state. */
  sync() {
    const w = this.g.world, h = KETTLE_HALL;
    h.pressureLamps.forEach((p, i) => setLamp(w, p, this.pressure > i));
    h.selectLamps.forEach((p, i) => setLamp(w, p, this.sel === i));
    KETTLE_MACHINES.forEach((m, i) => setLamp(w, h.tankLamps[i], m === "bridge" ? this.bridgeStep === KETTLE_BRIDGE.steps : m === "gate" ? this.gateOpen : this.tanks[m] > 0));
    for (const p of KETTLE_TRAM.lamps) setLamp(w, p, this.tanks.tram > 0);
    for (const p of KETTLE_SUB.lamps) setLamp(w, p, this.gateOpen);
    const r = KETTLE_ROTUNDA, y = r.floor + 6;
    for (const [dx, dz] of [[-3, -3], [3, -3], [3, 3], [-3, 3]]) setLamp(w, [r.x + dx, y, r.z + dz], this.tanks.rotunda > 0);
  }

  use(kind, t, def) {
    const pos = [t.x, t.y, t.z], g = this.g;
    if (kind === "dial") { this.sel = def.ageIndex; this.sync(); g.sound("lever_clunk", t.x + 0.5, t.y + 0.5, t.z + 0.5); this.say(`Selected: ${["the bridge", "the turning room", "the tram", "the sea gate"][this.sel]}`); return true; }
    if (kind === "release") return this.release(pos);
    if (kind === "lever") return this.lever(pos);
    return false;
  }

  /** Command. The release wheel: one unit of pressure into the selected tank. */
  release(pos) {
    const m = KETTLE_MACHINES[this.sel];
    this.soundAt("gear_turn", pos);
    if (this.pressure < 1) { this.say("The gauge is empty. The boiler needs a while."); return true; }
    if (m === "bridge" && this.bridgeStep > 0) { this.say("The bridge is already down."); return true; }
    if (m === "gate" && this.gateOpen) { this.say("The sea gate is already open."); return true; }
    if (this.tanks[m] >= TANK_CAP[m] && m !== "bridge" && m !== "gate") { this.say("That tank is full."); return true; }
    this.pressure--;
    this.soundAt("steam_hiss", pos);
    if (m === "bridge") { this.bridgeTarget = KETTLE_BRIDGE.steps; this.bridgeTimer = 0; this.say("Steam goes into the bridge. It groans."); }
    else if (m === "gate") { this.openGate(); }
    else { this.tanks[m]++; this.say(m === "rotunda" ? `The turning room holds ${this.tanks.rotunda} of ${TANK_CAP.rotunda}.` : "The tram's tank is full."); }
    this.sync();
    return true;
  }

  /** Command. One step of the drawbridge: erases the old cells and draws the new ones. */
  stepBridge() {
    const w = this.g.world, next = this.bridgeStep + Math.sign(this.bridgeTarget - this.bridgeStep);
    const keep = new Set(bridgeCells(next).map(c => c.slice(0, 3).join()));
    for (const [x, y, z] of bridgeCells(this.bridgeStep)) if (!keep.has(`${x},${y},${z}`)) putBlock(w, x, y, z, AIR);
    for (const [x, y, z, kind] of bridgeCells(next)) putBlock(w, x, y, z, kind === 0 ? "iron_plate" : "copper_hull");
    this.bridgeStep = next;
    this.g.sound("bridge_groan", KETTLE_BRIDGE.x + 0.5, KETTLE_BRIDGE.y + 2, KETTLE_BRIDGE.z0 - 8);
    if (next === this.bridgeTarget) { this.soundAt("lever_clunk", [KETTLE_BRIDGE.x, KETTLE_BRIDGE.y, KETTLE_BRIDGE.z0 - 12]); this.sync(); }
  }

  /** Command. Opens the sea gate for good (removes its bars). */
  openGate() {
    for (const [x, y, z] of KETTLE_SUB.gate) putBlock(this.g.world, x, y, z, AIR);
    this.gateOpen = true; this.soundAt("bridge_groan", KETTLE_SUB.lever); this.say("Far off, a gate scrapes open.");
  }

  /** Command. A lever: the rotunda's, the tram's station lever, the dock pump, the sub's lever or the dome's. */
  lever(pos) {
    const g = this.g;
    if (same(pos, KETTLE_ROTUNDA.lever)) return this.turnRoom();
    if (same(pos, KETTLE_TRAM.lever)) return this.tramLever("station");
    if (same(pos, KETTLE_TRAM.pump)) return this.tramLever("dock");
    if (same(pos, KETTLE_SUB.lever)) return this.subLever("slip");
    if (same(pos, KETTLE_DOME.lever)) return this.subLever("dome");
    g.say("The lever does not move."); return true;
  }

  /** Command. Rides the tram from one end, or (at the dock) pumps steam into the tank first. */
  tramLever(end) {
    this.soundAt("lever_clunk", end === "station" ? KETTLE_TRAM.lever : KETTLE_TRAM.pump);
    if (this.tramAt !== end) { this.say("The car is at the other end."); return true; }
    if (this.tanks.tram < 1) {
      if (end === "dock") { this.tanks.tram = 1; this.soundAt("steam_hiss", KETTLE_TRAM.pump); this.say("You work the pump. The lamps glow. Pull the lever again to ride."); this.sync(); }
      else this.say("The lamps are dark: the tank has no steam. The Pressure Hall can send some.");
      return true;
    }
    this.tanks.tram = 0; this.sync();
    this.tram.board();
    this.g.sound("steam_hiss", this.tram.group.position.x, this.tram.group.position.y, this.tram.group.position.z);
    this.tram.goto(end === "station" ? this.tram.length : 0, () => { this.tram.unboard(); this.tramAt = end === "station" ? "dock" : "station"; this.g.sound("rail_clack"); this.say("The car sighs and stops."); });
    this.railSound = 0;
    return true;
  }

  /** Command. Rides the sub from the slip to the dome, or back. */
  subLever(end) {
    this.soundAt("lever_clunk", end === "slip" ? KETTLE_SUB.lever : KETTLE_DOME.lever);
    if (!this.gateOpen) { this.say("The sea gate is shut. Its lamps are dark."); return true; }
    if (this.subAt !== end) { this.say("The sub is at the other end."); return true; }
    this.sub.board();
    this.g.player.underwater = true;
    this.g.sound("steam_hiss", this.sub.group.position.x, this.sub.group.position.y, this.sub.group.position.z);
    this.sub.goto(end === "slip" ? this.sub.length : 0, () => { this.sub.unboard(end === "dome" ? KETTLE_SUB.landing : undefined); this.subAt = end === "slip" ? "dome" : "slip"; this.say("The sub bumps its cradle and stops."); });
    return true;
  }

  /** Command. The rotunda lever: uses one unit and turns the room a quarter turn clockwise. */
  turnRoom() {
    const g = this.g;
    if (this.turning) return true;
    const byHand = this.tanks.rotunda < 1 && this.rot !== 0; // off its home position the room can always be hauled round by hand, so nobody is trapped
    if (this.tanks.rotunda < 1 && !byHand) { this.say("The turntable's lamps are dark. It has no steam."); this.soundAt("lever_clunk", KETTLE_ROTUNDA.lever); return true; }
    if (byHand) this.say("No steam. You haul the room round by hand. It is slow, but it moves.");
    else this.tanks.rotunda--;
    this.turning = true;
    this.soundAt("gear_turn", KETTLE_ROTUNDA.lever);
    g.emit("fade", {on: true, seconds: TURN_COVER / 2});
    this.after(TURN_COVER / 2, () => { this.rotateRoom(); g.emit("fade", {on: false, seconds: TURN_COVER / 2}); this.after(TURN_COVER / 2, () => { this.turning = false; }); });
    return true;
  }

  /** Command. Rotates every block of the room, and the player standing in it, a quarter turn clockwise (seen from above). */
  rotateRoom() {
    const w = this.g.world, {x: cx, z: cz, half, y0, y1} = ROTUNDA_CUBE, r2 = KETTLE_ROTUNDA.outer ** 2;
    const moves = [];
    for (let y = y0; y <= y1 + 2; y++) for (let dz = -half; dz <= half; dz++) for (let dx = -half; dx <= half; dx++) {
      if (dx * dx + dz * dz > r2) continue;
      const id = w.getBlock(cx + dx, y, cz + dz);
      if (id < 0) throw new Error("rotunda: a column of the room is not loaded");
      const [u, v] = rotateOffset(dx, dz, 1);
      moves.push([cx + u, y, cz + v, id]);
    }
    for (const [x, y, z, id] of moves) putBlock(w, x, y, z, id);
    const p = this.g.player, b = p.body, dx = Math.floor(b.x) - cx, dz = Math.floor(b.z) - cz;
    if (dx * dx + dz * dz <= r2 && b.y >= y0 && b.y <= y1 + 2) {
      const [u, v] = rotateOffset(b.x - (cx + 0.5), b.z - (cz + 0.5), 1);
      p.teleport(cx + 0.5 + u, b.y, cz + 0.5 + v);
      p.yaw -= Math.PI / 2;
    }
    this.rot = (this.rot + 1) % 4;
    this.sync();
    this.soundAt("lever_clunk", KETTLE_ROTUNDA.lever);
  }
}
