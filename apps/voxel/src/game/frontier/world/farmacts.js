/**
 * The farmers' acts: ploughing with a hoe, sowing from a seed bag, reaping with a scythe, binding the cut stalks into a sheaf, and stacking sheaves at the field's store. Their poses, props, cycle
 * lengths and the moment each tool touches the work. activities.js folds these tables into its own (CYCLE, PROPS, PROPS_FOR, CONTACTS, FX) and asks `farmPose` for the pose of these acts.
 * Every pose, prop shape and timing here is invented, not approved by owner. The poses were tuned with agents/.scratchpad/worksee3/probe.cjs, which measures the tool in the gnome's frame
 * (x to its right, y above its feet, f forward) so that at the impact the tool head is where the work is.
 *
 * Glossary: stroke = one pass of an act (the act's cycle); impact = the moment of the stroke when the tool head meets the soil or the stalk (the one moment the picture of the cell changes and the sound plays);
 * stand = where the farmer stands for an act, in the furrow north of the cell (farmround.js); side = how far east of the cell's middle line they stand, so that the tool hand (their right, to the west) is over the cell.
 */
import {poseOf} from "../../occupations/poses.js";

/** Seconds one stroke of each farm act lasts. */
export const FARM_CYCLE = {plough: 2.4, sow: 4.2, reap: 3.6, bind: 3, stack: 2.5};
/** The fraction of a stroke at which the tool meets the work (plough: the hoe bites; sow: the seed lands on the soil; reap: the blade is in the middle of the cell; stack: the sheaf is set down). */
export const IMPACT = {plough: 0.6, sow: 0.5, reap: 0.375, bind: 0.5, stack: 0.7};
/** Blocks the farmer stands east of the cell's middle line for each act (their tool hand is on their west side when they face south), and blocks they stand back from the middle of the furrow (the cell's near edge is then 1.25 in front of them). */
export const STAND_SIDE = {plough: 0.4, sow: 0, reap: 0, bind: 0, stack: 0.2};
export const STAND_BACK = {plough: 0.25, sow: 0.25, reap: 0.25, bind: 0, stack: 0.2};
/** Props made here (boxes as activities.js PROPS: {size, at, hex} in blocks, hanging from the right hand along its -y). */
export const FARM_PROPS = {
  hoe: [{size: [0.04, 1.0, 0.04], at: [0, -0.45, 0], hex: "#8a6a3a"}, {size: [0.3, 0.22, 0.06], at: [0, -1.0, -0.1], hex: "#c8ccd4"}],
  sheaf: [{size: [0.2, 0.5, 0.18], at: [0, 0, 0], hex: "#d4a017"}, {size: [0.27, 0.06, 0.23], at: [0, -0.02, 0], hex: "#6b3e1a"}, {size: [0.3, 0.12, 0.22], at: [0, 0.3, 0], hex: "#ffe066"}, {size: [0.3, 0.1, 0.24], at: [0, -0.27, 0], hex: "#d4a017"}],
  /** A scythe whose blade points to the mower's left (the way a real one does), so the blade leads when the swing goes from right to left. */
  reaper: [{size: [0.04, 1.1, 0.04], at: [0, -0.5, 0], hex: "#8a6a3a"}, {size: [0.07, 0.07, 0.07], at: [-0.07, -0.35, 0], hex: "#6a4a2a"}, {size: [0.8, 0.05, 0.16], at: [-0.42, -1.05, 0], hex: "#e4e8f0"}, {size: [0.12, 0.05, 0.16], at: [-0.88, -1.0, 0], hex: "#e4e8f0"}],
  /** A pinch of seed in the hand, gone when it is thrown. */
  seedpinch: [{size: [0.09, 0.05, 0.09], at: [0, -0.04, 0], hex: "#e8c84a"}],
};
/** Which props each farm act shows. */
export const FARM_PROPS_FOR = {plough: ["hoe"], bind: ["sheaf"], stack: ["sheaf"], reap: ["reaper"], sow: ["seedbag", "seedpinch"]};
/** Sounds at the impact of each act: [fraction of the stroke, sound name, volume] (sfx/town.js real recordings; the dig sounds of sfx2). */
export const FARM_CONTACTS = {plough: [[IMPACT.plough, "dig_dirt", 0.3]], sow: [[IMPACT.sow, "town_sow", 1]], reap: [[IMPACT.reap, "town_scythe", 1]], bind: [], stack: [[IMPACT.stack, "crate_thump", 0.25]]};
/** Seconds a seed takes to fall from the hand (0.5 above the soil, activities.js FX_HEIGHT) to the soil at gravity SEED_GRAVITY: the seeds are thrown this long before they land at the impact. */
const SEED_GRAVITY = 6, SEED_FALL = Math.sqrt((2 * 0.5) / SEED_GRAVITY);
/** Particles at the impact: [fraction, rgb 0..1, count, speed, size, life seconds, gravity] (as activities.js FX). The seeds leave the hand SEED_FALL before the impact, so they reach the soil on it. */
export const FARM_FX = {
  plough: [[IMPACT.plough, [0.42, 0.3, 0.18], 16, 1.6, 0.09, 0.6, 7]],
  sow: [[IMPACT.sow - SEED_FALL / FARM_CYCLE.sow, [0.96, 0.85, 0.3], 18, 1.2, 0.1, 0.7, SEED_GRAVITY]],
  reap: [[IMPACT.reap, [0.85, 0.78, 0.3], 10, 2, 0.08, 0.6, 5]],
};
/** The acts posed here. */
export const FARM_POSED = new Set(["plough", "sow", "reap", "bind", "stack"]);

/** Pure function. Smooth step 0..1 from a to b. @example smooth(0, 2, 1) // 0.5 */
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Pure function. A short bump (bell of height 1 at `at`, about `width` wide). @example bump(1, 1, 0.3) // 1 */
const bump = (t, at, width) => Math.exp(-((t - at) ** 2) / (width * width));

/**
 * Pure function. The pose of a farm act `t` seconds into its stroke (poses.js shape: {body, head, armL, armR, legL, legR, drop, show, tilt}; rotations [rx, ry, rz], forward-positive; the gnome faces -z).
 *
 * @param {string} act - a FARM_CYCLE key @param {number} t - seconds into the stroke (taken modulo the cycle)
 * @returns {{body: number[], head: number[], armL: number[], armR: number[], legL: number[], legR: number[], drop: number, show: string[], tilt: Object<string, number>}}
 * @example farmPose("plough", 0.1).show // ["hoe"]
 * @example farmPose("plough", 1.44).armR[0] // 1.3 (the hoe is level with the soil at the impact)
 * @example farmPose("reap", 1.35).body[1] // 0 (the blade is in the middle of the cell, body facing it)
 * @example farmPose("sow", 1.0).show.includes("seedpinch") // true (a pinch of seed in the hand before the throw)
 */
export function farmPose(act, t) {
  const p = poseOf(null, 0, 0), k = (t % FARM_CYCLE[act]) / FARM_CYCLE[act];
  switch (act) {
    case "plough": { // both hands raise the hoe overhead, bring it down so that its blade meets the soil in front, and drag it back a little
      const raise = smooth(0, 0.45, k), strike = smooth(0.45, IMPACT.plough, k), after = smooth(0.7, 1, k), arm = 0.9 + 1.5 * raise * (1 - strike) + 0.4 * strike - 0.3 * after;
      p.body[0] = 0.3 + 0.1 * strike - 0.1 * raise * (1 - strike) - 0.1 * after; p.head[0] = 0.3;
      p.armR = [arm, 0, 0.1]; p.armL = [arm, 0, 0.5]; p.show = ["hoe"]; p.legL[0] = 0.25; p.legR[0] = -0.2;
      break;
    }
    case "sow": { // the right hand takes a pinch from the bag at the hip, swings forward and throws it, so the seed lands on the soil at the impact; the left arm swings against it
      const reach = smooth(0.15, 0.4, k), across = smooth(0.4, 0.6, k), back = smooth(0.6, 0.85, k), fetch = bump(k, 0.12, 0.07);
      p.body[0] = 0.3; p.head[0] = 0.25; p.legL[0] = 0.3 * reach * (1 - back); p.legR[0] = -0.2 * reach * (1 - back);
      p.armR = [0.1 + 0.3 * fetch + 1.4 * reach - 1.2 * back, 0, 0.7 - 1.2 * across + 0.5 * back]; p.armL = [0.3 - 0.3 * reach + 0.3 * back, 0, -0.25];
      p.show = k > 0.15 && k < 0.4 ? ["seedbag", "seedpinch"] : ["seedbag"];
      break;
    }
    case "reap": { // the scythe is wound back to the right, swung level through the stalks from right to left (the blade leads), and brought back
      const cut = smooth(0.2, 0.55, k) * (1 - smooth(0.7, 1, k));
      p.body[0] = 0.15; p.body[1] = -0.5 + cut; p.head[0] = 0.3;
      p.armR = [1.3, 0, 0.1]; p.armL = [0.9, 0, 0.9]; p.show = ["reaper"]; // the left hand rests across the belt: the arm is too short to reach the grip
      p.legL[0] = 0.25; p.legR[0] = -0.2;
      break;
    }
    case "bind": { // stoops over the cut stalks, gathers them with both hands, ties the sheaf and straightens with it against the chest
      const up = smooth(0.55, 0.9, k), tie = bump(k, IMPACT.bind, 0.06);
      p.body[0] = 0.8 - 0.6 * up; p.head[0] = 0.4; p.drop = 0.2 * (1 - up); p.legL[0] = 0.5 * (1 - up); p.legR[0] = 0.3 * (1 - up);
      p.armR = [1.8 - 0.6 * up + 0.15 * tie, 0, 0.2]; p.armL = [1.8 - 0.6 * up, 0, -0.1]; p.show = k > 0.15 ? ["sheaf"] : [];
      break;
    }
    case "stack": { // lifts the sheaf from the chest up to the top of the bales, sets it down there and straightens
      const lift = smooth(0.3, IMPACT.stack, k) * (1 - smooth(0.8, 1, k));
      p.body[0] = 0.1 + 0.3 * lift; p.head[0] = 0.2; p.armR = [1.15 + 1.15 * lift, 0, 0.25]; p.armL = [1.15 + 1.15 * lift, 0, -0.25]; p.show = k < 0.72 ? ["sheaf"] : []; p.legL[0] = 0.15; p.legR[0] = -0.1;
      break;
    }
    default: throw new Error(`farmacts: no pose for act "${act}"`);
  }
  return p;
}
