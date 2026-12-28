/**
 * Weapons mounted on vehicles (vehicles/drive.js calls these): the jeep's machine gun on the bonnet, held down with the attack button, and the tank's
 * shell types (high explosive, armour-piercing, canister) that the reload key cycles. They fly and hit through the gun code of military/guns.js (`launch`, `trace`).
 */
import {AMMO} from "../military/data.js";

/** The tank's shell types, in the order the reload key cycles them. */
export const SHELL_TYPES = ["tank_shell", "tank_ap_shell", "tank_canister"];

/**
 * How each variant shell flies (the high explosive shell is the one in vehicles/drive.js). A `proj` shell is a rocket-like projectile of military/guns.js; a canister
 * shell throws `pellets` bullets in a cone of `spread` radians (traced like gun pellets with the `gun` numbers).
 */
const SHELLS = {
  tank_ap_shell: {proj: {speed: 95, gravity: 5, kind: "rocket", blast: 1.3, light: 9}, dmg: 60},
  tank_canister: {pellets: 10, spread: 0.1, gun: {key: "tank_canister", dmg: 9, range: 50, falloff: [8, 50, 0.3]}},
};

/** Tank shell items of the variants (kind "ammo"; military/data.js AMMO row fields). */
export const MOUNT_AMMO = {
  tank_ap_shell: {name: "AP Tank Shell", c1: "#8a8e98", dmg: 1, pierce: 0, tracer: [0.9, 0.85, 0.7], desc: "A narrow shell. Hits hard, small blast.", per: 2},
  tank_canister: {name: "Canister Shell", c1: "#b8905a", dmg: 1, pierce: 0, tracer: [1, 0.8, 0.4], desc: "A tin of pellets. Clears what is close.", per: 2},
};

/** Recipes: [out, count, inputs, station]. */
export const MOUNT_RECIPES = [
  ["tank_ap_shell", 2, [["iron_ingot", 2], ["slag_steel", 1], ["coal", 2]], "forge"],
  ["tank_canister", 2, [["iron_ingot", 1], ["slag_chunk", 2], ["coal", 2]], "forge"],
];

/** The jeep's gun: the numbers of one rifle round, its rate (seconds between shots), spread (a share of the unit aim vector), and how wide it turns from the heading (cosine of the half angle). */
const JEEP_GUN = {key: "jeep_mg", dmg: 4.5, range: 110, falloff: [40, 110, 0.5]}, JEEP_AMMO = "rnd_rifle";
const JEEP_PERIOD = 0.085, JEEP_SPREAD = 0.025, JEEP_ARC_COS = 0.34;
/** Where the jeep's muzzle is: blocks ahead of the centre past the bonnet, and up from the floor. And how far the crosshair is looked at. */
const JEEP_MUZZLE_AHEAD = 0.4, JEEP_MUZZLE_UP = 1.9, AIM_RANGE = 200;
/** Flash of the jeep's gun (particle count and speed), and the volume of its shots. */
const FLASH_COUNT = 4, FLASH_SPEED = 3, SHOT_VOLUME = 0.8;

/**
 * Pure function. The next shell type after one.
 *
 * @example nextShell("tank_shell") // "tank_ap_shell"
 * @example nextShell("tank_canister") // "tank_shell"
 */
export const nextShell = type => SHELL_TYPES[(SHELL_TYPES.indexOf(type) + 1) % SHELL_TYPES.length];

/**
 * Pure function. The direction a mounted gun fires: toward the aimed point, but straight ahead when that is outside the gun's arc.
 *
 * @param {number[]} muzzle - [x, y, z]
 * @param {number[]} target - [x, y, z] the point under the crosshair
 * @param {number[]} ahead - unit heading [x, y, z]
 * @param {number} arcCos - cosine of the half angle of the arc
 * @returns {number[]} unit
 *
 * @example mountDirection([0, 0, 0], [0, 0, -10], [0, 0, -1], 0.34) // [0, 0, -1]
 * @example mountDirection([0, 0, 0], [10, 0, 0], [0, 0, -1], 0.34) // [0, 0, -1] (behind the arc: straight ahead)
 */
export function mountDirection(muzzle, target, ahead, arcCos) {
  const d = target.map((v, i) => v - muzzle[i]), len = Math.hypot(...d);
  if (len < 1e-6) return ahead;
  const dir = d.map(v => v / len);
  return dir[0] * ahead[0] + dir[1] * ahead[1] + dir[2] * ahead[2] >= arcCos ? dir : ahead;
}

/** Command (consumes ammo, fires a shell). Fires a variant shell from the tank's muzzle along `dir`. Returns false when it is the plain high explosive shell (the caller fires that). */
export function fireVariantShell(g, type, muzzle, dir) {
  const s = SHELLS[type];
  if (!s) return false;
  const guns = g.military.guns;
  if (s.proj) guns.launch({proj: s.proj, dmg: s.dmg, key: type}, AMMO[type], muzzle, dir);
  else for (let k = 0; k < s.pellets; k++) guns.trace(muzzle, muzzle, jitter(dir, s.spread), s.gun, AMMO.rnd_shell);
  return true;
}

/** Pure function (uses Math.random). A unit direction nudged by up to `amount` on each axis. */
function jitter(dir, amount) {
  const d = dir.map(v => v + (Math.random() * 2 - 1) * amount), len = Math.hypot(...d);
  return d.map(v => v / len);
}

/**
 * Query. Where the jeep's gun is: on the bonnet, looking along the heading, free to turn toward the crosshair inside its arc.
 *
 * @param {object} c - the jeep's controller @returns {{muzzle: number[], ahead: number[], arcCos: number}}
 */
function jeepMount(c) {
  const ahead = [-Math.sin(c.yaw), 0, -Math.cos(c.yaw)], reach = c.spec.halfLen + JEEP_MUZZLE_AHEAD;
  return {muzzle: [c.centre[0] + ahead[0] * reach, c.centre[1] + JEEP_MUZZLE_UP, c.centre[2] + ahead[2] * reach], ahead, arcCos: JEEP_ARC_COS};
}

/**
 * Command (consumes rifle rounds, fires bullets, plays sound). One frame of a vehicle's mounted machine gun while the driver holds its trigger: the jeep's on the bonnet, the tank's beside the
 * cannon (the controller's `mgMount()`, drive.js).
 *
 * @param {object} c - the vehicle's controller (vehicles/drive.js: centre, yaw, spec, occupied, mgFire, mgCool)
 * @param {number} dt
 */
export function mountedGunStep(c, dt) {
  const g = c.g;
  c.mgCool = Math.max(0, (c.mgCool ?? 0) - dt);
  if (!c.occupied || !c.mgFire || c.mgCool > 0) return;
  const creative = g.player.mode === "creative";
  if (!creative && g.inventory.count(JEEP_AMMO) < 1) { g.say(`No ${AMMO[JEEP_AMMO].name}`); g.sound("gun_empty"); c.mgCool = 1; return; }
  if (!creative) g.inventory.remove(JEEP_AMMO, 1);
  c.mgCool = JEEP_PERIOD;
  const {muzzle, ahead, arcCos} = c.spec.turret ? c.mgMount() : jeepMount(c);
  const eye = g.player.eye, view = g.player.dir, hit = g.world.raycast(eye, view, AIM_RANGE), t = hit ? hit.t : AIM_RANGE;
  const dir = jitter(mountDirection(muzzle, eye.map((v, i) => v + view[i] * t), ahead, arcCos), JEEP_SPREAD);
  g.military.guns.trace(muzzle, muzzle, dir, JEEP_GUN, AMMO[JEEP_AMMO]);
  g.sound("mil_lmg", muzzle[0], muzzle[1], muzzle[2], {volume: SHOT_VOLUME});
  g.particles.burst(muzzle, [1, 0.85, 0.4], FLASH_COUNT, FLASH_SPEED, 0.1, 0.12, 0);
}
