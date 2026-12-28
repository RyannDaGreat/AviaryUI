// Test harness for the smart enemy brain (src/game/smart/): a flat stone field with walls, a seeded random source, a scripted player, and the real AI steps of the
// bestiary people (BESTIARY.bandit_gunman.ai and the like) driven the way mobs.js `think` drives them. Used by tests/smart.mjs and the browser-free perf test.
import {BESTIARY} from "../src/game/bestiary/index.js";
import {ID} from "../src/game/blocks.js";
import {setSmartEnemies} from "../src/game/smart/brain.js";
import {angleDiff} from "../src/game/enemies/kit.js";

export const FLOOR = 10, DT = 0.05;
/** Blocks from the player's axis within which a projectile hits (the width of the body). */
const SHELL_RADIUS = 0.5;

/** Pure function. A seeded random source (mulberry32): the brains use Math.random for rests and spreads, so a test replaces it. */
export function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** A flat field (stone below FLOOR) with wall boxes [x0, x1, z0, z1, height] of stone, and a ray march fine enough for tests. */
export function makeWorld(walls) {
  const solid = (x, y, z) => { if (y < FLOOR) return true; for (const [x0, x1, z0, z1, h] of walls) if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && y < FLOOR + h) return true; return false; };
  const getBlock = (x, y, z) => (solid(x, y, z) ? ID.stone : 0);
  return {getBlock, raycast(o, d, range) {
    for (let t = 0.1; t <= range; t += 0.1) { const x = Math.floor(o[0] + d[0] * t), y = Math.floor(o[1] + d[1] * t), z = Math.floor(o[2] + d[2] * t); if (solid(x, y, z)) return {t, id: ID.stone}; }
    return null;
  }};
}

/** A creature record with just what the people's AI reads (mobs.js shape). */
export function makeMob(kind, id, x, z, home = [x, z]) {
  const e = BESTIARY[kind], [w, h] = e.def.size;
  return {id, kind, def: e.def, entry: e, body: {x, y: FLOOR, z, w, h, vx: 0, vy: 0, vz: 0, onGround: true, hitWall: false}, yaw: 0, dir: 0, state: "idle", timer: 0, cooldown: 0, flash: 0, health: e.def.health, home,
    bst: {}, provoked: 0, fleeTimer: 0, age: 0, removed: false, tell: 0, speedNow: 0, spawnKey: null, wild: false};
}

/**
 * A simulation: `sim.step()` advances time by DT, moves the player by its script, and runs one AI step of every enemy like mobs.js `think`.
 * `script(t, player)` sets player.x/z/yaw and may call `sim.fire()` (the player's shot: a loud sound on the hearing bus at the player's place).
 */
export function makeSim({walls = [], enemies, player, script, smart = true, seed = 1}) {
  setSmartEnemies(smart);
  Math.random = seeded(seed);
  const world = makeWorld(walls);
  const sim = {t: 0, world, damage: 0, hits: 0, shots: [], barks: [], states: new Map(), names: new Map(), shells: [], enemies: [], player: {x: player.x, y: FLOOR, z: player.z, w: 0.6, h: 1.8, yaw: player.yaw ?? 0, dead: false}, speed: 0};
  const bus = {events: []};
  const hooks = {
    sound() {}, particles: {add() {}, burst() {}}, tracer() {}, bulletPassed() {}, bulletLanded() {}, hitAssembly() {}, drop() {}, shoot: spec => sim.shells.push({...spec, age: 0}),
    say: text => sim.barks.push({t: sim.t, text}),
    hurtPlayer: damage => { sim.damage += damage; sim.hits++; },
    rayShot: (from, dir, range) => {
      const p = sim.player, d = [p.x - from[0], p.y + 1.1 - from[1], p.z - from[2]], len = Math.hypot(...d);
      sim.shots.push({t: sim.t, from: [...from], blocked: !!world.raycast(from, d.map(v => v / len), len)}); // a shot fired with no line to the player's chest
      return world.raycast(from, dir, range);
    },
  };
  const mobs = {world, time: 0, list: [], hooks, hearing: bus, squads: undefined};
  sim.mobs = mobs;
  enemies.forEach(([kind, x, z, home], i) => { const m = makeMob(kind, i + 1, x, z, home); sim.enemies.push(m); mobs.list.push(m); });
  sim.fire = () => { bus.events.push({name: "mil_pistol", x: sim.player.x, y: FLOOR + 1.3, z: sim.player.z, radius: 40, t: mobs.time}); };
  sim.step = () => {
    const p = sim.player, px = p.x, pz = p.z;
    mobs.time = sim.t; script?.(sim.t, p, sim);
    sim.speed = Math.hypot(p.x - px, p.z - pz) / DT;
    bus.events = bus.events.filter(e => mobs.time - e.t < 2);
    for (const m of sim.enemies) {
      if (m.health <= 0) continue;
      const b = m.body, dist = Math.hypot(b.x - p.x, b.z - p.z), toP = Math.atan2(-(p.x - b.x), -(p.z - b.z));
      m.age += DT; m.timer -= DT; m.cooldown = Math.max(0, m.cooldown - DT);
      const a = {mobs, m, dt: DT, ctx: {player: p, playerSpeed: sim.speed, day: 1}, dist, toP, water: false, walk() {}, wanderHome() {}, flee() {}, idleSound() {}, face: yaw => { m.dir = yaw; m.yaw += angleDiff(yaw, m.yaw) * Math.min(1, DT * 8); }};
      m.entry.ai(a);
      if (Math.abs(b.vx) + Math.abs(b.vz) > 0.1) m.yaw += angleDiff(m.dir, m.yaw) * Math.min(1, DT * 8);
      (sim.states.get(m.id) ?? sim.states.set(m.id, []).get(m.id)).push(m.mind?.mode ?? m.state);
      (sim.names.get(m.id) ?? sim.names.set(m.id, []).get(m.id)).push(m.state);
    }
    for (const s of sim.shells) { // hostile projectiles (slings, bolts): flight under gravity, a block stops them, the player's chest within SHELL_RADIUS is a hit
      s.age += DT; s.vy -= (s.gravity ?? 9) * DT; s.x += s.vx * DT; s.y += s.vy * DT; s.z += s.vz * DT;
      if (Math.hypot(s.x - p.x, s.z - p.z) < SHELL_RADIUS && Math.abs(s.y - (p.y + 1.1)) < 0.9) { sim.damage += s.damage; sim.hits++; s.age = 99; }
      else if (world.getBlock(Math.floor(s.x), Math.floor(s.y), Math.floor(s.z)) > 0) s.age = 99;
    }
    sim.shells = sim.shells.filter(s => s.age < 6);
    sim.t += DT;
  };
  sim.run = seconds => { for (let n = 0; n < seconds / DT; n++) sim.step(); };
  return sim;
}

/** Query. Whether a straight line from the enemy's eye to the player's chest is free of blocks (what the enemy could see). */
export function lineClear(sim, m) {
  const b = m.body, p = sim.player, o = [b.x, b.y + b.h * 0.9, b.z], t = [p.x, p.y + 1.1, p.z], d = [t[0] - o[0], t[1] - o[1], t[2] - o[2]], len = Math.hypot(...d);
  return !sim.world.raycast(o, d.map(v => v / len), len);
}
