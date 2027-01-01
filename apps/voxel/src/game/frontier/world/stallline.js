/**
 * The line at a stall: every buyer on his way to a stall has his OWN cell to stand in, taken at first sight of the stall (stallbuy.js sightClaims: the first frame keeperReachWhy passes from his eye; a claim made at set-out would be a reservation from a buyer who cannot see the stall), and the keeper deals with one buyer at a time in the order the buyers got there.
 * A cell is a real cell of the world from which the player's own test passes (actor/stall.js keeperReachWhy: in reach and in sight of the keeper, the stall's own counter excepted), on the customer's side of the counter.
 * One stand rule for bodies at a stall: a cell holds one body; the claim lives while its buyer is on the shop trip (it is released when the trip ends, fails, or the buyer is gone), the same "one body at a time" the larder stand has (meals/script.js clearOf);
 * the larder's rule is a timeline of a meal and body20's day/standclaim.js is windows on a task's run.t, and a shop trip has neither, so neither is wired here.
 *
 * Glossary: cell = [x, z] centre of a block column a body stands in; claim = a buyer's hold on one cell of one keeper's stall; arrived = the game clock when the buyer first stood in reach of the keeper from his cell; turn = the keeper's attention: the buyer who arrived first and is not yet done.
 */
import {levelsAt} from "./stand.js";
import {currentOf} from "./day/run.js";
import {keeperReachWhy} from "../../actor/stall.js";
import {eyeOf} from "../../actor/reach.js";
import {REACH} from "../../blockwork.js";

/** The card words of a buyer who stands in his cell and waits for the keeper's attention. */
export const WAITS_TURN = "waits his turn at the stall";

/**
 * Pure function. The cell centres within `radius` of a point, nearest first (ties: lower z, then lower x).
 * @param {number[]} at - [x, z] @param {number} radius @returns {number[][]} [x, z] each
 * @example cellsAround([0.5, 0.5], 1) // [[0.5, 0.5], [0.5, -0.5], [-0.5, 0.5], [1.5, 0.5], [0.5, 1.5]]
 */
export function cellsAround([x, z], radius) {
  const span = Math.ceil(radius), out = [];
  for (let dz = -span; dz <= span; dz++) for (let dx = -span; dx <= span; dx++) {
    const cx = Math.floor(x) + dx + 0.5, cz = Math.floor(z) + dz + 0.5, d = Math.hypot(cx - x, cz - z);
    if (d <= radius) out.push({cx, cz, d});
  }
  return out.sort((a, b) => a.d - b.d || a.cz - b.cz || a.cx - b.cx).map(({cx, cz}) => [cx, cz]);
}

/**
 * Pure function. Whether a cell lies on the customer's side of a counter (or level with it): the keeper's spot is on the other side of the target.
 * @param {number[]} cell - [x, z] @param {{spot: number[], target: number[]}} place - the keeper's stall place @returns {boolean}
 * @example customerSide([10.5, 18.5], {spot: [10.5, 20.5], target: [10.5, 19.5]}) // true (across the counter)
 * @example customerSide([10.5, 21.5], {spot: [10.5, 20.5], target: [10.5, 19.5]}) // false (behind the keeper)
 */
export const customerSide = (cell, {spot, target}) => (cell[0] - target[0]) * (target[0] - spot[0]) + (cell[1] - target[1]) * (target[1] - spot[1]) >= 0;

/**
 * Pure function. The cells ordered nearest first to a point (ties: lower z, then lower x).
 * @param {number[][]} cells @param {number[]} at - [x, z] @returns {number[][]}
 * @example nearestFirst([[3.5, 0.5], [1.5, 0.5]], [0.5, 0.5]) // [[1.5, 0.5], [3.5, 0.5]]
 */
export const nearestFirst = (cells, at) => [...cells].sort((a, b) => Math.hypot(a[0] - at[0], a[1] - at[1]) - Math.hypot(b[0] - at[0], b[1] - at[1]) || a[1] - b[1] || a[0] - b[0]);

/**
 * Pure function. The first cell no other buyer holds.
 * @param {number[][]} cells - in the order they are given out @param {number[][]} held - cells held by others @returns {number[]|null}
 * @example firstFree([[1.5, 0.5], [2.5, 0.5]], [[1.5, 0.5]]) // [2.5, 0.5]
 * @example firstFree([[1.5, 0.5]], [[1.5, 0.5]]) // null
 */
export const firstFree = (cells, held) => cells.find(c => !held.some(h => h[0] === c[0] && h[1] === c[1])) ?? null;

/**
 * Pure function. Whether a buyer has the keeper's attention: no live claim that arrived before his (ties: the earlier claim) is still in the line.
 * @param {Array<{buyer: number, arrived?: number}>} line - the claims in the order they were made @param {number} id - the buyer
 * @returns {boolean}
 * @example hasTurn([{buyer: 1, arrived: 5}, {buyer: 2, arrived: 3}], 2) // true (he came first)
 * @example hasTurn([{buyer: 1, arrived: 5}, {buyer: 2, arrived: 3}], 1) // false
 * @example hasTurn([{buyer: 1}, {buyer: 2, arrived: 3}], 2) // true (buyer 1 has not got there)
 */
export function hasTurn(line, id) {
  const mine = line.findIndex(c => c.buyer === id), at = line[mine]?.arrived;
  return at === undefined || !line.some((c, i) => c.buyer !== id && c.arrived !== undefined && (c.arrived < at || (c.arrived === at && i < mine)));
}

export class StallLine {
  /** @param {object} rt - the FrontierRuntime (g.world, stalls, avatars, shop) */
  constructor(rt) {
    this.rt = rt;
    this.lines = new Map(); // keeper id -> [{buyer, cell: [x, z], started, arrived}] in the order the claims were made
    this.cells = new Map(); // "keeper id:body" -> the cells of his stall from which the test passes, nearest the customer spot first; emptied when any block changes (the first time cells are read: see cellsOf)
    this.watching = false;
  }

  /**
   * Query (fills the `cells` cache). The cells of a keeper's stall a buyer can deal from: customer side of the counter, a cell a body can stand in (stand.js levelsAt), not the keeper's own cell or the counter's, and keeperReachWhy passes from the buyer's eye there (the one test the player's trade uses). Nearest the customer spot first.
   * @param {object} keeper - the keeper's entry (selling at a stall place) @param {number[]} at - [x, z] the customer spot (stallbuy.js customerSpot) @returns {number[][]} [x, z] each
   */
  cellsOf(keeper, at) {
    const actor = this.rt.stalls.actorOf(keeper), body = actor.body, key = `${keeper.person.id}:${body.x.toFixed(1)},${body.y},${body.z.toFixed(1)}`;
    if (this.cells.has(key)) return this.cells.get(key);
    const place = keeper.places.stall, counter = this.rt.stalls.counterOf(keeper), world = this.rt.g.world, skip = this.rt.avatars.openDoors;
    if (!this.watching) { world.on?.("block", () => this.cells.clear()); this.watching = true; }
    const passing = cellsAround([body.x, body.z], REACH.survival).filter(([cx, cz]) => {
      if (!customerSide([cx, cz], place) || (Math.floor(cx) === Math.floor(body.x) && Math.floor(cz) === Math.floor(body.z)) || counter.some(c => c.x === Math.floor(cx) && c.z === Math.floor(cz))) return false;
      const levels = levelsAt(world, Math.floor(cx), Math.floor(cz), body.y, skip);
      return levels.length > 0 && keeperReachWhy(actor, eyeOf({x: cx, y: levels.reduce((best, y) => Math.abs(y - body.y) < Math.abs(best - body.y) ? y : best), z: cz}), counter) === null;
    });
    const cells = nearestFirst(passing, at);
    this.cells.set(key, cells);
    return cells;
  }

  /** Query. The cells of a stall other buyers hold. @param {number} keeperId @param {number} [except] - a buyer who is not counted @returns {number[][]} */
  heldBy(keeperId, except) { return (this.lines.get(keeperId) ?? []).filter(c => c.buyer !== except).map(c => c.cell); }

  /** Query. The claim a buyer holds, or undefined. @param {number} id @returns {{buyer: number, cell: number[], keeper: number}|undefined} */
  claimOf(id) { for (const [keeper, line] of this.lines) { const c = line.find(c => c.buyer === id); if (c) return {...c, keeper}; } return undefined; }

  /**
   * Query. Why a buyer cannot have a cell at a stall, or null when he can (he holds one there, or one is free).
   * @param {number} id - the buyer @param {object} keeper - the keeper's entry @param {number[]} at - customer spot @returns {string|null} "no place to stand where he can see N" | "every place at N's stall is taken"
   */
  noPlaceWhy(id, keeper, at) {
    const cells = this.cellsOf(keeper, at), name = keeper.person.name;
    if (!cells.length) return `no place to stand where he can see ${name}`;
    const mine = this.claimOf(id)?.keeper === keeper.person.id;
    return mine || firstFree(cells, this.heldBy(keeper.person.id, id)) ? null : `every place at ${name}'s stall is taken`;
  }

  /**
   * Command. Gives a buyer his cell at a stall, the first free one nearest the customer spot; he keeps the cell he holds there already; a claim at another stall is let go. Mutates `lines`.
   * @param {number} id - the buyer @param {object} keeper - the keeper's entry @param {number[]} at - customer spot @returns {number[]} his cell [x, z]; throws when none is free (ask noPlaceWhy first)
   */
  claim(id, keeper, at) {
    const keeperId = keeper.person.id, had = this.claimOf(id);
    if (had?.keeper === keeperId) return had.cell;
    this.release(id);
    const cell = firstFree(this.cellsOf(keeper, at), this.heldBy(keeperId));
    if (!cell) throw new Error(`stall line: no free cell at ${keeper.person.name}'s stall for buyer ${id}`);
    this.lines.set(keeperId, [...(this.lines.get(keeperId) ?? []), {buyer: id, cell, started: false}]);
    return cell;
  }

  /** Command. Lets a buyer's claim go and clears his waiting words. Mutates `lines` and the card note. @param {number} id */
  release(id) {
    for (const [keeper, line] of this.lines) { const rest = line.filter(c => c.buyer !== id); if (rest.length === line.length) continue; if (rest.length) this.lines.set(keeper, rest); else this.lines.delete(keeper); }
    if (this.rt.avatars.notes?.get(id) === WAITS_TURN) this.rt.avatars.notes.delete(id);
  }

  /**
   * Command. A buyer stands in reach of the keeper: notes when he first did, and says whether the keeper has his turn now; he who waits has WAITS_TURN on his card. A buyer with no claim has his turn (no line). Mutates the claim and the card note.
   * @param {number} id - the buyer @param {number} keeperId @returns {boolean} true when it is his turn
   */
  turn(id, keeperId) {
    const line = this.lines.get(keeperId) ?? [], mine = line.find(c => c.buyer === id);
    if (!mine) return true;
    mine.arrived ??= this.rt.clock;
    const his = hasTurn(line, id), notes = this.rt.avatars.notes;
    if (his && notes?.get(id) === WAITS_TURN) notes.delete(id);
    if (!his) notes?.set(id, WAITS_TURN);
    return his;
  }

  /**
   * Command. Lets go the claims whose buyer is gone, dead, failed, or has left the shop duty after being on it. Mutates `lines`.
   * @param {Set<number>} failed - the shop desk's failed buyers
   */
  sweep(failed) {
    for (const line of [...this.lines.values()]) for (const c of line) {
      const e = this.rt.avatars.entries.get(c.buyer), task = e?.day && currentOf(e.day), onShop = task?.kind === "work" && task.duty === "shop";
      if (onShop) c.started = true;
      if (!e || !this.rt.stalls.alive(e) || failed.has(c.buyer) || (c.started && !onShop)) this.release(c.buyer);
    }
  }
}
