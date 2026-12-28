/**
 * Treasure maps. A Treasure Map is made at a Cartography Table (the `maps` station) and is blank until you read it: the first right click
 * draws an X on land some way off (a spot chosen from the seed, where you stand and how many maps this world has drawn) and writes the spot into
 * the map (its `dur` field, packed like a map scrap's). The X shows on the Treasure Map itself (hold it, hold right click: the same paper as the Wayfarer's Map, with the X and an
 * arrow at the edge when the X is off the paper) and on the Wayfarer's Map. The chest is NOT in the world until you come near:
 * within BURY_RANGE blocks of the X, `Treasure.update` buries a Vault Chest a few blocks under the ground there, with loot filled in. You dig
 * down, and when the chest is open to the air (or broken) the find is counted, a chime plays and a burst of gold shows. Nothing here runs
 * per frame: one check every PERIOD seconds, over the few maps in this world.
 *
 * Read underground (below DEEP_Y), a blank map points into a cave nook instead (deep/biomes/nooks.js): the X is the floor of the nook at a standing spot, the chest is set there when you come
 * near (not buried: the cave is the hiding place), and the find is counted when you walk up to it. A map of this kind keeps its height (`y`) and a `deep` flag in the save.
 *
 * Owner of the map and its marks is `finds/index.js` (it calls `use`, `marks`, `update`, `toJSON`). Saved with the finds: {list: [[id, x, z, y, state]]}.
 */
import {blocks, ID} from "../blocks.js";
import {SEA} from "../constants.js";
import {hash3, rand01, seedToInt} from "../noise.js";
import {lootFor} from "../loot.js";
import {packTarget, unpackTarget, compassName} from "./registry.js";
import {structuresIn} from "../structures.js";
import {allows, worldIdOf} from "../universe/profiles.js";
import {NOOKS} from "../deep/biomes/nooks.js";
import {findBiomeSpot} from "../deep/places.js";

/** How far from where you read the map the X is drawn (blocks): least and most. Far enough to be a walk, near enough to lie on the printed map (it shows 256 blocks each way). */
export const SPOT_DISTANCE = [110, 240];
/** The X must be at least this high above the sea (so it is dry land) and stand clear of every structure by this many blocks. */
export const MIN_ABOVE_SEA = 2, CLEAR_OF_STRUCTURES = 8;
/** Candidate spots tried before the map says there is no land to chart (a city or a mountain landmark rules out most spots round it: 24 tries failed in one such place). */
export const SPOT_TRIES = 64;
/** The chest lies this many blocks under the ground. */
export const DEPTH = 3;
/** The chest is buried when you are within this many blocks of the X (columns must be loaded there); the next check for an X that does not fit looks this far around it. */
export const BURY_RANGE = 48, SPREAD = 6;
/** Seconds between checks. */
const PERIOD = 0.5;
/** A buried chest is watched while you are within this many blocks. */
const WATCH_RANGE = 64;
/** Horizontal distance (blocks) at which the map says "dig here". */
const HERE = 2;
/** Gold of the burst when a chest comes up: [count, speed, size, life, gravity]. */
const GOLD_RGB = [1, 0.82, 0.25], GOLD_BURST = [28, 2.4, 0.1, 1, 1.5];
/** The six neighbours of a cell. */
const AROUND = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** A blank map read below this height points into a nook. The chest is set within DEEP_SPREAD blocks of the X (nearest first) on a floor, DEEP_LOOK cells up and down from its height; it is found when you stand within DEEP_FOUND blocks of it. */
export const DEEP_Y = 0, DEEP_SPREAD = 3, DEEP_LOOK = [0, 1, -1, 2, -2], DEEP_FOUND = 2.5;
/** Heights within this many blocks of the reader count as "at about your height" in the words of an underground map. */
export const LEVEL_BAND = 3;
/** The states of a map's treasure: X drawn, chest in the ground, chest dug up. */
export const STATES = ["drawn", "buried", "found"];

/**
 * Pure function. Chooses the spot an X is drawn at: candidates on a ring around (x, z), by hash of the seed, the reader's place and the map's number, and the
 * first one `ok` accepts. The same inputs always give the same spot.
 *
 * @param {number|string} seed
 * @param {number} x @param {number} z - where the map is read
 * @param {number} n - how many maps this world has drawn (so two maps read at one place differ)
 * @param {function(number, number): boolean} ok - whether a spot is good (dry land, clear of structures)
 * @returns {{x: number, z: number}|null} null when no candidate is good
 *
 * @example treasureSpot("penguin", 0, 0, 0, () => true).x === treasureSpot("penguin", 0, 0, 0, () => true).x // true
 * @example Math.hypot(...Object.values(treasureSpot("penguin", 0, 0, 3, () => true))) >= SPOT_DISTANCE[0] - 1 // true
 * @example treasureSpot("penguin", 0, 0, 0, () => false) // null
 */
export function treasureSpot(seed, x, z, n, ok) {
  const s = seedToInt(seed), [near, far] = SPOT_DISTANCE;
  for (let i = 0; i < SPOT_TRIES; i++) {
    const angle = rand01(hash3(s, Math.round(x), Math.round(z), n * 131 + i * 2)) * 2 * Math.PI;
    const dist = near + rand01(hash3(s, Math.round(x), Math.round(z), n * 131 + i * 2 + 1)) * (far - near);
    const cx = Math.round(x + Math.cos(angle) * dist), cz = Math.round(z + Math.sin(angle) * dist);
    if (ok(cx, cz)) return {x: cx, z: cz};
  }
  return null;
}

/**
 * Pure function. Chooses the nook an underground map points at, and a standing spot in it: the nooks in an order that starts at a hashed place of the list (by the seed, the reader's place and
 * the map's number), and the first one `find` has a spot for.
 *
 * @param {number|string} seed @param {number} x @param {number} z - where the map is read @param {number} n - how many maps this world has drawn
 * @param {{id: string}[]} nooks @param {function({id: string}): ({x: number, y: number, z: number}|null)} find - a standing spot in a nook (deep/places.js findBiomeSpot), or null
 * @returns {{x: number, y: number, z: number, nook: string}|null} the spot (x and z whole numbers: the cell), null when no nook has one
 *
 * @example nookSpot("penguin", 0, 0, 0, [{id: "a"}, {id: "b"}], nook => ({x: 4.5, y: -80, z: 7.5})).y // -80
 * @example nookSpot("penguin", 0, 0, 0, [{id: "a"}], () => null) // null
 * @example nookSpot("penguin", 0, 0, 0, [{id: "a"}, {id: "b"}], nook => nook.id === "b" ? {x: 1.5, y: -9, z: 2.5} : null).nook // "b"
 */
export function nookSpot(seed, x, z, n, nooks, find) {
  const start = Math.floor(rand01(hash3(seedToInt(seed), Math.round(x), Math.round(z), n * 131 + 7)) * nooks.length);
  for (let i = 0; i < nooks.length; i++) {
    const nook = nooks[(start + i) % nooks.length], at = find(nook);
    if (at) return {x: Math.floor(at.x), y: at.y, z: Math.floor(at.z), nook: nook.id};
  }
  return null;
}

/**
 * Pure function. Where a chest can lie under the ground at one column: the y of the chest, or null. The ground is the top cell `top` and the
 * `depth` cells under it; every cell of those and every neighbour of the chest must be solid and not liquid, so the chest is walled in all round.
 *
 * @param {function(number): boolean} solidAt - whether the cell at height y (in this column) is solid ground
 * @param {function(number, number): boolean} sideSolid - whether a cell next to the column, at (side index 0..3, y), is solid ground
 * @param {number} top - y of the highest ground block
 * @param {number} depth - blocks between the surface and the chest (the chest is at top - depth)
 * @returns {number|null}
 *
 * @example burialY(y => y <= 40, () => true, 40, 3) // 37
 * @example burialY(y => y <= 40 && y !== 38, () => true, 40, 3) // null (a hollow between the chest and the surface)
 * @example burialY(y => y <= 40, (side, y) => y !== 37, 40, 3) // null (the chest would have air at its side)
 */
export function burialY(solidAt, sideSolid, top, depth) {
  const y = top - depth;
  for (let k = y - 1; k <= top; k++) if (!solidAt(k)) return null;
  for (let side = 0; side < 4; side++) if (!sideSolid(side, y)) return null;
  return y;
}

/**
 * Pure function. Cells (dx, dz) of the square ring at each distance 0..radius, nearest first: the place to try next when an X does not fit.
 *
 * @example offsetsWithin(1) // [[0, 0], [0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]
 */
export function offsetsWithin(radius) {
  const cells = [];
  for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) cells.push([dx, dz]);
  return cells.sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || a[1] - b[1] || a[0] - b[0]);
}

/**
 * Pure function. What a Treasure Map says when it is read: where the X is, in plain words, and what to do. The way is a compass word (north, south-east ...) and a distance;
 * an underground map says to go down (or up) and look for a cave; the last words say how to see the X on the map.
 *
 * @param {{dx: number, dz: number, down: number, deep: boolean}} r - dx, dz: from the reader to the X in blocks (+x east, +z south); down: how many blocks lower the X is (negative: higher); deep: a nook map
 * @returns {string}
 *
 * @example readingWords({dx: -50, dz: 0, down: 0, deep: false}) // "The X is about 50 blocks west of you. Walk there and dig down where the X is. To see it, hold this map and hold right click."
 * @example readingWords({dx: 30, dz: 30, down: 82, deep: true}) // "The X is about 42 blocks south-east of you and about 82 blocks lower. Go down underground and look for a cave there. To see it, hold this map and hold right click."
 * @example readingWords({dx: 0, dz: 1, down: 0, deep: false}).startsWith("The X is right under you") // true
 */
export function readingWords({dx, dz, down, deep}) {
  const far = Math.round(Math.hypot(dx, dz)), place = far < HERE ? "right under you" : `about ${far} blocks ${compassName(dx, dz)} of you`;
  const see = "To see it, hold this map and hold right click.";
  if (!deep) return `The X is ${place}. ${far < HERE ? "Dig down here." : "Walk there and dig down where the X is."} ${see}`;
  const lower = Math.round(down);
  const height = Math.abs(lower) <= LEVEL_BAND ? ". Look for a cave there." : lower > 0 ? ` and about ${lower} blocks lower. Go down underground and look for a cave there.` : ` and about ${-lower} blocks higher. Climb up and look for a cave there.`;
  return `The X is ${place}${height} ${see}`;
}

/** Pure function. The mark of a treasure on a map picture. @example markOf({x: 5, z: -3, deep: true}) // {x: 5, z: -3, glyph: "treasure", hollow: true, edge: true} */
const markOf = t => ({x: t.x, z: t.z, glyph: "treasure", hollow: !!t.deep, edge: true});

export class Treasure {
  /**
   * @param {object} g - the game
   * @param {{list?: Array<[number, number, number, number|null, string]>}|null} [saved]
   */
  constructor(g, saved = null) {
    this.g = g;
    this.list = (saved?.list ?? []).map(([id, x, z, y, state, deep]) => ({id, x, z, y, state, deep: !!deep}));
    this.timer = 0;
    this.said = new Set(); // ids whose "dig here" was said this session
  }

  /** Query. The maps' treasures as save data. */
  toJSON() { return {list: this.list.map(t => t.deep ? [t.id, t.x, t.z, t.y, t.state, 1] : [t.id, t.x, t.z, t.y, t.state])}; }

  /**
   * Query. The marks for the Wayfarer's Map: every X not yet dug up. An X past the edge of the paper is drawn at the edge with an arrow (`edge`); an underground X is drawn faded (`hollow`).
   */
  marks() { return this.list.filter(t => t.state !== "found").map(t => markOf(t)); }

  /** Query. The mark of one Treasure Map for the map itself, held alone: its own X when it has been read and not dug up, else nothing. */
  marksFor(stack) { const t = stack?.dur ? this.list.find(r => r.id === stack.dur) : null; return t && t.state !== "found" ? [markOf(t)] : []; }

  /** Query. Whether (x, z) is dry land clear of structures: where an X may be drawn. */
  spotOk(x, z) {
    const terrain = this.g.world.terrain;
    return terrain.surfaceY(x, z) >= SEA + MIN_ABOVE_SEA && !structuresIn(terrain, [x - CLEAR_OF_STRUCTURES, z - CLEAR_OF_STRUCTURES, x + CLEAR_OF_STRUCTURES, z + CLEAR_OF_STRUCTURES]).length;
  }

  /** Query. A standing spot in a nook for a map read at the player's place, or null (an Age has no nooks). */
  nookSpotFor(n) {
    const b = this.g.player.body, terrain = this.g.world.terrain;
    return terrain.age ? null : nookSpot(this.g.seed, b.x, b.z, n, NOOKS, nook => findBiomeSpot(terrain, b.x, b.z, nook));
  }

  /**
   * Command. Right click with a Treasure Map: a blank map is drawn (the spot is written into the stack), a drawn map is read again; either way the X
   * is on the Wayfarer's Map and a line says which way and how far.
   * @param {{id: number, n: number, dur?: number}} stack - the map in hand
   */
  use(stack) {
    const g = this.g, b = g.player.body;
    if (!allows(worldIdOf(g.world), "loot:treasure")) { g.say("The ink runs. This map means nothing here."); return; }
    let deepY = null; // the height of the standing spot when this reading points into a nook
    if (!stack.dur) {
      if (b.y < DEEP_Y) {
        const spot = this.nookSpotFor(this.list.length);
        if (!spot) { g.say("The map stays blank. There is no cave nook near enough to chart. Try somewhere else."); return; }
        stack.dur = packTarget(spot.x, spot.z); deepY = spot.y;
      } else {
        const spot = treasureSpot(g.seed, b.x, b.z, this.list.length, (x, z) => this.spotOk(x, z));
        if (!spot) { g.say("There is no good land near enough to chart. Try somewhere else."); return; }
        stack.dur = packTarget(spot.x, spot.z);
      }
    }
    let t = this.list.find(r => r.id === stack.dur);
    if (!t) { const at = unpackTarget(stack.dur); t = {id: stack.dur, x: at.x, z: at.z, y: deepY, state: "drawn", deep: deepY !== null}; this.list.push(t); }
    if (t.state === "found") { g.say(t.deep ? "You found this one already." : "You dug this one up already. Only the hole is left."); return; }
    g.sound("guide_page", b.x, b.y + g.player.eyeHeight, b.z);
    g.say(readingWords({dx: t.x - b.x, dz: t.z - b.z, down: t.deep ? b.y - t.y : 0, deep: t.deep}));
  }

  /** Command. Every PERIOD seconds: buries the chest of a map you came near, notices a chest that was dug up, tells you when you stand over one. */
  update(dt) {
    if ((this.timer += dt) < PERIOD) return;
    this.timer = 0;
    const p = this.g.player.body;
    for (const t of this.list) {
      if (t.state === "found" || Math.hypot(t.x - p.x, t.z - p.z) > (t.state === "drawn" ? BURY_RANGE : WATCH_RANGE)) continue;
      if (t.state === "drawn") t.deep ? this.setDeep(t) : this.bury(t);
      else if (t.deep ? this.reached(t) : this.dugUp(t)) this.unearth(t);
      else if (!t.deep && Math.hypot(t.x + 0.5 - p.x, t.z + 0.5 - p.z) < HERE && !this.said.has(t.id)) { this.said.add(t.id); this.g.say("The X is right under you. Dig down."); }
    }
  }

  /** Query. Whether a cell is solid ground that is not a liquid and not a container (so a chest never replaces someone's crate). */
  ground(x, y, z) {
    const def = blocks[this.g.world.getBlock(x, y, z)];
    return !!def && def.solid && !def.liquid && !def.container && !def.leaf;
  }

  /** Command. Buries the chest of a drawn X: at the X, or the nearest cell around it where the ground is whole. Does nothing while the columns there are not loaded. */
  bury(t) {
    const g = this.g, w = g.world;
    for (const [dx, dz] of offsetsWithin(SPREAD)) {
      const x = t.x + dx, z = t.z + dz, col = w.column(x >> 4, z >> 4);
      if (!col?.ready) return;
      const top = g.world.terrain.surfaceY(x, z), y = burialY(k => this.ground(x, k, z), (side, k) => this.ground(x + AROUND[side][0], k, z + AROUND[side][2]), top, DEPTH);
      if (y === null) continue;
      w.setBlock(x, y, z, ID.vault_chest);
      g.containers.set(`${x},${y},${z}`, lootFor(g.seed, x, y, z, "treasure"));
      Object.assign(t, {x, z, y, state: "buried"});
      return;
    }
    t.state = "found"; // no whole ground within SPREAD blocks of the X (a lake, a quarry): the map is spent rather than left pointing at nothing
    g.say("A treasure map has faded: the ground at its X is gone.");
  }

  /**
   * Command. Sets the chest of a nook map: on the floor at the X, or the nearest floor within DEEP_SPREAD blocks of it (two air cells over solid ground). Waits while the cells are not loaded.
   * A spot with no floor in reach is not spent: the map waits (the spot was a standing spot, so this only happens when the nook was edited).
   */
  setDeep(t) {
    const g = this.g, w = g.world;
    for (const [dx, dz] of offsetsWithin(DEEP_SPREAD)) for (const dy of DEEP_LOOK) {
      const x = t.x + dx, y = t.y + dy, z = t.z + dz, here = w.getBlock(x, y, z);
      if (here < 0) return; // not loaded
      if (here !== 0 || w.getBlock(x, y + 1, z) !== 0 || !this.ground(x, y - 1, z)) continue;
      w.setBlock(x, y, z, ID.vault_chest);
      g.containers.set(`${x},${y},${z}`, lootFor(g.seed, x, y, z, "treasure"));
      Object.assign(t, {x, y, z, state: "buried"});
      return;
    }
  }

  /** Query. Whether you stand within DEEP_FOUND blocks of a nook map's chest (or it is gone): the find. */
  reached(t) {
    const p = this.g.player.body, here = this.g.world.getBlock(t.x, t.y, t.z);
    if (here < 0) return false; // not loaded: nothing can be said
    return here !== ID.vault_chest || (Math.hypot(t.x + 0.5 - p.x, t.z + 0.5 - p.z) < DEEP_FOUND && Math.abs(t.y - p.y) < DEEP_FOUND);
  }

  /** Query. Whether a buried chest is out of the ground: it is gone, or a side of it is open to the air. */
  dugUp(t) {
    const w = this.g.world, here = w.getBlock(t.x, t.y, t.z);
    if (here < 0) return false; // the column is not loaded: nothing can be said
    if (here !== ID.vault_chest) return true;
    return AROUND.some(([dx, dy, dz]) => { const id = w.getBlock(t.x + dx, t.y + dy, t.z + dz); return id >= 0 && !blocks[id].solid; });
  }

  /** Command. A chest comes up: counted as found, a chime, a burst of gold. */
  unearth(t) {
    const g = this.g, [n, speed, size, life, gravity] = GOLD_BURST;
    t.state = "found";
    g.sound("guide_page", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    g.particles.burst([t.x + 0.5, t.y + 1, t.z + 0.5], GOLD_RGB, n, speed, size, life, gravity);
    g.say(t.deep ? "You found the chest the map pointed to!" : "You dug up a treasure chest!");
  }
}
