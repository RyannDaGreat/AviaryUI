/**
 * The military module: guns (guns.js), their effects (fx.js), locked crates and medical items (use.js) and drivable vehicles (../vehicles/).
 * The game makes one per world (`game.military`) and calls `update`, `draw`, `stop`, `toJSON` and `use`.
 */
import {GunFx} from "./fx.js";
import {Guns} from "./guns.js";
import {useMilitary} from "./use.js";
import {Vehicles} from "../vehicles/index.js";
import {Grapple} from "../weapons/grapple.js";
import {Guard} from "../weapons/shield.js";
import {Wheel} from "../weapons/wheel.js";
import {ArenaRun} from "../weapons/arena_run.js";
import {placeDeckKeepers, DECK_LOOK_PERIOD} from "../front/armory.js";

export class Military {
  /** @param {object} game - the Game, after its assemblies and projectiles exist */
  constructor(game, spec) {
    this.g = game;
    this.fx = new GunFx(game);
    this.guns = new Guns(game, this.fx);
    this.guns.fromJSON(spec?.guns);
    this.vehicles = new Vehicles(game, spec?.vehicles);
    this.grapple = new Grapple(game);
    this.guard = new Guard(game);
    this.wheel = new Wheel(game);
    this.arena = new ArenaRun(game);
  }

  /** Command. One frame. @param {number} dt */
  update(dt) {
    const g = this.g;
    this.fx.update(dt); // first: a flash or tracer made this step then lives to be drawn at least once, even on a long step
    this.guns.update(dt, this.vehicles.driving ? null : g.interact.held); // the trigger belongs to the vehicle while driving
    this.vehicles.update(dt);
    this.grapple.update(dt);
    this.wheel.update(dt);
    this.arena.update(dt);
    this.deckLook = (this.deckLook ?? 0) - dt;
    if (this.deckLook <= 0) { this.deckLook = DECK_LOOK_PERIOD; placeDeckKeepers(g); } // the Armory keeper of a carrier near you
    const held = g.interact.held;
    if (g.input.wasPressed("inspect") && (held?.kind === "gun" || held?.kind === "weapon")) { if (!(g.player.sneaking && held.mil && this.guns.cycleMastered(held.gun))) g.hand.inspectNow(); } // turn the weapon over in front of you (weapons/skins.js)
  }

  /** Command. Right button: bandages, keys, fuel cans, vehicles. Returns true when the click was used. */
  use(target, held) { return useMilitary(this.g, this, target, held); }

  /** Query. The Hud readout of the held gun, or null. */
  ammoInfo(held) { return held?.mil ? this.guns.ammoInfo(held) : null; }

  /** Query. Lights for the dynamic light list. */
  lights() { return [...this.guns.lights(), ...this.vehicles.lights()]; }

  /** Query. View-field multiplier from the sights and the tank scope. */
  get zoom() { return this.guns.zoom; }

  /** Query. Whether the hand is hidden (scope, driving). */
  get hideHand() { return this.guns.hideHand || this.vehicles.driving; }

  /** Query. Saved state. */
  toJSON() { return {guns: this.guns.toJSON(), vehicles: this.vehicles.toJSON()}; }

  /** Command. Frees everything (leaving a world). */
  stop() { this.grapple.release(); this.wheel.open = false; this.g.input.captureLook = false; this.guns.clear(); this.fx.clear(); this.vehicles.stop(); this.fx.group.parent?.remove(this.fx.group); }
}
