/**
 * Pure helpers of the signal system: strength levels and beams, delay lines, the comparator rule, slot lists of containers, the line of blocks a
 * piston moves, the cells a sensor looks along, and note pitch. Nothing here reads the world or the game; the parts (parts.js) and the runtime
 * (runtime.js) pass in what they know.
 */
import {requireFinite} from "../finite.js";
import {BIN_COUNT, LANTERN_BIN} from "../light/constants.js";
import {LEVELS, LEVEL_MLM, NOTE_BASE_STEP, NOTE_NAMES, NOTE_STEPS} from "./constants.js";

/**
 * Pure function. The beam bins that carry a signal strength: every colour bin holds the same share of a lantern's bin.
 *
 * @param {number} level - strength 0..15
 * @returns {Int32Array} BIN_COUNT milli-lumen values
 *
 * @example levelBins(15) // [3000, 3000, 3000, 3000, 3000, 3000]
 * @example levelBins(0) // [0, 0, 0, 0, 0, 0]
 * @example Array.from(levelBins(5)) // [1000, 1000, 1000, 1000, 1000, 1000]
 */
export function levelBins(level) {
  return Int32Array.from({length: BIN_COUNT}, () => Math.round(LANTERN_BIN * Math.max(0, Math.min(LEVELS, level)) / LEVELS));
}

/**
 * Pure function. The strength step a beam of this power is worth (0 below one step).
 *
 * @param {number} mlm - milli-lumens that arrived
 * @returns {number} 0..15
 *
 * @example levelOfPower(18000) // 15
 * @example levelOfPower(5000) // 4
 * @example levelOfPower(300) // 0
 * @example levelOfPower(99999) // 15
 */
export const levelOfPower = mlm => Math.max(0, Math.min(LEVELS, Math.floor(mlm / LEVEL_MLM)));

/**
 * Near-pure function (changes the queue it is given). One step of a delay line: pushes the input and gives what entered `delay` steps ago.
 * Until the line is full it gives 0.
 *
 * @param {number[]} queue - past inputs, oldest first
 * @param {number} input - this tick's input
 * @param {number} delay - steps (the length of the line)
 * @returns {number} the delayed value
 *
 * @example (() => { const q = []; return [1, 0, 0, 0].map(v => delayStep(q, v, 2)); })() // [0, 0, 1, 0]
 * @example (() => { const q = []; return [1, 1, 0, 0, 0].map(v => delayStep(q, v, 1)); })() // [0, 1, 1, 0, 0]
 */
export function delayStep(queue, input, delay) {
  queue.push(input);
  while (queue.length > delay + 1) queue.shift();
  return queue.length > delay ? queue[0] : 0;
}

/**
 * Pure function. What a reader (comparator) sends: the strength it reads behind it, set against the strength arriving beside it.
 * Mode 0 passes the reading, mode 1 passes it only when it is at least the side strength, mode 2 subtracts the side strength.
 *
 * @param {number} mode - 0 read, 1 compare, 2 subtract
 * @param {number} back - strength read from the container behind (0..15)
 * @param {number} side - strength of the light arriving (0..15)
 * @returns {number} 0..15
 *
 * @example comparatorOut(0, 9, 12) // 9
 * @example comparatorOut(1, 9, 12) // 0
 * @example comparatorOut(1, 12, 9) // 12
 * @example comparatorOut(2, 12, 9) // 3
 */
export function comparatorOut(mode, back, side) {
  if (mode === 1) return back >= side ? back : 0;
  if (mode === 2) return Math.max(0, back - side);
  return back;
}

/**
 * Pure function. How full a container is as a strength 0..15: 0 when empty, else 1 plus the filled share of the slots scaled to 14. Each stack
 * counts by how much of its stack limit it holds.
 *
 * @param {Array<{id: number, n: number}|null>} slots
 * @param {(id: number) => number} stackOf - stack limit of an item id
 * @returns {number} 0..15
 *
 * @example fillLevel([null, null, null], () => 64) // 0
 * @example fillLevel([{id: 1, n: 64}, {id: 1, n: 64}], () => 64) // 15
 * @example fillLevel([{id: 1, n: 32}, null, null, null], () => 64) // 2
 */
export function fillLevel(slots, stackOf) {
  let share = 0, any = false;
  for (const s of slots) if (s) { any = true; share += s.n / stackOf(s.id); }
  return any ? Math.min(LEVELS, 1 + Math.floor((LEVELS - 1) * share / slots.length)) : 0;
}

/**
 * Near-pure function (changes `slots`). Puts items into a slot list, merging into stacks of the same item first and then using empty slots.
 *
 * @param {Array<{id: number, n: number}|null>} slots
 * @param {number} id - item id
 * @param {number} n - how many
 * @param {number} limit - stack limit of the item
 * @returns {number} how many did not fit
 *
 * @example (() => { const s = [{id: 1, n: 60}, null]; const left = insertSlots(s, 1, 10, 64); return [left, s[0].n, s[1].n]; })() // [0, 64, 6]
 * @example insertSlots([{id: 2, n: 1}], 1, 3, 64) // 3
 */
export function insertSlots(slots, id, n, limit) {
  for (let i = 0; i < slots.length && n > 0; i++) {
    const s = slots[i];
    if (s && s.id === id && s.n < limit) { const put = Math.min(limit - s.n, n); s.n += put; n -= put; }
  }
  for (let i = 0; i < slots.length && n > 0; i++) {
    if (!slots[i]) { const put = Math.min(limit, n); slots[i] = {id, n: put}; n -= put; }
  }
  return n;
}

/**
 * Near-pure function (changes `slots`). Takes one item from the first filled slot.
 *
 * @param {Array<{id: number, n: number}|null>} slots
 * @returns {number|null} the item id, or null when empty
 *
 * @example (() => { const s = [null, {id: 7, n: 2}]; return [takeOneSlot(s), s[1].n]; })() // [7, 1]
 * @example takeOneSlot([null, null]) // null
 */
export function takeOneSlot(slots) {
  const i = slots.findIndex(s => s && s.n > 0);
  if (i < 0) return null;
  const id = slots[i].id;
  if (--slots[i].n <= 0) slots[i] = null;
  return id;
}

/**
 * Pure function. The line of blocks a piston pushes: starting at `first`, every cell that holds a movable block, until a free cell ends the
 * line (the piston can push) or an immovable block ends it (it cannot).
 *
 * @param {(x: number, y: number, z: number) => string} kindAt - "free" (air, plants), "movable", or "fixed" (cannot move, or the edge of the world)
 * @param {number[]} first - [x, y, z] of the first cell in front of the piston
 * @param {number[]} step - [dx, dy, dz] direction of the push
 * @returns {{cells: number[][], ok: boolean}} cells of the blocks to move (nearest first); ok when there is a free cell behind them
 *
 * @example planPush((x) => (x < 3 ? "movable" : "free"), [0, 5, 0], [1, 0, 0]) // {cells: [[0, 5, 0], [1, 5, 0], [2, 5, 0]], ok: true}
 * @example planPush(() => "free", [0, 5, 0], [1, 0, 0]) // {cells: [], ok: true}
 * @example planPush((x) => (x === 2 ? "fixed" : "movable"), [0, 5, 0], [1, 0, 0]).ok // false
 */
export function planPush(kindAt, first, step) {
  requireFinite("planPush", ...first, ...step);
  if (step.every(s => s === 0)) throw new RangeError("planPush: the push step is zero, the line of cells would never end");
  const cells = [];
  let [x, y, z] = first;
  for (;;) {
    const kind = kindAt(x, y, z);
    if (kind === "free") return {cells, ok: true};
    if (kind === "fixed") return {cells, ok: false};
    cells.push([x, y, z]);
    x += step[0]; y += step[1]; z += step[2];
  }
}

/**
 * Pure function. The cells a straight sensor line covers: from the cell next to the sensor outward until a blocking cell or `range` cells.
 *
 * @param {(x: number, y: number, z: number) => boolean} blocked - whether a cell stops the line
 * @param {number[]} origin - [x, y, z] of the sensor
 * @param {number[]} step - [dx, dy, dz]
 * @param {number} range - most cells
 * @returns {number[][]} the open cells in order
 *
 * @example lineCells((x) => x >= 3, [0, 0, 0], [1, 0, 0], 10) // [[1, 0, 0], [2, 0, 0]]
 * @example lineCells(() => false, [0, 0, 0], [0, 0, -1], 3) // [[0, 0, -1], [0, 0, -2], [0, 0, -3]]
 */
export function lineCells(blocked, origin, step, range) {
  const out = [];
  let [x, y, z] = origin;
  for (let i = 0; i < range; i++) {
    x += step[0]; y += step[1]; z += step[2];
    if (blocked(x, y, z)) break;
    out.push([x, y, z]);
  }
  return out;
}

/**
 * Pure function. Whether a body (bottom centre x, y, z, width w, height h) is inside the box of cell (cx, cy, cz) and `reach` tall above its floor:
 * a plate under a body counts it, a sensor line across a body counts it.
 *
 * @param {{x: number, y: number, z: number, w: number, h: number}} body
 * @param {number[]} cell - [cx, cy, cz]
 * @param {number} [reach] - height of the box above the cell's floor, in blocks
 * @returns {boolean}
 *
 * @example bodyInCell({x: 3.5, y: 10, z: 4.5, w: 0.6, h: 1.8}, [3, 10, 4]) // true
 * @example bodyInCell({x: 3.5, y: 12, z: 4.5, w: 0.6, h: 1.8}, [3, 10, 4]) // false
 * @example bodyInCell({x: 4.4, y: 10, z: 4.5, w: 0.6, h: 1.8}, [3, 10, 4]) // false (the body's edge at 4.1 is outside the cell)
 */
export function bodyInCell(body, cell, reach = 1) {
  const half = body.w / 2;
  return body.x + half > cell[0] && body.x - half < cell[0] + 1 && body.z + half > cell[2] && body.z - half < cell[2] + 1
    && body.y + body.h > cell[1] && body.y < cell[1] + reach;
}

/**
 * Pure function. Semitone setting of a note block as a name with its octave: setting 0 is F sharp 3, 12 is F sharp 4, 24 is F sharp 5.
 *
 * @example noteName(0) // "F#3"
 * @example noteName(12) // "F#4"
 * @example noteName(6) // "C4"
 * @example noteName(24) // "F#5"
 */
export function noteName(step) {
  const octave = 3 + Math.floor(step / 12);
  const letter = NOTE_NAMES[step % 12];
  // the octave number rises at C, not at F sharp: steps 6..11 (C..F) belong to the next octave number
  return `${letter}${octave + (step % 12 >= 6 ? 1 : 0)}`;
}

/**
 * Pure function. Pitch multiplier of a note setting relative to the instrument's base pitch (setting 12).
 *
 * @example notePitch(12) // 1
 * @example notePitch(24) // 2
 * @example notePitch(0) // 0.5
 */
export const notePitch = step => 2 ** ((Math.max(0, Math.min(NOTE_STEPS - 1, step)) - NOTE_BASE_STEP) / 12);

/**
 * Pure function. The note step (0..24) of a note block's stored setting `b`, which counts semitones from the instrument's base pitch (-12..12).
 *
 * @example noteStepOf(0) // 12
 * @example noteStepOf(-12) // 0
 */
export const noteStepOf = b => NOTE_BASE_STEP + b;

/**
 * Pure function. The setting after one more semitone (or one fewer when `back`), wrapping at both ends of the 25 notes.
 *
 * @example nextNote(0) // 1
 * @example nextNote(12) // -12
 * @example nextNote(-12, true) // 12
 */
export const nextNote = (b, back = false) => ((b + NOTE_BASE_STEP + (back ? NOTE_STEPS - 1 : 1)) % NOTE_STEPS) - NOTE_BASE_STEP;
