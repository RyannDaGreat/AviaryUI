/**
 * The rules of fights in the belt: pure functions of numbers, no three.js, no game (node tests run them). The runtime is combat.js.
 *
 * Pirate outposts ("lairs") stand in the deep belt, in squares of LAIR.cell blocks, far from every world and from the station's orbit (calm space
 * round home stays calm). Each holds a crew of raiders that circle it. A raider that sees a ship within `aggro` hunts it: it flies a pass at the
 * ship, shoots when its nose is on the ship's lead point, breaks away before it rams, and comes round again. A killed raider comes back after
 * LAIR.respawn seconds. Ships have a shield that recharges and a hull that does not (it mends slowly in calm space and in full at a landing).
 *
 * Belt space: positions in blocks, velocities in blocks per second, orientations [x, y, z, w] whose nose is local -z (as flight.js).
 */
import {hash3, rand01, seedToInt} from "../noise.js";
import {BODIES, bodyCentre, qrot, qaxis, sub, add, scale, len, norm, vdot} from "./belt.js";
import {STATION} from "./worlds.js";
import {turnToward, ease} from "./flight.js";

/** The ship's guns: damage per bolt, seconds between bolts, bolt speed (blocks per second, on top of the ship's own velocity), bolt life (seconds), and the muzzles (ship local cells). */
export const GUNS = {damage: 14, every: 0.2, speed: 9000, life: 1.5, muzzles: [[-5, 1, -7], [5, 1, -7]]};

/**
 * A ship's defence: shield and hull points, shield recharge per second after `delay` seconds without a hit, hull mend per second in calm space,
 * the sphere a bolt must meet (radius and centre in ship local blocks), and what a disabled ship does: seconds adrift, the share of full power its engines give, and the shield and hull it comes back with.
 */
export const DEFENCE = {shield: 100, hull: 100, recharge: 12, delay: 4, mend: 0.5, radius: 12, centre: [0.5, 2, 0], limp: {seconds: 20, power: 0.15, shield: 30, hull: 30}};

/** The raider: hull points, hit radius, top speed, how fast its velocity follows the wanted one (per second), turn rate (radians per second). */
export const RAIDER = {hull: 60, radius: 20, top: 2600, follow: 1.2, turn: 1.1};
/**
 * How a raider fights: it hunts a ship within `aggro` blocks and gives up beyond `lose`; it shoots within `range` when the nose is within `cone` (the cosine) of the lead
 * point; bolts do `damage` at `speed` for `life` seconds, `every` seconds apart; it breaks away within `breakRange` of the target, for `breakTime` seconds; it circles the lair at `patrol` speed.
 */
export const FIGHT = {aggro: 14000, lose: 36000, range: 5000, cone: 0.992, damage: 8, speed: 6500, life: 1.3, every: 0.5, breakRange: 500, breakTime: 3, patrol: 600};
/**
 * Lairs: square size (blocks), the share of squares that hold one, the crew size range, the radius the crew circles at, how far from every world's surface and from home's
 * orbit of the station a lair stands, seconds before a killed raider returns, and how far from the player a lair's crew is kept in play.
 */
export const LAIR = {cell: 60000, share: 0.15, crew: [1, 3], orbit: 3000, clear: 10000, respawn: 600, active: 45000};
/** A pirate stays off a ship this close to a world's surface or the station: safe water round every port. */
export const SAFE = {world: 4000, station: 8000};

const SALT_LAIR = 11, SALT_POS = 12, SALT_CREW = 13, SALT_PHASE = 14;

/**
 * Pure function. Whether a belt point is far enough from every world and from the station's orbit to hold a lair.
 *
 * @param {number[]} pos - belt position
 * @returns {boolean}
 * @example lairClear([0, 0, 0]) // false (inside the home world)
 * @example lairClear([0, 200000, 0]) // true
 */
export function lairClear(pos) {
  const centre = bodyCentre(BODIES[0], 0);
  if (len(sub(pos, centre)) < STATION.orbit.radius + LAIR.clear) return false; // the station's whole orbit and the calm round it
  return BODIES.every(b => len(sub(pos, bodyCentre(b, 0))) > b.N * Math.sqrt(3) / 2 + b.entry + LAIR.clear); // (the Moon and the others move on circles, all inside the home ring or far out; their centres at t = 0 stand for them)
}

/**
 * Pure function. The lair of one square of the belt, or null.
 *
 * @param {number} i @param {number} j @param {number} k - square indices (belt x, y, z over LAIR.cell)
 * @param {number|string} seed - the world seed (the belt differs per seed)
 * @returns {{id: string, pos: number[], crew: number}|null}
 * @example lairAt(0, 0, 0, "x") // null (the home world is there)
 * @example lairAt(0, 4, 0, "penguin") === null || lairAt(0, 4, 0, "penguin").crew >= 1 // true
 */
export function lairAt(i, j, k, seed) {
  const s = seedToInt(seed), h = n => rand01(hash3(s + n, i * 131 + k, j, n));
  if (h(SALT_LAIR) >= LAIR.share) return null;
  const pos = [i, j, k].map((c, axis) => (c + 0.15 + 0.7 * h(SALT_POS + axis * 0.1)) * LAIR.cell);
  if (!lairClear(pos)) return null;
  const crew = LAIR.crew[0] + Math.floor(h(SALT_CREW) * (LAIR.crew[1] - LAIR.crew[0] + 1));
  return {id: `${i},${j},${k}`, pos, crew};
}

/**
 * Pure function. The lairs in the squares round a belt point (3 x 3 x 3).
 *
 * @param {number[]} pos - belt position
 * @param {number|string} seed
 * @returns {Array<{id: string, pos: number[], crew: number}>}
 * @example lairsAround([0, 200000, 0], "penguin").every(l => l.crew >= 1) // true
 */
export function lairsAround(pos, seed) {
  const [ci, cj, ck] = pos.map(c => Math.floor(c / LAIR.cell)), out = [];
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let k = ck - 1; k <= ck + 1; k++) { const l = lairAt(i, j, k, seed); if (l) out.push(l); }
  return out;
}

/**
 * Pure function. Where one raider of a lair circles at a time: a slanted ring of LAIR.orbit blocks round the lair, the crew spread evenly along it.
 *
 * @param {{pos: number[], crew: number}} lair
 * @param {number} slot - the raider's number in the crew (0-based)
 * @param {number} t - belt time (seconds)
 * @returns {number[]} belt position
 * @example waypoint({pos: [0, 0, 0], crew: 2}, 0, 0) // [3000, 0, 0]
 * @example waypoint({pos: [0, 0, 0], crew: 2}, 1, 0)[0] // -3000 (the other side of the ring)
 */
export function waypoint(lair, slot, t) {
  const a = 2 * Math.PI * slot / lair.crew + t * FIGHT.patrol / LAIR.orbit, tilt = 0.35;
  return add(lair.pos, [Math.cos(a) * LAIR.orbit, -Math.sin(a) * LAIR.orbit * Math.sin(tilt), Math.sin(a) * LAIR.orbit * Math.cos(tilt)]);
}

/**
 * Pure function. A fresh raider at its lair.
 *
 * @param {{id: string, pos: number[], crew: number}} lair
 * @param {number} slot
 * @param {number} t - belt time
 * @returns {{id: string, lair: string, slot: number, pos: number[], vel: number[], quat: number[], hull: number, cool: number, phase: string, left: number}}
 * @example raiderAt({id: "a", pos: [0, 0, 0], crew: 1}, 0, 0).hull // 60
 */
export function raiderAt(lair, slot, t) {
  return {id: `${lair.id}#${slot}`, lair: lair.id, slot, pos: waypoint(lair, slot, t), vel: [0, 0, 0], quat: [0, 0, 0, 1], hull: RAIDER.hull, cool: FIGHT.every, phase: "patrol", left: 0};
}

/**
 * Pure function. The point a shot from `from` at speed `speed` must be aimed at to meet a target that keeps its velocity (the shooter's own velocity cancels: bolts carry it).
 *
 * @param {number[]} from @param {number[]} to - belt positions
 * @param {number[]} relVel - the target's velocity less the shooter's
 * @param {number} speed - bolt speed relative to the shooter
 * @returns {number[]} unit direction from `from`
 * @example leadDir([0, 0, 0], [1000, 0, 0], [0, 0, 0], 1000) // [1, 0, 0]
 * @example leadDir([0, 0, 0], [1000, 0, 0], [0, 500, 0], 1000)[1] // 0.5 (aims ahead of a target that moves up)
 */
export function leadDir(from, to, relVel, speed) {
  const d = sub(to, from), a = vdot(relVel, relVel) - speed * speed, b = 2 * vdot(d, relVel), c = vdot(d, d);
  let t = 0;
  if (Math.abs(a) < 1e-9) t = b ? -c / b : 0;
  else { const disc = b * b - 4 * a * c; if (disc >= 0) { const r = Math.sqrt(disc), t1 = (-b - r) / (2 * a), t2 = (-b + r) / (2 * a); t = Math.min(...[t1, t2].filter(x => x > 0), Infinity); if (!isFinite(t)) t = 0; } }
  return norm(add(d, scale(relVel, Math.max(0, t))));
}

/**
 * Pure function. One step of a raider: the phase (patrol round its lair, attack a target, break away), the turn, the thrust and the shot, if any.
 *
 * @param {object} r - the raider (raiderAt)
 * @param {{pos: number[], vel: number[]}|null} target - the ship it hunts, or null to patrol
 * @param {number[]} home - its waypoint at this time (waypoint)
 * @param {number} dt - seconds
 * @returns {{raider: object, shot: {pos: number[], vel: number[], damage: number, life: number}|null}}
 * @example raiderStep(raiderAt({id: "a", pos: [0, 0, 0], crew: 1}, 0, 0), {pos: [0, 0, -3000], vel: [0, 0, 0]}, [3000, 0, 0], 0.1).raider.phase // "attack"
 * @example raiderStep({...raiderAt({id: "a", pos: [0, 0, 0], crew: 1}, 0, 0), phase: "attack", cool: 0, quat: [0, 0, 0, 1], pos: [0, 0, 0]}, {pos: [0, 0, -3000], vel: [0, 0, 0]}, [0, 0, 0], 0.1).shot !== null // true (nose on the target: it fires)
 */
export function raiderStep(r, target, home, dt) {
  const dist = target ? len(sub(target.pos, r.pos)) : Infinity;
  let phase = r.phase, left = Math.max(0, r.left - dt), cool = Math.max(0, r.cool - dt);
  if (!target) phase = "patrol";
  else if (phase === "patrol") phase = "attack";
  else if (phase === "attack" && dist < FIGHT.breakRange) { phase = "break"; left = FIGHT.breakTime; }
  else if (phase === "break" && left <= 0) phase = "attack";
  let aim, speed;
  if (phase === "patrol") { aim = norm(sub(home, r.pos)); speed = len(sub(home, r.pos)) < FIGHT.patrol * 2 ? FIGHT.patrol : RAIDER.top * 0.5; }
  else if (phase === "break") { aim = qrot(r.quat, [0, 0, -1]); speed = RAIDER.top; } // straight on, past the target
  else { aim = leadDir(r.pos, target.pos, sub(target.vel, r.vel), FIGHT.speed); speed = RAIDER.top; }
  const quat = turnToward(r.quat, aim, RAIDER.turn * dt), nose = qrot(quat, [0, 0, -1]);
  const vel = r.vel.map((v, i) => ease(v, nose[i] * speed, RAIDER.follow, dt)), pos = add(r.pos, scale(vel, dt));
  let shot = null;
  if (phase === "attack" && cool <= 0 && dist < FIGHT.range && vdot(nose, aim) > FIGHT.cone) {
    shot = {pos: add(pos, scale(nose, RAIDER.radius)), vel: add(vel, scale(nose, FIGHT.speed)), damage: FIGHT.damage, life: FIGHT.life};
    cool = FIGHT.every;
  }
  return {raider: {...r, pos, vel, quat, phase, left, cool}, shot};
}

/**
 * Pure function. Whether a raider should hunt a ship: the ship is in aggro range (or already hunted and not out of the `lose` range), is not in the safe water of a world or the
 * station, and is not a disabled wreck.
 *
 * @param {object} r - the raider
 * @param {{pos: number[], safe: boolean, disabled: boolean}} ship
 * @returns {boolean}
 * @example hunts({phase: "patrol", pos: [0, 0, 0]}, {pos: [0, 0, 5000], safe: false, disabled: false}) // true
 * @example hunts({phase: "patrol", pos: [0, 0, 0]}, {pos: [0, 0, 5000], safe: true, disabled: false}) // false (a port's water)
 * @example hunts({phase: "attack", pos: [0, 0, 0]}, {pos: [0, 0, 30000], safe: false, disabled: false}) // true (still chased)
 * @example hunts({phase: "attack", pos: [0, 0, 0]}, {pos: [0, 0, 40000], safe: false, disabled: false}) // false (lost)
 */
export function hunts(r, ship) {
  if (ship.safe || ship.disabled) return false;
  return len(sub(ship.pos, r.pos)) < (r.phase === "patrol" ? FIGHT.aggro : FIGHT.lose);
}

/**
 * Pure function. Whether a ship at a belt point is in the safe water of a port: within SAFE.world blocks of a world's surface (the cube's circumscribed sphere less a margin: close enough) or SAFE.station of the station.
 *
 * @param {number[]} pos @param {number} t - belt time
 * @returns {boolean}
 * @example isSafe([0, 20000, 0], 0) // true (the home world's face is 16384 away, entry height 13000: well within reach of the port)
 * @example isSafe([0, 200000, 0], 0) // false
 */
export function isSafe(pos, t) {
  if (len(sub(pos, bodyCentre(STATION, t))) < SAFE.station) return true;
  return BODIES.some(b => len(sub(pos, bodyCentre(b, t))) < b.N / 2 + b.entry + SAFE.world);
}

/**
 * Pure function. A bolt after a step.
 *
 * @param {{pos: number[], vel: number[], life: number}} b
 * @param {number} dt
 * @returns {{pos: number[], vel: number[], life: number}}
 * @example boltStep({pos: [0, 0, 0], vel: [0, 0, -100], life: 1}, 0.5) // {pos: [0, 0, -50], vel: [0, 0, -100], life: 0.5}
 */
export const boltStep = (b, dt) => ({...b, pos: add(b.pos, scale(b.vel, dt)), life: b.life - dt});

/**
 * Pure function. Whether a bolt that moved from `p0` to `p1` met a sphere that moved from `c0` to `c1` in the same step (the sweep is done in the sphere's own frame, so
 * a fast bolt cannot skip a moving target).
 *
 * @param {number[]} p0 @param {number[]} p1 - the bolt before and after
 * @param {number[]} c0 @param {number[]} c1 - the sphere's centre before and after
 * @param {number} radius
 * @returns {boolean}
 * @example boltHits([0, 0, 0], [0, 0, -300], [0, 0, 0], [0, 0, 0], 10) // true (it starts inside the sphere)
 * @example boltHits([0, 0, 100], [0, 0, -100], [0, 0, 0], [0, 0, 0], 10) // true (through the middle)
 * @example boltHits([50, 0, 100], [50, 0, -100], [0, 0, 0], [0, 0, 0], 10) // false (passes beside)
 * @example boltHits([0, 0, 100], [0, 0, -100], [0, 0, 150], [0, 0, -150], 10) // true (a target that flies into it)
 */
export function boltHits(p0, p1, c0, c1, radius) {
  const a = sub(p0, c0), b = sub(p1, c1), d = sub(b, a), dd = vdot(d, d);
  const u = dd < 1e-12 ? 0 : Math.max(0, Math.min(1, -vdot(a, d) / dd)), nearest = add(a, scale(d, u));
  return vdot(nearest, nearest) <= radius * radius;
}

/**
 * Pure function. A defence after a hit: the shield takes the damage first, the rest goes to the hull.
 *
 * @param {{shield: number, hull: number, since: number}} d - shield and hull points, seconds since the last hit
 * @param {number} damage
 * @returns {{shield: number, hull: number, since: number}}
 * @example hit({shield: 100, hull: 100, since: 9}, 30) // {shield: 70, hull: 100, since: 0}
 * @example hit({shield: 10, hull: 100, since: 9}, 30) // {shield: 0, hull: 80, since: 0}
 * @example hit({shield: 0, hull: 5, since: 9}, 30).hull // 0 (never below zero)
 */
export function hit(d, damage) {
  const toHull = Math.max(0, damage - d.shield);
  return {shield: Math.max(0, d.shield - damage), hull: Math.max(0, d.hull - toHull), since: 0};
}

/**
 * Pure function. A defence after a step: the shield recharges once DEFENCE.delay seconds have passed since the last hit; the hull mends only when `calm` (no raider hunting).
 *
 * @param {{shield: number, hull: number, since: number}} d
 * @param {number} dt
 * @param {boolean} calm
 * @returns {{shield: number, hull: number, since: number}}
 * @example recharge({shield: 50, hull: 100, since: 1}, 1, false).shield // 50 (too soon after a hit)
 * @example recharge({shield: 50, hull: 100, since: 5}, 1, false).shield // 62
 * @example recharge({shield: 100, hull: 40, since: 5}, 2, true).hull // 41
 * @example recharge({shield: 100, hull: 40, since: 5}, 2, false).hull // 40
 */
export function recharge(d, dt, calm) {
  const since = d.since + dt, charging = since > DEFENCE.delay;
  return {shield: charging ? Math.min(DEFENCE.shield, d.shield + DEFENCE.recharge * dt) : d.shield, hull: calm ? Math.min(DEFENCE.hull, d.hull + DEFENCE.mend * dt) : d.hull, since};
}

/** Pure function. A defence at full strength. @example fullDefence().hull // 100 */
export const fullDefence = () => ({shield: DEFENCE.shield, hull: DEFENCE.hull, since: DEFENCE.delay + 1});

/**
 * Pure function. The muzzles of the ship's guns in belt space, and the nose direction bolts fly along.
 *
 * @param {number[]} pos - the ship's belt position (its hull origin)
 * @param {number[]} quat - the ship's belt orientation
 * @returns {{muzzles: number[][], nose: number[]}}
 * @example fireFrom([0, 0, 0], [0, 0, 0, 1]).nose // [0, 0, -1]
 * @example fireFrom([100, 0, 0], [0, 0, 0, 1]).muzzles[1] // [105, 1, -7]
 */
export const fireFrom = (pos, quat) => ({muzzles: GUNS.muzzles.map(m => add(pos, qrot(quat, m))), nose: qrot(quat, [0, 0, -1])});

/**
 * The ship's rocket launcher (the second weapon of the helm): damage at the middle of a blast, seconds to load the next rocket (it is a few big shots, not a stream: the guns are the
 * stream), speed (blocks per second, on top of the ship's own velocity: slow enough that a raider has to be led), life (seconds, then it goes off where it is), the fuse (a rocket goes off
 * when a raider is this close to its path), the blast radius, and the launcher's mount under the nose (ship local cells).
 */
export const ROCKET = {damage: 60, every: 3, speed: 3500, life: 4, fuse: 80, splash: 200, mount: [0, -1, -8]};

/**
 * Pure function. Where the rocket leaves the ship, and the nose direction it flies along.
 *
 * @param {number[]} pos - the ship's belt position (its hull origin)
 * @param {number[]} quat - the ship's belt orientation
 * @returns {{muzzle: number[], nose: number[]}}
 * @example rocketFrom([0, 0, 0], [0, 0, 0, 1]).nose // [0, 0, -1]
 * @example rocketFrom([100, 0, 0], [0, 0, 0, 1]).muzzle // [100, -1, -8]
 */
export const rocketFrom = (pos, quat) => ({muzzle: add(pos, qrot(quat, ROCKET.mount)), nose: qrot(quat, [0, 0, -1])});

/**
 * Pure function. The damage a blast does at a distance from its middle: all of it at the middle, half of it at the edge of the blast, none outside.
 *
 * @param {number} distance - blocks from the middle of the blast
 * @param {number} damage - damage at the middle
 * @param {number} radius - the blast radius
 * @returns {number}
 * @example blastDamage(0, 60, 200) // 60
 * @example blastDamage(100, 60, 200) // 45
 * @example blastDamage(200, 60, 200) // 30
 * @example blastDamage(201, 60, 200) // 0
 */
export const blastDamage = (distance, damage, radius) => distance > radius ? 0 : damage * (1 - 0.5 * distance / radius);

/**
 * The orbital station's own defence: gun turrets on the four corners of its ring and rocket batteries on the middle of two sides (mounts are shares of STATION.size from the
 * station's middle; the station does not turn). They shoot at a raider within `range` blocks of the middle, by day and night, whether or not a ship is docked. `range` is past
 * the port water (SAFE.station): a raider that chased a ship to the edge of the port is shot at there. Guns: damage, seconds between bolts, bolt speed and life. Rockets: seconds
 * between rockets (a rocket is ROCKET: its damage, speed, life, fuse and blast).
 */
export const STATION_DEFENCE = {range: 14000,
  guns: {damage: GUNS.damage, every: 0.4, speed: GUNS.speed, life: 2, mounts: [[-0.5, 0.06, -0.5], [0.5, 0.06, -0.5], [-0.5, 0.06, 0.5], [0.5, 0.06, 0.5]]},
  rockets: {every: 5, mounts: [[0, 0.06, -0.5], [0, 0.06, 0.5]]}};

/**
 * Pure function. Mounts in belt space: shares of `size` from `centre`.
 *
 * @param {number[]} centre - the station's middle
 * @param {number} size - STATION.size
 * @param {number[][]} mounts - shares of size
 * @returns {number[][]}
 * @example stationMounts([100, 0, 0], 160, [[0.5, 0.1, -0.5]]) // [[180, 16, -80]]
 */
export const stationMounts = (centre, size, mounts) => mounts.map(m => add(centre, scale(m, size)));

/**
 * Pure function. The thing nearest to `from` within `range`, or null.
 *
 * @param {number[]} from
 * @param {{pos: number[]}[]} things
 * @param {number} range - blocks
 * @returns {object|null}
 * @example nearestWithin([0, 0, 0], [{pos: [0, 0, 500]}, {pos: [0, 0, 100]}], 1000).pos[2] // 100
 * @example nearestWithin([0, 0, 0], [{pos: [0, 0, 5000]}], 1000) // null
 */
export function nearestWithin(from, things, range) {
  let best = null, bestD = range;
  for (const t of things) { const d = len(sub(t.pos, from)); if (d <= bestD) { best = t; bestD = d; } }
  return best;
}

/**
 * Pure function. The ship's hit sphere centre in belt space.
 * @example shipCentre([0, 0, 0], [0, 0, 0, 1]) // [0.5, 2, 0]
 */
export const shipCentre = (pos, quat) => add(pos, qrot(quat, DEFENCE.centre));

/**
 * Pure function. The loot a killed raider leaves: how many canisters (1 to 2), each a seed number for the loot table roll.
 *
 * @param {string} id - raider id
 * @param {number|string} seed - world seed
 * @param {number} killed - how many raiders this ship has killed so far (so each kill rolls its own loot)
 * @returns {number[]} seeds
 * @example lootSeeds("0,4,0#1", "penguin", 0).length // 2 (or 1: depends on the roll)
 */
export function lootSeeds(id, seed, killed) {
  const s = seedToInt(seed) ^ seedToInt(id), count = 1 + Math.floor(rand01(hash3(s, killed, 7, SALT_PHASE)) * 2);
  return Array.from({length: count}, (_, n) => hash3(s, killed, n, SALT_PHASE + 1) | 0);
}

/**
 * Pure function. A raider's new orientation offset: `qmul`-turned so a fresh raider does not all look the same way (its heading is a hash of its id).
 *
 * @param {string} id
 * @returns {number[]} a quaternion
 * @example raiderTurn("a").length // 4
 */
export const raiderTurn = id => qaxis([0, 1, 0], rand01(hash3(seedToInt(id), 1, 2, 3)) * 2 * Math.PI);

