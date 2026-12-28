/**
 * The cycle of a seated ride, as pure maths of the world clock (every machine sees the same pose, like the Ferris wheel's turn): a ride waits while riders
 * load, runs, and lets them off, round and round. A cycle is a list of phases, each with its length in seconds; `sampleCycle` says which phase a time is in
 * and how far through it. The drop tower's height and the swing ship's angle are functions of that, so a test can run a whole ride without a game.
 */

/** Gravity felt by a falling tower ring and by the swing ship's pendulum (blocks per second squared; a little over the game's own, so the drop feels sharp). */
export const RIDE_GRAVITY = 22;

/**
 * Pure function. Where a time falls in a cycle.
 *
 * @param {{name: string, seconds: number}[]} phases
 * @param {number} t - seconds on the clock (any real number)
 * @returns {{name: string, k: number, at: number, index: number}} the phase, how far through it (0..1), seconds into it, and its index
 * @example sampleCycle([{name: "load", seconds: 10}, {name: "run", seconds: 30}], 12).name // "run"
 * @example sampleCycle([{name: "load", seconds: 10}, {name: "run", seconds: 30}], 25).k // 0.5
 * @example sampleCycle([{name: "load", seconds: 10}, {name: "run", seconds: 30}], -5).name // "run"
 */
export function sampleCycle(phases, t) {
  const total = phases.reduce((sum, p) => sum + p.seconds, 0);
  let at = ((t % total) + total) % total;
  for (const [index, p] of phases.entries()) {
    if (at < p.seconds) return {name: p.name, k: at / p.seconds, at, index};
    at -= p.seconds;
  }
  return {name: phases.at(-1).name, k: 1, at: phases.at(-1).seconds, index: phases.length - 1};
}

/** Pure function. A smooth rise from 0 to 1 over 0..1. @example smoothstep(0.5) // 0.5 */
export const smoothstep = k => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };

/**
 * The drop tower: the ring loads at the bottom, climbs `rise` blocks, hangs, then falls freely most of the way and brakes to rest at the bottom.
 * `brake`: the share of the height it brakes over. The riders are belted (the seats do not let go) from the start of the climb to the end of the brake.
 */
export const TOWER = {rise: 40, load: 14, lift: 10, hold: 3, unload: 7, brake: 0.35};

/**
 * Pure function. The phases of the tower with the drop's length worked out: a free fall over (1 - brake) of the height, then a constant braking over the rest.
 *
 * @param {typeof TOWER} tower
 * @returns {{name: string, seconds: number}[]}
 * @example towerPhases(TOWER).map(p => p.name).join() // "load,lift,hold,fall,brake,unload"
 */
export function towerPhases(tower) {
  const free = tower.rise * (1 - tower.brake), speed = Math.sqrt(2 * RIDE_GRAVITY * free);
  return [
    {name: "load", seconds: tower.load}, {name: "lift", seconds: tower.lift}, {name: "hold", seconds: tower.hold},
    {name: "fall", seconds: speed / RIDE_GRAVITY}, {name: "brake", seconds: 2 * tower.rise * tower.brake / speed}, {name: "unload", seconds: tower.unload},
  ];
}

/**
 * Pure function. The height of the tower ring over the bottom at a time.
 *
 * @param {typeof TOWER} tower
 * @param {number} t - seconds on the clock
 * @returns {{height: number, phase: string, belted: boolean}} `belted`: the seats are held (the ring is in the air)
 * @example towerAt(TOWER, 0).height // 0
 * @example towerAt(TOWER, TOWER.load + TOWER.lift + 0.001).height // 40 (the top, after the climb)
 */
export function towerAt(tower, t) {
  const phases = towerPhases(tower), s = sampleCycle(phases, t), free = tower.rise * (1 - tower.brake), speed = Math.sqrt(2 * RIDE_GRAVITY * free), braked = tower.rise * tower.brake;
  const height = {
    load: () => 0,
    lift: () => tower.rise * smoothstep(s.k),
    hold: () => tower.rise,
    fall: () => tower.rise - 0.5 * RIDE_GRAVITY * s.at * s.at,
    brake: () => braked - (speed * s.at - 0.5 * (speed * speed / (2 * braked)) * s.at * s.at),
    unload: () => 0,
  }[s.name]();
  return {height: Math.max(0, height), phase: s.name, belted: !["load", "unload"].includes(s.name)};
}

/**
 * The swing ship: it waits level while riders load, swings up to `amplitude` radians either side over a few swings, and swings down to rest.
 * `radius`: blocks from the pivot to the hull's middle (it sets the swing's period like a pendulum's, stretched by `slow` so a big swing does not whip).
 */
export const SHIP = {amplitude: 1.15, radius: 12, load: 14, swing: 38, unload: 7, slow: 1.1};

/** Pure function. Seconds of one swing of the ship (there and back). @example shipPeriod(SHIP).toFixed(1) // "5.1" */
export const shipPeriod = ship => 2 * Math.PI * Math.sqrt(ship.radius / RIDE_GRAVITY) * ship.slow;

/**
 * Pure function. The ship's angle at a time: 0 hanging straight down, positive toward its bow. Never beyond `amplitude`; zero at the ends of the swing phase,
 * so the ship is level when it stops.
 *
 * @param {typeof SHIP} ship
 * @param {number} t - seconds on the clock
 * @returns {{angle: number, phase: string, belted: boolean}}
 * @example shipAt(SHIP, 0).angle // 0
 * @example Math.abs(shipAt(SHIP, SHIP.load + SHIP.swing / 2).angle) <= SHIP.amplitude // true
 */
export function shipAt(ship, t) {
  const s = sampleCycle([{name: "load", seconds: ship.load}, {name: "swing", seconds: ship.swing}, {name: "unload", seconds: ship.unload}], t);
  if (s.name !== "swing") return {angle: 0, phase: s.name, belted: false};
  const envelope = smoothstep(s.k / 0.3) * smoothstep((1 - s.k) / 0.3);
  return {angle: ship.amplitude * envelope * Math.sin(2 * Math.PI * s.at / shipPeriod(ship)), phase: s.name, belted: true};
}
