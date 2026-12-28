/**
 * The arsenal at play: reads the trigger for the weapon in hand (designs.js), spends ammunition, fires, and steps everything it set going:
 * shots in flight (shots.js), nailed creatures and stuck bolts (pins.js), the beam (beam.js) and the gauntlet's load (kinetic.js).
 * The game makes one per world (`game.arsenal`) and calls `update`, `use`, `lights`, `ammoInfo`, `zoom` and `clear`.
 */
import * as THREE from "three";
import {viewAxes} from "../military/data.js";
import {aimPoint, ballisticAim, muzzleAt} from "./sights.js";
import {heldPoint, shotLook} from "./gunsmith.js";
import {WEAPONS, ARSENAL_AMMO, chargeDamage} from "./designs.js";
import {Shots} from "./shots.js";
import {Pins} from "./pins.js";
import {Beam} from "./beam.js";
import {Kinetic} from "./kinetic.js";
import {NetFx} from "./netfx.js"; // online (netfx.js)
import {registerRangeBuild} from "./range.js";

registerRangeBuild(); // the Combat Range demo build (range.js)

/** Where a shot leaves when no weapon is drawn, relative to the eye (blocks forward, right, down); raised to the sights it moves onto the view axis. */
const HIP_MUZZLE = {forward: 0.75, right: 0.22, down: 0.18};
/** Muzzle flash size (blocks) of the weapons that burn a charge: the seeker's motor and the mortar's. The bow only twangs. */
const FLASH = {rocket: 0.16, cluster: 0.2};
/** Camera kick (degrees) of each kind of weapon when it fires. */
const KICK = {bolt: 3, rocket: 6, cluster: 7, charge: 4, grenade: 0, kinetic: 2};
/** Seconds the hit marker shows on the crosshair. */
const HIT_MARK_TIME = 0.14;
/** Seconds between replays of the beam's buzz while it fires. */
const BEAM_SOUND_GAP = 0.13;
/** Seconds after the bow fires that the crank sound starts (the string is wound back during the reload). */
const CRANK_DELAY = 0.25;
/** Seconds of a power cell swap (the off hand pulls the spent cell and pushes a fresh one in, arsenal/rig.js), and when its sounds play (shares). */
const CELL_SWAP = 0.9, CELL_OUT_AT = 0.15, CELL_IN_AT = 0.65;
/** A charging lance's glow strip shines up to this many times brighter. */
const LANCE_GLOW = 2.5;
/** Share of a tube's reload when the round slides home (its sound; the same share as its rig, arsenal/models.js). */
const TUBE_IN_AT = 0.5;
/** Shot kind (shots.js) of each weapon kind that fires a projectile. */
const SHOT_KIND = {bolt: "bolt", rocket: "rocket", cluster: "shell"};
/** Grenades leave the hand this far up (blocks/s) on top of the throw, so a level throw still arcs. */
const TOSS_LIFT = 3;

export class Arsenal {
  /** @param {object} game - the Game, after its military module exists (shared effects) */
  constructor(game) {
    this.g = game;
    this.group = new THREE.Group();
    game.renderer.scene.add(this.group);
    this.pins = new Pins(game, this.group);
    this.shots = new Shots(game, this.group, this.pins);
    this.beam = new Beam(game, this.group);
    this.kinetic = new Kinetic(game, this.group);
    this.net = new NetFx(game, this.shots, this.group); // online (netfx.js)
    this.cooldown = 0; this.hit = 0; this.charge = -1; this.beamSound = 0; this.heldKey = null;
    this.cellLeft = Object.fromEntries(Object.entries(WEAPONS).filter(([, w]) => w.ammo === "power_cell").map(([key]) => [key, 0]));  // seconds of beam / lance shots left in the loaded power cell, per weapon that burns cells
    this.later = [];
  }

  /** Query. View-field multiplier while a weapon is raised to its sights (1 otherwise). */
  get zoom() { const w = WEAPONS[this.heldKey]; return w ? 1 - this.g.hand.raised() * (1 - w.zoom) : 1; }

  /** Command. The crosshair's hit marker (a shot of ours struck a creature). */
  markHit() { this.hit = HIT_MARK_TIME; }

  /** Command. Right click with an arsenal item: the gauntlet lifts or drops; the others raise their sights (hand.js). Returns whether the click was used. */
  use(held) { return held?.arsenal === "heave_gauntlet" ? this.kinetic.grab(WEAPONS.heave_gauntlet) : false; }

  /** Query. HUD readout of the held weapon: name, ammunition and count (-1 in creative), and the hit marker. */
  ammoInfo(held) {
    const w = WEAPONS[held.arsenal], creative = this.g.player.mode === "creative", inv = this.g.inventory;
    if (w.kind === "kinetic") return {gun: w.name, ammo: this.kinetic.load ? `holding ${this.kinetic.loadName}` : "right click to lift", count: "", hit: this.hit > 0};
    const key = w.ammo ?? held.key, name = w.ammo ? ARSENAL_AMMO[w.ammo].name : `${w.name}s`;
    const charging = w.kind === "charge" && this.charge >= 0 ? ` ${Math.round(Math.min(1, this.charge / w.charge) * 100)}%` : "";
    return {gun: `${w.name}${charging}`, ammo: name, count: creative ? -1 : inv.count(key), hit: this.hit > 0};
  }

  /**
   * Command. One frame: timers, the weapon in hand, and everything in flight.
   * @param {number} dt
   * @param {object|null} held - item definition in hand
   */
  update(dt, held) {
    const g = this.g, input = g.input, key = held?.arsenal ?? null, w = key ? WEAPONS[key] : null;
    this.cooldown = Math.max(0, this.cooldown - dt); this.hit = Math.max(0, this.hit - dt);
    for (const job of [...this.later]) { job.t -= dt; if (job.t <= 0) { this.later.splice(this.later.indexOf(job), 1); job.fn(); } }
    if (this.heldKey !== key) { this.charge = -1; this.beam.stop(); }
    this.heldKey = key;
    this.pins.update(dt); this.shots.update(dt);
    this.net.update(dt); // online (netfx.js)
    this.kinetic.update(dt, key === "heave_gauntlet" ? w : null);
    if (!w || g.player.dead || g.player.mode === "spectator") { this.beam.stop(); return; }
    switch (w.kind) {
      case "beam": this.updateBeam(w, dt); break;
      case "charge": this.updateLance(w, dt); break;
      case "kinetic": if (input.wasPressed("attack") && this.cooldown <= 0) { this.kinetic.push(w); this.recoil(w); } break;
      case "grenade": if (input.wasPressed("attack") && this.cooldown <= 0) this.toss(w); break;
      default: if (input.wasPressed("attack") && this.cooldown <= 0 && this.spend(w)) this.fire(w);
    }
  }

  /** Query. Where shots leave the weapon in hand this frame (its model's muzzle, arsenal/gunsmith.js), and the view axes. */
  muzzle() {
    const g = this.g, p = g.player, axes = viewAxes(p.yaw, p.pitch);
    return {pos: heldPoint(g, g.interact.held, "muzzle")?.world ?? muzzleAt(p.eye, p.dir, axes, HIP_MUZZLE, g.hand.raised()), axes};
  }

  /**
   * Command. Takes one round of a weapon's ammunition from the pack (none in creative). Says so and clicks when there is none.
   * @returns {boolean} whether there was a round
   */
  spend(w) {
    const g = this.g;
    if (g.player.mode === "creative") return true;
    if (g.inventory.count(w.ammo) > 0) { g.inventory.remove(w.ammo, 1); return true; }
    g.sound("gun_empty"); g.say(`Out of ${ARSENAL_AMMO[w.ammo].name}s`); this.cooldown = 0.3;
    return false;
  }

  /**
   * Command. Uses up a power cell's worth: `share` of a cell's capacity (seconds of beam, or one lance shot); a new cell is taken when the
   * loaded one runs out. Returns false when there is no power left.
   */
  drawPower(w, share) {
    const left = this.cellLeft[this.heldKey];
    if (left >= share) { this.cellLeft[this.heldKey] = left - share; return true; }
    if (!this.spend(w)) return false;
    this.cellLeft[this.heldKey] = left + (w.kind === "beam" ? w.cellSeconds : w.shotsPerCell) - share;
    this.swapCell();
    return true;
  }

  /** Command. The cell swap a fresh cell takes: the off hand's animation and its two sounds. */
  swapCell() {
    const g = this.g;
    g.hand.reloadNow(CELL_SWAP);
    this.later.push({t: CELL_SWAP * CELL_OUT_AT, fn: () => g.sound("rl_mag_out")}, {t: CELL_SWAP * CELL_IN_AT, fn: () => g.sound("rl_mag_in")});
  }

  /** Command. Fires a bolt, a seeker rocket or a mortar shell from the muzzle onto the point under the crosshair. */
  fire(w) {
    const g = this.g, p = g.player, {pos, axes} = this.muzzle(), gravity = w.gravity ?? 0;
    const dir = ballisticAim(pos, aimPoint(g, p.eye, p.dir), w.speed, gravity) ?? p.dir;
    this.shots.launch({kind: SHOT_KIND[w.kind], weapon: w, pos, vel: dir.map(v => v * w.speed), gravity, damage: w.dmg, bounces: w.bounces, light: w.light ?? 0});
    this.net.shot(SHOT_KIND[w.kind], this.heldKey, pos, dir.map(v => v * w.speed)); // online (netfx.js)
    this.cooldown = w.cooldown;
    g.sound(w.sfx);
    g.particles.burst(pos, w.kind === "bolt" ? [0.8, 0.8, 0.8] : [1, 0.7, 0.3], w.kind === "bolt" ? 3 : 12, 2, 0.08, 0.4, -0.5);
    if (FLASH[w.kind]) shotLook(g, g.military.fx, g.interact.held, FLASH[w.kind], axes, false);
    this.recoil(w);
    if (g.player.mode !== "creative") g.interact.wearHeld(1);
    if (w.kind === "bolt") { g.hand.reloadNow(w.reload); this.later.push({t: CRANK_DELAY, fn: () => g.sound("ars_crank")}); }
    else { g.hand.reloadNow(w.cooldown); this.later.push({t: w.cooldown * TUBE_IN_AT, fn: () => g.sound(w.kind === "rocket" ? "rl_rocket_in" : "rl_round_in")}); } // the next round slides into the tube
  }

  /** Command. Camera kick and the hand's recoil. */
  recoil(w) {
    const g = this.g, k = (KICK[w.kind] ?? 0) * Math.PI / 180;
    g.kick.pitch += k * 0.6; g.player.pitch = Math.min(Math.PI / 2 - 0.02, g.player.pitch + k * 0.2);
    g.hand.swingNow();
    g.interact.muzzle = Math.max(g.interact.muzzle, w.kind === "kinetic" ? 0 : 0.05);
  }

  /** Command. The beam while the trigger is held and there is power; dark otherwise. */
  updateBeam(w, dt) {
    const g = this.g, p = g.player;
    if (!g.input.isDown("attack") || !this.drawPower(w, dt)) { this.beam.stop(); return; }
    const path = this.beam.fire(this.muzzle().pos, p.eye, p.dir, w, dt);
    this.net.beam(path); // online (netfx.js)
    this.beamSound -= dt;
    if (this.beamSound <= 0) { g.sound(w.sfx, undefined, undefined, undefined, {volume: 0.7}); this.beamSound = BEAM_SOUND_GAP; if (g.player.mode !== "creative") g.interact.wearHeld(1); }
  }

  /** Command. The lance: holding the trigger charges it (sparks gather at the muzzle); letting go fires a bolt of light. */
  updateLance(w, dt) {
    const g = this.g, p = g.player, input = g.input;
    if (input.isDown("attack")) {
      if (this.charge < 0 && this.cooldown <= 0 && (g.player.mode === "creative" || this.cellLeft[this.heldKey] >= 1 || g.inventory.count(w.ammo) > 0)) { this.charge = 0; g.sound("ars_charge"); }
      if (this.charge >= 0) {
        this.charge += dt;
        const share = Math.min(1, this.charge / w.charge), at = this.muzzle().pos;
        g.hand.setGlow(1 + share * LANCE_GLOW);
        if (Math.random() < dt * 40 * share) g.particles.add(at.map(v => v + (Math.random() - 0.5) * 0.2 * (1 - share)), [0, 0, 0], [0.6, 0.95, 1], 0.03 + share * 0.05, 0.12, 0);
      }
      return;
    }
    if (this.charge < 0) return;
    const held = this.charge;
    this.charge = -1;
    g.hand.setGlow(1);
    if (!this.drawPower(w, 1)) return;
    const {pos} = this.muzzle(), full = held >= w.charge, dir = ballisticAim(pos, aimPoint(g, p.eye, p.dir), w.speed, 0) ?? p.dir;
    this.shots.launch({kind: "lance", weapon: w, pos, vel: dir.map(v => v * w.speed), gravity: 0, damage: chargeDamage(w, held), pierce: full ? w.pierce : 0, light: w.light});
    this.net.shot("lance", this.heldKey, pos, dir.map(v => v * w.speed)); // online (netfx.js)
    this.cooldown = w.cooldown;
    g.sound(w.sfx, undefined, undefined, undefined, {pitch: full ? 0.85 : 1.15});
    this.recoil(w);
    if (g.player.mode !== "creative") g.interact.wearHeld(1);
  }

  /** Command. Throws one grenade from the held stack: an arc from the hand, with the player's own speed added. */
  toss(w) {
    const g = this.g, p = g.player, {right} = viewAxes(p.yaw, p.pitch), b = p.body;
    const pos = p.eye.map((v, i) => v + p.dir[i] * 0.5 + right[i] * 0.2);
    const vel = p.dir.map((v, i) => v * w.speed + [b.vx, b.vy + TOSS_LIFT, b.vz][i]);
    this.shots.launch({kind: "grenade", weapon: w, pos, vel, gravity: w.gravity, damage: w.dmg, fuse: w.fuse});
    this.net.shot("grenade", this.heldKey, pos, vel); // online (netfx.js)
    if (p.mode !== "creative") g.inventory.takeOne(g.inventory.selected);
    this.cooldown = w.cooldown;
    g.sound(w.sfx); g.hand.swingNow();
  }

  /** Query. Lights for the dynamic light list: glowing shots and where the beam lands. */
  lights() { return [...this.shots.lights(), ...this.beam.lights(WEAPONS.glint_beam), ...(this.net?.lights() ?? [])]; }

  /** Command. Frees everything (leaving a world). */
  clear() {
    this.shots.clear(); this.pins.clear(); this.beam.stop(); this.kinetic.clear(); this.later = [];
    this.net.clear(); // online (netfx.js)
    this.g.renderer.scene.remove(this.group);
  }
}
