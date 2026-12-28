/**
 * BossManager: summons, the fight state, the arena rule, phase changes, enrage, the death sequence, win and loss. One fight at a time.
 *
 * The fight owns a main entity (`fight.main`, key = the boss key) and parts (`main.parts` plus anything added with `addEntity`). Each boss module
 * (core/bosses/<key>.js) exports `spawn(game, x, y, def)` returning the main entity; the manager adds it and its parts to `game.enemies`.
 * The creature glue (core/creatures.js) calls `entity.update(game, dt)` for boss entities and applies contact damage from `entity.damage` and `entity.dmgMul`.
 *
 * Arena rule: no world blocks are changed. The fight has a rectangle `arena` {x, y, rx, ry} (px, centre and half sizes). Outside its left and right
 * walls and above its ceiling the player is pushed back (and Recall is cancelled) until the fight ends; the walls are drawn as glowing columns.
 * Healing rule: natural regeneration is held off during a fight (potions, gear regeneration and life steal still work).
 *
 * UI contract: `hud()` {name, title, hp, maxHp, phase, key, enraged, music} or null; `darkness()` 0..1; `storm()` 0..1; `wind()` px/s push on the player (signed);
 * `hazards()` the live danger zones; `drawFx(batch, time)` queues zones and arena walls (called by every boss's own draw).
 * Events: `boss {state: "start" | "phase" | "end", boss, phase?, won?}`, `message`, `shake`, `sfx`. sfx keys used: boss_roar, boss_phase, boss_hit,
 * boss_part_die, boss_death_rumble, boss_enrage, arena_push, boss_summon.
 */
import {BOSSES, totalPool} from "../../data/bosses.js";
import {ITEM} from "../../data/items.js";
import {killCreature} from "../combat.js";
import {spawnProjectile} from "../projectiles.js";
import {biomeAt, BIOME_TAGS} from "../../world/biomes.js";
import {LIQ, TILE} from "../../consts.js";
import {ZoneSystem} from "./zones.js";
import {centerOf, groundYBelow, sfx, shake, message, puff, shockRing, cancelScript, shoot, angleBetween, pushPlayerX} from "./helpers.js";
import * as vigil from "./vigil.js";
import * as tunnelmaw from "./tunnelmaw.js";
import * as amberwing from "./amberwing.js";
import * as rimeheart from "./rimeheart.js";
import * as gearwright from "./gearwright.js";
import * as pyrrhos from "./pyrrhos.js";
import * as sovereign from "./sovereign.js";

const MODULES = {vigil, tunnelmaw, amberwing, rimeheart, gearwright, pyrrhos, sovereign};

const INTRO_SECONDS = 2.2;  // the boss rises and roars; everything is paused and unhurtable (readable entrance)
const ROAR_SECONDS = 1.6;  // phase change: short invulnerable roar before the new pattern starts
const DEATH_SECONDS = 2.6;  // the death throes before the drops fall
const DEATH_BURST_EVERY = 0.11;  // seconds between explosions on the dying boss
const LEAVE_SECONDS = 2.4;  // after the player dies the boss floats off for this long
const ENRAGE_RANGE_TILES = 24;  // the player further than this from the boss for ENRAGE_AFTER seconds enrages it (no fleeing and sniping forever)
const ENRAGE_AFTER = 3, ENRAGE_CALM_RANGE_TILES = 14, ENRAGE_DAMAGE = 1.4, ENRAGE_SPEED = 1.35, ENRAGE_VOLLEY_EVERY = 2.4;
const ABANDON_ARENAS = 3;  // the player this many arena half-widths away (a teleport) abandons the fight; the boss leaves
const PUSH_ACCEL = 2800;  // px/s^2 inward at the arena wall: stronger than the player's run acceleration so the wall holds
const WALL_FADE_TILES = 10;  // arena walls show when the player is this close
const WALL_DOT_SPACING = 12;  // px between glow dots on a wall
const WALL_COLOR = [1, 0.8, 0.5];
const STAND_OFF_TILES = 14;  // how far from the player a summoned boss appears
const SITE_RANGE_TILES = 60;  // a boss with a built arena uses it when the player is this close
const VIA_LAVA_REACH_TILES = 12, LAVA_MIN = 60;  // Warden's Brand: the cursor must be on lava (0..255 amount) within this reach
const ALTAR_REACH_TILES = 14;  // the Sovereign Idol works this close to the altar
const LEAVES_DAMAGE = 0.6, LEAVES_FLOOR_TILES = 3;  // a spit pool's damage share and how close to the floor a shot must end to leave a pool
const HEAL_HOLD_SECONDS = 1;  // natural regeneration waits this long after any frame of a fight (see header)
const HINTS = {
  vigil: "Carved in the stone: a lantern, an open eye, a night sky.", tunnelmaw: "Carved in the stone: a long worm, and rock that shakes.", amberwing: "Carved in the stone: a crowned bee in a ring of honey.",
  rimeheart: "Carved in the stone: a giant of ice with a window in its chest.", gearwright: "Carved in the stone: a wheel with one eye, under a night sky.", pyrrhos: "Carved in the stone: a knight standing in fire.",
  sovereign: "Carved in the stone: a crown with nothing under it.",
};
const ALTAR_NEEDS = {sovereign_altar: "sovereign_idol", warden_brazier: "warden_brand"};

export class BossManager {
  /** @param {object} game */
  constructor(game) {
    this.game = game;
    this.fight = null;
    this.zones = new ZoneSystem();
    this.watched = [];  // enemy projectiles that leave a pool where they end
    this.fx = {darkness: 0, storm: 0, wind: 0};  // set by the boss modules each frame, read by the renderer through darkness(), storm(), wind()
  }

  // ---------------------------------------------------------------- queries used by the UI, the spawner and the modules

  /** Query. The live boss (main entity) or null. The spawner stops spawning while this is set. */
  get active() { return this.fight && !this.fight.over ? this.fight.main : null; }

  /** Query. Boss bar data {name, title, hp, maxHp, phase, key, enraged, music} or null. hp sums the parts that share the bar. */
  hud() {
    const f = this.fight;
    if (!f || f.over) return null;
    const pool = this.poolEntities(f);
    return {name: f.def.name, title: f.def.title, hp: Math.max(0, pool.reduce((s, e) => s + Math.max(0, e.hp), 0)), maxHp: pool.reduce((s, e) => s + e.maxHp, 0), phase: f.phase, key: f.key, enraged: f.enraged, music: f.def.music};
  }

  /** Query. Extra darkness 0..1 the renderer should add (Vigil's lights-out, Sovereign's blackout). */
  darkness() { return this.fx.darkness; }

  /** Query. Blizzard strength 0..1 (Rimeheart's phase 2): cuts the view like the weather storm. */
  storm() { return this.fx.storm; }

  /** Query. Horizontal wind push on the player, px/s, signed (positive pushes right). */
  wind() { return this.fx.wind; }

  /** Query. The danger zones live right now (see ZoneSystem.view): the bot test reads these the way a player reads the telegraphs. */
  hazards() { return this.zones.view(); }

  /** Query. Damage number of a boss attack: the boss's table value ("light", "medium", "heavy") times `mult`, times the enrage bonus. */
  dmg(kind, mult = 1) {
    const f = this.fight;
    return Math.max(1, Math.round(f.def.damage[kind] * mult * (f.enraged ? ENRAGE_DAMAGE : 1)));
  }

  /** Query. Speed multiplier the modules apply to their movement (enrage). */
  speed() { return this.fight?.enraged ? ENRAGE_SPEED : 1; }

  /** Query. Alive entities whose hit points make up the boss bar (the main entity unless the module lists more). */
  poolEntities(f) { return f.main.poolOf ? f.main.poolOf(this.game) : [f.main]; }

  /** Query. The fight arena {x, y, rx, ry} (px) or null. */
  arena() { return this.fight && !this.fight.over ? this.fight.arena : null; }

  // ---------------------------------------------------------------- summoning

  /**
   * Command. Try to start a fight from a summon item. Checks time, area, a running fight and the item's special rule; consumes nothing (the caller does).
   * Tells the player why it did not work.
   *
   * @param {object} itemDef item with {boss, area, time, via?}
   * @param {object} player
   * @param {{skipVia?: boolean}} [o] skipVia: the brazier replaces throwing the brand into lava
   * @returns {boolean} true when a boss appeared
   */
  trySummon(itemDef, player, o = {}) {
    const game = this.game, def = BOSSES[itemDef.boss];
    if (!def) throw new Error(`summon item "${itemDef.key}" names unknown boss "${itemDef.boss}"`);
    if (this.active) { message(game, "Something is already fighting you.", "#e0c8a0"); return false; }
    if (player.dead) return false;
    if (itemDef.time === "night" && !game.isNight()) { message(game, "It only answers at night.", "#e0c8a0"); return false; }
    const problem = this.areaProblem(itemDef.area, player);
    if (problem) { message(game, problem, "#e0c8a0"); return false; }
    if (itemDef.via === "lava" && !o.skipVia && !this.aimsAtLava(player)) { message(game, "Aim it at lava and use it.", "#e0c8a0"); return false; }
    const point = this.spawnPoint(def, player);
    if (!point) { message(game, "There is no room for it here.", "#e0c8a0"); return false; }
    this.startFight(def, point);
    return true;
  }

  /** Query. Why the area rule fails for the player ("" when it holds). Areas: null (anywhere), surface, underground, frost, amberhive, cinderdeep, vault_altar. */
  areaProblem(area, player) {
    if (area === null || area === undefined) return "";
    const g = this.game, c = centerOf(player), tx = Math.floor(c.x / TILE), ty = Math.floor(c.y / TILE), biome = biomeAt(g.world, tx, ty);
    switch (area) {
      case "surface": return BIOME_TAGS[biome].includes("surface") ? "" : "Use it on the surface.";
      case "underground": return BIOME_TAGS[biome].includes("underground") ? "" : "Use it underground.";
      case "frost": return biome === "frost" ? "" : "Use it in the Frostfield, on the snow.";
      case "amberhive": return biome === "amberhive" ? "" : "Use it inside the Amberhive.";
      case "cinderdeep": return biome === "cinderdeep" ? "" : "Use it in the Cinderdeep.";
      case "vault_altar": {
        const site = g.world.meta.bossSites?.sovereign_altar;
        return site && Math.hypot(site.x * TILE - c.x, site.y * TILE - c.y) < ALTAR_REACH_TILES * TILE ? "" : "Use it next to the Sovereign altar in the big vault.";
      }
      default: throw new Error(`unknown summon area "${area}"`);
    }
  }

  /** Query. Is the player's cursor on lava within reach? (the Warden's Brand is thrown into it) */
  aimsAtLava(player) {
    const w = this.game.world, tx = Math.floor(player.input.aimX / TILE), ty = Math.floor(player.input.aimY / TILE), c = centerOf(player);
    if (Math.hypot((tx + 0.5) * TILE - c.x, (ty + 0.5) * TILE - c.y) > VIA_LAVA_REACH_TILES * TILE) return false;
    const l = w.liquidAt(tx, ty);
    return l.type === LIQ.LAVA && l.amount > LAVA_MIN;
  }

  /**
   * Query. Where the boss appears and which arena it uses: {x, y (centre px), arena: {x, y, rx, ry}} or null when there is no room.
   * Bosses with a built arena (queen's chamber, Warden's hall, Sovereign's hall) use it when the player is close to it.
   */
  spawnPoint(def, player) {
    const g = this.game, c = centerOf(player), sites = g.world.meta.bossSites ?? {};
    const siteKey = {amberwing: "amberhive_queen", pyrrhos: "warden_hall", sovereign: "sovereign_altar"}[def.key];
    const site = siteKey && sites[siteKey] ? {x: sites[siteKey].x * TILE + TILE / 2, y: sites[siteKey].y * TILE} : null;
    const arena = (x, y) => ({x, y, rx: def.arena.rx * TILE, ry: def.arena.ry * TILE});
    if (site && Math.hypot(site.x - c.x, site.y - c.y) < SITE_RANGE_TILES * TILE) return {x: site.x, y: site.y, arena: arena(site.x, site.y + (def.arenaShift ?? 0) * TILE)};
    if (def.key === "pyrrhos" || def.key === "sovereign") return null;  // these two only fight in their halls
    const side = c.x < g.world.width * TILE / 2 ? 1 : -1, standOff = STAND_OFF_TILES * TILE;
    if (def.key === "rimeheart") {
      for (const dir of [side, -side]) {
        const x = c.x + dir * standOff, gy = groundYBelow(g, x, c.y - 8 * TILE, 24);
        if (gy !== null) return {x, y: gy, arena: arena(c.x, c.y)};
      }
      return null;
    }
    const offsets = {vigil: [side * 8, -12], tunnelmaw: [side * 22, 9], amberwing: [side * 10, -8], gearwright: [side * 10, -13]}[def.key];
    return {x: c.x + offsets[0] * TILE, y: c.y + offsets[1] * TILE, arena: arena(c.x, c.y)};
  }

  /** Command. Start the fight: create the entities, register them, announce. */
  startFight(def, point) {
    const game = this.game, mod = MODULES[def.key];
    if (!mod) throw new Error(`no boss module for "${def.key}"`);
    const main = mod.spawn(game, point.x, point.y, def);
    this.fight = {key: def.key, def, main, entities: [], arena: point.arena, t: 0, phase: 1, intro: INTRO_SECONDS, roar: 0, over: false, dying: null, leaving: 0, farTime: 0, enraged: false, volley: 0, warnedWall: false};
    this.zones.clear();
    this.watched = [];
    this.addEntity(main);
    for (const part of main.parts ?? []) this.addEntity(part);
    this.setPaused(true);
    message(game, def.lines.start, "#ffd8a0");
    sfx(game, "boss_roar", main);
    shake(game, 6, INTRO_SECONDS);
    game.emit("boss", {state: "start", boss: main});
  }

  /** Command. Put an entity (main, part, guard...) into the world and the fight. Registers the main entity's death handling. */
  addEntity(e) {
    const f = this.fight;
    e.fight = f.key;
    if (e === f.main) {
      const own = e.onHurt;
      e.onHurt = (g, dealt, hit) => { own?.(g, dealt, hit); if (e.hp <= 0 && !e.dying && !f.dying) this.beginDeath(); };
      e.onDeath = () => this.finish(true);
    }
    this.game.enemies.push(e);
    f.entities.push(e);
    return e;
  }

  // ---------------------------------------------------------------- altars and shrines

  /**
   * Command. Right click on an altar, brazier or shrine tile. With the matching summon item selected it starts the fight (and uses the item up);
   * otherwise it says what is missing. Returns true when handled.
   */
  interactAltar(tileDef, origin, player) {
    const game = this.game, need = ALTAR_NEEDS[tileDef.key];
    if (tileDef.key === "shrine_obelisk") { message(game, HINTS[this.nextBoss()] ?? "The carvings have gone smooth.", "#9affd8"); return true; }
    if (!need) { message(game, "A dusty altar. It has a dip for an offering.", "#c8d8ff"); return true; }
    const held = player.inv.slots[player.selected];
    if (!held || held.id !== need) { message(game, `It wants a ${ITEM[need].name}. Hold one and right click.`, "#e0c8a0"); return true; }
    const def = ITEM[need];
    if (this.trySummon(def, player, {skipVia: true}) && !game.creative) { held.n--; if (held.n <= 0) player.inv.slots[player.selected] = null; }
    return true;
  }

  /** Query. The first boss in tier order that has not been beaten (the shrine's hint is about it); null when all are. */
  nextBoss() { return Object.keys(BOSSES).find(k => !this.game.flags[`beat_${k}`]) ?? null; }

  // ---------------------------------------------------------------- the frame

  /** Command. Advance the fight by dt seconds. Called by Game.update before the creature step. */
  update(dt) {
    const f = this.fight, game = this.game;
    if (!f) { this.fadeFx(dt); return; }
    if (f.over) { this.fight = null; this.fadeFx(dt); return; }
    f.t += dt;
    if (f.leaving > 0) { this.updateLeaving(dt); return; }
    if (f.dying) { this.updateDying(dt); return; }
    if (f.intro > 0) { f.intro -= dt; if (f.intro <= 0) this.setPaused(false); }
    else if (f.roar > 0) { f.roar -= dt; if (f.roar <= 0) this.setPaused(false); }
    else this.checkPhase();
    this.keepPlayerInside(dt);
    this.checkEnrage(dt);
    this.zones.update(game, dt);
    this.updateWatched();
    this.holdRegeneration();
    this.applyWind(dt);
    this.checkAbandoned();
  }

  /** Command. The blizzard's wind drifts the player sideways (running against it still works, just slower). */
  applyWind(dt) {
    pushPlayerX(this.game, this.fx.wind, dt);
  }

  /** Command. Pause or resume every attack script and make the bosses unhurtable while paused (intro and roars). */
  setPaused(paused) {
    for (const e of this.fight.entities) { e.paused = paused; e.invulnerable = paused; }
  }

  /** Command. Move toward 0 when no fight runs. */
  fadeFx(dt) {
    const fx = this.fx;
    for (const k of Object.keys(fx)) fx[k] = Math.abs(fx[k]) < 0.01 ? 0 : fx[k] - Math.sign(fx[k]) * Math.min(Math.abs(fx[k]), dt * 1.5);
    this.zones.clear();
  }

  /** Command. Start phase 2 or 3 when the pool has dropped far enough (or the module's own rule says so). */
  checkPhase() {
    const f = this.fight, pool = this.poolEntities(f);
    const frac = pool.reduce((s, e) => s + Math.max(0, e.hp), 0) / pool.reduce((s, e) => s + e.maxHp, 0);
    const [p2, p3] = f.def.phaseAt;
    let target = frac <= p3 ? 3 : frac <= p2 ? 2 : 1;
    if (f.main.phaseOf) target = f.main.phaseOf(this.game, target);
    if (target > f.phase) this.enterPhase(target);
  }

  /** Command. Phase change: short invulnerable roar, shake, flash, message, the module's own reaction. */
  enterPhase(n) {
    const f = this.fight, game = this.game, main = f.main, c = centerOf(main);
    f.phase = n;
    for (const e of f.entities) e.phase = n;
    cancelScript(main);
    f.roar = ROAR_SECONDS;
    this.setPaused(true);
    main.roarFlash = 1;
    const colors = f.def.palette[n - 1].map(v => Math.round(v * 255)), hex = `#${colors.map(v => v.toString(16).padStart(2, "0")).join("")}`;
    puff(game, c.x, c.y, 40, [hex, "#ffffff"], 220, {life: 0.9, size: 4});
    shockRing(game, c.x, c.y, 120, [hex, "#ffffff"], 36);
    shake(game, 9, ROAR_SECONDS);
    sfx(game, "boss_phase", main);
    message(game, f.def.lines[`phase${n}`], "#ffd8a0");
    this.zones.clear();
    main.onPhase?.(game, n);
    for (const e of f.entities) if (e !== main) e.onPhase?.(game, n);
    game.emit("boss", {state: "phase", boss: main, phase: n});
  }

  /** Command. Enrage when the player stays far away: faster, harder, and it throws homing sparks at them. */
  checkEnrage(dt) {
    const f = this.fight, game = this.game, p = game.player;
    if (p.dead) return;
    const d = Math.hypot(centerOf(p).x - centerOf(f.main).x, centerOf(p).y - centerOf(f.main).y);
    if (d > ENRAGE_RANGE_TILES * TILE) f.farTime += dt; else if (d < ENRAGE_CALM_RANGE_TILES * TILE) f.farTime = 0;
    if (!f.enraged && f.farTime > ENRAGE_AFTER) { f.enraged = true; message(game, `${f.def.name} is angry that you ran.`, "#ff9a7a"); sfx(game, "boss_enrage", f.main); shake(game, 5, 0.5); }
    if (f.enraged && f.farTime === 0) f.enraged = false;
    if (!f.enraged || f.intro > 0 || f.roar > 0) return;
    f.volley -= dt;
    if (f.volley > 0) return;
    f.volley = ENRAGE_VOLLEY_EVERY;
    const c = centerOf(f.main), a = angleBetween(c, centerOf(p));
    for (const da of [-0.25, 0, 0.25]) shoot(game, f.main, "spark_homing", c.x, c.y, a + da, 260, {dmg: this.dmg("medium", 0.8), life: 3});
  }

  /** Command. The arena rule: walls left and right and a ceiling push the player back, Recall is cancelled. */
  keepPlayerInside(dt) {
    const f = this.fight, p = this.game.player, a = f.arena;
    if (p.dead) return;
    const c = centerOf(p);
    const out = {x: Math.abs(c.x - a.x) > a.rx ? Math.sign(c.x - a.x) : 0, y: c.y < a.y - a.ry ? -1 : 0};
    if (p.recall) { p.recall = null; message(this.game, "Recall will not work during this fight.", "#e0c8a0"); }
    if (!out.x && !out.y) return;
    if (out.x) { p.vx = out.x * p.vx > 0 ? 0 : p.vx; p.vx -= out.x * PUSH_ACCEL * dt; }
    if (out.y) { p.vy = Math.max(p.vy, 0) + PUSH_ACCEL * dt * 0.5; }
    if (!f.warnedWall) { f.warnedWall = true; message(this.game, "The air holds you in until this is over.", "#e0c8a0"); }
    sfx(this.game, "arena_push", p, 0.3);
    this.game.particles.burst(c.x, c.y, 2, {colors: ["#ffd8a0", "#ffffff"], speed: 60, life: 0.4, add: true});
  }

  /** Command. No natural regeneration during the fight (see the header); gear regeneration and potions are untouched. */
  holdRegeneration() { const p = this.game.player; p.hpDelay = Math.max(p.hpDelay, HEAL_HOLD_SECONDS); }

  /** Command. A teleport far from the arena abandons the fight: the boss leaves and the lure is spent. */
  checkAbandoned() {
    const f = this.fight, p = this.game.player;
    if (!p.dead && Math.abs(centerOf(p).x - f.arena.x) > f.arena.rx * ABANDON_ARENAS) { message(this.game, f.def.lines.lose, "#e0c8a0"); this.leave(); }
  }

  // ---------------------------------------------------------------- spit pools

  /** Command. Remember an enemy projectile whose definition has `leaves`: a pool appears where it ends (core/projectiles.js does not do this itself). */
  watch(p) { this.watched.push(p); }

  /** Command. Turn ended watched projectiles into their pools when they ended close to a floor. */
  updateWatched() {
    const game = this.game, f = this.fight;
    for (const p of this.watched) {
      if (!p.dead) continue;
      const gy = groundYBelow(game, p.x, p.y, LEAVES_FLOOR_TILES);
      if (gy === null) continue;
      const def = p.def, pool = spawnProjectile(game, def.leaves, p.x, gy - 5, 0, 0, {owner: "enemy", dmg: Math.max(1, Math.round(p.dmg * LEAVES_DAMAGE)), ownerEntity: f.main, source: f.def.name});
      pool.y = gy - pool.h / 2;
    }
    this.watched = this.watched.filter(p => !p.dead);
  }

  // ---------------------------------------------------------------- death, win and loss

  /** Command. The killing blow landed: hold at 1 hit point and play the death throes, then really die. */
  beginDeath() {
    const f = this.fight, game = this.game, main = f.main;
    main.hp = 1;
    f.dying = {t: DEATH_SECONDS, burst: 0};
    main.dying = true;
    cancelScript(main);
    this.zones.clear();
    for (const p of game.projectiles) if (p.owner === "enemy") p.dead = true;
    for (const e of f.entities) { e.paused = true; e.invulnerable = true; e.dmgMul = 0; }
    for (const e of game.enemies) if (e.fightMinion) { e.dead = true; e.noDrops = true; }
    for (const e of f.entities) if (e !== main && !e.dead) this.dismiss(e);
    sfx(game, "boss_death_rumble", main);
  }

  /** Command. Remove a fight entity with a small burst and no drops. */
  dismiss(e) {
    const c = centerOf(e);
    e.dead = true; e.noDrops = true;
    puff(this.game, c.x, c.y, 14, e.bloodColors, 140);
    sfx(this.game, "explode", e, 0.5);
  }

  /** Command. Death throes: explosions over the body and a growing shake; then the real kill (which rolls the drops and calls `finish`). */
  updateDying(dt) {
    const f = this.fight, game = this.game, main = f.main;
    f.dying.t -= dt; f.dying.burst -= dt;
    this.fx.darkness *= 0.97; this.fx.storm *= 0.97;
    if (f.dying.burst <= 0) {
      f.dying.burst = DEATH_BURST_EVERY;
      const x = main.x + game.rng.next() * main.w, y = main.y + game.rng.next() * main.h;
      puff(game, x, y, 10, main.bloodColors, 160, {life: 0.8, size: 4});
      sfx(game, "explode", {x, y}, 0.4);
      shake(game, 4 + 4 * (1 - f.dying.t / DEATH_SECONDS), 0.2);
      main.flash = 0.12;
    }
    if (f.dying.t > 0) return;
    main.invulnerable = false; main.hp = 0;
    killCreature(game, main);
  }

  /** Command. The fight is over. On a win: the progress flag, messages, the end event. Leftovers of the fight are removed either way. */
  finish(won) {
    const f = this.fight, game = this.game;
    if (!f || f.over) return;
    f.over = true;
    this.zones.clear();
    this.watched = [];
    for (const p of game.projectiles) if (p.owner === "enemy") p.dead = true;
    for (const e of game.enemies) if (e.fightMinion || (e.fight === f.key && e !== f.main)) { e.dead = true; e.noDrops = true; }
    f.main.dead = true;
    if (won) {
      const firstTime = !game.flags[`beat_${f.key}`];
      game.setFlag(`beat_${f.key}`);
      message(game, f.def.lines.win, "#9affb0");
      if (firstTime) message(game, `Tier ${game.tier()} begins.`, "#ffd84a");
      sfx(game, "boss_win", f.main);
    }
    game.emit("boss", {state: "end", boss: f.main, won});
  }

  /** Command. The player died: the boss leaves (it never despawns while the player lives, see DESIGN.md). */
  onPlayerDeath() {
    const f = this.fight;
    if (!f || f.over || f.dying) return;
    message(this.game, f.def.lines.lose, "#e0c8a0");
    this.leave();
  }

  /** Command. Start the leaving sequence: no more attacks, the boss floats off, then the fight ends as lost. */
  leave() {
    const f = this.fight;
    f.leaving = LEAVE_SECONDS;
    this.zones.clear();
    for (const p of this.game.projectiles) if (p.owner === "enemy") p.dead = true;
    for (const e of f.entities) { e.paused = true; e.dmgMul = 0; e.invulnerable = true; }
  }

  /** Command. The leaving sequence: bosses drift up and then vanish without drops. */
  updateLeaving(dt) {
    const f = this.fight;
    f.leaving -= dt;
    for (const e of f.entities) { e.y -= 60 * dt; e.alpha = Math.max(0, f.leaving / LEAVE_SECONDS); }
    this.fadeFx(dt);
    if (f.leaving > 0) return;
    for (const e of f.entities) { e.dead = true; e.noDrops = true; }
    f.over = true;
    this.game.emit("boss", {state: "end", boss: f.main, won: false});
  }

  // ---------------------------------------------------------------- drawing

  /** Command. Queue the danger zones and the arena walls on the sprite batch. Every boss's own draw calls this once at its end. */
  drawFx(batch, time) {
    const f = this.fight;
    if (!f || f.over) return;
    this.zones.draw(batch, time);
    this.drawArenaWalls(batch, time);
  }

  /** Command. The arena's left and right walls and ceiling as columns of glow dots that brighten when the player is near. */
  drawArenaWalls(batch, time) {
    const a = this.fight.arena, p = centerOf(this.game.player), top = a.y - a.ry, bottom = a.y + a.ry;
    const near = (d) => Math.max(0, 1 - d / (WALL_FADE_TILES * TILE));
    for (const wallX of [a.x - a.rx, a.x + a.rx]) {
      const k = near(Math.abs(p.x - wallX));
      if (k <= 0) continue;
      for (let y = top; y <= bottom; y += WALL_DOT_SPACING) {
        const flicker = 0.7 + 0.3 * Math.sin(time * 6 + y * 0.05 + wallX);
        batch.glow(wallX, y, 7, [...WALL_COLOR, k * 0.55 * flicker]);
      }
    }
    const k = near(Math.abs(p.y - top));
    if (k > 0) for (let x = a.x - a.rx; x <= a.x + a.rx; x += WALL_DOT_SPACING * 2) batch.glow(x, top, 7, [...WALL_COLOR, k * 0.4]);
  }
}

export {BOSSES, totalPool};
