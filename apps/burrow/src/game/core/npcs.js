/**
 * Town NPCs: arrival, housing, daily routine, defence and dialogue. Entities live in `game.npcs` (kind "npc", friendly).
 *
 * Arrival: every ARRIVAL_CHECK seconds, for each NPC in data/shops.js whose arrival rule is met (see `arrivalMet`), who is not in town, is not waiting to respawn and
 * while a valid house is free, a new NPC walks in from off screen. Routine: by day it wanders in and just outside its house; at dusk, at night and while a boss or an
 * event is on it goes home, through the door (it opens doors and closes them behind itself). When hurt it fights back weakly, and below half health it runs home.
 * It can die; the same NPC (and name) returns one day later.
 *
 * UI calls: `housing()` (every house with valid / reason), `talk(npc, mood?)` ({mood, text}), `arrivalHints(key)` (what the NPC still needs), `homeOf(npc)`.
 * Events emitted: `message {text, color}` on arrival and death.
 * Sound keys: npc_hurt is not used (hurtCreature plays the normal hit sound); door sounds come from game.toggleDoor.
 */
import {NPCS, npcDef, NPC_TIER_GROWTH, arrivalNeeds} from "../data/npcs.js";
import {SHOPS} from "../data/shops.js";
import {ITEM} from "../data/items.js";
import {TILES, frameState} from "../data/tiles.js";
import {HouseTracker} from "./housing.js";
import {walkStep, groundStep, approach, sign, delta} from "./ai/common.js";
import {frameKey, drawCreature} from "./creatures.js";
import {hurtCreature} from "./combat.js";
import {spawnProjectile} from "./projectiles.js";
import {boxesOverlap, hasLineOfSight} from "./physics.js";
import {DAY_SECONDS} from "../world/lighting.js";
import {hash2} from "../rng.js";
import {TILE} from "../consts.js";

const ARRIVAL_CHECK = 1;  // seconds between arrival checks
const ARRIVE_TILES = 30;  // an arriving NPC appears this far from its door, past the camera's half width (13) with room to spare
const ARRIVE_SEARCH_TILES = 12;  // and may be placed up to this much further to find walkable ground
const ARRIVE_TIMEOUT = 120;  // seconds an arrival may take; after that, if nobody can see it, it is put at home
const EVENING_HOUR = 18.5, MORNING_HOUR = 5.5;  // NPCs head home at dusk and come out at dawn
const WANDER_OUT_TILES = 8;  // how far outside the door an NPC wanders by day
const GOAL_SECONDS = [4, 9];  // seconds between new wander goals
const HOMELESS_WANDER_TILES = 5;
const REACH_PX = 6;  // an NPC has arrived at a goal when this close
const DOOR_CLOSE_DELAY = 0.8;  // seconds after passing before an NPC shuts a door
const DOOR_CLEAR_TILES = 2;  // and only when it is this far from it
const ALARM_SECONDS = 5;  // how long an NPC that was hurt stays alert
const FLEE_HP = 0.5;  // below this fraction of health an NPC runs home instead of fighting
const SELF_DEFENCE_PX = 40;  // an enemy this close is fought even when the NPC was not hurt
const SHELTER_SPEED = 1.4;  // NPCs run home
const STUCK_TELEPORT = 8;  // seconds an NPC may fail to make progress before it is put at its goal if unseen
const REGEN_PER_SECOND = 2;  // hit points an NPC regains while calm
const CAMERA_HALF = {w: 13, h: 7.5};  // tiles: an NPC is "seen" inside this rectangle around the player
const WALK_PARAMS = {jump: 1, gap: 2, drop: 3};
const DOOR_TRY_ROWS = 3;  // door height in tiles: an NPC checks this many rows ahead for a closed door
const MESSAGE_COLOR = "#9affd8", DEATH_COLOR = "#ff9a8a";
const DEFENCE_PER_TIER = 2;  // armour of an NPC grows with the tier like the player's

/**
 * Query. Is an arrival rule met? Every key present must hold: tier (game tier at least), coins (carried), carry (any of these items in the pack),
 * maxHp (maximum health at least), npcs (townspeople alive at least), flag (a game flag is set).
 *
 * @param {object} game
 * @param {{tier?: number, coins?: number, carry?: string[], maxHp?: number, npcs?: number, flag?: string}} rule
 * @returns {boolean}
 */
export function arrivalMet(game, rule) {
  const p = game.player;
  if (rule.tier !== undefined && game.tier() < rule.tier) return false;
  if (rule.coins !== undefined && p.coins < rule.coins) return false;
  if (rule.carry && !rule.carry.some(id => p.inv.has(id))) return false;
  if (rule.maxHp !== undefined && p.stats.maxHpTotal < rule.maxHp) return false;
  if (rule.npcs !== undefined && game.npcs.filter(n => !n.dead).length < rule.npcs) return false;
  if (rule.flag && !game.flags[rule.flag]) return false;
  return true;
}

/** Pure function. Is `hour` the evening or night part of the day, when NPCs are at home? @example isEvening(20) // true; isEvening(12) // false */
export const isEvening = hour => hour >= EVENING_HOUR || hour < MORNING_HOUR;

export class NpcManager {
  constructor(game) {
    this.game = game;
    this.tracker = new HouseTracker(game.world);
    this.names = {};  // key -> personal name, drawn once and kept
    this.respawnAt = {};  // key -> game.time.seconds when a killed NPC may return
    this.checkT = 0;
    this.assigned = null;  // the house list the residents were assigned against
  }

  // ---- housing
  /** Query. Every house found around furniture: {id, x, y, cells, bbox, valid, reason, problems, door, stand, npc}. `reason` is the first problem, null when valid. */
  housing() {
    const list = this.tracker.houses();
    if (list !== this.assigned) this.assignHomes(list);
    return list;
  }

  /** Query. Is the tile inside a valid house? (The spawner keeps monsters out of homes.) */
  insideHouse(tx, ty) { return this.tracker.validHouseAt(tx, ty) !== null; }

  /** Query. The house an NPC lives in, or null. */
  homeOf(npc) { return npc.house ?? null; }

  /** Command. Give each living NPC a house: keep the one that contains its home tile, then hand free valid houses to the homeless, nearest first. */
  assignHomes(list) {
    this.assigned = list;
    const valid = list.filter(h => h.valid), alive = this.game.npcs.filter(n => !n.dead);
    for (const n of alive) {
      const keep = n.homeTile ? valid.find(h => !h.npc && h.has(n.homeTile.x, n.homeTile.y)) : null;
      n.house = keep ?? null;
      if (keep) keep.npc = n.key;
    }
    for (const n of alive) {
      if (n.house) continue;
      const free = valid.filter(h => !h.npc).sort((a, b) => Math.abs(a.stand.x * TILE - n.x) - Math.abs(b.stand.x * TILE - n.x))[0];
      if (!free) { n.homeTile = null; continue; }
      free.npc = n.key; n.house = free; n.homeTile = {...free.stand};
    }
  }

  // ---- the step
  /** Command. Advance housing, arrivals and every NPC by dt seconds. */
  update(dt) {
    const g = this.game;
    this.tracker.tick(dt);
    this.housing();
    if (g.isNight() && !g.flags.night_seen) g.setFlag("night_seen");
    this.checkT += dt;
    if (this.checkT >= ARRIVAL_CHECK) { this.checkT = 0; this.checkArrivals(); }
    for (const n of g.npcs) if (!n.dead) this.step(n, dt);
    if (g.npcs.some(n => n.dead)) { g.npcs = g.npcs.filter(n => !n.dead); this.assignHomes(this.tracker.list); }
  }

  // ---- arrival
  /** Command. Move in the first NPC whose rule is met while a valid house is free. */
  checkArrivals() {
    const g = this.game;
    for (const key of Object.keys(NPCS)) {
      if (g.npcs.some(n => n.key === key && !n.dead) || (this.respawnAt[key] ?? 0) > g.time.seconds) continue;
      if (!arrivalMet(g, SHOPS[key].unlock)) continue;
      const house = this.housing().find(h => h.valid && !h.npc);
      if (!house) return;
      const spot = this.arrivalSpot(house);
      if (!spot) return;
      this.arrive(key, house, spot);
      return;
    }
  }

  /**
   * Query. Where a newcomer appears: walkable ground about ARRIVE_TILES from the house door, outside the camera; or the house floor if the house itself is off screen.
   *
   * @returns {{x: number, y: number}|null} centre-bottom px
   */
  arrivalSpot(house) {
    const w = this.game.world, door = house.door, side = -door.insideDir;
    for (const s of [side, -side]) {
      for (let d = ARRIVE_TILES; d <= ARRIVE_TILES + ARRIVE_SEARCH_TILES; d++) {
        const tx = door.x + s * d;
        for (let ty = house.stand.y - 8; ty <= house.stand.y + 8; ty++) {
          if (!w.inBounds(tx, ty) || w.isSolid(tx, ty) || w.isSolid(tx, ty - 1) || !(w.isSolid(tx, ty + 1) || w.isPlatform(tx, ty + 1))) continue;
          const spot = {x: (tx + 0.5) * TILE, y: (ty + 1) * TILE};
          if (!this.isSeen(spot.x, spot.y)) return spot;
        }
      }
    }
    const inside = {x: (house.stand.x + 0.5) * TILE, y: (house.stand.y + 1) * TILE};
    return this.isSeen(inside.x, inside.y) ? null : inside;
  }

  /** Query. Is a point inside the camera rectangle around the player? */
  isSeen(x, y) {
    const p = this.game.player;
    return Math.abs(x - (p.x + p.w / 2)) < CAMERA_HALF.w * TILE && Math.abs(y - (p.y + p.h / 2)) < CAMERA_HALF.h * TILE;
  }

  /** Command. Create the NPC of `key` at `spot`, assign it the house, announce it. */
  arrive(key, house, spot) {
    const g = this.game;
    if (!this.names[key]) this.names[key] = g.rng.pick(npcDef(key).names);
    const e = this.spawnNpc(key, spot.x, spot.y);
    house.npc = key; e.house = house; e.homeTile = {...house.stand}; e.ai.mode = "arrive"; e.ai.arriveT = 0;
    delete this.respawnAt[key];
    g.emit("message", {text: `${e.name}, the ${e.title}, has arrived`, color: MESSAGE_COLOR});
    return e;
  }

  /** Command. Build an NPC entity at a centre-bottom point and add it to `game.npcs`. */
  spawnNpc(key, x, y, saved = null) {
    const g = this.game, def = npcDef(key), tier = g.tier(), grow = 1 + NPC_TIER_GROWTH * (tier - 1);
    const hp = Math.round(def.hp * grow);
    const e = {
      kind: "npc", id: g.nextId++, key, name: this.names[key], title: def.title, def: {...def, params: WALK_PARAMS, ai: "npc"}, npcDef: def,
      x: x - def.w / 2, y: y - def.h, w: def.w, h: def.h, vx: 0, vy: 0, facing: 1, onGround: false, hp, maxHp: hp, defense: def.defense + DEFENCE_PER_TIER * (tier - 1),
      damage: 0, dead: false, flash: 0, friendly: true, kbResist: 0.5, noHealthBar: false, boss: false, coins: null, noDrops: true, bloodColors: ["#e8f0ff", "#c8d0e0"],
      sprite: def.sprite, spriteW: def.size[0], spriteH: def.size[1], pose: "idle", animT: 0, alpha: 1, sx: 1, sy: 1, jitter: 0, rot: 0, warn: 0, stun: 0, iframes: 0, atkCd: 0, alarm: 0,
      talked: false, talkCount: 0, house: null, homeTile: null, ai: {mode: "town", dir: 1, goal: null, goalT: 0, doors: [], stuck: 0, anchor: x},
    };
    if (saved) { e.hp = Math.min(e.maxHp, saved.hp); e.homeTile = saved.home; e.talked = saved.talked; }
    e.onHurt = () => { e.alarm = ALARM_SECONDS; };
    e.onDeath = () => this.onDeath(e);
    e.draw = (batch, game, time) => drawCreature(e, batch, time);
    g.npcs.push(e);
    return e;
  }

  /** Command. An NPC died: tell the player, schedule its return a day later. */
  onDeath(e) {
    const g = this.game;
    this.respawnAt[e.key] = g.time.seconds + DAY_SECONDS;
    g.emit("message", {text: `${e.name}, the ${e.title}, was killed`, color: DEATH_COLOR});
    if (e.house) e.house.npc = null;
  }

  // ---- one NPC
  /** Command. One step for one NPC: timers, defence, routine movement, sprite. */
  step(e, dt) {
    const g = this.game, ai = e.ai;
    e.flash = Math.max(0, e.flash - dt); e.iframes = Math.max(0, e.iframes - dt); e.atkCd = Math.max(0, e.atkCd - dt); e.alarm = Math.max(0, e.alarm - dt); e.animT += dt;
    if (e.alarm <= 0 && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + REGEN_PER_SECOND * dt);
    this.closeDoors(e, dt);
    if (e.stun > 0) { e.stun -= dt; if (e.onGround) e.vx = approach(e.vx, 0, 600 * dt); groundStep(g, e, dt); this.finish(e); return; }
    const foe = this.nearestFoe(e);
    const fleeing = e.hp < e.maxHp * FLEE_HP && e.alarm > 0;
    if (foe && !fleeing && this.fight(e, foe)) { e.vx = approach(e.vx, 0, 900 * dt); groundStep(g, e, dt); this.finish(e); return; }
    const sheltering = fleeing || e.alarm > 0 && e.hp < e.maxHp || this.mustShelter();
    let goal;
    if (!e.homeTile) goal = this.homelessGoal(e, dt);
    else if (ai.mode === "arrive") { goal = e.homeTile.x; ai.arriveT += dt; if (this.arrived(e)) ai.mode = "town"; else if (ai.arriveT > ARRIVE_TIMEOUT && !this.isSeen(e.x, e.y)) this.putHome(e); }
    else if (sheltering) goal = e.homeTile.x;
    else goal = this.wanderGoal(e, dt);
    this.walkTo(e, dt, goal, sheltering ? SHELTER_SPEED : 1);
    this.finish(e);
  }

  /** Command. Pick the sprite frame; keep the NPC inside the world. */
  finish(e) {
    e.sprite = frameKey(e.def.frames, e.pose, e.animT);
    if (e.y > this.game.world.height * TILE) this.putHome(e);
  }

  /** Query. Evening, night, or a boss or event in progress: NPCs stay in. */
  mustShelter() {
    const g = this.game;
    return isEvening(g.time.hour) || !!g.bosses?.active || !!g.events?.active;
  }

  /** Query. Is the NPC standing inside its house? */
  arrived(e) {
    return !!e.house && e.house.has(Math.floor((e.x + e.w / 2) / TILE), Math.floor((e.y + e.h - 1) / TILE));
  }

  /** Command. Put the NPC on its home tile (used for stuck or lost NPCs that nobody sees). */
  putHome(e) {
    if (!e.homeTile) return;
    e.x = (e.homeTile.x + 0.5) * TILE - e.w / 2; e.y = (e.homeTile.y + 1) * TILE - e.h; e.vx = 0; e.vy = 0; e.ai.mode = "town"; e.ai.stuck = 0;
  }

  // ---- goals
  /** Query. The x (tile) an NPC wanders toward by day: inside its house or just outside the door; a new goal every few seconds. */
  wanderGoal(e, dt) {
    const ai = e.ai, h = e.house;
    ai.goalT -= dt;
    if (ai.goal === null || ai.goalT <= 0) {
      ai.goalT = this.game.rng.range(GOAL_SECONDS[0], GOAL_SECONDS[1]);
      if (!h) ai.goal = e.homeTile.x;
      else if (this.game.rng.chance(0.5) || !h.door) ai.goal = this.game.rng.int(h.bbox.x0 + 1, h.bbox.x1 - 1);
      else ai.goal = h.door.x - h.door.insideDir * this.game.rng.int(DOOR_CLEAR_TILES + 1, WANDER_OUT_TILES);
    }
    return ai.goal;
  }

  /** Query. A homeless NPC wanders a little around where it was left. */
  homelessGoal(e, dt) {
    const ai = e.ai;
    ai.goalT -= dt;
    if (ai.goal === null || ai.goalT <= 0) {
      ai.goalT = this.game.rng.range(GOAL_SECONDS[0], GOAL_SECONDS[1]);
      ai.goal = Math.floor(ai.anchor / TILE) + this.game.rng.int(-HOMELESS_WANDER_TILES, HOMELESS_WANDER_TILES);
    }
    return ai.goal;
  }

  // ---- movement through doors
  /**
   * Query. The tile x an NPC should walk to next to reach tile column `goalX`: straight there, or through its house door first when the goal is on the other side of the wall.
   *
   * @returns {number} tile x
   */
  routeX(e, goalX) {
    const h = e.house;
    if (!h || !h.door) return goalX;
    const inside = this.arrived(e), goalInside = goalX >= h.bbox.x0 && goalX <= h.bbox.x1 && h.has(goalX, h.stand.y);
    if (inside === goalInside) return goalX;
    return inside ? h.door.x - h.door.insideDir * 2 : h.door.x + h.door.insideDir * 2;
  }

  /** Command. Walk toward tile column `goalX` (through the door when needed), opening closed doors in the way. Idles on arrival. */
  walkTo(e, dt, goalX, speedMul) {
    const g = this.game, ai = e.ai, target = (this.routeX(e, goalX) + 0.5) * TILE, dx = target - (e.x + e.w / 2);
    let want = Math.abs(dx) < REACH_PX ? 0 : sign(dx) * e.def.speed * speedMul;
    if (want !== 0) this.openDoorAhead(e, sign(want));
    const x0 = e.x;
    walkStep(g, e, dt, want, {chase: true});
    if (want !== 0 && e.onGround && Math.abs(e.x - x0) < 0.2) ai.stuck += dt; else ai.stuck = 0;
    if (ai.stuck > STUCK_TELEPORT && !this.isSeen(e.x, e.y)) { ai.goal = null; this.putHome(e); }
    e.pose = Math.abs(e.vx) > 6 ? "walk" : "idle";
    if (want !== 0) e.facing = sign(want);
  }

  /** Command. If a closed door is right ahead, open it and remember it so it is shut again behind the NPC. */
  openDoorAhead(e, dir) {
    const g = this.game, w = g.world, tx = Math.floor((dir > 0 ? e.x + e.w + 2 : e.x - 3) / TILE), feetRow = Math.floor((e.y + e.h - 1) / TILE);
    for (let r = 0; r < DOOR_TRY_ROWS; r++) {
      const ty = feetRow - r, id = w.get(tx, ty);
      if (id === 0 || !TILES[id].doorLike || frameState(w.frame[w.idx(tx, ty)]) !== 0) continue;
      if (g.toggleDoor(tx, ty)) { const o = w.objectOrigin(tx, ty); e.ai.doors.push({x: o.x, y: o.y, t: 0}); }
      return;
    }
  }

  /** Command. Shut doors this NPC opened once it is clear of them and a moment has passed. */
  closeDoors(e, dt) {
    const g = this.game, w = g.world, ai = e.ai;
    ai.doors = ai.doors.filter(d => {
      d.t += dt;
      const id = w.get(d.x, d.y), def = id ? TILES[id] : null;
      if (!def?.doorLike || frameState(w.frame[w.idx(d.x, d.y)]) === 0) return false;  // gone, or someone already shut it
      const far = Math.abs((e.x + e.w / 2) / TILE - (d.x + 0.5)) >= DOOR_CLEAR_TILES;
      const box = {x: d.x * TILE, y: d.y * TILE, w: TILE, h: def.h * TILE};
      const blocked = g.npcs.some(n => !n.dead && boxesOverlap(n, box)) || g.enemies.some(f => !f.dead && boxesOverlap(f, box)) || boxesOverlap(g.player, box);
      if (d.t < DOOR_CLOSE_DELAY || !far || blocked) return true;
      g.toggleDoor(d.x, d.y);
      return false;
    });
  }

  // ---- defence
  /** Query. The nearest living hostile creature within the NPC's attack reach or self-defence distance; null if none. */
  nearestFoe(e) {
    const a = e.npcDef.attack, range = a.kind === "shoot" ? a.range : a.reach + SELF_DEFENCE_PX;
    let best = null, bestD = range;
    for (const f of this.game.enemies) {
      if (f.dead || f.friendly || f.untouchable || f.hp <= 0 || f.def?.critter) continue;
      const d = delta(e, f).dist;
      if (d < bestD && (e.alarm > 0 || d < SELF_DEFENCE_PX + f.w) && (a.kind === "melee" || hasLineOfSight(this.game.world, e.x + e.w / 2, e.y + e.h / 2, f.x + f.w / 2, f.y + f.h / 2))) { best = f; bestD = d; }
    }
    return best;
  }

  /** Command. Attack a foe if in reach / range. Returns true when the NPC stands to fight (so it does not walk). */
  fight(e, foe) {
    const g = this.game, a = e.npcDef.attack, tier = g.tier(), dmg = Math.round(a.dmg * (1 + NPC_TIER_GROWTH * (tier - 1)));
    const d = delta(e, foe);
    e.facing = sign(d.dx, e.facing);
    if (a.kind === "melee") {
      const touching = boxesOverlap({x: e.x - a.reach, y: e.y, w: e.w + 2 * a.reach, h: e.h}, foe);
      if (!touching) return false;
      if (e.atkCd <= 0) { hurtCreature(g, foe, {dmg, kb: 1, fromX: e.x + e.w / 2, source: e.title}); e.atkCd = a.cooldown; }
      return true;
    }
    if (e.atkCd <= 0) {
      const k = a.speed / (d.dist || 1);
      spawnProjectile(g, a.proj, e.x + e.w / 2, e.y + e.h / 2, d.dx * k, d.dy * k, {owner: "player", dmg, kb: 1, source: e.title, ownerEntity: e});
      e.atkCd = a.cooldown;
    }
    return true;
  }

  // ---- dialogue
  /**
   * Command. What an NPC says now. Advances the NPC's talk counter (not the game's random numbers), so the same call sequence always gives the same lines.
   *
   * @param {object} npc an entity from game.npcs
   * @param {string} [mood] force a mood: "bought" or "broke" after a shop action; otherwise greet (first talk), danger, hurt, night or day
   * @returns {{mood: string, text: string}}
   */
  talk(npc, mood) {
    const g = this.game, lines = npc.npcDef.dialogue;
    let m = mood;
    if (!m) {
      if (!npc.talked) m = "greet";
      else if (g.bosses?.active || g.events?.active) m = "danger";
      else if (npc.hp < npc.maxHp * FLEE_HP) m = "hurt";
      else m = g.isNight() ? "night" : "day";
    }
    if (!lines[m]) throw new Error(`npc ${npc.key} has no dialogue mood "${m}"`);
    npc.talked = true;
    const list = lines[m], text = list[hash2(npc.id, npc.talkCount++, 17) % list.length];
    return {mood: m, text};
  }

  /** Query. What the NPC of `key` still needs before it moves in: plain sentences from its arrival rule. */
  arrivalHints(key) {
    return arrivalNeeds(SHOPS[key].unlock, k => ITEM[k]?.name ?? k);
  }

  // ---- saving
  /** Query. Saveable state: one record per NPC that ever arrived: {key, name, alive, x, y, hp, home, talked, respawnAt}. */
  toJSON() {
    const g = this.game, out = [];
    for (const key of Object.keys(this.names)) {
      const n = g.npcs.find(e => e.key === key && !e.dead);
      out.push(n
        ? {key, name: this.names[key], alive: true, x: n.x + n.w / 2, y: n.y + n.h, hp: Math.round(n.hp), home: n.homeTile, talked: n.talked, respawnAt: 0}
        : {key, name: this.names[key], alive: false, x: 0, y: 0, hp: 0, home: null, talked: false, respawnAt: this.respawnAt[key] ?? 0});
    }
    return out;
  }

  /** Command. Restore NPCs from saved state: living ones appear where they were, dead ones wait for their respawn time. */
  load(data) {
    this.game.npcs = [];
    this.names = {}; this.respawnAt = {}; this.assigned = null;
    for (const r of data ?? []) {
      npcDef(r.key);
      this.names[r.key] = r.name;
      if (r.alive) this.spawnNpc(r.key, r.x, r.y, r);
      else this.respawnAt[r.key] = r.respawnAt;
    }
  }
}
