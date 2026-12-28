/**
 * Reload rigs: what moves on a gun model while it reloads and right after a shot. A gun model (gunsmith.js) names its moving parts (a
 * magazine, a slide, a bolt, a pump, a cylinder, a break-open barrel, a top cover, a bow string, a power cell); its rig says what each part
 * does over the reload, and where the off hand is (its fingertip `tip`, holding a fresh round, shell or cell when the rig has one).
 * Everything is in the model's 16-unit grid (x from the back to the muzzle, y from the top down, z across the gun), keyed on the share of
 * the reload done (t, 0..1), at the shares of the reload sound scripts (sfx/gunwire.js), so a magazine drops when its sound plays.
 */

/** Where the off hand waits, out of sight below and left of the gun (grid). */
export const HAND_REST = [2, 30, -9];
/** Shares of the reload the hand takes to reach a part, and to work it. */
const REACH = 0.07, WORK = 0.05;
/** A dropped magazine falls this far (grid units) before it is gone, and a fresh one starts this far below the well. */
const MAG_DROP = 16, MAG_RISE = 9;

/** Shares of a reload over which the gun turns into its reload hold, and back out of it. */
const HOLD_IN = 0.12, HOLD_OUT = 0.88;

/**
 * Pure function. How far into its reload hold a gun is at share t of the reload (0 at rest, 1 held).
 * @example holdWeight(0.5) // 1
 * @example holdWeight(0.06) // 0.5
 */
export const holdWeight = t => ramp(t, 0, HOLD_IN) * (1 - ramp(t, HOLD_OUT, 1));

/** Pure function. 0..1 ramp of t between a and b, eased. @example ramp(0.5, 0, 1) // 0.5 @example ramp(2, 0, 1) // 1 */
export function ramp(t, a, b) {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

/** Pure function. Linear mix of two points. @example mix([0, 0, 0], [2, 4, 6], 0.5) // [1, 2, 3] */
export const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);

/**
 * Pure function. A point along keyed waypoints [[t, point], ...] (sorted by t): held before the first and after the last, eased between.
 * @example along([[0, [0, 0, 0]], [1, [10, 0, 0]]], 0.5) // [5, 0, 0]
 */
export function along(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return mix(keys[i - 1][1], keys[i][1], ramp(t, keys[i - 1][0], keys[i][0]));
  return keys[keys.length - 1][1];
}

/**
 * Pure function. The bounds of a named part: the union of its boxes, in grid units.
 * @param {{boxes: Array, parts: Record<string, number[]>}} model
 * @example partBounds({boxes: [[1, 2, -1, 3, 4, 1, "#000"], [0, 3, -1, 2, 6, 1, "#000"]], parts: {mag: [0, 1]}}, "mag") // {x0: 0, y0: 2, z0: -1, x1: 3, y1: 6, z1: 1}
 */
export function partBounds(model, name) {
  const bs = model.parts[name].map(i => model.boxes[i]);
  return {x0: Math.min(...bs.map(b => b[0])), y0: Math.min(...bs.map(b => b[1])), z0: Math.min(...bs.map(b => b[2])),
    x1: Math.max(...bs.map(b => b[3])), y1: Math.max(...bs.map(b => b[4])), z1: Math.max(...bs.map(b => b[5]))};
}

/** Pure function. A part at rest. */
const still = () => ({d: [0, 0, 0], r: [0, 0, 0], show: true});

/**
 * Pure function. Waypoints of the hand working a part at share `at` (reach it, pull it with the part's motion `d`, let go).
 * @returns {Array} [[t, point], ...]
 */
function workKeys(at, grab, d) {
  return [[at - REACH, HAND_REST], [at, grab], [at + WORK, grab.map((v, i) => v + (d?.[i] ?? 0))], [at + WORK + REACH, HAND_REST]];
}

/**
 * Pure function. A magazine reload, with an optional action opened before it (`open`: a bolt or a top cover, closed at `close`) and an
 * optional rack after it (`rack`: a slide or a charging handle, only on an empty gun when `empty` is set).
 */
function magFrame(rig, model, t, o) {
  const m = partBounds(model, "mag"), well = [(m.x0 + m.x1) / 2, m.y1, 0], gone = rig.out + 0.12, reach = rig.in - 0.26;
  const mag = still();
  if (t > rig.out && t < rig.in) {
    if (t < gone) mag.d = [0, MAG_DROP * ramp(t, rig.out, gone) ** 2, 0];
    else if (t < reach) mag.show = false;
    else mag.d = [0, MAG_RISE * (1 - ramp(t, reach, rig.in)), 0];
  }
  const parts = {mag}, keys = [[0, HAND_REST], [reach - REACH, HAND_REST], [reach, [well[0], well[1] + MAG_RISE, 0]], [rig.in, well], [rig.in + REACH, HAND_REST]];
  for (const act of [rig.open, rig.rack && (!rig.rack.empty || o.empty) && rig.rack].filter(Boolean)) {
    const p = partBounds(model, act.part), grab = [p.x0 + 0.5, p.y0, p.z1 + 0.5];
    const part = parts[act.part] = still();
    if (act.close !== undefined) {  // opened, held open, closed
      const u = ramp(t, act.at, act.at + WORK) * (1 - ramp(t, act.close, act.close + WORK));
      part.d = (act.d ?? [0, 0, 0]).map(v => v * u); part.r = (act.r ?? [0, 0, 0]).map(v => v * u);
      keys.push(...workKeys(act.at, grab, act.d), ...workKeys(act.close, grab.map((v, i) => v + (act.d?.[i] ?? 0)), act.d?.map(v => -v)));
    } else {  // pulled and let go
      const u = ramp(t, act.at, act.at + WORK) * (1 - ramp(t, act.at + WORK, act.at + 2 * WORK));
      part.d = (act.d ?? [0, 0, 0]).map(v => v * u);
      keys.push(...workKeys(act.at, grab, act.d));
    }
  }
  return {parts, tip: along(keys.sort((a, b) => a[0] - b[0]), t), carry: false};
}

/** Pure function. A revolver: the cylinder swings out to the left, a speed loader goes into its back, it swings shut. */
function revolverFrame(rig, model, t) {
  const c = partBounds(model, "cyl"), out = [0, 0.4, -3.4], u = ramp(t, rig.open, rig.open + WORK) * (1 - ramp(t, rig.close, rig.close + WORK));
  const cyl = {d: out.map(v => v * u), r: [0, 0, 0], show: true}, mid = [c.x0, (c.y0 + c.y1) / 2 + out[1], out[2]];
  const keys = [[0, HAND_REST], [rig.in - 0.22, HAND_REST], [rig.in - 0.08, [mid[0] - 3, mid[1], mid[2]]], [rig.in, mid], [rig.in + REACH, HAND_REST],
    [rig.close - REACH, HAND_REST], [rig.close, [(c.x0 + c.x1) / 2, mid[1], c.z0 + out[2] - 1]], [rig.close + WORK, [(c.x0 + c.x1) / 2, mid[1], c.z0 - 1]], [rig.close + WORK + REACH, HAND_REST]];
  return {parts: {cyl}, tip: along(keys, t), carry: t > rig.in - 0.22 && t < rig.in + 0.02};
}

/** Pure function. Shells one by one: each cycle the hand brings a shell up to the loading port under the gun and thumbs it in. */
function shellFrame(rig, model, t, o) {
  const u = o.period ? (o.seconds % o.period) / o.period : t, [lx, ly] = rig.load;
  // the shell clicks in at the end of its period (military/guns.js plays mil_shell_in then)
  const keys = [[0.02, HAND_REST], [0.45, [lx - 1.5, ly + 1.4, 0]], [0.88, [lx + 2.6, ly - 0.2, 0]], [1, [lx + 1, ly + 3, 0]]];
  return {parts: {}, tip: along(keys, u), carry: u > 0.02 && u < 0.88};
}

/** Pure function. A break-open barrel: it tips down on its hinge, a round goes into its back end, it snaps shut. */
function breechFrame(rig, model, t) {
  const h = model.pivots.barrel, b = partBounds(model, "barrel"), u = ramp(t, rig.open, rig.open + WORK) * (1 - ramp(t, rig.close, rig.close + WORK));
  const a = rig.angle * u * Math.PI / 180, rearY = (b.y0 + b.y1) / 2, dx = b.x0 - h[0], dy = -(rearY - h[1]);  // y up for the turn
  const rear = [h[0] + dx * Math.cos(a) - dy * Math.sin(a), h[1] - (dx * Math.sin(a) + dy * Math.cos(a)), 0];
  const axis = [Math.cos(a), -Math.sin(a), 0], back = rear.map((v, i) => v - axis[i] * 4);
  const keys = [[0, HAND_REST], [rig.in - 0.22, HAND_REST], [rig.in - 0.08, back], [rig.in, rear], [rig.in + REACH, HAND_REST]];
  return {parts: {barrel: {d: [0, 0, 0], r: [0, 0, rig.angle * u], show: true}}, tip: along(keys, t), carry: t > rig.in - 0.22 && t < rig.in + 0.02, carryTurn: rig.angle * u};
}

/** Pure function. A tube loaded from behind: a round slides in from the back end; a nose part (the round showing at the front) appears. */
function tubeFrame(rig, model, t) {
  const behind = [-rig.length - 2, rig.axis, 0], inside = [-0.5, rig.axis, 0];
  const keys = [[0, HAND_REST], [rig.in - 0.26, HAND_REST], [rig.in - 0.1, behind], [rig.in, inside], [rig.in + REACH, HAND_REST]];
  const parts = model.parts.nose ? {nose: {...still(), show: t >= rig.in}} : {};
  return {parts, tip: along(keys, t), carry: t > rig.in - 0.26 && t < rig.in + 0.01};
}

/** Pure function. A crossbow: the string is cranked back from where it snapped, then a fresh bolt is laid on the rail. */
function bowFrame(rig, model, t) {
  const s = partBounds(model, "string"), b = partBounds(model, "bolt"), snapped = rig.snap;
  const string = {d: [snapped * (1 - ramp(t, 0.18, 0.55)), 0, 0], r: [0, 0, 0], show: true};
  const grab = [s.x0 + snapped, s.y0, 0], laid = [b.x0, b.y0 - 0.5, 0];
  const keys = [[0.08, HAND_REST], [0.18, grab], [0.55, [s.x0, s.y0, 0]], [0.62, [laid[0] - 2, laid[1] - 4, 0]], [0.85, laid], [0.95, HAND_REST]];
  return {parts: {string, bolt: {...still(), show: t >= 0.85}}, tip: along(keys, t), carry: t > 0.58 && t < 0.85};
}

/** Pure function. A power cell swap: the spent cell drops out, a fresh glowing one is pushed in. */
function cellFrame(rig, model, t) {
  const c = partBounds(model, "cell"), socket = [(c.x0 + c.x1) / 2, c.y1, 0], gone = rig.out + 0.12, reach = rig.in - 0.24;
  const cell = still();
  if (t > rig.out && t < rig.in) {
    if (t < gone) cell.d = [0, MAG_DROP * ramp(t, rig.out, gone) ** 2, 0];
    else if (t < reach) cell.show = false;
    else cell.d = [0, MAG_RISE * (1 - ramp(t, reach, rig.in)), 0];
  }
  const keys = [[0, HAND_REST], [reach - REACH, HAND_REST], [reach, [socket[0], socket[1] + MAG_RISE, 0]], [rig.in, socket], [rig.in + REACH, HAND_REST]];
  return {parts: {cell}, tip: along(keys, t), carry: false};
}

const FRAMES = {mag: magFrame, revolver: revolverFrame, shells: shellFrame, breech: breechFrame, tube: tubeFrame, bow: bowFrame, cell: cellFrame};

/**
 * Pure function. One frame of a reload: each moving part's offset, turn and whether it shows, and the off hand's fingertip (null when the
 * hand is away), all in grid units. `o.period`/`o.seconds`: a shell-by-shell reload's seconds per shell and seconds done; `o.empty`: the
 * gun was empty (a slide or handle is racked).
 *
 * @param {object} rig - a gun model's `rig`
 * @param {object} model - the gun model (boxes, parts, pivots)
 * @param {number} t - share of the reload done, 0..1
 * @param {{period?: number, seconds?: number, empty?: boolean}} [o]
 * @returns {{parts: Record<string, {d: number[], r: number[], show: boolean}>, tip: number[]|null, carry: boolean, carryTurn?: number}}
 *
 * @example rigFrame({kind: "mag", out: 0.13, in: 0.64}, {boxes: [[4, 8, -1, 7, 13, 1, "#000"]], parts: {mag: [0]}}, 0.2).parts.mag.d[1] // 6.23 (falling)
 * @example rigFrame({kind: "mag", out: 0.13, in: 0.64}, {boxes: [[4, 8, -1, 7, 13, 1, "#000"]], parts: {mag: [0]}}, 0.64).tip // [5.5, 13, 0] (seating it)
 */
export function rigFrame(rig, model, t, o = {}) {
  const f = FRAMES[rig.kind](rig, model, t, o);
  const away = f.tip.every((v, i) => Math.abs(v - HAND_REST[i]) < 1e-6);
  return {...f, tip: away ? null : f.tip};
}

/**
 * Pure function. The motion of a part right after a shot (a pump worked, a bolt cycled, a slide blown back), `since` seconds after it.
 * @param {{part: string, from: number, to: number, d: number[]}} after
 * @example afterShot({part: "pump", from: 0.4, to: 0.6, d: [-2, 0, 0]}, 0.5) // {pump: {d: [-2, 0, 0], r: [0, 0, 0], show: true}}
 * @example afterShot({part: "pump", from: 0.4, to: 0.6, d: [-2, 0, 0]}, 1) // {}
 */
export function afterShot(after, since) {
  if (since < after.from || since > after.to) return {};
  const u = Math.sin(Math.PI * (since - after.from) / (after.to - after.from));  // out and back
  return {[after.part]: {d: after.d.map(v => v * u), r: [0, 0, 0], show: true}};
}
