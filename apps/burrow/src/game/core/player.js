/**
 * The player: state, movement (acceleration, jump buffering, coyote time, double jump, wings, rocket boots, rope, swimming, grappling hook),
 * health and mana, buffs, hazards and death. DOM-free; the UI sets `player.input` each frame, the bot test sets it from code.
 *
 * Units: px, seconds. Hit box 13 x 27 px; (x, y) is its top-left corner.
 */
import {TILES, isSolidTile} from "../data/tiles.js";
import {BUFFS} from "../data/buffs.js";
import {ITEM} from "../data/items.js";
import {TILE, LIQ} from "../consts.js";
import {Inventory} from "./inventory.js";
import {computeStats, BASE_HP, BASE_MANA} from "./stats.js";
import {moveBody, liquidAround, overlapsSolid} from "./physics.js";
import {useSelected, heldItem, applyBuff} from "./useitem.js";

export const PLAYER_W = 13, PLAYER_H = 27;
const RUN_SPEED = 190, ACCEL = 1700, FRICTION = 1900, AIR_ACCEL = 1000, AIR_FRICTION = 260;
const GRAVITY = 1500, MAX_FALL = 640, JUMP_SPEED = 470, JUMP_CUT_GRAVITY = 3.2, JUMP_CUT_SPEED = 120;
const COYOTE = 0.1, JUMP_BUFFER = 0.12;
const DOUBLE_JUMP_SPEED = 400;
const WING_LIFT = 1250, WING_MAX_RISE = 230, WING_HOVER_FALL = 90, WING_GLIDE_FALL = 70;
const ROCKET_LIFT = 1500, ROCKET_MAX_RISE = 260;
const CLIMB_SPEED = 120;
const SWIM_GRAVITY = 0.28, SWIM_DRAG = 3.2, SWIM_UP = 900, SWIM_MAX_RISE = 140, SWIM_MAX_SINK = 160, LIQUID_SLOW = {[LIQ.WATER]: 0.7, [LIQ.LAVA]: 0.45, [LIQ.SUNSAP]: 0.4};
const BREATH_SECONDS = 12;
const LAVA_DPS_TICK = 0.5, LAVA_DAMAGE = 35;
const FALL_SAFE_PX = 20 * TILE, FALL_DAMAGE_PER_TILE = 9;
const HP_REGEN_DELAY = 5, HP_REGEN_PER_SECOND = 1.2;
const MANA_REGEN_PER_SECOND = 14, MANA_REGEN_DELAY = 1.2;
const RESPAWN_SECONDS = 4;
const HOOK_SPEED = 900, HOOK_REACH = 330, HOOK_PULL = 620, HOOK_HOLD_RANGE = 12;
const HAZARD_TICK = 0.6;

/**
 * Command. A new player with the starter kit.
 *
 * @param {string} name
 * @param {{x: number, y: number}} spawnTile tile coordinates where the player stands
 * @returns {object}
 */
export function createPlayer(name, spawnTile) {
  const p = {
    kind: "player", name, x: spawnTile.x * TILE + (TILE - PLAYER_W) / 2, y: spawnTile.y * TILE - PLAYER_H, w: PLAYER_W, h: PLAYER_H, vx: 0, vy: 0, facing: 1, onGround: false,
    hp: BASE_HP, mana: BASE_MANA, hearts: 0, stars: 0, hearts0: 0, iframes: 0, flash: 0, dead: false, respawn: 0, deaths: 0, coins: 0,
    inv: new Inventory(), armor: [null, null, null], accessories: [null, null, null, null, null], selected: 0, buffs: new Map(), statsDirty: true,
    spawnTile: {...spawnTile}, discovered: new Set(), input: {left: false, right: false, jump: false, up: false, down: false, use1: false, use2: false, grapple: false, aimX: 0, aimY: 0},
    use: {cd: 0, swing: null, mineX: -1, mineY: -1}, hook: null, spinner: null, boomerangs: 0, recall: null,
    coyote: 0, jumpBuffer: 0, jumpHeld: false, jumpsUsed: 0, flightLeft: 0, rocketLeft: 0, climbing: false, breath: BREATH_SECONDS, lavaLeft: 0,
    manaDelay: 0, hpDelay: 0, fallTop: 0, wasOnGround: false, hazardCd: 0, stats: null, animT: 0, swim: false, lastHurtBy: "", lavaTick: 0,
  };
  p.stats = computeStats(p);
  p.hp = p.stats.maxHpTotal;
  p.mana = p.stats.maxManaTotal;
  return p;
}

/** Command. Re-derive stats when gear or buffs changed, keeping hp and mana within the new caps. */
export function refreshStats(p) {
  p.stats = computeStats({armor: p.armor, accessories: p.accessories, buffs: p.buffs, hearts: p.hearts, stars: p.stars});
  p.hp = Math.min(p.hp, p.stats.maxHpTotal);
  p.mana = Math.min(p.mana, p.stats.maxManaTotal);
  p.statsDirty = false;
}

/** Query. Does the player have a given effect-stat positive (e.g. `doubleJump`)? */
const has = (p, key) => !!p.stats[key];

/** Command. Advance the player by dt seconds. */
export function updatePlayer(game, p, dt) {
  p.animT += dt;
  if (p.statsDirty) refreshStats(p);
  p.flash = Math.max(0, p.flash - dt);
  if (p.dead) { p.respawn -= dt; if (p.respawn <= 0) game.respawnPlayer(); return; }
  p.iframes = Math.max(0, p.iframes - dt);
  tickBuffs(game, p, dt);
  tickRecall(game, p, dt);
  tickRegen(game, p, dt);
  movePlayer(game, p, dt);
  tickHook(game, p, dt);
  const held = heldItem(p);
  if (held) p.discovered.add(held.slot.id);
  useSelected(game, p, dt);
  tickHazards(game, p, dt);
  tickTileDamage(game, dt);
  if (p.use.recoil > 0) p.use.recoil -= dt;
}

/** Command. Count buff timers down, apply damage-over-time and expire them. */
function tickBuffs(game, p, dt) {
  for (const [key, b] of p.buffs) {
    b.t -= dt;
    const def = BUFFS[key];
    if (def?.tick) {
      b.acc = (b.acc ?? 0) + dt;
      if (b.acc >= 1) { b.acc -= 1; game.damagePlayerPlain(def.tick.dps, key); }
    }
    if (b.t <= 0) { p.buffs.delete(key); p.statsDirty = true; }
  }
}

/** Command. The recall potion: after its channel the player returns to spawn. */
function tickRecall(game, p, dt) {
  if (!p.recall) return;
  p.recall.t -= dt;
  game.particles.burst(p.x + p.w / 2, p.y + p.h / 2, 1, {colors: ["#9ad8ff", "#ffffff"], speed: 40, life: 0.6, add: true});
  if (p.recall.t <= 0) { game.teleportPlayer(p.spawnTile.x * TILE + 1, p.spawnTile.y * TILE - PLAYER_H); p.recall = null; }
}

/** Command. Health and mana regeneration. */
function tickRegen(game, p, dt) {
  const s = p.stats;
  if (p.hp < s.maxHpTotal) {
    p.hpDelay -= dt;
    const rate = (p.hpDelay <= 0 ? HP_REGEN_PER_SECOND : 0) + s.regenHp + (p.onGround && p.input.left === p.input.right ? 0.8 : 0);
    p.hpFraction = (p.hpFraction ?? 0) + rate * dt;
    if (p.hpFraction >= 1) { const n = Math.floor(p.hpFraction); p.hp = Math.min(s.maxHpTotal, p.hp + n); p.hpFraction -= n; }
  }
  if (p.mana < s.maxManaTotal) {
    p.manaDelay -= dt;
    p.manaFraction = (p.manaFraction ?? 0) + (p.manaDelay <= 0 ? MANA_REGEN_PER_SECOND : 0) * dt + s.regenMana * dt;
    if (p.manaFraction >= 1) { const n = Math.floor(p.manaFraction); p.mana = Math.min(s.maxManaTotal, p.mana + n); p.manaFraction -= n; }
  }
  if (p.iframes > 0) p.hpDelay = HP_REGEN_DELAY;
}

/** Command. Walking, jumping, flying, swimming, climbing, and the physics step. */
function movePlayer(game, p, dt) {
  const w = game.world, s = p.stats, inp = p.input;
  const liq = liquidAround(w, p);
  const inLiquid = liq.amount > 0.45;
  p.swim = inLiquid && liq.type === LIQ.WATER;
  const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  const maxSpeed = RUN_SPEED * (1 + s.moveSpeed) * (inLiquid ? LIQUID_SLOW[liq.type] * (1 + (liq.type === LIQ.WATER ? s.swim : 0)) : 1) * (p.buffs.has("honey_stuck") ? 0.6 : 1) * (p.buffs.has("slowed") ? 0.6 : 1) * (p.buffs.has("chilled") ? 0.75 : 1);
  const accel = (p.onGround ? ACCEL : AIR_ACCEL) * (1 + s.acceleration);
  if (dir !== 0) {
    p.facing = dir;
    if (Math.abs(p.vx) > maxSpeed && Math.sign(p.vx) === dir) p.vx -= Math.sign(p.vx) * (p.onGround ? FRICTION : AIR_FRICTION) * dt * 0.5;
    else p.vx = Math.max(-maxSpeed, Math.min(maxSpeed, p.vx + dir * accel * dt));
    if (Math.sign(p.vx) !== dir && Math.abs(p.vx) > 0) p.vx += dir * accel * dt * 0.6;  // turning around is quick
  } else {
    const f = (p.onGround ? FRICTION : AIR_FRICTION) * dt;
    p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f;
  }
  if (p.stun > 0) p.stun -= dt;

  // rope
  const midX = Math.floor((p.x + p.w / 2) / TILE), midY = Math.floor((p.y + p.h / 2) / TILE);
  const onRope = TILES[w.get(midX, midY)]?.tags?.includes("climb") || TILES[w.get(midX, Math.floor((p.y + p.h - 2) / TILE))]?.tags?.includes("climb");
  if (onRope && (inp.up || inp.down)) p.climbing = true;
  if (!onRope) p.climbing = false;

  // jump
  p.jumpBuffer = inp.jump && !p.jumpHeld ? JUMP_BUFFER : Math.max(0, p.jumpBuffer - dt);
  const justPressed = inp.jump && !p.jumpHeld;
  p.coyote = p.onGround ? COYOTE : Math.max(0, p.coyote - dt);
  if (p.onGround) { p.jumpsUsed = 0; p.flightLeft = s.wingTime; p.rocketLeft = s.rocketTime; }
  let gravity = GRAVITY;
  if (p.climbing) {
    p.vy = ((inp.down ? 1 : 0) - (inp.up ? 1 : 0)) * CLIMB_SPEED;
    gravity = 0;
    if (inp.left !== inp.right) p.vx = dir * CLIMB_SPEED * 1.2;
    if (justPressed && dir !== 0) { p.climbing = false; p.vy = -JUMP_SPEED * 0.7; }
  } else if (inLiquid) {
    gravity = GRAVITY * SWIM_GRAVITY;
    p.vy -= p.vy * Math.min(1, SWIM_DRAG * dt);
    if (inp.jump) { p.vy = Math.max(p.vy - SWIM_UP * dt, -SWIM_MAX_RISE); p.jumpBuffer = 0; if (liq.submerged === false && liq.amount < 0.85 && justPressed) p.vy = -JUMP_SPEED * 0.8; }
    if (inp.down) p.vy = Math.min(SWIM_MAX_SINK, p.vy + 700 * dt);
    p.jumpsUsed = 0;
  } else {
    if (p.jumpBuffer > 0 && (p.coyote > 0)) { p.vy = -JUMP_SPEED * (1 + s.jump); p.coyote = 0; p.jumpBuffer = 0; p.onGround = false; p.jumpsUsed = 1; game.emit("sfx", {key: "jump", x: p.x, y: p.y, vol: 0.4}); }
    else if (justPressed && !p.onGround && p.coyote <= 0 && has(p, "doubleJump") && p.jumpsUsed < 2) {
      p.vy = -DOUBLE_JUMP_SPEED * (1 + s.jump); p.jumpsUsed = 2; p.jumpBuffer = 0;
      game.particles.burst(p.x + p.w / 2, p.y + p.h, 8, {colors: ["#ffffff", "#bfe8ff"], speed: 60, life: 0.4, spread: Math.PI, angle: Math.PI / 2});
      game.emit("sfx", {key: "jump2", x: p.x, y: p.y, vol: 0.4});
    }
    if (!p.onGround && inp.jump && p.jumpHeld && p.vy > 0) {
      // wings and rocket boots take over while the key is held in the air
      if (p.flightLeft > 0 && s.wingTime > 0) {
        p.flightLeft -= dt;
        p.vy = Math.max(p.vy - WING_LIFT * dt, -WING_MAX_RISE * (p.vy < 0 ? 1 : 1));
        if (p.vy > WING_HOVER_FALL) p.vy -= GRAVITY * dt * 1.2;
        if (s.wingSpeed > 0 && dir !== 0) p.vx = dir * Math.max(Math.abs(p.vx), s.wingSpeed);
        game.particles.burst(p.x + p.w / 2 - p.facing * 5, p.y + 10, 1, {colors: ["#ffffff", "#cfe8ff"], speed: 30, life: 0.35, add: true});
        gravity = 0;
        if (game.tickCount % 18 === 0) game.emit("sfx", {key: "wing", x: p.x, y: p.y, vol: 0.25});
      } else if (p.rocketLeft > 0 && s.rocketTime > 0) {
        p.rocketLeft -= dt;
        p.vy = Math.max(p.vy - ROCKET_LIFT * dt, -ROCKET_MAX_RISE);
        game.particles.burst(p.x + p.w / 2, p.y + p.h, 2, {colors: ["#ffb347", "#ff7a2a", "#ffe08a"], speed: 90, life: 0.35, spread: 0.6, angle: Math.PI / 2, add: true});
        gravity = 0;
        if (game.tickCount % 6 === 0) game.emit("sfx", {key: "rocket", x: p.x, y: p.y, vol: 0.2});
      } else if (has(p, "glide")) { p.vy = Math.min(p.vy, WING_GLIDE_FALL); gravity = 0; }
    } else if (!p.onGround && inp.jump && p.jumpHeld && s.wingTime > 0 && p.flightLeft > 0 && p.vy <= 0 && p.jumpsUsed >= 1) {
      p.flightLeft -= dt; p.vy = Math.max(p.vy - WING_LIFT * dt, -WING_MAX_RISE); gravity = 0;  // keep climbing while rising with the key held
    }
    if (!inp.jump && p.vy < -JUMP_CUT_SPEED) gravity *= JUMP_CUT_GRAVITY;  // let go early for a short hop
  }
  p.jumpHeld = inp.jump;
  p.vy = Math.min(MAX_FALL * (inLiquid ? 0.6 : 1), p.vy + gravity * dt);

  // grappling hook pull
  if (p.hook?.state === "hold") {
    const dx = p.hook.x - (p.x + p.w / 2), dy = p.hook.y - (p.y + p.h / 2), d = Math.hypot(dx, dy);
    if (d < HOOK_HOLD_RANGE) { p.vx *= 0.8; p.vy = 0; }
    else { p.vx = (dx / d) * p.hook.pull; p.vy = (dy / d) * p.hook.pull; p.climbing = false; }
    if (justPressed) { p.hook = null; p.vy = -JUMP_SPEED * 0.6; }
  }

  // fall damage
  if (!p.onGround && p.vy > 0 && !p.wasFalling) { p.fallTop = p.y; p.wasFalling = true; }
  if (p.vy <= 0 && !p.onGround) p.wasFalling = false;

  const wasGround = p.onGround;
  moveBody(w, p, p.vx * dt, p.vy * dt, {dropThrough: inp.down && !inLiquid});
  if (p.hitWall) pushDoor(game, p);
  if (p.onGround && !wasGround) landed(game, p, inLiquid);
  if (p.onGround) { p.wasFalling = false; p.fallTop = p.y; }
  if (p.y > w.height * TILE) p.y = w.height * TILE - PLAYER_H - TILE;
  if (p.x < 0) p.x = 0;
  if (p.x + p.w > w.width * TILE) p.x = w.width * TILE - p.w;
  if (p.hitCeiling && p.vy < 0) p.vy = 0;
  if (inLiquid && !p.wasInLiquid) { game.emit("sfx", {key: "splash", x: p.x, y: p.y}); game.particles.burst(p.x + p.w / 2, p.y + p.h / 2, 10, {colors: ["#bfe0ff", "#ffffff"], speed: 120, grav: 300, life: 0.5, spread: Math.PI, angle: -Math.PI / 2}); }
  p.wasInLiquid = inLiquid;
  p.liquid = liq;
}

/** Command. Walking into a closed door opens it. */
function pushDoor(game, p) {
  const dir = p.hitWall, tx = Math.floor((dir > 0 ? p.x + p.w + 1 : p.x - 1) / TILE);
  for (let ty = Math.floor(p.y / TILE); ty <= Math.floor((p.y + p.h - 1) / TILE); ty++) {
    const id = game.world.get(tx, ty);
    if (id !== 0 && TILES[id].doorLike && isSolidTile(id, game.world.frame[game.world.idx(tx, ty)])) { game.toggleDoor(tx, ty); return; }
  }
}

/** Command. Landing: fall damage and dust. */
function landed(game, p, inLiquid) {
  const fell = p.y - p.fallTop;
  if (!inLiquid && fell > FALL_SAFE_PX && !p.stats.fallImmune) {
    const dmg = Math.round(((fell - FALL_SAFE_PX) / TILE) * FALL_DAMAGE_PER_TILE);
    game.damagePlayerPlain(dmg, "a hard landing");
    game.emit("shake", {amount: 3, time: 0.2});
  }
  if (fell > 4 * TILE) { game.emit("sfx", {key: "land", x: p.x, y: p.y, vol: Math.min(1, fell / 200)}); game.particles.burst(p.x + p.w / 2, p.y + p.h, 5, {colors: ["#c8b090", "#a08868"], speed: 50, life: 0.35, spread: Math.PI, angle: -Math.PI / 2}); }
}

/** Command. The grappling hook: fly out, stick to a tile, pull the player in; retract when it misses or the button is released. */
function tickHook(game, p, dt) {
  const hookItem = findHook(p);
  const inp = p.input;
  if (inp.grapple && !p.hookHeld) {
    if (p.hook) p.hook = null;
    else if (hookItem) {
      const a = Math.atan2(inp.aimY - (p.y + p.h / 2), inp.aimX - (p.x + p.w / 2));
      p.hook = {state: "fly", x: p.x + p.w / 2, y: p.y + p.h / 2, vx: Math.cos(a) * (hookItem.speed ?? HOOK_SPEED), vy: Math.sin(a) * (hookItem.speed ?? HOOK_SPEED), reach: hookItem.reach ?? HOOK_REACH, pull: Math.max(HOOK_PULL, (hookItem.speed ?? HOOK_SPEED) * 0.7), ox: p.x + p.w / 2, oy: p.y + p.h / 2};
      game.emit("sfx", {key: "hook", x: p.x, y: p.y});
    }
  }
  p.hookHeld = inp.grapple;
  const h = p.hook;
  if (!h) return;
  if (h.state === "fly") {
    h.x += h.vx * dt; h.y += h.vy * dt;
    if (game.world.isSolid(Math.floor(h.x / TILE), Math.floor(h.y / TILE))) { h.state = "hold"; game.emit("sfx", {key: "tink", x: h.x, y: h.y}); }
    else if (Math.hypot(h.x - h.ox, h.y - h.oy) > h.reach) p.hook = null;
  } else if (h.state === "hold") {
    if (!game.world.isSolid(Math.floor(h.x / TILE), Math.floor(h.y / TILE)) || p.dead) p.hook = null;
  }
}

/** Query. The first hook item in the hotbar or pack: its definition, or null. */
function findHook(p) {
  for (const s of p.inv.slots) if (s && ITEM[s.id]?.kind === "hook") return ITEM[s.id];
  return null;
}

/** Command. Lava, drowning and damaging tiles (spikes, thorns, cactus). */
function tickHazards(game, p, dt) {
  const liq = p.liquid ?? {amount: 0, type: 0};
  if (liq.type === LIQ.LAVA && liq.amount > 0.2) {
    if (p.stats.lavaTime > 0) {
      if (p.lavaLeft <= 0) p.lavaLeft = p.stats.lavaTime;
      p.lavaLeft -= dt;
      if (p.lavaLeft <= 0) p.stats = {...p.stats, lavaTime: 0};
    } else { p.lavaTick -= dt; if (p.lavaTick <= 0) { p.lavaTick = LAVA_DPS_TICK; game.hurtPlayerRaw(LAVA_DAMAGE, "lava"); applyBuff(game, p, "burning", 4); } }
  } else if (p.lavaLeft > 0 && p.stats.lavaTime > 0 && p.onGround) p.lavaLeft = Math.min(p.stats.lavaTime, p.lavaLeft + dt * 0.5);
  if (liq.submerged && liq.type === LIQ.WATER && !p.stats.breathe) {
    p.breath -= dt;
    if (p.breath <= 0) { p.breath = 1; game.hurtPlayerRaw(Math.max(6, Math.round(p.stats.maxHpTotal * 0.06)), "drowning"); }
  } else p.breath = Math.min(BREATH_SECONDS, p.breath + dt * 6);
  p.hazardCd -= dt;
  if (p.hazardCd > 0) return;
  const w = game.world;
  for (let ty = Math.floor(p.y / TILE); ty <= Math.floor((p.y + p.h - 1) / TILE); ty++) {
    for (let tx = Math.floor((p.x - 1) / TILE); tx <= Math.floor((p.x + p.w) / TILE); tx++) {
      const d = TILES[w.get(tx, ty)];
      if (d?.damage && (d.tags?.includes("trap") || d.tags?.includes("hazard") || d.tags?.includes("cactus"))) {
        const touching = overlapsSolid(w, p.x - 1, p.y - 1, p.w + 2, p.h + 2) || d.solid === false;
        if (touching && game.hurtPlayerSource({dmg: d.damage, source: d.name, kb: 1, fromX: (tx + 0.5) * TILE})) { p.hazardCd = HAZARD_TICK; return; }
      }
    }
  }
}

/** Command. Decay damage on tiles that nobody is hitting. */
function tickTileDamage(game, dt) {
  for (const [k, rec] of game.tileDamage) { rec.t -= dt; if (rec.t <= 0) game.tileDamage.delete(k); }
}

export {RESPAWN_SECONDS, BASE_HP, BASE_MANA};
