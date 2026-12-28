/**
 * The runtime of the zone design (the FrontRuntime owns one `Zones`; zones.js has the data). Each frame, while the player drives:
 *  - spikes: a wheeled vehicle whose middle is over a spike strip bursts its tires (it is limited to FLAT_SPEED_SHARE of its top speed from then on) and the panel says why;
 *  - ram: a wheeled vehicle at RAM_SPEED breaks a soft block (a wooden gate, sandbags, wire) in front of it and loses speed; a tank breaks them at any speed;
 *  - hull: an anti-tank shell that lands on the vehicle takes HULL points off; at 0 the vehicle stops for good (get out). Speed is limited by `maxSpeed`.
 * And the gates: a switch (gateswitch.js) or the runtime opens a gate by clearing its plate blocks; an opened gate is cleared again whenever its blocks are loaded (the saved list `gates`).
 * The vehicle's state (`controller.zone`) is not saved: a new vehicle starts whole.
 */
import {blocks, ID} from "../blocks.js";
import {centreZ} from "./route.js";
import {frontEvents} from "./events.js";
import {zoneState} from "./zone_state.js";
import {GATES, GATE, SOFT_KEYS, RAM_SPEED, RAM_LOSS, HULL, SHELL_HIT_RADIUS, onSpikes, maxSpeed} from "./zones.js";

/** Seconds between looks at the opened gates' blocks (a few hundred cells). */
const GATE_LOOK = 1;
/** How far (blocks) past the nose a ram looks, the heights (over the hull's floor) it breaks, and the share of speed a tank loses to a soft block. */
const RAM_AHEAD = 1.2, RAM_LOW = 0.2, RAM_HIGH = 3, TANK_LOSS = 0.1;
/** A switch is matched to the gate whose switch post is nearest, within this many blocks. */
const SWITCH_RANGE = 12;

export class Zones {
  /** @param {import("./runtime.js").FrontRuntime} rt */
  constructor(rt) {
    this.rt = rt; this.look = 0;
    this.opened = new Set(rt.state.gates);
    this.soft = new Set(SOFT_KEYS.map(k => ID[k]));
    this.off = frontEvents.on(e => { if (e.type === "switch") this.press(e.x, e.z); });
    zoneState.shells.length = 0;
  }

  get g() { return this.rt.g; }
  get origin() { return this.rt.site.origin; }

  /** Query. The gate row of an id. */
  gate = id => GATES.find(r => r.id === id);

  /** Query. World [x, y0, y1, z0, z1] of a gate's plate blocks that open (the cells over the road's ground, x wide GATE.thick each side). @param {string} id */
  gateBox(id) {
    const {x} = this.gate(id), [ox, oz] = this.origin, cz = Math.round(centreZ(x)), gy = this.rt.gen.groundAt(x, cz);
    return {x0: x - GATE.thick + ox, x1: x + GATE.thick + ox, y0: gy + 1, y1: gy + GATE.up, z0: cz - GATE.half + oz, z1: cz + GATE.half + oz};
  }

  /** Command. Clears the plate blocks of an opened gate that are loaded. Mutates the world (through the block simulation, as a blast does). */
  clearGate(id) {
    const {x0, x1, y0, y1, z0, z1} = this.gateBox(id), g = this.g, plate = ID.iron_plate, grating = ID.iron_grating;
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) {
      const b = g.world.getBlock(x, y, z);
      if (b === plate || b === grating) g.sim.set(x, y, z, 0);
    }
  }

  /** Command. A switch was pulled at world (x, z): opens the gate whose switch post is nearest. Mutates the saved list and the world. */
  press(x, z) {
    const [ox, oz] = this.origin;
    let best = null, bd = SWITCH_RANGE;
    for (const r of GATES) { const d = Math.hypot(r.switchAt.x + ox - x, Math.round(centreZ(r.switchAt.x)) + r.switchAt.dz + oz - z); if (d < bd) { bd = d; best = r; } }
    if (!best || this.opened.has(best.id)) return;
    this.opened.add(best.id); this.rt.state.gates = [...this.opened];
    this.clearGate(best.id);
    const {x0, y0, z0} = this.gateBox(best.id);
    this.g.sound("mil_metal_hit", x0, y0 + 2, z0 + GATE.half);
    this.g.say(`${best.name[0].toUpperCase()}${best.name.slice(1)} is open.`);
  }

  /** Query. How a `gate` step stands: done when its gate is open or the player is past it. @param {{kind: string, gate?: string}} s @returns {{done: boolean, progress: null}|undefined} */
  stepState(s) {
    if (s.kind !== "gate") return undefined;
    return {done: this.opened.has(s.gate) || this.rt.localX > this.gate(s.gate).x + GATE.thick + 2, progress: null};
  }

  /** Command. One frame: the driven vehicle's zone rules, the arrival of shells, the opened gates. @param {number} dt */
  update(dt) {
    const g = this.g, vehicle = g.military.vehicles.driven, c = vehicle?.controller;
    zoneState.driving = !!c;
    const now = g.mobs.time, landed = zoneState.shells.filter(s => s.lands <= now);
    if (landed.length) zoneState.shells = zoneState.shells.filter(s => s.lands > now);
    if (c) this.drive(c, landed);
    if ((this.look -= dt) <= 0) { this.look = GATE_LOOK; for (const id of this.opened) this.clearGate(id); }
  }

  /** Command. The rules of a driven vehicle. Mutates its controller (speed, `zone`). @param {object} c - the controller @param {{at: number[]}[]} landed - shells that landed this frame */
  drive(c, landed) {
    const z = c.zone ??= {hull: HULL.max, flat: false}, [ox, oz] = this.origin, g = this.g;
    if (!c.spec.tracked && !z.flat && Math.abs(c.speed) > 0.5 && onSpikes(c.centre[0] - ox)) {
      z.flat = true;
      g.say("Spikes! The tires burst. The jeep crawls now: get out and go on foot, or find another vehicle.");
      g.sound("mil_metal_hit", c.centre[0], c.centre[1] + 1, c.centre[2], {volume: 1});
      g.particles.burst([c.centre[0], c.centre[1] + 0.5, c.centre[2]], [0.15, 0.15, 0.15], 24, 3, 0.2, 0.9, -2);
    }
    if (Math.abs(c.speed) >= (c.spec.tracked ? 0.5 : RAM_SPEED) && this.ram(c)) {
      c.speed *= 1 - (c.spec.tracked ? TANK_LOSS : RAM_LOSS);
      this.hurtHull(c, HULL.ram);
    }
    for (const s of landed) if (Math.hypot(c.centre[0] - s.at[0], c.centre[2] - s.at[1]) <= SHELL_HIT_RADIUS) {
      g.sound("explosion_small", c.centre[0], c.centre[1] + 1, c.centre[2]);
      g.particles.burst([c.centre[0], c.centre[1] + 1.5, c.centre[2]], [1, 0.6, 0.2], 30, 4, 0.3, 1, -2);
      this.hurtHull(c, c.spec.tracked ? HULL.tankShell : HULL.shell);
    }
    const limit = maxSpeed(c.spec.top, z);
    if (Math.abs(c.speed) > limit) c.speed = Math.sign(c.speed) * limit;
  }

  /** Command. Takes hull points off a vehicle and says what happened. @param {object} c @param {number} amount */
  hurtHull(c, amount) {
    const z = c.zone, before = z.hull;
    z.hull = Math.max(0, z.hull - amount);
    if (before > 0 && z.hull === 0) this.g.say("The engine is wrecked. The vehicle will not move: get out.");
    else if (amount > HULL.ram) this.g.say(`Hull hit: ${Math.round(z.hull)} of ${HULL.max} left.`);
  }

  /** Command. Breaks the soft blocks in front of the vehicle's nose. Returns whether any broke. Mutates the world. @param {object} c */
  ram(c) {
    const {halfLen, halfWid} = c.spec, dir = Math.sign(c.speed), [cx, cy, cz] = c.centre, g = this.g;
    const ahead = halfLen + RAM_AHEAD, fx = -Math.sin(c.yaw) * dir, fz = -Math.cos(c.yaw) * dir, sx = fz, sz = -fx; // forward and sideways unit vectors in the ground plane
    let broke = false;
    for (let w = -Math.ceil(halfWid); w <= Math.ceil(halfWid); w++) {
      const bx = Math.floor(cx + fx * ahead + sx * w), bz = Math.floor(cz + fz * ahead + sz * w);
      for (let y = Math.floor(cy + RAM_LOW); y <= Math.floor(cy + RAM_HIGH); y++) if (this.soft.has(g.world.getBlock(bx, y, bz))) { g.sim.set(bx, y, bz, 0); broke = true; }
    }
    if (broke) { g.sound("roadkill", cx, cy + 1, cz); g.particles.burst([cx + fx * ahead, cy + 1, cz + fz * ahead], [0.6, 0.45, 0.25], 20, 4, 0.25, 0.8, -3); }
    return broke;
  }

  /** Command. Removes the listener. */
  clear() { this.off(); zoneState.driving = false; zoneState.shells.length = 0; }
}
