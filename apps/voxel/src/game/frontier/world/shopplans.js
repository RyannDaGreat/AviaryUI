/**
 * The plan builder of the workshop trades: a worker's whole job of one piece of work (take the tool, fetch a piece, work it, carry the product to its stack, put the tool back) written as a
 * list of plans (rigplan.js), one plan per PHASE. A phase ends where a thing changes into another thing (a lump of ore becomes a hot bar in the forge, a log becomes a plank on the bench): the next
 * plan lists the new thing where the old one lay. Which things are held, which lie where, is tracked here, so a trade writes only what the person does: walk, take, put, strike, wait.
 * Pure geometry and steps; shopcrew.js decides WHEN (the sim's goods) and plays them.
 *
 * Glossary: phase = one plan of a chain (rigplan.js); station = {x, z, yaw} where the person stands for a step (woodplans.js stationAt); place = {pos, rot} of a thing in the WORLD (rigthings.js lyingAt);
 * thing = the rig's holding class of an object (people/handwork.js THINGS: "tool" one hand, "block" two hands) and model = what it looks like (rigthings.js MODELS); swap = at a phase boundary an
 * object is replaced by another at the same place or in the same hand.
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {ROUND_WALK_SPEED} from "./rounds.js";
import {lineOf, TURN_SECONDS} from "./rigplan.js";
import {lyingAt} from "./rigthings.js";
import {stationAt} from "./woodplans.js";

/** Blocks ahead of and to the right of the feet a tool is laid down on the ground (every body reaches there bending over; as woodplans.js LAY_AHEAD). */
export const TOOL_LAY_AHEAD = 0.35, TOOL_LAY_RIGHT = 0.35;

/** Pure function. A walk step along a path of [x, z] waypoints. @example walkStep([[0, 3]]).kind // "walk" */
export const walkStep = path => ({kind: "walk", path, speed: ROUND_WALK_SPEED});

/**
 * Pure function. The place a tool lies on the ground in front of the right hand of a person at a station (handle along the ground, head forward).
 * @param {string} model - rigthings.js MODELS key of the tool @param {{x: number, z: number, yaw: number}} st @param {number} ground - y of the floor
 * @returns {{pos: number[], rot: number[]}}
 * @example toolLayPlace("smithhammer", {x: 0, z: 0, yaw: 0}, 41).pos[1] > 41 // true (the head's half height above the floor)
 */
export function toolLayPlace(model, st, ground) {
  const fwd = [-Math.sin(st.yaw), -Math.cos(st.yaw)], right = [Math.cos(st.yaw), -Math.sin(st.yaw)];
  return lyingAt(model, [st.x + fwd[0] * TOOL_LAY_AHEAD + right[0] * TOOL_LAY_RIGHT, st.z + fwd[1] * TOOL_LAY_AHEAD + right[1] * TOOL_LAY_RIGHT], ground, st.yaw + Math.PI / 2, Math.PI / 2);
}

/** Pure function. The state a plan's object list wants for an object state ({held} or {place}). */
const listed = (def, s) => ({thing: def.thing, model: def.model, hold: def.hold, ...(s.held ? {held: true} : {place: s.place})});

/**
 * A chain of plans being written. Command (mutates the builder): every method adds a step to the current phase and returns the builder.
 *
 * @example
 * const b = new PlanBuilder({x: 0, z: 0, yaw: 0}).object("h", "tool", "smithhammer", "one_hand", {place: {pos: [0, 1, 0], rot: [0, 0, 0]}});
 * b.take("h", {x: 0, z: 0.5, yaw: 0}).walk([[0, 3]]).finish({x: 0, z: 3, yaw: 0}).length // 1 (one phase)
 */
export class PlanBuilder {
  /** @param {{x: number, z: number, yaw: number}} start */
  constructor(start) { this.defs = new Map(); this.states = new Map(); this.phases = []; this.begin(start); }

  /** Command. Starts a phase at a place, listing every object that exists now. */
  begin(start) { this.cur = {start: {x: start.x, z: start.z, yaw: start.yaw}, objects: Object.fromEntries([...this.states].map(([id, s]) => [id, listed(this.defs.get(id), s)])), steps: []}; this.phases.push(this.cur); }

  /** Command. Declares an object. @param {string} id @param {string} thing - THINGS key @param {string} model - MODELS key @param {string} hold @param {{held?: boolean, place?: object}} state */
  object(id, thing, model, hold, state) {
    this.defs.set(id, {thing, model, hold}); this.states.set(id, state.held ? {held: true} : {place: state.place}); this.cur.objects[id] = listed(this.defs.get(id), this.states.get(id));
    return this;
  }

  /** Query. The object `id`'s state: {held: true} or {place}. @param {string} id */
  stateOf(id) { return this.states.get(id); }

  /** Command. Walks along waypoints. @param {number[][]} path */
  walk(path) { this.cur.steps.push(walkStep(path)); return this; }

  /** Command. Takes an object from where it lies, standing at `st` (the hand closes, the object is lifted into the hold). @param {string} id @param {object} st @param {object} [extra] - tag, sound */
  take(id, st, extra = {}) {
    const d = this.defs.get(id), s = this.states.get(id);
    if (!s.place) throw new Error(`shopplans: take ${id}: it is already in a hand`);
    this.cur.steps.push({kind: "take", id, thing: d.thing, hold: d.hold, place: s.place, st, ...extra}); this.states.set(id, {held: true});
    return this;
  }

  /** Command. Puts a held object down at a place, standing at `st` (the object goes to the place, the hand opens, the arm comes back). @param {string} id @param {object} place @param {object} st @param {object} [extra] - tag, sound */
  put(id, place, st, extra = {}) {
    const d = this.defs.get(id), s = this.states.get(id);
    if (!s.held) throw new Error(`shopplans: put ${id}: it is not in a hand`);
    this.cur.steps.push({kind: "put", id, thing: d.thing, hold: d.hold, place, st, ...extra}); this.states.set(id, {place});
    return this;
  }

  /** Command. Strikes with the held tool `id`: `strikes` blows whose head touches `surface` (rigplan.js strike step). @param {{id: string, style: string, surface: object, strikes: number, st: object, tag?: string, sound?: string[]}} g */
  strike(g) {
    if (!this.states.get(g.id).held) throw new Error(`shopplans: strike with ${g.id}: it is not in a hand`);
    this.cur.steps.push({kind: "strike", id: g.id, tool: this.defs.get(g.id).model, style: g.style, strikes: g.strikes, st: g.st, surface: g.surface, ...(g.tag ? {tag: g.tag} : {}), ...(g.sound ? {sound: g.sound} : {})});
    return this;
  }

  /** Command. Stands at `st` for `seconds` (holding what is held), then goes on (a finite hold: a pause in the work). @param {object} st @param {number} seconds @param {string} [tag] */
  pause(st, seconds, tag) { this.cur.steps.push({kind: "hold", st, dur: seconds, ...(tag ? {tag} : {})}); return this; }

  /**
   * Command. Ends the phase (the person stands at `st`, holding what is held) and starts the next one there. `swaps` replace objects at this boundary: {oldId: {id, model}} makes the new object where the
   * old one was (in the same hand or at the same place); the old one is gone.
   * @param {{x: number, z: number, yaw: number}} st @param {Record<string, {id: string, model: string}>} [swaps]
   */
  next(st, swaps = {}) {
    this.cur.steps.push({kind: "hold", st});
    for (const [oldId, to] of Object.entries(swaps)) {
      const d = this.defs.get(oldId), s = this.states.get(oldId);
      this.defs.delete(oldId); this.states.delete(oldId); this.defs.set(to.id, {...d, model: to.model}); this.states.set(to.id, s);
    }
    this.begin(st);
    return this;
  }

  /** Command. Removes objects from the next phases (they are not in the world any more). @param {string[]} ids */
  drop(...ids) { for (const id of ids) { this.defs.delete(id); this.states.delete(id); delete this.cur.objects[id]; } return this; }

  /** Command. Ends the last phase standing at `st`. @param {object} st @returns {object[]} the plans (rigplan.js shape {start, objects, steps}) */
  finish(st) { this.cur.steps.push({kind: "hold", st}); return this.phases; }
}

/**
 * Pure function. Seconds a chain of plans takes until the last one is standing: every plan's time to its final hold (the hold goes on).
 * @param {object[]} plans @returns {number}
 * @example planChainSeconds([{start: {x: 0, z: 0, yaw: 0}, objects: {}, steps: [{kind: "walk", path: [[0, -3]], speed: 1.5}, {kind: "hold", st: {x: 0, z: -3, yaw: 0}}]}]) // 2
 */
export const planChainSeconds = plans => plans.reduce((sum, p) => sum + lineOf(p).at(-1).start, 0);

/**
 * Pure function. The station of a person who stands at `at` facing `target` (woodplans.js stationAt), as a cell point.
 * @example standing([0, 2], [0, 0]).yaw // 0
 */
export const standing = (at, target) => stationAt(at, target);

export {TURN_SECONDS, lineOf};
