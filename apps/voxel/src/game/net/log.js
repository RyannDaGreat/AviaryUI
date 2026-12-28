/**
 * The change log of the shared online world. Every block change is one record per cell: the block id, a Lamport clock and the
 * author. The newest record for a cell wins ("last writer wins"); two records with the same clock are ordered by author, so every
 * browser that sees the same records ends with the same world, whatever order they came in. There is no server and nothing is
 * checked: whoever sends a record is believed.
 *
 * Old changes need no compaction because a cell keeps only its newest record, so the log is as big as the number of changed cells.
 * Each column has a 32-bit hash (the sum of its cell hashes), so two browsers compare whole worlds by exchanging (column, hash)
 * pairs and send each other only the columns that differ.
 *
 * Crate contents are records of the same kind, one per crate.
 */

/** Wrap-around of the 32-bit column hashes. */
const HASH_MOD = 2 ** 32;

/**
 * Pure function. Whether record a (clock, author) beats record b: the larger clock wins, the larger author breaks a tie.
 *
 * @param {{clock: number, author: string}} a
 * @param {{clock: number, author: string}} b
 * @returns {boolean}
 *
 * @example isNewer({clock: 5, author: "a"}, {clock: 4, author: "z"}) // true
 * @example isNewer({clock: 5, author: "a"}, {clock: 5, author: "b"}) // false
 * @example isNewer({clock: 5, author: "a"}, {clock: 5, author: "a"}) // false (the same record)
 */
export const isNewer = (a, b) => a.clock !== b.clock ? a.clock > b.clock : a.author > b.author;

/**
 * Pure function. A 32-bit hash of a string (FNV-1a).
 *
 * @param {string} text
 * @returns {number} unsigned 32-bit
 *
 * @example textHash("") // 2166136261
 * @example textHash("a") === textHash("b") // false
 */
export function textHash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Pure function. The hash of one cell record. Summed over a column it does not depend on the order the cells were written in.
 *
 * @param {number} index - cell index in the column
 * @param {{id: number, clock: number, author: string}} cell
 * @returns {number} unsigned 32-bit
 *
 * @example cellHash(5, {id: 3, clock: 7, author: "a"}) === cellHash(5, {id: 3, clock: 7, author: "a"}) // true
 * @example cellHash(5, {id: 3, clock: 7, author: "a"}) === cellHash(5, {id: 4, clock: 7, author: "a"}) // false
 */
export function cellHash(index, cell) {
  let h = Math.imul(index ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ cell.id, 0xc2b2ae35);
  h = Math.imul(h ^ cell.clock, 0x27d4eb2f);
  h = Math.imul(h ^ textHash(cell.author), 0x165667b1);
  return (h ^ (h >>> 15)) >>> 0;
}

export class ChangeLog {
  /**
   * @param {{author: string, clock?: number}} options - author: this browser's lasting id; clock: the highest clock seen so far
   */
  constructor({author, clock = 0}) {
    this.author = author; this.clock = clock;
    /** @type {Map<number, Map<number, {id: number, clock: number, author: string}>>} column key -> cell index -> newest record */
    this.columns = new Map();
    /** @type {Map<number, number>} column key -> hash */
    this.hashes = new Map();
    /** @type {Map<string, {slots: Array, clock: number, author: string}>} crate name ("x,y,z") -> newest contents */
    this.crates = new Map();
    this.dirty = new Set(); this.dirtyCrates = new Set();
  }

  /**
   * Command. Writes a record for one cell if it beats the one held (or none is held), and moves the clock forward.
   *
   * @param {number} key - column key
   * @param {number} index - cell index
   * @param {number} id - block id
   * @param {number} clock
   * @param {string} author
   * @returns {boolean} whether the record was taken
   */
  merge(key, index, id, clock, author) {
    this.clock = Math.max(this.clock, clock);
    let column = this.columns.get(key);
    if (!column) { column = new Map(); this.columns.set(key, column); }
    const old = column.get(index), cell = {id, clock, author};
    if (old && !isNewer(cell, old)) return false;
    column.set(index, cell);
    this.hashes.set(key, ((this.hashes.get(key) ?? 0) - (old ? cellHash(index, old) : 0) + cellHash(index, cell) + HASH_MOD) % HASH_MOD);
    this.dirty.add(key);
    return true;
  }

  /**
   * Command. Records a change made here: the clock goes up by one and the record carries this author.
   *
   * @returns {{key: number, index: number, id: number, clock: number, author: string}} the record to send
   */
  local(key, index, id) {
    const clock = ++this.clock;
    this.merge(key, index, id, clock, this.author);
    return {key, index, id, clock, author: this.author};
  }

  /**
   * Command. Merges a column sent as a flat list [index, id, clock, author, index, id, clock, author, ...].
   *
   * @param {number} key
   * @param {Array<number|string>} flat
   * @returns {Array<[number, number]>} [index, id] of the cells that were taken
   */
  mergeFlat(key, flat) {
    if (!Array.isArray(flat) || flat.length % 4) throw new Error(`bad column message for column ${key}`);
    const taken = [];
    for (let i = 0; i < flat.length; i += 4) if (this.merge(key, flat[i], flat[i + 1], flat[i + 2], flat[i + 3])) taken.push([flat[i], flat[i + 1]]);
    return taken;
  }

  /**
   * Query. A column as a flat list [index, id, clock, author, ...].
   *
   * @example (() => { const l = new ChangeLog({author: "a"}); l.merge(1, 5, 3, 1, "a"); return l.flat(1); })() // [5, 3, 1, "a"]
   */
  flat(key) {
    const out = [];
    for (const [index, c] of this.columns.get(key) ?? []) out.push(index, c.id, c.clock, c.author);
    return out;
  }

  /**
   * Query. (column key, hash) pairs of the columns that pass `filter`.
   *
   * @param {(key: number) => boolean} [filter]
   * @returns {Array<[number, number]>}
   */
  summary(filter = () => true) { return [...this.hashes].filter(([key]) => filter(key)); }

  /**
   * Query. The columns here (passing `filter`) that the other side lacks or holds in another state: the ones to send.
   *
   * @param {Array<[number, number]>} theirs - their summary
   * @param {(key: number) => boolean} [filter]
   * @returns {number[]} column keys
   *
   * @example (() => { const a = new ChangeLog({author: "a"}), b = new ChangeLog({author: "b"}); a.merge(1, 0, 5, 1, "a"); a.merge(2, 0, 5, 1, "a"); b.merge(2, 0, 5, 1, "a"); return a.differing(b.summary()); })() // [1]
   */
  differing(theirs, filter = () => true) {
    const their = new Map(theirs);
    return [...this.hashes].filter(([key, hash]) => filter(key) && their.get(key) !== hash).map(([key]) => key);
  }

  /** Command. Sets the contents of a crate here: a new record with the next clock. Returns it. */
  localCrate(name, slots) {
    const clock = ++this.clock, record = {slots, clock, author: this.author};
    this.crates.set(name, record); this.dirtyCrates.add(name);
    return {name, ...record};
  }

  /**
   * Command. Takes a crate record if it beats the one held.
   *
   * @returns {boolean} whether it was taken
   */
  mergeCrate(name, slots, clock, author) {
    this.clock = Math.max(this.clock, clock);
    const old = this.crates.get(name), record = {slots, clock, author};
    if (old && !isNewer(record, old)) return false;
    this.crates.set(name, record); this.dirtyCrates.add(name);
    return true;
  }

  /** Query. [name, clock, author] of every crate, for the summary. */
  crateSummary() { return [...this.crates].map(([name, c]) => [name, c.clock, c.author]); }

  /** Query. The crates here that are newer than the other side's, or that it lacks: the names to send. */
  crateDiffering(theirs) {
    const their = new Map(theirs.map(([name, clock, author]) => [name, {clock, author}]));
    return [...this.crates].filter(([name, c]) => !their.has(name) || isNewer(c, their.get(name))).map(([name]) => name);
  }

  /**
   * Query. The edits as the game keeps them (column key -> cell index -> block id), for starting a world.
   *
   * @returns {Map<number, Map<number, number>>}
   */
  toEdits() {
    return new Map([...this.columns].map(([key, column]) => [key, new Map([...column].map(([index, c]) => [index, c.id]))]));
  }

  /** Query. The crates as the game keeps them: [name, slots] pairs. */
  toContainers() { return [...this.crates].map(([name, c]) => [name, c.slots]); }

  /** Query. How many cells are changed in the whole world. */
  get cellCount() { let n = 0; for (const column of this.columns.values()) n += column.size; return n; }
}
