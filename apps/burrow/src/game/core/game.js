/**
 * The Game: owns the world, the player, every entity list and the managers (spawner, NPCs, bosses, events), and advances them with a fixed step.
 * DOM-free: the renderer, audio and UI only read it and listen to `game.on(...)`. Tests build a Game in Node and drive `update(DT)` directly.
 *
 * Events emitted (listeners get one data object): sfx {key, x, y, vol?}, text {x, y, text, color, size}, shake {amount, time}, message {text, color},
 * openChest {x, y, idx}, openCrafting {station}, readSign {x, y, text, idx}, talk {npc}, steam {x, y}, boss {state, boss}, died {cause}, respawned {}, kill {entity}.
 */
import {rng as makeRng, hashString} from "../rng.js";
import {TILES, WALLS, T} from "../data/tiles.js";
import {DT, TILE, LIQ} from "../consts.js";
import {WorldSim} from "./worldsim.js";
import {Particles} from "./particles.js";
import {createPlayer, updatePlayer, refreshStats, PLAYER_H, RESPAWN_SECONDS} from "./player.js";
import {updateProjectiles} from "./projectiles.js";
import {hurtCreature, hurtPlayer, mitigate} from "./combat.js";
import {ITEM} from "../data/items.js";
import {BUFFS} from "../data/buffs.js";
import {DAY_SECONDS} from "../world/lighting.js";
import {breakTile, toggleDoor} from "./tiles.js";
import {boxesOverlap, moveBody} from "./physics.js";
import {interact, applyBuff} from "./useitem.js";
import {updateCreatures, spawnCreature, spawnMinion as spawnMinionEntity} from "./creatures.js";
import {Spawner} from "./spawner.js";
import {NpcManager} from "./npcs.js";
import {BossManager} from "./bosses/index.js";
import {EventManager} from "./events.js";

export const START_HOUR = 8;
const DROP_PICKUP_RANGE = 26;  // px from the player's centre at which a dropped item is picked up
const DROP_GRAVITY = 900, DROP_MAX_FALL = 420, DROP_LIFETIME = 600, DROP_MERGE_RANGE = 14;
const DROP_PICKUP_DELAY = 0.45;
const MAGNET_SPEED = 360;
const TEXT_LIFE = 0.9, TEXT_RISE = 38;
const SHAKE_DECAY = 6;
const STARTER_KIT = [["flint_pick", 1], ["flint_axe", 1], ["flint_hammer", 1], ["hazel_blade", 1], ["torch", 10]];
export const EXPLORE_CELL = 4;  // tiles per side of one explored-map cell: the world map is revealed in 4 x 4 tile blocks
const EXPLORE_SHIFT = Math.log2(EXPLORE_CELL);
const EXPLORE_RADIUS_X = 38, EXPLORE_RADIUS_Y = 24;  // tiles around the player that count as seen (a bit more than the screen)
const EXPLORE_EVERY_TICKS = 10;
const COIN_VALUES = {"copper": 1, "silver": 100, "gold": 10000};
const DEATH_COIN_LOSS = 0.5;  // fraction of coins dropped on death

export class Game {
  /**
   * @param {import("../world/world.js").World} world
   * @param {{seed?: number, name?: string, creative?: boolean}} [opt]
   */
  constructor(world, opt = {}) {
    this.world = world;
    this.rng = makeRng(hashString("play") ^ (opt.seed ?? world.seed));
    this.listeners = new Map();
    this.nextId = 1;
    this.tickCount = 0;
    this.time = {hour: START_HOUR, day: 1, seconds: 0};
    this.creative = !!opt.creative;
    this.paused = false;
    this.walls = WALLS;
    this.flags = {};  // progression: beat_vigil ... plus event state
    this.enemies = [];
    this.npcs = [];
    this.minions = [];
    this.projectiles = [];
    this.drops = [];
    this.lastDeath = null;  // {cause, lost coins} of the latest death, for the death screen
    this.texts = [];
    this.lights = [];
    this.tileDamage = new Map();
    this.shake = {amount: 0, time: 0};
    this.particles = new Particles();
    this.sim = new WorldSim(world, this.rng, (type, data) => this.emit(type, data));
    this.player = createPlayer(opt.name ?? "Digger", world.meta.spawn);
    this.spawner = new Spawner(this);
    this.npcManager = new NpcManager(this);
    this.bosses = new BossManager(this);
    this.events = new EventManager(this);
    this.on("text", d => this.texts.push({...d, vy: -TEXT_RISE, life: TEXT_LIFE, max: TEXT_LIFE}));
    this.on("shake", d => { this.shake.amount = Math.max(this.shake.amount, d.amount); this.shake.time = Math.max(this.shake.time, d.time); });
    this.stats = {kills: 0, deaths: 0, blocksMined: 0};
    this.exploredW = Math.ceil(world.width / EXPLORE_CELL);
    this.explored = new Uint8Array(this.exploredW * Math.ceil(world.height / EXPLORE_CELL));  // 1 = seen; drives the world map
    if (!opt.empty) this.giveStarterKit();
  }

  /** Command. Put the starter tools and torches in the player's pack. */
  giveStarterKit() {
    for (const [id, n] of STARTER_KIT) { this.player.inv.add(id, n); this.player.discovered.add(id); }
  }

  // ---- events
  /** Command. Subscribe to an event type. Returns an unsubscribe function. */
  on(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
    return () => this.listeners.set(type, this.listeners.get(type).filter(f => f !== fn));
  }

  /** Command. Send an event to its listeners. */
  emit(type, data) { const l = this.listeners.get(type); if (l) for (const fn of l) fn(data); }

  // ---- time
  /** Query. Is it night (between dusk and dawn)? */
  isNight() { const h = this.time.hour; return h < 5 || h >= 19.5; }

  // ---- the fixed step
  /** Command. Advance the whole game by one fixed step of dt seconds. */
  update(dt = DT) {
    if (this.paused) return;
    this.tickCount++;
    this.lights.length = 0;
    this.time.seconds += dt;
    this.time.hour += (24 * dt) / DAY_SECONDS;
    if (this.time.hour >= 24) { this.time.hour -= 24; this.time.day++; }
    const p = this.player;
    updatePlayer(this, p, dt);
    this.sim.update(Math.floor((p.x + p.w / 2) / TILE), Math.floor((p.y + p.h / 2) / TILE), this.time.hour);
    this.events.update(dt);
    this.spawner.update(dt);
    this.bosses.update(dt);
    this.npcManager.update(dt);
    updateCreatures(this, dt);
    updateProjectiles(this, dt);
    this.updateDrops(dt);
    this.particles.update(dt);
    this.updateTexts(dt);
    this.addPlayerLight();
    if (this.tickCount % EXPLORE_EVERY_TICKS === 0) this.markExplored();
    if (this.shake.time > 0) this.shake.time -= dt; else this.shake.amount = Math.max(0, this.shake.amount - SHAKE_DECAY * dt);
  }

  /** Command. Mark the blocks around the player as seen on the map. */
  markExplored() {
    const p = this.player, w = this.world, cx = Math.floor((p.x + p.w / 2) / TILE), cy = Math.floor((p.y + p.h / 2) / TILE);
    const x0 = Math.max(0, cx - EXPLORE_RADIUS_X) >> EXPLORE_SHIFT, x1 = Math.min(w.width - 1, cx + EXPLORE_RADIUS_X) >> EXPLORE_SHIFT;
    const y0 = Math.max(0, cy - EXPLORE_RADIUS_Y) >> EXPLORE_SHIFT, y1 = Math.min(w.height - 1, cy + EXPLORE_RADIUS_Y) >> EXPLORE_SHIFT;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const dx = (x * EXPLORE_CELL - cx) / EXPLORE_RADIUS_X, dy = (y * EXPLORE_CELL - cy) / EXPLORE_RADIUS_Y;
      if (dx * dx + dy * dy <= 1) this.explored[y * this.exploredW + x] = 1;
    }
  }

  /** Command. The player's own glow from gear (miner's lamp etc.) and the glow of a held light tile. */
  addPlayerLight() {
    const p = this.player, cx = (p.x + p.w / 2) / TILE, cy = (p.y + p.h / 2) / TILE;
    const [r, g, b] = p.stats.light;
    if (r + g + b > 0) this.addLight(cx, cy, [r, g, b]);
    const held = p.inv.slots[p.selected];
    const placed = held && ITEM[held.id]?.place;
    const glow = placed && TILES[T[placed]]?.light;
    if (glow) this.addLight(cx, cy, glow);
  }

  /** Command. Add a dynamic light for this frame; tile coordinates, colour [r, g, b] 0..1. */
  addLight(tx, ty, rgb) { this.lights.push({x: tx, y: ty, r: rgb[0], g: rgb[1], b: rgb[2]}); }

  // ---- drops and coins
  /** Command. Drop an item entity at a point (px) with an initial velocity. Merges with a close drop of the same item. */
  dropItem(id, n, x, y, vx = 0, vy = 0) {
    if (!ITEM[id]) throw new Error(`dropItem: unknown item "${id}"`);
    this.drops.push({kind: "drop", id: this.nextId++, item: {id, n}, x: x - 5, y: y - 5, w: 10, h: 10, vx, vy, age: 0, delay: DROP_PICKUP_DELAY, onGround: false});
  }

  /** Command. Give coins to the player with a pop-up at (x, y). */
  addCoins(n, x, y) {
    this.player.coins += n;
    this.emit("text", {x, y, text: `+${n}c`, color: "#ffd84a", size: 1});
    this.emit("sfx", {key: "coin", x, y, vol: 0.5});
  }

  /** Command. Move, age and collect dropped items. */
  updateDrops(dt) {
    const p = this.player, pcx = p.x + p.w / 2, pcy = p.y + p.h / 2, w = this.world;
    for (const d of this.drops) {
      d.age += dt; d.delay -= dt;
      const dcx = d.x + 5, dcy = d.y + 5, dist = Math.hypot(dcx - pcx, dcy - pcy);
      const magnet = (p.stats.magnet + 1.5) * TILE;
      if (!p.dead && d.delay <= 0 && dist < magnet && p.inv.canFit(d.item.id, 1)) {
        const k = MAGNET_SPEED * dt / Math.max(dist, 1);
        d.x -= (dcx - pcx) * Math.min(1, k * 2); d.y -= (dcy - pcy) * Math.min(1, k * 2);
        d.vx = 0; d.vy = 0;
      } else {
        d.vy = Math.min(DROP_MAX_FALL, d.vy + DROP_GRAVITY * dt);
        d.vx *= d.onGround ? 0.8 : 0.995;
        const body = {x: d.x, y: d.y, w: d.w, h: d.h, vx: d.vx, vy: d.vy, onGround: d.onGround};
        const liq = w.liquidAt(Math.floor(dcx / TILE), Math.floor(dcy / TILE));
        if (liq.amount > 60) { d.vy *= 0.9; d.vy -= 400 * dt; }
        moveItem(w, body, d.vx * dt, d.vy * dt);
        d.x = body.x; d.y = body.y; d.vx = body.vx; d.vy = body.vy; d.onGround = body.onGround;
        if (liq.type === LIQ.LAVA && liq.amount > 60 && ITEM[d.item.id]?.rarity < 3) d.age = DROP_LIFETIME;  // lava burns common items
      }
      if (!p.dead && d.delay <= 0 && Math.hypot(d.x + 5 - pcx, d.y + 5 - pcy) < DROP_PICKUP_RANGE * 0.7) this.pickUp(d);
    }
    this.drops = this.drops.filter(d => d.item.n > 0 && d.age < DROP_LIFETIME && d.y < this.world.height * TILE);
    if (this.tickCount % 30 === 0) this.mergeDrops();
  }

  /** Command. Pick up what fits of a drop. */
  pickUp(d) {
    const left = this.player.inv.add(d.item.id, d.item.n);
    const got = d.item.n - left;
    if (got > 0) {
      d.item.n = left;
      this.emit("sfx", {key: "pickup", x: d.x, y: d.y, vol: 0.5});
      this.emit("text", {x: d.x, y: d.y - 6, text: `${ITEM[d.item.id].name}${got > 1 ? ` x${got}` : ""}`, color: "#e8f0ff", size: 0.8});
      this.player.discovered.add(d.item.id);
      this.emit("picked", {id: d.item.id, n: got});
    }
  }

  /** Command. Merge nearby drops of the same item so a mined vein is not a hundred entities. */
  mergeDrops() {
    const list = this.drops;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.item.n <= 0) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.item.n > 0 && b.item.id === a.item.id && Math.abs(a.x - b.x) < DROP_MERGE_RANGE && Math.abs(a.y - b.y) < DROP_MERGE_RANGE) { a.item.n += b.item.n; b.item.n = 0; }
      }
    }
  }

  /** Command. Age and move floating texts. */
  updateTexts(dt) {
    for (const t of this.texts) { t.life -= dt; t.y += t.vy * dt; t.vy *= 0.94; }
    this.texts = this.texts.filter(t => t.life > 0);
  }

  // ---- player services used by combat, hazards and items
  /** Command. Heal the player (capped), with a pop-up. */
  healPlayer(n) {
    const p = this.player;
    const before = p.hp;
    p.hp = Math.min(p.stats.maxHpTotal, p.hp + n);
    if (p.hp > before) this.emit("text", {x: p.x + p.w / 2, y: p.y - 4, text: `+${p.hp - before}`, color: "#7aff9a", size: 1});
  }

  /** Command. Damage that ignores defense and iframes (burning, poison, falls): the plain amount. */
  damagePlayerPlain(n, source) { this.hurtPlayerRaw(n, source); }

  /** Command. Subtract hit points directly (no iframes, no defense) and kill at zero. */
  hurtPlayerRaw(n, source) {
    const p = this.player;
    if (p.dead || p.invulnerable || this.creative) return;
    p.hp -= n;
    p.lastHurtBy = source;
    p.hpDelay = 5;
    this.emit("text", {x: p.x + p.w / 2, y: p.y - 4, text: String(n), color: "#ff8a5a", size: 1});
    if (p.hp <= 0) this.killPlayer(source);
  }

  /** Command. Hurt the player from a source with the normal rules. Returns damage taken (0 when avoided). */
  hurtPlayerSource(hit) { return this.creative ? 0 : hurtPlayer(this, hit); }

  /** Command. Add a debuff to a creature or the player. */
  applyDebuff(target, key, seconds) {
    if (target === this.player) { applyBuff(this, this.player, key, seconds); return; }
    target.debuffs = target.debuffs ?? new Map();
    target.debuffs.set(key, {t: seconds});
  }

  /** Command. The player dies: drops coins, starts the respawn timer, tells listeners. */
  killPlayer(cause) {
    const p = this.player;
    if (p.dead) return;
    p.dead = true; p.hp = 0; p.respawn = RESPAWN_SECONDS; p.deaths++; this.stats.deaths++;
    p.hook = null; p.recall = null;
    const lost = Math.floor(p.coins * DEATH_COIN_LOSS);
    this.lastDeath = {cause, lost};
    if (lost > 0) { p.coins -= lost; this.emit("text", {x: p.x, y: p.y - 10, text: `-${lost} coins`, color: "#ffd84a", size: 1}); }
    this.particles.burst(p.x + p.w / 2, p.y + p.h / 2, 30, {colors: ["#e8f0ff", "#8aa0c8", "#ffffff"], speed: 160, grav: 500, life: 1, size: 3});
    this.emit("sfx", {key: "death", x: p.x, y: p.y});
    this.emit("died", {cause});
    this.bosses.onPlayerDeath();
  }

  /** Command. Bring the player back at the spawn point with full health. */
  respawnPlayer() {
    const p = this.player;
    p.dead = false; p.hp = p.stats.maxHpTotal; p.mana = p.stats.maxManaTotal; p.iframes = 2; p.buffs.clear(); p.statsDirty = true;
    this.teleportPlayer(p.spawnTile.x * TILE + 1, p.spawnTile.y * TILE - PLAYER_H);
    this.emit("respawned", {});
  }

  /** Command. Move the player to a world position (px, top-left). */
  teleportPlayer(x, y) {
    const p = this.player;
    p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.fallTop = y;
    this.particles.burst(x + p.w / 2, y + p.h / 2, 16, {colors: ["#9ad8ff", "#ffffff"], speed: 90, life: 0.6, add: true});
    this.emit("sfx", {key: "teleport", x, y});
  }

  // ---- world actions
  /** Command. Open or close a door (used by walking into it). */
  toggleDoor(tx, ty) { return toggleDoor(this, tx, ty); }

  /** Command. Right click interaction. */
  interact() { return interact(this, this.player); }

  /** Command. An NPC was clicked: tell the UI. */
  talkTo(npc) { this.emit("talk", {npc}); }

  /** Command. Mine (break) a tile as the player would. */
  breakTile(tx, ty) { this.stats.blocksMined++; return breakTile(this, tx, ty); }

  /**
   * Command. An explosion: damages creatures (and the player when `owner` is "enemy" or the blast is friendly-fire), optionally breaks tiles.
   *
   * @param {number} x centre px
   * @param {number} y centre px
   * @param {number} radius tiles
   * @param {number} dmg damage at the centre; falls off linearly to half at the edge
   * @param {{kb?: number, tiles?: boolean, owner?: "player"|"enemy", source?: string}} [o]
   */
  explode(x, y, radius, dmg, o = {}) {
    const r = radius * TILE;
    this.emit("sfx", {key: "explode", x, y});
    this.emit("shake", {amount: Math.min(10, 2 + radius), time: 0.25});
    this.particles.burst(x, y, 26, {colors: ["#ffb347", "#ff7a2a", "#ffe08a", "#555555"], speed: r * 3, life: 0.7, size: 3, grav: -40, add: true});
    this.particles.burst(x, y, 12, {colors: ["#444444", "#666666"], speed: r * 1.5, life: 1, size: 4, grav: -60});
    const targets = o.owner === "enemy" ? [] : this.enemies;
    for (const e of targets) {
      if (e.dead || e.friendly || e.untouchable) continue;
      const d = Math.hypot(e.x + e.w / 2 - x, e.y + e.h / 2 - y);
      if (d > r + Math.max(e.w, e.h) / 2) continue;
      hurtCreature(this, e, {dmg: Math.round(dmg * (1 - 0.5 * Math.min(1, d / r))), kb: o.kb ?? 2, fromX: x, source: o.source});
    }
    const p = this.player, pd = Math.hypot(p.x + p.w / 2 - x, p.y + p.h / 2 - y);
    if (pd < r && !p.dead) this.hurtPlayerSource({dmg: Math.round(dmg * (o.owner === "enemy" ? 1 : 0.5) * (1 - 0.5 * pd / r)), fromX: x, kb: 2, source: o.source ?? "an explosion"});
    if (o.tiles) {
      const cx = Math.floor(x / TILE), cy = Math.floor(y / TILE), rr = Math.ceil(radius);
      for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const id = this.world.get(cx + dx, cy + dy);
        if (id === 0) continue;
        const def = TILES[id];
        if (def.hard > 400 || def.minPick > 100 || def.tags?.includes("altar") || def.tags?.includes("vault")) continue;
        breakTile(this, cx + dx, cy + dy, {quiet: true});
      }
    }
  }

  // ---- creatures
  /** Command. Spawn an enemy by creature key at a world position (px, centre-bottom). */
  spawnEnemy(key, x, y, opt) { return spawnCreature(this, key, x, y, opt); }

  /** Command. Add a friendly minion. */
  spawnMinion(key, x, y, dmg, slots, duration) { return spawnMinionEntity(this, key, x, y, dmg, slots, duration); }

  /** Query. Summon slots in use. */
  minionSlotsUsed() { return this.minions.filter(m => !m.dead).reduce((n, m) => n + (m.slots ?? 1), 0); }

  /** Query. Brightness 0..1 at a tile if the renderer's light field is attached (else 1). */
  brightnessAt(tx, ty) { return this.lightField ? this.lightField.brightness(tx, ty) : 1; }

  /** Command. Mark a progress flag (boss beaten etc.) and tell listeners. */
  setFlag(key, value = true) { this.flags[key] = value; this.emit("flag", {key, value}); }

  /** Query. The player's current tier (1 + number of bosses beaten, capped at 8). */
  tier() { return Math.min(8, 1 + Object.keys(this.flags).filter(k => k.startsWith("beat_")).length); }
}

/** Command. Move a dropped item with simple collision (a thin wrapper over moveBody that never climbs). */
function moveItem(world, body, dx, dy) { moveBody(world, body, dx, dy, {stepUp: 0}); }

export {DT, TILE, refreshStats, mitigate, BUFFS, boxesOverlap, COIN_VALUES};
