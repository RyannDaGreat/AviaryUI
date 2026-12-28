/**
 * The Fire Elemental (Magma Chamber, deep/biomes/nooks.js `spawns` row ["fire_elemental", 3, {lava: true}]): a humanoid of burning slag that RISES OUT
 * OF THE LAVA, wades through it freely (fireproof, faster there, and it heals slowly while it stands in it), and prowls the bridges and shores of the
 * lake on a leash round the spot it rose from.
 *
 * Its fight, every attack with a tell longer than 0.6 s that the model shows (arms up, the heart brightens, the whole body blinks):
 *  - a fireball at range (slow, 0.9 s wind-up): sidestep it;
 *  - a stomp at melee (0.8 s wind-up), then a ring of fire spreads out over the floor: jump it, or be out of the ring's reach.
 * Heat gear (armor/wear.js HEAT_CAUSES, tag "fire_elemental") cuts both.
 *
 * Its counter is WATER. When any water block (waterlogged blocks too) is within WATER_REACH of its body it is DOUSED for DOUSE_TIME seconds: it hisses and
 * steams, the glow goes out and the body turns dark grey, it stops, and it takes DOUSE_MULT times the damage. The timer starts again for as long as the
 * water stays that near, and it relights when the time runs out. Standing in lava relights it at once, so the winning fight is away from the lake.
 */
import * as THREE from "three";
import {blk, deco, pair, entry, go, warn, say, steer, drive, hover, hurtPlayer, shootAtPlayer, heading, power, glowLevel, stalk, limb} from "../kit.js";
import {sees} from "../../enemies/kit.js";
import {isWaterId} from "../../animals.js";
import {lavaAt, isFirm} from "./ground.js";

/**
 * The elemental's numbers (`health` is the base; spawn power scales it). Distances in blocks, speeds in blocks per second, times in seconds.
 * `sight`/`lose`: it notices the player from `sight`, loses them past `lose`; `reachY`: most height difference it still hunts across. `walk`/`chase`: speeds
 * at ease and in a hunt; `lavaGain`: the speed factor in lava; `roam`: how far from home it prowls; `leash`: past this it turns back home (entry leash snap is farther).
 * Fireball: `castMin`/`castMax` the range it throws from, `castTell` the wind-up, `castEvery` the rest, `fireSpeed`, `fireDamage`, `handsUp` the height of its raised hands.
 * Stomp: `stompReach` how close it must be, `stompTell` the wind-up, `ringRadius` how far the ring spreads in `ringTime`, `ringBand` how thick it is, `stompDamage`, `stompKnock`,
 * `stompEvery`, `airGap` (how far under the player's feet a block must be for them to count as standing: a jump clears the ring).
 * Water: `waterReach` how near water douses it, `waterEvery` how often it looks, `douse` how long, `douseMult` damage taken meanwhile.
 * Lava: `heal` health per second in lava, `wade` how deep it stands in it, `climb` how high above the lava surface it rises to climb out, `climbTime` how long that rise lasts,
 * `span` how far up and down the lava column is scanned (a hard cap on the scan loop), `surfaceEvery` how often the column is scanned. `turn`: longest extra seconds of one prowl walk.
 */
export const ELEM = {health: 60, sight: 26, lose: 36, reachY: 8, walk: 1.9, chase: 2.6, lavaGain: 1.6, roam: 16, leash: 30, turn: 3.5,
  castMin: 4.5, castMax: 22, castTell: 0.9, castEvery: 3.6, fireSpeed: 9, fireDamage: 5, handsUp: 2.4,
  stompReach: 3.4, stompTell: 0.8, ringRadius: 4.2, ringTime: 0.6, ringBand: 0.8, stompDamage: 6, stompKnock: 7, stompEvery: 2.6, airGap: 0.3,
  waterReach: 1.6, waterEvery: 0.25, douse: 8, douseMult: 3,
  heal: 2, wade: 1.0, climb: 1.2, climbTime: 0.7, span: 40, surfaceEvery: 0.25};

/** Colours (hex). Slag is the dark body, plate the shoulder and arm armour, crack and core glow, flame is the fire on the shoulders. */
const SLAG = "#4e4846", PLATE = "#5f5855", CRACK = "#ff7a22", CORE = "#ffd060", FLAME = "#ff9a2a", EYE = "#fff0a0";
/** Particle colours (linear rgb): embers of a lit elemental, steam of a doused one. */
const EMBER = [1, 0.55, 0.18], STEAM = [0.88, 0.88, 0.9];
/** Body tint (multiplies the lit parts): hot slag, and the doused dark grey. */
const TINT_HOT = new THREE.Color(1.6, 0.8, 0.5), TINT_OUT = new THREE.Color(0.6, 0.65, 0.8);
/** Glow of the cracks: as built, the most the cast adds, and out (doused). */
const GLOW_REST = 1, GLOW_CAST = 0.9, GLOW_OUT = 0;
/** Seconds the glow flares after a relight (it fades from the cast glow back to rest). */
const RELIGHT = 0.6;
/** A climb out of the lava counts as done when the feet are this close under the climb height (it keeps rising while a wall still blocks it below that). */
const CLIMB_DONE = 0.1;

/* ---------- pure rules ---------- */

/**
 * Pure function. Whether any water cell lies within `reach` blocks of a body's box (the distance from the cell's box to the body's box).
 *
 * @param {(x: number, y: number, z: number) => boolean} isWater - cell test (integer cell coordinates)
 * @param {{x: number, y: number, z: number, w: number, h: number}} body - feet position, width and height
 * @param {number} reach
 * @returns {boolean}
 * @example waterWithin((x, y, z) => x === 3 && y === 0 && z === 0, {x: 0.5, y: 0, z: 0.5, w: 1, h: 2}, 1.6) // false (the cell begins 2.0 from the body)
 * @example waterWithin((x, y, z) => x === 2 && y === 0 && z === 0, {x: 0.5, y: 0, z: 0.5, w: 1, h: 2}, 1.6) // true (1.0 from the body)
 * @example waterWithin((x, y, z) => x === 1 && y === 3 && z === 0, {x: 0.5, y: 0, z: 0.5, w: 1, h: 2}, 1.6) // true (1.0 above the head)
 * @example waterWithin(() => false, {x: 0, y: 0, z: 0, w: 1, h: 2}, 1.6) // false
 */
export function waterWithin(isWater, body, reach) {
  const half = body.w / 2, gap = (lo, hi, cell) => Math.max(lo - (cell + 1), cell - hi, 0); // distance between [lo, hi] and the cell [cell, cell + 1]
  for (let y = Math.floor(body.y - reach); y <= Math.floor(body.y + body.h + reach); y++)
    for (let z = Math.floor(body.z - half - reach); z <= Math.floor(body.z + half + reach); z++)
      for (let x = Math.floor(body.x - half - reach); x <= Math.floor(body.x + half + reach); x++) {
        if (!isWater(x, y, z)) continue;
        if (Math.hypot(gap(body.x - half, body.x + half, x), gap(body.y, body.y + body.h, y), gap(body.z - half, body.z + half, z)) <= reach) return true;
      }
  return false;
}

/**
 * Pure function. The douse timer after a step. In lava it is out at once (lava relights it, and it cannot be doused there); with water near it is
 * full (so it stays doused as long as the water stays); otherwise it runs down.
 *
 * @param {number} timer - seconds of dousing left
 * @param {{water: boolean, lava: boolean, dt: number}} o
 * @returns {number}
 * @example douseTimer(0, {water: true, lava: false, dt: 0.016}) // 8 (water next to it: doused for the full time)
 * @example douseTimer(5, {water: false, lava: false, dt: 1}) // 4
 * @example douseTimer(0.5, {water: false, lava: false, dt: 1}) // 0 (relit)
 * @example douseTimer(7, {water: true, lava: true, dt: 0.016}) // 0 (standing in lava relights at once)
 */
export const douseTimer = (timer, {water, lava, dt}) => lava ? 0 : water ? ELEM.douse : Math.max(0, timer - dt);

/**
 * Pure function. Damage after the douse rule: DOUSE_MULT times while doused.
 * @param {number} amount @param {boolean} doused
 * @example dousedDamage(4, false) // 4
 * @example dousedDamage(4, true) // 12
 */
export const dousedDamage = (amount, doused) => doused ? amount * ELEM.douseMult : amount;

/**
 * Pure function. Health after a second of standing in lava: it heals slowly, never above its maximum.
 * @example healed(50, 60, 1) // 52
 * @example healed(59.5, 60, 1) // 60
 */
export const healed = (health, max, dt) => Math.min(max, health + ELEM.heal * dt);

/**
 * Pure function. The height (feet) a wading elemental stands at: `wade` blocks under the lava surface, but never under the floor of the lava.
 * @param {number} surface - y of the lava surface (top of the top lava cell) @param {number} floor - y of the top of the floor under the lava
 * @example wadeY(10, 2) // 9 (waist deep in a lake)
 * @example wadeY(10, 9.5) // 9.5 (a shallow ford: it walks on the floor)
 */
export const wadeY = (surface, floor) => Math.max(floor, surface - ELEM.wade);

/**
 * Pure function. How far the stomp's ring has spread: 0 at the impact and the full `ringRadius` after `ringTime`.
 * @param {number} t - seconds since the impact
 * @example ringAt(0) // 0
 * @example ringAt(0.3) // 2.1
 * @example ringAt(5) // 4.2
 */
export const ringAt = t => ELEM.ringRadius * Math.min(1, Math.max(0, t / ELEM.ringTime));

/**
 * Pure function. Whether the stomp's ring is hitting a player now: they stand within the ring's thickness of its edge and are not in the air (a jump clears it).
 * @param {{dist: number, ring: number, airborne: boolean}} o - `dist` from the elemental, `ring` radius now
 * @example stompHits({dist: 2.1, ring: 2.1, airborne: false}) // true
 * @example stompHits({dist: 2.1, ring: 2.1, airborne: true}) // false (jumped)
 * @example stompHits({dist: 4, ring: 1, airborne: false}) // false (the ring has not reached them yet)
 * @example stompHits({dist: 0.5, ring: 3, airborne: false}) // false (the ring has passed)
 */
export const stompHits = ({dist, ring, airborne}) => !airborne && Math.abs(dist - ring) <= ELEM.ringBand;

/**
 * Pure function. The leash: whether it should head home, with a margin so it does not flicker at the edge (home from `leash`, back to work at 70 % of it).
 * @example homeward(31, false) // true
 * @example homeward(25, true) // true (still on its way back)
 * @example homeward(20, true) // false
 * @example homeward(25, false) // false
 */
export const homeward = (fromHome, returning) => fromHome > ELEM.leash || (returning && fromHome > ELEM.leash * 0.7);

/* ---------- queries ---------- */

/** Query. Whether the player stands on something firm: a block within `airGap` under their feet. A jump leaves the floor, so the stomp's ring passes under it. */
const grounded = (world, p) => isFirm(world.getBlock(Math.floor(p.x), Math.floor(p.y - ELEM.airGap), Math.floor(p.z)));

/** Query. The lava surface and the floor under it at a body: [surface, floor] heights (blocks), scanning up and down at most `span`. */
function lavaColumn(world, b) {
  let top = Math.floor(b.y + 0.3), floor = top;
  while (top - b.y < ELEM.span && lavaAt(world, b.x, top + 1, b.z)) top++;
  while (b.y - floor < ELEM.span && lavaAt(world, b.x, floor - 1, b.z)) floor--;
  return [top + 1, floor];
}

/* ---------- the AI ---------- */

/**
 * Command. One AI step of the fire elemental. Each branch ends in `move`. States: "idle"/"walk" (prowls), "cast" (fireball wind-up), "stomp" (wind-up of the stomp),
 * "ring" (the ring spreads), "douse" (put out: stands still). Healing, the douse timer and the embers or steam are handled before the state.
 *
 * @param {object} a - an AI step (bestiary/kit.js entry)
 * @returns {true}
 */
function elementalAi(a) {
  const {m, dt, mobs, ctx} = a, b = m.body, p = ctx.player, S = m.bst, w = mobs.world, parts = mobs.hooks.particles;
  S.cool = Math.max(0, (S.cool ?? 0) - dt); S.stompCool = Math.max(0, (S.stompCool ?? 0) - dt); S.climbT = Math.max(0, (S.climbT ?? 0) - dt);
  const lava = lavaAt(w, b.x, b.y + 0.3, b.z);
  if (b.hitWall && (lava || (S.climbT > 0 && b.y < S.surface + ELEM.climb - CLIMB_DONE))) S.climbT = ELEM.climbTime; // blocked by a bank while wading: rises over it, until it is as high as it climbs
  const wading = lava || S.climbT > 0;
  if (lava && !(S.surfaceT > mobs.time - ELEM.surfaceEvery)) { S.surfaceT = mobs.time; [S.surface, S.floor] = lavaColumn(w, b); }

  /* water, lava and the douse timer */
  if (!(S.waterT > mobs.time - ELEM.waterEvery)) { S.waterT = mobs.time; S.water = !lava && waterWithin((x, y, z) => isWaterId(w.getBlock(x, y, z)), b, ELEM.waterReach); }
  const was = (S.douse ?? 0) > 0;
  S.douse = douseTimer(S.douse ?? 0, {water: S.water, lava, dt});
  const out = S.douse > 0;
  if (out && !was) { go(m, "douse", 0); m.tell = 0; S.cool = ELEM.castEvery / 2; say(a, "ug_elem_douse"); parts.burst([b.x, b.y + b.h * 0.6, b.z], STEAM, 26, 1.6, 0.18, 1.2, -0.4); }
  if (!out && was) { go(m, "idle", 1); S.relit = RELIGHT; say(a, "ug_elem_relight"); parts.burst([b.x, b.y + b.h * 0.6, b.z], EMBER, 22, 2.4, 0.12, 0.8, 3); }
  S.relit = Math.max(0, (S.relit ?? 0) - dt);
  if (lava && m.health < (m.maxHp ?? m.def.health)) m.health = healed(m.health, m.maxHp ?? m.def.health, dt);
  if (out && Math.random() < dt * 20) parts.add([b.x + (Math.random() - 0.5) * 0.8, b.y + 0.8 + Math.random() * 1.6, b.z + (Math.random() - 0.5) * 0.8], [0, 0.9, 0], STEAM, 0.16, 1.1, -0.3);
  if (!out && Math.random() < dt * 8) parts.add([b.x + (Math.random() - 0.5) * 1.2, b.y + 1.9 + Math.random() * 0.5, b.z + (Math.random() - 0.5) * 0.6], [0, 0.8, 0], EMBER, 0.1, 0.9, -0.4); // fire trails from the shoulders

  /** Command. Ends the step: steers (heading, speed; lava is faster) and moves, wading at its depth in lava and falling on land. */
  const move = (yaw, speed, face = true) => {
    steer(a, yaw, speed * (wading ? ELEM.lavaGain : 1), {fly: wading, face: face && speed > 0});
    if (wading) { hover(a, S.climbT > 0 ? S.surface + ELEM.climb : wadeY(S.surface, S.floor), {gain: 2, max: 3}); return drive(a, {gravity: 0, drag: 0.5, jump: 0}); }
    return drive(a);
  };

  if (out) { a.face(a.toP); return move(0, 0, false); } // put out: it stands still
  const fromHome = Math.hypot(b.x - m.home[0], b.z - m.home[1]);
  S.homing = homeward(fromHome, S.homing);

  if (m.state === "cast") {
    a.face(a.toP);
    if (m.timer <= 0) {
      const at = [b.x - Math.sin(m.yaw) * 0.5, b.y + ELEM.handsUp, b.z - Math.cos(m.yaw) * 0.5];
      shootAtPlayer(a, {from: at, speed: ELEM.fireSpeed, damage: ELEM.fireDamage * power(m), look: "fireball", gravity: 0});
      say(a, "ug_elem_fireball"); S.cool = ELEM.castEvery; go(m, "idle", 0.4);
    }
    return move(0, 0, false);
  }
  if (m.state === "stomp") {
    a.face(a.toP);
    if (m.timer <= 0) { go(m, "ring", ELEM.ringTime); S.ringT = 0; S.struck = false; S.ringY = b.y + (wading ? ELEM.wade : 0.1); say(a, "ug_elem_stomp"); }
    return move(0, 0, false);
  }
  if (m.state === "ring") {
    S.ringT += dt;
    const r = ringAt(S.ringT), n = Math.ceil(r * 5);
    for (let i = 0; i < n; i++) { const t = (i + Math.random()) / n * Math.PI * 2; parts.add([b.x + Math.cos(t) * r, S.ringY, b.z + Math.sin(t) * r], [Math.cos(t) * 0.6, 1.4, Math.sin(t) * 0.6], EMBER, 0.14, 0.5, 3); }
    if (!S.struck && !p.dead && Math.abs(p.y - b.y) < 3 && stompHits({dist: a.dist, ring: r, airborne: !grounded(w, p)})) { S.struck = true; hurtPlayer(a, ELEM.stompDamage * power(m), ELEM.stompKnock, "fire_elemental"); }
    if (m.timer <= 0) { go(m, "idle", 0.5); S.stompCool = ELEM.stompEvery; }
    return move(0, 0, false);
  }

  const hunting = !p.dead && a.dist < (S.hunting ? ELEM.lose : ELEM.sight) && Math.abs(p.y - b.y) < ELEM.reachY;
  S.hunting = hunting;
  if (hunting) {
    a.face(a.toP);
    if (S.cool <= 0 && a.dist > ELEM.castMin && a.dist < ELEM.castMax && sees(a, [b.x, b.y + ELEM.handsUp, b.z])) { go(m, "cast", ELEM.castTell); warn(m, ELEM.castTell); say(a, "ug_elem_cast"); return move(0, 0, false); }
    if (S.stompCool <= 0 && a.dist < ELEM.stompReach && Math.abs(p.y - b.y) < 2.5) { go(m, "stomp", ELEM.stompTell); warn(m, ELEM.stompTell); say(a, "ug_elem_cast"); return move(0, 0, false); }
    if (S.homing) return move(heading(m.home[0] - b.x, m.home[1] - b.z), ELEM.chase);
    return move(a.toP, a.dist > ELEM.stompReach * 0.8 ? ELEM.chase : 0, false);
  }
  if (S.homing) { go(m, "walk", 1); return move(heading(m.home[0] - b.x, m.home[1] - b.z), ELEM.walk); }
  if (m.timer <= 0) { // prowls: walks a while in a random heading round home, then stands
    if (m.state === "walk") go(m, "idle", 1 + Math.random() * 2);
    else { go(m, "walk", 2 + Math.random() * ELEM.turn); m.dir = fromHome > ELEM.roam ? heading(m.home[0] - b.x, m.home[1] - b.z) : Math.random() * Math.PI * 2; }
  }
  a.idleSound(6);
  return move(m.dir, m.state === "walk" ? ELEM.walk : 0);
}

/* ---------- the model ---------- */

const fire_elemental = entry("fire_elemental", {
  def: {name: "Fire Elemental", note: "Rises from lava. Water puts it out briefly. Hit it then.", size: [0.95, 2.3], health: ELEM.health, speed: 2.2, hostile: true, danger: 4, cap: 2, fireproof: true, lit: true,
    weight: 0.3, leash: ELEM.leash, blood: [1, 0.5, 0.15],
    drops: [["slag_chunk", 1, 3, 0.9], ["sunstone", 1, 1, 0.35], ["glow_dust", 1, 2, 0.6]], // glow_dust is the ember dust: the only dust of fire there is
    snd: {idle: "ug_elem_crackle", hurt: "bst_hurt_big", die: "bst_die_big"}},
  model: () => [
    blk("pelvis", "root", [0.7, 0.4, 0.45], [0, 1.0, 0], SLAG),
    blk("chest", "pelvis", [0.96, 0.85, 0.56], [0, 0.65, 0], SLAG),
    deco("belt", "pelvis", [0.76, 0.12, 0.5], [0, 0.2, 0], PLATE),
    blk("heart", "chest", [0.36, 0.36, 0.1], [0, 0.05, -0.3], CORE, {glow: true}),
    deco("crackA", "chest", [0.07, 0.7, 0.6], [0.3, 0, 0], CRACK, {glow: true}),
    deco("crackB", "chest", [0.07, 0.5, 0.6], [-0.22, -0.1, 0], CRACK, {glow: true}),
    blk("head", "chest", [0.5, 0.46, 0.48], [0, 0.68, -0.02], SLAG),
    ...pair("brow", "head", [0.18, 0.08, 0.06], [0.13, 0.08, -0.25], PLATE),
    ...pair("eyeGlow", "head", [0.14, 0.08, 0.06], [0.13, 0.0, -0.25], EYE, {glow: true}),
    deco("mouth", "head", [0.3, 0.06, 0.05], [0, -0.14, -0.25], CRACK, {glow: true}),
    ...pair("pauldron", "chest", [0.38, 0.28, 0.54], [0.67, 0.4, 0], PLATE),
    ...[-1, 1].flatMap(s => [
      stalk(`flame${s < 0 ? "L" : "R"}`, "chest", [0.22, 0.5, 0.22], [0.67 * s, 0.52, 0], FLAME, {glow: true}),
      stalk(`tip${s < 0 ? "L" : "R"}`, `flame${s < 0 ? "L" : "R"}`, [0.12, 0.34, 0.12], [0, 0.5, 0], CORE, {glow: true}),
    ]),
    limb("armL", "chest", [0.34, 1.1, 0.34], [-0.68, 0.3, 0], PLATE), limb("armR", "chest", [0.34, 1.1, 0.34], [0.68, 0.3, 0], PLATE),
    deco("fistL", "armL", [0.42, 0.4, 0.42], [0, -1.15, 0], CRACK, {glow: true}), deco("fistR", "armR", [0.42, 0.4, 0.42], [0, -1.15, 0], CRACK, {glow: true}),
    limb("legL", "root", [0.38, 1.0, 0.4], [-0.24, 1.0, 0], SLAG), limb("legR", "root", [0.38, 1.0, 0.4], [0.24, 1.0, 0], SLAG),
    deco("shinL", "legL", [0.06, 0.6, 0.42], [0.19, -0.5, 0], CRACK, {glow: true}), deco("shinR", "legR", [0.06, 0.6, 0.42], [-0.19, -0.5, 0], CRACK, {glow: true}),
  ],
  ai: elementalAi,
  hurt: (m, amount) => dousedDamage(amount, (m.bst?.douse ?? 0) > 0),
  /** Command. The body colour: hot slag, or dark grey when it is doused (called by enemies/index.js `enemyTint`). */
  tint: m => m.model.lit.color.multiply((m.bst?.douse ?? 0) > 0 ? TINT_OUT : TINT_HOT), // multiplied, so the red flash of a hit stays
  /** Command. A heavy walk; both arms rise in the wind-ups and drop in the stomp; the flames flicker; the glow goes out when it is doused and flares when it relights. */
  anim(m, {set, g, P}) {
    const s = Math.sin(m.phase * 1.1) * Math.min(0.6, m.speedNow * 0.3), out = (m.bst.douse ?? 0) > 0;
    const cast = m.state === "cast", stomp = m.state === "stomp", ring = m.state === "ring";
    set("legL", s); set("legR", -s);
    set("armL", out ? 0.1 : cast ? -2.7 : stomp ? -2.9 : ring ? 0.7 : -s * 0.5); set("armR", out ? 0.1 : cast ? -2.7 : stomp ? -2.9 : ring ? 0.7 : s * 0.5);
    set("head", out ? -0.55 : 0);
    g.rotation.x = out ? -0.18 : stomp ? 0.2 : ring ? -0.25 : 0;
    const k = m.tell > 0 ? 1 - m.tell / m.tellMax : 0; // 0 to 1 through a wind-up
    glowLevel(m, out ? GLOW_OUT : GLOW_REST + GLOW_CAST * k + (m.bst.relit ?? 0) / RELIGHT * GLOW_CAST);
    if (P.heart) P.heart.scale.setScalar(1 + Math.sin(m.age * (m.tell > 0 ? 14 : 4)) * 0.15 + k * 0.5);
    for (const side of ["L", "R"]) {
      const flame = P[`flame${side}`];
      if (!flame) continue;
      flame.visible = P[`tip${side}`].visible = !out;
      flame.rotation.z = (side === "L" ? 0.25 : -0.25) + Math.sin(m.age * 9 + (side === "L" ? 0 : 2)) * 0.12;
      flame.scale.set(1, 1 + Math.sin(m.age * 13 + (side === "L" ? 1 : 3)) * 0.25, 1);
    }
  },
});

export const ELEMENTAL_KINDS = {fire_elemental};
