/**
 * Spawner: every so often picks a random spot around the player (outside the camera, inside the spawn region), looks up the biome, depth and hour there and
 * spawns a creature whose rules (data/creatures.js `spawn`) fit. Also removes creatures that are far away or out of their time of day.
 *
 * Rules: no spawns while `game.bosses.active`; none inside a valid NPC house; `game.events.spawnRules?.()` may return
 * `{weights: {creatureKey: multiplier}, extra: [key | {key, weight}], rateMultiplier}` (weights multiply the natural weights, 0 forbids; `extra` adds candidates that
 * ignore the biome and time rules but still need a fitting spot; rateMultiplier speeds up the spawn timer).
 */
import {CREATURES} from "../data/creatures.js";
import {biomeAt, BIOME_TAGS} from "../world/biomes.js";
import {overlapsSolid} from "./physics.js";
import {TILE, LIQ} from "../consts.js";

// Camera and spawn region from core/ENTITIES.md: never spawn inside the first rectangle, spawn within the second, despawn beyond DESPAWN_TILES.
export const CAMERA_TILES = {w: 26, h: 15};
export const REGION_TILES = {w: 55, h: 32};
export const DESPAWN_TILES = 90;

// PERF_CAP is a frame-time limit, not a design choice: tests/creatures.mjs measures 60 live creatures updating in a few ms per step, and the spawn chance falls to zero there.
export const PERF_CAP = 60;
const SPAWN_INTERVAL = 1.6;  // seconds between spawn attempts at normal rate
const NIGHT_SURFACE_RATE = 1.6;  // surface nights are busier
const BATTLE_RATE = 2;  // the battle potion doubles the rate (data/buffs.js)
const SPAWN_TRIES = 14;  // random spots tried per attempt (an attempt costs a few tile reads per try)
const FLOOR_SCAN_TILES = 10;  // how far below an open spot a floor is looked for
const WATER_MIN_AMOUNT = 60;  // 0..255: a cell this wet counts as water
const DESPAWN_CHECK = 1;  // seconds between despawn passes
const OFF_TIME_DESPAWN_CHANCE = 0.3;  // per second, off camera, for a creature whose time of day has passed
const SURFACE_TAGS = new Set(["surface", "sky"]);

/** Pure function. Creature keys by surface biome etc. for quick lookup: `{biome: [def, ...]}` of every creature with a natural spawn rule. */
function indexByBiome() {
  const out = {};
  for (const def of Object.values(CREATURES)) {
    if (def.minion || !(def.spawn.weight > 0)) continue;
    for (const b of def.spawn.biomes) (out[b] ??= []).push(def);
  }
  return out;
}
const BY_BIOME = indexByBiome();

/**
 * Pure function. The creatures that may spawn at a spot, with their weights.
 *
 * @param {{biome: string, depth: number, night: boolean, tier: number, kinds: Set<string>}} spot depth = y / world height; kinds = which placements the spot allows (ground air earth water)
 * @param {{weights?: Object<string, number>, extra?: (string|{key: string, weight?: number})[]}} [rules] from game.events.spawnRules()
 * @returns {{key: string, weight: number}[]}
 *
 * @example eligibleCreatures({biome: "meadow", depth: 0.27, night: false, tier: 1, kinds: new Set(["ground"])}).map(c => c.key) // ["dewjelly", "thistle_bug"]
 */
export function eligibleCreatures(spot, rules = {}) {
  const out = [], weights = rules.weights ?? {};
  for (const def of BY_BIOME[spot.biome] ?? []) {
    const s = def.spawn;
    if (!spot.kinds.has(s.where) || spot.tier < s.minTier) continue;
    if (s.time === "day" && spot.night || s.time === "night" && !spot.night) continue;
    if (s.depth && (spot.depth < s.depth[0] || spot.depth > s.depth[1])) continue;
    const w = s.weight * (weights[def.key] ?? 1);
    if (w > 0) out.push({key: def.key, weight: w});
  }
  for (const x of rules.extra ?? []) {
    const key = typeof x === "string" ? x : x.key, def = CREATURES[key];
    if (!def) throw new Error(`spawn rules name unknown creature "${key}"`);
    if (spot.kinds.has(def.spawn.where)) out.push({key, weight: (typeof x === "string" ? 1 : x.weight ?? 1) * (weights[key] ?? 1)});
  }
  return out;
}

/**
 * Pure function. Weighted pick of one entry using a number r in [0, 1).
 *
 * @example pickWeighted([{key: "a", weight: 1}, {key: "b", weight: 3}], 0.5) // "b"
 */
export function pickWeighted(list, r) {
  const total = list.reduce((s, c) => s + c.weight, 0);
  let at = r * total;
  for (const c of list) { at -= c.weight; if (at < 0) return c.key; }
  return list[list.length - 1].key;
}

export class Spawner {
  constructor(game) { this.game = game; this.timer = 0; this.despawnTimer = 0; }

  /** Command. Run the spawn rules and the despawn pass for dt seconds. */
  update(dt) {
    const game = this.game;
    this.despawnTimer += dt;
    if (this.despawnTimer >= DESPAWN_CHECK) { this.despawnTimer = 0; this.despawnPass(); }
    if (game.bosses?.active || game.player.dead) return;
    const rules = game.events?.spawnRules?.() ?? {};
    this.timer += dt * this.rate(rules);
    if (this.timer < SPAWN_INTERVAL) return;
    this.timer -= SPAWN_INTERVAL;
    this.trySpawn(rules);
  }

  /** Query. Spawn timer speed: 1 normally, more at surface night, with the battle potion, and by the events' multiplier. */
  rate(rules) {
    const g = this.game, p = g.player, ty = Math.floor((p.y + p.h / 2) / TILE), tx = Math.floor((p.x + p.w / 2) / TILE);
    let r = rules.rateMultiplier ?? 1;
    if (g.isNight() && SURFACE_TAGS.has(BIOME_TAGS[biomeAt(g.world, tx, ty)][0])) r *= NIGHT_SURFACE_RATE;
    if (p.buffs.has("battle")) r *= BATTLE_RATE;
    return r;
  }

  /** Command. One spawn attempt: find a spot, pick a creature for it, put it there. Returns the creature or null. */
  trySpawn(rules) {
    const g = this.game, live = g.enemies.reduce((n, e) => n + (e.kind === "creature" ? 1 : 0), 0);
    if (g.rng.next() > (1 - live / PERF_CAP) ** 2) return null;
    const spot = this.findSpot();
    if (!spot) return null;
    const list = eligibleCreatures(spot, rules);
    if (list.length === 0) return null;
    const key = pickWeighted(list, g.rng.next()), def = CREATURES[key];
    const x = (spot.tx + 0.5) * TILE, y = def.spawn.where === "ground" ? spot.floorY : (spot.ty + 0.5) * TILE + def.h / 2;
    const clear = !overlapsSolid(g.world, x - def.w / 2, y - def.h, def.w, def.h);
    if (clear !== (def.spawn.where !== "earth")) return null;  // earth creatures start inside rock, everything else in open space
    return g.spawnEnemy(key, x, y);
  }

  /**
   * Query (advances rng). A random spot in the spawn region outside the camera that is not inside a valid house:
   * `{tx, ty, biome, depth, night, tier, kinds, floorY}`. `kinds` holds every placement the spot offers (open air above a floor offers air and ground); floorY is the floor's top in px.
   */
  findSpot() {
    const g = this.game, w = g.world, p = g.player;
    const ptx = Math.floor((p.x + p.w / 2) / TILE), pty = Math.floor((p.y + p.h / 2) / TILE);
    for (let i = 0; i < SPAWN_TRIES; i++) {
      const tx = ptx + g.rng.int(-REGION_TILES.w >> 1, REGION_TILES.w >> 1), ty = pty + g.rng.int(-REGION_TILES.h >> 1, REGION_TILES.h >> 1);
      if (Math.abs(tx - ptx) < CAMERA_TILES.w / 2 && Math.abs(ty - pty) < CAMERA_TILES.h / 2) continue;
      if (!w.inBounds(tx, ty) || g.npcManager.insideHouse(tx, ty)) continue;
      const spot = this.classify(tx, ty);
      if (spot) return spot;
    }
    return null;
  }

  /** Query. What a tile offers: earth (solid), water, or open air that is also ground when a floor is within FLOOR_SCAN_TILES below. */
  classify(tx, ty) {
    const g = this.game, w = g.world, kinds = new Set();
    let floorY = 0;
    if (w.isSolid(tx, ty)) kinds.add("earth");
    else if (w.liq[w.idx(tx, ty)] > WATER_MIN_AMOUNT && w.liqType[w.idx(tx, ty)] === LIQ.WATER) kinds.add("water");
    else {
      kinds.add("air");
      for (let d = 1; d <= FLOOR_SCAN_TILES; d++) {
        if (w.isSolid(tx, ty + d) || w.isPlatform(tx, ty + d)) { kinds.add("ground"); floorY = (ty + d) * TILE; break; }
        if (w.liq[w.idx(tx, ty + d)] > WATER_MIN_AMOUNT) break;
      }
    }
    return {tx, ty, biome: biomeAt(w, tx, ty), depth: ty / w.height, night: g.isNight(), tier: g.tier(), kinds, floorY};
  }

  /** Command. Remove creatures that are far from the player and off camera, out of the world, or out of their time of day and off camera. */
  despawnPass() {
    const g = this.game, p = g.player, px = p.x + p.w / 2, py = p.y + p.h / 2;
    const worldBottom = g.world.height * TILE;
    for (const e of g.enemies) {
      if (e.kind !== "creature" || e.dead || e.persistent) continue;
      const dx = Math.abs(e.x + e.w / 2 - px) / TILE, dy = Math.abs(e.y + e.h / 2 - py) / TILE;
      const visible = dx < CAMERA_TILES.w / 2 && dy < CAMERA_TILES.h / 2;
      const far = Math.hypot(dx, dy) > DESPAWN_TILES;
      const wrongTime = !visible && e.def.spawn.weight > 0 && this.offTime(e);
      if (e.y > worldBottom || (far && !visible) || (wrongTime && g.rng.chance(OFF_TIME_DESPAWN_CHANCE))) { e.dead = true; e.noDrops = true; e.counted = true; }
    }
  }

  /** Query. Has the creature's time of day (day or night) ended? Only surface creatures care: underground ones spawn at any hour. */
  offTime(e) {
    const t = e.def.spawn.time, night = this.game.isNight();
    return (t === "day" && night) || (t === "night" && !night);
  }
}
