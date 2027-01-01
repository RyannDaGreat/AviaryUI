/**
 * Where a hunter who sees no game goes next, by his own legs. In order: a place where game was seen (his own memory, or what another hunter of his town told him: knownplaces.js), then a sunflower spiral of legs round the
 * place he has reached (the woods hide a herd from a man ten blocks away, so he sweeps the ground, and he stays near the place so a herd he is walking toward stays in the world: mobs.js keeps deer near any body),
 * then the places where game WAS seen and is gone (deer move on: look near where they were), then the next woods, then a wide spiral (the rim) farther and farther out as far as the daylight lets him reach and come home from.
 * Nothing is conjured: a herd folded in a place (alive/herds.js) comes back by the rule of the world when a body is near, not by anything here. Every figure here is invented and not approved by owner.
 *
 * Glossary: lead = a place the search goes to (a remembered sighting, a gone place or a woods); centre = the lead the spiral is drawn round; leg = one walk of the spiral.
 */
import {GOLDEN_ANGLE} from "../../actor/hunt.js";
import {RETURN_RADIUS} from "../../alive/herds.js";

/** Legs of the spiral walked round a lead before the search moves to the next lead. Not approved by owner: 8. */
export const LEGS_PER_PLACE = 8;
/** Blocks between neighbouring spirals' legs (the spiral's radius at leg k is SPIRAL_SPACING x sqrt(k + 1)): about one chunk, as a place's square is (knownplaces.js CELL). Not approved by owner: 16. */
export const SPIRAL_SPACING = 16;

/** Blocks between the points of the rim spiral: the radius within which any body brings a folded herd back (alive/herds.js RETURN_RADIUS), so a herd between two points is near one of them. */
export const RIM_SPACING = RETURN_RADIUS;

/**
 * Pure function. The point of the k-th leg of a sunflower spiral round a centre: radius SPIRAL_SPACING x sqrt(k + 1), turned the golden angle from the leg before, so the legs fan out over the ground and none retraces another.
 *
 * @param {{x: number, z: number}} centre
 * @param {number} k - 0 for the first leg
 * @param {number} [spacing]
 * @returns {{x: number, z: number}}
 *
 * @example spiralPoint({x: 100, z: 50}, 0) // {x: 116, z: 50}
 * @example Math.round(Math.hypot(spiralPoint({x: 0, z: 0}, 3).x, spiralPoint({x: 0, z: 0}, 3).z)) // 32
 */
export function spiralPoint(centre, k, spacing = SPIRAL_SPACING) {
  const r = spacing * Math.sqrt(k + 1), turn = k * GOLDEN_ANGLE;
  return {x: centre.x + r * Math.cos(turn), z: centre.z + r * Math.sin(turn)};
}

/** The search of one hunter on one errand. */
export class HuntSearch {
  /**
   * Pure function (builds the object; its methods are commands). The search of one errand.
   *
   * @param {object} o
   * @param {{x: number, z: number}} o.centre - where the spiral starts (the woods the hunter walked to)
   * @param {(actor) => object|null} o.there - the nearest remembered place where game is believed to be, not offered before (it is marked offered), or null
   * @param {(actor) => object|null} o.gone - the nearest place where game was seen and is gone, not offered before, or null
   * @param {(actor) => object|null} o.woods - the nearest other woods the day lets him reach and come home from, not offered before, or null
   * @param {(actor, point: {x: number, z: number}) => object|null} o.goNear - a standing place near a point (huntwork.js goNearOf), or null
   * @param {(actor, point: {x: number, z: number}) => "ok"|"skip"|"end"} o.reach - whether the day lets him go to a point of the rim and come home: ok; skip (no way found there); end (too far for the daylight: the rim ends)
   * @param {(actor, spot) => boolean} [o.legFits] - whether a spiral leg is worth walking (its route is no great detour: a point behind water is passed over)
   * @param {number} [o.legs] - spiral legs per lead @param {number} [o.rimSpacing] - blocks between the points of the rim spiral
   */
  constructor({centre, there, gone, woods, reach, goNear, legFits = () => true, legs = LEGS_PER_PLACE, rimSpacing = RIM_SPACING}) {
    Object.assign(this, {centre, home: centre, there, gone, woods, reach, goNear, legFits, legs, rimSpacing});
    /** Spiral legs walked round the centre so far, and rim points tried so far. */
    this.k = 0; this.j = 0;
    /** What the search did, for tests and reports: [{lead: "there"|"gone"|"woods"|"rim", at: {x, z}}] in order. */
    this.record = [];
  }

  /**
   * Command. The standing place of the next walk of the search (advances the spiral, or moves the centre to a new lead and marks it offered), or null when nothing is left to try.
   *
   * @param {object} actor
   * @returns {{x: number, y: number, z: number}|null}
   *
   * @example new HuntSearch({centre: {x: 0, z: 0}, there: () => null, gone: () => null, woods: () => null, goNear: (a, p) => ({...p, y: 1})}).next({}) // {x: 16, z: 0, y: 1}
   */
  next(actor) {
    const lead = this.lead(actor);
    if (lead) {
      this.centre = {x: lead.place.x, z: lead.place.z}; this.k = 0; this.record.push({lead: lead.kind, at: this.centre});
      return this.goNear(actor, this.centre);
    }
    while (this.k < this.legs) {
      const spot = this.goNear(actor, spiralPoint(this.centre, this.k++));
      if (spot && this.legFits(actor, spot)) return spot;
    }
    return null;
  }

  /**
   * Command. The next lead, in order: game believed there (always first: a fresh sighting or a telling beats the spiral); when the spiral round the centre is done, a gone place, then other woods.
   * @param {object} actor @returns {{kind: string, place: object}|null}
   */
  lead(actor) {
    const here = this.there(actor);
    if (here) return {kind: "there", place: here};
    if (this.k < this.legs) return null;
    const gone = this.gone(actor);
    if (gone) return {kind: "gone", place: gone};
    const woods = this.woods(actor);
    if (woods) return {kind: "woods", place: woods};
    for (;;) { // the rim: a sunflower of points round home, each far enough from the last that the herds one body brings back (RETURN_RADIUS) cover the ground between; ends when the day cannot reach the next
      const point = spiralPoint(this.home, this.j++, this.rimSpacing), verdict = this.reach(actor, point);
      if (verdict === "end") return null;
      if (verdict === "ok") return {kind: "rim", place: point};
    }
  }
}
