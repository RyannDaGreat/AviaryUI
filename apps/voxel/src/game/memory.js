/**
 * Memory of the typed arrays the game holds, and the scratch arrays of the workers.
 *
 * A browser tab has a limit on the memory of its ArrayBuffers (a typed array's storage). When an allocation does not fit, the engine throws
 * "RangeError: Array buffer allocation failed" in whichever thread asked, which is not always the thread that holds the memory. The
 * mesh workers asked for new arrays on every job and every section (a job made two builders of five arrays for each of its ten sections,
 * and light made two more) and let the garbage collector give them back later, so a busy worker sat on far more than it used. `Scratch`
 * keeps one set of arrays per thread and reuses it from job to job (the mesh builders do the same, mesher.js, and go back to a small size after a huge section). Allocation failures are named
 * (`AllocationError`: what was asked and how many bytes) so a report says which job failed instead of a bare RangeError.
 */

/** Bytes per MiB. */
const MIB = 2 ** 20;

/**
 * Message texts browsers use for a typed array they cannot allocate: Chrome and Firefox "Array buffer allocation failed" (Chrome also
 * "Invalid typed array length: N" for a length past its limit), Firefox "allocation size overflow", Safari "Out of memory".
 */
const ALLOCATION_FAILURE = /array buffer allocation failed|invalid typed array length|allocation size overflow|out of memory/i;

/**
 * Pure function. Whether an error is a browser refusing to allocate a typed array.
 *
 * @param {unknown} err
 * @returns {boolean}
 *
 * @example isAllocationFailure(new RangeError("Array buffer allocation failed")) // true
 * @example isAllocationFailure(new RangeError("Invalid array length")) // false (a plain array, not a typed one)
 * @example isAllocationFailure(new TypeError("Array buffer allocation failed")) // false (only RangeError)
 */
export const isAllocationFailure = err => (err instanceof RangeError || err instanceof AllocationError) && ALLOCATION_FAILURE.test(err.message);

/** A typed array the browser would not allocate: says what it was for and how big. */
export class AllocationError extends RangeError {
  /**
   * @param {string} what - plain words for the array ("light queue")
   * @param {number} bytes - size asked for
   * @param {Error} cause - the RangeError the browser threw
   */
  constructor(what, bytes, cause) {
    super(`Array buffer allocation failed: ${what}, ${formatBytes(bytes)} (${cause.message})`, {cause});
    this.name = "AllocationError"; this.what = what; this.bytes = bytes;
  }
}

/**
 * Pure function. Bytes as text with a unit.
 *
 * @param {number} bytes
 * @returns {string}
 *
 * @example formatBytes(512) // "512 B"
 * @example formatBytes(1536) // "1.5 KiB"
 * @example formatBytes(5 * 2 ** 20) // "5.0 MiB"
 * @example formatBytes(3 * 2 ** 30) // "3.00 GiB"
 */
export function formatBytes(bytes) {
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < MIB) return `${(bytes / 1024).toFixed(1)} KiB`;
  if (bytes < 1024 * MIB) return `${(bytes / MIB).toFixed(1)} MiB`;
  return `${(bytes / 1024 / MIB).toFixed(2)} GiB`;
}

/**
 * Command (allocates). A new zeroed typed array, naming what it is for when the browser refuses.
 *
 * @param {Function} Type - a typed array class
 * @param {number} length - elements
 * @param {string} what - plain words for the array, for the error
 * @returns {ArrayBufferView}
 * @throws {AllocationError} when the allocation fails
 */
export function allocate(Type, length, what) {
  try { return new Type(length); }
  catch (err) {
    if (isAllocationFailure(err)) throw new AllocationError(what, length * Type.BYTES_PER_ELEMENT, err);
    throw err;
  }
}

/**
 * Pure function. The bytes of a flat group of typed arrays (arrays or null), each buffer counted once.
 *
 * @param {Iterable<ArrayBufferView|null|undefined>} arrays
 * @returns {number}
 *
 * @example arraysBytes([new Uint16Array(8), null, new Float32Array(2)]) // 24
 * @example const a = new Uint8Array(10); arraysBytes([a, a.subarray(2)]) // 10 (one buffer)
 */
export function arraysBytes(arrays) {
  const seen = new Set();
  let n = 0;
  for (const a of arrays) if (a && !seen.has(a.buffer)) { seen.add(a.buffer); n += a.buffer.byteLength; }
  return n;
}

/**
 * Pure function. The typed arrays of mesh layers ({pos, uvw, lt, ed, idx}, null where a section has none).
 *
 * @param {Iterable<{op: object|null, bl: object|null}>} sections
 * @returns {ArrayBufferView[]}
 *
 * @example layerArrays([{op: {pos: 1, uvw: 2, lt: 3, ed: 4, idx: 5}, bl: null}]) // [1, 2, 3, 4, 5]
 */
export function layerArrays(sections) {
  const out = [];
  for (const s of sections) for (const layer of [s.op, s.bl]) if (layer) out.push(layer.pos, layer.uvw, layer.lt, layer.ed, layer.idx);
  return out;
}

/**
 * Scratch arrays of one thread: one named array per use, grown when a job needs more and reused by every later job. `get` hands out an
 * exact-length view, so callers can still bound loops by `.length`. `release` gives everything back (after an allocation failure).
 */
export class Scratch {
  constructor() {
    /** @type {Map<string, ArrayBufferView>} the held arrays by name (the whole array, not the view that was handed out) */
    this.slots = new Map();
    /** Highest total bytes held at once since the start. */
    this.peak = 0;
    /** Arrays allocated and arrays reused, for the readout and the tests. */
    this.made = 0; this.reused = 0;
  }

  /**
   * Command (allocates when the slot is too small). An array of `length` elements of `Type` for the slot `name`. Its old contents stay
   * (the caller writes what it reads), except when the array had to grow: then it is new and zeroed.
   *
   * @param {string} name - slot, for example "light queue"
   * @param {Function} Type - a typed array class
   * @param {number} length - elements needed
   * @param {{zero?: boolean}} [options] - zero: clear it before it is handed out
   * @returns {ArrayBufferView} a view of exactly `length` elements
   * @throws {AllocationError}
   */
  get(name, Type, length, {zero = false} = {}) {
    let held = this.slots.get(name);
    if (!held || held.constructor !== Type || held.length < length) {
      this.slots.delete(name); // let the old one go first: growing must not need both at once
      held = allocate(Type, length, name);
      this.slots.set(name, held);
      this.made++;
      this.peak = Math.max(this.peak, this.bytes());
      return held;
    }
    this.reused++;
    const view = held.length === length ? held : held.subarray(0, length);
    if (zero) view.fill(0);
    return view;
  }

  /** Query. Bytes held. */
  bytes() { let n = 0; for (const a of this.slots.values()) n += a.byteLength; return n; }

  /** Command. Gives back everything (after an allocation failure, to make room for a retry). @returns {number} bytes given back */
  release() { const n = this.bytes(); this.slots.clear(); return n; }
}

/**
 * Pure function. The capacity a growing array moves to: double until it holds `need`.
 *
 * @param {number} cap - current capacity (at least 1)
 * @param {number} need - elements wanted
 * @returns {number}
 *
 * @example grownCapacity(2048, 2049) // 4096
 * @example grownCapacity(2048, 9000) // 16384
 * @example grownCapacity(2048, 100) // 2048
 */
export function grownCapacity(cap, need) {
  let c = cap;
  while (c < need) c *= 2;
  return c;
}

/**
 * Pure function. Whether a growing array that has been emptied should go back to its starting size: it holds more than `keep` elements
 * (one big section must not keep its room for the whole session; two builders of 32768 vertices are about 2.6 MiB a worker).
 *
 * @param {number} cap - capacity now
 * @param {number} keep - the largest capacity kept between uses
 * @returns {boolean}
 *
 * @example shouldShrink(65536, 32768) // true
 * @example shouldShrink(32768, 32768) // false
 */
export const shouldShrink = (cap, keep) => cap > keep;

/**
 * Pure function. The lines of the debug readout for a memory report (Game.memoryReport).
 *
 * @param {{columns: number, blocks: number, light: number, layers: number, sites: number, world: {held: number, queued: number, count: number}, assembly: {held: number, queued: number, count: number}, far: number, heap: number|null}} m - bytes
 * @returns {string}
 *
 * @example memoryLines({columns: 1225, blocks: 217e6, light: 114e6, layers: 75e6, sites: 0, world: {held: 20e6, queued: 1e6, count: 10}, assembly: {held: 2e6, queued: 0, count: 2}, far: 30e6, heap: 99e6})
 * // "memory 387.2 MiB of arrays on 1225 columns: blocks 206.9 MiB, light 108.7 MiB, mesh copies 71.5 MiB\nworkers hold 21.0 MiB (10 world, 2 assembly), 976.6 KiB on the way; far land 28.6 MiB; JS heap 94.4 MiB"
 */
export function memoryLines(m) {
  const arrays = m.blocks + m.light + m.layers + m.sites;
  const head = `memory ${formatBytes(arrays)} of arrays on ${m.columns} columns: blocks ${formatBytes(m.blocks)}, light ${formatBytes(m.light)}, mesh copies ${formatBytes(m.layers)}`;
  const heap = m.heap === null ? "" : `; JS heap ${formatBytes(m.heap)}`;
  const tail = `workers hold ${formatBytes(m.world.held + m.assembly.held)} (${m.world.count} world, ${m.assembly.count} assembly), ${formatBytes(m.world.queued + m.assembly.queued)} on the way; far land ${formatBytes(m.far)}${heap}`;
  return `${head}\n${tail}`;
}

/**
 * Pure function. What a worker's job report says in words, for the player and the console.
 *
 * @param {{type: string, cx?: number, cz?: number, what?: string, bytes?: number, label?: string}} fail - the worker's "oom" message
 * @returns {string}
 *
 * @example oomText({type: "mesh", cx: 3, cz: -4, what: "light queue", bytes: 5 * 2 ** 20, label: "world mesh worker"}) // "Out of memory in the world mesh worker (mesh job for column 3, -4 asked for 5.0 MiB of light queue): lower the view distance in Settings."
 */
export function oomText({type, cx, cz, what, bytes, label = "mesh worker"}) {
  const job = `${type} job${cx === undefined ? "" : ` for column ${cx}, ${cz}`}`;
  return `Out of memory in the ${label} (${job} asked for ${formatBytes(bytes ?? 0)} of ${what ?? "arrays"}): lower the view distance in Settings.`;
}

/** The scratch arrays of this thread (a worker, or the page in tests). */
export const scratch = new Scratch();
