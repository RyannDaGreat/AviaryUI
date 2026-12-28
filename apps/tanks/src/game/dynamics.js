/**
 * Loose matter that moves after a blast: falling chunks of ground, sand grains and flames.
 * Each step function reads and changes the Game it is given.
 */
import {GRAVITY} from "./consts.js";
import {SAND, ICE, material} from "./terrain.js";

const CHUNK_GRAVITY = 520;      // chunks fall a little faster than shells: it reads as heavy
const CHUNK_MAX_SPEED = 520;
const GRAIN_MAX_SPEED = 420;
const FLAME_STEP_TIME = 0.045;  // a resting flame crawls one pixel this often
const CHUNK_FALL_OUT = 40;      // a chunk this far below an open (void) floor is gone; without this it falls forever and the turn never ends
const FLAME_HIT_RADIUS = 13;    // distance from a flame to a tank centre that burns it
const MELT_RADIUS = 2.5;        // a flame resting on ice melts a hole this big under itself
const ROCK_STAMP = 2.2;         // a cooling lava flame turns this radius of air into rock

/** Command. Drops every falling chunk, lands the ones that touch ground (stamping them back into the mask). */
export function stepChunks(g, h) {
  const rest = [];
  for (const chunk of g.chunks) {
    chunk.vy = Math.min(CHUNK_MAX_SPEED, chunk.vy + CHUNK_GRAVITY * h);
    chunk.frac += chunk.vy * h;
    let landed = false;
    while (chunk.frac >= 1) {
      if (g.terrain.chunkBlocked(chunk)) { landed = true; break; }
      chunk.dy++; chunk.frac -= 1;
    }
    if (!landed && chunk.box.y0 + chunk.dy > g.terrain.h + CHUNK_FALL_OUT) continue;
    if (landed) {
      g.terrain.stampChunk(chunk);
      g.emit({t: "thud", x: (chunk.box.x0 + chunk.box.x1) / 2, y: chunk.box.y1 + chunk.dy, n: chunk.n});
    } else rest.push(chunk);
  }
  g.chunks = rest;
}

/**
 * Command. Moves sand grains: they fall, and a grain that lands on a slope slides down it before it rests,
 * so piles form with a natural angle.
 */
export function stepGrains(g, h) {
  const t = g.terrain, rest = [];
  for (const s of g.grains) {
    s.vy = Math.min(GRAIN_MAX_SPEED, s.vy + GRAVITY * h);
    const nx = s.x + s.vx * h, ny = s.y + s.vy * h;
    if (nx < 0 || nx >= t.w || ny > t.h + 40) continue;
    if (!t.solid(nx, ny)) { s.x = nx; s.y = ny; rest.push(s); continue; }
    let cx = Math.floor(s.x), cy = Math.floor(s.y);
    const dir = g.rng.chance(0.5) ? 1 : -1;
    let moved = true;
    while (moved) {  // slide down the slope while a diagonal is free
      moved = false;
      for (const d of [dir, -dir]) if (!t.solid(cx + d, cy) && !t.solid(cx + d, cy + 1) && cx + d >= 0 && cx + d < t.w) { cx += d; cy++; moved = true; break; }
      if (!moved && !t.solid(cx, cy + 1) && cy + 1 < t.h) { cy++; moved = true; }
    }
    while (t.solid(cx, cy) && cy > 0) cy--;  // another grain already rests here (same step): sit on top of it
    t.set(cx, cy, s.mat ?? SAND);
  }
  g.grains = rest;
}

/**
 * Command. Moves flames. A flying flame falls until it touches ground, then creeps downhill and sideways until its life
 * ends; a flame near a tank burns it.
 */
export function stepFlames(g, h) {
  const t = g.terrain, rest = [];
  for (const f of g.flames) {
    f.life -= h;
    if (f.life <= 0) {
      if (f.rock !== undefined && f.stuck) t.addCircle(f.x, f.y, ROCK_STAMP, f.rock);  // lava cools into rock where it came to rest
      continue;
    }
    if (!f.stuck) {
      f.vy += GRAVITY * 0.7 * h;
      f.vx += g.wind * 0.3 * h;
      const nx = f.x + f.vx * h, ny = f.y + f.vy * h;
      if (t.solid(nx, ny)) { f.stuck = true; f.vx = 0; f.vy = 0; f.clock = 0; f.dir = g.rng.chance(0.5) ? 1 : -1; }
      else { f.x = nx; f.y = ny; }
      if (f.y > t.h + 40 || f.x < -20 || f.x > t.w + 20) continue;
    } else {
      f.clock += h;
      if (f.clock >= FLAME_STEP_TIME) {
        f.clock = 0;
        const x = Math.floor(f.x), y = Math.floor(f.y);
        if (material(t.get(x, y + 1)) === ICE) t.carveCircle(x, y + 1, MELT_RADIUS, false);
        if (!t.solid(x, y + 1)) f.stuck = false;
        else if (!t.solid(x + f.dir, y + 1) && !t.solid(x + f.dir, y)) { f.x += f.dir; f.y += 1; }
        else if (!t.solid(x - f.dir, y + 1) && !t.solid(x - f.dir, y)) { f.x -= f.dir; f.y += 1; }
        else if (!t.solid(x + f.dir, y)) f.x += f.dir * 0.5;
        else if (!t.solid(x + f.dir, y - 1)) { f.x += f.dir * 0.5; f.y -= 1; }
        else f.dir = -f.dir;
      }
    }
    for (const tank of g.tanks) {
      if (tank.alive && Math.hypot(tank.x - f.x, tank.cy - f.y) < FLAME_HIT_RADIUS) g.damage(tank, f.dps * h, {owner: f.owner, weapon: f.weapon, dot: true});
    }
    rest.push(f);
  }
  g.flames = rest;
}
