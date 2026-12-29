/**
 * Real block loss becomes sim damage, and the sim's repair puts the blocks back block by block. Every snapshot (and right after a Play god
 * tool) the Mender compares each standing house, workshop and venue in the world with its finished model (damage.js): blocks missing
 * beyond what the sim already knows are sent as a damage_building command (v7), and while the sim's mend project runs the missing
 * blocks come back in repair order (ground first, support order), a prefix that grows with the labor done. Nothing comes back when
 * no builder works: the mend project's progress does not move (its `stalled` text says why; diagnose.js repairWords shows it).
 *
 * Glossary: pair = a plan lot with the sim building standing on it; missing0 = the blocks missing when the sim was told, in repair order;
 * awaiting = the command was sent and the sim's answer (a snapshot with that damage) has not arrived yet.
 * Every number here is invented, not approved by owner. A lot is paired with a building by order (the k-th house lot with the k-th standing house).
 */
import {missingBlocks, restoredBlocks, lostShare} from "./damage.js";
import {modelOf} from "./underway.js";
import {GROUND_Y} from "./paint.js";

/** What world.getBlock returns for a cell in a column that is not loaded. */
const UNLOADED = -1;
/** What world.getBlock returns for an empty cell. */
const AIR = 0;
/** Percent of the mend labor that counts as all done. */
const ALL_DONE = 100;
/** A loss below this many whole blocks is not damage (the share rounds to nothing). */
const MIN_BLOCKS_LOST = 1;

/**
 * Pure function. The standing buildings of a town and the lots they stand on, paired by order of appearance.
 * @param {{lots: Array<{kind: string}>}} planTown @param {{buildings: {list: Array<{id: number, kind: string, job: string|null, damage?: number}>}}} snapTown
 * @returns {Array<{lot: object, building: object, name: string}>} name = what the painter calls it ("house", "smith", "tavern")
 * @example pairBuildings({lots: [{kind: "house"}, {kind: "workplace:smith"}, {kind: "plot"}]}, {buildings: {list: [{id: 5, kind: "workplace", job: "smith"}, {id: 2, kind: "house", job: null}]}}).map(p => p.building.id) // [2, 5]
 */
export function pairBuildings(planTown, snapTown) {
  const used = new Map(), out = [];
  for (const lot of planTown.lots) {
    const [kind, what] = lot.kind.split(":");
    if (kind !== "house" && kind !== "workplace" && kind !== "venue") continue;
    const name = kind === "house" ? "house" : what, k = used.get(lot.kind) ?? 0;
    const mine = snapTown.buildings.list.filter(b => (kind === "house" ? b.kind === "house" : kind === "workplace" ? b.kind === "workplace" && b.job === what : b.kind === what));
    used.set(lot.kind, k + 1);
    if (mine[k]) out.push({lot, building: mine[k], name});
  }
  return out;
}

/**
 * Pure function. How far the mend of a building is, 0 to 100 (100 when it has no damage and no mend project).
 * @param {{id: number, damage?: number}} building @param {Array<{kind: string, mend: number|null, daysDone: number, daysTotal: number}>} progress
 * @example mendPercent({id: 3, damage: 0.2}, [{kind: "repair", mend: 3, daysDone: 1, daysTotal: 4}]) // 25
 * @example mendPercent({id: 3, damage: 0}, []) // 100
 */
export function mendPercent(building, progress) {
  const p = progress.find(q => q.kind === "repair" && q.mend === building.id);
  if (p) return p.daysTotal ? 100 * p.daysDone / p.daysTotal : 0;
  return building.damage > 0 ? 0 : ALL_DONE;
}

export class Mender {
  /** @param {object} rt - the FrontierRuntime (needs rt.g.world, rt.live.put, rt.sim.command) */
  constructor(rt) { this.rt = rt; this.state = new Map(); this.sighted = new Map(); } // sighted: key -> blocks missing at the last look that found new loss

  /** Query. The block id the world holds at a cell. */
  blockAt = (x, y, z) => this.rt.g.world.getBlock(x, y, z);

  /**
   * Command. Compares the world with the snapshot: sends real new block loss to the sim and puts mended blocks back. Writes blocks without recording edits.
   * @param {object} plan - live plan @param {object} snap - newest snapshot @returns {Promise<void>}
   */
  async scan(plan, snap) {
    if (this.rt.live.todo.length) return; // a repaint is still queued: the world is not yet what the plan says, so a difference is not damage
    const sends = [];
    for (const planTown of plan.towns) {
      const snapTown = snap.towns[planTown.id];
      if (!snapTown?.buildings?.list) continue;
      for (const pair of pairBuildings(planTown, snapTown)) {
        const send = this.check(planTown, snapTown, pair);
        if (send) sends.push(this.rt.sim.command(send));
      }
    }
    await Promise.all(sends);
  }

  /** Command. One pair: returns the damage command to send, or null; otherwise restores the blocks the mend has paid for. */
  check(planTown, snapTown, {lot, building, name}) {
    const key = `${planTown.id}:${building.id}`, S = this.state.get(key), d = building.damage || 0;
    if (S?.awaiting) { if (d + 1e-9 < S.sentTotal) return null; S.awaiting = false; }
    if ([[lot.x0, lot.z0], [lot.x1, lot.z1]].some(([x, z]) => this.blockAt(x, GROUND_Y, z) === UNLOADED)) return null; // far from the player: the world has not drawn it yet
    const model = modelOf(planTown, lot, name), total = model.blocks.length;
    if (model.blocks.some(([x, y, z]) => this.blockAt(x, y, z) === UNLOADED)) return null;
    const current = missingBlocks(planTown, lot, name, this.blockAt);
    const pct = S ? mendPercent(building, snapTown.buildings.progress ?? []) : ALL_DONE;
    const known = new Set((S?.missing0 ?? []).map(b => b.slice(0, 3).join()));
    if (current.some(b => !known.has(b.slice(0, 3).join()))) { // blocks went that the sim has not been told about (or that the mend had put back)
      if (this.sighted.get(key) !== current.length) { this.sighted.set(key, current.length); return null; } // seen twice in a row before it counts: a column that is reloading shows air for a moment, a blast does not heal
      this.sighted.delete(key);
      const lost = lostShare(current.length, total) - d;
      this.state.set(key, {missing0: current, awaiting: lost * total >= MIN_BLOCKS_LOST, sentTotal: d + lost});
      return lost * total >= MIN_BLOCKS_LOST ? {kind: "damage_building", town: planTown.id, id: building.id, lost} : null;
    }
    this.sighted.delete(key);
    if (!S) return null;
    for (const [x, y, z, id] of restoredBlocks(S.missing0, pct)) if (this.blockAt(x, y, z) === AIR) this.rt.live.put(x, y, z, id);
    if (pct >= ALL_DONE) this.state.delete(key);
    return null;
  }
}
