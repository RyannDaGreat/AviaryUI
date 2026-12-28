/**
 * Helpers for writing weapons. A weapon is a plain object (see `weapon()`); its `fire(g, tank, aim)` makes projectiles,
 * beams, zones or direct effects on the Game `g`. Nothing here touches the DOM.
 *
 * `aim` = {x, y: muzzle position, vx, vy: launch velocity (px/s), angle: degrees, rad: radians, power: 0-100,
 *          dx, dy: unit barrel direction (dy is negative when aiming up), pivotX, pivotY}.
 */
import {AIR} from "../terrain.js";

/**
 * Pure function. Checks and completes a weapon definition.
 *
 * @param {{id:string, name:string, group:string, icon:string, rating:number, desc:string, fire:Function, uses?:number,
 *   sfx?:string, ai?:{kind?:string, r?:number, dmg?:number, offset?:number}}} w
 * @returns {object} the weapon with defaults filled in: uses 1, sfx "cannon", ai {kind: "ballistic", r: 30, dmg: 30}
 *
 * @example weapon({id: "x", name: "X", group: "Shells", icon: "mdi:circle", rating: 2, desc: "A shell.", fire() {}}).uses // 1
 */
export function weapon(w) {
  for (const key of ["id", "name", "group", "icon", "rating", "desc", "fire"]) if (w[key] === undefined) throw new Error("weapon " + (w.id ?? "?") + " lacks " + key);
  return {uses: 1, sfx: "cannon", ...w, ai: {kind: "ballistic", r: 30, dmg: 30, ...w.ai}};
}

/**
 * Command. Spawns one projectile from the muzzle.
 *
 * @param {object} g - Game
 * @param {object} tank - the shooter
 * @param {object} aim
 * @param {object} spec - projectile fields (see Game.spawn): look, color, trail, windMul, gravMul, drag, r, blast, hit, tick,
 *   apex, life, expire, ghost, ... plus `vx`/`vy` to override the launch velocity, `angleOffset` (degrees) and `speed`
 *   (multiplies the launch speed)
 * @returns {object} the projectile
 */
export function launch(g, tank, aim, spec = {}) {
  const {angleOffset = 0, speed = 1, weaponId, ...rest} = spec;
  let vx = aim.vx * speed, vy = aim.vy * speed;
  if (angleOffset) {
    const a = angleOffset * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    [vx, vy] = [vx * c + vy * s, -vx * s + vy * c];  // screen y points down, so a positive offset turns the shot counter-clockwise (up)
  }
  return g.spawn({x: aim.x, y: aim.y, vx, vy, owner: tank.index, weapon: weaponId ?? tank.slot?.id, ...rest});
}

/**
 * Command. Spawns `count` projectiles from one point with their directions fanned out evenly over `spreadDeg`
 * (centred on `baseVx`, `baseVy`).
 *
 * @param {object} g
 * @param {{x:number, y:number, vx:number, vy:number}} from - origin and velocity of the middle of the fan
 * @param {number} count
 * @param {number} spreadDeg - total angle from the first to the last projectile
 * @param {object} spec - fields for every projectile; `owner` and `weapon` are needed
 * @returns {object[]}
 *
 * @example fan(g, {x: 100, y: 100, vx: 0, vy: -200}, 3, 40, {owner: 0, weapon: "trident"}).length // 3
 */
export function fan(g, from, count, spreadDeg, spec) {
  const out = [], speed = Math.hypot(from.vx, from.vy), base = Math.atan2(from.vy, from.vx);
  for (let i = 0; i < count; i++) {
    const f = count === 1 ? 0 : i / (count - 1) - 0.5, a = base + f * spreadDeg * Math.PI / 180;
    out.push(g.spawn({...spec, x: from.x, y: from.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed}));
  }
  return out;
}

/**
 * Pure function. Blast options with the usual fields; spread into `blast` of a projectile or into `g.explode`.
 *
 * @example blast(40, 55) // {r: 40, dmg: 55, kind: "boom"}
 * @example blast(20, 15, {kind: "pop", soft: true}) // {r: 20, dmg: 15, kind: "pop", soft: true}
 */
export function blast(r, dmg, extra = {}) { return {r, dmg, kind: "boom", ...extra}; }

/**
 * Command. The most common weapon: one projectile with a blast on impact.
 *
 * @param {{r:number, dmg:number, proj?:object, blastExtra?:object}} o - `proj` overrides projectile fields
 * @returns {(g, tank, aim) => void} a `fire` function
 */
export function simpleShot({r, dmg, proj = {}, blastExtra = {}}) {
  return (g, tank, aim) => { launch(g, tank, aim, {blast: blast(r, dmg, blastExtra), ...proj}); };
}

/**
 * Command. Reflects a velocity off a surface normal, keeping `keep` of its speed.
 *
 * @param {{vx:number, vy:number}} p - changed in place
 * @param {{nx:number, ny:number}} hit - surface normal (unit, pointing out of the ground)
 * @param {number} keep - 1 keeps all speed; 0.6 loses 40 percent
 *
 * @example const p = {vx: 100, vy: 200}; bounce(p, {nx: 0, ny: -1}, 0.5); [p.vx, p.vy] // [50, -100]
 */
export function bounce(p, hit, keep = 0.7) {
  const d = p.vx * hit.nx + p.vy * hit.ny;
  p.vx = (p.vx - 2 * d * hit.nx) * keep; p.vy = (p.vy - 2 * d * hit.ny) * keep;
}

/**
 * Command. Casts a straight beam from (x, y) along `rad`, stopping at `len`. It can carve a tunnel, hurt every tank on
 * the line and bounce once off ground. Draws itself with Game.addBeam.
 *
 * @param {object} g
 * @param {number} x
 * @param {number} y
 * @param {number} rad - direction in radians (screen coordinates: y down)
 * @param {{len?:number, carve?:number, dmg?:number, owner?:number, weapon?:string, color?:string, width?:number, stopAtGround?:boolean, bounces?:number, life?:number}} o
 *   `carve` is the tunnel radius (0 = leave ground alone); `stopAtGround` ends the beam at the first ground pixel
 * @returns {{x:number, y:number}} where the beam ended
 */
export function castBeam(g, x, y, rad, o = {}) {
  const len = o.len ?? 700, dx = Math.cos(rad), dy = Math.sin(rad), hurt = new Set();
  let cx = x, cy = y, left = len, bounces = o.bounces ?? 0, dirx = dx, diry = dy, pts = [[x, y]];
  while (left > 0) {
    const step = Math.min(left, 3);
    const nx = cx + dirx * step, ny = cy + diry * step;
    for (const t of g.tanks) {
      if (!t.alive || hurt.has(t) || (t.index === o.owner && len - left < 30)) continue;
      if (Math.hypot(t.x - nx, t.cy - ny) < 14) { hurt.add(t); if (o.dmg) g.damage(t, o.dmg, {owner: o.owner, weapon: o.weapon}); }
    }
    const hitGround = g.terrain.solid(nx, ny);
    if (hitGround && o.stopAtGround) { if (o.carve) g.terrain.carveCircle(nx, ny, o.carve, true); cx = nx; cy = ny; break; }
    if (hitGround && bounces > 0) {
      const n = g.terrain.normalAt(nx, ny), d = dirx * n.x + diry * n.y;
      dirx -= 2 * d * n.x; diry -= 2 * d * n.y; bounces--; pts.push([cx, cy]); left -= step; continue;
    }
    if (hitGround && o.carve) g.terrain.carveCircle(nx, ny, o.carve, true);
    cx = nx; cy = ny; left -= step;
    if (cx < -50 || cx > g.terrain.w + 50 || cy < -400 || cy > g.terrain.h + 50) break;
  }
  pts.push([cx, cy]);
  for (let i = 0; i + 1 < pts.length; i++) g.addBeam({x1: pts[i][0], y1: pts[i][1], x2: pts[i + 1][0], y2: pts[i + 1][1], color: o.color, width: o.width, life: o.life});
  g.emit({t: "beam", x: x, y: y, x2: cx, y2: cy, weapon: o.weapon});
  return {x: cx, y: cy};
}

const TAU = Math.PI * 2;

/**
 * Pure function. An angle wrapped into -PI..PI.
 *
 * @example wrapAngle(3 * Math.PI / 2) // -PI / 2 (about -1.571)
 */
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Command. Turns a projectile's velocity towards (tx, ty) by at most `maxTurn * h` radians. Changes p.vx and p.vy in place.
 *
 * @param {{x:number, y:number, vx:number, vy:number}} p
 * @param {number} tx - target x
 * @param {number} ty - target y
 * @param {number} maxTurn - radians per second
 * @param {number} h - step in seconds
 * @param {number} [speed] - speed after the turn (default: keep the current speed)
 *
 * @example const p = {x: 0, y: 0, vx: 100, vy: 0}; steerToward(p, 0, 100, Math.PI / 2, 1); [Math.round(p.vx), Math.round(p.vy)] // [0, 100]
 * @example const p = {x: 0, y: 0, vx: 100, vy: 0}; steerToward(p, 0, 100, 0.1, 1); p.vy > 0 && p.vy < 20 // true (turns a little only)
 */
export function steerToward(p, tx, ty, maxTurn, h, speed = Math.hypot(p.vx, p.vy)) {
  const have = Math.atan2(p.vy, p.vx), diff = wrapAngle(Math.atan2(ty - p.y, tx - p.x) - have), limit = maxTurn * h;
  const a = have + Math.max(-limit, Math.min(limit, diff));
  p.vx = Math.cos(a) * speed; p.vy = Math.sin(a) * speed;
}

/**
 * Pure function. `count` unit vectors evenly spread round a full circle, the first pointing straight up.
 *
 * @returns {{x:number, y:number}[]}
 *
 * @example ring(4).map((v) => [Math.round(v.x), Math.round(v.y)]) // [[0, -1], [1, 0], [0, 1], [-1, 0]]
 */
export function ring(count) {
  return Array.from({length: count}, (_, i) => ({x: Math.sin(i / count * TAU), y: -Math.cos(i / count * TAU)}));
}

/** Command. Explodes a projectile where it is with its own `blast` options and removes it (the `expire` hook of timed shells). */
export const detonate = (g, p) => { g.explode(p.x, p.y, {...p.blast, owner: p.owner, weapon: p.weapon}); p.dead = true; };

/** Command. Applies `effect(g, p, hit)` at the first hit of any kind and removes the shell. For weapons that act once on impact. */
export const onImpact = (effect) => ({hit(g, p, h) { effect(g, p, h); return false; }});

/** Query. The ground height at column x (the world height when the column is empty). */
export const groundAt = (g, x) => Math.min(g.terrain.h, g.terrain.floorBelow(x, 0));

/**
 * Command. Fills the air in a disc (radius `outer`) with `mat`, but keeps the air inside the smaller disc (radius `inner`):
 * a hollow dome that stands on the ground, for ice shells and bunkers. Returns the pixels added.
 *
 * @param {object} t - Terrain
 * @example dome(g.terrain, 300, 400, 31, 22, ICE) // a 9 px thick shell of ice round a tank at (300, 400)
 */
export function dome(t, cx, cy, outer, inner, mat) {
  const hollow = [];
  for (let y = Math.floor(cy - inner); y <= Math.ceil(cy + inner); y++) {
    for (let x = Math.floor(cx - inner); x <= Math.ceil(cx + inner); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= inner * inner && t.get(x, y) === AIR) hollow.push([x, y]);
    }
  }
  const added = t.addCircle(cx, cy, outer, mat);
  for (const [x, y] of hollow) t.set(x, y, AIR);
  return added;
}
