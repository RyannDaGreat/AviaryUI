/**
 * Seekers: shells that bend their own flight. Most turn at a limited rate towards the nearest enemy (`steerToward`);
 * the Lodestar is pulled by a magnet; the Kite is steered by the player's keys.
 */
import {weapon, launch, blast, steerToward, detonate} from "./kit.js";

// Kestrel
const KESTREL_DELAY = 0.4;         // seconds of plain flight before the bird picks a target
const KESTREL_TURN = 1.7;          // radians per second
const KESTREL_MIN_SPEED = 280;     // px/s
const KESTREL_LIFE = 7;            // seconds until it gives up and blows
const KESTREL_GRAVITY = 0.35;      // a share of full gravity: it glides
const KESTREL_WIND = 0.25;

// Lodestar
const LODESTAR_RANGE = 190;        // px: an enemy this close pulls the shell
const LODESTAR_PULL = 1500;        // px/s^2 at point blank; fades to 0 at the range
const LODESTAR_TANK_PULL = 220;    // px/s the shell pulls the tank back towards itself at point blank
const LODESTAR_LIFE = 8;

// Swarm Pod
const SWARM_COUNT = 4;
const SWARM_SPEED = 260;
const SWARM_TURN = 3;              // radians per second
const SWARM_FAN = 0.5;             // radians between neighbouring rockets as they leave the pod
const SWARM_DELAY = 0.15;          // seconds before a rocket starts to turn
const SWARM_LIFE = 3.5;

// Kite
const KITE_ACCEL = 520;            // px/s^2 the held keys push the kite with
const KITE_MAX_SPEED = 420;        // px/s: the keys cannot push it faster than this
const KITE_GRAVITY = 0.3;
const KITE_WIND = 0.5;
const KITE_LIFE = 8;
const KITE_AI_TURN = 2;            // radians per second the computer player steers with
const KITE_HOLD = 0.25;            // seconds after the launch before the keys take over (they may still be held from aiming)

/** Command. Steers a projectile towards the nearest enemy of its owner at `turn` radians per second, if there is one. */
function seek(g, p, turn, h, minSpeed) {
  const prey = g.nearestTank(p.x, p.y, g.tanks[p.owner]);
  if (prey) steerToward(p, prey.x, prey.cy, turn, h, Math.max(minSpeed, Math.hypot(p.vx, p.vy)));
}

/**
 * Command. One step of a kite. A human shooter steers with the keys (`g.input.steer`, kept in `g.lastShot.steerLog` so a replay
 * flies the same path); a computer shooter turns towards the nearest enemy.
 */
function kiteTick(g, p, h) {
  if (p.age < KITE_HOLD) return;
  if (g.players[p.owner]?.ai) { seek(g, p, KITE_AI_TURN, h, 0); return; }
  const log = g.replaySteer, step = p.steps = (p.steps ?? 0) + 1;
  const {x, y} = log ? (log[step] ?? {x: 0, y: 0}) : g.input.steer;
  if (!log && g.lastShot) (g.lastShot.steerLog ??= [])[step] = {x, y};
  p.vx += x * KITE_ACCEL * h; p.vy += y * KITE_ACCEL * h;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > KITE_MAX_SPEED) { p.vx *= KITE_MAX_SPEED / speed; p.vy *= KITE_MAX_SPEED / speed; }
}

/** Command. The magnet: bends the shell and drags its target tank a little towards it. */
function lodestarTick(g, p, h) {
  const prey = g.nearestTank(p.x, p.y, g.tanks[p.owner]);
  if (!prey) return;
  const dx = prey.x - p.x, dy = prey.cy - p.y, d = Math.hypot(dx, dy);
  if (d >= LODESTAR_RANGE || d < 1) return;
  const pull = 1 - d / LODESTAR_RANGE;
  p.vx += dx / d * LODESTAR_PULL * pull * h; p.vy += dy / d * LODESTAR_PULL * pull * h;
  g.pushTank(prey, -dx / d * LODESTAR_TANK_PULL * pull * h, 0);
}

/** Command. At the top of its arc the pod frees `SWARM_COUNT` small rockets fanned downwards; each hunts a target. */
function releaseSwarm(g, p) {
  const heading = Math.PI / 2 + Math.sign(p.vx || 1) * 0.3;  // a little ahead of straight down
  for (let i = 0; i < SWARM_COUNT; i++) {
    const a = heading + (i - (SWARM_COUNT - 1) / 2) * SWARM_FAN;
    g.spawn({
      x: p.x, y: p.y, vx: Math.cos(a) * SWARM_SPEED, vy: Math.sin(a) * SWARM_SPEED, owner: p.owner, weapon: p.weapon, look: "rocket", color: "#ffb36a", halo: "#ff8a3a",
      r: 2.5, trail: "streak", gravMul: 0.15, windMul: 0.15, life: SWARM_LIFE, safe: 0.3, blast: blast(24, 22, {kind: "pop"}), expire: detonate,
      tick(game, q, h) { if (q.age > SWARM_DELAY) seek(game, q, SWARM_TURN, h, SWARM_SPEED); },
    });
  }
  g.emit({t: "split", x: p.x, y: p.y}); p.dead = true;
}

export default [
  weapon({
    id: "kestrel", name: "Kestrel", group: "Seekers", icon: "mdi:bird", rating: 3, sfx: "chirp",
    desc: "A glider bird. It flies on, then banks towards the nearest enemy.", ai: {r: 32, dmg: 46, carrier: {gravMul: KESTREL_GRAVITY, windMul: KESTREL_WIND}},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "bird", color: "#e8c27a", r: 4, trail: "streak", gravMul: KESTREL_GRAVITY, windMul: KESTREL_WIND, life: KESTREL_LIFE, blast: blast(32, 46), expire: detonate,
      tick(game, p, h) { if (p.age > KESTREL_DELAY) seek(game, p, KESTREL_TURN, h, KESTREL_MIN_SPEED); },
    }),
  }),
  weapon({
    id: "lodestar", name: "Lodestar", group: "Seekers", icon: "mdi:magnet", rating: 3, sfx: "hum",
    desc: "A magnet shell. Near a tank it curves in, and drags the tank towards it.", ai: {r: 36, dmg: 52, spreadBonus: 1.3},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "magnet", color: "#ff5a6a", halo: "#7aa8ff", r: 5, trail: "spark", life: LODESTAR_LIFE, blast: blast(36, 52, {kind: "zap"}), expire: detonate, tick: lodestarTick,
    }),
  }),
  weapon({
    id: "swarmpod", name: "Swarm Pod", group: "Seekers", icon: "mdi:rocket", rating: 4, sfx: "pop",
    desc: "At the top of its arc it frees four rockets that dive at the enemy.", ai: {r: 30, dmg: 46, spreadBonus: 1.2},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "pot", color: "#ffb36a", r: 5, trail: "smoke", blast: blast(26, 22, {kind: "pop"}), apex: releaseSwarm,
    }),
  }),
  weapon({
    id: "kite", name: "Kite", group: "Seekers", icon: "mdi:kite", rating: 4, sfx: "whoosh",
    desc: "You steer it in flight with the arrow keys or W, A, S, D.", ai: {r: 34, dmg: 50, carrier: {gravMul: KITE_GRAVITY, windMul: KITE_WIND}},
    fire: (g, tank, aim) => launch(g, tank, aim, {
      look: "kite", color: "#ffffff", halo: "#8fd8ff", r: 4, trail: "streak", gravMul: KITE_GRAVITY, windMul: KITE_WIND, life: KITE_LIFE, blast: blast(34, 50), expire: detonate, tick: kiteTick,
    }),
  }),
];
