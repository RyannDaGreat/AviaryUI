/**
 * The midday pack: a villager whose work is too far from home to walk home and back in the midday break takes their dinner from the larder at breakfast (wrapped in a cloth or in a small basket), carries it
 * in the hand to the workplace, sets it down on the ground by the workshop's tool post, and at midday sits down with the workmates who also brought one: each picks theirs up, sits on the ground with it in the
 * lap, opens it, eats it down and wraps it up. The empty cloth is put back down where it was and carried home after the afternoon's work, and put back in the larder. This file is the pure part: who sits where,
 * and the steps (meals/script.js stepOf) of each part. Where the pack is at any second is a function of the sim day and the time, so a jump in time leaves it in the right place. Every number here is invented
 * and not approved by owner.
 *
 * Glossary: pack = the wrapped dinner (`cloth` or `basket`); slot = a workmate's place at the picnic: where they stand and sit (`at`), where their pack lies (`pack`, a hand's reach in front of `at`) and
 * the way they face (`face`, a unit vector [x, z]); ring = the slots spread round a centre; row = the slots in a line along the inside of a roofed room (wet weather); post = the workshop's tool post (places.js).
 */
import {stepOf, MEAL_S} from "./script.js";
import {hash01} from "../hash.js";

/** Seconds of each part of the pack's life (invented, not approved by owner): taking it from the larder, setting it on the ground, taking it up, sitting down, opening, wrapping, standing, putting it in the larder. */
export const PACK_S = {take: 1.6, set_down: 1.8, pick_up: 1.8, sit: 1.4, open: 1.6, wrap: 1.4, stand: 1.2, put_back: 1.6};
/** The kinds of pack. */
export const PACK_KINDS = ["cloth", "basket"];
/** Blocks from the person to their pack on the ground (a hand's reach down: every body of the rig reaches 0.45, tests/frontier_pack.mjs), and the sideways offset (the right hand reaches it). */
export const PACK_AHEAD = 0.35, PACK_ASIDE = 0.1;
/** Blocks along a ring between two neighbours (a gnome is about 0.6 wide), the smallest ring, and how many eighths of a turn the ring is tried at before one fits on open ground. */
export const RING_SPACING = 0.9, RING_MIN_RADIUS = 0.9, RING_TURNS = 8;
/** People that share one cell of a roofed room (a bench is as wide as two gnomes), and the rows of the room that are used (the ones in front of the stations). */
export const PER_CELL = 2, ROOM_ROWS = [1, 2];

/**
 * Pure function. Which wrapping a person's pack has: a basket for a bowl of porridge (it would spill in a cloth), else the cloth or basket their id picks.
 * @param {{id: number}} person @param {string} dish - DISH_MODELS key @returns {"cloth"|"basket"}
 * @example packKindOf({id: 3}, "porridge") // "basket"
 */
export const packKindOf = (person, dish) => (dish === "porridge" ? "basket" : PACK_KINDS[Math.floor(hash01(person.id, 63) * PACK_KINDS.length)]);

/** Pure function. A slot for a person standing at `at` facing `face` (unit): their pack lies PACK_AHEAD in front, a little to the right. @returns {{at: number[], pack: number[], face: number[]}} @example slotAt([0, 0], [0, -1]).pack // [0.1, -0.35] */
export const slotAt = (at, face) => ({at, face, pack: [at[0] + face[0] * PACK_AHEAD - face[1] * PACK_ASIDE, at[1] + face[1] * PACK_AHEAD + face[0] * PACK_ASIDE]});

/**
 * Pure function. `n` slots spread round a centre, each standing on the outside and facing the middle, the ring turned (by eighths) to the first angle where every standing place and pack place is on open
 * ground and none is on a blocked cell. The ring is as wide as the people need (RING_SPACING each).
 *
 * @param {number[]} centre - [x, z] @param {number} n - how many people @param {(x: number, z: number) => boolean} free - whether the block cell (integers) may be stood on or have a pack set on it
 * @returns {Array<{at: number[], pack: number[], face: number[]}>|null} null: no turn of the ring fits on free ground
 * @example ringSlots([10, 10], 1, () => true)[0].at // [10.9, 10]
 * @example ringSlots([10, 10], 3, () => true).length // 3
 * @example ringSlots([10, 10], 2, () => false) // null
 */
export function ringSlots(centre, n, free) {
  const radius = Math.max(RING_MIN_RADIUS, n * RING_SPACING / (2 * Math.PI));
  for (let turn = 0; turn < RING_TURNS; turn++) {
    const slots = Array.from({length: n}, (_, i) => {
      const a = (turn / RING_TURNS + i / n) * 2 * Math.PI, out = [Math.cos(a), Math.sin(a)];
      return slotAt([centre[0] + out[0] * radius, centre[1] + out[1] * radius], [-out[0], -out[1]]);
    });
    if (slots.every(s => free(Math.floor(s.at[0]), Math.floor(s.at[1])) && free(Math.floor(s.pack[0]), Math.floor(s.pack[1])))) return slots;
  }
  return null;
}

/**
 * Pure function. The centres a ring of workmates is tried at, best first: for work out in the landscape (`anchor`: where they work), the anchor and then the cells round it, a step further out each time;
 * for a workshop, the cells straight out from its tool post (`away`: unit vector from the door outwards), starting two out so the ring does not touch the post.
 * @param {number[]|null} anchor - [x, z] of the work, or null for a workshop @param {number[]} post - [x, z] the tool post @param {number[]} away - [x, z] unit vector @param {number} count - how far out to try
 * @returns {number[][]} centres [x, z]
 * @example ringCentres(null, [10.5, 10.5], [0, 1], 3) // [[10.5, 12.5], [10.5, 13.5], [10.5, 14.5]]
 * @example ringCentres([5.5, 5.5], [0, 0], [0, 1], 1) // [[5.5, 5.5], [6.5, 5.5], [4.5, 5.5], [5.5, 6.5], [5.5, 4.5]]
 */
export const ringCentres = (anchor, post, away, count) => (anchor
  ? [anchor, ...Array.from({length: count}, (_, i) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(d => [anchor[0] + d[0] * (i + 1), anchor[1] + d[1] * (i + 1)])).flat()]
  : Array.from({length: count}, (_, i) => [post[0] + away[0] * (i + 2), post[1] + away[1] * (i + 2)]));

/**
 * Pure function. `n` slots in a roofed room: cells in rows of the room in turn (`cells`, nearest the door first), PER_CELL people to a cell side by side, each facing the way `face` says.
 * @param {number[][]} cells - cell centres [x, z], in the order they are used @param {number} n @param {number[]} face - unit vector all of them face
 * @returns {Array<{at: number[], pack: number[], face: number[]}>} as many slots as asked (the room's cells are shared more closely if there are more people than places)
 * @example roomSlots([[5.5, 5.5]], 2, [0, 1]).map(s => s.at[0]) // [5.75, 5.25]
 */
export function roomSlots(cells, n, face) {
  const per = Math.max(PER_CELL, Math.ceil(n / cells.length)), side = [-face[1], face[0]];
  return Array.from({length: n}, (_, i) => {
    const c = cells[Math.floor(i / per)], k = i % per, off = (k - (per - 1) / 2) / per;
    return slotAt([c[0] + side[0] * off, c[1] + side[1] * off], face);
  });
}

/** Pure function. The step at the larder where the person takes the pack from the cupboard (the hand brings it out). @param {{stand: number[], face: number[]}} larder - homeSite larder @param {object} meal - meal record @returns {object} */
export const takeStep = (larder, meal) => stepOf("take_pack", larder.stand, larder.stand.map((v, k) => v + larder.face[k]), PACK_S.take, {meal: {...meal, phase: "take_pack"}});

/** Pure function. The step at the larder where the empty pack goes back into the cupboard. */
export const putBackStep = (larder, meal) => stepOf("put_pack_back", larder.stand, larder.stand.map((v, k) => v + larder.face[k]), PACK_S.put_back, {carry: "pack_empty", meal: {...meal, phase: "put_pack_back"}});

/**
 * Pure function. The steps of setting the pack down at work: walk to the slot with the pack in the hand, crouch and put it on the ground in front.
 * @param {{at: number[], pack: number[], face: number[]}} slot @param {object} meal - meal record @returns {object[]} steps
 */
export const setDownSteps = (slot, meal) => [stepOf("set_pack", slot.at, slot.at.map((v, k) => v + slot.face[k]), PACK_S.set_down, {carry: "pack", meal: {...meal, phase: "set_pack", slot}})];

/**
 * Pure function. The steps of the midday picnic from where the person is: walk to their slot, crouch and take the pack up; (in the wet: carry it to the roofed room's slot); sit down on the ground
 * with it, open it in the lap, eat it down bite by bite, wrap it, stand; crouch and put it down again where the afternoon will find it.
 *
 * @param {{dry: {at: number[], pack: number[], face: number[]}, roof: {at: number[], pack: number[], face: number[], via: number[][]}|null}} sites - the slot at the post, and the slot in the room when it is wet
 * @param {object} meal - meal record @param {number} bites @param {number[][]} [exit] - waypoints out of the building the person starts in
 * @returns {{steps: object[], put: {at: number[], pack: number[], face: number[]}}} put = the slot the empty pack is left at
 * @example picnicSteps({dry: {at: [0, 0], pack: [0, -0.35], face: [0, -1]}, roof: null}, {dish: "plate_bread"}, 4).steps.map(s => s.act).join() // "pick_pack,sit_ground,open_pack,eat_pack,wrap_pack,stand_ground,put_pack"
 */
export function picnicSteps({dry, roof}, meal, bites, exit = []) {
  const use = roof ?? dry, at = use.at, look = at.map((v, k) => v + use.face[k]), live = (act, dur, more = {}) => ({...stepOf(act, at, look, dur, {meal: {...meal, phase: act.replace(/_pack$/, ""), slot: use, bites}, ...more}), live: k => ({x: at[0], z: at[1], dx: use.face[0], dz: use.face[1], moving: false, act, t: k})});
  const steps = [stepOf("pick_pack", dry.at, dry.at.map((v, k) => v + dry.face[k]), PACK_S.pick_up, {meal: {...meal, phase: "pick_pack", slot: dry, full: true}, ...(exit.length ? {via: exit} : {})})];
  if (roof) steps.push(stepOf("walk_roof", at, look, 0, {carry: "pack", meal: {...meal, phase: "walk_roof", slot: use}, via: roof.via}));
  steps.push(
    {...live("sit_ground", PACK_S.sit), carry: "pack"}, live("open_pack", PACK_S.open), live("eat_pack", bites * MEAL_S.bite), live("wrap_pack", PACK_S.wrap), {...live("stand_ground", PACK_S.stand), carry: "pack"},
    stepOf("put_pack", at, look, PACK_S.set_down, {carry: "pack", meal: {...meal, phase: "put_pack", slot: use, full: false}}));
  return {steps, put: use};
}

/**
 * Pure function. The step of taking the empty pack up from where it was left, at the end of the day's work.
 * @param {{at: number[], pack: number[], face: number[]}} slot @param {object} meal @param {number[][]} [exit] - waypoints out of the building the person works in @returns {object} step
 */
export const pickUpStep = (slot, meal, exit = []) => stepOf("pick_pack", slot.at, slot.at.map((v, k) => v + slot.face[k]), PACK_S.pick_up, {meal: {...meal, phase: "pick_pack", slot, full: false}, ...(exit.length ? {via: exit} : {})});

/**
 * Pure function. Seconds from the start of a list of timeline segments (rounds.js roundTimeline segs) up to the end of the first act named `act`; null when there is none.
 * @param {object[]} segs @param {string} act @returns {number|null}
 * @example secondsToEnd([{kind: "walk", seconds: 3}, {kind: "act", step: {act: "set_pack"}, seconds: 1.8}], "set_pack") // 4.8
 */
export function secondsToEnd(segs, act) {
  let t = 0;
  for (const s of segs) { t += s.seconds; if (s.kind === "act" && s.step.act === act) return t; }
  return null;
}
