/**
 * Rig acts: chopping a tree, reaping with the scythe and hammering a block as SEQUENCES of a person who walks to where a tool is kept, takes it, carries it, works with it so that the tool
 * head touches the work and never goes through it, and puts it back (people/handwork.js; people/limbs.js). Everything is a pure function of time; nothing here touches a mesh.
 * The caller (a renderer, a test) reads `sceneAt` and moves the figure root, the figure's parts (`setFigure`) and the objects.
 *
 * Glossary: station = where the figure stands (x, z, yaw; yaw 0 faces -z); world frame = blocks, y up; root frame = the figure's own (people/limbs.js); head = the working end of a tool (its boxes);
 * surface = the plane the head may touch but not cross, {n, d}: allowed where dot(n, p) >= d.
 * Every number below not taken from the game (poses, timings, places) is invented and not approved by the owner.
 */
import {add, sub, length, apply, eulerMatrix, transpose, shoulderAt} from "../../people/limbs.js";
import {takeAt, putAt, holdFrame, bendToReach, stanceFigure, ease01, mix, atFrame, THINGS} from "../../people/handwork.js";

/** Tools as boxes in the tool frame (origin = where the hand holds it; the handle hangs along -y), from the game's props (activities.js axe, gear.js hammer). `head`: the boxes that may touch the work. */
export const SCYTHE_TILT = 1.0;
export const TOOLS = {
  axe: {boxes: [{size: [0.045, 0.62, 0.045], at: [0, -0.28, 0], hex: "#7a5a34"}, {size: [0.22, 0.17, 0.06], at: [0.1, -0.58, 0], hex: "#9aa0a8", head: true}, {size: [0.05, 0.17, 0.06], at: [0.22, -0.58, 0], hex: "#d0d4da", head: true}]},
  hammer: {boxes: [{size: [0.05, 0.34, 0.05], at: [0, -0.15, 0], hex: "#7a5a34"}, {size: [0.2, 0.11, 0.11], at: [0, -0.34, 0], hex: "#6a6e78", head: true}]},
  // the scythe: the game's pole and blade, but the blade turned against the pole (SCYTHE_TILT) so that it lies flat when the pole is held at that angle (the game's blade is square to the pole, which cannot lie flat on the ground)
  scythe: {boxes: [{size: [0.04, 1.1, 0.04], at: [0, -0.5, 0], hex: "#8a6a3a"}, {size: [0.8, 0.05, 0.16], at: [-0.42, -1.05, 0], hex: "#e4e8f0", head: true, rot: [-SCYTHE_TILT, 0, 0]}, {size: [0.12, 0.05, 0.16], at: [-0.88, -1.0, 0], hex: "#e4e8f0", head: true, rot: [-SCYTHE_TILT, 0, 0]}]},
};

/** Tools the farmers use, in the same frame: the hoe's blade at the end of a long handle (a hoe), and the seed bag on its strap (the bag's spout is its `head`: seeds pour from it). */
Object.assign(TOOLS, {
  hoe: {boxes: [{size: [0.04, 1.0, 0.04], at: [0, -0.45, 0], hex: "#8a6a3a"}, {size: [0.3, 0.22, 0.06], at: [0, -1.0, -0.1], hex: "#c8ccd4", head: true}]},
  seedbag: {boxes: [{size: [0.03, 0.16, 0.03], at: [0, -0.08, 0], hex: "#6a4a2a"}, {size: [0.3, 0.3, 0.2], at: [0, -0.31, 0], hex: "#c8a86a"}, {size: [0.12, 0.05, 0.1], at: [0, -0.48, 0], hex: "#e8c84a", head: true}]},
});

/** The miners' pick, the game's pickaxe prop (activities.js pickaxe: a long handle, a bar across its end with a spike at each tip); the bar and the spikes are the `head`. */
Object.assign(TOOLS, {
  pick: {boxes: [{size: [0.045, 0.9, 0.045], at: [0, -0.4, 0], hex: "#7a5a34"}, {size: [0.7, 0.08, 0.08], at: [0, -0.85, 0], hex: "#8a8f98", head: true}, {size: [0.08, 0.14, 0.08], at: [0.38, -0.8, 0], hex: "#b8bcc4", head: true}, {size: [0.08, 0.14, 0.08], at: [-0.38, -0.8, 0], hex: "#b8bcc4", head: true}]},
});

/** The THINGS key (people/handwork.js) of each tool that is not carried as a plain "tool": the scythe and the hoe are carried pole up. A trade module adds its own (fishstyles.js: the rod). */
export const TOOL_THINGS = {scythe: "scythe", hoe: "scythe"};

/** Pure function. The THINGS key a tool is carried as (people/handwork.js). @example thingOf("axe") // "tool" @example thingOf("hoe") // "scythe" */
export const thingOf = tool => TOOL_THINGS[tool] ?? "tool";

/** Pure function. The corners of a tool's head boxes in the root frame, for a tool frame. @example headPoints("hammer", {pos: [0, 1, 0], rot: [0, 0, 0]}).length // 8 */
export function headPoints(tool, frame) {
  const out = [];
  for (const b of TOOLS[tool].boxes.filter(x => x.head)) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const local = apply(eulerMatrix(b.rot ?? [0, 0, 0]), [sx * b.size[0] / 2, sy * b.size[1] / 2, sz * b.size[2] / 2]);
    out.push(atFrame(frame, add(b.at, local)));
  }
  return out;
}

/** Pure function. How far the closest head point is on the allowed side of a surface (negative: through it). @param {number[][]} points @param {{n: number[], d: number}} surface */
export const clearance = (points, surface) => Math.min(...points.map(p => surface.n[0] * p[0] + surface.n[1] * p[1] + surface.n[2] * p[2] - surface.d));

/** Seconds of each part of a swing (raise to the wind-up, swing to the hit, dwell on the hit, pull back to the wind-up, lower to the carry), and of a take, a put and a turn. Not approved by owner. */
const T = {raise: 0.5, swing: 0.22, dwell: 0.12, pull: 0.4, lower: 0.5, close: 0.8, lift: 0.6, open: 0.9, retreat: 0.6, turn: 0.5, walkSpeed: 1.2};
/** Seconds of the parts of a take (the hand closes, the object is lifted into the hold) and a put (the hand opens, the arm comes back), for the live acts. */
export const TAKE_SECONDS = {close: T.close, lift: T.lift, open: T.open, retreat: T.retreat};
/** Metres... blocks per step of the walking gait, how far a foot swings forward and back, and how high it lifts. Not approved by owner. */
/** Least clearance (blocks) the head keeps from the surface at the wind-up, so a swing never starts in the work. Not approved by owner. */
const WIND_CLEAR = 0.08;
/** Share of a swing during which the tool is already level on the way in, or still level on the way out, so a tilted head never dips below the surface at the hit. Not approved by owner. */
const TURN_LEAD = 0.1;
const STRIDE = 0.5, FOOT_SWING = 0.16, FOOT_LIFT = 0.08;
/** Seconds of one stroke (swing, dwell on the hit, pull back to the wind-up), of the raise before the first stroke and of the lower after the last: the timing of every live strike. */
export const STRIKE_CYCLE = T.swing + T.dwell + T.pull, STRIKE_RAISE = T.raise, STRIKE_LOWER = T.lower;

/**
 * Pure function. Seconds into a strike block at which each blow lands (the head reaches the surface): the sound, the chips and the change of the work are due on that frame.
 * @param {number} strikes @returns {number[]}
 * @example hitTimes(2) // [0.72, 1.46] (raise 0.5 + swing 0.22, then one stroke later)
 */
export const hitTimes = strikes => Array.from({length: strikes}, (_, i) => T.raise + i * STRIKE_CYCLE + T.swing);

/**
 * Pure function. How many whole strokes of a strike block are finished `t` seconds in (the pull back to the wind-up included): the live act decides at each of these moments to strike again or to lower.
 * @param {number} t @returns {number} 0 before the first stroke ends
 * @example strokesDone(0.5 + STRIKE_CYCLE) // 1
 */
export const strokesDone = t => Math.max(0, Math.floor((t - T.raise) / STRIKE_CYCLE + 1e-9));

/** Pure function. Seconds a strike block of `strikes` strokes lasts. @example strikeSeconds(1) // 1.74 */
export const strikeSeconds = strikes => T.raise + strikes * STRIKE_CYCLE + T.lower;

/**
 * Pure function. The pose of a person striking with a tool: the tool goes from the carry to a wind-up, swings to the hit (head touching the surface, never past it), dwells, and (for more strikes) pulls back.
 * The hit hand is the nominal one moved along the surface normal until the closest head point is exactly on the surface; leaning and crouching are found by `bendToReach`.
 *
 * @param {object} rig @param {{tool: string, windHand: number[], hitHand: number[], windRot: number[], hitRot: number[], windTurn?: number, hitTurn?: number, surface: {n: number[], d: number}, strikes: number}} spec - hands are root-frame points
 * @param {number} t - seconds into the strike block
 * @returns {{fig: object, frame: {pos: number[], rot: number[]}, hit: boolean, clear: number, ok: boolean, duration: number}} clear: head clearance to the surface (>= 0 means not through); hit: on the dwell frames
 */
export function strikeAt(rig, spec, t) {
  const {tool, windRot, hitRot, windTurn = 0, hitTurn = 0, surface, strikes} = spec, carried = holdFrame(rig, thingOf(tool), "one_hand"), carryHand = carried.grips.R, carryRot = carried.frame.rot;
  const touch = (hand, rot) => { const d = clearance(headPoints(tool, {pos: hand, rot}), surface); return add(hand, surface.n.map(v => -v * d)); }; // the hand moved so the head just touches
  const hitHand = touch(spec.hitHand, hitRot), cycle = STRIKE_CYCLE, total = strikeSeconds(strikes); // the last stroke is pulled back to the wind-up before the tool is lowered, so the head never jumps from the surface to the wind-up
  const pose = (hand, rot, turn) => ({hand, rot, turn});
  const along = v => surface.n[0] * v[0] + surface.n[1] * v[1] + surface.n[2] * v[2];
  const lifted = (hand, rot) => { // a wind-up head that is too low is raised along the normal to WIND_CLEAR above the surface, and the hand is never nearer the surface than the hit hand (so the swing never dips below the hit)
    const d = clearance(headPoints(tool, {pos: hand, rot}), surface), up = Math.max(d < WIND_CLEAR ? WIND_CLEAR - d : 0, along(hitHand) - along(hand));
    return up > 0 ? add(hand, surface.n.map(v => v * up)) : hand;
  };
  const windHand = lifted(spec.windHand, windRot), carry = pose(carryHand, carryRot, 0), wind = pose(windHand, windRot, windTurn), hit = pose(hitHand, hitRot, hitTurn);
  const blend = (a, b, k, kr = k) => pose(mix(a.hand, b.hand, k), mix(a.rot, b.rot, kr), mix(a.turn, b.turn, k)); // kr: how far the tool has turned (it turns early toward the hit and late away from it, so a corner of the head never dips into the surface)
  let p, dwelling = false;
  if (t < T.raise) p = blend(carry, wind, ease01(t / T.raise));
  else if (t >= total - T.lower) p = blend(wind, carry, ease01((t - (total - T.lower)) / T.lower));
  else {
    const u = (t - T.raise) % cycle;
    if (u < T.swing) { const k = ease01(u / T.swing); p = blend(wind, hit, k, Math.min(1, k / (1 - TURN_LEAD))); } else if (u < T.swing + T.dwell) { p = hit; dwelling = true; } else { const k = ease01((u - T.swing - T.dwell) / T.pull); p = blend(hit, wind, k, Math.max(0, (k - TURN_LEAD) / (1 - TURN_LEAD))); }
  }
  const working = t >= T.raise && t < total - T.lower; // the head is over the work only between the raise and the lower
  const through = working ? Math.max(0, -clearance(headPoints(tool, {pos: p.hand, rot: p.rot}), surface)) : 0; // a corner of a tilted head that dips below the surface lifts the hand by exactly that much (millimetres)
  const hand = add(p.hand, surface.n.map(v => v * through)), frame = {pos: hand, rot: p.rot}, made = stanceFigure(rig, {R: hand}, null, p.turn);
  return {fig: made.fig, frame, hit: dwelling, clear: working ? clearance(headPoints(tool, frame), surface) : null, ok: made.frameOk, duration: total};
}

/** Pure function. A world point or frame in a station's root frame. @param {{x: number, z: number, yaw: number}} st @param {number[]} p @returns {number[]} */
export const toRoot = (st, p) => apply(transpose(eulerMatrix([0, st.yaw, 0])), sub(p, [st.x, 0, st.z]));
/** Pure function. A root-frame point in the world. */
export const toWorld = (st, p) => add(apply(eulerMatrix([0, st.yaw, 0]), p), [st.x, 0, st.z]);
/** Pure function. The surface {n, d} in a station's root frame, given in the world. */
export const surfaceInRoot = (st, s) => ({n: apply(transpose(eulerMatrix([0, st.yaw, 0])), s.n), d: s.d - (s.n[0] * st.x + s.n[2] * st.z)});

/**
 * Pure function. The gait of a figure walking: sole targets [x, z, lift] under the hips, swinging by distance walked.
 * @param {object} rig @param {number} walked - blocks walked since the last stop @returns {{L: number[], R: number[]}}
 * @example footTargets({hip: {L: [-0.13, 0.4, 0], R: [0.13, 0.4, 0]}}, 0).L // [-0.13, 0, 0]
 */
export function footTargets(rig, walked) {
  const phase = (walked / STRIDE) * Math.PI, swing = s => Math.sin(phase + (s === "L" ? 0 : Math.PI));
  return Object.fromEntries(["L", "R"].map(s => [s, [rig.hip[s][0], -FOOT_SWING * swing(s) * (walked ? 1 : 0), Math.max(0, Math.cos(phase + (s === "L" ? 0 : Math.PI))) * FOOT_LIFT * (walked ? 1 : 0)]]));
}

/** Pure function. A yaw that makes a figure face a direction on the ground. @param {number} dx @param {number} dz @example facing(1, 0) // -Math.PI / 2 */
export const facing = (dx, dz) => Math.atan2(-dx, -dz);

/**
 * Pure function. The steps of an act, each with its duration (seconds), in order. A step is {kind, ...}: take {obj, thing, hold, from, st}, put {obj, thing, hold, to, st}, walk {to, carry?}, turn {to, carry?},
 * strike {tool, st, spec}. `st` is a station {x, z, yaw}. Frames (`from`, `to`) are world {pos, yaw}.
 *
 * @param {object} rig @param {object[]} steps @returns {{step: object, start: number, dur: number}[]}
 */
export function timeline(rig, steps) {
  let start = 0, here = null;
  return steps.map(step => {
    let dur;
    if (step.kind === "take") { dur = T.close + T.lift; here = step.st; }
    else if (step.kind === "put") { dur = T.open + T.retreat; here = step.st; }
    else if (step.kind === "walk") { dur = Math.hypot(step.to.x - here.x, step.to.z - here.z) / T.walkSpeed; step = {...step, from: here}; here = step.to; }
    else if (step.kind === "turn") { dur = T.turn; step = {...step, from: here}; here = step.to; }
    else { dur = strikeAt(rig, resolveStrike(step), 0).duration; here = step.st; }
    const entry = {step, start, dur};
    start += dur;
    return entry;
  });
}

/** Pure function. The strike spec of a strike step, in the root frame of its station (world surface -> root surface). */
const resolveStrike = step => ({...step.spec, tool: step.tool, surface: surfaceInRoot(step.st, step.spec.surface)});

/**
 * Pure function. The whole scene at a time: where the figure stands, its pose, and every object (world frame, and whether it is in a hand).
 *
 * @param {object} rig @param {{step: object, start: number, dur: number}[]} line - from `timeline`; `homes`: objects' first world frames {obj: {pos, yaw}} (their `from` of their first take)
 * @param {number} t @returns {{root: {x: number, z: number, yaw: number}, fig: object, objects: Record<string, {pos: number[], rot: number[], world: boolean, held: boolean}>, hit: boolean, clear: number|null, ok: boolean, done: boolean}}
 */
export function sceneAt(rig, line, t) {
  const done = t >= line.at(-1).start + line.at(-1).dur, tt = Math.min(t, line.at(-1).start + line.at(-1).dur - 1e-9);
  const idx = line.findIndex(e => tt >= e.start && tt < e.start + e.dur), cur = line[idx], u = tt - cur.start, s = cur.step;
  const objects = {};
  for (const e of line.slice(0, idx)) { // objects after the finished steps
    if (e.step.kind === "take") objects[e.step.obj] = {held: true, thing: e.step.thing, hold: e.step.hold, tool: e.step.tool};
    if (e.step.kind === "put") objects[e.step.obj] = {held: false, at: e.step.to, thing: e.step.thing, tool: e.step.tool};
  }
  for (const e of line.slice(idx)) if (e.step.kind === "take" && !objects[e.step.obj]) objects[e.step.obj] = {held: false, at: e.step.from, thing: e.step.thing, tool: e.step.tool};
  const out = {root: {x: 0, z: 0, yaw: 0}, fig: null, hit: false, clear: null, ok: true};
  const heldOf = () => Object.entries(objects).find(([, o]) => o.held);
  const rest = st => ({x: st.x, z: st.z, yaw: st.yaw});
  const carryFig = (st, extraFeet = null, turn = 0) => {
    const h = heldOf(), hands = h ? holdFrame(rig, h[1].thing, h[1].hold).grips : {};
    const made = stanceFigure(rig, hands, extraFeet, turn);
    return {...made, frame: h ? holdFrame(rig, h[1].thing, h[1].hold).frame : null, heldName: h?.[0]};
  };
  let heldFrame = null, heldName = null;
  if (s.kind === "take" || s.kind === "put") {
    const where = s.kind === "take" ? s.from : s.to, thing = s.thing, place = {pos: toRoot(s.st, where.pos), rot: where.rot ? [where.rot[0], where.rot[1] + where.yaw - s.st.yaw, where.rot[2]] : [0, where.yaw - s.st.yaw, 0]};
    const r = s.kind === "take" ? takeAt(rig, {thing, hold: s.hold, place, close: T.close, lift: T.lift}, u) : putAt(rig, {thing, hold: s.hold, place, open: T.open, retreat: T.retreat}, u);
    out.root = rest(s.st); out.fig = r.fig; out.ok = r.ok; heldFrame = r.attached ? r.frame : null; heldName = s.obj;
    const o = objects[s.obj] = {...objects[s.obj], thing, hold: s.hold, tool: s.tool, held: r.attached, at: s.kind === "take" ? s.from : s.to};
    if (r.attached) o.frame = r.frame;
  } else if (s.kind === "walk" || s.kind === "turn") {
    const dx = s.to.x - s.from.x, dz = s.to.z - s.from.z, dist = Math.hypot(dx, dz), k = s.kind === "walk" ? u / cur.dur : 1, walked = s.kind === "walk" ? u * T.walkSpeed : 0;
    const yaw = s.kind === "walk" ? facing(dx, dz) : mix(s.from.yaw, s.to.yaw, ease01(u / cur.dur));
    out.root = s.kind === "walk" ? {x: s.from.x + dx * k, z: s.from.z + dz * k, yaw} : {x: s.to.x, z: s.to.z, yaw};
    const c = carryFig(out.root, footTargets(rig, walked)); out.fig = c.fig; out.ok = c.frameOk; heldFrame = c.frame; heldName = c.heldName; void dist;
  } else {
    const r = strikeAt(rig, resolveStrike(s), u);
    out.root = rest(s.st); out.fig = r.fig; out.hit = r.hit; out.clear = r.clear; out.ok = r.ok; heldFrame = r.frame; heldName = heldOf()?.[0];
  }
  if (heldName && heldFrame) objects[heldName] = {...objects[heldName], held: true, frame: heldFrame};
  out.objects = objects; out.done = done; out.index = idx;
  return out;
}

/** Blocks from the feet to the face of the trunk when chopping: frontier/world/workacts.js AXE_REACH (worksee2's file; copied here, to be replaced by an import when the act is switched over), plus nothing. */
const TRUNK_FACE = 1.034;
/** Height of the stubble the scythe cuts at (blocks above the soil), the top of the block being hammered (a half-height block: 0.5), where the stations stand (world x), and how high the kept tools sit below the shoulder. Not approved by owner. */
const STUBBLE = 0.1, BLOCK_TOP = 0.5, KEPT_X = -2, WORK_X = 3, BENCH_X = -1.2, PILE_X = -2.5, KEPT_BELOW = 0.05, KEPT_AHEAD = 0.2; // KEPT_BELOW: a tool hangs from its peg at about shoulder height so its head clears the ground (the axe head hangs 0.67 below the grip)
const station = (x, yaw = 0) => ({x, z: 0, yaw});
const shoulderOf = rig => shoulderAt(rig, "R", [0, 0, 0], 0);

/** Pure function. Steps that walk from one station to another (facing the way it goes) and turn to face forward there. */
const goTo = (from, to, carry = false) => [{kind: "walk", to: {...to, yaw: facing(to.x - from.x, to.z - from.z)}, carry}, {kind: "turn", to, carry}];
/** Pure function. The world frame of something kept in front of a station, at the height a hand reaches without bending. */
const keptAt = (rig, st, tool, below = KEPT_BELOW) => ({pos: toWorld(st, [shoulderOf(rig)[0], shoulderOf(rig)[1] - below, -KEPT_AHEAD]), yaw: st.yaw, rot: tool === "scythe" ? THINGS.scythe.holdRot.one_hand : undefined}); // rot: how the tool is kept (the scythe pole up)

/**
 * Pure function. The steps of one act for a body: the person takes the tool from where it is kept, walks to the work, works, walks back and puts it back.
 * @param {object} rig @param {"chop"|"reap"|"hammer"} act @returns {object[]} steps for `timeline`
 * @example actSteps(rigOfParts(designParts(makeAppearance({seed: 1}), {})), "chop")[0].kind // "take"
 */
export function actSteps(rig, act) {
  const sh = shoulderOf(rig), home = station(KEPT_X), work = station(WORK_X);
  const toolTake = (tool, st) => ({kind: "take", obj: tool, tool, thing: thingOf(tool), hold: "one_hand", from: keptAt(rig, st, tool), st});
  const toolPut = (tool, st) => ({kind: "put", obj: tool, tool, thing: thingOf(tool), hold: "one_hand", to: keptAt(rig, st, tool), st});
  if (act === "chop") return [
    toolTake("axe", home), ...goTo(home, work), {kind: "strike", tool: "axe", st: work, spec: {
      windHand: [sh[0] - 0.04, sh[1] + 0.1, -0.15], windRot: [-2.3, Math.PI / 2, 0], hitHand: [0.1, sh[1] - 0.15, -0.35], hitRot: [1.2, Math.PI / 2, 0], surface: {n: [0, 0, 1], d: -TRUNK_FACE}, strikes: 3}},
    ...goTo(work, home), toolPut("axe", home)];
  if (act === "reap") return [
    toolTake("scythe", home), ...goTo(home, work), {kind: "strike", tool: "scythe", st: work, spec: {
      windHand: [0.5, sh[1] - 0.3, -0.25], windRot: [SCYTHE_TILT, 0, 0], windTurn: -0.5, hitHand: [0, sh[1] - 0.35, -0.45], hitRot: [SCYTHE_TILT, 0, 0], hitTurn: 0.9, surface: {n: [0, 1, 0], d: STUBBLE}, strikes: 3}},
    ...goTo(work, home), toolPut("scythe", home)];
  const pile = station(PILE_X), bench = station(BENCH_X, 0);
  return [
    {kind: "take", obj: "block", thing: "block", hold: "two_hands", from: {pos: toWorld(pile, [0, 0.25, -0.35]), yaw: 0}, st: pile}, ...goTo(pile, work),
    {kind: "put", obj: "block", thing: "block", hold: "two_hands", to: {pos: toWorld(work, [0, 0.25, -0.45]), yaw: 0}, st: work}, ...goTo(work, bench),
    toolTake("hammer", bench), ...goTo(bench, work), {kind: "strike", tool: "hammer", st: work, spec: {
      windHand: [sh[0] - 0.04, sh[1] + 0.05, -0.2], windRot: [-2.0, 0, 0], hitHand: [0.2, sh[1] - 0.1, -0.35], hitRot: [0, 0, 0], surface: {n: [0, 1, 0], d: BLOCK_TOP}, strikes: 3}},
    ...goTo(work, bench), toolPut("hammer", bench)];
}

export {THINGS, length, shoulderAt, bendToReach};
