/**
 * What the gun code calls to make its sounds line up with its animations: the reload scripts (which part of a reload makes which sound,
 * at what share of the reload time), a player for them that can be cancelled, and the bullet impact sound of a block material.
 * Small on purpose: military/guns.js imports it, so it lives in the main chunk; the sounds themselves are in sfx/guns.js (effect library).
 *
 * Reload events (names agreed with the gun code; `game.emit` is not used, the gun code calls `playReload` when its reload starts):
 *   reload:start      the hand lets go / grabs the gun (cloth and grip)
 *   reload:magOut     magazine released and pulled          reload:magIn    magazine seated
 *   reload:slide      slide released (pistol)               reload:bolt     bolt or charging handle worked (rifle, buzz gun, hornet)
 *   reload:boltOpen   bolt pulled back before the magazine  reload:boltClose bolt pushed home after it
 *   reload:cylOpen    revolver cylinder swung out           reload:eject    empty cases fall out
 *   reload:cylClose   cylinder snapped shut                 reload:breakOpen / reload:breakClose  launcher breech
 *   reload:tubeIn     a round or rocket slides into the tube
 * The shares follow the reload keys of military/poses.js (magReload: the gun tips by 0.18, the hand is in from 0.34 to 0.58, it comes up by
 * 0.74 with a slap at 0.84; tubeReload: the end drops by 0.2, the round is in by 0.5, levelled by 0.78). Shell guns load shell by shell in
 * guns.js (`mil_shell_in` per shell, `mil_pump` at the end), so they have no script here.
 */

/** Reload scripts by the gun's shot sound (`GUNS[..].sfx`): [share of the reload time, event]. `empty` adds the events marked "empty". */
export const RELOAD_SCRIPTS = {
  mil_pistol: [[0, "reload:start"], [0.13, "reload:magOut"], [0.64, "reload:magIn"], [0.84, "reload:slide", "empty"]],
  mil_smg: [[0, "reload:start"], [0.14, "reload:magOut"], [0.62, "reload:magIn"], [0.84, "reload:bolt", "empty"]],
  mil_hornet: [[0, "reload:start"], [0.12, "reload:boltOpen"], [0.2, "reload:magOut"], [0.62, "reload:magIn"], [0.84, "reload:bolt"]],
  mil_rifle: [[0, "reload:start"], [0.08, "reload:boltOpen"], [0.2, "reload:magOut"], [0.6, "reload:magIn"], [0.84, "reload:boltClose"]],
  mil_sniper: [[0, "reload:start"], [0.08, "reload:boltOpen"], [0.2, "reload:magOut"], [0.6, "reload:magIn"], [0.84, "reload:boltClose"]],
  mil_revolver: [[0, "reload:start"], [0.1, "reload:cylOpen"], [0.2, "reload:eject"], [0.6, "reload:magIn"], [0.84, "reload:cylClose"]],
  mil_flare: [[0, "reload:start"], [0.15, "reload:breakOpen"], [0.5, "reload:tubeIn"], [0.8, "reload:breakClose"]],
  mil_thump: [[0, "reload:start"], [0.15, "reload:breakOpen"], [0.28, "reload:eject"], [0.5, "reload:tubeIn"], [0.8, "reload:breakClose"]],
  mil_rocket: [[0, "reload:start"], [0.2, "reload:breakOpen"], [0.5, "reload:tubeIn"], [0.78, "reload:breakClose"]],
};

/** Sound of each event, by gun family (sfx/guns.js registers these names). */
export const FAMILY = {mil_pistol: "pistol", mil_smg: "smg", mil_hornet: "heavy", mil_rifle: "rifle", mil_sniper: "rifle", mil_revolver: "revolver", mil_flare: "flare", mil_thump: "launcher", mil_rocket: "rocket"};
const EVENT_SOUND = {
  "reload:start": () => "rl_grab",
  "reload:magOut": f => (f === "revolver" ? "rl_speedloader" : f === "heavy" ? "rl_box_out" : f === "rifle" || f === "smg" ? "rl_mag_out_rifle" : "rl_mag_out"),
  "reload:magIn": f => (f === "revolver" ? "rl_speedloader" : f === "heavy" ? "rl_box_in" : f === "rifle" || f === "smg" ? "rl_mag_in_rifle" : "rl_mag_in"),
  "reload:slide": () => "rl_slide",
  "reload:bolt": f => (f === "heavy" ? "rl_charge_heavy" : "rl_charge"),
  "reload:boltOpen": f => (f === "heavy" ? "rl_cover_open" : "rl_bolt_open"),
  "reload:boltClose": () => "rl_bolt_close",
  "reload:cylOpen": () => "rl_cyl_open",
  "reload:eject": f => (f === "revolver" ? "rl_eject" : "rl_shell_out"),
  "reload:cylClose": () => "rl_cyl_close",
  "reload:breakOpen": () => "rl_break_open",
  "reload:breakClose": () => "rl_break_close",
  "reload:tubeIn": f => (f === "rocket" ? "rl_rocket_in" : "rl_round_in"),
};

/**
 * Pure function. The timed sounds of one reload.
 *
 * @param {string} gunSfx - the gun's shot sound (`GUNS[..].sfx`)
 * @param {number} total - reload time in seconds
 * @param {boolean} empty - the magazine was empty (the slide or bolt is locked back and must be released)
 * @returns {{at: number, event: string, sound: string}[]} empty for a gun without a script
 * @example reloadCues("mil_pistol", 1.3, true).map(c => c.sound) // ["rl_grab", "rl_mag_out", "rl_mag_in", "rl_slide"]
 * @example reloadCues("mil_pistol", 1.3, false)[2] // {at: 0.832, event: "reload:magIn", sound: "rl_mag_in"}
 */
export function reloadCues(gunSfx, total, empty) {
  const family = FAMILY[gunSfx];
  return (RELOAD_SCRIPTS[gunSfx] ?? [])
    .filter(([, , when]) => when !== "empty" || empty)
    .map(([share, event]) => ({at: Math.round(share * total * 1000) / 1000, event, sound: EVENT_SOUND[event](family)}));
}

/**
 * Command. Schedules the sounds of a reload on the audio clock (non-positional: the player's own hands). Returns a handle for `stopReload`.
 *
 * @param {{play: Function}} audio - game.audio
 * @param {string} gunSfx
 * @param {number} total - seconds
 * @param {boolean} empty
 * @returns {object[]} the voices (some undefined when audio is not running)
 */
export function playReload(audio, gunSfx, total, empty) {
  return reloadCues(gunSfx, total, empty).map(c => audio.play(c.sound, {delay: c.at}));
}

/**
 * Command. Silences the parts of a reload that have not played yet (the gun was put away or the trigger cut a reload short).
 *
 * @param {{stopVoice: Function}} audio
 * @param {object[]|null} handle - from playReload
 */
export function stopReload(audio, handle) {
  for (const voice of handle ?? []) if (voice) audio.stopVoice(voice);
}

/** Impact sound of a bullet by block sound material (`soundOf(id)`); materials not listed use stone. */
const IMPACT = {
  wood: "impact_wood", metal: "impact_metal", glass: "impact_glass", crystal: "impact_glass", ice: "impact_glass", dirt: "impact_dirt", grass: "impact_dirt",
  mud: "impact_dirt", sand: "impact_sand", gravel: "impact_sand", snow: "impact_sand", leaves: "impact_leaves", cloth: "impact_leaves", mushroom: "impact_leaves",
  liquid: "impact_water", water: "impact_water", lava: "impact_water",
};

/**
 * Pure function. The bullet impact sound of a block material.
 *
 * @param {string} material - block sound ("stone", "wood", ...)
 * @returns {string}
 * @example impactSound("wood") // "impact_wood"
 * @example impactSound("brick") // "impact_stone"
 */
export function impactSound(material) { return IMPACT[material] ?? "impact_stone"; }
