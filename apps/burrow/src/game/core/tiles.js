/**
 * Tile actions the player and explosions use: break a tile (with drops), fell a tree, place blocks/objects/walls, change shape, toggle doors.
 * DOM-free. All of them go through the World setters so the renderer, sim and light see the change.
 */
import {TILES, T, W, WALLS, frameState, makeFrame, isSolidTile} from "../data/tiles.js";
import {SHAPE, TILE, LIQ} from "../consts.js";
import {isMultiCell} from "../world/world.js";
import {boxesOverlap} from "./physics.js";
import {itemDef} from "./inventory.js";

const SHAPE_CYCLE = [SHAPE.FULL, SHAPE.HALF, SHAPE.SLOPE_R, SHAPE.SLOPE_L, SHAPE.SLOPE_CR, SHAPE.SLOPE_CL];
const ACORN_CHANCE = 0.12;  // chance a felled tree drops an acorn
const TREE_LEAF_COLORS = {canopy_hazel: ["#3f9a3a", "#6cc45a"], canopy_rimefir: ["#2f6a5a", "#e8f0f8"], canopy_mire: ["#5a7a2a", "#86a646"], canopy_ash: ["#5a4a50", "#7a6a70"], canopy_sky: ["#f0d870", "#fff0a0"]};

/** Pure function. The item key a tile drops, or null. @example dropOf(TILES[T.grass]) // "dirt" */
export function dropOf(def) { return def.drop === undefined ? (def.item === false ? null : def.key) : def.drop; }

/** Query. Colours for the dig particles of a tile. */
function tileColors(def) { return [def.c[0], def.c[1], def.c[2]]; }

/** Query. Is the tile one an axe chops (trees, wood, cactus)? */
export function isChoppable(def) { return def.tags?.includes("tree") || def.tags?.includes("wood") || def.tags?.includes("cactus"); }

/**
 * Command. Remove the tile at (tx, ty) as if mined: drops, particles, sound, support cascade. Trees fall as a whole. Returns the removed tile id or 0.
 *
 * @param {object} game
 * @param {number} tx
 * @param {number} ty
 * @param {{noDrops?: boolean, quiet?: boolean}} [o]
 */
export function breakTile(game, tx, ty, o = {}) {
  const w = game.world;
  const id = w.get(tx, ty);
  if (id === 0 || !w.inBounds(tx, ty)) return 0;
  const def = TILES[id];
  const px = tx * TILE + TILE / 2, py = ty * TILE + TILE / 2;
  if (def.tags?.includes("tree") && !def.tags.includes("canopy") && def.styles) { fellTree(game, tx, ty, o); return id; }
  if (def.tags?.includes("container")) {
    const o2 = w.objectOrigin(tx, ty), chest = w.chests.get(w.idx(o2.x, o2.y));
    if (chest) for (const s of chest.items) if (s) game.dropItem(s.id, s.n, px, py, (game.rng.next() - 0.5) * 80, -60);
  }
  let origin = {x: tx, y: ty};
  if (isMultiCell(def)) { const removed = w.removeObjectAt(tx, ty); origin = removed; } else w.setTile(tx, ty, 0);
  const drop = dropOf(def);
  if (drop && !o.noDrops) {
    game.dropItem(drop, def.dropN ?? 1, origin.x * TILE + TILE / 2, origin.y * TILE + TILE / 2, (game.rng.next() - 0.5) * 60, -80);
  }
  if (!o.quiet) {
    game.particles.burst(px, py, 7, {colors: tileColors(def), speed: 90, grav: 500, life: 0.5, size: 2});
    game.emit("sfx", {key: `dig_${def.sound ?? "stone"}`, x: px, y: py});
  }
  game.sim.settleSupport(tx, ty, removed => {
    const d = TILES[removed.id], dr = dropOf(d);
    if (dr && !o.noDrops) game.dropItem(dr, 1, removed.x * TILE + TILE / 2, removed.y * TILE + TILE / 2, (game.rng.next() - 0.5) * 60, -60);
    game.particles.burst(removed.x * TILE + TILE / 2, removed.y * TILE + TILE / 2, 5, {colors: tileColors(d), speed: 70, grav: 400, life: 0.4});
  });
  return id;
}

/** Command. A trunk cell was chopped: it and everything of that tree above it falls, giving wood per trunk cell and sometimes acorns. */
export function fellTree(game, tx, ty, o = {}) {
  const w = game.world;
  const startId = w.get(tx, ty);
  const def = TILES[startId];
  let wood = 0, y = ty;
  const canopies = new Set();
  while (w.inBounds(tx, y)) {
    const id = w.get(tx, y);
    if (id === startId) { w.setTile(tx, y, 0); wood++; y--; continue; }
    break;
  }
  // branches and canopy cells touching the felled column: remove adjacent canopy objects
  for (let yy = ty - wood - 6; yy <= ty + 1; yy++) for (let xx = tx - 4; xx <= tx + 4; xx++) {
    const id = w.get(xx, yy);
    if (id !== 0 && TILES[id].tags?.includes("canopy")) canopies.add(`${xx},${yy}`);
  }
  for (const k of canopies) {
    const [xx, yy] = k.split(",").map(Number), id = w.get(xx, yy);
    if (id === 0) continue;
    const cdef = TILES[id], org = w.objectOrigin(xx, yy);
    const above = org.y + cdef.h <= ty + 1;
    if (!above) continue;
    w.removeObjectAt(xx, yy);
    const [a, b] = TREE_LEAF_COLORS[cdef.key] ?? ["#3f9a3a", "#6cc45a"];
    game.particles.burst((org.x + cdef.w / 2) * TILE, (org.y + cdef.h / 2) * TILE, 18, {colors: [a, b], speed: 80, grav: 160, life: 1, size: 3});
  }
  const dropKey = dropOf(def);
  if (dropKey && !o.noDrops) game.dropItem(dropKey, wood * (def.dropN ?? 1), tx * TILE + TILE / 2, ty * TILE, 0, -80);
  if (!o.noDrops && game.rng.chance(ACORN_CHANCE)) game.dropItem("acorn", 1, tx * TILE + TILE / 2, ty * TILE, 0, -80);
  game.emit("sfx", {key: "tree_fall", x: tx * TILE, y: ty * TILE});
  game.emit("shake", {amount: 1.5, time: 0.15});
  game.sim.settleSupport(tx, ty);
}

/** Command. Remove the wall at (tx, ty), dropping its item. Returns true if a wall was there. */
export function breakWall(game, tx, ty) {
  const w = game.world;
  if (!w.inBounds(tx, ty)) return false;
  const id = w.wall[w.idx(tx, ty)];
  if (id === 0) return false;
  w.setWall(tx, ty, 0);
  const drop = WALLS[id].drop;
  if (drop) game.dropItem(drop, 1, tx * TILE + TILE / 2, ty * TILE + TILE / 2, (game.rng.next() - 0.5) * 50, -60);
  game.particles.burst(tx * TILE + TILE / 2, ty * TILE + TILE / 2, 5, {colors: WALLS[id].c, speed: 60, grav: 400, life: 0.4});
  game.emit("sfx", {key: "dig_soft", x: tx * TILE, y: ty * TILE});
  return true;
}

/** Query. Hit points a tile at (tx, ty) has; walls use their own table. */
export const tileHardness = (def) => def.hard ?? 100;

/** Query. Can a solid thing placed at the cell overlap the player or a creature? (A solid block may not be placed inside someone.) */
function occupied(game, tx, ty) {
  const box = {x: tx * TILE, y: ty * TILE, w: TILE, h: TILE};
  if (boxesOverlap(box, game.player)) return true;
  return game.enemies.some(e => !e.dead && !e.untouchable && boxesOverlap(box, e)) || game.npcs.some(e => boxesOverlap(box, e));
}

/** Query. Does a new block at (tx, ty) touch something to hold on to (a neighbouring tile, or a wall behind)? */
function hasAnchor(game, tx, ty) {
  const w = game.world;
  if (w.wall[w.idx(tx, ty)] !== 0) return true;
  return [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => w.inBounds(tx + dx, ty + dy) && (w.get(tx + dx, ty + dy) !== 0 || w.wall[w.idx(tx + dx, ty + dy)] !== 0));
}

/**
 * Command. Try to place a block, object or wall item at a cell.
 *
 * @returns {boolean} true if it was placed (the caller consumes the item)
 */
export function placeItem(game, item, tx, ty) {
  const w = game.world;
  if (!w.inBounds(tx, ty)) return false;
  if (item.kind === "wall") {
    const id = W[item.wall];
    if (w.wall[w.idx(tx, ty)] === id || !hasAnchor(game, tx, ty)) return false;
    w.setWall(tx, ty, id);
    game.emit("sfx", {key: "place", x: tx * TILE, y: ty * TILE});
    return true;
  }
  const id = T[item.place];
  if (id === undefined) throw new Error(`item ${item.key} places unknown tile ${item.place}`);
  const def = TILES[id];
  const existing = w.get(tx, ty);
  if (def.kind === "block" || def.kind === "platform") {
    if (existing !== 0) {
      const ed = TILES[existing];
      // a plant or decoration can be built over; anything else blocks
      if (!(ed.kind === "plant" || ed.tags?.includes("decor") && ed.kind !== "object")) return false;
    }
    if (!hasAnchor(game, tx, ty)) return false;
    if (def.kind === "block" && def.solid && occupied(game, tx, ty)) return false;
    const idx = w.idx(tx, ty);
    if (w.liq[idx] > 0) w.setLiquid(tx, ty, 0, 0);
    w.setTile(tx, ty, id);
    game.emit("sfx", {key: "place", x: tx * TILE, y: ty * TILE});
    return true;
  }
  if (def.styles) {  // a sapling or a plant: needs soil below
    if (existing !== 0 || !w.supported(tx, ty, def)) return false;
    const soil = TILES[w.get(tx, ty + 1)];
    if (def.key === "sapling" && !soil.tags?.includes("grass") && !soil.tags?.includes("soil")) return false;
    w.setTile(tx, ty, id, 0);
    game.emit("sfx", {key: "place", x: tx * TILE, y: ty * TILE});
    return true;
  }
  // multi-cell object: the cursor is the bottom centre
  const ox = tx - Math.floor(def.w / 2), oy = ty - def.h + 1;
  if (!w.canPlaceObject(ox, oy, def.key)) return false;
  if (def.solid && occupied(game, tx, ty)) return false;
  w.placeObject(ox, oy, def.key, item.state ?? 0);
  if (def.tags?.includes("container")) w.chests.set(w.idx(ox, oy), {items: Array.from({length: 40}, () => null)});
  game.emit("sfx", {key: "place", x: tx * TILE, y: ty * TILE});
  return true;
}

/** Command. Cycle a solid block's shape (full, half, four slopes) with the hammer. */
export function cycleShape(game, tx, ty) {
  const w = game.world, id = w.get(tx, ty);
  if (id === 0 || TILES[id].kind !== "block") return false;
  const cur = SHAPE_CYCLE.indexOf(w.shape[w.idx(tx, ty)]);
  w.setShape(tx, ty, SHAPE_CYCLE[(cur + 1) % SHAPE_CYCLE.length]);
  game.emit("sfx", {key: "dig_stone", x: tx * TILE, y: ty * TILE, vol: 0.5});
  return true;
}

/** Command. Open or close a door at (tx, ty): toggles the state of every cell of the door. Returns true if a door was there. */
export function toggleDoor(game, tx, ty) {
  const w = game.world, id = w.get(tx, ty);
  if (id === 0 || !TILES[id].doorLike) return false;
  const o = w.objectOrigin(tx, ty), def = TILES[id];
  const state = frameState(w.frame[w.idx(tx, ty)]) === 0 ? 1 : 0;
  if (state === 0 && boxesOverlap({x: o.x * TILE, y: o.y * TILE, w: TILE, h: def.h * TILE}, game.player)) return false;  // do not shut a door on someone
  for (let dy = 0; dy < def.h; dy++) w.setTile(o.x, o.y + dy, id, makeFrame(0, dy, state));
  game.emit("sfx", {key: "door", x: tx * TILE, y: ty * TILE});
  return true;
}

/** Command. Pick up or pour liquid with a bucket at a cell. Returns the new bucket item key or null if nothing happened. */
export function useBucket(game, item, tx, ty) {
  const w = game.world, i = w.idx(tx, ty);
  if (!w.inBounds(tx, ty)) return null;
  if (item.key === "empty_bucket") {
    if (w.liq[i] === 0) return null;
    const type = w.liqType[i], amount = w.liq[i];
    if (amount < 120) return null;
    w.setLiquid(tx, ty, 0, 0);
    return type === LIQ.LAVA ? "lava_bucket" : type === LIQ.SUNSAP ? "sunsap_bucket" : "water_bucket";
  }
  if (isSolidTile(w.tile[i], w.frame[i])) return null;
  const type = item.key === "lava_bucket" ? LIQ.LAVA : item.key === "sunsap_bucket" ? LIQ.SUNSAP : LIQ.WATER;
  if (w.liq[i] > 0 && w.liqType[i] !== type) return null;
  w.setLiquid(tx, ty, 255, type);
  game.sim.wakeLiquid(tx, ty);
  game.emit("sfx", {key: "splash", x: tx * TILE, y: ty * TILE});
  return "empty_bucket";
}

export {itemDef};
