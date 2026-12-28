/**
 * The boss-fight bot: a deterministic scripted player used by tests/bosses.mjs. It plays the way a careful human does: it reads the telegraphs
 * (`game.bosses.hazards()`), looks at the shots in the air, keeps its distance, jumps, aims at the best weak point of the boss with its bow and drinks
 * a healing potion when low. It uses ONLY the player's own inputs (`player.input`) and the quick-heal helper; it never edits the player or the boss.
 *
 * Movement: every DECIDE_EVERY frames it simulates a handful of candidate moves (left, right, stay, each with or without a jump) a short time ahead
 * against the shots, zones and boss bodies, and takes the cheapest. The kinematics mirror core/player.js (constants are copied here on purpose:
 * if the player's movement changes, the bot should be re-checked).
 */
import {tryQuickHeal, tryQuickMana} from "../src/game/core/useitem.js";
import {hasLineOfSight} from "../src/game/core/physics.js";
import {TILES} from "../src/game/data/tiles.js";
import {TILE, LIQ} from "../src/game/consts.js";

// ---- player movement (copied from core/player.js)
const RUN_SPEED = 190, ACCEL = 1700, FRICTION = 1900, AIR_ACCEL = 1000, AIR_FRICTION = 260, GRAVITY = 1500, JUMP_SPEED = 470, MAX_FALL = 640;
// ---- bot tuning
const DECIDE_EVERY = 3;  // frames between decisions (20 per second)
const JUMP_HOLD_FRAMES = 30;  // half a second: a full-height jump rises for about 0.3 s
const REACTION_FRAMES = 14;  // a human needs about a quarter of a second to see a telegraph and press a key: the chosen move reaches the keys this late
const HORIZON = 0.8, SIM_STEP = 0.05;  // seconds simulated ahead, and its step
const HIT_COST = 100, TELEGRAPH_COST = 40, TRAP_COST = 70, LAVA_COST = 1500;  // per second: a pit of lava is worse than any hit (a swimmer cannot dodge or jump)  // cost of being hit (per damage point / 10), standing in a zone without damage, standing on a damaging tile
const HEAL_BELOW = 0.45;  // drink a potion below this share of the health
const MANA_BELOW = 0.2;
const SWITCH_PENALTY = 0.6;  // a change of move costs this much: stops flicker
const SAFE_PAD = 4;  // px around hit boxes
const RANGE = {min: 130, max: 330};  // px: where the bot wants to stand from its target (bow range)
const CENTER_PULL = 0.015;  // cost per px from the arena centre: do not get cornered
const RANGE_COST = 0.05;  // cost per px outside the wanted range
const FLOOR_PROBE_TILES = 40;
const PIT_DEPTH = 3 * TILE, PIT_COST = 1500;  // a drop this deep (px) or deeper cannot be jumped out of (a jump is about 4.6 tiles but a pit has walls to climb): cost per second
const SIM_FLOOR_LIFT = 4;  // px: the floor probe starts this far above the feet so a step of this height is still floor

const JUMP_DELAYS = [0, 0.15, 0.3, 0.45];  // seconds a planned jump waits: a charge is jumped at the last moment, not as soon as it is seen

/** Pure function. The bot's candidate moves: [dir -1|0|1, jump 0|1, seconds before the jump]. @example CANDIDATES.length // 15 */
export const CANDIDATES = [[-1, 0, 0], [0, 0, 0], [1, 0, 0], ...JUMP_DELAYS.flatMap(delay => [-1, 0, 1].map(dir => [dir, 1, delay]))];

/** Pure function. Distance from a point to a box. @example boxDistance(0, 0, {x: 3, y: 0, w: 2, h: 2}) // 3 */
export function boxDistance(px, py, b) {
  const dx = Math.max(b.x - px, 0, px - (b.x + b.w)), dy = Math.max(b.y - py, 0, py - (b.y + b.h));
  return Math.hypot(dx, dy);
}

/** Pure function. Do a circle (centre, radius) and a box overlap? @example circleHitsBox(0, 0, 5, {x: 4, y: 0, w: 2, h: 2}) // true */
export const circleHitsBox = (cx, cy, r, b) => boxDistance(cx, cy, b) <= r;

export class Bot {
  /**
   * @param {object} game
   * @param {{range?: {min: number, max: number}, melee?: boolean}} [opt]
   */
  constructor(game, opt = {}) {
    this.game = game;
    this.range = opt.range ?? RANGE;
    this.frame = 0;
    this.move = [0, 0, 0];
    this.pending = [];  // moves chosen but not yet pressed (reaction delay)
    this.jumpHold = false;
    this.heldFrames = 0;
    this.prev = new Map();  // projectile id -> last [x, y]: orbiting shots have no velocity, so their motion is measured
    this.stats = {damageTaken: 0, shots: 0, potions: 0, byPhase: [0, 0, 0, 0]};
    this.lastHp = game.player.hp;
  }

  /** Command. Choose this frame's inputs. Call before `game.update`. */
  step() {
    const g = this.game, p = g.player, inp = p.input;
    this.track();
    if (p.dead) { inp.left = inp.right = inp.jump = inp.use1 = false; return; }
    if (this.frame++ % DECIDE_EVERY === 0) this.decide();
    this.pending.push(this.move);
    this.drive(this.pending.length > REACTION_FRAMES ? this.pending.shift() : [0, 0, 0]);
    this.fight();
    this.heal();
  }

  /** Command. Count damage taken per boss phase (health drops between frames; heals are ignored). */
  track() {
    const g = this.game, p = g.player, phase = g.bosses.hud()?.phase ?? 0;
    if (p.hp < this.lastHp) { this.stats.damageTaken += this.lastHp - p.hp; this.stats.byPhase[phase] += this.lastHp - p.hp; }
    this.lastHp = p.hp;
  }

  // ---------------------------------------------------------------- movement

  /** Command. Pick the cheapest candidate move for the next HORIZON seconds. */
  decide() {
    const threats = this.collectThreats();
    let best = null, bestCost = Infinity;
    for (const c of CANDIDATES) {
      const cost = this.simulate(c, threats) + (c[0] === this.move[0] && c[1] === this.move[1] && c[2] === this.move[2] ? 0 : SWITCH_PENALTY);
      if (cost < bestCost) { bestCost = cost; best = c; }
    }
    this.move = best;
  }

  /** Command. Apply the chosen move to the player's inputs (a jump is held while rising for full height, then released). */
  drive(move) {
    const p = this.game.player, inp = p.input, [dir, wantJump, delay] = move, jump = wantJump && delay === 0;  // a delayed plan is re-made every decision: the jump is pressed when its delay is 0
    inp.left = dir < 0; inp.right = dir > 0;
    if (jump && p.onGround) { this.jumpHold = true; this.heldFrames = 0; }
    if (this.jumpHold && ++this.heldFrames > JUMP_HOLD_FRAMES) this.jumpHold = false;  // wings fly while the key is held: a jump key is not held longer than a jump lasts
    if (this.jumpHold && (p.vy > 0 || (!p.onGround && p.vy === 0))) this.jumpHold = false;
    inp.jump = this.jumpHold && (jump || !p.onGround);
    if (p.onGround && !jump) this.jumpHold = false;
  }

  /**
   * Query. Everything that can hurt in the next moments, in one flat list of {kind, ...} records. Shots with positions measured between frames.
   * @returns {object[]}
   */
  collectThreats() {
    const g = this.game, out = [], seen = new Map();
    for (const e of g.enemies) {
      if (e.dead || e.friendly || !(e.damage > 0) || (e.dmgMul ?? 1) <= 0 || e.noContactDamage || e.untouchable) continue;
      out.push({kind: "body", box: {x: e.x - SAFE_PAD, y: e.y - SAFE_PAD, w: e.w + 2 * SAFE_PAD, h: e.h + 2 * SAFE_PAD}, vx: e.vx ?? 0, vy: e.vy ?? 0, dmg: e.damage * (e.dmgMul ?? 1)});
    }
    for (const pr of g.projectiles) {
      if (pr.owner !== "enemy" || pr.dead) continue;
      seen.set(pr.id, [pr.x, pr.y]);
      const was = this.prev.get(pr.id), beh = pr.def.behavior;
      if (beh === "laser") { out.push({kind: "beam", x: pr.x, y: pr.y, angle: pr.angle, len: pr.beamLength ?? pr.def.length, width: (pr.width ?? 6) + 6, dmg: pr.dmg, until: pr.life}); continue; }
      const vx = was ? (pr.x - was[0]) * 60 : pr.vx, vy = was ? (pr.y - was[1]) * 60 : pr.vy;
      const falls = beh === "falling" || pr.def.grav > 0;
      out.push({kind: "shot", x: pr.x, y: pr.y, vx, vy, grav: falls && beh !== "wave" ? pr.def.grav : 0, r: Math.max(pr.w, pr.h) / 2 + SAFE_PAD, dmg: pr.dmg, wave: beh === "wave"});
    }
    this.prev = seen;
    for (const z of g.bosses.hazards()) out.push({kind: "zone", z, dmg: z.dmg > 0 ? z.dmg : TELEGRAPH_COST / 2});
    return out;
  }

  /** Query. The cost of a candidate move: hits suffered while following it, plus how far it leaves the bot from where it wants to stand. */
  simulate(candidate, threats) {
    const g = this.game, p = g.player, s = p.stats, def = s.defense / 2;
    const maxSpeed = RUN_SPEED * (1 + s.moveSpeed) * (p.buffs.has("chilled") ? 0.75 : 1) * (p.buffs.has("slowed") ? 0.6 : 1) * (p.buffs.has("honey_stuck") ? 0.6 : 1);
    const accel = (p.onGround ? ACCEL : AIR_ACCEL) * (1 + s.acceleration);
    let x = p.x, y = p.y, vx = p.vx, vy = p.vy, ground = p.onGround;
    const wind = g.bosses.wind();  // a player sees the gust (the flurry before a flip) and leans into it
    let cost = 0;
    const startFloor = this.floorBelow(p.x + p.w / 2, p.y + p.h - SIM_FLOOR_LIFT) ?? p.y + p.h;
    for (let t = SIM_STEP; t <= HORIZON + 1e-9; t += SIM_STEP) {
      if (candidate[1] && ground && t >= candidate[2]) { vy = -JUMP_SPEED * (1 + s.jump); ground = false; }
      const a = (ground ? ACCEL : AIR_ACCEL) * (1 + s.acceleration);
      if (candidate[0] !== 0) vx = Math.max(-maxSpeed, Math.min(maxSpeed, vx + candidate[0] * a * SIM_STEP));
      else { const f = (ground ? FRICTION : AIR_FRICTION) * SIM_STEP; vx = Math.abs(vx) <= f ? 0 : vx - Math.sign(vx) * f; }
      vy = Math.min(MAX_FALL, vy + GRAVITY * SIM_STEP);
      x += (vx + wind) * SIM_STEP; y += vy * SIM_STEP;  // the wind drifts the player on top of their own movement
      const floorY = this.floorBelow(x + p.w / 2, y + p.h - SIM_FLOOR_LIFT);  // the floor under THIS column: ledges and pits count
      if (floorY !== null && y + p.h >= floorY && vy >= 0) { y = floorY - p.h; vy = 0; ground = true; }
      else if (ground && (floorY === null || floorY > y + p.h + SIM_FLOOR_LIFT)) ground = false;  // walked off an edge
      cost += this.exposure({x, y, w: p.w, h: p.h}, t, threats, def) * (1 - 0.3 * (t / HORIZON));
      if (ground && this.trapAt(x + p.w / 2, y + p.h)) cost += TRAP_COST * SIM_STEP;
      if (floorY === null || floorY > startFloor + PIT_DEPTH) cost += PIT_COST * SIM_STEP;  // a pit it could not climb out of
      if (floorY !== null && this.lavaAt(x + p.w / 2, floorY - 1)) cost += LAVA_COST * SIM_STEP;  // over or in a lava pit
      cost += this.positionCost(x + p.w / 2);
    }
    return cost;
  }

  /** Query. Cost of standing at a given x: distance from the wanted band around the target, and from the arena centre. */
  positionCost(px) {
    const g = this.game, a = g.bosses.arena(), target = this.target;
    let c = 0;
    if (a) c += Math.abs(px - a.x) * CENTER_PULL;
    if (target) {
      const d = Math.abs(px - (target.x + target.w / 2));
      c += Math.max(0, this.range.min - d, d - this.range.max) * RANGE_COST;
    }
    return c;
  }

  /** Query. Cost of the player box at time `t` ahead against every threat. */
  exposure(box, t, threats, defense) {
    let cost = 0;
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    for (const th of threats) {
      let hit = false;
      switch (th.kind) {
        case "body": hit = boxesOverlap(box, {x: th.box.x + th.vx * t, y: th.box.y + th.vy * t, w: th.box.w, h: th.box.h}); break;
        case "shot": {
          const sx = th.x + th.vx * t, sy = th.y + th.vy * t + 0.5 * th.grav * t * t;
          hit = circleHitsBox(sx, sy, th.r, box);
          break;
        }
        case "beam": hit = t < th.until && distToRay(cx, cy, th.x, th.y, th.angle, th.len) < th.width / 2 + box.w / 2; break;
        case "zone": {
          const z = th.z;
          const active = t >= z.timeToActive && t <= z.timeToActive + z.activeLeft;
          if (active && shapeHits(z.at(t), box)) { cost += (Math.max(1, th.dmg - defense) / 10) * HIT_COST; if (z.dmg === 0) cost += 0; }
          continue;
        }
        default: break;
      }
      if (hit) cost += (Math.max(1, th.dmg - defense) / 10) * HIT_COST;
    }
    return cost;
  }

  /** Query. The top of the floor under (x, y) in px, or null. */
  floorBelow(x, y) {
    const w = this.game.world, tx = Math.floor(x / TILE);
    for (let ty = Math.floor(y / TILE); ty < Math.min(w.height, Math.floor(y / TILE) + FLOOR_PROBE_TILES); ty++) if (w.isSolid(tx, ty) || w.isPlatform(tx, ty)) return ty * TILE;
    return null;
  }

  /** Query. Is the floor tile under this x a damaging one (a flame trap)? */
  trapAt(x, floorY) {
    const id = this.game.world.get(Math.floor(x / TILE), Math.floor(floorY / TILE));
    return !!(id && TILES[id].damage);
  }

  /** Query. Is there lava at this point (px)? The bot keeps out of lava and never jumps over it: a swimmer cannot dodge. */
  lavaAt(x, y) {
    const w = this.game.world, tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    return w.liq[w.idx(tx, ty)] > 0 && w.liqType[w.idx(tx, ty)] === LIQ.LAVA;
  }

  // ---------------------------------------------------------------- shooting

  /** Query. The boss entity to shoot at: the one with the best damage multiplier per distance among those that can be hurt right now. */
  pickTarget() {
    const g = this.game, p = g.player, c = {x: p.x + p.w / 2, y: p.y + p.h / 2};
    let best = null, bestScore = -Infinity;
    for (const e of g.enemies) {
      if (e.dead || e.friendly || e.untouchable || e.invulnerable || e.boss !== true) continue;
      if (e.armored?.(g)) continue;
      const mult = e.damageTaken ? e.damageTaken(g, {dmg: 1}) : 1;
      const ex = e.x + e.w / 2, ey = e.y + e.h / 2, d = Math.hypot(ex - c.x, ey - c.y);
      if (!hasLineOfSight(g.world, c.x, c.y, ex, ey)) continue;
      const score = mult / (1 + d / 300);
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  /** Command. Aim at the target with a lead for its motion and fire while it is in line of sight. */
  fight() {
    const g = this.game, p = g.player, inp = p.input;
    this.target = this.pickTarget() ?? this.target;
    const t = this.pickTarget();
    if (!t) { inp.use1 = false; return; }
    const held = p.inv.slots[p.selected], speed = 700;  // bow arrows leave at 700 px/s (data/items ranged.js default)
    const ex = t.x + t.w / 2, ey = t.y + t.h / 2, d = Math.hypot(ex - (p.x + p.w / 2), ey - (p.y + p.h / 2));
    const lead = d / speed;
    inp.aimX = ex + (t.vx ?? 0) * lead; inp.aimY = ey + (t.vy ?? 0) * lead - 0.5 * 300 * lead * lead * 0;
    inp.use1 = !!held;
    this.target = t;
    this.stats.shots++;
  }

  /** Command. Drink a healing potion when low and a mana potion when empty. */
  heal() {
    const g = this.game, p = g.player;
    if (p.hp < p.stats.maxHpTotal * HEAL_BELOW && tryQuickHeal(g, p)) this.stats.potions++;
    if (p.stats.maxManaTotal > 0 && p.mana < p.stats.maxManaTotal * MANA_BELOW) tryQuickMana(g, p);
  }
}

/** Pure function. Do two boxes overlap? @example boxesOverlap({x: 0, y: 0, w: 4, h: 4}, {x: 3, y: 3, w: 4, h: 4}) // true */
export const boxesOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Pure function. Distance from a point to a ray segment of length len from (x0, y0) along angle. @example distToRay(5, 3, 0, 0, 0, 10) // 3 */
export function distToRay(px, py, x0, y0, angle, len) {
  const dx = Math.cos(angle), dy = Math.sin(angle), t = Math.max(0, Math.min(len, (px - x0) * dx + (py - y0) * dy));
  return Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t));
}

/** Pure function. Does a zone shape (see core/bosses/zones.js) overlap a box? The bot re-implements it so a bug there cannot hide in both. */
export function shapeHits(s, b) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, pad = 2;
  switch (s.type) {
    case "circle": return circleHitsBox(s.x, s.y, s.r + pad, b);
    case "rect": return boxesOverlap(b, s);
    case "line": return distToSegment(cx, cy, s.x0, s.y0, s.x1, s.y1) < s.width / 2 + b.w / 2 + pad;
    case "cone": {
      const dx = cx - s.x, dy = cy - s.y, d = Math.hypot(dx, dy);
      if (d > s.len) return false;
      let da = Math.atan2(dy, dx) - s.angle;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      return Math.abs(da) < s.spread / 2 + Math.atan2(b.w, Math.max(d, 1));
    }
    default: throw new Error(`bot: unknown zone shape ${s.type}`);
  }
}

/** Pure function. Distance from a point to a segment. @example distToSegment(0, 3, -5, 0, 5, 0) // 3 */
export function distToSegment(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy, t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / l2));
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}
