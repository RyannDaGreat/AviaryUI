/**
 * World simulation: liquids that flow and mix, falling tiles, random growth (grass spreads, saplings grow, herbs bloom), and support checks.
 * Only cells awoken by a change (or a random tick) near the player are processed: `active` cells sit in a queue; cells far from the player
 * wait in `deferred` until the player comes near. DOM-free.
 */
import {TILES, T, isSolidTile, frameState} from "../data/tiles.js";
import {LIQ, LIQ_MAX, CHUNK} from "../consts.js";
import {growTree, canGrowTree, treeKindForSoil} from "../world/trees.js";

const LIQUID_BUDGET = 3000;  // cells processed per liquid tick (a cap so a flood in view cannot stall a frame)
const LIQUID_TICK = 2;  // liquids update every 2nd sim tick (30 Hz)
const FALL_DELAY = 3;  // sim ticks between one-tile drops of a falling block
const ACTIVE_RADIUS_X = 80, ACTIVE_RADIUS_Y = 56;  // tiles around the player that simulate
const RANDOM_TICKS = 60;  // random tiles examined per sim tick in the active area
const MIN_FLOW = 1;  // amounts below this difference do not spread sideways
const WATER_USED_BY_BASALT = 70;  // water consumed when it turns lava into basalt
const FALL_WAKE_RADIUS = 1;
const SAPLING_GROW_CHANCE = 0.02, SAPLING_STAGES = 4;
const HERB_GROW_CHANCE = 0.03, HERB_BLOOM_CHANCE = 0.25;
const GRASS_SPREAD_CHANCE = 0.18, GRASS_DIE_CHANCE = 0.5;
const VINE_GROW_CHANCE = 0.02, VINE_MAX_LENGTH = 10;
const TALLGRASS_CHANCE = 0.01;

const HERB_BLOOM_HOURS = {herb_sunpetal: [6, 18], herb_moonbloom: [19, 5], herb_emberbud: [0, 24], herb_gloomshade: [20, 4], herb_frostbell: [0, 24], herb_bogcap: [0, 24]};
const SPREAD_TO = {grass: T.dirt, mire_grass: T.mud};  // grass tile -> soil it can spread onto
const FALLING = new Uint8Array(TILES.length);
TILES.forEach((t, i) => { if (t.fall) FALLING[i] = 1; });

export class WorldSim {
  /** @param {import("../world/world.js").World} world @param {{next: () => number, int: Function, chance: Function}} rng @param {(type: string, data: object) => void} emit */
  constructor(world, rng, emit) {
    this.world = world;
    this.rng = rng;
    this.emit = emit;
    this.active = new Set();  // liquid cell indices to process
    this.deferred = new Set();  // far from the player: processed when it comes near
    this.falling = new Map();  // cell index -> tick it may drop next
    this.tick = 0;
    this.focus = {x: 0, y: 0};  // player tile
    this.stats = {liquidCells: 0, fallen: 0};
    world.listeners.push((x, y) => this.onChange(x, y));
  }

  /** Command. Wake the cell and its neighbours after a change at (x, y). */
  onChange(x, y) {
    const w = this.world;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (!w.inBounds(xx, yy)) continue;
      const i = yy * w.width + xx;
      if (w.liq[i] > 0) this.active.add(i);
      if (FALLING[w.tile[i]]) this.falling.set(i, this.tick + FALL_DELAY);
    }
    if (w.liq[y * w.width + x] === 0 && y > 0 && w.liq[(y - 1) * w.width + x] > 0) this.active.add((y - 1) * w.width + x);
  }

  /** Command. Put a cell with liquid in the queue directly (used after pouring a bucket). */
  wakeLiquid(x, y) { if (this.world.inBounds(x, y)) this.active.add(y * this.world.width + x); }

  /** Query. Is a chunk-coordinate cell near enough to the player to simulate? */
  isNear(x, y) { return Math.abs(x - this.focus.x) <= ACTIVE_RADIUS_X && Math.abs(y - this.focus.y) <= ACTIVE_RADIUS_Y; }

  /** Command. Advance the simulation one sim tick around the focus tile (the player). `hour` is the game hour (for plants). */
  update(focusX, focusY, hour) {
    this.tick++;
    this.focus.x = focusX; this.focus.y = focusY;
    if (this.tick % LIQUID_TICK === 0) this.liquids();
    this.fallingTiles();
    this.randomTicks(hour);
    if (this.tick % 60 === 0) this.reactivateDeferred();
  }

  /** Command. Move deferred cells that are now near the player back into the active queue. */
  reactivateDeferred() {
    const w = this.world;
    for (const i of this.deferred) {
      if (this.isNear(i % w.width, (i / w.width) | 0)) { this.deferred.delete(i); this.active.add(i); }
    }
  }

  /** Command. Process queued liquid cells (up to the budget). */
  liquids() {
    const w = this.world;
    const batch = [];
    for (const i of this.active) { batch.push(i); if (batch.length >= LIQUID_BUDGET) break; }
    for (const i of batch) this.active.delete(i);
    const flip = (this.tick / LIQUID_TICK) & 1;
    // bottom rows first so a column falls in one pass
    batch.sort((a, b) => b - a);
    for (const i of batch) {
      const x = i % w.width, y = (i / w.width) | 0;
      if (!this.isNear(x, y)) { this.deferred.add(i); continue; }
      this.flowCell(x, y, i, flip);
    }
    this.stats.liquidCells = batch.length;
  }

  /** Query. Can liquid enter the cell (not a solid tile)? */
  open(x, y) {
    const w = this.world;
    if (x < 0 || y < 0 || x >= w.width || y >= w.height) return false;
    const i = y * w.width + x;
    return !isSolidTile(w.tile[i], w.frame[i]) && !TILES[w.tile[i]].kind.startsWith("platform");
  }

  /** Command. One liquid cell: mix with different neighbours, fall, then spread sideways. */
  flowCell(x, y, i, flip) {
    const w = this.world;
    let amount = w.liq[i];
    const type = w.liqType[i];
    if (amount === 0) return;
    if (!this.open(x, y)) { w.liq[i] = 0; w.liqType[i] = 0; w.touch(x, y); return; }
    // mixing: any different liquid next to this one reacts
    for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!w.inBounds(nx, ny)) continue;
      const j = ny * w.width + nx;
      if (w.liq[j] > 0 && w.liqType[j] !== type && this.react(x, y, i, nx, ny, j)) return;
    }
    // down
    if (this.open(x, y + 1)) {
      const j = i + w.width, below = w.liq[j];
      if (below === 0 || w.liqType[j] === type) {
        const move = Math.min(amount, LIQ_MAX - below);
        if (move > 0) {
          w.liq[j] = below + move; w.liqType[j] = type; w.liq[i] = amount - move; if (amount - move === 0) w.liqType[i] = 0;
          amount -= move;
          w.touch(x, y); w.touch(x, y + 1);
          this.active.add(j);
          if (y > 0 && w.liq[i - w.width] > 0) this.active.add(i - w.width);
        }
      }
    }
    if (amount === 0) return;
    // sideways: level with each open neighbour that holds the same liquid or none; alternate the first side each pass
    const sides = flip ? [-1, 1] : [1, -1];
    for (const dx of sides) {
      const nx = x + dx;
      if (!this.open(nx, y)) continue;
      const j = i + dx;
      if (w.liq[j] > 0 && w.liqType[j] !== type) continue;
      const diff = amount - w.liq[j];
      if (diff > MIN_FLOW) {
        const move = Math.max(1, Math.floor(diff / 2));
        w.liq[j] += move; w.liqType[j] = type; amount -= move; w.liq[i] = amount;
        w.touch(x, y); w.touch(nx, y);
        this.active.add(j);
        this.active.add(i);
      }
    }
    // a column of liquid above a full cell keeps pressing: leave the cell active while the cell above is liquid
    if (y > 0 && w.liq[i - w.width] > 0) this.active.add(i - w.width);
  }

  /**
   * Command. Two different liquids meet: water on lava makes basalt, sunsap on water makes amberstone, sunsap on lava makes cinder.
   * The cell that turns solid is the less "fluid" one (lava over sunsap over water). Returns true if the cell (x, y) changed.
   */
  react(x, y, i, nx, ny, j) {
    const w = this.world;
    const a = w.liqType[i], b = w.liqType[j];
    const pair = [a, b].sort().join(",");
    let solid = null, victim = -1, victimXY = null, other = -1;
    if (pair === `${LIQ.WATER},${LIQ.LAVA}`) { solid = T.basalt; victim = a === LIQ.LAVA ? i : j; other = a === LIQ.LAVA ? j : i; }
    else if (pair === `${LIQ.WATER},${LIQ.SUNSAP}`) { solid = T.amberstone; victim = a === LIQ.SUNSAP ? i : j; other = a === LIQ.SUNSAP ? j : i; }
    else if (pair === `${LIQ.LAVA},${LIQ.SUNSAP}`) { solid = T.cinder; victim = a === LIQ.SUNSAP ? i : j; other = a === LIQ.SUNSAP ? j : i; }
    if (solid === null) return false;
    victimXY = [victim % w.width, (victim / w.width) | 0];
    w.liq[victim] = 0; w.liqType[victim] = 0;
    w.setTile(victimXY[0], victimXY[1], solid);
    w.liq[other] = Math.max(0, w.liq[other] - WATER_USED_BY_BASALT);
    if (w.liq[other] === 0) w.liqType[other] = 0;
    w.touch(nx, ny);
    this.emit("sfx", {key: "hiss", x: victimXY[0] * 16 + 8, y: victimXY[1] * 16 + 8});
    this.emit("steam", {x: victimXY[0] * 16 + 8, y: victimXY[1] * 16});
    return true;
  }

  /** Command. Drop falling tiles that have lost their support, one tile per FALL_DELAY ticks. */
  fallingTiles() {
    const w = this.world;
    if (this.falling.size === 0) return;
    for (const [i, due] of [...this.falling]) {
      if (due > this.tick) continue;
      this.falling.delete(i);
      const x = i % w.width, y = (i / w.width) | 0, id = w.tile[i];
      if (!FALLING[id]) continue;
      if (!this.isNear(x, y)) { this.falling.set(i, this.tick + 60); continue; }
      const below = (y + 1) * w.width + x;
      if (y + 1 >= w.height) continue;
      if (this.canFallInto(below)) {
        const carriedLiquid = w.liq[below], carriedType = w.liqType[below];
        w.setTile(x, y, 0);
        w.setTile(x, y + 1, id);
        w.liq[below] = 0; w.liqType[below] = 0;
        if (carriedLiquid > 0) { w.liq[i] = carriedLiquid; w.liqType[i] = carriedType; this.active.add(i); }
        this.falling.set(below, this.tick + FALL_DELAY);
        this.stats.fallen++;
      }
    }
  }

  /** Query. Can a falling tile move into this cell (empty or non-solid decoration)? */
  canFallInto(j) {
    const w = this.world, id = w.tile[j];
    if (id === 0) return true;
    return !isSolidTile(id, w.frame[j]) && TILES[id].kind !== "platform" && (TILES[id].kind === "plant" || TILES[id].tags?.includes("decor"));
  }

  /** Command. Random growth in the active area. */
  randomTicks(hour) {
    const w = this.world, rng = this.rng;
    for (let n = 0; n < RANDOM_TICKS; n++) {
      const x = this.focus.x + rng.int(-ACTIVE_RADIUS_X, ACTIVE_RADIUS_X), y = this.focus.y + rng.int(-ACTIVE_RADIUS_Y, ACTIVE_RADIUS_Y);
      if (!w.inBounds(x, y)) continue;
      const i = y * w.width + x, id = w.tile[i];
      if (id === 0) continue;
      const def = TILES[id];
      if (def.kind === "block") this.growSoil(x, y, id);
      else if (def.key === "sapling") this.growSapling(x, y, i);
      else if (def.key.startsWith("herb_")) this.growHerb(x, y, i, def.key, hour);
      else if (def.tags?.includes("vine")) this.growVine(x, y, id);
    }
  }

  /** Command. Grass spreads to nearby dirt with open sky-side; buried grass turns back to dirt; tall grass sprouts on grass. */
  growSoil(x, y, id) {
    const w = this.world, rng = this.rng;
    const key = TILES[id].key;
    const soil = SPREAD_TO[key];
    if (soil === undefined) return;
    if (y > 0 && w.isSolid(x, y - 1) && rng.chance(GRASS_DIE_CHANCE)) { w.setTile(x, y, soil); return; }
    if (y > 0 && w.tile[(y - 1) * w.width + x] === 0 && rng.chance(TALLGRASS_CHANCE) && w.liq[(y - 1) * w.width + x] === 0) { w.setTile(x, y - 1, T.tallgrass, rng.int(0, 3)); return; }
    if (!rng.chance(GRASS_SPREAD_CHANCE)) return;
    const dx = rng.int(-1, 1), dy = rng.int(-1, 1), nx = x + dx, ny = y + dy;
    if (!w.inBounds(nx, ny) || w.tile[ny * w.width + nx] !== soil) return;
    const above = ny > 0 ? w.tile[(ny - 1) * w.width + nx] : 0;
    if (above === 0 || !isSolidTile(above, 0)) w.setTile(nx, ny, id);
  }

  /** Command. A sapling gains a stage; at the last stage on suitable soil it becomes a tree. */
  growSapling(x, y, i) {
    const w = this.world, rng = this.rng;
    if (!rng.chance(SAPLING_GROW_CHANCE)) return;
    const stage = w.frame[i] & 7;
    if (stage < SAPLING_STAGES - 1) { w.setTile(x, y, T.sapling, stage + 1); return; }
    const kind = treeKindForSoil(w.get(x, y + 1));
    if (kind && canGrowTree(w, x, y)) { w.setTile(x, y, 0); growTree(w, x, y, kind, rng); }
  }

  /** Command. Herbs advance sprout -> grown -> bloom, and bloom only in their hours. */
  growHerb(x, y, i, key, hour) {
    const w = this.world, rng = this.rng, stage = w.frame[i] & 7, id = T[key];
    if (stage === 0 && rng.chance(HERB_GROW_CHANCE)) w.setTile(x, y, id, 1);
    else if (stage === 1) {
      const [from, to] = HERB_BLOOM_HOURS[key] ?? [0, 24];
      const inHours = from < to ? hour >= from && hour < to : hour >= from || hour < to;
      if (inHours && rng.chance(HERB_BLOOM_CHANCE * HERB_GROW_CHANCE)) w.setTile(x, y, id, 2);
    }
  }

  /** Command. Vines grow one cell down now and then, up to a maximum length. */
  growVine(x, y, id) {
    const w = this.world, rng = this.rng;
    if (!rng.chance(VINE_GROW_CHANCE) || w.get(x, y + 1) !== 0 || w.liq[(y + 1) * w.width + x] > 0) return;
    let len = 0;
    while (len < VINE_MAX_LENGTH && w.get(x, y - len - 1) === id) len++;
    if (len < VINE_MAX_LENGTH) w.setTile(x, y + 1, id, rng.int(0, 1));
  }

  /**
   * Command. After a tile at (x, y) was removed, break every object next to it that lost its support. Returns the list of broken {x, y, id}.
   * Cascades (a broken object can hold up another).
   */
  settleSupport(x, y, onBreak) {
    const w = this.world;
    const queue = [[x, y]];
    while (queue.length) {
      const [cx, cy] = queue.pop();
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0], [0, 0]]) {
        const nx = cx + dx, ny = cy + dy;
        if (!w.inBounds(nx, ny)) continue;
        const id = w.tile[ny * w.width + nx];
        if (id === 0) continue;
        const def = TILES[id];
        if (def.kind === "block" || def.kind === "platform" || def.support === "any") continue;
        if (def.tags?.includes("tree") && !def.tags.includes("canopy")) continue;  // trunks are felled by the axe code
        const o = w.objectOrigin(nx, ny);
        if (!w.supported(o.x, o.y, def)) {
          const removed = w.removeObjectAt(nx, ny);
          if (removed) { onBreak?.(removed); queue.push([removed.x, removed.y]); }
        }
      }
    }
  }
}
