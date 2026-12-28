/**
 * Ropeway machines. The winch runs on spring water: the sluice lever fills the drum and lights the winch lamps. A car sent from the
 * station stops at the ledge its counterweights pick: one weight the low ledge, two the middle, three the top. Only two weights hang
 * at the station; the third sits on the middle ledge, where a lever drops it down the chute to the station. Each ledge has a lever
 * that calls the car or rides it back to the station, and every ledge the car reaches lights its lamp. The top ledge holds the vault.
 */
import * as THREE from "three";
import {AgeRuntime} from "./base.js";
import {putBlock} from "./util.js";
import {RailCar} from "../vehicles.js";
import {ROPE_STOPS, ROPE_LEDGES, ROPE_STATION, ROPE_LEDGE_THINGS, ROPE_THIRD} from "../placeLayouts.js";
import {weightCell, weightLever, drumCells, stopFor, ledgeOfLever} from "../gen/ropeShapes.js";

/** The car: speed (blocks per second), size [width, height, length], colours. Its side rails stay below a rider's eyes, so the ride has a view. */
const CAR = {speed: 4, size: [1.6, 1.4, 2.4], color: "#b8553a", trim: "#f0d890", skin: "metal"};
/** The wire runs this far above the car's floor (the car hangs from it on a hanger); its colour. */
const WIRE_UP = 2.6, WIRE_COLOR = "#3a2a20";
/** Seconds between drum cells filling; seconds the dropped weight takes to fall. */
const FILL_SECONDS = 0.25, DROP_SECONDS = 1.5;
/** Where a rider steps off at each stop: blocks from the car toward the wall. */
const STEP_OFF = 3;
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

export class RopeRuntime extends AgeRuntime {
  constructor(game, state) {
    super(game);
    const s = state ?? {};
    this.power = s.power ?? false;
    this.hung = s.hung ?? [false, false, false];
    this.third = s.third ?? false; // the third weight is at the station
    this.at = s.at ?? 0; // the stop the car is at
    this.lit = s.lit ?? [false, false, false, false];
    this.car = new RailCar(game, {path: ROPE_STOPS, ...CAR});
    this.car.s = this.car.cum[this.at]; this.car.place();
    this.wire = makeWire(ROPE_STOPS.map(([x, y, z]) => [x, y + WIRE_UP, z]));
    game.renderer.scene.add(this.wire);
    this.hanger = makeWire([[0, CAR.size[1], 0], [0, WIRE_UP, 0]]);
    this.car.group.add(this.hanger);
  }

  toJSON() { return {power: this.power, hung: this.hung, third: this.third, at: this.at, lit: this.lit}; }
  dispose() { this.car.dispose(); this.hanger.material.dispose(); this.g.renderer.scene.remove(this.wire); this.wire.geometry.dispose(); this.wire.material.dispose(); }

  update(dt) {
    this.tickTimers(dt);
    this.car.update(dt);
    if (!this.synced && !this.g.loading) { this.synced = true; this.sync(); }
  }

  /** Command. Draws drum, lamps, weights and levers for the state at once (after a load). */
  sync() {
    const w = this.g.world;
    if (this.power) this.fill(false);
    this.hung.forEach((_, k) => this.drawWeight(k));
    if (this.third) { putBlock(w, ...ROPE_THIRD.weight, 0); putBlock(w, ...ROPE_THIRD.lever, "lever_on"); }
    ROPE_LEDGE_THINGS.forEach((t, k) => t && putBlock(w, ...t.lamp, this.lit[k] ? "steam_lamp_on" : "steam_lamp_off"));
  }

  use(kind, t) {
    if (kind !== "lever") return false;
    const pos = [t.x, t.y, t.z], k = [0, 1, 2].find(i => same(weightLever(i), pos)), ledge = ledgeOfLever(pos);
    this.soundAt("lever_clunk", pos);
    if (same(pos, ROPE_STATION.sluice)) this.openSluice();
    else if (k !== undefined) this.hang(k);
    else if (same(pos, ROPE_STATION.send)) this.send();
    else if (ledge > 0) this.ledgeLever(ledge);
    else if (same(pos, ROPE_THIRD.lever)) this.dropThird();
    return true;
  }

  /** Command. Opens the sluice: spring water fills the drum cell by cell and the winch lamps light. */
  openSluice() {
    if (this.power) { this.say("The sluice is open. Water drums in the wall."); return; }
    this.power = true;
    this.fill(true);
    this.say("Spring water pours into the drum. The winch shudders and takes up the wire.");
  }

  /** Command. Fills the drum and lights the winch lamps (`slow`: cell by cell, with sound). */
  fill(slow) {
    const w = this.g.world, cells = drumCells();
    putBlock(w, ...ROPE_STATION.sluice, "lever_on");
    cells.forEach((p, i) => slow ? this.after(i * FILL_SECONDS, () => putBlock(w, ...p, "water_8")) : putBlock(w, ...p, "water_8"));
    const light = () => { for (const p of ROPE_STATION.lamps) putBlock(w, ...p, "steam_lamp_on"); if (slow) this.soundAt("winch_creak", ROPE_STATION.send); };
    if (slow) { this.soundAt("water_rush", cells[0]); this.after(cells.length * FILL_SECONDS, light); } else light();
  }

  /** Command. Hangs counterweight k on its hook, or lifts it off. */
  hang(k) {
    if (k === 2 && !this.third) { this.say("The third hook is empty. Its weight went up to a ledge and never came back."); return; }
    this.hung[k] = !this.hung[k];
    this.drawWeight(k);
    this.soundAt("winch_creak", weightCell(k, true));
  }

  /** Command. Draws counterweight k up on its hook or down on the floor (the third only once it is at the station). */
  drawWeight(k) {
    const w = this.g.world, here = k < 2 || this.third;
    putBlock(w, ...weightCell(k, true), here && this.hung[k] ? "iron_plate" : 0);
    putBlock(w, ...weightCell(k, false), here && !this.hung[k] ? "iron_plate" : 0);
    putBlock(w, ...weightLever(k), this.hung[k] ? "lever_on" : "lever_off");
  }

  /** Command. The station lever: calls the car home, or carries the rider to the stop the weights pick. */
  send() {
    if (!this.power) { this.say("The winch does not turn. The drum by the spring is dry."); return; }
    if (this.car.moving) return;
    if (this.at !== 0) { this.say("Across the canyon, the car starts back toward you."); this.car.goto(this.car.cum[0], () => { this.at = 0; }); return; }
    const stop = stopFor(this.hung);
    if (stop === 0) { this.say("The car rocks on the wire and stays. Nothing on the hooks pulls it."); return; }
    this.ride(stop);
  }

  /** Command. A ledge lever: rides the waiting car back to the station, or calls it here. */
  ledgeLever(k) {
    if (!this.power || this.car.moving) return;
    if (this.at === k) { this.ride(0); return; }
    this.say("The wire hums. The car is coming.");
    this.car.goto(this.car.cum[k], () => this.arrive(k));
  }

  /** Command. Boards the player and sends the car to a stop; steps the rider off onto the ledge there. */
  ride(stop) {
    this.car.board();
    this.soundAt("winch_creak", ROPE_STATION.send);
    this.car.goto(this.car.cum[stop], () => { this.arrive(stop); this.car.unboard(stepOff(stop)); });
  }

  /** Command. The car reached a stop: it is there now, and the lamps of every ledge up to it are lit. */
  arrive(stop) {
    this.at = stop;
    for (let k = 1; k <= stop; k++) {
      if (this.lit[k]) continue;
      this.lit[k] = true;
      putBlock(this.g.world, ...ROPE_LEDGE_THINGS[k].lamp, "steam_lamp_on");
      this.soundAt("lamp_light", ROPE_LEDGE_THINGS[k].lamp);
    }
  }

  /** Command. Drops the weighhouse's weight down the chute: it lands at the station by the third hook. */
  dropThird() {
    if (this.third) { this.say("The chute is empty. The weight went down."); return; }
    this.third = true;
    putBlock(this.g.world, ...ROPE_THIRD.weight, 0);
    putBlock(this.g.world, ...ROPE_THIRD.lever, "lever_on");
    this.soundAt("stone_scrape", ROPE_THIRD.weight);
    this.after(DROP_SECONDS, () => { this.drawWeight(2); this.soundAt("clank", weightCell(2, false)); });
    this.say("The weight rattles away down the chute. Far below, something heavy lands in the station.");
  }
}

/**
 * Pure function. Where a rider steps off at a stop: on the ledge floor a few blocks from the car toward the wall.
 *
 * @example stepOff(0) // [-22.5, 51, 0.5]
 * @example stepOff(2) // [22.5, 59, -23.5]
 */
function stepOff(stop) {
  const [x, , z] = ROPE_STOPS[stop];
  return [x + Math.sign(x) * STEP_OFF, ROPE_LEDGES[stop].floor + 1, z];
}

/** Command (creates a three.js object). The wire as a line through points [[x, y, z], ...]. */
function makeWire(points) {
  const geo = new THREE.BufferGeometry().setFromPoints(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.Line(geo, new THREE.LineBasicMaterial({color: WIRE_COLOR}));
}
