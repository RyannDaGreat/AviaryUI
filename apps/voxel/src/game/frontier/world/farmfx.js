/**
 * Acts out the field's change: when a farmer's tool meets a cell (the impact of a plough, sow or reap stroke) the cell becomes what the stroke makes it. The sim day's picture of the field
 * (fieldpaint.js) is the morning's; this applies the day's work to it, cell by cell, as the farmers reach it, and remembers it in `overrides` so a repaint of the field in the same day
 * (a column loading) draws the work already done. A farmer who is shown late (the player arrives mid-day) finds the work before their now already done: every impact due by the time
 * is applied, not only those that happen in view. At the next sim day the field's picture is made again from the day (farming.js) and the overrides are dropped.
 *
 * Glossary: impact time = seconds into the working stretch at which a step's tool meets the work (start of the step + its `hitAt`: the moment the last blow of its strike lands in the rig plan, farmplans.js lastHit).
 */
import {GROUND_Y, levelOf, idOf} from "./paint.js";
import {opResult} from "./farming.js";
import {cellsOf} from "./farming.js";
import {cellBlocks, snowLies} from "./fieldpaint.js";

/**
 * Pure function. The impacts of a round's timeline that change a cell, with their time in seconds into the stretch.
 *
 * @param {{segs: object[], preCount: number}} timeline - rounds.js roundTimeline result
 * @returns {Array<{at: number, cell: number, op: string, lot: object}>} in time order
 * @example impactsOf({segs: [{kind: "walk", seconds: 2}, {kind: "act", seconds: 3.6, step: {act: "reap", op: "reap", cell: 4, dur: 3.6, hitAt: 1.2, lot: {}}}], preCount: 2}).map(i => i.at) // [3.2]
 */
export function impactsOf(timeline) {
  const out = []; let t = 0;
  timeline.segs.slice(0, timeline.preCount).forEach(seg => {
    if (seg.kind === "act" && seg.step.cell !== undefined && opResult(seg.step.op)) out.push({at: t + seg.step.hitAt, cell: seg.step.cell, op: seg.step.op, lot: seg.step.lot});
    t += seg.seconds;
  });
  return out;
}

export class FarmFx {
  /** @param {object} rt - the FrontierRuntime (live, state, plan) */
  constructor(rt) { this.rt = rt; this.day = -1; this.map = new Map(); }

  /**
   * Query. What the farmers have already done to the fields on a sim day: field item id -> cell -> stage. A new day starts empty.
   * @param {number} day @returns {Map<string, Map<number, string>>}
   */
  overridesFor(day) {
    if (day !== this.day) { this.day = day; this.map = new Map(); }
    return this.map;
  }

  /**
   * Command. Applies every impact of a farmer's round due by `elapsed` seconds into the stretch and not applied before. Called once a frame for every farmer on a round, shown or not shown
   * (the blocks must be right when the player looks). Writes a few blocks per impact.
   *
   * @param {{farm?: {key: string, done: number}, town: object}} e - Avatars entry (its `farm` progress is kept on it) @param {string} key - the stretch: sim day and leg
   * @param {object} timeline - rounds.js roundTimeline result @param {number} elapsed - seconds into the stretch
   * @returns {Array<{at: number, cell: number, op: string}>} the impacts applied now (for the review harness)
   */
  progress(e, key, timeline, elapsed) {
    if (e.farm?.key !== key) e.farm = {key, done: 0, impacts: impactsOf(timeline)};
    const applied = [];
    while (e.farm.done < e.farm.impacts.length && e.farm.impacts[e.farm.done].at <= elapsed) {
      const hit = e.farm.impacts[e.farm.done++];
      this.setCell(e.town, hit);
      applied.push(hit);
    }
    return applied;
  }

  /** Command. Makes a cell what an op leaves it: the override (for repaints of the day) and the blocks. @param {{biome: string}} town @param {{cell: number, op: string, lot: object}} hit */
  setCell(town, {cell, op, lot}) {
    const snap = this.rt.state.snap, id = `field:${lot.x0},${lot.z0}`, stage = opResult(op), map = this.overridesFor(snap.day);
    if (!map.has(id)) map.set(id, new Map());
    map.get(id).set(cell, stage);
    const look = {blight: false, snow: snowLies(snap.day, town.biome), biome: town.biome}; // an op leaves bare ground: a blight shows on crops only
    for (const [x, y, z, key] of cellBlocks(cellsOf(lot)[cell], stage, look, levelOf(lot))) this.rt.live.put(x, y, z, key === null ? 0 : idOf(key));
  }
}
