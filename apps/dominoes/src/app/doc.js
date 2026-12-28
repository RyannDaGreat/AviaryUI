/**
 * The layout document and everything computed from it. A document is `{format, version, items}`; items are plain
 * objects and are never mutated (edits build new items), so an undo history is just a stack of `items` arrays.
 *
 * Item types:
 *   dominoes  {id, type, name, k, dominoes: [[x, y, z, yaw, body, face]], statics: [[x, y, z, sx, sy, sz, yaw, pitch, color]]}
 *             x,z: tile centre; y: the tile's BASE height; yaw (radians about +Y): the tile falls toward (sin yaw, 0, cos yaw);
 *             body/face: 0xRRGGBB (face = the -Z side, which faces the sky after the fall); k: size scale of every tile.
 *             statics: solid boxes (steps, decks, ramps): x,y,z = box CENTRE, sx,sy,sz = full size along local axes,
 *             yaw about +Y, pitch (radians): the box's +Z end rises by pitch.
 *   ball      {id, type, x, y, z, r, color}            held in place until Start
 *   pendulum  {id, type, x, y, z, yaw, length, angle, r, color}   x,y,z = pivot; swings in the plane along yaw; angle (deg) = start
 *   bell      {id, type, x, z, yaw, k, color}          hangs from a frame standing on the floor; rings when hit
 */
import {DOMINO} from "./constants.js";

export const FORMAT = "penguin-dominoes";
export const VERSION = 1;

let counter = 0;

/** Query (reads the clock, advances a counter). A fresh unique item id. */
export const uid = () => `i${Date.now().toString(36)}${(counter++).toString(36)}`;

/** Pure function. An empty document. */
export const emptyDoc = () => ({format: FORMAT, version: VERSION, items: []});

/**
 * Pure function. Quaternion [x, y, z, w] of a yaw about +Y, then a pitch that raises the local +Z end.
 *
 * @example quatYawPitch(0, 0) // [0, 0, 0, 1]
 * @example quatYawPitch(Math.PI, 0).map(v => +v.toFixed(3)) // [0, 1, 0, 0]
 */
export function quatYawPitch(yaw, pitch = 0) {
  const [sy, cy, sp, cp] = [Math.sin(yaw / 2), Math.cos(yaw / 2), Math.sin(-pitch / 2), Math.cos(-pitch / 2)];  // Rx(-pitch) raises +Z
  return [cy * sp, sy * cp, -sy * sp, cy * cp];  // Ry(yaw) * Rx(-pitch)
}

/** Pure function. Frame posts and a beam for a pendulum or bell: statics in the dominoes-static format. */
function frameStatics(cx, cz, yaw, spread, beamY, color) {
  const [ax, az] = [Math.cos(yaw), -Math.sin(yaw)];  // the hinge axis, across the swing
  const post = side => [cx + side * ax * spread, beamY / 2, cz + side * az * spread, 0.16, beamY, 0.16, yaw, 0, color];
  return [post(-1), post(1), [cx, beamY + 0.08, cz, 0.16, 0.16, spread * 2 + 0.16, yaw + Math.PI / 2, 0, color]];
}

/**
 * Pure function. Everything the renderer and the physics need, flattened from the document.
 * Tile poses are `[x, y, z, qx, qy, qz, qw]` with y the tile CENTRE.
 *
 * @param {object} doc
 * @returns {{n: number, poses: Float32Array, body: Uint32Array, face: Uint32Array, scale: Float32Array, item: Int32Array,
 *   ranges: Object<string, number[]>, statics: object[], movers: object[], bounds: {min: number[], max: number[]}}}
 *   item[i] is the index in doc.items of tile i; ranges[id] = [first tile, count]
 */
export function compile(doc) {
  let n = 0;
  for (const item of doc.items) if (item.type === "dominoes") n += item.dominoes.length;
  const poses = new Float32Array(n * 7), body = new Uint32Array(n), face = new Uint32Array(n), scale = new Float32Array(n), owner = new Int32Array(n);
  const ranges = {}, statics = [], movers = [];
  let at = 0;
  doc.items.forEach((item, itemIndex) => {
    if (item.type === "dominoes") {
      ranges[item.id] = [at, item.dominoes.length];
      for (const [x, y, z, yaw, b, f] of item.dominoes) {
        const q = quatYawPitch(yaw);
        poses.set([x, y + item.k * DOMINO.height / 2, z, ...q], at * 7);
        [body[at], face[at], scale[at], owner[at]] = [b, f, item.k, itemIndex];
        at++;
      }
      for (const s of item.statics ?? []) statics.push({x: s[0], y: s[1], z: s[2], sx: s[3], sy: s[4], sz: s[5], q: quatYawPitch(s[6], s[7]), color: s[8], item: itemIndex});
    } else if (item.type === "ball") {
      movers.push({kind: "ball", r: item.r, color: item.color, pos: [item.x, item.y, item.z], held: true, item: itemIndex});
    } else if (item.type === "pendulum") {
      const a = item.angle * Math.PI / 180, [dx, dz] = [Math.sin(item.yaw), Math.cos(item.yaw)];
      const bob = [item.x + dx * Math.sin(a) * item.length, item.y - Math.cos(a) * item.length, item.z + dz * Math.sin(a) * item.length];
      movers.push({kind: "bob", r: item.r, color: item.color, pos: bob, pivot: [item.x, item.y, item.z], yaw: item.yaw, held: true, item: itemIndex});
      for (const s of frameStatics(item.x, item.z, item.yaw, 0.6, item.y - 0.08, item.color)) statics.push({x: s[0], y: s[1], z: s[2], sx: s[3], sy: s[4], sz: s[5], q: quatYawPitch(s[6]), color: s[8], item: itemIndex, decor: true});
    } else if (item.type === "bell") {
      const pivotY = 2.2 * item.k;
      movers.push({kind: "bell", k: item.k, color: item.color, pos: [item.x, pivotY - 0.8 * item.k, item.z], pivot: [item.x, pivotY, item.z], yaw: item.yaw, held: false, item: itemIndex});
      for (const s of frameStatics(item.x, item.z, item.yaw, 0.7 * item.k, pivotY + 0.08, 0x5b4636)) statics.push({x: s[0], y: s[1], z: s[2], sx: s[3] * item.k, sy: s[4], sz: s[5], q: quatYawPitch(s[6]), color: s[8], item: itemIndex, decor: true});
    }
  });
  return {n, poses, body, face, scale, item: owner, ranges, statics, movers, bounds: boundsOf(poses, n, statics, movers)};
}

/** Pure function. Axis-aligned bounds of tiles, statics and props. Empty scenes get a small box around the origin. */
function boundsOf(poses, n, statics, movers) {
  const min = [Infinity, 0, Infinity], max = [-Infinity, 1, -Infinity];
  const add = (x, y, z, pad) => { min[0] = Math.min(min[0], x - pad); max[0] = Math.max(max[0], x + pad); min[1] = Math.min(min[1], y - pad); max[1] = Math.max(max[1], y + pad); min[2] = Math.min(min[2], z - pad); max[2] = Math.max(max[2], z + pad); };
  for (let i = 0; i < n; i++) add(poses[i * 7], poses[i * 7 + 1], poses[i * 7 + 2], 0.5);
  for (const s of statics) add(s.x, s.y, s.z, Math.max(s.sx, s.sz) / 2);
  for (const m of movers) add(m.pos[0], m.pos[1], m.pos[2], m.r ?? 1);
  if (min[0] === Infinity) return {min: [-2, 0, -2], max: [2, 1, 2]};
  return {min, max};
}

/** Pure function. Rotates (x, z) about (cx, cz) by `angle` radians, the same sense as a yaw. */
export function rotateXZ(x, z, cx, cz, angle) {
  const [c, s, dx, dz] = [Math.cos(angle), Math.sin(angle), x - cx, z - cz];
  return [cx + dx * c + dz * s, cz - dx * s + dz * c];
}

/**
 * Pure function. A moved copy of an item. Props use x,y,z (bell: x,z).
 *
 * @example moveItem({type: "ball", x: 1, y: 2, z: 3}, 1, 0, -1) // {type: "ball", x: 2, y: 2, z: 2}
 */
export function moveItem(item, dx, dy, dz) {
  if (item.type === "dominoes") return {...item, dominoes: item.dominoes.map(t => [t[0] + dx, t[1] + dy, t[2] + dz, ...t.slice(3)]), statics: item.statics.map(s => [s[0] + dx, s[1] + dy, s[2] + dz, ...s.slice(3)])};
  return {...item, x: item.x + dx, y: item.y === undefined ? undefined : item.y + dy, z: item.z + dz};
}

/** Pure function. A copy of an item turned by `angle` radians about the vertical axis through (cx, cz). */
export function rotateItem(item, angle, cx, cz) {
  if (item.type === "dominoes") {
    const turn = (x, z) => rotateXZ(x, z, cx, cz, angle);
    return {...item,
      dominoes: item.dominoes.map(t => { const [x, z] = turn(t[0], t[2]); return [x, t[1], z, t[3] + angle, t[4], t[5]]; }),
      statics: item.statics.map(s => { const [x, z] = turn(s[0], s[2]); return [x, s[1], z, s[3], s[4], s[5], s[6] + angle, s[7], s[8]]; })};
  }
  const [x, z] = rotateXZ(item.x, item.z, cx, cz, angle);
  return {...item, x, z, yaw: (item.yaw ?? 0) + angle};
}

/** Pure function. Centre [x, z] of an item's footprint. */
export function itemCenter(item) {
  if (item.type !== "dominoes") return [item.x, item.z];
  const pts = item.dominoes.length ? item.dominoes : item.statics;
  const sum = pts.reduce((a, p) => [a[0] + p[0], a[1] + p[2]], [0, 0]);
  return [sum[0] / pts.length, sum[1] / pts.length];
}

/** Pure function. Number of tiles in an item (props count 0). */
export const tileCount = item => item.type === "dominoes" ? item.dominoes.length : 0;

/** Pure function. The document for a list of items. */
export const docOf = items => ({format: FORMAT, version: VERSION, items});

const TILE_NUMBERS = 6, STATIC_NUMBERS = 9;  // numbers per tile and per static box in the file format (see the top of this file)
const PROP_FIELDS = {ball: ["x", "y", "z", "r"], pendulum: ["x", "y", "z", "yaw", "length", "angle", "r"], bell: ["x", "z", "yaw", "k"]};

/**
 * Pure function. Throws a readable message unless item number `index` has the shape compile() needs.
 *
 * @example validateItem({type: "ball", x: 0, y: 1, z: 0, r: 0.3}, 0) // returns undefined
 * @example validateItem({type: "banana"}, 2) // throws "Item 3 has an unknown type (banana)."
 */
function validateItem(item, index) {
  const fail = what => { throw new Error(`Item ${index + 1} ${what}.`); };
  const numbers = (row, count) => Array.isArray(row) && row.length >= count && row.slice(0, count).every(Number.isFinite);
  if (!item || typeof item !== "object") fail("is not an object");
  if (typeof item.id !== "string") fail("has no id");
  if (item.type === "dominoes") {
    if (!Number.isFinite(item.k) || !Array.isArray(item.dominoes) || !Array.isArray(item.statics)) fail("is missing its tile size or a tile list");
    if (!item.dominoes.every(t => numbers(t, TILE_NUMBERS))) fail("has a tile that is not 6 numbers");
    if (!item.statics.every(s => numbers(s, STATIC_NUMBERS))) fail("has a box that is not 9 numbers");
  } else if (item.type in PROP_FIELDS) {
    if (!PROP_FIELDS[item.type].every(field => Number.isFinite(item[field]))) fail(`(${item.type}) is missing a number`);
  } else fail(`has an unknown type (${item.type})`);
}

/**
 * Pure function. Checks a parsed file is a layout the app can load; throws a message the user can read.
 *
 * @example validateDoc({format: "penguin-dominoes", version: 1, items: []}).items // []
 * @example validateDoc({format: "penguin-dominoes", version: 1, items: [null]}) // throws "Item 1 is not an object."
 */
export function validateDoc(data) {
  if (!data || data.format !== FORMAT) throw new Error("This file is not a Penguin Dominoes layout.");
  if (data.version > VERSION) throw new Error(`This layout was saved by a newer version (${data.version}).`);
  if (!Array.isArray(data.items)) throw new Error("This layout has no items.");
  data.items.forEach(validateItem);
  return data;
}

/** Undo history: a stack of immutable `items` arrays. Commands mutate the history, not the items. */
export class History {
  /** @param {object[]} initial - the first items array */
  constructor(initial) { this.stack = [initial]; this.at = 0; }
  get current() { return this.stack[this.at]; }
  get canUndo() { return this.at > 0; }
  get canRedo() { return this.at < this.stack.length - 1; }
  /** Command. Records a new state and drops any redo branch. */
  push(items) { this.stack = [...this.stack.slice(0, this.at + 1), items]; this.at++; }
  /** Command. Steps back; returns the items now current. */
  undo() { if (this.canUndo) this.at--; return this.current; }
  /** Command. Steps forward; returns the items now current. */
  redo() { if (this.canRedo) this.at++; return this.current; }
}
