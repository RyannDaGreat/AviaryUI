/**
 * The balance model of the Front: how long a player with the gear of a mission needs to put its enemies down, and how hard they hit back, as plain numbers from the game's own tables
 * (military/data.js guns, weapons/progress.js `tuned`, armor/catalog.js, the soldiers' loadout rows, difficulty.js). tests/front_balance.mjs reads it and fails when the curve of
 * difficulty jumps, a mission's ammo does not last, or a real gun cannot kill a boss. No DOM, no three.js, no randomness: the model uses expected values, not a fight.
 *
 * Glossary: ladder = the gear a player is assumed to carry in each mission (a main gun, its level, its Armory upgrades, armour points: LADDER); engage distance = the middle of the range a
 * soldier tries to keep from you (his `keep`); effective health = a row's health times the mission's hardness (difficulty.js); time to kill (ttk) = effective health over the ladder gun's damage
 * per second; threat = damage per second a soldier deals to a player in the ladder's armour at his engage distance.
 */
import {GUNS, falloffShare} from "../military/data.js";
import {tuned} from "../weapons/progress.js";
import {damageAfterArmor} from "../armor/catalog.js";
import {hardness, levelOf} from "./difficulty.js";
import {DRONE, TANK} from "./machines.js";
import {GUN_SPECS} from "./machines3.js";
import {CANNON, ROCKETS, ENRAGE} from "./colossus.js";

/** Enemy aim and damage (bestiary/outlaws.js): they deal ENEMY_DAMAGE of a gun's damage, aim ENEMY_SPREAD degrees wider, a moving player adds MOVE_SPREAD degrees per block per second; a bullet hits inside PLAYER_RADIUS blocks of the chest. */
const ENEMY_DAMAGE = 0.35, ENEMY_SPREAD = 2.5, MOVE_SPREAD = 1.5, PLAYER_RADIUS = 0.45;
/** Seconds a shooter rests between bursts on average (bestiary/outlaws.js BURST_REST is 0.8 plus up to 1.2). */
const REST_SECONDS = 1.4;
/** The player's speed while he fights (blocks per second: he strafes, he does not sprint), the radius of a soldier's body for a player's bullet, and the share of hits that are headshots (a headshot does double). */
const FIGHT_SPEED = 2, TARGET_RADIUS = 0.5, HEAD_SHARE = 0.15;
/** The distance (blocks) the player shoots from, and the clicks per second of a semi-automatic gun in a human hand. */
const SHOOT_DISTANCE = 15, CLICK_RATE = 3.5;
/** The share of a lobbed shell or a machine's slow shell that lands on a player who weaves (they are dodgeable: owner msgs 169/172). */
const SHELL_HIT = 0.3;
/** Health of the player (player.js PLAYER.maxHealth) and what a medkit gives back (military/items.js HEAL). */
export const PLAYER_HEALTH = 20, MEDKIT_HEAL = 12;
/** How many enemies shoot at once in an encounter (a piece holds two to four soldiers): the damage taken for each kill is the threat times the time to kill, times (N + 1) / 2 as the squad thins out. */
const SQUAD = 3;

/**
 * The ladder: the gear a player has from a mission on, as the Front hands it out. Guns come from the rewards (loot.js REWARDS: the assault rifle from mission 1, the battle rifle and marksman rifle
 * from 2, the machine gun from 3), levels come from use (weapons/progress.js), the upgrades from the Armory (weapons/armory.js STOCK: Match Barrel 30 credits, Heavy Receiver 60) and armour from
 * the kit and the crates (the Ballistic Vest, Army Helmet and Combat Boots add 12 points; the Assault set 25). Rows are in order of `from`.
 */
export const LADDER = [
  {from: 0, gun: "ranger_rifle", level: 1, attach: [], armor: 12},
  {from: 2, gun: "assault_rifle", level: 3, attach: ["match_barrel"], armor: 12},
  {from: 4, gun: "battle_rifle", level: 4, attach: ["match_barrel"], armor: 18},
  {from: 8, gun: "battle_rifle", level: 8, attach: ["match_barrel", "heavy_receiver"], armor: 18},
  {from: 12, gun: "battle_rifle", level: 10, attach: ["match_barrel", "heavy_receiver"], armor: 25},
];

/**
 * Pure function. The ladder row of a mission.
 * @param {number} mission @returns {object}
 * @example gearAt(0).gun // "ranger_rifle"
 * @example gearAt(11).gun // "battle_rifle"
 * @example gearAt(16).armor // 25
 */
export const gearAt = mission => LADDER.findLast(r => r.from <= mission);

/**
 * Pure function. The chance that one bullet of a cone of `spreadDeg` half angle (a square cone) passes inside a body of `radius` blocks at `distance`.
 * @example hitChance(0, 30, 0.45) // 1
 * @example hitChance(4.5, 20, 0.45).toFixed(3) // "0.071"
 * @example hitChance(4.5, 4, 0.45) // 1
 */
export function hitChance(spreadDeg, distance, radius) {
  const half = distance * Math.tan(spreadDeg * Math.PI / 180);
  return half <= radius ? 1 : Math.min(1, Math.PI * radius * radius / (4 * half * half));
}

/**
 * Query (reads the registered gun tables: import items.js first). The damage per second a gun in a player's hands does to a soldier from SHOOT_DISTANCE, with misses, headshots, the
 * click rate of a semi-automatic gun and the reloads counted, the damage of one round that hits, and the rounds spent per second.
 * @param {{gun: string, level: number, attach: string[]}} gear @returns {{dps: number, perRound: number, rounds: number}}
 * @example gearDps({gun: "assault_rifle", level: 1, attach: []}).dps > 20 // true
 */
export function gearDps({gun: key, level, attach}) {
  const gun = tuned(GUNS[key], key, level, attach);
  const spread = gun.spread + (gun.bloom ?? 0) * Math.min(3, gun.bloomMax ?? 3), p = hitChance(spread, SHOOT_DISTANCE, TARGET_RADIUS);
  const gap = gun.auto ? gun.cooldown : Math.max(gun.cooldown, 1 / CLICK_RATE), fire = gun.mag * gap, duty = fire / (fire + gun.reload), perHit = gun.pellets * gun.dmg * falloffShare(gun, SHOOT_DISTANCE) * (1 + HEAD_SHARE);
  const perRound = perHit * p;
  return {dps: perRound / gap * duty, perRound, rounds: duty / gap};
}

/** Query. The ladder gun's numbers in a mission (gearDps of its ladder row). @param {number} mission @example playerDps(0).dps > 20 // true */
export const playerDps = mission => gearDps(gearAt(mission));

/**
 * Query. Seconds of a cycle of a soldier's fire and the hits of it: the aim, the burst (never faster than the gun's cooldown), the rest and the share of a reload that falls in a cycle.
 * @param {object} row - a loadout row with a gun @param {object} gun - its GUNS entry @param {object} lvl - a LEVELS row
 * @returns {{seconds: number, shots: number}}
 */
function cycleOf(row, gun, lvl) {
  const shots = Math.min(row.burst, gun.mag), gap = Math.max(row.gap, gun.cooldown);
  return {seconds: row.aim * lvl.aim + shots * gap + REST_SECONDS + gun.reload * row.reloadSlow * shots / gun.mag, shots};
}

/**
 * Query. The damage per second a soldier or machine of a mission deals to a player in `armor` points at `distance`, moving at FIGHT_SPEED: expected hits over a cycle of aim, burst and rest.
 * Armour cannot take a hit below one point (armor/catalog.js `damageAfterArmor`).
 * @param {object} row - a loadout row (gun or lob) or a machine row @param {number} mission @param {number} armor @param {number} distance @param {object} lvl - a LEVELS row
 * @returns {number}
 * @example enemyDps({id: "drone", health: 7}, 3, 12, 12, levelOf("soldier")) > 0 // true
 */
export function enemyDps(row, mission, armor, distance, lvl) {
  const power = hardness(mission, lvl).power, hit = raw => damageAfterArmor(raw, armor);
  if (row.lob) return SHELL_HIT * hit(row.lob.damage * power) / (row.aim * lvl.aim + 0.4 + row.lob.rest);
  if (row.gun) {
    const gun = GUNS[row.gun], {seconds, shots} = cycleOf(row, gun, lvl), p = hitChance(gun.spread + ENEMY_SPREAD + MOVE_SPREAD * FIGHT_SPEED, distance, PLAYER_RADIUS);
    const raw = gun.pellets * p * gun.dmg * falloffShare(gun, distance) * ENEMY_DAMAGE * power, anyHit = Math.min(1, gun.pellets * p);
    return shots * anyHit * hit(raw / Math.max(anyHit, 1e-9)) / seconds;
  }
  if (row.id === "drone") return DRONE.bolts * 0.5 * hit(DRONE.damage * power) / (DRONE.charge * lvl.aim + DRONE.bolts * DRONE.gap + DRONE.rest);
  if (row.id === "tank") return SHELL_HIT * hit(TANK.damage * power) / (TANK.aim * lvl.aim + TANK.reload);
  if (GUN_SPECS[row.id]) { const s = GUN_SPECS[row.id]; return SHELL_HIT * s.volley * hit(s.shell.damage * power) / (s.aim * lvl.aim + (s.volley - 1) * s.volleyGap + s.reload); }
  if (row.id === "colossus") {
    const cycle = CANNON.cooldown + CANNON.aim * lvl.aim + ROCKETS.cooldown * 0.5; // cannon and rockets share its time; the stomp is a jump away
    return SHELL_HIT * (CANNON.shells * hit(CANNON.damage * power) + ROCKETS.count * 0.4 * hit(ROCKETS.damage * power)) / cycle * (1 + (ENRAGE.speed - 1) / 2);
  }
  throw new Error(`balance: no fire model for "${row.id}"`);
}

/**
 * Query. The distance a row fights from: the middle of its `keep`, or for a machine a tenth short of its far edge (a fixed gun shells from its range).
 * @example engageDistance({keep: [8, 20]}) // 14
 */
export const engageDistance = row => row.keep ? (row.keep[0] + row.keep[1]) / 2 : GUN_SPECS[row.id]?.keep ? GUN_SPECS[row.id].keep[1] * 0.9 : row.id === "tank" ? TANK.keep[1] * 0.9 : row.id === "colossus" ? 30 : 14;

/**
 * Query. The numbers of one row in a mission at a level: effective health, seconds to kill with the ladder gun, rounds spent, threat, and the share of a health bar a player loses for each
 * of its squad he kills (SQUAD enemies of this kind shoot while he works through them).
 * @param {object} row @param {number} mission @param {string} [levelId]
 * @returns {{health: number, ttk: number, rounds: number, threat: number, cost: number}}
 */
export function rowNumbers(row, mission, levelId = "soldier") {
  const lvl = levelOf(levelId), gear = gearAt(mission), health = row.health * hardness(mission, lvl).health, shot = playerDps(mission);
  const ttk = health / shot.dps, threat = enemyDps(row, mission, gear.armor, engageDistance(row), lvl);
  return {health, ttk, rounds: ttk * shot.rounds, threat, cost: threat * ttk * (SQUAD + 1) / 2 / PLAYER_HEALTH};
}

/**
 * Pure function. The middle value of a list of numbers.
 * @example median([3, 1, 2]) // 2
 * @example median([1, 2, 3, 4]) // 2.5
 */
export const median = xs => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

/** The curve the grade aims at: the typical soldier's effective health is 16 at mission 0 and 263 at mission 16 (the ends are what the missions had before the grade), each mission a constant share more. */
export const HEALTH_CURVE = {start: 16, end: 263, over: 16};

/**
 * Pure function. A value on a geometric curve between two ends.
 * @param {{start: number, end: number, over: number}} c @param {number} mission
 * @example onCurve({start: 1, end: 4, over: 2}, 1) // 2
 */
export const onCurve = (c, mission) => c.start * (c.end / c.start) ** (mission / c.over);

/**
 * Act IV's curves. The player's gear does not climb in Act IV (the ladder's last row holds: the Armory's new guns are choices, not upgrades), so after Ironhold the curves bend: from mission `from`
 * on, the typical soldier's health goes from the curve's value at `from` to `health` over `over` missions, and the ladder gun's time to kill a boss from the curve's value to `bossTtk` seconds.
 * Left on the old curves the soldiers would take 6 s each to kill by the night raid and the General would take a minute.
 */
export const ACT4_CURVE = {from: 16, over: 3, health: 330, bossTtk: 46};

/**
 * Pure function. The effective health the typical soldier of a mission should have.
 * @example targetHealth(0) // 16
 * @example Math.round(targetHealth(16)) // 263
 * @example Math.round(targetHealth(19)) // 330
 */
export const targetHealth = mission => mission <= ACT4_CURVE.from ? onCurve(HEALTH_CURVE, mission) : onCurve({start: onCurve(HEALTH_CURVE, ACT4_CURVE.from), end: ACT4_CURVE.health, over: ACT4_CURVE.over}, mission - ACT4_CURVE.from);

/**
 * Pure function. The ordinary soldiers of a list of rows (they shoot and are picked by weight), and the bosses (posted by name with a lot of health, or a machine ace).
 * @example standard([{id: "a", gun: "x", weight: 2}, {id: "b", gun: "x", weight: 0}]).length // 1
 * @example bosses([{id: "b", weight: 0, health: 300}, {id: "a", weight: 2, health: 16}]).length // 1
 */
export const standard = rows => rows.filter(r => (r.gun || r.lob) && (r.weight ?? 0) > 0);
export const bosses = rows => rows.filter(r => (r.weight === 0 && r.health >= 150) || r.id === "colossus" || r.id === "tankace");

/**
 * Query. The typical soldier of a mission, as the mean of each number over the ordinary soldiers its posts hold (a mean, not a middle: a roster of two kinds should not be read as its commoner kind only).
 * @param {object[]} rows - the loadout rows of every post of the mission (with repeats) @param {number} mission @param {string} [levelId]
 * @returns {{health: number, ttk: number, rounds: number, threat: number, cost: number}}
 */
export function typical(rows, mission, levelId = "soldier") {
  const nums = standard(rows).map(r => rowNumbers(r, mission, levelId));
  return Object.fromEntries(["health", "ttk", "rounds", "threat", "cost"].map(k => [k, nums.reduce((s, n) => s + n[k], 0) / nums.length]));
}

/**
 * Query. The health grade a mission needs so its typical soldier has `targetHealth`, from the grade it has now (health is linear in the grade, so one step is exact).
 * @param {object[]} rows - the loadout rows of the mission's posts @param {number} mission @param {{health: number, power: number}} grade - the grade in force
 * @returns {{health: number, power: number}} the same power, the new health
 */
export const nextGrade = (rows, mission, grade) => ({health: grade.health * targetHealth(mission) / typical(rows, mission).health, power: grade.power});

/** The machines that shoot (their numbers come from enemyDps), as the rows named in a mission's posts. */
const ARMED_MACHINES = new Set(["drone", "tank", "apc", "tankace", "coastgun", "flak", "strider", "colossus"]);

/**
 * Query. The pressure of a mission: the health bars a player in the ladder's gear loses clearing every armed post of it, one after the other (the sum of the posts' `cost`).
 * @param {object[]} rows - the loadout rows of every post of the mission (with repeats) @param {number} mission @param {string} [levelId]
 * @returns {number}
 */
export const pressure = (rows, mission, levelId = "soldier") => rows.filter(r => r.gun || r.lob || ARMED_MACHINES.has(r.id)).reduce((t, r) => t + rowNumbers(r, mission, levelId).cost, 0);

/** The time the ladder gun should need to kill a boss: 6 s at mission 2 (the first boss) and 40 s at mission 16 (the last), a constant share more each mission. */
export const BOSS_CURVE = {start: 6, end: 40, from: 2, to: 16};

/**
 * Pure function. Seconds the ladder gun should need for the boss of a mission (Act IV: ACT4_CURVE).
 * @example bossTtk(2) // 6
 * @example Math.round(bossTtk(16)) // 40
 * @example Math.round(bossTtk(19)) // 46
 */
export const bossTtk = mission => mission <= BOSS_CURVE.to ? onCurve({start: BOSS_CURVE.start, end: BOSS_CURVE.end, over: BOSS_CURVE.to - BOSS_CURVE.from}, mission - BOSS_CURVE.from) : onCurve({start: BOSS_CURVE.end, end: ACT4_CURVE.bossTtk, over: ACT4_CURVE.over}, mission - BOSS_CURVE.to);

/**
 * Query. The `health` a boss row needs in its own numbers (before the mission's hardening and grade) so that the ladder gun kills it in `bossTtk` seconds.
 * @param {number} mission @returns {number} whole health
 */
export const bossHealth = mission => Math.round(bossTtk(mission) * playerDps(mission).dps / hardness(mission, levelOf("soldier")).health);

/**
 * Query. The rounds of the ladder gun's ammo a mission's posts give back when they fall: the expected count of the gun's first ammo kind in the rows' drops.
 * @param {object[]} rows - the posts' loadout rows (with repeats) @param {number} mission @returns {number}
 */
export function roundsDropped(rows, mission) {
  const ammo = GUNS[gearAt(mission).gun].ammo[0];
  return rows.reduce((t, r) => t + (r.drops ?? []).filter(d => d[0] === ammo).reduce((s, [, least, most, chance]) => s + chance * (least + most) / 2, 0), 0);
}

/**
 * Query. The rounds of the ladder gun it takes to put every armed post of a mission down, from the ladder's time to kill and rounds per second.
 * @param {object[]} rows - the posts' loadout rows (with repeats) @param {number} mission @returns {number}
 */
export const roundsNeeded = (rows, mission) => rows.filter(r => r.gun || r.lob || ARMED_MACHINES.has(r.id)).reduce((t, r) => t + rowNumbers(r, mission).rounds, 0);
