/**
 * The Wanderer's Notebook: what a player has learned about the Backrooms, kept as data. It logs every level reached and every exit seen or
 * taken, and turns that into the notebook's pages: a map (the levels reached, a line for each exit taken, and a stub for each exit of a reached
 * level that is not yet taken, marked "seen" or "not found yet"), and for each level the margin notes of the notebook's first owner about the
 * exits not yet taken. Saved with the Field Guide (sundries/fieldguide.js). No blocks, no DOM: the Journal page, the runtime and the tests read it.
 */
import {HOME, HOME_TITLE, LEVEL_INFO, LEVEL_IDS, EXITS, MAP_AT, exitsOf, exitByKey} from "./levels.js";

/** State of an exit in the notebook: not known, seen (the player came near it), or taken (the player went through it). */
export const UNKNOWN = "unknown", SEEN = "seen", TAKEN = "taken";

export class Notebook {
  /** @param {{levels?: Array<[string, {day: number, visits: number}]>, exits?: Array<[string, {state: string, day: number}]>, given?: boolean}|null} [saved] */
  constructor(saved) {
    this.levels = new Map(saved?.levels ?? []); // level id -> the day it was first reached, and how often it was entered
    this.exits = new Map(saved?.exits ?? []); // exit key -> {state: SEEN | TAKEN, day}
    this.reels = saved?.reels ?? 0; // the most Survey Reels the pack ever held (liminal/survey/)
    this.wayOut = saved?.wayOut ?? null; // the day the Way Out door was opened, or null
    this.given = saved?.given ?? false; // the notebook item was put in the pack once (watch.js): a player who threw it away is not given another
    for (const [key] of this.exits) if (!exitByKey(key)) throw new Error(`notebook: saved exit "${key}" is not in the catalogue`);
  }

  /** Command. Logs that a level was entered. Returns true the first time. @param {string} id @param {number} day */
  reach(id, day) {
    if (!LEVEL_INFO[id]) throw new Error(`notebook: no level "${id}"`);
    const seen = this.levels.get(id);
    this.levels.set(id, {day: seen?.day ?? day, visits: (seen?.visits ?? 0) + 1});
    return !seen;
  }

  /** Command. Logs that an exit came into view. Returns true when that is news (the exit was not known before). */
  see(key, day) {
    if (!exitByKey(key)) throw new Error(`notebook: no exit "${key}"`);
    if (this.exits.has(key)) return false;
    this.exits.set(key, {state: SEEN, day});
    return true;
  }

  /** Command. Logs that an exit was taken. Returns true when it was not taken before. */
  take(key, day) {
    if (!exitByKey(key)) throw new Error(`notebook: no exit "${key}"`);
    const was = this.exits.get(key);
    if (was?.state === TAKEN) return false;
    this.exits.set(key, {state: TAKEN, day: was?.day ?? day});
    return true;
  }

  /** Command. Logs how many Survey Reels the pack holds now; the notebook keeps the most. Returns true when that is a new most. */
  holdReels(n) {
    if (n <= this.reels) return false;
    this.reels = n;
    return true;
  }

  /** Command. Logs the day the Way Out door was opened. Returns true the first time. */
  openWayOut(day) {
    if (this.wayOut !== null) return false;
    this.wayOut = day;
    return true;
  }

  /** Query. The state of an exit: UNKNOWN, SEEN or TAKEN. */
  stateOf(key) { return this.exits.get(key)?.state ?? UNKNOWN; }

  /** Query. Saved form. */
  toJSON() { return {levels: [...this.levels], exits: [...this.exits], given: this.given, reels: this.reels, wayOut: this.wayOut}; }
}

/**
 * Pure function. The map page of a notebook.
 *
 * Nodes: the world outside once a way to it was taken (or the player began there), and every level reached. Links: one per pair of nodes joined
 * by a taken exit (`taken` counts the exits taken between them, `total` all the exits there are between them). Stubs: one per exit of a reached
 * level that is not yet taken, pointing away from its level, `seen` when it has come into view.
 *
 * @param {Notebook} nb
 * @returns {{nodes: {id: string, x: number, y: number, title: string, number: number|null}[], links: {a: string, b: string, taken: number, total: number}[], stubs: {from: string, key: string, seen: boolean, angle: number}[]}}
 * @example const nb = new Notebook(); nb.reach("yellowrooms", 0); mapOf(nb).stubs.length // 5 (its five exits, none taken)
 * @example const nb = new Notebook(); nb.reach("yellowrooms", 0); nb.take("yellowrooms>chasm:fire", 0); nb.reach("chasm", 0); mapOf(nb).links // [{a: "yellowrooms", b: "chasm", taken: 1, total: 3}]
 */
export function mapOf(nb) {
  const reached = new Set(nb.levels.keys()), taken = [...nb.exits].filter(([, v]) => v.state === TAKEN).map(([k]) => exitByKey(k));
  const outside = taken.some(e => e.to === HOME || e.from === HOME);
  const ids = [...(outside ? [HOME] : []), ...LEVEL_IDS.filter(id => reached.has(id))];
  const nodes = ids.map(id => ({id, ...MAP_AT[id], title: id === HOME ? HOME_TITLE : LEVEL_INFO[id].title, number: id === HOME ? null : LEVEL_INFO[id].number}));
  const pairs = new Map();
  for (const e of EXITS) {
    const [a, b] = [e.from, e.to].sort(), k = `${a}|${b}`, p = pairs.get(k) ?? {a, b, taken: 0, total: 0};
    p.total++; if (nb.stateOf(e.key) === TAKEN) p.taken++;
    pairs.set(k, p);
  }
  const links = [...pairs.values()].filter(p => p.taken > 0 && ids.includes(p.a) && ids.includes(p.b));
  const stubs = [];
  for (const id of ids) {
    const open = exitsOf(id).filter(e => nb.stateOf(e.key) !== TAKEN);
    open.forEach((e, i) => stubs.push({from: id, key: e.key, seen: nb.stateOf(e.key) === SEEN, angle: stubAngle(id, i, open.length)}));
  }
  return {nodes, links, stubs};
}

/**
 * Pure function. The direction (radians, 0 = right, positive = down) a stub leaves its node: spread round the half of the page the node's
 * links do not face, so stubs do not lie over the lines between nodes. Node-agnostic and simple: the stubs fan out below-left or above-right by the node's side of the page.
 *
 * @param {string} id - node id
 * @param {number} i - index of the stub among the node's stubs
 * @param {number} n - how many stubs the node has
 * @returns {number}
 * @example stubAngle("yellowrooms", 0, 1) === stubAngle("yellowrooms", 0, 1) // true
 */
export function stubAngle(id, i, n) {
  const at = MAP_AT[id], away = Math.atan2(at.y - 50, at.x - 50); // away from the middle of the page
  const spread = Math.min(Math.PI * 0.9, 0.5 * n);
  return n === 1 ? away : away - spread / 2 + spread * i / (n - 1);
}

/**
 * Pure function. The page of one level in the notebook: its title, number and feel, the exits taken (by name, with where they led), and
 * the margin notes for the exits not yet taken (the first owner's hints), each tagged `seen` or not.
 *
 * @param {Notebook} nb
 * @param {string} id - level id
 * @returns {{title: string, kicker: string, feel: string, day: number, visits: number, taken: {name: string, to: string}[], notes: {text: string, seen: boolean}[]}|null} null for a level not yet reached
 * @example const nb = new Notebook(); nb.reach("chasm", 3); pageOf(nb, "chasm").notes.length // 2 (both exits still to take)
 * @example pageOf(new Notebook(), "chasm") // null
 */
export function pageOf(nb, id) {
  const here = nb.levels.get(id);
  if (!here) return null;
  const info = LEVEL_INFO[id], exits = exitsOf(id), title = to => to === HOME ? HOME_TITLE : LEVEL_INFO[to].title;
  return {
    title: info.title, kicker: `Backrooms: Level ${info.number}`, feel: info.feel, day: here.day, visits: here.visits,
    taken: exits.filter(e => nb.stateOf(e.key) === TAKEN).map(e => ({name: e.name, to: title(e.to)})),
    notes: exits.filter(e => nb.stateOf(e.key) !== TAKEN).map(e => ({text: e.hint, seen: nb.stateOf(e.key) === SEEN})),
  };
}

/**
 * Pure function. How much of the Backrooms the notebook covers: levels reached and exits taken, with the totals.
 *
 * @param {Notebook} nb
 * @returns {{levels: number, levelsTotal: number, exits: number, exitsTotal: number}}
 * @example summaryOf(new Notebook()) // {levels: 0, levelsTotal: 5, exits: 0, exitsTotal: 16}
 */
export function summaryOf(nb) {
  return {levels: nb.levels.size, levelsTotal: LEVEL_IDS.length, exits: [...nb.exits.values()].filter(v => v.state === TAKEN).length, exitsTotal: EXITS.length};
}
