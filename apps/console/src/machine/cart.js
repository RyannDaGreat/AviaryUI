// Cart model and the cart text format (README.md "Cart text format"). No DOM: runs in the browser and in Node.
import {
  SHEET_W, SHEET_H, TILE_COUNT, MAP_W, MAP_H, SFX_COUNT, SFX_STEPS, INSTRUMENT_COUNT, PATTERN_COUNT, PATTERN_ROWS,
  CHANNELS, SONG_COUNT, noteName, parseNoteName, NOTE_EMPTY,
} from "./spec.js";

export const CART_MAGIC = "FLOE8 1";
const DEFAULT_SFX_SPEED = 12;  // ticks per step: a lively default (10 steps per second at 120 ticks/s)
const DEFAULT_BPM = 120;

/** Pure function. An empty SFX step (silent). @returns {{pitch:number, wave:number, vol:number, fx:number}} @example emptyStep().vol // 0 */
export const emptyStep = () => ({pitch: 24, wave: 0, vol: 0, fx: 0});
/** Pure function. An empty SFX slot. @returns {object} @example emptySfx().steps.length // 32 */
export const emptySfx = () => ({speed: DEFAULT_SFX_SPEED, loopStart: 0, loopEnd: 0, steps: Array.from({length: SFX_STEPS}, emptyStep)});
/** Pure function. A default instrument (a plain square with a short envelope). @example defaultInstrument(3).name // "inst 3" */
export const defaultInstrument = id => ({name: `inst ${id}`, wave: 0, attack: 0, decay: 4, sustain: 10, release: 4, volume: 12, vibrato: 0, vibratoSpeed: 0, sweep: 0});
/** Pure function. An empty tracker cell. @example emptyCell().note // 0 */
export const emptyCell = () => ({note: NOTE_EMPTY, inst: -1, vol: -1, fx: "", param: 0});
/** Pure function. An empty pattern. @example emptyPattern().rows.length // 32 */
export const emptyPattern = () => ({rows: Array.from({length: PATTERN_ROWS}, () => Array.from({length: CHANNELS}, emptyCell))});
/** Pure function. An empty song. @example emptySong(0).bpm // 120 */
export const emptySong = id => ({name: `song ${id}`, bpm: DEFAULT_BPM, order: [], loop: 0});

/**
 * Pure function. A new empty cart.
 *
 * @returns {object} cart: {meta, code, gfx: Uint8Array(128*128), flags: Uint8Array(256), map: Uint8Array(128*64),
 *   sfx[64], instruments[16], patterns[64], songs[8]}
 *
 * @example newCart().gfx.length // 16384
 */
export function newCart() {
  return {
    meta: {title: "untitled", author: "", description: ""},
    code: "function init()\nend\n\nfunction update()\nend\n\nfunction draw()\n  cls(1)\n  text(\"hello, floe-8\", 52, 56, 7)\nend\n",
    gfx: new Uint8Array(SHEET_W * SHEET_H),
    flags: new Uint8Array(TILE_COUNT),
    map: new Uint8Array(MAP_W * MAP_H),
    sfx: Array.from({length: SFX_COUNT}, emptySfx),
    instruments: Array.from({length: INSTRUMENT_COUNT}, (_, id) => defaultInstrument(id)),
    patterns: Array.from({length: PATTERN_COUNT}, emptyPattern),
    songs: Array.from({length: SONG_COUNT}, (_, id) => emptySong(id)),
  };
}

/**
 * Pure function. Deep copy of a cart (typed arrays copied).
 *
 * @param {object} cart
 * @returns {object}
 *
 * @example cloneCart(newCart()).gfx !== newCart().gfx // true
 */
export function cloneCart(cart) {
  return {
    meta: {...cart.meta}, code: cart.code, gfx: cart.gfx.slice(), flags: cart.flags.slice(), map: cart.map.slice(),
    sfx: structuredClone(cart.sfx), instruments: structuredClone(cart.instruments), patterns: structuredClone(cart.patterns), songs: structuredClone(cart.songs),
  };
}

const hex = (value, digits) => value.toString(16).padStart(digits, "0");
const isEmptySfx = sfx => sfx.steps.every(step => step.vol === 0);
const isEmptyPattern = pattern => pattern.rows.every(row => row.every(cell => cell.note === NOTE_EMPTY && cell.inst < 0 && cell.vol < 0 && !cell.fx));

/**
 * Pure function. One tracker cell as text "NNN II V FPP".
 *
 * @param {{note:number, inst:number, vol:number, fx:string, param:number}} cell
 * @returns {string}
 *
 * @example cellText({note: 37, inst: 0, vol: 15, fx: "", param: 0}) // "C-4 00 F ..."
 * @example cellText({note: 0, inst: -1, vol: -1, fx: "V", param: 0x24}) // "... .. . V24"
 */
export function cellText(cell) {
  const inst = cell.inst < 0 ? ".." : hex(cell.inst, 2).toUpperCase();
  const vol = cell.vol < 0 ? "." : hex(cell.vol, 1).toUpperCase();
  const fx = cell.fx ? cell.fx + hex(cell.param, 2).toUpperCase() : "...";
  return `${noteName(cell.note)} ${inst} ${vol} ${fx}`;
}

/**
 * Pure function. Parses "NNN II V FPP" (inverse of cellText).
 *
 * @param {string} text
 * @returns {{note:number, inst:number, vol:number, fx:string, param:number}}
 *
 * @example parseCell("E-5 03 . V24") // {note: 53, inst: 3, vol: -1, fx: "V", param: 36}
 */
export function parseCell(text) {
  const [note, inst, vol, fx] = text.trim().split(/\s+/);
  if (fx === undefined) throw new Error(`Bad tracker cell "${text}"`);
  return {
    note: parseNoteName(note),
    inst: inst === ".." ? -1 : parseInt(inst, 16),
    vol: vol === "." ? -1 : parseInt(vol, 16),
    fx: fx === "..." ? "" : fx[0].toUpperCase(),
    param: fx === "..." ? 0 : parseInt(fx.slice(1), 16),
  };
}

/**
 * Pure function. Serialises a cart to cart text (README "Cart text format"). Empty trailing data is left out.
 *
 * @param {object} cart
 * @returns {string}
 *
 * @example serializeCart(newCart()).startsWith("FLOE8 1\n@@ meta\n") // true
 */
export function serializeCart(cart) {
  const out = [CART_MAGIC, "@@ meta", JSON.stringify(cart.meta), "@@ code", cart.code.replace(/\n$/, "")];
  const rows = (data, width, digits) => {
    const lines = [];
    for (let y = 0; y < data.length / width; y++) lines.push(Array.from(data.subarray(y * width, (y + 1) * width), value => hex(value, digits)).join("").replace(new RegExp(`(?:${"0".repeat(digits)})+$`), ""));  // drop only whole empty cells: a cell like 0x20 keeps its 0
    while (lines.length && !lines.at(-1)) lines.pop();
    return lines;
  };
  out.push("@@ gfx", ...rows(cart.gfx, SHEET_W, 1));
  const flags = Array.from(cart.flags, value => hex(value, 2));
  while (flags.length && flags.at(-1) === "00") flags.pop();
  out.push("@@ flags");
  for (let i = 0; i < flags.length; i += 32) out.push(flags.slice(i, i + 32).join(" "));
  out.push("@@ map", ...rows(cart.map, MAP_W, 2));
  out.push("@@ sfx");
  cart.sfx.forEach((sfx, id) => {
    if (isEmptySfx(sfx)) return;
    const steps = sfx.steps.map(step => hex(step.pitch, 2) + hex(step.wave, 1) + hex(step.vol, 1) + hex(step.fx, 1)).join(" ");
    out.push(`${id} ${sfx.speed} ${sfx.loopStart} ${sfx.loopEnd} ${steps}`);
  });
  out.push("@@ inst");
  cart.instruments.forEach((inst, id) => out.push(JSON.stringify({id, ...inst})));
  cart.patterns.forEach((pattern, id) => {
    if (isEmptyPattern(pattern)) return;
    out.push(`@@ pattern ${id}`, ...pattern.rows.map(row => row.map(cellText).join(" | ")));
  });
  out.push("@@ song");
  cart.songs.forEach((song, id) => { if (song.order.length) out.push(JSON.stringify({id, ...song})); });
  return out.join("\n") + "\n";
}

/**
 * Pure function. Parses cart text into a cart. Throws an Error naming the line on bad input.
 *
 * @param {string} text
 * @returns {object} cart (see newCart)
 *
 * @example parseCart(serializeCart(newCart())).meta.title // "untitled"
 */
export function parseCart(text) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  if (lines[0].trim() !== CART_MAGIC) throw new Error(`Not a FLOE-8 cart: the first line must be "${CART_MAGIC}"`);
  const cart = newCart();
  cart.code = "";
  const sections = [];
  lines.slice(1).forEach((line, index) => {
    const header = /^@@ (\w+)(?: (\d+))?\s*$/.exec(line);
    if (header) sections.push({name: header[1], id: header[2] === undefined ? null : Number(header[2]), start: index + 2, lines: []});
    else if (sections.length) sections.at(-1).lines.push(line);
    else if (line.trim()) throw new Error(`Line 2: expected a "@@ section" header`);
  });
  const fillRows = (target, width, digits, rowLines, name) => rowLines.forEach((line, y) => {
    line = line.trim();
    if (y >= target.length / width) { if (line) throw new Error(`${name}: more than ${target.length / width} rows`); return; }
    for (let x = 0; x < Math.min(width, Math.floor(line.length / digits)); x++) {
      const value = parseInt(line.slice(x * digits, x * digits + digits), 16);
      if (Number.isNaN(value)) throw new Error(`${name} row ${y}: bad hex "${line.slice(x * digits, x * digits + digits)}"`);
      target[y * width + x] = value;
    }
  });
  for (const section of sections) {
    const body = section.lines;
    const where = `Section "@@ ${section.name}" (line ${section.start})`;
    if (section.name === "meta") cart.meta = {...cart.meta, ...JSON.parse(body.join("\n") || "{}")};
    else if (section.name === "code") cart.code = body.join("\n").replace(/\n*$/, "\n");
    else if (section.name === "gfx") fillRows(cart.gfx, SHEET_W, 1, body, where);
    else if (section.name === "map") fillRows(cart.map, MAP_W, 2, body, where);
    else if (section.name === "flags") body.join(" ").trim().split(/\s+/).filter(Boolean).forEach((value, i) => { cart.flags[i] = parseInt(value, 16); });
    else if (section.name === "sfx") body.filter(line => line.trim()).forEach(line => {
      const [id, speed, loopStart, loopEnd, ...steps] = line.trim().split(/\s+/);
      if (steps.length !== SFX_STEPS) throw new Error(`${where}: SFX ${id} needs ${SFX_STEPS} steps, has ${steps.length}`);
      cart.sfx[Number(id)] = {speed: Number(speed), loopStart: Number(loopStart), loopEnd: Number(loopEnd), steps: steps.map(step => ({
        pitch: parseInt(step.slice(0, 2), 16), wave: parseInt(step[2], 16), vol: parseInt(step[3], 16), fx: parseInt(step[4], 16),
      }))};
    });
    else if (section.name === "inst") body.filter(line => line.trim()).forEach(line => {
      const {id, ...inst} = JSON.parse(line);
      cart.instruments[id] = {...defaultInstrument(id), ...inst};
    });
    else if (section.name === "pattern") {
      const rows = body.filter(line => line.trim());
      if (rows.length !== PATTERN_ROWS) throw new Error(`${where}: needs ${PATTERN_ROWS} rows, has ${rows.length}`);
      cart.patterns[section.id] = {rows: rows.map(line => {
        const cells = line.split("|");
        if (cells.length !== CHANNELS) throw new Error(`${where}: each row needs ${CHANNELS} cells: "${line}"`);
        return cells.map(parseCell);
      })};
    }
    else if (section.name === "song") body.filter(line => line.trim()).forEach(line => {
      const {id, ...song} = JSON.parse(line);
      cart.songs[id] = {...emptySong(id), ...song};
    });
    else throw new Error(`${where}: unknown section`);
  }
  return cart;
}
