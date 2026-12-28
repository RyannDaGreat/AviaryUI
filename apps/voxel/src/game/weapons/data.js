/**
 * The front-line arsenal: more guns and ammo on the military gun system (military/data.js: same fields, same firing code), attachments, weapon
 * levels and four armour sets. Pure data, no THREE and no game state, so the tests run in node. Original designs.
 *
 * The tables here are merged into military/data.js GUNS and AMMO only when the items register (weapons/items.js, last in items.js), so the
 * ids of older guns and ammo never move.
 */

/** New ammo kinds, same fields as military/data.js AMMO. */
export const WEAPON_AMMO = {
  rnd_antimat: {name: "Anti-Materiel Rounds", c1: "#7a7e88", dmg: 1, pierce: 3, tracer: [1, 0.8, 0.45], desc: "Huge rounds. Go through walls and several creatures.", per: 5},
  rnd_gel: {name: "Fuel Gel", c1: "#ff8a2a", dmg: 1, pierce: 1, fire: true, tracer: [1, 0.55, 0.12], desc: "Burning gel for the flamethrower. Lights what it hits.", per: 40},
  rnd_rail: {name: "Rail Slugs", c1: "#5ad0f0", dmg: 1, pierce: 10, tracer: [0.35, 0.9, 1], desc: "Metal slugs for the railgun. Go through almost anything.", per: 4},
  rnd_rocket_heavy: {name: "Heavy Rockets", c1: "#b8a24a", dmg: 1, pierce: 0, tracer: [1, 0.7, 0.3], desc: "A big rocket with a huge blast.", per: 1},
};

/**
 * New guns, same fields as military/data.js GUNS. `tier` (1 sidearm, 2 main gun, 3 heavy) orders the loot tables (loot.js).
 */
export const WEAPON_GUNS = {
  assault_rifle: {name: "Assault Rifle", ammo: ["rnd_rifle", "rnd_pierce", "rnd_fire"], dmg: 5, pellets: 1, spread: 1.1, cooldown: 0.095, mag: 30, reload: 2.1, kick: 1.5, side: 0.7, auto: true, range: 120, falloff: [45, 120, 0.6], bloom: 0.35, bloomMax: 3.5,
    pose: "gun_heavy", flash: 0.14, sfx: "mil_assault", c1: "#4a5240", c2: "#7a7e88", tier: 2, desc: "Steady all-round automatic rifle. Thirty rounds."},
  battle_rifle: {name: "Battle Rifle", ammo: ["rnd_rifle", "rnd_pierce", "rnd_fire"], dmg: 15, pellets: 1, spread: 0.3, cooldown: 0.24, mag: 15, reload: 2.3, kick: 4, side: 0.7, auto: false, range: 150, falloff: [70, 150, 0.7], bloom: 0.5,
    pose: "gun_heavy", flash: 0.17, sfx: "mil_battle", c1: "#5a4a30", c2: "#6a6e78", tier: 2, desc: "Slow, heavy hits. Hard to miss with at range."},
  marksman_rifle: {name: "Marksman Rifle", ammo: ["rnd_long", "rnd_pierce"], dmg: 26, pellets: 1, spread: 0.12, cooldown: 0.55, mag: 10, reload: 2.5, kick: 5.5, side: 0.5, auto: false, range: 220, falloff: [100, 220, 0.75], bloom: 0.2, zoom: 0.45,
    pose: "gun_heavy", flash: 0.16, sfx: "mil_marksman", c1: "#4a4a42", c2: "#9aa4b4", tier: 2, desc: "Scoped rifle. One shot at a time, ten in the magazine."},
  light_machine_gun: {name: "Light Machine Gun", ammo: ["rnd_rifle", "rnd_pierce", "rnd_fire"], dmg: 4.4, pellets: 1, spread: 2.3, cooldown: 0.07, mag: 120, reload: 5, kick: 1.3, side: 1, auto: true, range: 110, falloff: [35, 110, 0.5], bloom: 0.25, bloomMax: 7,
    pose: "gun_heavy", flash: 0.16, sfx: "mil_lmg", c1: "#3a4238", c2: "#8a8e98", tier: 3, desc: "A belt of rounds. Slow to reload, hard to stop."},
  combat_shotgun: {name: "Combat Shotgun", ammo: ["rnd_shell", "rnd_slug"], dmg: 3, pellets: 8, spread: 3.8, cooldown: 0.42, mag: 8, reload: 0.5, shell: true, kick: 6, side: 1.2, auto: false, range: 38, falloff: [6, 26, 0.2], bloom: 0.4,
    pose: "gun_long", flash: 0.2, sfx: "mil_autoshot", c1: "#3a3e46", c2: "#7a7e88", tier: 2, desc: "Fast semi-automatic shotgun. Eight shells."},
  double_barrel: {name: "Double Barrel", ammo: ["rnd_shell", "rnd_slug"], dmg: 3.6, pellets: 12, spread: 5.5, cooldown: 0.25, mag: 2, reload: 0.85, shell: true, kick: 9, side: 1.5, auto: false, range: 32, falloff: [4, 20, 0.15], bloom: 0.5,
    pose: "gun_long", flash: 0.24, sfx: "mil_double", c1: "#7a5a3a", c2: "#9aa0a8", tier: 1, desc: "Two barrels, twelve pellets each. Awful at range."},
  suppressed_pistol: {name: "Suppressed Pistol", ammo: ["rnd_light", "rnd_fire", "rnd_pierce"], dmg: 4.4, pellets: 1, spread: 0.7, cooldown: 0.17, mag: 15, reload: 1.4, kick: 1.4, side: 0.3, auto: false, range: 70, falloff: [25, 70, 0.55], bloom: 0.4,
    pose: "gun_hand", flash: 0.03, sfx: "mil_hush", c1: "#3a3d46", c2: "#6a6e78", tier: 1, desc: "A pistol with a silencer. Quiet, no bright flash."},
  suppressed_smg: {name: "Suppressed SMG", ammo: ["rnd_light", "rnd_fire", "rnd_pierce"], dmg: 3, pellets: 1, spread: 1.6, cooldown: 0.07, mag: 32, reload: 1.9, kick: 0.9, side: 0.5, auto: true, range: 55, falloff: [14, 55, 0.4], bloom: 0.25, bloomMax: 3,
    pose: "gun_smg", flash: 0.03, sfx: "mil_hushsmg", c1: "#32363e", c2: "#5a5e68", tier: 2, desc: "Silenced and fast. For quiet work."},
  machine_pistol: {name: "Machine Pistol", ammo: ["rnd_light", "rnd_fire"], dmg: 2.6, pellets: 1, spread: 3.2, cooldown: 0.05, mag: 24, reload: 1.5, kick: 1.2, side: 1.1, auto: true, range: 45, falloff: [10, 45, 0.35], bloom: 0.3, bloomMax: 5,
    pose: "gun_hand", flash: 0.1, sfx: "mil_snapper", c1: "#4a4e58", c2: "#8a8e98", tier: 1, desc: "A pistol that sprays. Wild and fast."},
  magnum_pistol: {name: "Magnum Pistol", ammo: ["rnd_heavy", "rnd_fire"], dmg: 19, pellets: 1, spread: 0.35, cooldown: 0.5, mag: 7, reload: 2.1, kick: 6.5, side: 1, auto: false, range: 100, falloff: [45, 100, 0.6], bloom: 0.8,
    pose: "gun_hand", flash: 0.18, sfx: "mil_magnum", c1: "#6a6e78", c2: "#c4c8cc", tier: 2, desc: "A big pistol. Seven loud shots."},
  anti_materiel_rifle: {name: "Anti-Materiel Rifle", ammo: ["rnd_antimat", "rnd_pierce"], dmg: 60, pellets: 1, spread: 0.03, cooldown: 1.6, mag: 5, reload: 3.4, kick: 12, side: 0.6, auto: false, range: 300, falloff: [150, 300, 0.85], bloom: 0, zoom: 0.16,
    pose: "gun_heavy", flash: 0.28, sfx: "mil_antimat", c1: "#4a5a4a", c2: "#8a94a4", tier: 3, desc: "Huge sniper rifle. Goes through walls. Hold right click to scope."},
  flamethrower: {name: "Flamethrower", ammo: ["rnd_gel"], dmg: 1.6, pellets: 1, spread: 4.5, cooldown: 0.06, mag: 100, reload: 3, kick: 0.3, side: 0.4, auto: true, range: 13, falloff: [4, 13, 0.3], bloom: 0.1, bloomMax: 2,
    pose: "gun_heavy", flash: 0.22, sfx: "mil_flame", c1: "#b8463a", c2: "#c4c8cc", tier: 3, desc: "A stream of burning gel. Short range. Sets things alight."},
  railgun: {name: "Railgun", ammo: ["rnd_rail"], dmg: 55, pellets: 1, spread: 0.02, cooldown: 1.8, mag: 4, reload: 3, kick: 7, side: 0.2, auto: false, range: 320, falloff: [200, 320, 0.9], bloom: 0, zoom: 0.5,
    pose: "gun_heavy", flash: 0.25, sfx: "mil_rail", c1: "#3a8aa8", c2: "#d4eaf4", tier: 3, desc: "A slug through anything in a line. Slow to fire."},
  grenade_machine_gun: {name: "Grenade Machine Gun", ammo: ["rnd_grenade"], dmg: 10, pellets: 1, spread: 1.4, cooldown: 0.4, mag: 6, reload: 3.5, kick: 3.5, side: 0.8, auto: true, range: 80,
    proj: {speed: 30, gravity: 15, kind: "grenade", fuse: 1.8, blast: 2.2, bounce: 0.4}, pose: "gun_tube", flash: 0.16, sfx: "mil_grenadier", c1: "#3a4a38", c2: "#8a8e98", tier: 3, desc: "Fires grenades one after another. Six in the drum."},
  repeater_rockets: {name: "Rocket Repeater", ammo: ["rnd_rocket"], dmg: 14, pellets: 1, spread: 1.2, cooldown: 0.55, mag: 4, reload: 3.8, kick: 4, side: 0.8, auto: false, range: 150,
    proj: {speed: 36, gravity: 1.5, kind: "rocket", blast: 2.8, light: 8}, pose: "gun_tube", flash: 0.14, sfx: "mil_volley", c1: "#4a5a3a", c2: "#d4d8dc", tier: 3, desc: "Four rockets in a row. Smaller blast than the tube."},
  bunker_buster: {name: "Bunker Buster", ammo: ["rnd_rocket_heavy"], dmg: 40, pellets: 1, spread: 0.5, cooldown: 2.6, mag: 1, reload: 3.4, kick: 10, side: 0.5, auto: false, range: 160,
    proj: {speed: 30, gravity: 2.5, kind: "rocket", blast: 6.5, light: 11}, pose: "gun_tube", flash: 0.2, sfx: "mil_buster", c1: "#6a6a3a", c2: "#c8ccd4", tier: 3, desc: "One huge rocket. Flattens walls and bunkers."},
};

/**
 * Attachments: an item in the pack that a gun uses once it has reached the attachment's `level` (progress.js). `slot` is scope, muzzle or mag.
 * scope narrows the view while aiming (`zoom` is the field-of-view multiplier, used when smaller than the gun's own); muzzle (the suppressor)
 * makes the shot quiet with no flash; mag adds `magShare` of the magazine size.
 */
export const ATTACHMENTS = {
  scope_x4: {name: "Scope", slot: "scope", level: 3, zoom: 0.4, c1: "#3a3e48", desc: "Keep it packed. Guns of level 3 or more zoom in.", recipe: [[["iron_ingot", 2], ["lens", 1]], "bench"]},
  suppressor: {name: "Suppressor", slot: "muzzle", level: 5, c1: "#2a2e36", desc: "Keep it packed. Guns of level 5 or more shoot quietly.", recipe: [[["iron_ingot", 3], ["fiber", 2]], "bench"]},
  extended_mag: {name: "Extended Magazine", slot: "mag", level: 7, magShare: 0.5, c1: "#4a4e58", desc: "Keep it packed. Guns of level 7 or more hold more rounds.", recipe: [[["iron_ingot", 3], ["copper_ingot", 2]], "bench"]},
};

/**
 * Armour sets: key prefix, piece names (head, chest, legs, feet), points per slot, wear per piece, colours, recipe material and extra, and an
 * effect for the boots or the chest piece (armor/catalog.js effect fields).
 */
export const MILITARY_SETS = [
  {key: "field", names: ["Field Helmet", "Field Vest", "Field Trousers", "Field Boots"], points: [3, 7, 5, 3], wear: 360, c1: "#5a6a48", c2: "#3a4a30", mat: "iron_ingot", extra: ["hide", 2], station: "bench", blurbs: ["Hard olive helmet. The plain soldier kit.", "Plated vest for the line. Olive green.", "Padded trousers with knee plates.", "Laced boots. Good grip."]},
  {key: "assault", names: ["Assault Helmet", "Assault Plate", "Assault Leggings", "Assault Boots"], points: [4, 10, 7, 4], wear: 520, c1: "#3a3e46", c2: "#c8463a", mat: "slag_steel", extra: ["iron_ingot", 2], station: "forge", blurbs: ["Heavy helmet with a face guard.", "Thick plate in dark grey. The best bullet stopper.", "Plated leg guards. Heavy.", "Steel-toed boots."]},
  {key: "recon", names: ["Recon Cap", "Recon Jacket", "Recon Trousers", "Recon Boots"], points: [2, 5, 4, 2], wear: 300, c1: "#b8a070", c2: "#6a5a3a", mat: "hide", extra: ["fiber", 3], station: "bench", effects: {feet: {speed: 0.2}}, blurbs: ["Sand cap with a wide brim.", "Light jacket. Quiet and quick.", "Loose tan trousers.", "Light boots. Run twenty percent faster."]},
  {key: "sapper", names: ["Sapper Visor", "Sapper Suit", "Sapper Leggings", "Sapper Boots"], points: [3, 8, 6, 3], wear: 460, c1: "#c88a2a", c2: "#3a3a3e", mat: "slag_steel", extra: ["copper_ingot", 2], station: "forge", effects: {chest: {heat: 0.7}}, blurbs: ["Visor against flash and sparks.", "Bomb suit. Takes most of the blast and burn.", "Orange padded leggings.", "Blast boots."]},
];

/** The second batch of guns (registered after the first so item ids of the first stay put): same fields as WEAPON_GUNS. */
export const MORE_GUNS = {
  carbine: {name: "Carbine", ammo: ["rnd_rifle", "rnd_pierce", "rnd_fire"], dmg: 4.2, pellets: 1, spread: 1.4, cooldown: 0.085, mag: 25, reload: 1.8, kick: 1.2, side: 0.7, auto: true, range: 90, falloff: [30, 90, 0.5], bloom: 0.3, bloomMax: 3,
    pose: "gun_smg", flash: 0.12, sfx: "mil_carbine", c1: "#6a5a3a", c2: "#8a8e98", tier: 1, desc: "Short, light automatic rifle. Handles well."},
  sawed_off: {name: "Sawed-Off Shotgun", ammo: ["rnd_shell", "rnd_slug"], dmg: 3.8, pellets: 14, spread: 8, cooldown: 0.2, mag: 2, reload: 0.7, shell: true, kick: 11, side: 2, auto: false, range: 22, falloff: [3, 14, 0.1], bloom: 0.6,
    pose: "gun_hand", flash: 0.26, sfx: "mil_sawed", c1: "#7a5a3a", c2: "#8a8e98", tier: 1, desc: "Two short barrels. Ruins whatever is right in front of you."},
  suppressed_sniper: {name: "Suppressed Sniper", ammo: ["rnd_long", "rnd_pierce"], dmg: 30, pellets: 1, spread: 0.06, cooldown: 1.1, mag: 6, reload: 2.8, kick: 4, side: 0.3, auto: false, range: 200, falloff: [90, 200, 0.75], bloom: 0, zoom: 0.25,
    pose: "gun_heavy", flash: 0.03, sfx: "mil_hushlong", c1: "#2e3a32", c2: "#6a6e78", tier: 3, desc: "A silenced sniper rifle. One quiet shot from far away."},
  squad_automatic: {name: "Squad Automatic", ammo: ["rnd_rifle", "rnd_pierce", "rnd_fire"], dmg: 5.2, pellets: 1, spread: 1.8, cooldown: 0.08, mag: 60, reload: 3.2, kick: 1.4, side: 0.9, auto: true, range: 115, falloff: [40, 115, 0.55], bloom: 0.25, bloomMax: 5,
    pose: "gun_heavy", flash: 0.15, sfx: "mil_lmg", c1: "#4a4a3a", c2: "#8a8e98", tier: 2, desc: "A sixty-round automatic. Between a rifle and a machine gun."},
  trench_gun: {name: "Trench Gun", ammo: ["rnd_shell", "rnd_slug"], dmg: 3.2, pellets: 10, spread: 4.4, cooldown: 0.75, mag: 7, reload: 0.5, shell: true, kick: 7.5, side: 1.3, auto: false, range: 36, falloff: [6, 24, 0.2], bloom: 0.5,
    pose: "gun_long", flash: 0.22, sfx: "mil_trench", c1: "#5a4630", c2: "#6a6e78", tier: 2, desc: "A heavy pump shotgun. Ten pellets a shot."},
};
