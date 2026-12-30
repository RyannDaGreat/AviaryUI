/**
 * A PLAN is the live counterpart of a rigacts.js act: a list of steps one person plays (walk a path, stand and take / put / strike / hold), with the things they touch, as a pure function of the
 * seconds since the plan began. The live trades (workview.js, pitview.js, ...) keep the sim's state and build a plan whenever a person starts something (fetch the tool, haul a log, return the tool);
 * `planAt` then gives the position, the whole figure (rigscene.js beatAt) and where every thing is, and `eventsBetween` gives the moments things happen on (a blow lands, a hand closes, a hand opens),
 * so that sounds, chips, the change of a block and the pile all happen on the frame the picture shows them.
 *
 * Glossary: step = {kind, ...}: "walk" {path, speed}, "take" {id, thing, hold, place, st}, "put" {id, thing, hold, place, st}, "strike" {id, tool, spec, strikes, st}, "hold" {st, dur} (stand, holding what is held), "wear" {id, thing, from, to, st} (a thing goes from one hold to another, e.g. a basket from the arms to the back), "climb" {st, y0, y1} (up or down a ladder: the soles go from y0 to y1; a thing held is worn on the back); any step may name `y`, the height of the soles (underground; default the ground of the world); a put may name `becomes`, the model the thing has once the hand opens, or `consumed`, the thing lies where it is put until the next take of the plan, then it is gone into what it was put on (a sheaf on the receiving step of the town's grain pile, which is drawn from the stock);
 * st = {x, z, yaw} the place a person stands to do a step (the plan's walks end at it); place = {pos, rot} of a thing in the WORLD (y is the real world height); objects = the things the plan moves:
 * {thing, model, place?, hold?, held?, hidden?, appearsAtHit?}: place = where it lies before its take, held = in a hand when the plan starts, hidden = it does not exist yet until the last blow of the strike
 * step with index `appearsAtHit` lands (a log is cut from its trunk).
 * Every number below not taken from the game is invented and not approved by the owner.
 */
import {beatAt, beatSeconds} from "./rigscene.js";
import {strikeSeconds, hitTimes, facing, TAKE_SECONDS} from "./rigacts.js";
import {ease01} from "../../people/handwork.js";
import {specOf} from "./strikes.js";
import {RUNG_PITCH} from "./rigclimb.js";
import {swingTimes} from "./rigswing.js";

/** Seconds a person takes to turn on the spot to a station's facing before the step's own beat starts. Not approved by owner. */
export const TURN_SECONDS = 0.4;
/** Blocks a person climbs a ladder in a second (a rung is RUNG_PITCH: about three rungs a second). Not approved by owner. */
export const CLIMB_SPEED = 0.9;

/** Pure function. The length of a path of [x, z] waypoints from a point. @example pathLength([0, 0], [[3, 4]]) // 5 */
export const pathLength = (from, path) => { let at = from, len = 0; for (const p of path) { len += Math.hypot(p[0] - at[0], p[1] - at[1]); at = p; } return len; };

/** Pure function. The point at a distance along a path from a start, and the heading [dx, dz] there. @example pointAlong([0, 0], [[10, 0]], 4) // {x: 4, z: 0, dx: 1, dz: 0, done: false} */
export function pointAlong(from, path, dist) {
  let at = from, left = dist, dir = [0, 1];
  for (const p of path) {
    const dx = p[0] - at[0], dz = p[1] - at[1], len = Math.hypot(dx, dz);
    if (len > 0) dir = [dx / len, dz / len];
    if (left <= len && len > 0) return {x: at[0] + dir[0] * left, z: at[1] + dir[1] * left, dx: dir[0], dz: dir[1], done: false};
    left -= len; at = p;
  }
  return {x: at[0], z: at[1], dx: dir[0], dz: dir[1], done: true};
}

/** Pure function. The seconds a step lasts (Infinity for a step that goes on until the plan is replaced). @param {object} step - a plan step (a walk with its `length`) @returns {number} @example stepSeconds({kind: "hold", dur: 5}) // 5.4 (the turn, then the hold) */
export const stepSeconds = step => {
  if (step.kind === "walk") return step.length / step.speed;
  if (step.kind === "hold") return TURN_SECONDS + (step.dur ?? Infinity);
  if (step.kind === "strike") return TURN_SECONDS + strikeSeconds(step.strikes);
  if (step.kind === "climb") return TURN_SECONDS + Math.abs(step.y1 - step.y0) / CLIMB_SPEED;
  if (step.kind === "swing") return TURN_SECONDS + swingTimes(step.style).dur; // rigswing.js: a cast, a lift, a throw (no surface)
  return TURN_SECONDS + beatSeconds(step);
};

/**
 * Pure function. A plan's steps with their start times and where each begins: walks get their length (so the duration is known), stations the place and facing the person arrives at.
 *
 * @param {{start: {x: number, z: number, yaw: number}, steps: object[]}} plan @returns {Array<{step: object, start: number, dur: number, from: {x: number, z: number, yaw: number}}>}
 * @example lineOf({start: {x: 0, z: 0, yaw: 0}, steps: [{kind: "walk", path: [[0, -3]], speed: 1.5}]})[0].dur // 2
 */
export function lineOf(plan) {
  let at = plan.start, start = 0;
  return plan.steps.map(raw => {
    const step = raw.kind === "walk" ? {...raw, length: pathLength([at.x, at.z], raw.path)} : raw, dur = stepSeconds(step), from = at;
    if (step.kind === "walk") { const end = pointAlong([at.x, at.z], step.path, Infinity); at = {x: end.x, z: end.z, yaw: step.length > 0 ? facing(end.dx, end.dz) : at.yaw}; } else at = step.st;
    const entry = {step, start, dur, from};
    start += dur;
    return entry;
  });
}

/** Pure function. Seconds a plan lasts (Infinity when its last step goes on). @param {object} plan */
export const planSeconds = plan => { const last = lineOf(plan).at(-1); return last ? last.start + last.dur : 0; };

/** Pure function. A turn from one yaw to the other the short way round, `k` of the way. @example turnTo(0, Math.PI * 1.5, 1) // -Math.PI / 2 */
export const turnTo = (a, b, k) => a + ((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * k;

/** Pure function. The beat of a person who holds what they hold (or nothing) and stands or walks. */
const holding = (held, walked = 0) => (held ? {kind: "hold", thing: held.thing, hold: held.hold, walked} : {kind: "free", walked});

/**
 * Pure function. The cheap half of `planAt` (no figure): which step a plan is in, where the person is and faces, and which objects are held, lying (and where) or not yet there. For people nobody sees
 * posed, and for the live machines that decide what to do next.
 *
 * @param {{start: object, steps: object[], objects: Record<string, object>}} plan @param {number} t - seconds since the plan began
 * @returns {{line: object[], index: number, cur: object, u: number, s: object, done: boolean, objects: Record<string, object>, heldId: string|undefined, x: number, z: number, yaw: number, walking: boolean}}
 * @example stateAt({start: {x: 0, z: 0, yaw: 0}, objects: {}, steps: [{kind: "walk", path: [[0, -4]], speed: 2}]}, 1).z // -2
 */
export function stateAt(plan, t) {
  const line = lineOf(plan), end = line.at(-1), done = !!end && t >= end.start + end.dur, tt = done ? end.start + end.dur - 1e-9 : Math.max(0, t);
  const index = Math.max(0, line.findIndex(e => tt >= e.start && tt < e.start + e.dur)), cur = line[index], u = tt - cur.start, s = cur.step;
  const cutAt = o => { const e = line[o.appearsAtHit]; return e.start + TURN_SECONDS + (e.step.kind === "swing" ? swingTimes(e.step.style).hits[0] : hitTimes(e.step.strikes).at(-1)) + (o.appearsDelay ?? 0); }; // the moment the last blow of the strike lands (a swing: its first hit), and `appearsDelay` seconds later for a thing that flies there
  const objects = Object.fromEntries(Object.entries(plan.objects).map(([id, o]) => [id, {thing: o.thing, model: o.model, hold: o.hold ?? null, held: !!o.held, frame: null, place: o.place ?? null, visible: !o.hidden || (o.appearsAtHit !== undefined && tt >= cutAt(o))}]));
  for (const e of line.slice(0, index)) settle(objects, e.step);
  const heldId = Object.keys(objects).find(id => objects[id].held);
  if (s.kind === "walk") {
    const at = pointAlong([cur.from.x, cur.from.z], s.path, Math.min(u * s.speed, s.length)), ahead = s.length > 0 ? facing(at.dx, at.dz) : cur.from.yaw;
    return {line, index, cur, u, s, done, objects, heldId, x: at.x, z: at.z, yaw: turnTo(cur.from.yaw, ahead, ease01(u / TURN_SECONDS)), walking: s.length > 0 && !at.done};
  }
  const turning = u < TURN_SECONDS;
  const b = u - TURN_SECONDS;
  if (s.kind === "take") { const has = b >= TAKE_SECONDS.close; tipAway(objects); Object.assign(objects[s.id], {thing: s.thing, hold: s.hold, held: has, place: has ? null : s.place}); }
  if (s.kind === "put") { const has = b < TAKE_SECONDS.open; Object.assign(objects[s.id], {held: has, place: has ? null : s.place}, has || !s.becomes ? {} : {model: s.becomes}, !has && s.consumed ? {tip: true} : {}); }
  return {line, index, cur, u, s, done, objects, heldId, x: s.st.x, z: s.st.z, yaw: turnTo(cur.from.yaw, s.st.yaw, ease01(u / TURN_SECONDS)), walking: false};
}

/**
 * Pure function. Everything about a plan at a time: where the person is and faces, the figure, and every object (held in a hand: its frame in the person's root frame; lying: its place in the world).
 *
 * @param {object} rig @param {{start: object, steps: object[], objects: Record<string, object>}} plan @param {number} t - seconds since the plan began
 * @param {(x: number, z: number) => number} groundAt - world y of the soles of a person standing at a point
 * @returns {{x: number, z: number, yaw: number, ground: number, fig: object, objects: Record<string, {thing: string, hold: string|null, held: boolean, frame: object|null, place: object|null, visible: boolean}>, hit: boolean, clear: number|null, ok: boolean, index: number, done: boolean, walking: boolean, walked: number, step: object}}
 */
export function planAt(rig, plan, t, groundAt) {
  const {cur, u, s, index, done, objects, heldId} = stateAt(plan, t), held = heldId ? objects[heldId] : null, out = {index, done, hit: false, clear: null, ok: true, walking: false, walked: 0, objects, step: s};
  let st, beat, beatT = 0, handId = heldId, turning = false, soles;
  if (s.kind === "walk") {
    const walked = Math.min(u * s.speed, s.length), at = pointAlong([cur.from.x, cur.from.z], s.path, walked), ahead = s.length > 0 ? facing(at.dx, at.dz) : cur.from.yaw;
    st = {x: at.x, z: at.z, yaw: turnTo(cur.from.yaw, ahead, ease01(u / TURN_SECONDS))}; soles = solesOf(s, u, st.x, st.z, groundAt);
    Object.assign(out, {walking: s.length > 0 && !at.done, walked}); beat = holding(held, walked);
  } else {
    turning = u < TURN_SECONDS;
    st = {x: s.st.x, z: s.st.z, yaw: turnTo(cur.from.yaw, s.st.yaw, ease01(u / TURN_SECONDS))}; beatT = Math.max(0, u - TURN_SECONDS);
    const ground = soles = solesOf(s, u, st.x, st.z, groundAt), up = place => ({...place, pos: [place.pos[0], place.pos[1] - ground, place.pos[2]]}); // heights above the soles
    if (turning || s.kind === "hold") beat = holding(held);
    else if (s.kind === "take") { beat = {kind: "take", thing: s.thing, hold: s.hold, place: up(s.place)}; handId = s.id; }
    else if (s.kind === "put") { beat = {kind: "put", thing: s.thing, hold: s.hold, place: up(s.place)}; handId = s.id; }
    else if (s.kind === "climb") { const total = Math.abs(s.y1 - s.y0) / RUNG_PITCH, done = (ground - s.y0) / (s.y1 - s.y0 || 1); beat = {kind: "climb", rungs: s.y1 > s.y0 ? total * done : total * (1 - done), held: held && {thing: held.thing, hold: held.hold}}; }
    else if (s.kind === "wear") { beat = {kind: "wear", thing: s.thing, from: s.from, to: s.to}; handId = s.id; }
    else if (s.kind === "strike") beat = {kind: "strike", tool: s.tool, spec: specOf(rig, s.style, {n: s.surface.n, d: s.surface.d - s.surface.n[1] * ground}), strikes: s.strikes};
    else if (s.kind === "swing") beat = {kind: "swing", tool: s.tool, style: s.style};
    else throw new Error(`rigplan: unknown step kind "${s.kind}"`);
  }
  out.ground = soles; Object.assign(out, {x: st.x, z: st.z, yaw: st.yaw});
  const r = beatAt(rig, {...beat, st}, beatT);
  out.fig = r.fig; out.ok = r.ok; out.hit = !turning && r.hit; out.clear = r.clear;
  if (handId && r.held) Object.assign(objects[handId], {held: true, frame: r.held.frame, place: null});
  if (!turning && s.kind === "take" && !r.attached) Object.assign(objects[s.id], {held: false, frame: null, place: s.place});
  if (!turning && s.kind === "put" && !r.attached) Object.assign(objects[s.id], {held: false, frame: null, place: s.place});
  if (turning && s.kind === "take") objects[s.id].place = objects[s.id].held ? null : s.place;
  return out;
}

/**
 * Pure function. The run a plan belongs to: a plan that goes on from another (the same strike with its end added) names the first plan as its `run`, so the events already played are not played again.
 * @param {{run?: object}} plan @returns {object}
 * @example const a = {steps: []}; runOf({steps: [], run: a}) === runOf(a) // true
 */
export const runOf = plan => plan.run ?? plan;

/** Pure function. The height of the soles at `u` seconds into a step (the ground of the world, or the step's own `y` where the ground is not the world's: the floor of the gallery; a climb goes from y0 to y1). @param {object} step @param {number} u @param {number} x @param {number} z @param {(x: number, z: number) => number} groundAt */
const solesOf = (step, u, x, z, groundAt) => step.kind === "climb" ? step.y0 + (step.y1 - step.y0) * Math.min(1, Math.max(0, (u - TURN_SECONDS) / (stepSeconds(step) - TURN_SECONDS))) : step.y ?? groundAt(x, z);

/** Command. A piece put down with `consumed` lies where it was put until the next take, then the pile has it: it is not shown any more. @param {Record<string, object>} objects */
function tipAway(objects) { for (const o of Object.values(objects)) if (o.tip) Object.assign(o, {visible: false, tip: false}); }

/** Command. Applies a finished step to the objects: a take leaves the object in the hand, a put leaves it at its place, a wear changes how it is held. @param {Record<string, object>} objects @param {object} step */
function settle(objects, step) {
  if (step.kind === "take") { tipAway(objects); Object.assign(objects[step.id], {thing: step.thing, hold: step.hold, held: true, place: null}); }
  else if (step.kind === "put") Object.assign(objects[step.id], {held: false, place: step.place}, step.becomes ? {model: step.becomes} : {}, step.consumed ? {tip: true} : {});
  else if (step.kind === "wear") objects[step.id].hold = step.to;
}

/**
 * Pure function. The moments between two times (seconds since the plan began, t0 < time <= t1) at which something happens: a blow lands ("hit": the head reaches the surface), a hand closes on a thing
 * ("close": a take's `close` time) and a hand opens ("open": a put's). A strike of unknown strokes (strikes Infinity) is read up to t1.
 *
 * @param {object} plan @param {number} t0 @param {number} t1
 * @returns {Array<{type: "hit"|"close"|"open", at: number, index: number, step: object, n: number}>} n = the blow's number in its strike (0 for the first)
 * @example eventsBetween({start: {x: 0, z: 0, yaw: 0}, steps: [{kind: "strike", tool: "axe", strikes: 2, st: {x: 0, z: 0, yaw: 0}, spec: {}}]}, 0, 3).map(e => e.type + e.n) // ["hit0", "hit1"]
 */
export function eventsBetween(plan, t0, t1) {
  const out = [];
  lineOf(plan).forEach((e, index) => {
    const s = e.step, base = e.start + TURN_SECONDS;
    if (s.kind === "strike") hitTimes(Number.isFinite(s.strikes) ? s.strikes : Math.max(0, Math.ceil((t1 - base) / 0.5))).forEach((h, n) => { if (base + h > t0 && base + h <= t1) out.push({type: "hit", at: base + h, index, step: s, n}); });
    else if (s.kind === "swing") swingTimes(s.style).hits.forEach((h, n) => { if (base + h > t0 && base + h <= t1) out.push({type: "hit", at: base + h, index, step: s, n}); });
    else if (s.kind === "take") { const at = base + TAKE_SECONDS.close; if (at > t0 && at <= t1) out.push({type: "close", at, index, step: s, n: 0}); }
    else if (s.kind === "put") { const at = base + TAKE_SECONDS.open; if (at > t0 && at <= t1) out.push({type: "open", at, index, step: s, n: 0}); }
  });
  return out.sort((a, b) => a.at - b.at);
}
