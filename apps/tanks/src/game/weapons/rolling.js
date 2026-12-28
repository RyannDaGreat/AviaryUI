/**
 * The rolling engine shared by every crawler: shells that land and keep moving along the ground.
 * One shared engine (`rolling`) follows the surface one pixel column at a time; each weapon gives it a speed and a few rules.
 * A rolling projectile has `fixed` set (the engine does not move it) and `ghost` set (it ignores ground); `tick` moves it.
 */
import {bounce} from "./kit.js";
import {AIR} from "../terrain.js";

const NEVER_HIT_GROUND = 1e9;     // a "ghost" time so long that the shell never touches ground again
const DROP_PER_PX = 4;            // ground that falls away more than this per pixel of travel makes the roller leave the ground
const SNAP_DOWN = 12;             // on landing, the ground must be within this many px under the shell to start rolling
const SLOPE_SMOOTH = 0.15;        // how fast the remembered slope follows the ground (per pixel rolled)
const MIN_DIR_SPEED = 5;          // below this sideways speed (px/s) a landing shell rolls down the slope instead
const GAP_HOP_UP = 150;           // upward speed of a Waddler hop over a gap (px/s)
const GAP_HOP_FORWARD = 1.8;      // a hop moves forward this much faster than the walk

const WALL = {kind: "wall"}, GAP = {kind: "gap"};

/**
 * Pure function. Share of gravity that pulls a roller along a slope.
 *
 * @param {number} slope - ground drop per pixel of travel (positive = downhill, 1 = 45 degrees)
 * @returns {number} sine of the slope angle, -1..1
 *
 * @example slopeSin(1) // 0.7071
 * @example slopeSin(-0.5) // -0.4472 (uphill)
 */
export function slopeSin(slope) { return slope / Math.hypot(1, slope); }

/**
 * Query. Looks at one pixel column in front of a roller whose feet are at `feetY`.
 *
 * @param {object} t - Terrain
 * @param {number} x - the column
 * @param {number} feetY - y of the lowest point of the roller
 * @param {number} climb - the tallest step it can climb in one pixel
 * @returns {{kind:"ground", y:number}|{kind:"wall"}|{kind:"gap"}} the new feet height, a wall that is too tall, or no ground within DROP_PER_PX
 *
 * @example probeColumn(terrain, 100, 300, 2) // {kind: "ground", y: 301} when the ground top there is 301
 */
function probeColumn(t, x, feetY, climb) {
  const col = Math.floor(x), top = Math.floor(feetY) - climb - 1;
  if (t.get(col, top) !== AIR) return WALL;
  for (let y = top; y <= feetY + DROP_PER_PX; y++) if (t.get(col, y + 1) !== AIR) return {kind: "ground", y: y + 1};
  return GAP;
}

/**
 * Command. Sets a landed projectile on the ground under it. Changes p.y.
 *
 * @returns {boolean} false when there is no ground within SNAP_DOWN px below it
 */
export function snapToGround(t, p) {
  const col = Math.floor(p.x);
  for (let y = Math.floor(p.y) - 2; y < p.y + SNAP_DOWN; y++) {
    if (t.get(col, y) === AIR && t.get(col, y + 1) !== AIR) { p.y = y + 1 - p.lift; return true; }
  }
  return false;
}

/**
 * Command. Rolls a projectile along the ground for one physics step (p.speed px/s in direction p.dir), following the surface.
 * Changes p.x, p.y, p.slope, p.travel.
 *
 * @returns {"ok"|"wall"|"gap"} "wall": the next column is too tall to climb; "gap": the ground falls away
 */
export function rollStep(g, p, h, climb) {
  p.credit += p.speed * h;
  while (p.credit >= 1) {
    const col = probeColumn(g.terrain, p.x + p.dir, p.y + p.lift, climb);
    if (col.kind !== "ground") { p.credit = 0; return col.kind; }
    p.slope += (col.y - (p.y + p.lift) - p.slope) * SLOPE_SMOOTH;
    p.x += p.dir; p.y = col.y - p.lift; p.credit -= 1; p.travel++;
  }
  return "ok";
}

/** Command. Lets a rolling projectile fly again with its rolling speed and an upward speed `up` (0 = just drop off the edge). */
export function takeOff(p, up, forward = 1) {
  p.rolling = false; p.fixed = false; p.ghost = 0;
  p.vx = p.dir * p.speed * forward; p.vy = -up;
}

/** Command. The default end of a roller: it explodes with its blast. */
export function explodeNow(g, p) { g.explodeProjectile(p); p.dead = true; }

/**
 * Command. A landing: starts the roll (first landing sets direction, speed and the life timer), or bounces off if there is no ground to roll on.
 *
 * @returns {boolean} true: keep the projectile
 */
function land(g, p, o, hit) {
  if (!snapToGround(g.terrain, p)) { bounce(p, hit, 0.3); return true; }
  p.rolling = true; p.fixed = true; p.ghost = NEVER_HIT_GROUND; p.vx = 0; p.vy = 0; p.credit = 0;
  if (!p.rolled) {
    p.rolled = true; p.slope = 0; p.travel = 0; p.speed = o.speed; p.life = o.life;
    p.dir = Math.abs(p.vxIn) > MIN_DIR_SPEED ? Math.sign(p.vxIn) : (hit.nx >= 0 ? 1 : -1);
    g.emit({t: "sfx", name: "thunk", x: p.x, y: p.y});
  }
  return true;
}

/**
 * Command. Builds the projectile fields of a roller (blast, lift, hit, tick, expire).
 *
 * @param {{blast:object, speed:number, life:number, lift?:number, climb?:number, wall?:"turn"|"stop", gap?:"fall"|"hop",
 *   steer?:Function, accel?:number, friction?:number, maxSpeed?:number, minSpeed?:number, range?:number, stop?:Function}} o
 *   `speed` px/s while rolling; `life` seconds from the first landing to the forced blast; `lift` px between the shell centre and the ground;
 *   `climb` tallest step it climbs; `wall` what a too-tall wall does; `gap` what a gap does; `steer(g, p, h)` runs every step;
 *   `accel` (> 0) turns on slope physics (speed changes with the slope, minus `friction`, between `minSpeed` and `maxSpeed`);
 *   `range` px of rolling before `stop`; `stop(g, p)` ends the roll (default: explode)
 * @returns {object} fields to spread into a `launch` spec
 */
export function rolling(o) {
  const {climb = 2, wall = "turn", gap = "fall", stop = explodeNow} = o;
  return {
    blast: o.blast, lift: o.lift ?? 5,
    hit(g, p, h) {
      if (h.kind === "tank") return g.explodeProjectile(p);
      p.vxIn = p.vx;  // the speed it arrived with
      return land(g, p, o, h);
    },
    tick(g, p, h) {
      if (!p.rolling) return;
      o.steer?.(g, p, h);
      if (o.accel) {
        p.speed = Math.min(o.maxSpeed, Math.max(0, p.speed + (o.accel * slopeSin(p.slope) - o.friction) * h));
        if (p.speed < o.minSpeed) return stop(g, p);
      }
      const result = rollStep(g, p, h, climb);
      if (o.range && p.travel >= o.range) return stop(g, p);
      if (result === "wall") { if (wall === "stop") stop(g, p); else p.dir = -p.dir; }
      else if (result === "gap") { if (gap === "hop") takeOff(p, GAP_HOP_UP, GAP_HOP_FORWARD); else takeOff(p, 0); }
    },
    expire: explodeNow,
  };
}

const MINE_ARM_TIME = 1;          // seconds before a laid mine can go off
const MINE_FALL_SPEED = 200;      // px/s a mine drops when the ground under it is blasted away
const MINE_LIFE = 600;            // seconds a mine lasts: longer than any round (the zone does not keep the turn open)

/**
 * Command. Lays a mine at (x, y): a zone that sits on the ground and explodes when a tank comes near. The zone does not
 * keep the turn open, so the mine stays for the rest of the round.
 *
 * @param {object} g - Game
 * @param {{x:number, y:number, owner:number, weapon:string}} at
 * @param {{r:number, dmg:number, trigger:number, kind?:string}} o - blast radius and damage, and how close a tank must come
 */
export function layMine(g, at, o) {
  const bomb = {r: o.r, dmg: o.dmg, kind: o.kind ?? "boom", owner: at.owner, weapon: at.weapon};
  g.emit({t: "stick", x: at.x, y: at.y});
  g.addZone({
    x: at.x, y: at.y, r: o.trigger, life: MINE_LIFE, owner: at.owner, weapon: at.weapon, look: "mine",
    tick(game, z, h) {
      if (!game.terrain.solid(z.x, z.y + 6)) z.y += MINE_FALL_SPEED * h;  // the ground under it was blasted away
      if (z.age < MINE_ARM_TIME) return;
      if (game.tanks.some((t) => t.alive && Math.hypot(t.x - z.x, t.cy - z.y) < z.r)) { game.explode(z.x, z.y, bomb); z.dead = true; }
    },
  });
}
