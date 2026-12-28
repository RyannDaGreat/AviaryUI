/**
 * One placed annex while the player is near it: the devices of its plan brought to life. A Site owns the lifts, the shuttle, the cubes and
 * the bridges, and each frame runs buttons, gates, pads, reset fields, the pit reset and the light parts. The plan (plan.js) says what is where;
 * the world blocks are only the picture of it. Solved chambers are remembered in `vignettes.flags` (so they are saved).
 */
import {ID} from "../blocks.js";
import {POWER_MIN} from "../light/constants.js";
import {ballistic} from "./geometry.js";
import {Lift, Shuttle} from "./lifts.js";
import {Cube, rayBox} from "./cubes.js";
import {Bridges} from "./bridges.js";
import {addPadMarks, disposeMarks} from "./padmarks.js";
import {labCue} from "./cues.js";
import {COOP_FIRST} from "./coop.js";
import {CHAMBER_LINES, GENERAL_LINES} from "./lines.js";
import {PIT_RESET, PAD_REST, PAD_HEIGHT, BUTTON_REACH, BUTTON_HEIGHT, DEVICE_TICK, GRAB_REACH} from "./constants.js";

/** The reset field clears again no sooner than this many seconds after it fired (the visitor stands in it for a moment). */
const FIELD_COOLDOWN = 0.8;
/** Cubes are made when the player is this close to their chamber (blocks). */
const CUBE_RANGE = 70;
/** A cube counts as resting on a button when its bottom is within this of the button top. */
const REST_TOLERANCE = 0.2;
/** Height of the button block's top (box height 2/16) for a cube resting on it. */
const BUTTON_TOP = 0.125;
/** A player whose feet are this far (blocks) under a door cell or less counts as standing in the doorway (a door never shuts on anyone). */
const DOOR_STAND = 0.5;

/** Pure function. Whether a point is inside the footprint of a box {x0, z0, x1, z1} (cells) and between two heights. @example inZone({x0: 0, x1: 4, z0: 0, z1: 4}, [2, 5, 2], 0, 10) // true */
export const inZone = (b, [x, y, z], yLow, yHigh) => x >= b.x0 && x < b.x1 + 1 && z >= b.z0 && z < b.z1 + 1 && y >= yLow && y < yHigh;

export class Site {
  /**
   * @param {object} game
   * @param {object} plan - the plan of planLab (its `lab` holds the devices)
   * @param {object} host - the runtime: `say(id, lines, force)`, `flags` (a Set), `carrying` (the carried cube or null), `dropCarried()`
   */
  constructor(game, plan, host) {
    this.g = game; this.plan = plan; this.lab = plan.lab; this.host = host;
    const lab = this.lab;
    this.key = `${lab.ox},${lab.oz}`;
    this.lifts = lab.lifts.map(s => new Lift(game, s));
    this.shuttles = lab.shuttles.map(s => new Shuttle(game, s));
    this.cubes = [];
    this.cubesMade = false;
    this.padMarks = addPadMarks(game.renderer.scene, lab.pads); // an arrow on each pad, turned along its own throw
    this.bridges = new Bridges(game, lab.emitters);
    this.pressed = new Set(); this.lit = new Set();
    /** What pressed each pressed button (`pressKind`: "cube" or "floor" or "coop", for the sound of the release), buttons whose cap is still springing up, and which co-op doors were open at the last pass. */
    this.pressKind = new Map(); this.releasing = new Set(); this.doorOpen = new Map();
    this.tick = 0; this.padRest = new Map(); this.fieldCooldown = 0;
    this.initialised = new Set();
  }

  /** Query. Whether a chamber is solved (remembered). */
  solved(ch) { return this.host.flags.has(`${ch.solvedFlag}:${this.key}`); }

  /** Command. Frees everything the site made. */
  dispose() {
    for (const l of this.lifts) l.dispose();
    for (const s of this.shuttles) s.dispose();
    for (const c of this.cubes) c.dispose();
    this.bridges.clear();
    disposeMarks(this.padMarks); this.padMarks = null;
    this.cubes.length = 0;
  }

  /** Command. One frame. */
  update(dt) {
    const g = this.g;
    for (const l of this.lifts) {
      const trip = l.update(dt);
      if (!trip) continue;
      if (l.spec.name === "deep") this.host.say(`descent:${trip}`, trip === "down" ? GENERAL_LINES.descent : GENERAL_LINES.ascent);
      else if (l.spec.entrance && trip === "up") this.host.say("leave", GENERAL_LINES.leave); // said on the way up, while still inside
      else this.host.say("lift", GENERAL_LINES.lift);
    }
    for (const s of this.shuttles) s.update(dt);
    this.bridges.step(dt);
    this.settleButtons();
    this.makeCubes();
    for (const c of this.cubes) c.update(dt);
    this.tick += dt; this.fieldCooldown = Math.max(0, this.fieldCooldown - dt);
    if (this.tick >= DEVICE_TICK) { this.tick = 0; this.slowChecks(); }
    this.pads(dt);
    this.fields();
    this.pitReset();
  }

  /** Command. Makes the cubes when the player comes near their chamber. */
  makeCubes() {
    if (this.cubesMade) return;
    const b = this.g.player.body;
    if (!this.lab.cubes.some(c => Math.hypot(c.hatch[0] - b.x, c.hatch[2] - b.z) < CUBE_RANGE && Math.abs(c.hatch[1] - b.y) < CUBE_RANGE / 2)) return;
    this.cubesMade = true;
    for (const spec of this.lab.cubes) this.cubes.push(new Cube(this.g, spec));
  }

  /** Query. The cube a ray from the eye points at within reach, or null. */
  aimedCube(eye, dir, blockDistance = Infinity) {
    let best = null, bestT = Math.min(GRAB_REACH, blockDistance);
    for (const c of this.cubes) {
      if (c.carried) continue;
      const t = rayBox(eye, dir, c.pos, c.pos.map(v => v + 1));
      if (t !== null && t < bestT) { best = c; bestT = t; }
    }
    return best;
  }

  /**
   * Query. The feet of every player who can press a button here: this player, and in online play the others (their last pose), so a co-op
   * chamber's buttons, doors and bridges look the same on every screen.
   *
   * @returns {number[][]} [x, y, z] of each player's feet
   */
  feet() {
    const b = this.g.player.body, out = [[b.x, b.y, b.z]];
    for (const peer of this.g.net?.online?.peers?.values() ?? []) if (peer.pose) out.push([peer.pose.x, peer.pose.y, peer.pose.z]);
    return out;
  }

  /** Query. What presses a button: "feet" (a player's, any player's, see `feet`), "cube" (a resting cube) or null. */
  pressedBy(btn, feet = this.feet()) {
    if (feet.some(([x, y, z]) => Math.abs(x - btn.x - 0.5) <= BUTTON_REACH && Math.abs(z - btn.z - 0.5) <= BUTTON_REACH && y >= btn.y - 0.1 && y <= btn.y + BUTTON_HEIGHT)) return "feet";
    return this.cubes.some(c => !c.carried && Math.abs(c.pos[0] + 0.5 - btn.x - 0.5) <= 0.5 && Math.abs(c.pos[2] - btn.z) <= 0.5 && Math.abs(c.pos[1] - (btn.y + BUTTON_TOP)) <= REST_TOLERANCE + 0.1) ? "cube" : null;
  }

  /** Query. Whether a button is pressed by a player's feet or a resting cube. */
  isPressed(btn, feet = this.feet()) { return this.pressedBy(btn, feet) !== null; }

  /** Command. One frame of the buttons' caps: a released button's block comes up the moment its cap has sprung back (juice.js). */
  settleButtons() {
    if (!this.releasing.size) return;
    for (const id of this.releasing) {
      if (this.g.testlab.juice.rising(id)) continue;
      const btn = this.lab.buttons.find(b => b.id === id);
      this.releasing.delete(id);
      if (!this.pressed.has(id)) this.setBlockTo(btn.x, btn.y, btn.z, ID.lab_button);
    }
  }

  /** Command. The slow device pass: light parts, buttons, chamber rules, gate and button blocks, bridges. */
  slowChecks() {
    const g = this.g, lab = this.lab, net = g.light?.net;
    if (net) this.initParts(net);
    this.lit.clear();
    if (net) for (const part of lab.parts) if (part.kind === "lamp") { const live = net.partAt(part.x, part.y, part.z); if (live && net.power(live) >= POWER_MIN) this.lit.add(part.id); }
    const now = new Set(), feet = this.feet();
    for (const btn of lab.buttons) { const by = this.pressedBy(btn, feet); if (by) { now.add(btn.id); if (!this.pressed.has(btn.id)) this.pressKind.set(btn.id, by === "cube" ? "cube" : btn.chamber >= COOP_FIRST ? "coop" : "floor"); } }
    for (const btn of lab.buttons) {
      const was = this.pressed.has(btn.id), is = now.has(btn.id);
      if (was === is) continue;
      const at = [btn.x + 0.5, btn.y + BUTTON_TOP, btn.z + 0.5];
      labCue(g, is ? "button_down" : "button_up", at, {kind: this.pressKind.get(btn.id), cell: [btn.x, btn.y, btn.z], id: btn.id});
      if (is) this.releasing.delete(btn.id); else this.releasing.add(btn.id); // the block stays down until the cap has sprung back (settleButtons)
    }
    this.pressed = now;
    for (const btn of lab.buttons) this.setBlockTo(btn.x, btn.y, btn.z, this.pressed.has(btn.id) || this.releasing.has(btn.id) ? ID.lab_button_down : ID.lab_button);
    for (const ch of lab.chambers) {
      if (!this.solved(ch) && (ch.need.buttons ?? []).every(id => this.pressed.has(id)) && (!ch.need.lamp || this.lit.has(ch.need.lamp))) this.solve(ch);
      const open = this.solved(ch);
      for (const [x, y, z] of ch.gate) this.setBlockTo(x, y, z, open ? 0 : ID.lab_gate);
    }
    (lab.doors ?? []).forEach((d, i) => { // a door of the co-op wing: open while one of its buttons is pressed, and never shut on a player standing in it
      const open = d.buttons.some(id => this.pressed.has(id)) || feet.some(f => d.cells.some(([x, y, z]) => Math.floor(f[0]) === x && Math.floor(f[2]) === z && f[1] >= y - DOOR_STAND && f[1] < y + 1));
      for (const [x, y, z] of d.cells) this.setBlockTo(x, y, z, open ? 0 : ID.lab_gate);
      if (this.doorOpen.has(i) && this.doorOpen.get(i) !== open) { const [x, y, z] = d.cells[d.cells.length >> 1]; labCue(g, open ? "door_open" : "door_close", [x + 0.5, y + 0.5, z + 0.5], {cells: d.cells}); } // not on the first pass: a door held open when the site wakes just is
      this.doorOpen.set(i, open);
    });
    this.bridges.update(need => need.always || (need.button ? this.pressed.has(need.button) : need.lamp ? this.lit.has(need.lamp) : false));
  }

  /** Command. Sets a block when its column is loaded and it differs. Not recorded (devices are made again from the plan). */
  setBlockTo(x, y, z, id) {
    const w = this.g.world, cur = w.getBlock(x, y, z);
    if (cur >= 0 && cur !== id) w.setBlock(x, y, z, id, false);
  }

  /** Command. Gives the light parts their planned first facing, once per world (a saved turn is kept afterwards). */
  initParts(net) {
    for (const part of this.lab.parts) {
      const flag = `lab:init:${this.key}:${part.id}`;
      if (part.facing === undefined || this.host.flags.has(flag)) continue;
      const live = net.partAt(part.x, part.y, part.z);
      if (!live) continue;
      live.facing = part.facing; net.invalidateCell(live.key); net.partsVersion++;
      this.host.flags.add(flag);
    }
  }

  /** Command. A chamber is solved: remember it, open the gate, speak. */
  solve(ch) {
    this.host.flags.add(`${ch.solvedFlag}:${this.key}`);
    const [gx, gy, gz] = ch.gate[0];
    labCue(this.g, "gate_open", [gx + 0.5, gy + 0.5, gz + 0.5], {cells: ch.gate});
    labCue(this.g, "chamber_solved", null, {eye: this.g.player.eye});
    this.host.say(`c${ch.n}:win`, CHAMBER_LINES[ch.n].win, true);
    this.host.onSolved?.(ch, this);
  }

  /** Command. Launch pads: a body standing on one is thrown along the arc to its target. */
  pads(dt) {
    const b = this.g.player.body, p = this.g.player;
    for (const [k, v] of this.padRest) this.padRest.set(k, v - dt);
    this.lab.pads.forEach((pad, i) => {
      if ((this.padRest.get(i) ?? 0) > 0) return;
      if (Math.abs(b.x - pad.x - 0.5) > 0.55 || Math.abs(b.z - pad.z - 0.5) > 0.55 || b.y < pad.y - 0.1 || b.y > pad.y + PAD_HEIGHT) return;
      const {vel} = ballistic([b.x, b.y, b.z], pad.target, pad.apex);
      b.vx = vel[0]; b.vy = vel[1]; b.vz = vel[2]; b.onGround = false;
      p.flung = true; p.fallDistance = 0;
      this.padRest.set(i, PAD_REST);
      labCue(this.g, "pad_launch", [pad.x + 0.5, pad.y, pad.z + 0.5]);
    });
  }

  /** Command. Reset fields: whoever crosses one loses both gates and any carried cube; a cube that rests in one goes back to its hatch. */
  fields() {
    const w = this.g.world, b = this.g.player.body;
    const inField = [0.1, 0.9, 1.6].some(h => w.getBlock(Math.floor(b.x), Math.floor(b.y + h), Math.floor(b.z)) === ID.lab_field);
    if (inField && this.fieldCooldown <= 0) {
      this.fieldCooldown = FIELD_COOLDOWN;
      if (this.g.portals.list[0] || this.g.portals.list[1] || this.host.carrying) {
        this.g.portals.clear(); this.host.dropCarried();
        labCue(this.g, "field_zap", [b.x, b.y + 1, b.z]);
        this.host.say("field", GENERAL_LINES.field);
      }
    }
    for (const c of this.cubes) {
      const cc = c.centre;
      if (!c.carried && w.getBlock(Math.floor(cc[0]), Math.floor(cc[1]), Math.floor(cc[2])) === ID.lab_field) c.respawn();
    }
  }

  /** Command. A visitor or cube far under a chamber floor goes back (visitor to the chamber door, cube to its hatch). Not for people riding a plate. */
  pitReset() {
    const p = this.g.player, b = p.body, here = [b.x, b.y, b.z];
    if (!b.ride) for (const z of this.lab.resets) {
      if (!inZone(z.box, here, z.box.y0 - 0.5, z.floorY - PIT_RESET)) continue;
      p.teleport(z.respawn[0], z.respawn[1], z.respawn[2]);
      b.vx = b.vy = b.vz = 0; p.flung = false;
      this.host.say(`c${z.chamber}:fail`, CHAMBER_LINES[z.chamber].fail, true);
      labCue(this.g, "refuse", z.respawn);
    }
    for (const c of this.cubes) {
      if (c.carried) continue;
      for (const z of this.lab.resets) if (inZone(z.box, c.centre, z.box.y0 - 0.5, z.floorY - PIT_RESET)) c.respawn();
    }
  }
}
