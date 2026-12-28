/**
 * The crew of the yard's visiting ship (owner msg 256: "shouldn't we have some astronaut gnomes ... and have reasons for doing that"). Each landing
 * brings two or three astronaut gnomes who step out of the door, do an errand for the reason of the trip (haul crates to a stall or an ore pile,
 * trade, survey, plant a flag, carry samples) and go back aboard; the takeoff waits for them. A gnome that finishes a trip is paid into its savings
 * and rises through the ranks (wealth.js). The pad is an argument (ShowShip passes its own), so any pad can have a crew.
 *
 * What is where: plan.js (who, where from, why: pure) - errands.js (the steps: data) - visit.js (one landing's clock and its gnomes) -
 * look.js (the suit and the pet) - walk.js (steering and poses) - props.js (stall, pile, cargo, markers) - wealth.js (ranks, pay, the ledger).
 *
 * Cost: nothing while the ship is not parked with its real hull standing (the player within SOLID_RANGE of the pad, show.js). While it is, one clock
 * and, only with the player within CREW_NEAR blocks, the walk of two or three creatures (a handful of boxes each).
 */
import {skyState} from "../../render.js";
import {Visit} from "./visit.js";
import {visitPlan, listWords} from "./plan.js";
import {Ledger, cardOf} from "./wealth.js";
import {blocks} from "../../blocks.js";
import {buildHut} from "./hut.js";
import {fare} from "./ride.js";
import {hash3} from "../../noise.js";

/** The crew creatures are made when the player comes within CREW_NEAR blocks of the pad and removed beyond CREW_FAR (the creature manager's own range is 72). */
const CREW_NEAR = 60, CREW_FAR = 72;
/** The title of the trade window with an astronaut. */
const TRADE_TITLE = "Spaceport trade";

/** Query. The crew of the yard's ship in a game, or null (no yard, or not the home world). @param {object} g @returns {Crew|null} */
export const crewOf = g => g.space?.yard?.show?.crew ?? null;

export class Crew {
  /**
   * @param {object} game
   * @param {{pad: object, heading: number, cycle: () => number, asm: object|null}} show - the ShowShip (its pad, heading, cycle number and real ship)
   */
  constructor(game, show) {
    this.g = game; this.show = show; this.pad = show.pad; this.heading = show.heading;
    this.key = `${this.pad.x},${this.pad.z}`; this.visit = null; this.travellers = []; this.n = -1; this.near = false; this.looks = 0;
  }

  /** Query. The ledger of the astronauts' savings, in the world's memory (made on first use: the living world starts after the yard is made). */
  get ledger() { return this._ledger ??= new Ledger(this.g.alive.memory, () => this.g.alive.worldDay()); }

  /** Query. How bright the day is, 0..1 (the drawn things have no lighting pass). */
  day() { return skyState(this.g.timeOfDay).day; }

  /** Query. Whether any astronaut is out of the ship: the takeoff waits. */
  outside() { return !!this.visit?.outside(); }

  /**
   * Command. One step. The visit of this landing starts when the ship is parked with its real hull (the player is near) and ends when the ship leaves the ground (the engines run, townspeople still wave, until then). `travellers`: townspeople who left on an earlier landing and step out of the next one (this session only).
   *
   * @param {number} dt - seconds
   * @param {string} phase - the show's phase now
   * @param {object|null} asm - the real ship, or null
   * @param {number} distance - from the player to the pad (blocks)
   * @param {number} since - seconds since touchdown
   * @param {number} n - number of this landing
   */
  update(dt, phase, asm, distance, since, n) {
    if (!asm || (phase !== "park" && phase !== "ignite")) { if (this.visit) this.endVisit(); return; }
    if (this.visit && this.n !== n) this.endVisit();
    if (!this.visit) { this.visit = new Visit(this, visitPlan(this.g.world.seed, this.key, n)); this.visit.elapsed = since; this.n = n; }
    this.near = this.near ? distance < CREW_FAR : distance < CREW_NEAR;
    this.visit.update(dt, this.near, asm, phase);
  }

  /**
   * Command. A gnome of rank captain or better builds its hut by the pad (hut.js), once: the place is saved in the ledger. No slot that fits: it tries again on its next trip.
   * @param {string} key - the ledger key @param {string} name @param {boolean} near - the player is near enough to be told
   */
  buildHut(key, name, near) {
    const at = buildHut(this.g.world, this.pad, this.heading, hash3(this.n, key.length, key.charCodeAt(key.length - 1), 5));
    if (!at) return;
    this.ledger.setHut(key, at);
    if (near) this.g.say(`${name} has built a little house by the pad`);
  }

  /** Command. The visit is over. */
  endVisit() { this.visit.end(); this.visit = null; }

  /** Command. The game's world is going away. */
  dispose() { if (this.visit) this.endVisit(); }

  /**
   * Query. The card of an astronaut (title and lines, as the trade window shows), or null for a creature that is not one.
   * @param {object} mob @returns {{title: string, lines: string[]}|null}
   */
  cardFor(mob) {
    const mb = mob.crew && this.visit?.memberOf(mob);
    if (!mb) return null;
    return cardOf({name: mb.name, role: mb.role, rec: this.ledger.get(mb.key), doing: this.visit.doing(mb), haul: this.visit.haul, next: this.visit.nextStop});
  }

  /**
   * Query. What the player can buy from an astronaut: the goods it carries (brass coins for a lot), and what its next stop wants, which it pays for.
   * A buyer's coins go into its savings (`done`).
   * @param {object} mb @returns {Array<object>}
   */
  offersFor(mb) {
    const plan = this.visit.plan, sells = plan.goods.filter(g => g.item).map(g => ({give: ["gnome_coin", g.price], get: [g.item, g.lot], done: () => this.ledger.earn(mb.key, g.price)}));
    const buys = plan.to.buys.map(b => ({give: [b.item, b.n], get: ["gnome_coin", b.coins]}));
    return [...sells, ...buys];
  }

  /**
   * Command. Right click with an empty hand (or any hand on an astronaut): an astronaut opens its trade window; the ship's hull says where it is
   * going and why, one line more at each look. Returns whether the click was used.
   *
   * @param {{mobTarget: object|null, asmTarget: object|null}} aim - the interact object
   * @param {object|null} held - the held item row
   * @returns {boolean}
   */
  use(aim, held) {
    const g = this.g, mob = aim.mobTarget?.mob, visit = this.visit;
    if (!visit) return false;
    const mb = mob?.crew && visit.memberOf(mob);
    if (mb) {
      g.sound("mob_gnome_hello", mob.body.x, mob.body.y + 1, mob.body.z);
      g.emit("trade", {mob, offers: this.offersFor(mb), shop: TRADE_TITLE, card: this.cardFor(mob), readables: []});
      return true;
    }
    const f = mob && visit.folkOf(mob);
    if (f?.passenger) { g.say(`${f.name}: I am going along. ${visit.nextStop}.`); return true; }
    if (f?.arrival) { g.say(`${f.name} is back from ${f.arrival.from}, with a flag to show for it`); return true; }
    const t = aim.asmTarget;
    if (held || !t || t.kind !== "block" || t.asm !== this.show.asm || isMachine(blocks[t.id])) return false;
    g.say(this.shipLines()[this.looks++ % this.shipLines().length]);
    return true;
  }

  /** Query. What the ship says about itself, one line for each look: what it hauls, where next, who is aboard. @returns {string[]} */
  shipLines() {
    const v = this.visit;
    return [`${v.haul}.`, `${v.nextStop}.`, `Crew: ${listWords(v.plan.crew)}. ${v.members.filter(m => !m.aboard).length} out on the pad.`,
      `One passenger seat, by the right window. A ride up to the top of the sky and back is ${fare()} brass coins.`];
  }
}

/** Query. Whether a block does something when used (the console, a station, a crate, a door): the ship's own card is not told over it. @param {object} def */
const isMachine = def => !!(def.helm || def.station || def.container || def.shape === "door" || def.seat);
