/**
 * The computer player. It looks ahead with the real flight maths (`probe`), including the wind and the ground in the way,
 * finds the angle and power that put a shell on a target, scores each weapon by the damage it expects, and then
 * misses by an amount that depends on the level.
 */
import {TANK_R, AI_LEVELS} from "./consts.js";
import {probe, launchVelocity} from "./physics.js";
import {weaponById} from "./weapons/index.js";

const ANGLE_STEP = 5;           // degrees between the angles the search tries
const POWER_ITERATIONS = 9;     // bisection steps on power for each angle
const POWER_MIN = 8;            // the weakest shot worth trying
const POWER_MAX = 100;          // full power
const ARC_LOW = 5;              // lowest and highest barrel angles tried on the target's side (degrees from the horizon)
const ARC_HIGH = 135;
const SELF_PENALTY = 1.5;       // hurting yourself counts this much worse than hurting an enemy
const MOVE_OFFSETS = [-90, -45, 45, 90];  // sideways spots a smart AI tries when its shot is poor
const POOR_SHOT = 14;           // below this expected damage, an AI that can move looks for a better spot
const NONE_ANGLE_MIN = 20;      // a hand-aimed tool the computer player cannot rate is fired anywhere between these angles ...
const NONE_ANGLE_MAX = 160;
const NONE_POWER_MIN = 40;      // ... and at least this much power
const KILL_VALUE = 25;          // extra worth of finishing a tank (the score bonus)

/**
 * Pure function. Share of a blast's damage a tank at distance d receives (matches Game.explode).
 *
 * @example blastFactor(0, 30) // 1
 * @example blastFactor(30 + TANK_R, 30) // 0
 */
export function blastFactor(d, r) {
  const reach = r + TANK_R;
  return d >= reach ? 0 : Math.min(1, 1.4 * (1 - d / reach));
}

/**
 * Query. What a blast at (x, y) is worth to `tank`: damage to enemies, a bonus for a kill, minus damage to itself.
 *
 * @param {object} g
 * @param {object} tank - the shooter
 * @param {number} x
 * @param {number} y
 * @param {{r:number, dmg:number}} blast
 * @returns {number}
 */
export function impactValue(g, tank, x, y, blast) {
  let v = 0;
  for (const t of g.tanks) {
    if (!t.alive) continue;
    const f = blastFactor(Math.hypot(t.x - x, t.cy - y), blast.r), d = blast.dmg * f;
    if (!d) continue;
    if (t === tank) v -= d * SELF_PENALTY;
    else v += Math.min(d, t.hp + t.shield) + (d >= t.hp + t.shield ? KILL_VALUE : 0);
  }
  return v;
}

/**
 * Query. Candidate shots at one target for one flight style: for every angle, the power that lands nearest the target's
 * x, found by bisection on a look-ahead flight.
 *
 * @param {object} g
 * @param {object} tank
 * @param {{x:number, y:number}} target
 * @param {{windMul?:number, gravMul?:number, drag?:number, speed?:number}} carrier
 * @param {number} wind - the wind the AI believes in
 * @returns {{angle:number, power:number, hit:{x:number, y:number, kind:string, apexX:number, apexY:number}}[]}
 */
export function searchShots(g, tank, target, carrier, wind) {
  const dir = target.x >= tank.x ? 1 : -1, out = [], speed = carrier.speed ?? 1;
  /** Query. Flies one shot and reports where it lands (probe: reads the world, changes nothing). @example fly(45, 60) // {x: 812, y: 505, kind: "ground", ...} */
  const fly = (angle, power) => {
    const m = tank.muzzle(angle), v = launchVelocity(angle, power);
    return probe(g, m.x, m.y, v.vx * speed, v.vy * speed, {...carrier, wind, skip: tank.index});
  };
  for (let a = ARC_LOW; a <= ARC_HIGH; a += ANGLE_STEP) {
    const angle = dir > 0 ? a : 180 - a;
    let lo = POWER_MIN, hi = Math.min(POWER_MAX, tank.powerCap);  // a frozen or pied tank has less power to give
    if (dir * (fly(angle, hi).x - target.x) < 0) { out.push({angle, power: hi, hit: fly(angle, hi)}); continue; }
    for (let i = 0; i < POWER_ITERATIONS; i++) {
      const mid = (lo + hi) / 2, r = fly(angle, mid);
      if (r.kind === "tank" && r.tank !== tank) { lo = hi = mid; break; }
      if (dir * (r.x - target.x) < 0) lo = mid; else hi = mid;
    }
    const power = (lo + hi) / 2;
    out.push({angle, power, hit: fly(angle, power)});
  }
  return out;
}

/** Pure function. A key for flight styles that fly the same way, so one search serves every weapon of the style. */
const carrierKey = (c) => [c.windMul ?? 1, c.gravMul ?? 1, c.drag ?? 0, c.speed ?? 1].join("|");

/**
 * Query. The best shot with each ballistic weapon the tank has, from where it stands.
 *
 * @returns {{sel:number, angle:number, power:number, value:number, target:object}[]}
 */
function ballisticOptions(g, tank, slots, believedWind, refine) {
  const options = [], cache = new Map();
  for (const target of g.enemiesOf(tank)) {
    for (const {slot, sel, weapon} of slots) {
      if (weapon.ai.kind !== "ballistic") continue;
      const carrier = weapon.ai.carrier ?? {}, key = carrierKey(carrier) + "@" + target.index;
      if (!cache.has(key)) cache.set(key, searchShots(g, tank, {x: target.x - (weapon.ai.offset ?? 0) * Math.sign(target.x - tank.x), y: target.y}, carrier, believedWind));
      let best = null;
      for (const shot of cache.get(key)) {
        if (shot.hit.kind === "out") continue;
        const centre = weapon.ai.atApex ? {x: shot.hit.apexX, y: shot.hit.apexY} : shot.hit;
        const value = impactValue(g, tank, centre.x, centre.y, weapon.ai) * (weapon.ai.spreadBonus ?? 1);
        if (!best || value > best.value) best = {sel, angle: shot.angle, power: shot.power, value, target, carrier};
      }
      if (best && refine) best = refineShot(g, tank, weapon, best, believedWind);
      if (best) options.push(best);
    }
  }
  return options;
}

/** Query. Nudges angle and power in small steps and keeps whatever scores better. */
function refineShot(g, tank, weapon, shot, wind) {
  let best = shot;
  const speed = best.carrier.speed ?? 1;
  /** Query. How good one shot is, higher is better (probe: reads the world, changes nothing). @example score(45, 60) // -34.5, or -Infinity when the shot leaves the arena */
  const score = (angle, power) => {
    const m = tank.muzzle(angle), v = launchVelocity(angle, power);
    const hit = probe(g, m.x, m.y, v.vx * speed, v.vy * speed, {...best.carrier, wind, skip: tank.index});
    if (hit.kind === "out") return -Infinity;
    const centre = weapon.ai.atApex ? {x: hit.apexX, y: hit.apexY} : hit;
    return impactValue(g, tank, centre.x, centre.y, weapon.ai) * (weapon.ai.spreadBonus ?? 1);
  };
  for (const [da, dp] of [[1, 0], [-1, 0], [0, 2], [0, -2], [0.5, 0], [-0.5, 0], [0, 1], [0, -1], [0.25, 0], [-0.25, 0], [0, 0.4], [0, -0.4]]) {
    const angle = best.angle + da, power = Math.min(POWER_MAX, tank.powerCap, best.power + dp), value = score(angle, power);
    if (value > best.value) best = {...best, angle, power, value};
  }
  return best;
}

/** Query. Beam weapons fire straight at the enemy. */
function beamOptions(g, tank, slots) {
  const options = [];
  for (const target of g.enemiesOf(tank)) for (const {sel, weapon} of slots) {
    if (weapon.ai.kind !== "beam") continue;
    const dx = target.x - tank.x, dy = tank.y - 13 - target.cy, dist = Math.hypot(dx, dy);
    if (dist > (weapon.ai.len ?? 700)) continue;
    options.push({sel, angle: Math.atan2(dy, dx) * 180 / Math.PI, power: 100, value: impactValue(g, tank, target.x, target.cy, weapon.ai), target});
  }
  return options;
}

/** Query. Self-use weapons (shield, repair kit) and how much the AI wants them now. */
function selfOptions(g, tank, slots) {
  const out = [];
  for (const {sel, weapon} of slots) {
    if (weapon.ai.kind !== "self") continue;
    const value = weapon.ai.selfValue ? weapon.ai.selfValue(g, tank) : 0;
    if (value > 0) out.push({sel, angle: tank.angle, power: tank.power, value, target: null});
  }
  return out;
}

/**
 * Command. Decides the AI's whole turn: which weapon, where to stand, the angle and the power. Uses `g.rng` only, so a
 * game with AI players stays reproducible. Returns null if it has nothing left to fire.
 *
 * @param {object} g - Game
 * @param {object} tank - an AI tank (tank.ai.level is its level)
 * @returns {{sel:number, angle:number, power:number, moveTo?:number}|null}
 */
export function planTurn(g, tank) {
  const level = tank.ai.level;
  const loaded = tank.weapons.map((slot, sel) => ({slot, sel, weapon: weaponById(slot.id)})).filter((s) => s.slot.left > 0);
  const slots = loaded.filter((s) => s.weapon.ai.kind !== "none");
  if (!loaded.length) return null;
  if (!slots.length) {  // only hand-aimed tools left (a wall, a trampoline): spend one at random, or the round would never end
    const s = loaded[g.rng.int(0, loaded.length - 1)];
    return {sel: s.sel, angle: g.rng.range(NONE_ANGLE_MIN, NONE_ANGLE_MAX), power: g.rng.range(NONE_POWER_MIN, POWER_MAX)};
  }
  const believedWind = g.wind * level.windKnow + (level.windKnow < 1 ? g.rng.gauss() * 6 * (1 - level.windKnow) : 0);
  const refine = level.smart >= 0.7;
  let options = [...ballisticOptions(g, tank, slots, believedWind, refine), ...beamOptions(g, tank, slots), ...selfOptions(g, tank, slots)];
  let moveTo;
  if (g.rng.chance(level.moves) && tank.fuel > 20 && (!options.length || Math.max(...options.map((o) => o.value)) < POOR_SHOT)) {
    const base = tank.x;
    for (const dx of MOVE_OFFSETS) {
      const x = base + dx;
      if (x < 20 || x > g.terrain.w - 20 || Math.abs(dx) > tank.fuel) continue;
      const saved = {x: tank.x, y: tank.y};
      tank.x = x; tank.y = g.supportAt(x, saved.y - 20);
      const here = [...ballisticOptions(g, tank, slots, believedWind, false), ...beamOptions(g, tank, slots)];
      tank.x = saved.x; tank.y = saved.y;
      const top = here.length ? Math.max(...here.map((o) => o.value)) : -Infinity;
      if (top > POOR_SHOT && (!options.length || top > Math.max(...options.map((o) => o.value)) + 4)) { options = here.map((o) => ({...o, moveTo: x})); moveTo = x; }
    }
  }
  if (!options.length) {  // nothing reaches anything: shoot something anyway
    const s = slots[g.rng.int(0, slots.length - 1)];
    return {sel: s.sel, angle: g.rng.range(20, 160), power: g.rng.range(40, 100)};
  }
  options.sort((a, b) => b.value - a.value);
  const pool = g.rng.chance(level.smart) ? options.slice(0, 1) : options;
  const pick = pool[g.rng.int(0, pool.length - 1)];
  const angle = pick.angle + g.rng.gauss() * level.angleErr, power = pick.power + g.rng.gauss() * level.powerErr;
  const plan = {sel: pick.sel, angle: Math.max(0, Math.min(180, angle)), power: Math.max(5, Math.min(100, power))};
  if (pick.moveTo !== undefined) plan.moveTo = pick.moveTo;
  return plan;
}

/**
 * Query. Which weapon the AI takes in the draft: strong, usable weapons first, with some variety; weaker AIs add noise.
 *
 * @param {object} g
 * @param {number} who - drafting player index
 * @param {string[]} available - ids it may take
 * @param {string} levelId - one of AI_LEVELS ids
 * @returns {string} a weapon id
 */
export function draftChoice(g, who, available, levelId) {
  const level = AI_LEVELS.find((l) => l.id === levelId) ?? AI_LEVELS[1];
  const mine = g.players[who].arsenal.map((id) => weaponById(id));
  let best = null, bestScore = -Infinity;
  for (const id of available) {
    const w = weaponById(id);
    const usable = w.ai.kind === "ballistic" || w.ai.kind === "beam" ? 1 : w.ai.kind === "self" ? 0.3 : -3;
    const dupes = mine.filter((m) => m.group === w.group).length;
    const score = w.rating + usable - dupes * 1.2 + g.rng.gauss() * (1 - level.smart) * 3;
    if (score > bestScore) { bestScore = score; best = id; }
  }
  return best;
}
