/**
 * Greatbough machines: the sap circuit (four wheels route sap to lamps) and the lift. Sap runs from the root. A wheel in state A
 * (block sap_wheel_a) sends it along its A channel, state B along its B channel. The lift motor lamp (end of the third wheel's A
 * channel) latches lit; the crown lamp (end of the fourth wheel's A channel) latches lit and opens the crown gate.
 * Order of play: set wheels 1-3 to A, ride up and set wheel 4 to A, come down and set wheel 3 to B.
 */
import {AgeRuntime} from "./base.js";
import {putBlock} from "./util.js";
import {RailCar} from "../vehicles.js";
import {sapPlan, litState, SAP_START} from "../gen/boughShapes.js";
import {BOUGH, BOUGH_LIFT} from "../layouts.js";

/** Cage speed in blocks per second and the cage's footprint; it rides at the shaft's centre. */
const CAGE_SIZE = [2, 3, 2];
/** The doorway side the cage opens to (south): where a rider steps out, relative to the shaft's centre. */
const EXIT_Z = 5.5;
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

export class BoughRuntime extends AgeRuntime {
  constructor(game, state) {
    super(game);
    const s = state ?? {};
    this.plan = sapPlan();
    this.states = s.states ?? [...SAP_START];
    this.latched = s.latched ?? {m: false, c: false};
    this.stop = s.stop ?? 0;
    const stops = BOUGH_LIFT.stops;
    this.cage = new RailCar(game, {path: stops.map(y => [BOUGH_LIFT.x + 0.5, y, BOUGH_LIFT.z + 0.5]), speed: BOUGH_LIFT.speed, size: CAGE_SIZE, color: "#8a6a3e", trim: "#e8b94a"});
    this.cage.s = stops[this.stop] - stops[0]; this.cage.place();
  }

  toJSON() { return {states: this.states, latched: this.latched, stop: this.stop}; }
  dispose() { this.cage.dispose(); }
  update(dt) { this.tickTimers(dt); this.cage.update(dt); }

  use(kind, t) {
    if (kind === "sapwheel") return this.turnWheel([t.x, t.y, t.z]);
    if (kind === "lever") return this.liftLever(t);
    return false;
  }

  /** Command. Turns a wheel to its other state and sends the sap again. */
  turnWheel(pos) {
    const i = this.plan.wheels.findIndex(w => same(w, pos));
    if (i < 0) return true;
    this.states[i] = 1 - this.states[i];
    putBlock(this.g.world, ...pos, this.states[i] === 0 ? "sap_wheel_a" : "sap_wheel_b");
    this.soundAt("gear_turn", pos);
    this.flow();
    return true;
  }

  /** Command. Recomputes which channels and lamps carry sap and draws them; latches the motor and crown lamps. */
  flow() {
    const w = this.g.world, lit = litState(this.states), wasMotor = this.latched.m, wasCrown = this.latched.c;
    if (lit.lamps.has("m")) this.latched.m = true;
    if (lit.lamps.has("c")) this.latched.c = true;
    for (const [id, cells] of Object.entries(this.plan.segments)) for (const [x, y, z] of cells) putBlock(w, x, y, z, lit.segments.has(id) ? "sap_lit" : "sap_dim");
    for (const [id, [x, y, z]] of Object.entries(this.plan.lamps)) putBlock(w, x, y, z, lit.lamps.has(id) || this.latched[id] ? "steam_lamp_on" : "steam_lamp_off");
    this.soundAt("sap_flow", this.plan.wheels[0]);
    if (this.latched.m && !wasMotor) this.say("Somewhere on the third landing, a motor catches.");
    if (this.latched.c && !wasCrown) { this.openCrown(); }
  }

  /** Command. Opens the crown gate at the top of the shaft. */
  openCrown() {
    const top = BOUGH.floors[BOUGH.floors.length - 1];
    for (let x = -1; x <= 1; x++) for (let y = top; y <= top + 2; y++) putBlock(this.g.world, x, y, BOUGH.shaft, 0);
    this.soundAt("dial_open", [0, top, 0]); this.say("High above, the crown gate swings open.");
  }

  /** Command. The up and down levers at each landing of the shaft: x -2 is down, x +2 is up. */
  liftLever(t) {
    const stops = BOUGH_LIFT.stops, here = stops.indexOf(t.y);
    if (here < 0 || t.z !== BOUGH.shaft + 2 || Math.abs(t.x) !== 2) { this.say("The lever does not move."); return true; }
    this.soundAt("lever_clunk", [t.x, t.y, t.z]);
    if (!this.latched.m) { this.say("The lift is dead. Its motor lamp is dark."); return true; }
    if (this.cage.moving || this.cage.riding) return true;
    const dir = t.x > 0 ? 1 : -1, next = here + dir;
    if (next < 0 || next >= stops.length) { this.say("The cage goes no further."); return true; }
    if (next === stops.length - 1 && !this.latched.c) { this.say("The crown gate is shut."); return true; }
    const at = this.stop;
    if (at !== here) { this.cage.goto(stops[here] - stops[0], () => { this.stop = here; this.say("The cage has come. Pull the lever again."); }); this.say("The cage is coming."); return true; }
    this.cage.board();
    this.cage.goto(stops[next] - stops[0], () => { this.stop = next; this.cage.unboard([BOUGH.x + 0.5, stops[next], BOUGH.z + EXIT_Z]); this.soundAt("lever_clunk", [0, stops[next], EXIT_Z]); });
    return true;
  }
}
