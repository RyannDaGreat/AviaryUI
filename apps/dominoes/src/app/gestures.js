/**
 * Pointer and keyboard handling for the Studio: tool gestures (place, drag, pick), pushing tiles while a run is live,
 * first-person controls, and every keyboard shortcut. Functions take the studio as their first argument.
 */
import {rayGround, rayTiles, rayStatics, raySphere, rayPlane} from "./pick.js";
import {buildPiece} from "./generators.js";
import {compile, docOf, moveItem} from "./doc.js";
import {TOOL_BY_ID, isPlacing} from "./tools.js";
import {PLAYER} from "./constants.js";

const MIN_DRAG = 0.25;  // a press that moves less than this (world units) is a click, not a drag
const PATH_STEP = 0.12;  // freehand points closer than this are dropped
const ANGLE_STEP = Math.PI / 12;  // Shift snaps a drag direction to 15 degrees
const BELL_PICK_RADIUS = 0.8;  // picking a bell: a sphere this big (times its scale) around its body
const MOVE_KEYS = new Set(["w", "a", "s", "d", "shift"]);

/** Pure function. A number snapped to a grid step (0 = off). @example snapTo(1.3, 0.5) // 1.5 */
export const snapTo = (value, step) => step ? Math.round(value / step) * step : value;

/**
 * Pure function. Moves end point `b` so the direction a->b is a multiple of `step` radians, keeping the length.
 *
 * @example snapAngle([0, 0], [1, 0.1], Math.PI / 4).map(v => +v.toFixed(2)) // [1.00, 0.00]
 */
export function snapAngle(a, b, step) {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]], length = Math.hypot(dx, dz), angle = Math.round(Math.atan2(dx, dz) / step) * step;
  return [a[0] + Math.sin(angle) * length, a[1] + Math.cos(angle) * length];
}

/** Query. The floor or box-top point under the pointer, snapped: {x, z, y}, or null when the pointer is over the sky. */
function groundPoint(s, e) {
  const {origin, dir} = s.view.rayAt(e.clientX, e.clientY), hit = rayGround(origin, dir, s.scene.statics);
  if (!hit) return null;
  const step = s.options.snap;
  return {x: snapTo(hit.point[0], step), z: snapTo(hit.point[2], step), y: hit.onStatic ? hit.point[1] : 0};
}

/** Query. [x, z] where the pointer's ray crosses the horizontal plane at height y, snapped. */
function planeXZ(s, e, y, free = false) {
  const {origin, dir} = s.view.rayAt(e.clientX, e.clientY), p = rayPlane(origin, dir, y);
  return p && (free ? p : p.map(v => snapTo(v, s.options.snap)));
}

/** Query. The nearest item under the pointer (tile, static box or prop): its index in the items list, or -1. */
function pickItem(s, e) {
  const {origin, dir} = s.view.rayAt(e.clientX, e.clientY), sc = s.scene;
  let best = {t: Infinity, item: -1};
  const tile = rayTiles(origin, dir, sc.poses, sc.scale, sc.n);
  if (tile) best = {t: tile.t, item: sc.item[tile.i]};
  const box = rayStatics(origin, dir, sc.statics);
  if (box && box.t < best.t) best = {t: box.t, item: sc.statics[box.index].item};
  for (const m of sc.movers) {
    const t = raySphere(origin, dir, m.pos, m.r ?? BELL_PICK_RADIUS * m.k);
    if (t < best.t) best = {t, item: m.item};
  }
  return best.item;
}

/** Command. Rebuilds the placement preview for the current drag or hover. */
export function refreshGhost(s) {
  const tool = s.tool, spec = TOOL_BY_ID[tool];
  const g = s.drag?.kind === "place" ? s.drag : s.hover;
  if (!isPlacing(tool) || s.phase !== "edit" || s.mode !== "build" || !g || (spec.gesture === "drag" && !g.b) || (spec.gesture === "path" && !(g.path?.length > 1))) { s.view.setGhost(null); return; }
  const {items} = buildPiece(tool, {a: g.a, b: g.b ?? null, path: g.path ?? null, y: g.y}, s.buildOptions);
  s.view.setGhost(items.length ? compile(docOf(items.map((item, i) => ({...item, id: `ghost${i}`})))) : null);
}

/** Command. Pointer pressed on the 3D view. */
export function pointerDown(s, e) {
  if (e.button !== 0) return;
  if (s.mode === "play") return playDown(s, e);
  if (s.mode !== "build") return;
  if (s.phase !== "edit") return pushUnderPointer(s, e);
  const spec = TOOL_BY_ID[s.tool];
  if (spec.gesture === "pick") return pickDown(s, e);
  const p = groundPoint(s, e);
  if (!p) return;
  e.target.setPointerCapture(e.pointerId);
  s.drag = {kind: "place", a: [p.x, p.z], y: p.y, b: null, path: s.tool === "path" ? [[p.x, p.z]] : null, moved: false};
  s.ghostDirty = true;
}

function pickDown(s, e) {
  const index = pickItem(s, e), item = s.items[index];
  if (s.tool === "erase") {
    if (item) { s.selection = new Set(); s.commit(s.items.filter(i => i !== item)); }
    return;
  }
  if (!item) { if (!e.shiftKey) s.select([]); return; }
  const next = new Set(s.selection);
  if (e.shiftKey) { next.has(item.id) ? next.delete(item.id) : next.add(item.id); s.select(next); return; }
  if (!next.has(item.id)) s.select([item.id]);
  const start = planeXZ(s, e, 0, true);
  if (!start) return;
  e.target.setPointerCapture(e.pointerId);
  s.drag = {kind: "move", base: s.items, ids: new Set(s.selection), start, moved: false};
}

/** Command. Pointer moved over the 3D view. */
export function pointerMove(s, e) {
  if (s.mode === "play") return lookMove(s, e);
  if (s.mode !== "build" || s.phase !== "edit") return;
  const d = s.drag;
  if (d?.kind === "move") return dragMove(s, e, d);
  if (d?.kind === "place") return dragPlace(s, e, d);
  if (!isPlacing(s.tool)) return;
  const p = groundPoint(s, e);
  s.hover = p && {a: [p.x, p.z], y: p.y, b: null, path: null};
  s.view.setMarker(p && [p.x, p.y, p.z]);
  if (TOOL_BY_ID[s.tool].gesture === "point") s.ghostDirty = true;
}

function dragMove(s, e, d) {
  const p = planeXZ(s, e, 0, true);
  if (!p) return;
  const [dx, dz] = [snapTo(p[0] - d.start[0], s.options.snap), snapTo(p[1] - d.start[1], s.options.snap)];
  if (!d.moved && !dx && !dz) return;
  d.moved = true;
  s.commit(d.base.map(item => d.ids.has(item.id) ? moveItem(item, dx, 0, dz) : item), false);
}

function dragPlace(s, e, d) {
  const p = planeXZ(s, e, d.y, d.path !== null);
  if (!p) return;
  if (d.path) {
    const last = d.path.at(-1);
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= PATH_STEP) d.path.push(p);
    d.b = p;
  } else d.b = e.shiftKey ? snapAngle(d.a, p, ANGLE_STEP) : p;
  d.moved = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) >= MIN_DRAG;
  s.view.setMarker([d.b[0], d.y, d.b[1]]);
  s.ghostDirty = true;
}

/** Command. Pointer released. */
export function pointerUp(s, e) {
  const d = s.drag;
  s.drag = null;
  if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
  if (!d) return;
  if (d.kind === "move") { if (d.moved) s.commit(s.items); return; }
  const gesture = TOOL_BY_ID[s.tool].gesture;
  s.view.setGhost(null);
  if (gesture === "drag" && !d.moved) { s.say("Drag to set the length and direction."); return; }
  if (gesture === "path" && !(d.path?.length > 1)) { s.say("Draw a stroke with the mouse held down."); return; }
  const {items} = buildPiece(s.tool, {a: d.a, b: d.moved ? d.b : null, path: d.path, y: d.y}, s.buildOptions);
  if (items.length) s.addItems(items); else s.say("That is too short to place anything.");
}

/** Command. Pointer left the view: drop the hover marker and preview. */
export function pointerLeave(s) {
  s.hover = null;
  if (!s.drag) { s.view.setMarker(null); s.view.setGhost(null); }
}

/** Command. While a run is live, a click pushes the tile under the pointer along the view direction. */
function pushUnderPointer(s, e) {
  const {origin, dir} = s.view.rayAt(e.clientX, e.clientY), hit = s.sim && rayTiles(origin, dir, s.sim.poses, s.scene.scale, s.scene.n);
  if (hit) s.pushTile(hit.i, dir, PLAYER.pushSpeed);
}

function playDown(s, e) {
  if (!s.locked) { requestLook(s, e.target); return; }
  s.throwBall();
}

/** Command. Asks for pointer lock; browsers that refuse it leave drag-to-look working. */
function requestLook(s, canvas) {
  if (!canvas.requestPointerLock) { s.say("Pointer lock is not available here. Drag to look."); return; }
  const asked = canvas.requestPointerLock();
  asked?.catch?.(error => s.say(`Pointer lock failed (${error.message}). Drag to look.`));
}

function lookMove(s, e) {
  if (s.locked || e.buttons & 1) s.player.look(e.movementX, e.movementY);
}

/** Pure function. Which axis step (dx, dz) an arrow key means for a camera looking along yaw. @example arrowStep("ArrowUp", 0) // [0, 1] */
export function arrowStep(key, yaw) {
  const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)], forward = Math.abs(fx) > Math.abs(fz) ? [Math.sign(fx), 0] : [0, Math.sign(fz)];
  const right = [-forward[1], forward[0]];
  return {ArrowUp: forward, ArrowDown: forward.map(v => -v || 0), ArrowRight: right.map(v => -v || 0), ArrowLeft: right}[key] ?? [0, 0];
}

/** Command. A key went down: first-person walking keys here, everything else through the command registry. */
export function keyDown(s, e) {
  if (e.target.closest?.("dialog[open]")) return;  // a dialog owns its keys
  const key = e.key.toLowerCase();
  if (s.mode === "play" && MOVE_KEYS.has(key) && !(e.ctrlKey || e.metaKey) && !/^(input|textarea|select)$/i.test(e.target.tagName)) { e.preventDefault(); s.player.keys.add(key); return; }
  s.commands.keydown(e);
}
