/**
 * Layered gun sounds. Every shot is built from parts, the way film and game sound builds guns:
 *   core     a recorded shot (the crack and the body), a random take with a small random pitch
 *   thump    a synthesized low sine drop under it: the weight a recording made at a distance or with a small microphone loses
 *   mech     the action cycling (slide, bolt carrier), only near the gun
 *   tail     a recorded outdoor tail (the shot rolling away over open land), as loud as the place is open to the sky
 *   room     indoors and in caves the send to the dynamic room reverb goes up instead (sound/space.js does the room)
 *   slapback the core repeated, darker, at the delay of each wall or cliff far enough to echo (sound/echoes.js)
 *   distance a shot far away loses its crack and gets a recorded distant boom; it arrives late by the speed of sound (audio.js `range`)
 *   casing   the empty case landing on the floor under the player a moment later, by floor material
 *   debris   (explosions) stones and dirt raining down after the blast
 * Reload parts, dry fire, bullet impacts by material and ricochets are recordings too. The recordings are layers of the "weapon" group
 * (`samples/layers.js`), decoded the first time a gun is held or fired, and of the "blast" group (explosions), decoded at the first
 * explosion; until then the synthesized sound of the same name plays.
 */
import {groupOfLayer, playLayer, sampleOf, waitFor} from "./samples.js";
import {smoothstep} from "../sound/analysis.js";

/** Blocks at which a shot starts to lose its crack, and where only the distant boom is left. */
const FAR_NEAR = 30, FAR_FULL = 140;
/** Sky exposure (0..1) under which a place is indoors (no outdoor tail, full room send) and above which it is open. */
const ROOFED = 0.1, OPEN = 0.5;
/** Low-pass corner of slapback echoes (walls and air return the low part of a shot). */
const ECHO_LP = 2400;
/** Case floor groups: corner of the low-pass and level of a case landing on each kind of floor. */
const CASE_FLOOR = {hard: {lp: 0, g: 1}, wood: {lp: 4500, g: 0.8}, soft: {lp: 1400, g: 0.35}};
const HARD = new Set(["stone", "metal", "glass", "crystal", "bone", "brick", "ice", "clay"]);
const SOFT = new Set(["dirt", "grass", "sand", "snow", "mud", "leaves", "cloth", "mushroom", "gravel"]);
/** The open field: acoustics when the soundscape has not described the place yet. */
const OPEN_FIELD = {sky: 1, rt60: 0.4, echoes: [], floor: "grass"};
/** Seconds the weapon group's level stays loud enough for the ambience to duck (audio.js `duck` uses the play level). */
const GUN_DUCK = 0.5, BIG_DUCK = 0.8, BLAST_DUCK = 1;

/**
 * Shot designs. g: core level; thump: [Hz, decay s, level]; mech: layer, at (s), level; tail: layer and level outdoors; room: extra reverb
 * send indoors (1 = double); slap: echo level; casing: layer, at (s), share of shots that drop one audibly (autos rain cases); range: blocks.
 */
export const SHOTS = {
  mil_pistol: {core: "gun_pistol", g: 1, thump: [72, 0.09, 0.4], mech: ["mech_pistol", 0.03, 0.45], tail: ["tail_small", 0.6], room: 1.2, slap: 0.8, casing: ["casing_brass", 0.42, 1], range: 220, distant: "dist_small"},
  mil_revolver: {core: "gun_revolver", g: 1, thump: [58, 0.14, 0.55], mech: ["mech_hammer", 0.02, 0.3], tail: ["tail_small", 0.75], room: 1.4, slap: 0.9, range: 260, distant: "dist_small"},
  mil_shotgun: {core: "gun_shotgun", g: 1.25, thump: [46, 0.34, 1], tail: ["tail_large", 1], room: 1.8, slap: 1.3, casing: ["casing_shell", 0.62, 1], range: 320, distant: "dist_large"},
  mil_rifle: {core: "gun_rifle", g: 1, thump: [60, 0.12, 0.5], mech: ["mech_pistol", 0.04, 0.4], tail: ["tail_large", 0.8], room: 1.4, slap: 1, casing: ["casing_brass", 0.5, 1], range: 400, distant: "dist_large"},
  mil_sniper: {core: "gun_sniper", g: 1, thump: [46, 0.2, 0.65], tail: ["tail_large", 1], room: 1.6, slap: 1.1, range: 520, distant: "dist_large"},
  mil_smg: {core: "gun_smg", g: 1, thump: [80, 0.06, 0.3], tail: ["tail_small", 0.45], room: 1, slap: 0.6, casing: ["casing_brass", 0.4, 0.35], range: 220, distant: "dist_small", choke: true},
  mil_hornet: {core: "gun_hornet", g: 1, thump: [70, 0.05, 0.28], tail: ["tail_small", 0.4], room: 1, slap: 0.5, casing: ["casing_brass", 0.45, 0.25], range: 300, distant: "dist_small", choke: true},
  mil_flare: {core: "gun_flare", g: 1, thump: [90, 0.08, 0.3], tail: ["tail_small", 0.35], room: 0.8, slap: 0.4, range: 160, distant: "dist_small"},
  mil_thump: {core: "gun_launcher", g: 1, thump: [64, 0.12, 0.55], room: 0.8, slap: 0.5, range: 180, distant: "dist_small"},
  mil_rocket: {core: "gun_rocket", g: 1, thump: [50, 0.2, 0.6], tail: ["tail_large", 0.6], room: 1.2, slap: 0.8, range: 320, distant: "dist_large"},
  tank_fire: {core: "gun_cannon", g: 1, thump: [38, 0.35, 0.8], tail: ["tail_boom", 1], room: 1.6, slap: 1.2, range: 600, distant: "dist_large", duck: BIG_DUCK},
  gun_cannon: {core: "gun_cannon", g: 0.8, thump: [44, 0.28, 0.65], tail: ["tail_boom", 0.7], room: 1.4, slap: 1, range: 400, distant: "dist_large"},
  gun_pebble: {core: "gun_air", g: 1, thump: [110, 0.05, 0.2], room: 0.5, slap: 0.3, range: 90},
  ars_seeker: {core: "gun_rocket", g: 0.7, thump: [60, 0.15, 0.4], tail: ["tail_large", 0.4], room: 1, slap: 0.6, range: 260, distant: "dist_large"},
  ars_mortar: {core: "gun_launcher", g: 1, thump: [50, 0.2, 0.7], room: 0.9, slap: 0.6, range: 220, distant: "dist_small"},
  gun_bolt: {core: "gun_crossbow", g: 1, thump: [95, 0.06, 0.25], room: 0.5, slap: 0.3, range: 90},
};

/** Explosions (combat.js explodeAt: radius 3 and up is "explosion"), the same parts as a shot plus debris: [layer, at s, level]. */
export const BLASTS = {
  explosion: {core: "blast_big", g: 1, thump: [40, 0.5, 0.9], debris: ["debris", 0.25, 0.8], tail: ["blast_tail", 0.9], room: 1.6, slap: 1.2, range: 700, distant: "blast_far", duck: BLAST_DUCK},
  ars_bomblet: {core: "blast_small", g: 0.55, thump: [70, 0.15, 0.4], debris: ["debris", 0.1, 0.25], tail: ["blast_tail", 0.25], room: 1, slap: 0.6, range: 260, distant: "blast_far", duck: GUN_DUCK},
  explosion_small: {core: "blast_small", g: 1, thump: [55, 0.3, 0.7], debris: ["debris", 0.15, 0.45], tail: ["blast_tail", 0.5], room: 1.3, slap: 1, range: 400, distant: "blast_far", duck: BIG_DUCK},
};

/** Recorded parts that are sounds by themselves: name -> [layer, level, wet]. The synthesized sound of the name stays as the fallback. */
export const PARTS = {
  gun_empty: ["dry_click", 1, 0.05], mil_cock: ["mech_hammer", 1, 0.05], mil_mag_out: ["rl_mag_out", 1, 0.05], mil_mag_in: ["rl_mag_in", 1, 0.05],
  mil_pump: ["rl_pump", 1, 0.08], mil_bolt: ["rl_bolt_cycle", 1, 0.08], mil_shell_in: ["rl_shell_in", 1, 0.05],
  rl_grab: ["rl_grab", 1, 0], rl_mag_out: ["rl_mag_out", 1, 0.05], rl_mag_in: ["rl_mag_in", 1, 0.05], rl_mag_out_rifle: ["rl_mag_out_rifle", 1, 0.05],
  rl_mag_in_rifle: ["rl_mag_in_rifle", 1, 0.05], rl_box_out: ["rl_mag_out_rifle", 1, 0.05], rl_box_in: ["rl_box_in", 1, 0.05], rl_slide: ["rl_slide", 1, 0.05],
  rl_charge: ["rl_charge", 1, 0.05], rl_charge_heavy: ["rl_charge_heavy", 1, 0.06], rl_bolt_open: ["rl_bolt_open", 1, 0.05], rl_bolt_close: ["rl_bolt_close", 1, 0.05],
  rl_cover_open: ["rl_cover_open", 1, 0.05], rl_cyl_open: ["rl_cyl_open", 1, 0.05], rl_cyl_close: ["rl_cyl_close", 1, 0.05], rl_eject: ["rl_eject", 1, 0.05],
  rl_speedloader: ["rl_speedloader", 1, 0.05], rl_shell_out: ["rl_shell_out", 1, 0.05], rl_break_open: ["rl_break_open", 1, 0.05], rl_break_close: ["rl_break_close", 1, 0.05],
  rl_round_in: ["rl_round_in", 1, 0.05], rl_rocket_in: ["rl_rocket_in", 1, 0.05],
  impact_stone: ["imp_stone", 1, 0.15], impact_wood: ["imp_wood", 1, 0.15], impact_metal: ["imp_metal", 1, 0.15], mil_metal_hit: ["imp_metal", 1, 0.15],
  impact_glass: ["imp_glass", 1, 0.15], impact_dirt: ["imp_dirt", 1, 0.12], impact_sand: ["imp_dirt", 0.8, 0.1], impact_leaves: ["imp_dirt", 0.6, 0.08],
  impact_water: ["imp_water", 1, 0.1], impact_flesh: ["imp_flesh", 1, 0.08], mil_ricochet: ["ricochet", 1, 0.2], bullet_whiz: ["whiz", 1, 0.1],
};
/** New names with no synthesized version: the sound they borrow until the weapon recordings are decoded. */
const BORROW = {rl_grab: "equip", rl_mag_out_rifle: "mil_mag_out", rl_mag_in_rifle: "mil_mag_in", rl_box_out: "mil_mag_out", rl_box_in: "mil_mag_in", rl_slide: "mil_cock",
  rl_charge: "mil_bolt", rl_charge_heavy: "mil_bolt", rl_bolt_open: "mil_bolt", rl_bolt_close: "mil_bolt", rl_cover_open: "mil_cock", rl_cyl_open: "mil_cock",
  rl_cyl_close: "mil_cock", rl_eject: "mil_shell_in", rl_speedloader: "mil_mag_in", rl_shell_out: "mil_shell_in", rl_break_open: "mil_cock", rl_break_close: "mil_mag_in",
  rl_round_in: "mil_shell_in", rl_rocket_in: "mil_mag_in", rl_mag_out: "mil_mag_out", rl_mag_in: "mil_mag_in", impact_wood: "impact_stone", impact_metal: "mil_metal_hit",
  impact_glass: "impact_stone", impact_dirt: "impact_stone", impact_sand: "impact_stone", impact_leaves: "impact_stone", impact_water: "splash", bullet_whiz: "mil_ricochet"};

/**
 * Pure function. Floor group of a block sound for a falling case.
 *
 * @param {string} floor - block sound under the player ("stone", "grass", "air", ...)
 * @returns {"hard"|"wood"|"soft"|null} null: no floor to land on (air, water)
 * @example caseFloor("metal") // "hard"
 * @example caseFloor("snow") // "soft"
 * @example caseFloor("liquid") // null
 */
export function caseFloor(floor) {
  if (floor === "wood") return "wood";
  if (HARD.has(floor)) return "hard";
  if (SOFT.has(floor)) return "soft";
  return null;
}

/**
 * Pure function. How open a place is for the tail of a shot: 0 indoors, 1 under open sky.
 *
 * @example outdoorShare(0.05) // 0
 * @example outdoorShare(0.9) // 1
 */
export const outdoorShare = sky => smoothstep(ROOFED, OPEN, sky);

/**
 * Command. Plays one layered shot into the voice (see the file comment for the parts).
 *
 * @param {object} v - the voice (audio.js play): dist, acoustics, chokeOut, send, keep
 * @param {object} d - a SHOTS design
 * @param {{tone: Function}} P - synthesis voices
 */
export function playShot(v, d, {tone}) {
  const A = v.acoustics?.() ?? OPEN_FIELD, far = smoothstep(FAR_NEAR, FAR_FULL, v.dist), open = outdoorShare(A.sky), local = v.o.x === undefined;
  const body = v.chokeOut ?? v.out;
  const take = playLayer(v, d.core, {g: d.g * (1 - 0.85 * far), out: body});
  if (far > 0 && d.distant) playLayer(v, d.distant, {g: d.g * far, out: body});
  if (far < 1) tone(v, {f: d.thump[0], f1: d.thump[0] * 0.5, glide: d.thump[1], d: d.thump[1], g: d.thump[2] * (1 - far), to: body}); // the envelope ramps to its level exponentially: a level of 0 throws
  if (d.mech && v.dist < 4) playLayer(v, d.mech[0], {at: d.mech[1], g: d.mech[2], out: body});
  if (d.debris) playLayer(v, d.debris[0], {at: d.debris[1], g: d.debris[2] * (1 - far), out: body});
  if (d.tail && open > 0) playLayer(v, d.tail[0], {at: 0.012, g: d.tail[1] * open, out: body, lp: far > 0 ? 6000 - 4000 * far : 0});
  v.send = 1 + d.room * (1 - open);
  for (const e of A.echoes) playLayer(v, d.core, {at: e.delay, g: d.g * e.gain * d.slap * (0.4 + 0.6 * open), lp: ECHO_LP, take, out: body});
  const floor = caseFloor(A.floor);
  if (local && d.casing && floor && v.rand() < d.casing[2]) {
    const at = d.casing[1] + v.rand() * 0.12, f = CASE_FLOOR[floor];
    const t = playLayer(v, d.casing[0], {at, g: f.g, lp: f.lp, out: v.out});
    if (t >= 0) v.keep = Math.max(v.keep, v.t + at + sampleOf(d.casing[0]).at[t][1] / v.pitch * 1.1);
  }
}

/**
 * Command (starts decoding, marks the voice). Whether a layer's takes are decoded; when not, and the game is live (not an offline render),
 * starts decoding its group and marks the voice to wait for it (samples.js `waitFor`: audio.js makes the play again once it is decoded, so
 * the fallback the caller plays now is not heard).
 *
 * @param {object} v - the voice (audio.js play)
 * @param {string} key - layer name
 * @returns {boolean}
 */
export function layerReady(v, key) {
  if (sampleOf(key)) return true;
  waitFor(v, groupOfLayer(key));
  return false;
}

/**
 * Command. Registers the layered gun shots and explosions, the recorded parts and the reload names.
 *
 * @param {Function} sfx - `sfx(name, run, wet, trim, extra)` of the effect library group
 * @param {object} P - synthesis voices (tone, ...)
 * @param {object} table - audio.js SFX table (the synthesized fallbacks registered before)
 */
export function registerGunSfx(sfx, P, table) {
  const ready = layerReady;
  for (const [name, d] of [...Object.entries(SHOTS), ...Object.entries(BLASTS)]) {
    const old = table[name], fallback = old?.run ?? (() => {});
    sfx(name, v => (ready(v, d.core) ? playShot(v, d, P) : fallback(v)), old?.wet ?? 0.2, 1, {range: d.range, duck: d.duck ?? GUN_DUCK, ...(d.choke ? {choke: name} : {})});
  }
  for (const [name, [layer, g, wet]] of Object.entries(PARTS)) {
    const old = table[name] ?? table[BORROW[name]], fallback = old?.run ?? (() => {});
    const extra = name.startsWith("impact_") || name === "mil_metal_hit" ? {range: 120} : {};
    sfx(name, v => (ready(v, layer) ? playLayer(v, layer, {g}) : fallback(v)), wet, 1, extra);
  }
}
