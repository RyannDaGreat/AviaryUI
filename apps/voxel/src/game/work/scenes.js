/**
 * The homestead prop (owner msg 253): a plowland where a farmer and an ox cut, plow and sow a field of six rows over a three-day cycle while the
 * rows change from grass to tilled soil to sprouts, young plants and ripe crops, and an apiary where a beekeeper walks between the hives and the
 * flower beds while bees fly. A prop kind of finds/propkinds.js: built only while the player is within RADIUS, and every pose and every row is a
 * pure function of the world clock (rules.js, schedule.js), so nothing is saved and every client agrees. The field's blocks are changed unrecorded
 * (world.setBlock with record false): a reload shows the generated state until the plowland is near again and puts the field to the day's state.
 *
 * Cost while near: the poses of three figures and eight bees each frame, and twice a second a look at the 72 field cells that changes only the
 * cells whose stage moved on. Nothing runs while the player is farther than RADIUS.
 */
import {cellLightAt} from "../shaders/mob.js";
import * as THREE from "three";
import {ID} from "../blocks.js";
import {personFigure, carryParts, poseGnome} from "../finds/figures.js";
import {figureAppearance} from "../people/index.js";
import {scheduleAt} from "../finds/motion.js";
import {stageKeys} from "../gaps/larder/blockdefs.js";
import {buildOx, poseOx, makeBees} from "./figures.js";
import {host} from "./host.js";
import {addHive, removeHive} from "./hives.js";
import {ROWS, LENGTH, WORK_HOURS, cycleDay, cellStage, beeAt} from "./rules.js";
import {oxAt, farmerAt, commuteAt} from "./schedule.js";

/** Distance (blocks) from the player within which a homestead is alive. */
export const HOMESTEAD_RADIUS = 80;
/** Seconds between two looks at the field cells. */
const SYNC_PERIOD = 0.5;
/**
 * Most cells one look changes. Each changed block queues a rebuild of its chunk section; the whole field arriving at once (the first look after the
 * player comes near) would queue all of them in one frame, so it is spread over several looks.
 */
const MAX_CELLS_PER_SYNC = 24;
/** Bees in the swarm, and the hours of the day they fly. */
const BEES = 8, BEE_HOURS = [0.02, 0.46];
/** Beekeeper: walking speed (blocks per second), seconds at a stop, shortest walk between stops (seconds), leg swing (radians). */
const KEEPER_SPEED = 1.3, STOP_SECONDS = 7, MIN_WALK = 1.5, LEG_SWING = 0.5;
/** Leg swing (radians) of the ox pulling and of the farmer walking, and the rate of a stride (radians per second). */
const OX_SWING = 0.35, FARMER_SWING = 0.5, STRIDE = 2.4;
/** Rate (radians per second) of the sower's arm throws, and how far it swings (radians). */
const SOW_RATE = 6, SOW_ARM = 0.6;
/** Size of the box a click that talks to a figure tests (blocks). */
const TALK_HEIGHT = 1.9, TALK_HALF_WIDTH = 0.45;
/** Colours of the keeper's clothes, and the farmer's hat. */
/** The ox's grazing nod: seconds per nod, share of a full head-down it rests at, and how much the nod adds. */
const GRAZE_PERIOD = 15, GRAZE_BASE = 0.6, GRAZE_RANGE = 0.4;
/** What a farmer carries in each state and how far he stoops (0..1). */
const FARMER_POSE = {harvest: {carry: "sheaf", stoop: 0.5}, sow: {carry: "basket", stoop: 0.1}, plow: {carry: null, stoop: 0.25}, tend: {carry: null, stoop: 0.15}, walk: {carry: null, stoop: 0}};
/** Arm angle (radians) of the plowman holding the handles, and of the sower's arm at rest. */
const HANDLE_ARM = -1.2, SOW_ARM_REST = -0.8;

/** Pure function. The yaw that faces a heading (dx, dz) (yaw 0 faces -z). @example headingYaw(0, -1) // 0 */
export const headingYaw = (dx, dz) => Math.atan2(-dx, -dz);

/**
 * Pure function. The beekeeper's round: from home to each hive (a pause to lift the lid) and each flower bed (a pause to tend it) in turn, and back.
 *
 * @param {{stands: number[][], patches: number[][], home: number[]}} spec - [x, z] stands and home; [x, y, z] patches
 * @returns {Array<{at: number[], dur: number, walk: number, work?: string}>} for finds/motion.js scheduleAt
 *
 * @example beekeeperSteps({stands: [[10, 0]], patches: [[20, 5, 0]], home: [0, 0]}).map(s => s.work) // [undefined, "hive", "flowers"]
 */
export function beekeeperSteps(spec) {
  const stops = [];
  spec.stands.forEach((s, i) => { stops.push({at: s, work: "hive"}); if (spec.patches[i]) stops.push({at: [spec.patches[i][0] + 0.5, spec.patches[i][2] + 0.5], work: "flowers"}); });
  const leg = (a, b) => Math.max(MIN_WALK, Math.hypot(a[0] - b[0], a[1] - b[1]) / KEEPER_SPEED), home = leg(stops.at(-1).at, spec.home);
  const steps = [{at: spec.home, dur: home, walk: home}];
  for (const s of stops) { const walk = leg(steps.at(-1).at, s.at); steps.push({at: s.at, dur: walk + STOP_SECONDS, walk, work: s.work}); }
  return steps;
}

/**
 * Pure function. Distance along a ray (unit direction) to a standing person's box, or null.
 *
 * @param {number[]} eye @param {number[]} dir @param {{x: number, y: number, z: number}} p - feet @param {number} range
 * @returns {number|null}
 *
 * @example hitPerson([0, 1, 5], [0, 0, -1], {x: 0, y: 0, z: 0}, 10) // 4.55
 */
export function hitPerson(eye, dir, p, range) {
  const lo = [p.x - TALK_HALF_WIDTH, p.y, p.z - TALK_HALF_WIDTH], hi = [p.x + TALK_HALF_WIDTH, p.y + TALK_HEIGHT, p.z + TALK_HALF_WIDTH];
  let tmin = 0, tmax = range;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(dir[a]) < 1e-9) { if (eye[a] < lo[a] || eye[a] > hi[a]) return null; continue; }
    let t1 = (lo[a] - eye[a]) / dir[a], t2 = (hi[a] - eye[a]) / dir[a];
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return Math.round(tmin * 100) / 100;
}

/**
 * Pure function. Where a worker stands on the walk between the gate and the work spot (k 0..1) and which way it faces: toward the spot in the
 * morning, toward the gate in the evening, and its own heading once at work.
 *
 * @param {number[]} gate - [x, z] @param {number[]} spot - [x, z] @param {number} k - 0..1 @param {boolean} morning @param {number} yaw - heading at work
 * @returns {{x: number, z: number, yaw: number}}
 *
 * @example commutePoint([0, 0], [10, 0], 0.5, true, 0) // {x: 5, z: 0, yaw: -1.5707963267948966}
 */
export function commutePoint(gate, spot, k, morning, yaw) {
  const x = gate[0] + (spot[0] - gate[0]) * k, z = gate[1] + (spot[1] - gate[1]) * k;
  if (k >= 1) return {x, z, yaw};
  const [dx, dz] = morning ? [spot[0] - gate[0], spot[1] - gate[1]] : [gate[0] - spot[0], gate[1] - spot[1]];
  return {x, z, yaw: headingYaw(dx, dz)};
}

/**
 * Command. Makes the homestead of a record: figures, bees, and the field's cells to keep. See the top of this file.
 *
 * @param {object} spec - the record drawn by work/homestead.js
 * @returns {{group: THREE.Group, update: Function, dispose: Function, talkers: Function}}
 */
export function makeHomestead(spec) {
  const group = new THREE.Group(), figs = [];
  const add = f => { group.add(f.group); figs.push(f); return f; };
  const {field} = spec, [ox0, oz0] = field.origin, U = field.u, V = field.v;
  const crops = Object.fromEntries(["sprout", "young", "ripe"].map((s, k) => [s, ID[stageKeys(spec.crop)[k]]]));
  const cropIds = new Set(Object.values(crops)), soilIds = new Set([ID.grass, ID.tilled, ID.tilled_wet, ID.dirt]);
  const at = (x, v) => [ox0 + U[0] * x + V[0] * v, oz0 + U[1] * x + V[1] * v];
  const dirOf = (dx, dv) => [U[0] * dx + V[0] * dv, U[1] * dx + V[1] * dv];
  const farmer = add(personFigure(figureAppearance("farmer", `${spec.x},${spec.z}`), {tool: false, extra: carryParts()}));
  const ox = add(buildOx("b"));
  const keeper = add(personFigure(figureAppearance("beekeeper", `${spec.x},${spec.z}`), {tool: false, extra: carryParts()}));
  const bees = makeBees(BEES);
  group.add(bees.mesh);
  for (const [hx, , hz] of spec.hives) addHive(hx, hz);
  const steps = beekeeperSteps(spec);
  let syncT = 0;

  /** Command. Looks at the field cells and changes those whose stage moved on (see MAX_CELLS_PER_SYNC). Cells the player built on are left alone. */
  function syncField(c) {
    const w = host.world;
    let changed = 0;
    for (let r = 0; r < ROWS && changed < MAX_CELLS_PER_SYNC; r++) for (let i = 0; i < LENGTH && changed < MAX_CELLS_PER_SYNC; i++) {
      const stage = cellStage(r, i, c), [px, pz] = at(i + 0.5, r + 0.5), x = Math.floor(px), z = Math.floor(pz), gy = field.y;
      const soil = w.getBlock(x, gy, z), crop = w.getBlock(x, gy + 1, z);
      if (soil < 0 || crop < 0 || !soilIds.has(soil)) continue; // its column is not loaded, or the player built here
      const wantSoil = stage === "grass" ? ID.grass : ID.tilled, wantCrop = crops[stage] ?? 0;
      if (soil !== wantSoil && !(wantSoil === ID.tilled && soil === ID.tilled_wet)) { w.setBlock(x, gy, z, wantSoil, false); changed++; }
      if (crop !== wantCrop && (crop === 0 || cropIds.has(crop))) { w.setBlock(x, gy + 1, z, wantCrop, false); changed++; }
    }
  }

  /** Command. The ox and the farmer at a cycle day and time of day. */
  function fieldWork(c, tod, clock) {
    const o = oxAt(c, host.daySeconds), walking = o.state !== "rest", [ofx, ofz] = at(o.x, o.v), [odx, odz] = dirOf(o.dx, o.dv);
    ox.group.position.set(ofx, spec.y, ofz);
    ox.group.rotation.y = headingYaw(odx, odz);
    poseOx(ox.parts, {swing: walking ? Math.sin(clock * STRIDE) * OX_SWING : 0, plow: o.state === "plow", graze: walking ? 0 : GRAZE_BASE + GRAZE_RANGE * Math.sin(clock * 2 * Math.PI / GRAZE_PERIOD), t: clock});
    const k = commuteAt(tod);
    farmer.group.visible = k !== null;
    if (k === null) return;
    const s = farmerAt(c, host.daySeconds), look = FARMER_POSE[s.state], [fx, fz] = at(s.x, s.v), [fdx, fdz] = dirOf(s.dx, s.dv);
    const p = commutePoint(spec.gate, [fx, fz], k, tod < WORK_HOURS[0], headingYaw(fdx, fdz));
    farmer.group.position.set(p.x, spec.y, p.z);
    farmer.group.rotation.y = p.yaw;
    const stoop = s.state === "harvest" ? look.stoop * (0.5 + 0.5 * Math.sin(clock * 3)) : look.stoop;
    poseGnome(farmer.parts, {swing: Math.sin(clock * STRIDE) * FARMER_SWING, stoop, carry: look.carry});
    if (s.state === "plow") farmer.parts.armL.rotation.x = farmer.parts.armR.rotation.x = HANDLE_ARM;
    if (s.state === "sow") farmer.parts.armR.rotation.x = SOW_ARM_REST + Math.sin(clock * SOW_RATE) * SOW_ARM;
  }

  /** Command. The beekeeper's round and the bees. */
  function apiary(tod, clock) {
    const k = commuteAt(tod);
    keeper.group.visible = k !== null;
    if (k !== null) {
      const s = scheduleAt(steps, clock + spec.phase), p = commutePoint(spec.gate, [s.x, s.z], k, tod < WORK_HOURS[0], s.yaw);
      keeper.group.position.set(p.x, spec.y, p.z);
      keeper.group.rotation.y = p.yaw;
      poseGnome(keeper.parts, {swing: s.moving || k < 1 ? Math.sin(clock * STRIDE) * LEG_SWING : 0, stoop: s.working === "flowers" ? 0.6 : 0, raise: s.working === "hive" ? 0.4 : 0, carry: "basket"});
    }
    const flying = tod >= BEE_HOURS[0] && tod < BEE_HOURS[1];
    bees.show(flying ? BEES : 0);
    if (!flying) return;
    for (let i = 0; i < BEES; i++) {
      const h = spec.hives[i % spec.hives.length], f = spec.patches[i % spec.patches.length];
      bees.place(i, beeAt(i, clock, [h[0] + 0.5, h[1], h[2] + 0.5], [f[0] + 0.5, f[1] + 0.5, f[2] + 0.5]));
    }
    bees.flush();
  }

  return {
    group,
    /** Command. One frame: poses from the clock, light, and the field every SYNC_PERIOD. */
    update(clock, dt, env) {
      if (!host.world) return;
      const tod = (clock / host.daySeconds) % 1, c = cycleDay(clock, host.daySeconds, field.offset);
      fieldWork(c, tod, clock);
      apiary(tod, clock);
      for (const f of figs) { cellLightAt(f.lit, host.world, f.group.position.x, f.group.position.y + 1, f.group.position.z); f.bright.color.setScalar(1); }
      if ((syncT -= dt) <= 0) { syncT = SYNC_PERIOD; syncField(c); }
    },
    /** Query. The people a click can talk to now: [{x, y, z, key, title, doing}]. */
    talkers() {
      const out = [];
      for (const [f, title, doing] of [[farmer, "farmer", "plows, sows and cuts the field"], [keeper, "beekeeper", "tends the hives and the flowers"]]) {
        if (f.group.visible) { const p = f.group.position; out.push({x: p.x, y: p.y, z: p.z, key: `${spec.x},${spec.z}:${title}`, title, doing}); }
      }
      return out;
    },
    dispose() {
      for (const [hx, , hz] of spec.hives) removeHive(hx, hz);
      for (const f of figs) { f.lit.dispose(); f.bright.dispose(); f.release?.(); }
      bees.dispose();
    },
  };
}

/** The prop kinds this module adds to finds/propkinds.js. */
export const WORK_PROP_KINDS = {homestead: {radius: HOMESTEAD_RADIUS, make: makeHomestead}};
