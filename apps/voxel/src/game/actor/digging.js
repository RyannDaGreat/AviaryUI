/**
 * Steps of digging the player's way: take the pick in hand, stand within reach of a block, break it (the player's break time for that block and tool), wait for the drop to land,
 * walk onto what the break made and pick it up, and count what came. Nothing is made up: what lies in the pack is what the block dropped.
 */
import {ActorRefusal} from "./actor.js";
import {PICKUP_DELAY} from "../droplist.js";
import {pickUp, dropCellNear, madeSince} from "./errands.js";

/** Seconds past the player's pickup delay a body waits for a broken block's drop to settle before it picks it up. Not approved by owner. */
const SETTLE_SLACK = 0.1;

/**
 * Pure function. The steps that dig one block and gather what it dropped.
 *
 * @param {{x: number, y: number, z: number}} cell - the block to break
 * @param {{pick?: string, near?: (cell) => Array, onto?: (cell) => Array, shared?: boolean}} [options] - `pick`: item key held (null: bare hand); `through`: the block may give nothing (a block the pick is too weak to lift is only cleared away); `near(cell)`: walk steps to a spot within reach; `onto(cell)`: walk steps onto a cell (where a drop lies); `shared`: the work fills a crew's one store, so a drop a crewmate took first is not a failure
 * @returns {Array} steps (the last one refuses when the break gave nothing to carry)
 * @example digSteps({x: 3, y: 36, z: 4}).map(s => s.label)[0] // "take the pick in hand"
 * @example digSteps({x: 3, y: 36, z: 4}).map(s => s.label).slice(-1)[0] // "see that the block gave something"
 */
export function digSteps(cell, {pick = "copper_pickaxe", near = () => [], onto = () => [], shared = false, through = false} = {}) {
  let before = new Map(), packBefore = 0;
  // shared (a crew fills one crate): a drop a crewmate picked up first is in his pack on its way to the crate, so it is no failure of this errand; the drop must be gone from the world, not left lying
  const takeIt = shared ? a => ({verb: "pickUp", seconds: 0, finish: () => ({got: a.realm.drops.pickableAt(a.feet).length ? a.collect() : [], crewTook: true})}) : pickUp;
  const gather = {label: "gather what fell", steps: a => {
    const at = dropCellNear(a.realm.drops, {x: a.body.x, z: a.body.z}, madeSince(before));
    return at ? [...onto(at), {label: "pick it up", job: takeIt}, gather] : [];
  }};
  const packSize = a => a.inv.slots.reduce((n, s) => n + (s?.n ?? 0), 0);
  return [
    {label: "take the pick in hand", job: a => ({verb: "hold", seconds: 0, finish: () => { if (pick) a.hold(pick); before = new Map(a.realm.drops.list.map(d => [d, d.stack.n])); packBefore = packSize(a); return {}; }})},
    ...near(cell),
    {label: `break the block at ${cell.x},${cell.y},${cell.z}`, job: a => a.breakJob(cell)},
    {label: "wait for the drop to land", job: () => ({verb: "wait", seconds: PICKUP_DELAY + SETTLE_SLACK, finish: () => ({})})},
    gather,
    {label: "see that the block gave something", job: a => ({verb: "check", seconds: 0, finish: () => {
      const lying = a.realm.drops.list.some(madeSince(before));
      if (!through && packSize(a) <= packBefore && !(shared && !lying)) throw new ActorRefusal("the block gave nothing the body could pick up");
      return {};
    }})},
  ];
}
