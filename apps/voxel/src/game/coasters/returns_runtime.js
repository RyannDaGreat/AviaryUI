/**
 * Return gates at run time (main thread; the pure part is returns.js): the pair of portal frames of a coaster's two return gates, and `ReturnGates`, which opens the pair when the player comes near
 * an end. The Portal Gun's two slots (portals.js) hold the two horizons, as the Tardis's door does (tardis/manager.js), and the land round the other end is kept loaded (World.pin).
 */
import {gatePortal} from "../gates/portal.js";

/**
 * Pure function. The pair of portal frames of a course's two return gates (portals.js; slot 0 the end, slot 1 the start): a horizon in the ring of each, entered from either side.
 *
 * @param {Array<ReturnType<typeof returnGateOf>>} gates - [start, end]
 * @returns {object[]} [end frame, start frame]
 */
export const returnPair = ([start, end]) => [gatePortal(end, end.side), gatePortal(start, start.side)];

/** A player this near a return gate (blocks) has the pair of the course open, and it closes when they are this far from both. */
export const OPEN_RANGE = 36, CLOSE_RANGE = 52;
/** Columns kept loaded round the end of the pair the player is not at (the view through the horizon). */
const FAR_END_COLUMNS = 2;

/**
 * Command (run time, main thread). Opens the pair of return gates of the great coaster whose end the player stands near, as the Tardis opens its door: the Portal Gun's two slots (portals.js) hold
 * the two horizons, and the land round the other end is kept loaded (World.pin). Does nothing while the player's own portals are in use. Closes the pair when the player has gone away.
 */
export class ReturnGates {
  /** @param {object} game */
  constructor(game) { this.g = game; this.open = null; }

  /** Query. Whether the player has no portal open and none on its way (as the Tardis checks). */
  portalsFree() { const P = this.g.portals; return !P.list[0] && !P.list[1] && !P.far[0] && !P.far[1] && !this.g.portalGun.shots.length; }

  /** Command. Looks at the plans near the player: opens the pair of one whose gate they are near, closes the open one when they are far from it. @param {object[]} plans - great coaster plans near the player */
  tend(plans) {
    const g = this.g, b = g.player.body, away = gate => Math.hypot(gate.centre[0] + 0.5 - b.x, gate.centre[2] + 0.5 - b.z);
    if (this.open) {
      const {gates, pair} = this.open, held = g.portals.list[0] === pair[0] && g.portals.list[1] === pair[1];
      if (!held) { this.release(false); return; } // the Portal Gun took the slots
      if (Math.min(...gates.map(away)) > CLOSE_RANGE) this.release(true);
      return;
    }
    if (g.loading || g.portalGun.travelling || !this.portalsFree()) return;
    for (const plan of plans) {
      const gates = plan.coaster.gates; // drawn only in a world of ERA_SPIRAL or later (plan.js): none before
      if (gates?.length !== 2) continue;
      if (Math.min(...gates.map(away)) > OPEN_RANGE) continue;
      const pair = returnPair(gates);
      g.portals.clear(); g.portals.commit(0, pair[0]); g.portals.commit(1, pair[1]);
      this.open = {gates, pair};
      for (const [k, gate] of gates.entries()) g.world.pin(`coaster-return-${k}`, gate.centre[0] + 0.5, gate.centre[1], gate.centre[2] + 0.5, FAR_END_COLUMNS); // both ends stay loaded: the view through each horizon
      return;
    }
  }

  /** Command. Closes the pair and lets the pins go. @param {boolean} clear - whether the portals are still ours to clear */
  release(clear) {
    if (clear) this.g.portals.clear();
    for (const k of [0, 1]) this.g.world.unpin(`coaster-return-${k}`);
    this.open = null;
  }
}
