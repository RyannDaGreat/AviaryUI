/**
 * Runtime of the elevator: what the consoles do in the world.
 *
 *   use          A console in a cab: opens the floor panel (ui/Elevator.svelte), a button per floor of the shaft; the one picked is sent for.
 *                A console by a door, outside a cab: calls the car to that floor.
 *   a trip       doors shut (a moment), the cab is lifted out of the world into an assembly (assembly/), rides the shaft along a smooth profile
 *                carrying whoever stands in it, is set down exactly on the landing, and the doors there open with a ding.
 *   idle         no cost: a parked car is only blocks. Only shafts with a trip going on are looked at each frame.
 *
 * Nothing about a shaft is saved except the moving cab itself (an assembly with its trip in `state`); a parked one is found again from the blocks.
 */
import {blocks, ID} from "../blocks.js";
import {ASSEMBLY_KIND, DOORS_SHUT_SECONDS, DWELL_SECONDS, BUILD_HINT} from "./constants.js";
import {
  kindOf, motionProfile, nextStop, floorList, floorLabel, collectCab, cabShape, railFor, shaftKey, doorCells, landingsOf, doorStates, pathBlocked,
  cabOnRail, railsNear, doorNear, lanternsAbove, lanternStates,
} from "./logic.js";

/** Seconds between two looks at the cells ahead of a moving car. */
const LOOK_PERIOD = 0.1;
/** Cells ahead of a moving car that are looked at. */
const LOOK_CELLS = 2;
/** Volume of the ding, of the door and button sounds, and of the motor. The sounds are the elevator's own (elevator/sfx.js). */
const DING_VOLUME = 0.6, DOOR_VOLUME = 0.5, MOTOR_VOLUME = 0.4;
/** Seconds a door stays half open on its way (the leaves are a step between shut and open: closed, half, open are three blocks). */
const HALF_SECONDS = 0.2;

export class Elevators {
  /** @param {object} game - the Game (world, assemblies, player, mobs, say, sound) */
  constructor(game) {
    this.g = game;
    /** @type {Map<string, {key: string, shaft: object, queue: number[], stage: string, until: number, target?: number, dir: number, asm?: object, look: number}>} shafts with something going on */
    this.sessions = new Map();
    this.clock = 0;
    /** @type {Array<{at: number, run: Function}>} things to do a moment from now (the second step of a door), oldest first */
    this.later = [];
    this.get = (x, y, z) => this.g.world.getBlock(x, y, z);
  }

  /* ---------------- taking part again after a load ---------------- */

  /** Command. A world was loaded: moving cabs saved mid-trip go on with their trip. */
  adopt() {
    for (const asm of this.g.assemblies.list) {
      if (asm.kind !== ASSEMBLY_KIND || asm.dead) continue;
      const st = asm.state, s = this.session(st.shaft);
      s.stage = "moving"; s.asm = asm; s.target = st.to; s.dir = st.dir; s.queue = st.queue ?? [];
      asm.controller = driveOf(st);
    }
  }

  /** Command. The session of a shaft, made when there is none. */
  session(shaft) {
    const key = shaftKey(shaft);
    if (!this.sessions.has(key)) this.sessions.set(key, {key, shaft, queue: [], stage: "idle", until: 0, dir: 0, look: 0});
    return this.sessions.get(key);
  }

  /* ---------------- the player presses a console ---------------- */

  /**
   * Command. Right click on a block of the world. Returns true when it was a console (the click is used).
   *
   * @param {{x: number, y: number, z: number, id: number, fy: number}} t - the aimed block
   * @param {object|null} held - item in hand (a block in hand while sneaking is placed instead)
   * @param {boolean} sneaking
   */
  use(t, held, sneaking) {
    if (blocks[t.id].elev !== "console" || (sneaking && held?.kind === "block")) return false;
    const cab = collectCab(this.get, t.x, t.y, t.z), inCab = cab.some(c => kindOf(c.id) === "car");
    if (inCab) this.panelInCab(cab);
    else this.call(t);
    this.g.sound("elevator_button", t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: DOOR_VOLUME});
    return true;
  }

  /**
   * Command. Right click on a block of a moving cab (an assembly). Returns true when it was a console.
   *
   * @param {object} asm - the elevator assembly
   * @param {{id: number}} t - the aimed block (cell in the assembly's own space)
   */
  useInAsm(asm, t) {
    if (blocks[t.id].elev !== "console") return false;
    const st = asm.state;
    this.openPanel(st.shaft, landingsOf(this.get, st.cols, st.shaft), st.to);
    this.g.sound("elevator_button", undefined, undefined, undefined, {volume: DOOR_VOLUME});
    return true;
  }

  /** Command. A console of a parked cab: its shaft and landings come from the blocks; the floor panel opens. */
  panelInCab(cab) {
    const shape = cabShape(cab), shaft = railFor(this.get, shape);
    if (!shaft) { this.g.say(BUILD_HINT); return; }
    const landings = landingsOf(this.get, shape.cols, shaft);
    if (!landings.length) { this.g.say("No doors beside this shaft yet. Put elevator doors in the wall next to the car at each floor."); return; }
    this.openPanel(shaft, landings, this.sessions.get(shaftKey(shaft))?.target ?? shape.minY);
  }

  /**
   * Command. Opens the floor panel: every landing of the shaft, highest first. `pick` sends the car to one (the session is looked up when a floor
   * is picked, so a car that moved meanwhile is still served).
   *
   * @param {object} shaft - the rail run
   * @param {number[]} landings - landing rows, lowest first
   * @param {number} at - the row the car is at, or is going to
   */
  openPanel(shaft, landings, at) {
    this.g.emit("elevator", {floors: floorList(landings, at), pick: y => this.pick(shaft, landings, y)});
  }

  /** Command. A floor was picked on the panel: the car is sent there (queued behind a trip in progress). */
  pick(shaft, landings, y) {
    this.g.say(`Floor ${floorLabel(landings.indexOf(y))}`);
    this.request(this.session(shaft), y);
  }

  /** Command. A console by a door, outside a cab: find the shaft that door belongs to and send its car to that floor. */
  call(t) {
    const door = doorNear(this.get, t.x, t.y, t.z);
    if (!door) { this.g.say(BUILD_HINT); return; }
    for (const rail of railsNear(this.get, door.x, door.y, door.z)) {
      const asm = this.movingOn(rail), cab = asm ? [] : cabOnRail(this.get, rail), shape = asm ? null : cab.length ? cabShape(cab) : null;
      const cols = asm?.state.cols ?? shape?.cols;
      if (!cols) continue;
      const shaft = asm?.state.shaft ?? railFor(this.get, shape), landings = shaft ? landingsOf(this.get, cols, shaft) : [];
      const base = [door.y - 1, door.y - 2].find(y => landings.includes(y));
      if (base === undefined) continue;
      this.g.say(this.sessions.get(shaftKey(shaft))?.target === base || shape?.minY === base ? "The car is here" : "The car is coming");
      this.request(this.session(shaft), base);
      return;
    }
    this.g.say(BUILD_HINT);
  }

  /** Query. The moving cab that runs beside this rail column (a footprint column touches it), or undefined. */
  movingOn(rail) {
    for (const s of this.sessions.values()) {
      if (s.stage === "moving" && s.asm.state.cols.some(([x, z]) => Math.abs(x - rail.x) + Math.abs(z - rail.z) === 1)) return s.asm;
    }
    return undefined;
  }

  /* ---------------- trips ---------------- */

  /** Command. A floor is asked for: queued, and the car started when it was idle. */
  request(s, y) {
    if (y !== s.target && !s.queue.includes(y)) s.queue.push(y);
    if (s.asm) s.asm.state.queue = s.queue;
    if (s.stage === "idle") this.kick(s);
  }

  /** Command. An idle or waiting shaft picks its next stop: opens the doors where the car already is, or shuts them and gets going. */
  kick(s) {
    const cab = cabOnRail(this.get, s.shaft);
    if (!cab.length) { this.sessions.delete(s.key); return; }
    const shape = cabShape(cab), here = shape.minY;
    const pick = nextStop(s.queue, here, s.dir);
    if (!pick) { this.sessions.delete(s.key); return; }
    s.queue = pick.rest; s.dir = pick.dir;
    if (pick.next === here) { this.openDoors(shape, here); s.stage = s.queue.length ? "dwell" : "idle"; s.until = this.clock + DWELL_SECONDS; if (!s.queue.length) this.sessions.delete(s.key); return; }
    const blocked = pathBlocked(this.get, cab, here, pick.next);
    if (blocked) {
      this.g.say(blocked.reason === "solid" ? "The shaft is blocked" : "The shaft is not loaded yet");
      this.g.sound("elevator_buzz", undefined, undefined, undefined, {volume: DOOR_VOLUME});
      this.sessions.delete(s.key);
      return;
    }
    s.stage = "clear"; s.target = pick.next;
  }

  /** Command. The doors shut once nobody stands in a doorway (until then they stay open: a door never shuts on a body). */
  shutDoors(s) {
    const cab = cabOnRail(this.get, s.shaft);
    if (!cab.length) { this.sessions.delete(s.key); return; }
    const shape = cabShape(cab), cells = doorCells(this.get, shape.cols, shape.minY, shape.rows);
    if (this.bodiesIn(cells)) return;
    this.slideDoors(cells, "closed");
    this.setCells(lanternStates(lanternsAbove(this.get, cells), false, ID));
    this.sound("elevator_door_close", cells, DOOR_VOLUME);
    s.stage = "closing"; s.until = this.clock + DOORS_SHUT_SECONDS;
  }

  /** Command. The doors are shut: the cab is lifted into an assembly that carries it to the target. */
  launch(s) {
    const cab = cabOnRail(this.get, s.shaft), shape = cabShape(cab), here = shape.minY;
    const origin = [Math.min(...cab.map(c => c.x)), here, Math.min(...cab.map(c => c.z))];
    const asm = this.g.assemblies.liftCells(cab, origin, {kind: ASSEMBLY_KIND, name: "Elevator"});
    const dir = Math.sign(s.target - here);
    asm.state = {
      shaft: s.shaft, cols: shape.cols, rows: shape.rows, from: here, to: s.target, from0: here, dir, t: 0, queue: s.queue,
      cells: cab.map(c => [c.x - origin[0], c.y - origin[1], c.z - origin[2]]),
    };
    asm.controller = driveOf(asm.state);
    this.g.sound("elevator_start", asm.pos[0] + 0.5, asm.pos[1] + 1, asm.pos[2] + 0.5, {volume: MOTOR_VOLUME});
    s.asm = asm; s.stage = "moving"; s.look = 0;
  }

  /** Command. The car has reached its target: set down exactly, back into the world, doors open, a ding. */
  arrive(s) {
    const asm = s.asm, st = asm.state, y = st.to;
    if (st.cells.some(([dx, dy, dz]) => this.get(asm.pos[0] + dx, y + dy, asm.pos[2] + dz) < 0)) return; // the target is not loaded: the car waits there
    asm.setPose([asm.pos[0], y, asm.pos[2]]);
    const done = asm.disassemble(this.g.world, {force: true});
    if (done.skipped) this.g.say("Something is in the car's way where it stopped");
    const shape = cabShape(st.cells.map(([dx, dy, dz]) => ({x: asm.pos[0] + dx, y: y + dy, z: asm.pos[2] + dz})));
    this.g.sound("elevator_stop", asm.pos[0] + 0.5, y + 1, asm.pos[2] + 0.5, {volume: MOTOR_VOLUME});
    this.openDoors(shape, y, st.dir);
    s.asm = undefined; s.target = undefined; s.dir = st.dir;
    if (s.queue.length) { s.stage = "dwell"; s.until = this.clock + DWELL_SECONDS; } else this.sessions.delete(s.key);
  }

  /**
   * Command. Opens the doors of a landing with a ding (two notes up when the car came up, two down when it came down, one at the first stop) and lights the hall lantern over them.
   * @param {number} [dir] - the way the car travelled (+1 up, -1 down, 0 or none: it was already here)
   */
  openDoors(shape, y, dir = 0) {
    const cells = doorCells(this.get, shape.cols, y, shape.rows);
    if (!cells.length) return;
    if (cells.some(c => kindOf(c.id) === "door" || blocks[c.id].elevState === "half")) this.slideDoors(cells, "open"); // not when they are already wide open (a save can stop a door half way: it goes on)
    this.setCells(lanternStates(lanternsAbove(this.get, cells), true, ID));
    this.sound(dir > 0 ? "elevator_ding_up" : dir < 0 ? "elevator_ding_down" : "elevator_ding", cells, DING_VOLUME);
    this.sound("elevator_door_open", cells, DOOR_VOLUME);
  }

  /** Command. Moves the doors of a landing to a state in two steps: half way now, there a moment later (the leaves slide). */
  slideDoors(cells, state) {
    this.setCells(doorStates(cells, "half", ID));
    const second = () => { const now = cells.map(c => ({...c, id: this.get(c.x, c.y, c.z)})).filter(c => c.id >= 0); if (now.length) this.setCells(doorStates(now, state, ID)); }; // a column that was unloaded meanwhile keeps its door as it is
    this.later.push({at: this.clock + HALF_SECONDS, run: second});
  }

  /** Command. Turns a moving car around when a block now stands ahead of it: back to the landing it left, on the profile of a fresh trip. */
  turnBack(s) {
    const asm = s.asm, st = asm.state;
    st.from = asm.pos[1]; st.to = st.from0; st.dir = Math.sign(st.to - st.from) || -st.dir; st.t = 0; st.queue = s.queue = [];
    s.target = st.to; asm.controller = driveOf(st);
    this.g.say("The shaft is blocked: the car goes back");
    this.g.sound("elevator_buzz", undefined, undefined, undefined, {volume: DOOR_VOLUME});
  }

  /* ---------------- each frame ---------------- */

  /**
   * Command. One frame: only the shafts with a trip going on cost anything (none, when every car is parked).
   * @param {number} dt - seconds
   */
  update(dt) {
    this.clock += dt;
    while (this.later.length && this.later[0].at <= this.clock) this.later.shift().run();
    if (!this.sessions.size) return;
    for (const s of [...this.sessions.values()]) {
      if (s.stage === "clear") this.shutDoors(s);
      else if (s.stage === "closing" && this.clock >= s.until) this.launch(s);
      else if (s.stage === "dwell" && this.clock >= s.until) this.kick(s);
      else if (s.stage === "moving") this.fly(s, dt);
    }
  }

  /** Command. A moving car: looks ahead now and then, and lands when its trip is over. */
  fly(s, dt) {
    const asm = s.asm, st = asm.state;
    if (asm.dead) { this.sessions.delete(s.key); return; }
    if (st.t >= st.duration) { this.arrive(s); return; }
    s.look -= dt;
    if (s.look > 0) return;
    s.look = LOOK_PERIOD;
    const y = asm.pos[1], from = st.dir > 0 ? Math.ceil(y - 1e-6) : Math.floor(y + 1e-6);
    const cells = st.cells.map(([dx, dy, dz]) => ({x: asm.pos[0] + dx, y: from + dy, z: asm.pos[2] + dz}));
    const stop = st.dir > 0 ? Math.min(from + LOOK_CELLS, st.to) : Math.max(from - LOOK_CELLS, st.to); // never look past the landing the car stops at
    const ahead = pathBlocked(this.get, cells, from, stop);
    if (ahead && ahead.reason === "solid" && st.to !== st.from0) this.turnBack(s);
  }

  /* ---------------- helpers ---------------- */

  /** Command. Writes a list of {x, y, z, id} into the world. */
  setCells(list) { for (const c of list) this.g.world.setBlock(c.x, c.y, c.z, c.id); }

  /** Command. Plays a sound at the middle of a list of cells. */
  sound(name, cells, volume) {
    const n = cells.length, x = cells.reduce((a, c) => a + c.x, 0) / n + 0.5, y = cells.reduce((a, c) => a + c.y, 0) / n + 0.5, z = cells.reduce((a, c) => a + c.z, 0) / n + 0.5;
    this.g.sound(name, x, y, z, {volume});
  }

  /** Query. Whether the player or a creature stands in any of the cells (a door must not shut on them). */
  bodiesIn(cells) {
    const bodies = [this.g.player.body, ...this.g.mobs.list.map(m => m.body)];
    return cells.some(c => bodies.some(b => b.x + b.w / 2 > c.x && b.x - b.w / 2 < c.x + 1 && b.z + b.w / 2 > c.z && b.z - b.w / 2 < c.z + 1 && b.y + b.h > c.y && b.y < c.y + 1));
  }

  /** Command. Forgets every shaft (leaving a world). */
  dispose() { this.sessions.clear(); this.later.length = 0; }
}

/**
 * Query. The controller of a moving cab: puts it at its place on the trip's profile each step (the assembly measures the speed from the move,
 * so riders are carried smoothly). It keeps no data of its own: the trip is in `state`, which is saved with the assembly.
 *
 * @param {{from: number, to: number, dir: number, t: number, duration?: number}} st - the trip (`duration` is filled in here)
 */
export function driveOf(st) {
  const profile = motionProfile(Math.abs(st.to - st.from));
  st.duration = profile.duration;
  return {update(dt, asm) { st.t = Math.min(st.duration, st.t + dt); asm.pos[1] = st.from + st.dir * profile.along(st.t); }};
}
