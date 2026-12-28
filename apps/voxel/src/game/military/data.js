/**
 * Guns, ammo and the maths of firing them: plain data tables and pure helpers (no THREE, no game state), so the tests run in node.
 *
 * A gun is hitscan (a bullet that arrives at once, drawn as a tracer) or a projectile (flare, grenade, rocket). Ammo kinds change what a
 * bullet does: damage share, how many extra things it passes through, whether it sets fire. One magazine per gun kind (see guns.js).
 * Original designs; names and numbers are this game's own.
 */

const DEG = Math.PI / 180;

/**
 * Ammo kinds. `dmg` multiplies the gun's damage, `pierce` is how many extra blocks or creatures a bullet passes, `fire` sets the target alight,
 * `tracer` is the tracer colour (0..1 rgb), `pellets` (shells) overrides the gun's pellet count, `spread` multiplies spread.
 */
export const AMMO = {
  rnd_light: {name: "Light Rounds", c1: "#d8b45a", dmg: 1, pierce: 0, tracer: [1, 0.92, 0.55], desc: "Small rounds for pistols and the buzz gun.", per: 24},
  rnd_heavy: {name: "Heavy Rounds", c1: "#c88a3a", dmg: 1, pierce: 1, tracer: [1, 0.85, 0.5], desc: "Fat rounds for the revolver. Go through a thin wall.", per: 12},
  rnd_rifle: {name: "Rifle Rounds", c1: "#b8c06a", dmg: 1, pierce: 0, tracer: [1, 0.95, 0.6], desc: "Long rounds for the ranger rifle.", per: 20},
  rnd_long: {name: "Long Rounds", c1: "#9fb8c8", dmg: 1, pierce: 1, tracer: [0.8, 0.95, 1], desc: "Match rounds for the longeye sniper.", per: 10},
  rnd_shell: {name: "Scatter Shells", c1: "#c8463a", dmg: 1, pierce: 0, tracer: [1, 0.85, 0.5], desc: "Shells full of pellets. Strong up close.", per: 8},
  rnd_slug: {name: "Slug Shells", c1: "#8a4a3a", dmg: 1, pierce: 1, pellets: 1, spread: 0.12, dmgSlug: 20, tracer: [1, 0.9, 0.6], desc: "One heavy slug per shell. Long reach.", per: 6},
  rnd_fire: {name: "Fire Rounds", c1: "#ff7a2a", dmg: 0.8, pierce: 0, fire: true, tracer: [1, 0.5, 0.15], desc: "Set what they hit alight. Fit pistols, buzz guns and rifles.", per: 12},
  rnd_pierce: {name: "Piercing Rounds", c1: "#6a7a96", dmg: 0.9, pierce: 3, tracer: [0.6, 0.85, 1], desc: "Go through blocks and creatures. Fit rifles, buzz guns and snipers.", per: 12},
  rnd_flare: {name: "Flare Shells", c1: "#ff5a4a", dmg: 1, pierce: 0, tracer: [1, 0.4, 0.3], desc: "A burning flare. Lights the dark.", per: 4},
  rnd_grenade: {name: "Grenade Shells", c1: "#6a8a4a", dmg: 1, pierce: 0, tracer: [0.6, 0.8, 0.4], desc: "A bouncing grenade that blows after two seconds.", per: 4},
  rnd_rocket: {name: "Rockets", c1: "#c8ccd4", dmg: 1, pierce: 0, tracer: [1, 0.7, 0.3], desc: "A rocket that blasts blocks apart.", per: 2},
  tank_shell: {name: "Tank Shell", c1: "#b8a24a", dmg: 1, pierce: 0, tracer: [1, 0.75, 0.3], desc: "A shell for a tank. Breaks blocks in a small radius.", per: 4},
};

/**
 * Gun designs. Fields: ammo (kind keys, the first is the default), dmg (per pellet), pellets, spread (half cone in degrees at rest), cooldown (s between
 * shots), mag (rounds loaded), reload (seconds; `shell` true = per shell), kick (camera degrees), side (sideways wobble degrees), auto, range (blocks) and
 * falloff [start, end, share left at end] (damage shrinks linearly between the two distances), bloom (spread added per shot, degrees),
 * zoom (scope field-of-view multiplier), spin (seconds to spin up), proj (a projectile: speed, gravity, fuse, blast, light), pose (hand.js pose),
 * flash (muzzle flash size), sfx (fire sound), tone (muzzle flash colour).
 */
export const GUNS = {
  pocket_pistol: {name: "Pocket Pistol", ammo: ["rnd_light", "rnd_fire"], dmg: 5, pellets: 1, spread: 0.9, cooldown: 0.2, mag: 12, reload: 1.3, kick: 2.2, side: 0.5, auto: false, range: 70, falloff: [25, 70, 0.55], bloom: 0.6, pose: "gun_hand", flash: 0.11, sfx: "mil_pistol", c1: "#6a6e78", c2: "#3a3d46", desc: "A reliable sidearm. Twelve rounds."},
  marshal_revolver: {name: "Marshal Revolver", ammo: ["rnd_heavy", "rnd_fire"], dmg: 15, pellets: 1, spread: 0.5, cooldown: 0.55, mag: 6, reload: 2.4, kick: 6, side: 1, auto: false, range: 90, falloff: [40, 90, 0.6], bloom: 0.8, pose: "gun_hand", flash: 0.16, sfx: "mil_revolver", c1: "#8a6a3e", c2: "#b8bcc4", desc: "Six heavy shots. Slow and hard hitting."},
  scatter_gun: {name: "Scatter Gun", ammo: ["rnd_shell", "rnd_slug"], dmg: 3.4, pellets: 9, spread: 4.2, cooldown: 0.95, mag: 6, reload: 0.55, shell: true, kick: 8, side: 1.5, auto: false, range: 40, falloff: [6, 28, 0.2], bloom: 0.5, pose: "gun_long", flash: 0.22, sfx: "mil_shotgun", c1: "#7a5a3a", c2: "#4a4e58", desc: "Pump shotgun. Nine pellets, best up close."},
  ranger_rifle: {name: "Ranger Rifle", ammo: ["rnd_rifle", "rnd_pierce", "rnd_fire"], dmg: 11, pellets: 1, spread: 0.25, cooldown: 0.33, mag: 10, reload: 2, kick: 3.4, side: 0.6, auto: false, range: 140, falloff: [60, 140, 0.7], bloom: 0.5, pose: "gun_long", flash: 0.15, sfx: "mil_rifle", c1: "#6a5a3a", c2: "#5a5e68", desc: "A steady rifle for long shots. Ten rounds."},
  buzz_smg: {name: "Buzz Gun", ammo: ["rnd_light", "rnd_fire", "rnd_pierce"], dmg: 3.2, pellets: 1, spread: 2, cooldown: 0.065, mag: 30, reload: 1.8, kick: 1.1, side: 0.7, auto: true, range: 60, falloff: [15, 60, 0.4], bloom: 0.35, bloomMax: 4, pose: "gun_smg", flash: 0.12, sfx: "mil_smg", c1: "#4a4e58", c2: "#8a8e98", desc: "Fast and wild. Thirty rounds, hold to spray."},
  longeye_sniper: {name: "Longeye Sniper", ammo: ["rnd_long", "rnd_pierce"], dmg: 40, pellets: 1, spread: 0.04, cooldown: 1.3, mag: 5, reload: 2.8, kick: 9, side: 0.5, auto: false, range: 240, falloff: [120, 240, 0.8], bloom: 0, zoom: 0.22, pose: "gun_long", flash: 0.2, sfx: "mil_sniper", c1: "#3a4a3a", c2: "#9aa4b4", desc: "One hard shot. Hold right click to look through the scope."},
  flare_pistol: {name: "Flare Pistol", ammo: ["rnd_flare"], dmg: 4, pellets: 1, spread: 1.2, cooldown: 0.7, mag: 1, reload: 1.6, kick: 3, side: 0.5, auto: false, range: 80, proj: {speed: 46, gravity: 7, kind: "flare", life: 12, light: 13}, pose: "gun_hand", flash: 0.14, sfx: "mil_flare", c1: "#d85a4a", c2: "#c4c8cc", desc: "Fires a burning flare. It lights the area and sets things alight."},
  thump_launcher: {name: "Thump Launcher", ammo: ["rnd_grenade"], dmg: 14, pellets: 1, spread: 1, cooldown: 0.9, mag: 4, reload: 2.6, kick: 5, side: 0.5, auto: false, range: 80, proj: {speed: 28, gravity: 16, kind: "grenade", fuse: 2, blast: 2.6, bounce: 0.45}, pose: "gun_tube", flash: 0.16, sfx: "mil_thump", c1: "#4a5a3a", c2: "#8a8e98", desc: "Lobs grenades that bounce and blow after two seconds."},
  rocket_tube: {name: "Rocket Tube", ammo: ["rnd_rocket"], dmg: 22, pellets: 1, spread: 0.6, cooldown: 1.9, mag: 1, reload: 2.9, kick: 7, side: 0.8, auto: false, range: 160, proj: {speed: 38, gravity: 1.5, kind: "rocket", blast: 3.6, light: 9}, pose: "gun_tube", flash: 0.14, sfx: "mil_rocket", c1: "#5a6a4a", c2: "#d4d8dc", desc: "Fires a rocket that blasts blocks apart."},
  hornet_gun: {name: "Hornet Gun", ammo: ["rnd_light", "rnd_fire"], dmg: 2.6, pellets: 1, spread: 3, cooldown: 0.045, mag: 100, reload: 3.5, kick: 0.9, side: 0.9, auto: true, spin: 0.6, range: 55, falloff: [14, 55, 0.35], bloom: 0.2, bloomMax: 5, pose: "gun_heavy", flash: 0.13, sfx: "mil_hornet", c1: "#3a3e48", c2: "#c88a3a", desc: "Six barrels. Spins up, then a hundred rounds of noise."},
};

/** Pure function. Whether a gun key is one of ours. @example isMilitaryGun("buzz_smg") // true */
export const isMilitaryGun = key => key in GUNS;

/**
 * Pure function. Damage of a bullet at a distance: full up to `falloff[0]`, then it shrinks to `falloff[2]` of the damage at `falloff[1]`, flat beyond.
 *
 * @param {object} gun - a GUNS entry
 * @param {number} distance - blocks travelled
 * @returns {number} share 0..1
 *
 * @example falloffShare(GUNS.scatter_gun, 3) // 1
 * @example falloffShare(GUNS.scatter_gun, 17) // 0.6
 * @example falloffShare(GUNS.scatter_gun, 200) // 0.2
 */
export function falloffShare(gun, distance) {
  const [start, end, share] = gun.falloff ?? [Infinity, Infinity, 1];
  if (distance <= start) return 1;
  if (distance >= end) return share;
  return 1 - (1 - share) * (distance - start) / (end - start);
}

/**
 * Pure function. The half cone (degrees) a shot spreads over right now. Moving and jumping widen it, sneaking narrows it, rapid fire blooms it,
 * a scope tightens it.
 *
 * @param {object} gun
 * @param {{speed?: number, sneaking?: boolean, airborne?: boolean, bloom?: number, scoped?: boolean, ammoSpread?: number}} s - speed in blocks per second
 * @returns {number} degrees
 *
 * @example currentSpread({spread: 1, bloom: 0.5}, {}) // 1
 * @example currentSpread({spread: 1}, {speed: 4.4}) // 1.6
 * @example currentSpread({spread: 1}, {sneaking: true}) // 0.6
 * @example currentSpread({spread: 2}, {bloom: 1.5}) // 3.5
 * @example currentSpread({spread: 0.6}, {bloom: 1}) // 0.6 (a gun without a bloom value never widens)
 */
export function currentSpread(gun, {speed = 0, sneaking = false, airborne = false, bloom = 0, scoped = false, ammoSpread = 1} = {}) {
  const move = 1 + Math.min(1, speed / 7) * 0.9;
  const stance = (sneaking ? 0.6 : 1) * (airborne ? 2.5 : 1) * (scoped ? 0.25 : 1);
  return (gun.spread * move * stance + Math.min(bloom, gun.bloomMax ?? (gun.bloom ?? 0) * 8)) * ammoSpread;
}

/**
 * Pure function. A direction inside a cone around `dir`: `a` and `b` are uniform numbers in -1..1 (the offsets along the right and up axes),
 * `degrees` the half cone. The result is a unit vector.
 *
 * @param {number[]} dir - unit, [x, y, z]
 * @param {number[]} right - unit, perpendicular to dir
 * @param {number[]} up - unit, perpendicular to both
 * @param {number} degrees
 * @param {number} a @param {number} b
 *
 * @example coneDirection([0, 0, -1], [1, 0, 0], [0, 1, 0], 10, 0, 0) // [0, 0, -1]
 * @example coneDirection([0, 0, -1], [1, 0, 0], [0, 1, 0], 90, 1, 0).map(v => Math.round(v * 100) / 100) // [0.71, 0, -0.71]
 */
export function coneDirection(dir, right, up, degrees, a, b) {
  const k = Math.tan(degrees * DEG), d = [0, 1, 2].map(i => dir[i] + right[i] * a * k + up[i] * b * k), len = Math.hypot(...d);
  return d.map(v => v / len);
}

/**
 * Pure function. Right and up axes of a view direction given by yaw and pitch (radians; yaw 0 looks toward -z, as in player.js).
 *
 * @example viewAxes(0, 0).right // [1, 0, 0]
 * @example viewAxes(0, 0).up // [0, 1, 0]
 */
export function viewAxes(yaw, pitch) {
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)];
  return {right, up};
}

/**
 * Pure function. How a magazine refills: rounds that go in, taken from `have` (rounds in the pack), up to the room in the magazine.
 *
 * @example reloadAmount(12, 0, 40) // 12
 * @example reloadAmount(12, 5, 3) // 3
 * @example reloadAmount(6, 6, 20) // 0
 */
export const reloadAmount = (mag, loaded, have) => Math.max(0, Math.min(mag - loaded, have));

/**
 * Pure function. Seconds a reload takes for `n` rounds: a whole-magazine swap, or per shell.
 *
 * @example reloadTime({reload: 1.3, mag: 12}, 12) // 1.3
 * @example reloadTime({reload: 0.55, mag: 6, shell: true}, 3) // 1.65
 */
export const reloadTime = (gun, n) => gun.shell ? gun.reload * n : gun.reload;

/**
 * Pure function. Damage of one pellet: the gun's damage times the ammo share and the distance falloff. Slug shells use their own damage.
 *
 * @example pelletDamage(GUNS.ranger_rifle, AMMO.rnd_rifle, 10) // 11
 * @example pelletDamage(GUNS.scatter_gun, AMMO.rnd_slug, 5) // 20
 */
export const pelletDamage = (gun, ammo, distance) => (ammo.dmgSlug ?? gun.dmg * ammo.dmg) * falloffShare(gun, distance);

/**
 * Pure function. Whether a hit at height `y` on a body that stands at `y0` with height `h` is a headshot (the top fifth).
 *
 * @example isHeadshot(10, 10.9, 1) // true
 * @example isHeadshot(10, 10.4, 1) // false
 */
export const isHeadshot = (y0, y, h) => y >= y0 + h * 0.8;

/**
 * Pure function. The ammo kinds of a gun in the order a player's pack is searched for them: the selected kind first, then the rest.
 *
 * @example ammoOrder(GUNS.ranger_rifle, "rnd_pierce") // ["rnd_pierce", "rnd_rifle", "rnd_fire"]
 */
export const ammoOrder = (gun, selected) => [selected, ...gun.ammo.filter(k => k !== selected)].filter(k => gun.ammo.includes(k));
