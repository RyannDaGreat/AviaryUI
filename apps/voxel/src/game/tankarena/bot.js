/**
 * The Tank Arena's bots: each turn a bot picks a target and a weapon for the situation (hurt: raise a ward; dug in: blink out; target behind
 * a hill: a digger, a seeker or stones from the sky; enemies close together: a cluster; target below on a slope: a roller), then finds the
 * barrel angle, power and turret yaw that land nearest the target by tracing real flights through the arena (wind included), and adds an
 * aiming error by skill that shrinks as it keeps firing at the same target (it corrects its aim like a gunner).
 */
import {WEAPONS, WEAPON_INDEX} from "./weapons.js";
import {launchVelocity, trace, muzzleOf} from "./ballistics.js";
import {surfaceAt, isSolid} from "./terraform.js";

/** Skills: the spread (one standard deviation) of the bot's power error (power points) and of its angle errors (radians). */
export const SKILLS = {
  rookie: {name: "Rookie", power: 6, angle: 0.06},
  gunner: {name: "Gunner", power: 3, angle: 0.028},
  ace: {name: "Ace", power: 1.1, angle: 0.01},
};
/** The skill names in the order the lobby cycles them. */
export const SKILL_ORDER = ["rookie", "gunner", "ace"];
/** Aim search: yaw offsets round the direct yaw (radians), barrel angles (radians), powers; then a finer search round the best. */
const SEARCH = {yawSpan: 0.24, yawSteps: 5, pitchLo: 0.3, pitchHi: 1.3, pitchSteps: 8, powerLo: 15, powerHi: 100, powerStep: 6, coarse: 1 / 30};
const REFINE = {yaw: 0.04, pitch: 0.06, power: 4};
/** The flight factors most weapons share: one search with them serves every such weapon, and the others start their search from it. */
const STANDARD = {speed: 1, gravity: 1, wind: 1};
/** A weapon whose factors differ from STANDARD by less than this each starts from the standard aim and only refines (power range doubled). */
const CLOSE_FACTORS = 0.2;
/** A best landing farther than this (blocks) from the target means a plain arc cannot reach it (a hill, a wall). */
const BLOCKED_MISS = 3.5;
/** Hurt bots raise their ward at or under this health (and with this chance, so it is not certain). */
const WARD_HEALTH = 45, WARD_CHANCE = 0.75;
/** Another enemy within this many blocks of the target makes a cluster weapon worth it. */
const CLUSTER_GAP = 10;
/** A target this many blocks lower than the shooter suits a roller. */
const ROLL_DROP = 4;
/** Dug in: at least this many of 8 directions rise this many blocks over the tank within PIT_LOOK blocks. */
const PIT_SIDES = 6, PIT_RISE = 4, PIT_LOOK = 7;
/** How much the error shrinks per earlier shot at the same target. */
const LEARN = 0.45;
/** Weights of the weapons a bot fires when nothing special calls for one. */
const WEIGHTS = {lancer: 3, orb: 3, hornets: 2, cascade: 1.5, kestrel: 2, magma: 2, spark: 2, gopher: 1, stonefall: 1.5, plow: 1};

/** Near-pure function (draws from `rand`). A normally distributed number (Box-Muller). @example Number.isFinite(gauss(Math.random)) // true */
export const gauss = rand => Math.sqrt(-2 * Math.log(Math.max(1e-9, rand()))) * Math.cos(2 * Math.PI * rand());

/**
 * Pure function. The yaw that faces from one point toward another (yaw 0 faces -z).
 * @example Math.round(yawToward([0, 0, 0], [10, 0, 0]) * 100) / 100 // -1.57
 */
export const yawToward = (a, b) => Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));

/**
 * Query. The flight of a shot from tank `t` with an aim, traced through the match's ground and tanks.
 * @returns {{pos: number[], tank: number, end: string}}
 */
function flight(m, t, w, yaw, pitch, power, step) {
  const probe = {...t, turretYaw: yaw, pitch};
  const solid = (x, y, z) => isSolid(m.env, Math.floor(x), Math.floor(y), Math.floor(z));
  const hitTank = p => { const hit = m.tankAt(p, t, 0.2); return hit ? m.tanks.indexOf(hit) : -1; };
  return trace(muzzleOf(probe), launchVelocity(yaw, pitch, power, w.speed ?? 1), w, m.wind, solid, hitTank, {step, floorY: m.bounds.floorY, maxTime: 12});
}

/**
 * Query. The aim (yaw, pitch, power) of weapon `w` from tank `t` that lands nearest point `p`, and how far from it that landing is. With
 * `start` (an aim found for similar factors) only the fine search runs round it.
 * @returns {{yaw: number, pitch: number, power: number, miss: number}}
 */
export function* solveAimSteps(m, t, w, p, target = null, start = null) {
  const direct = yawToward(t.pos, p);
  const missOf = r => r.end === "lost" ? Infinity : target && r.tank >= 0 && m.tanks[r.tank] === target ? 0 : Math.hypot(r.pos[0] - p[0], r.pos[1] - p[1], r.pos[2] - p[2]);
  let best = start ? {...start, miss: Infinity} : {yaw: direct, pitch: 0.8, power: 50, miss: Infinity};
  for (let i = 0; i < (start ? 0 : SEARCH.yawSteps); i++) {
    const yaw = direct + (i / (SEARCH.yawSteps - 1) - 0.5) * 2 * SEARCH.yawSpan;
    for (let j = 0; j < SEARCH.pitchSteps; j++) {
      const pitch = SEARCH.pitchLo + (SEARCH.pitchHi - SEARCH.pitchLo) * j / (SEARCH.pitchSteps - 1);
      for (let power = SEARCH.powerLo; power <= SEARCH.powerHi; power += SEARCH.powerStep) {
        const miss = missOf(flight(m, t, w, yaw, pitch, power, SEARCH.coarse));
        if (miss < best.miss) best = {yaw, pitch, power, miss};
        yield;
      }
    }
  }
  const coarse = best, span = REFINE.power * (start ? 2 : 1);
  for (const dy of [-1, 0, 1]) for (const dp of [-1, 0, 1]) for (let dw = -span; dw <= span; dw++) {
    const yaw = coarse.yaw + dy * REFINE.yaw, pitch = coarse.pitch + dp * REFINE.pitch, power = Math.max(1, Math.min(100, coarse.power + dw));
    const miss = missOf(flight(m, t, w, yaw, pitch, power));
    if (miss < best.miss || best === coarse) best = {yaw, pitch, power, miss};
    yield;
  }
  return best;
}

/** Query. Runs a step-wise search to its end and returns its result. */
export const finish = steps => { for (;;) { const r = steps.next(); if (r.done) return r.value; } };

/** Query. `solveAimSteps` run to the end. */
export const solveAim = (...args) => finish(solveAimSteps(...args));

/** Query. Whether a tank sits in a hole: most directions rise well over it close by. */
function dugIn(m, t) {
  let high = 0;
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4, g = surfaceAt(m.env, t.pos[0] + Math.cos(a) * PIT_LOOK, t.pos[2] + Math.sin(a) * PIT_LOOK, t.pos[1] + 30, 40);
    if (g > t.pos[1] + PIT_RISE) high++;
  }
  return high >= PIT_SIDES;
}

/** Near-pure function (draws from `m.rand`). A weapon index by weight among those with shots left (the plain shell when nothing else is). */
function weighted(m, t, ids) {
  const ok = ids.filter(id => t.ammo[WEAPON_INDEX[id]] > 0);
  if (!ok.length) return WEAPON_INDEX.lancer;
  const total = ok.reduce((s, id) => s + (WEIGHTS[id] ?? 1), 0);
  let r = m.rand() * total;
  for (const id of ok) { r -= WEIGHTS[id] ?? 1; if (r <= 0) return WEAPON_INDEX[id]; }
  return WEAPON_INDEX[ok[ok.length - 1]];
}

/**
 * Near-pure function (reads the match's ground, draws from `m.rand`). A bot's shot for its turn: {weapon, yaw, pitch, power, target}, or
 * null when no enemy is left. A generator: it yields after every traced flight, so the match spreads the search over frames
 * (match.js botStep); the result does not depend on how it is spread.
 *
 * @param {object} m - the match @param {object} t - the bot's tank
 */
export function* planShotSteps(m, t) {
  const enemies = m.enemiesOf(t);
  if (!enemies.length) return null;
  const has = id => t.ammo[WEAPON_INDEX[id]] > 0, skill = SKILLS[t.skill] ?? SKILLS.gunner;
  const target = enemies.reduce((a, b) => (a.health + Math.hypot(a.pos[0] - t.pos[0], a.pos[2] - t.pos[2])) <= (b.health + Math.hypot(b.pos[0] - t.pos[0], b.pos[2] - t.pos[2])) ? a : b);
  const centre = [target.pos[0], target.pos[1] + 1.5, target.pos[2]];
  if (t.health <= WARD_HEALTH && t.ward <= 0 && has("ward") && m.rand() < WARD_CHANCE) return {weapon: WEAPON_INDEX.ward, yaw: t.turretYaw, pitch: t.pitch, power: t.power, target};
  if (dugIn(m, t) && has("blink")) {
    const back = yawToward(target.pos, t.pos), spot = [t.pos[0] - Math.sin(back) * 14, t.pos[1] + 6, t.pos[2] - Math.cos(back) * 14];
    const aim = yield* solveAimSteps(m, t, WEAPONS[WEAPON_INDEX.blink], spot);
    if (aim.miss < 4) return {weapon: WEAPON_INDEX.blink, ...aim, target};
  }
  const plain = yield* solveAimSteps(m, t, STANDARD, centre, target);
  const clustered = enemies.some(o => o !== target && Math.hypot(o.pos[0] - target.pos[0], o.pos[2] - target.pos[2]) < CLUSTER_GAP);
  let weapon;
  if (plain.miss > BLOCKED_MISS) weapon = weighted(m, t, ["gopher", "kestrel", "stonefall", "orb", "cascade"]);
  else if (clustered && m.rand() < 0.7) weapon = weighted(m, t, ["cascade", "orb", "hornets", "spark"]);
  else if (t.pos[1] - target.pos[1] > ROLL_DROP && has("plow") && m.rand() < 0.5) weapon = WEAPON_INDEX.plow;
  else weapon = weighted(m, t, Object.keys(WEIGHTS));
  const w = WEAPONS[weapon];
  const aimAt = w.shot === "roller" ? [centre[0] + (t.pos[0] - centre[0]) * 0.12, centre[1], centre[2] + (t.pos[2] - centre[2]) * 0.12] : centre;
  const close = ["speed", "gravity", "wind"].every(k => Math.abs((w[k] ?? 1) - STANDARD[k]) < CLOSE_FACTORS), same = close && ["speed", "gravity", "wind"].every(k => (w[k] ?? 1) === STANDARD[k]);
  const aim = same && aimAt === centre ? plain : yield* solveAimSteps(m, t, w, aimAt, target, close ? plain : null);
  const shots = t.shotsAt[target.id] ?? 0, k = 1 / (1 + LEARN * shots);
  t.shotsAt[target.id] = shots + 1;
  return {weapon, target, yaw: aim.yaw + gauss(m.rand) * skill.angle * k, pitch: Math.max(0.05, Math.min(1.5, aim.pitch + gauss(m.rand) * skill.angle * k)), power: Math.max(1, Math.min(100, aim.power + gauss(m.rand) * skill.power * k)), miss: aim.miss};
}

/** Query. `planShotSteps` run to the end. */
export const planShot = (m, t) => finish(planShotSteps(m, t));
