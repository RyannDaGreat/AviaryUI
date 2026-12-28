// Pure helpers for the tracker: cell fields as text, hex digit entry, blocks of cells (copy, paste, clear, transpose),
// row insert/delete in one channel, muting channels for playback, and song length. A pattern's `rows` is an array of
// 32 rows, each an array of 4 cells {note, inst, vol, fx, param} (cart.js); helpers return new arrays.
import {noteName, NOTE_EMPTY, NOTE_OFF, NOTE_MAX, PATTERN_ROWS, ROWS_PER_BEAT} from "../../machine/spec.js";
import {emptyCell} from "../../machine/cart.js";

/** Cursor fields of a cell: note, instrument high/low digit, volume, effect letter, parameter high/low digit. */
export const FIELDS = ["note", "instHi", "instLo", "vol", "fx", "paramHi", "paramLo"];
export const FIELD_COUNT = FIELDS.length;

/**
 * Pure function. A cell's fields as display text (empty parts as dots, like the cart text).
 *
 * @param {{note:number, inst:number, vol:number, fx:string, param:number}} cell
 * @returns {{note:string, inst:string, vol:string, fx:string, param:string}}
 *
 * @example cellFields({note: 37, inst: 2, vol: -1, fx: "V", param: 0x24}) // {note: "C-4", inst: "02", vol: ".", fx: "V", param: "24"}
 */
export function cellFields(cell) {
  const hex = (value, digits) => value.toString(16).toUpperCase().padStart(digits, "0");
  return {
    note: noteName(cell.note),
    inst: cell.inst < 0 ? ".." : hex(cell.inst, 2),
    vol: cell.vol < 0 ? "." : hex(cell.vol, 1),
    fx: cell.fx || ".",
    param: cell.fx ? hex(cell.param, 2) : "..",
  };
}

/**
 * Pure function. A two-digit hex value with one digit replaced.
 *
 * @param {number} value - 0..255, or < 0 for empty (counts as 0)
 * @param {number} digit - 0..15
 * @param {boolean} high - replace the high digit (else the low one)
 * @returns {number}
 *
 * @example setDigit(0x2A, 5, true) // 0x5A
 * @example setDigit(-1, 3, false) // 3
 */
export function setDigit(value, digit, high) {
  const base = Math.max(0, value);
  return high ? (digit << 4) | (base & 15) : (base & 0xF0) | digit;
}

/**
 * Pure function. A cell after typing a hex digit into one of its number fields (the effect letter field takes letters,
 * not digits, so it is not handled here).
 *
 * @param {object} cell
 * @param {string} field - "instHi" | "instLo" | "vol" | "paramHi" | "paramLo"
 * @param {number} digit - 0..15
 * @param {number} instrumentCount - instruments in the machine (the high digit cannot pass it)
 * @returns {object} new cell
 *
 * @example typeDigit({note: 0, inst: -1, vol: -1, fx: "", param: 0}, "vol", 12, 16).vol // 12
 * @example typeDigit({note: 0, inst: 3, vol: -1, fx: "", param: 0}, "instLo", 1, 16).inst // 1
 */
export function typeDigit(cell, field, digit, instrumentCount) {
  if (field === "vol") return {...cell, vol: digit};
  if (field === "instHi" || field === "instLo") return {...cell, inst: Math.min(instrumentCount - 1, setDigit(cell.inst, digit, field === "instHi"))};
  if (field === "paramHi" || field === "paramLo") return {...cell, param: setDigit(cell.param, digit, field === "paramHi")};
  throw new Error(`typeDigit: field "${field}" takes no digit`);
}

/**
 * Pure function. A cell with one field group cleared: the note (with its instrument), the instrument, the volume, or
 * the effect (with its parameter).
 *
 * @param {object} cell
 * @param {string} field - one of FIELDS
 * @returns {object} new cell
 *
 * @example clearField({note: 37, inst: 2, vol: 9, fx: "V", param: 1}, "note") // {note: 0, inst: -1, vol: 9, fx: "V", param: 1}
 * @example clearField({note: 37, inst: 2, vol: 9, fx: "V", param: 1}, "paramLo") // {note: 37, inst: 2, vol: 9, fx: "", param: 0}
 */
export function clearField(cell, field) {
  if (field === "note") return {...cell, note: NOTE_EMPTY, inst: -1};
  if (field === "instHi" || field === "instLo") return {...cell, inst: -1};
  if (field === "vol") return {...cell, vol: -1};
  return {...cell, fx: "", param: 0};
}

/**
 * Pure function. The box between two cursor positions, corners in any order.
 *
 * @param {{row:number, channel:number}} a
 * @param {{row:number, channel:number}} b
 * @returns {{row:number, channel:number, rows:number, channels:number}}
 *
 * @example boxBetween({row: 5, channel: 2}, {row: 1, channel: 0}) // {row: 1, channel: 0, rows: 5, channels: 3}
 */
export function boxBetween(a, b) {
  return {row: Math.min(a.row, b.row), channel: Math.min(a.channel, b.channel), rows: Math.abs(a.row - b.row) + 1, channels: Math.abs(a.channel - b.channel) + 1};
}

/**
 * Pure function. Is a cell inside a box?
 *
 * @param {{row:number, channel:number, rows:number, channels:number}|null} box
 * @param {number} row
 * @param {number} channel
 * @returns {boolean}
 *
 * @example inCellBox({row: 1, channel: 0, rows: 2, channels: 1}, 2, 0) // true
 * @example inCellBox(null, 0, 0) // false
 */
export function inCellBox(box, row, channel) {
  return Boolean(box) && row >= box.row && row < box.row + box.rows && channel >= box.channel && channel < box.channel + box.channels;
}

/**
 * Pure function. Copies the cells of a box.
 *
 * @param {object[][]} rows - pattern rows
 * @param {{row:number, channel:number, rows:number, channels:number}} box
 * @returns {object[][]} box.rows x box.channels cells (copies)
 *
 * @example readCells([[{note: 1}, {note: 2}], [{note: 3}, {note: 4}]], {row: 1, channel: 1, rows: 1, channels: 1}) // [[{note: 4}]]
 */
export function readCells(rows, box) {
  return rows.slice(box.row, box.row + box.rows).map(row => row.slice(box.channel, box.channel + box.channels).map(cell => ({...cell})));
}

/**
 * Pure function. Rows with a block of cells written at a corner; the part past the pattern's edges is dropped.
 *
 * @param {object[][]} rows
 * @param {number} row
 * @param {number} channel
 * @param {object[][]} block
 * @returns {object[][]} new rows
 *
 * @example writeCells([[{note: 1}, {note: 2}]], 0, 1, [[{note: 9}, {note: 8}]]) // [[{note: 1}, {note: 9}]]
 */
export function writeCells(rows, row, channel, block) {
  return rows.map((cells, r) => cells.map((cell, c) => block[r - row]?.[c - channel] ? {...block[r - row][c - channel]} : cell));
}

/**
 * Pure function. Rows with every cell of a box changed by `change`.
 *
 * @param {object[][]} rows
 * @param {{row:number, channel:number, rows:number, channels:number}} box
 * @param {(cell: object) => object} change - pure
 * @returns {object[][]} new rows
 *
 * @example mapCells([[{note: 1}]], {row: 0, channel: 0, rows: 1, channels: 1}, cell => ({...cell, note: 5}))[0][0].note // 5
 */
export function mapCells(rows, box, change) {
  return rows.map((cells, r) => cells.map((cell, c) => inCellBox(box, r, c) ? change(cell) : cell));
}

/**
 * Pure function. A cell moved by some semitones; empty cells and note-offs stay, notes stay in C1..B8.
 *
 * @param {object} cell
 * @param {number} semitones
 * @returns {object}
 *
 * @example transposeCell({note: 37}, 12).note // 49
 * @example transposeCell({note: 95}, 12).note // 96
 * @example transposeCell({note: 97}, 1).note // 97
 */
export function transposeCell(cell, semitones) {
  if (cell.note === NOTE_EMPTY || cell.note === NOTE_OFF) return cell;
  return {...cell, note: Math.max(1, Math.min(NOTE_MAX, cell.note + semitones))};
}

/**
 * Pure function. Rows with one channel shifted from a row: `insert` pushes the cells down (an empty cell at `row`, the
 * last row's cell falls off), otherwise the cell at `row` is deleted and the cells below move up (an empty cell enters
 * at the bottom).
 *
 * @param {object[][]} rows
 * @param {number} channel
 * @param {number} row
 * @param {boolean} insert
 * @returns {object[][]} new rows
 *
 * @example shiftChannel([[{note: 1}], [{note: 2}]], 0, 0, true)[1][0].note // 1
 * @example shiftChannel([[{note: 1}], [{note: 2}]], 0, 0, false)[0][0].note // 2
 */
export function shiftChannel(rows, channel, row, insert) {
  const column = rows.map(cells => cells[channel]);
  const next = insert ? [...column.slice(0, row), emptyCell(), ...column.slice(row, -1)] : [...column.slice(0, row), ...column.slice(row + 1), emptyCell()];
  return rows.map((cells, r) => cells.map((cell, c) => c === channel ? next[r] : cell));
}

/**
 * Pure function. Patterns with the muted channels silenced, for playback (tempo effects stay, so timing is unchanged).
 *
 * @param {{rows: object[][]}[]} patterns
 * @param {boolean[]} muted - per channel
 * @returns {{rows: object[][]}[]}
 *
 * @example mutePatterns([{rows: [[{note: 5, inst: 0, vol: -1, fx: "T", param: 90}]]}], [true])[0].rows[0][0] // {note: 0, inst: -1, vol: -1, fx: "T", param: 90}
 */
export function mutePatterns(patterns, muted) {
  const silence = cell => cell.fx === "T" ? {...emptyCell(), fx: "T", param: cell.param} : emptyCell();
  return patterns.map(pattern => ({rows: pattern.rows.map(cells => cells.map((cell, c) => muted[c] ? silence(cell) : cell))}));
}

/**
 * Pure function. Which channels sound: with any solo, only the soloed ones; else all but the muted ones.
 *
 * @param {boolean[]} mute
 * @param {boolean[]} solo
 * @returns {boolean[]} muted per channel
 *
 * @example mutedChannels([false, true, false, false], [false, false, false, false]) // [false, true, false, false]
 * @example mutedChannels([false, false, false, false], [false, false, true, false]) // [true, true, false, true]
 */
export function mutedChannels(mute, solo) {
  return solo.some(Boolean) ? solo.map(on => !on) : mute.slice();
}

/**
 * Pure function. Length of one pass through a song's order list, in seconds (tempo effects ignored).
 *
 * @param {{bpm:number, order:number[]}} song
 * @returns {number}
 *
 * @example songSeconds({bpm: 120, order: [0, 1]}) // 8
 */
export function songSeconds(song) {
  return song.order.length * PATTERN_ROWS / (song.bpm * ROWS_PER_BEAT / 60);
}

/**
 * Pure function. Seconds as m:ss.
 *
 * @param {number} seconds
 * @returns {string}
 *
 * @example clock(96) // "1:36"
 */
export function clock(seconds) {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * Pure function. Is a pattern empty (every cell empty)?
 *
 * @param {{rows: object[][]}} pattern
 * @returns {boolean}
 *
 * @example patternIsEmpty({rows: [[{note: 0, inst: -1, vol: -1, fx: ""}]]}) // true
 */
export function patternIsEmpty(pattern) {
  return pattern.rows.every(cells => cells.every(cell => cell.note === NOTE_EMPTY && cell.inst < 0 && cell.vol < 0 && !cell.fx));
}

