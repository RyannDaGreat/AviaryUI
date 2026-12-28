/**
 * Scene: queues every sprite of a frame (player, creatures, NPCs, drops, projectiles, particles, hook, cursor) onto the sprite batch.
 * Reads the game; changes nothing. Sprite keys it uses are listed in art/SPRITES.md.
 *
 * Player sprite: 24 x 30 px, feet at the bottom centre, drawn facing right and mirrored for left.
 */
import {ITEM} from "../data/items.js";
import {TILE} from "../consts.js";

export const PLAYER_SPRITE = {w: 24, h: 30};
const ICON = 16;  // every item icon is 16 x 16 px
const HAND_UP = 2;  // px above the hit box centre where the shoulder is
const RUN_FRAMES = 6, RUN_FPS = 12, IDLE_FRAMES = 2, IDLE_FPS = 1.5, SWIM_FRAMES = 4, SWIM_FPS = 7, CLIMB_FRAMES = 2, CLIMB_FPS = 6;
const MOVING_SPEED = 12;  // px/s of horizontal speed above which the run cycle plays
const BOB = [0, -1, 0, 0, -1, 0];  // px the body lifts on each run frame
const FLASH_ON_HURT = 0.85;
const WING_FLAPS_PER_SECOND = 8;
const BLINK_HZ = 14;  // iframe blink rate
const GLOW_BY_RARITY = [null, null, [0.4, 0.7, 1], [0.5, 1, 0.5], [1, 0.8, 0.3], [1, 0.5, 0.2], [1, 0.3, 0.8]];
const DROP_BOB = 2, DROP_BOB_SPEED = 3, DROP_SIZE = 12;
const HOOK_LINK = 5;  // px between chain links
const CHAIN_COLOR = [0.7, 0.72, 0.78, 1];
const SPEAR_SCALE = 1.8;
const BLADE_SCALE_BASE = 16 * Math.SQRT2;  // an icon's diagonal: a blade icon's tip is this far from its grip corner
const ICON_TIP_ANGLE = Math.PI / 4;  // icons point up-right; rotating by (angle + this) points the tip along `angle`
const CURSOR_COLOR = [1, 1, 1, 0.55];
const CURSOR_BAD_COLOR = [1, 0.3, 0.3, 0.55];

/** Pure function. Which player sprite key and body bob for the current pose. @example playerPose({dead: false, climbing: false, swim: false, onGround: true, vx: 100, vy: 0, animT: 0}) // {key: "pg_run_0", bob: 0} */
export function playerPose(p) {
  if (p.dead) return {key: "pg_dead", bob: 0};
  if (p.climbing) return {key: `pg_climb_${Math.floor(p.animT * CLIMB_FPS) % CLIMB_FRAMES}`, bob: 0};
  if (p.swim) return {key: `pg_swim_${Math.floor(p.animT * SWIM_FPS) % SWIM_FRAMES}`, bob: 0};
  if (!p.onGround) return {key: p.vy < 0 ? "pg_jump" : "pg_fall", bob: 0};
  if (Math.abs(p.vx) > MOVING_SPEED) { const f = Math.floor(p.animT * RUN_FPS) % RUN_FRAMES; return {key: `pg_run_${f}`, bob: BOB[f]}; }
  return {key: `pg_idle_${Math.floor(p.animT * IDLE_FPS) % IDLE_FRAMES}`, bob: 0};
}

/** Query. The wings item the player wears, or null. */
const wornWings = p => p.accessories.find(k => k && ITEM[k]?.kind === "wings") ?? null;

/** Command. Queue the whole scene. `cursor` is {tx, ty, ok} for the tile highlight, or null. */
export function drawScene(batch, game, time, cursor = null) {
  drawDrops(batch, game, time);
  for (const n of game.npcs) drawEntity(batch, game, n, time);
  for (const e of game.enemies) if (!e.dead) drawEntity(batch, game, e, time);
  for (const m of game.minions) if (!m.dead) drawEntity(batch, game, m, time);
  drawPlayer(batch, game, time);
  drawProjectiles(batch, game, time);
  game.particles.draw(batch);
  if (cursor) drawCursor(batch, cursor);
}

/** Command. A creature, boss part, NPC or minion: its own `draw(batch, game, time)` if it has one, else its `sprite` key (frame logic belongs to the creature). */
function drawEntity(batch, game, e, time) {
  if (e.draw) { e.draw(batch, game, time); return; }
  const flash = e.flash > 0 ? FLASH_ON_HURT : 0;
  batch.draw(e.sprite, e.x + e.w / 2, e.y + e.h, {ox: e.spriteW / 2, oy: e.spriteH, flip: e.facing < 0, flash, w: e.spriteW, h: e.spriteH});
}

/** Command. Dropped items: icon bobbing slightly, with a soft glow for rare ones. */
function drawDrops(batch, game, time) {
  for (const d of game.drops) {
    const bob = d.onGround ? Math.sin(time * DROP_BOB_SPEED + d.id) * DROP_BOB : 0;
    const x = d.x + d.w / 2, y = d.y + d.h / 2 + bob;
    const glow = GLOW_BY_RARITY[ITEM[d.item.id].rarity];
    if (glow) batch.glow(x, y, DROP_SIZE, [...glow, 0.5]);
    batch.draw(`icon:${d.item.id}`, x, y, {w: DROP_SIZE, h: DROP_SIZE});
  }
}

/** Command. Projectiles: sprite `proj:<key>` when that projectile has its own art, else the shared `proj:<art>`, rotated by velocity or spin, with a glow when the definition has a light. */
function drawProjectiles(batch, game, time) {
  for (const p of game.projectiles) {
    const def = p.def;
    if (def.behavior === "laser") { drawLaser(batch, p); continue; }
    if (def.light) batch.glow(p.x, p.y, Math.max(p.w, p.h) * 1.5, [...def.light, 0.7]);
    const rot = def.rotate === "spin" ? p.age * p.spin : def.rotate === "none" ? 0 : Math.atan2(p.vy, p.vx);
    const own = `proj:${def.key}`;
    batch.draw(batch.atlas.has(own) ? own : `proj:${def.art}`, p.x, p.y, {rot, flash: 0, emit: !!def.light});
  }
}

/** Command. A laser beam: a row of additive glows along its line, fading with its remaining life. */
function drawLaser(batch, p) {
  const len = p.length || p.def.length, steps = Math.ceil(len / TILE), fade = Math.max(0, p.life / p.def.life);
  const [r, g, b] = (p.def.light ?? [1, 1, 1]);
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps * len;
    batch.glow(p.startX + Math.cos(p.angle) * t, p.startY + Math.sin(p.angle) * t, p.width, [r, g, b, fade]);
  }
}

/** Command. The player: wings behind, armour over, held item, hook chain. */
function drawPlayer(batch, game, time) {
  const p = game.player;
  if (p.dead) { batch.draw("pg_dead", p.x + p.w / 2, p.y + p.h, {ox: PLAYER_SPRITE.w / 2, oy: PLAYER_SPRITE.h, flip: p.facing < 0}); return; }
  if (p.iframes > 0 && Math.floor(time * BLINK_HZ) % 2 === 0) return;
  const {key, bob} = playerPose(p);
  const x = p.x + p.w / 2, y = p.y + p.h + bob, flip = p.facing < 0, flash = p.flash > 0 ? FLASH_ON_HURT : 0;
  const base = {ox: PLAYER_SPRITE.w / 2, oy: PLAYER_SPRITE.h, flip, flash};
  drawHook(batch, p);
  const wings = wornWings(p);
  if (wings && (!p.onGround || p.flightLeft > 0)) batch.draw(`wings:${wings}_${Math.floor(time * WING_FLAPS_PER_SECOND) & 1}`, x, y, base);
  batch.draw(key, x, y, base);
  p.armor.forEach((a, slot) => { if (a) batch.draw(`armor:${a}`, x, y, base); });
  drawHeld(batch, p);
}

/** Command. The item in hand: a swing arc, a thrust, a pickaxe swing, or the item resting at the hand. */
function drawHeld(batch, p) {
  const cx = p.x + p.w / 2, cy = p.y + p.h / 2 - HAND_UP;
  const s = p.use.swing, v = p.use.swingVisual;
  if (s) {
    const icon = `icon:${s.def.key}`;
    if (s.mode === "swing") {
      const scale = ((s.def.size ?? 30) + 8) / BLADE_SCALE_BASE;
      batch.draw(icon, cx, cy, {ox: 0, oy: ICON, rot: s.angle + ICON_TIP_ANGLE, sx: scale, sy: scale});
    } else {
      const out = (s.def.reach ?? 48) * s.ext;
      batch.draw(icon, cx + Math.cos(s.aim) * out * 0.5, cy + Math.sin(s.aim) * out * 0.5, {ox: ICON / 2, oy: ICON / 2, rot: s.aim + ICON_TIP_ANGLE, sx: SPEAR_SCALE, sy: SPEAR_SCALE});
    }
  } else if (v) {
    const a = v.angle0 + (v.angle1 - v.angle0) * Math.min(1, v.t / v.dur);
    batch.draw(`icon:${v.item}`, cx, cy, {ox: 0, oy: ICON, rot: a + ICON_TIP_ANGLE, sx: 1.1, sy: 1.1});
  } else {
    const slot = p.inv.slots[p.selected];
    const def = slot && ITEM[slot.id];
    if (def && HELD_KINDS.has(def.kind)) {
      const aim = Math.atan2(p.input.aimY - cy, p.input.aimX - cx);
      const aimed = AIMED_KINDS.has(def.kind);
      batch.draw(`icon:${def.key}`, cx + p.facing * 5, cy + 4, aimed ? {ox: ICON / 2, oy: ICON / 2, rot: p.facing > 0 ? aim : aim + Math.PI, flip: p.facing < 0} : {ox: 0, oy: ICON, flip: p.facing < 0, rot: p.facing > 0 ? -0.2 : 0.2});
    }
  }
}

const HELD_KINDS = new Set(["pick", "axe", "hammer", "sword", "spear", "bow", "gun", "staff", "tome", "summon", "thrown", "boomerang", "spinner", "bomb"]);
const AIMED_KINDS = new Set(["bow", "gun", "staff", "tome", "summon"]);

/** Command. The grappling hook chain and head. */
function drawHook(batch, p) {
  if (!p.hook) return;
  const x0 = p.x + p.w / 2, y0 = p.y + p.h / 2, dx = p.hook.x - x0, dy = p.hook.y - y0, len = Math.hypot(dx, dy);
  for (let d = HOOK_LINK; d < len; d += HOOK_LINK) batch.rect(x0 + dx * d / len - 1, y0 + dy * d / len - 1, 2, 2, CHAIN_COLOR);
  batch.draw("proj:hook_head", p.hook.x, p.hook.y, {rot: Math.atan2(dy, dx)});
}

/** Command. The tile highlight at the cursor: white when the player can reach it, red when not. */
function drawCursor(batch, c) {
  const color = c.ok ? CURSOR_COLOR : CURSOR_BAD_COLOR, x = c.tx * TILE, y = c.ty * TILE;
  batch.rect(x, y, TILE, 1, color, {emit: true}); batch.rect(x, y + TILE - 1, TILE, 1, color, {emit: true});
  batch.rect(x, y + 1, 1, TILE - 2, color, {emit: true}); batch.rect(x + TILE - 1, y + 1, 1, TILE - 2, color, {emit: true});
}
