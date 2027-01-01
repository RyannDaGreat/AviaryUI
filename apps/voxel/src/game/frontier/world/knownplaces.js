/**
 * KNOWN PLACES: what a villager remembers about where things are. A body that SEES a thing by the game's own sight rule (sight.js canSee: near enough, lit, nothing opaque between) remembers the place, what was
 * there and when; a person walks to the nearest known place of what it needs and searches only when it knows none; what it finds there (or does not) updates the memory (a meadow that was cut is remembered as cut).
 * Knowledge passes between people only by a real act: two bodies near each other TELL (a line in the town log); a person who was never told does not know.
 * General, not per trade: a kind of thing is named by a string and watched by a `spec`: {kind, what, blocks: [block keys]} or {kind, what, creatures: () => [{x, y, z}]}. Any errand may ask `book.of(e).nearest([kinds], feet)`.
 * No cap on how many places a person remembers. Every figure here is invented, not approved by owner.
 *
 * Glossary: place = a remembered patch of a kind of thing (one per CELL x CELL square of ground per kind); glance = one look round from where a body stands (blocks within sight, on a lattice); sighting = a place seen in a glance;
 * state = "there" (last seen to be there) or "gone" (looked for and found none); told = the place came from another person, not from the person's own eyes.
 */
import {canSee, SIGHT_RANGE} from "./sight.js";
import {OPAQUE} from "../../blocks.js";
import {forageIds} from "./forage.js";
import {TELL_SECONDS, TALK_RANGE} from "./talk.js";

/** Blocks of one side of a place's square. A place is a patch, not a block: a meadow is one place however many plants it has. Not approved by owner: 16 (one chunk). */
export const CELL = 16;
/** Blocks between the columns a glance reads (a plant a block wide is found in a meadow, not in a lone plant). A cost reason: a glance reads (2 x SIGHT_RANGE / STEP)^2 columns. Not approved by owner: 2. */
export const GLANCE_STEP = 2;
/** Sight lines sent into one square per glance before it counts as hidden this glance. A cost reason: a line reads about 100 blocks. Not approved by owner: 4. */
export const RAYS_PER_CELL = 4;
/** Game seconds between two looks round of a body. Not approved by owner: 2. */
export const GLANCE_SECONDS = 2;
/** Block rows below and above a column's ground height a plant is looked for in (plants stand on the ground). */
const ROWS_BELOW = 1, ROWS_ABOVE = 2;

/**
 * Pure function. The key of the square of ground a point is in, for a kind.
 * @param {string} kind @param {number} x @param {number} z @returns {string}
 * @example cellKey("tallgrass", 217.4, -34) // "tallgrass|13,-3"
 */
export const cellKey = (kind, x, z) => `${kind}|${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

/**
 * Pure function. The squares a glance reads, as columns on a lattice: every GLANCE_STEP blocks (absolute coordinates, so the same columns are read from the same place twice) within `radius` of a point.
 * @param {{x: number, z: number}} from @param {number} radius @param {number} [step] @returns {Array<[number, number]>} [x, z] columns
 * @example lattice({x: 0, z: 0}, 2, 2).length // 9
 */
export function lattice(from, radius, step = GLANCE_STEP) {
  const out = [];
  forEachLatticeColumn(from, radius, (x, z) => out.push([x, z]), step);
  return out;
}

/**
 * Command (calls `visit`). The columns of `lattice`, one call each in the same order, without building the list (a glance visits about 1800 of them for every body).
 * @param {{x: number, z: number}} from @param {number} radius @param {(x: number, z: number) => void} visit @param {number} [step]
 * @example const seen = []; forEachLatticeColumn({x: 0, z: 0}, 2, (x, z) => seen.push(`${x},${z}`), 2); seen.length // 5, as lattice({x: 0, z: 0}, 2, 2).length
 */
export function forEachLatticeColumn(from, radius, visit, step = GLANCE_STEP) {
  const x0 = Math.ceil((from.x - radius) / step) * step, z0 = Math.ceil((from.z - radius) / step) * step;
  for (let x = x0; x <= from.x + radius; x += step) for (let z = z0; z <= from.z + radius; z += step) if (Math.hypot(x - from.x, z - from.z) <= radius) visit(x, z);
}

/**
 * Query. The places of a kind of block a body sees from where it stands: the lattice columns within sight whose surface rows hold one of the block ids, grouped by square; a square is seen when a sight line to
 * one of its nearest hits (at most RAYS_PER_CELL tried) is clear. Reads the world through callbacks, so it runs on a test world.
 *
 * @param {object} env
 * @param {(x: number, y: number, z: number) => number} env.getBlock
 * @param {(x: number, z: number) => number} env.surfaceAt - the ground height of a column (the first air cell is one above)
 * @param {(feet, cell: number[]) => boolean} env.visible - the game's sight rule for a cell
 * @param {{x: number, y: number, z: number}} feet @param {Set<number>} ids - block ids of the kind @param {string} kind
 * @returns {Map<string, {x: number, y: number, z: number, n: number}>} sighting by square key; n = hits in the square
 * @example blockSightings({getBlock: (x, y, z) => (x === 10 && z === 0 && y === 41 ? 7 : 0), surfaceAt: () => 40, visible: () => true}, {x: 0, y: 41, z: 0}, new Set([7]), "g").get("g|0,0") // {x: 10, y: 41, z: 0, n: 1}
 */
export function blockSightings(env, feet, ids, kind) { return blockSightingsOf(env, feet, [{ids, kind}])[0]; }

const NO_HITS = Object.freeze([]);

/**
 * Query. What a lattice column holds of the kinds: for each kind, the lowest surface row (ground height - ROWS_BELOW up to + ROWS_ABOVE) that holds one of its block ids. Reads the world through callbacks.
 * @param {{getBlock: Function, surfaceAt: Function}} env - as blockSightings @param {Array<{ids: Set<number>}>} kinds
 * @returns {(x: number, z: number) => Array<{i: number, y: number}>} for a column: the index of each kind found there and its row
 * @example columnHitsOf({getBlock: (x, y, z) => (y === 41 ? 7 : 0), surfaceAt: () => 40}, [{ids: new Set([7])}, {ids: new Set([8])}])(10, 0) // [{i: 0, y: 41}]
 */
export const columnHitsOf = ({getBlock, surfaceAt}, kinds) => (x, z) => {
  const h = surfaceAt(x, z), hits = [];
  for (let y = h - ROWS_BELOW; y <= h + ROWS_ABOVE; y++) {
    const block = getBlock(x, y, z);
    for (let i = 0; i < kinds.length; i++) if (kinds[i].ids.has(block) && !hits.some(hit => hit.i === i)) hits.push({i, y});
  }
  return hits.length ? hits : NO_HITS;
};

/**
 * Command (keeps a table). Remembers what a column scan said, so each column is read once for as long as the returned function lives. Only for a span of time in which the world cannot change (one look round of all the bodies).
 * @param {(x: number, z: number) => Array} hitsOf - a column scan, as columnHitsOf gives @returns {(x: number, z: number) => Array}
 * @example let reads = 0; const memo = memoColumns((x, z) => { reads++; return []; }); memo(2, 4); memo(2, 4); reads // 1
 */
export const memoColumns = hitsOf => {
  const byX = new Map();
  return (x, z) => {
    const column = byX.get(x) ?? byX.set(x, new Map()).get(x);
    return column.get(z) ?? column.set(z, hitsOf(x, z)).get(z);
  };
};

/**
 * Query. blockSightings for several kinds in ONE pass over the lattice: each column's ground height and surface rows are read once, not once per kind (the cost of a glance: 4 wild foods read the same 1800 columns 4 times).
 * Each kind gets exactly the Map blockSightings gives it alone (same hits, same order): a column counts for a kind at the first row, from the bottom, that holds one of that kind's block ids.
 * @param {object} env - as blockSightings @param {{x: number, y: number, z: number}} feet @param {Array<{ids: Set<number>, kind: string}>} kinds
 * @param {(x: number, z: number) => Array<{i: number, y: number}>} [hitsOf] - the column scan (default: columnHitsOf; a memoColumns of it shares the reads between bodies)
 * @returns {Array<Map<string, {x: number, y: number, z: number, n: number}>>} one sighting Map per kind, in the order of `kinds`
 * @example blockSightingsOf({getBlock: (x, y, z) => (x === 10 && z === 0 && y === 41 ? 7 : 0), surfaceAt: () => 40, visible: () => true}, {x: 0, y: 41, z: 0}, [{ids: new Set([7]), kind: "g"}, {ids: new Set([8]), kind: "h"}]).map(m => m.size) // [1, 0]
 */
export function blockSightingsOf(env, feet, kinds, hitsOf = columnHitsOf(env, kinds)) {
  const {visible} = env, hits = kinds.map(() => new Map());
  forEachLatticeColumn(feet, SIGHT_RANGE, (x, z) => {
    for (const {i, y} of hitsOf(x, z)) {
      const k = cellKey(kinds[i].kind, x, z), at = hits[i].get(k) ?? [];
      at.push({x, y, z, d: Math.hypot(x - feet.x, z - feet.z)}); hits[i].set(k, at);
    }
  });
  return hits.map(kindHits => {
    const seen = new Map();
    for (const [k, at] of kindHits) {
      const hit = at.sort((p, q) => p.d - q.d).slice(0, RAYS_PER_CELL).find(c => visible(feet, [c.x, c.y, c.z]));
      if (hit) seen.set(k, {x: hit.x, y: hit.y, z: hit.z, n: at.length});
    }
    return seen;
  });
}

/**
 * Query. The places of a kind of creature a body sees: each creature (a cell [x, y, z] of its middle) the sight rule reaches, grouped by square.
 * @param {{creatures: () => Array<{x: number, y: number, z: number}>, visible: (feet, cell: number[]) => boolean}} env @param {{x: number, y: number, z: number}} feet @param {string} kind
 * @returns {Map<string, {x: number, y: number, z: number, n: number}>}
 * @example creatureSightings({creatures: () => [{x: 5, y: 40, z: 5}], visible: () => true}, {x: 0, y: 40, z: 0}, "deer").get("deer|0,0") // {x: 5, y: 40, z: 5, n: 1}
 */
export function creatureSightings({creatures, visible}, feet, kind) {
  const seen = new Map();
  for (const c of creatures()) {
    if (!visible(feet, [Math.floor(c.x), Math.floor(c.y), Math.floor(c.z)])) continue;
    const k = cellKey(kind, c.x, c.z), at = seen.get(k);
    seen.set(k, at ? {...at, n: at.n + 1} : {x: Math.floor(c.x), y: Math.floor(c.y), z: Math.floor(c.z), n: 1});
  }
  return seen;
}

/**
 * Pure function. Words for how long ago a time was.
 * @param {number} then @param {number} now - days @returns {string}
 * @example ago(3.2, 3.9) // "earlier today"   @example ago(1.5, 3.5) // "2 days ago"
 */
export const ago = (then, now) => { const d = Math.floor(now) - Math.floor(then); return d <= 0 ? "earlier today" : d === 1 ? "yesterday" : `${d} days ago`; };

/** One person's memory of places. */
export class Places {
  constructor() {
    /** @type {Map<string, {kind: string, what: string, x: number, y: number, z: number, n: number, seen: number, state: "there"|"gone", heardFrom: number|null}>} */
    this.byKey = new Map();
  }

  /**
   * Command. Remembers a place seen with one's own eyes (replaces what was known of that square).
   * @example const m = new Places(); m.see("tallgrass", "tall grass", 10, 41, 0, 5, 0.2); m.nearest(["tallgrass"], {x: 0, z: 0}).n // 5
   */
  see(kind, what, x, y, z, n, when) { this.byKey.set(cellKey(kind, x, z), {kind, what, x, y, z, n, seen: when, state: "there", heardFrom: null}); }

  /** Command. Marks a place as looked for and found none (cut, eaten, mined out) or not reachable, at a time, with the reason in words. */
  gone(place, when, why = "nothing left") { place.state = "gone"; place.seen = when; place.why = why; }

  /**
   * Query. The nearest place (flat distance) of any of the kinds that is in the given state (default: believed to be there) and is not excluded.
   * @param {string[]} kinds @param {{x: number, z: number}} from @param {Set<object>} [except] @param {"there"|"gone"} [state] @returns {object|null}
   * @example new Places().nearest(["deer"], {x: 0, z: 0}) // null
   * @example const m = new Places(); m.see("deer", "deer", 10, 41, 0, 1, 0.2); m.gone(m.nearest(["deer"], {x: 0, z: 0}), 0.3); m.nearest(["deer"], {x: 0, z: 0}, new Set(), "gone").x // 10
   */
  nearest(kinds, from, except = new Set(), state = "there") {
    let best = null, bestD = Infinity;
    for (const p of this.byKey.values()) {
      if (p.state !== state || !kinds.includes(p.kind) || except.has(p)) continue;
      const d = Math.hypot(p.x - from.x, p.z - from.z);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best;
  }

  /**
   * Query. What this memory could tell another (`other`): for each kind, the place nearest to the listener that the listener does not know or knows as older; and a place gone that the listener still thinks is there.
   * @param {Places} other @param {{x: number, z: number}} listenerAt @returns {object[]} places
   * @example const a = new Places(), b = new Places(); a.see("tallgrass", "tall grass", 10, 41, 0, 5, 0.2); a.newsFor(b, {x: 0, z: 0}).length // 1
   */
  newsFor(other, listenerAt) {
    const fresh = p => { const theirs = other.byKey.get(cellKey(p.kind, p.x, p.z)); return !theirs || theirs.seen < p.seen; }, out = [];
    const kinds = new Set([...this.byKey.values()].map(p => p.kind));
    for (const kind of kinds) {
      let best = null, bestD = Infinity;
      for (const p of this.byKey.values()) if (p.kind === kind && p.state === "there" && fresh(p)) { const d = Math.hypot(p.x - listenerAt.x, p.z - listenerAt.z); if (d < bestD) { best = p; bestD = d; } }
      if (best) out.push(best);
    }
    for (const p of this.byKey.values()) if (p.state === "gone" && other.byKey.get(cellKey(p.kind, p.x, p.z))?.state === "there" && fresh(p)) out.push(p);
    return out;
  }

  /** Command. Takes in places another person told, keeping who told. @param {object[]} places @param {number} teller - person id */
  hear(places, teller) { for (const p of places) this.byKey.set(cellKey(p.kind, p.x, p.z), {...p, heardFrom: teller}); }
}

/**
 * Pure function. Words for a place, as a person would say them.
 * @param {{what: string, x: number, z: number, n: number, seen: number}} p @param {{x: number, z: number}} from @param {number} now - days @returns {string}
 * @example saying({what: "tall grass", x: 217, z: -34, n: 40, seen: 1.2}, {x: 0, z: 0}, 2.4) // "tall grass 220 blocks away at 217,-34, seen yesterday"
 */
export const saying = (p, from, now) => `${p.what} ${Math.round(Math.hypot(p.x - from.x, p.z - from.z))} blocks away at ${p.x},${p.z}, seen ${ago(p.seen, now)}`;

/** The memories of a town's people and what they watch for. */
export class PlaceBook {
  /**
   * @param {object} env
   * @param {{getBlock: Function}} env.world @param {(x: number, z: number) => number} env.surfaceAt @param {(x: number, y: number, z: number) => number} env.lightAt - 0..1, no floor (huntwork.js lightOf)
   * @param {() => number} env.now - game days @param {(text: string, tellerEntry: object, listenerEntry: object) => void} env.say - the visible speech line of a tell
   */
  constructor(env) {
    this.env = env;
    /** @type {Array<{kind: string, what: string, ids?: Set<number>, creatures?: Function}>} */
    this.specs = [];
    /** @type {Map<number, Places>} person id -> memory */
    this.minds = new Map();
    /** Telling in progress: "teller>listener" -> game second the moment began. Pairs within talking range last call. What happened, for tests and reports: counts (near = pairs that came within range, withNews = of those, ordered, with something to tell, told) and every telling. */
    this.waiting = new Map(); this.touching = new Set(); this.stats = {near: 0, withNews: 0, told: 0}; this.log = [];
    this.sharedScan = null; // the column table of a sharingColumns span, else null
    this.visible = (feet, cell) => canSee(feet, cell, env.lightAt, (x, y, z) => OPAQUE[env.world.getBlock(x, y, z)] === 1);
  }

  /** Command. Names a kind of thing every person's eyes pick out. @param {{kind: string, what: string, blocks?: string[], creatures?: () => Array<{x: number, y: number, z: number}>}} spec */
  watch({kind, what, blocks, creatures}) { this.specs.push({kind, what, ids: blocks && forageIds(blocks), creatures}); }

  /**
   * Command (mutates the memories through `look`, and holds a column table while it runs). Runs `look`, in which any number of glances are made, with every lattice column read once for all of them: the bodies of a town stand within
   * each other's sight, so most of their lattices are the same columns. The world must not change inside `look`. The table is dropped when `look` ends, even when it throws.
   * @param {() => any} look @returns {any} what `look` returns
   * @example book.sharingColumns(() => { book.glance(1, a); book.glance(2, b); }) // the same memories as the two glances alone, the columns they both see read once
   */
  sharingColumns(look) {
    const blockSpecs = this.specs.filter(s => s.ids), env = this.blockEnv();
    this.sharedScan = memoColumns(columnHitsOf(env, blockSpecs));
    try { return look(); } finally { this.sharedScan = null; }
  }

  /** Query. The world as a glance reads it. @returns {{getBlock: Function, surfaceAt: Function, visible: Function}} */
  blockEnv() { return {getBlock: (x, y, z) => this.env.world.getBlock(x, y, z), surfaceAt: this.env.surfaceAt, visible: this.visible}; }

  /** Query. A person's memory (made empty the first time). @param {number} id @returns {Places} */
  of(id) { if (!this.minds.has(id)) this.minds.set(id, new Places()); return this.minds.get(id); }

  /**
   * Command. One look round from `feet` for a person: every watched kind seen is remembered; a place of a kind within CELL blocks of the feet that is no longer seen is marked gone.
   * @param {number} id - person id @param {{x: number, y: number, z: number}} feet @returns {number} places seen
   */
  glance(id, feet) {
    const mem = this.of(id), now = this.env.now(), env = this.blockEnv();
    let count = 0;
    const blockSpecs = this.specs.filter(s => s.ids), blockSeen = new Map(blockSightingsOf(env, feet, blockSpecs, this.sharedScan ?? undefined).map((seen, i) => [blockSpecs[i], seen])); // one lattice pass for all the block kinds
    for (const s of this.specs) {
      const seen = s.ids ? blockSeen.get(s) : creatureSightings({creatures: s.creatures, visible: this.visible}, feet, s.kind);
      for (const c of seen.values()) { mem.see(s.kind, s.what, c.x, c.y, c.z, c.n, now); count++; }
      for (const [key, p] of mem.byKey) if (p.kind === s.kind && p.state === "there" && !seen.has(key) && Math.hypot(p.x - feet.x, p.z - feet.z) <= CELL) mem.gone(p, now);
    }
    return count;
  }

  /**
   * Command. Telling is an ACT that takes a moment: two people within TALK_RANGE of each other, one of whom knows something the other lacks, must stay within range for TELL_SECONDS (talk.js) before it is told; if they
   * part first, nothing is told and a later meeting starts the moment again. Nobody is stopped or brought together by this: it only counts the meetings the bodies have by themselves. The news is put in the listener's
   * memory and one line of speech is said for each telling (both ways, a pair may tell each other).
   * @param {Array<{person: {id: number, name: string}, mob: {body: {x: number, y: number, z: number}}}>} entries - bodies out of doors that may hear
   * @param {number} t - game seconds now
   * @returns {number} tellings this call
   */
  meet(entries, t) {
    let told = 0;
    const touching = new Set(), waiting = new Set();
    for (const a of entries) for (const b of entries) {
      if (a === b || Math.hypot(a.mob.body.x - b.mob.body.x, a.mob.body.z - b.mob.body.z) > TALK_RANGE) continue;
      const pair = a.person.id < b.person.id ? `${a.person.id}~${b.person.id}` : `${b.person.id}~${a.person.id}`;
      touching.add(pair);
      if (!this.touching.has(pair) && a.person.id < b.person.id) this.stats.near++;
      const news = this.of(a.person.id).newsFor(this.of(b.person.id), b.mob.body);
      if (!news.length) continue;
      const key = `${a.person.id}>${b.person.id}`;
      waiting.add(key);
      if (!this.waiting.has(key)) this.waiting.set(key, t);
      this.stats.withNews += this.waiting.get(key) === t ? 1 : 0;
      if (t - this.waiting.get(key) < TELL_SECONDS) continue;
      this.of(b.person.id).hear(news, a.person.id); told++; this.stats.told++; waiting.delete(key); this.waiting.delete(key);
      this.log.push({t, teller: a.person.id, listener: b.person.id, kinds: news.map(p => p.kind), at: {x: b.mob.body.x, z: b.mob.body.z}});
      this.env.say(`${a.person.name} tells ${b.person.name} where there is ${news.map(p => (p.state === "gone" ? `no more ${p.what} at ${p.x},${p.z}` : saying(p, b.mob.body, this.env.now()))).join("; ")}`, a, b);
    }
    for (const key of [...this.waiting.keys()]) if (!waiting.has(key)) this.waiting.delete(key); // they parted before the moment was up
    this.touching = touching;
    return told;
  }
}
