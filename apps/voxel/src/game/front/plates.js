/**
 * Body armour of the Pale Regiment's soldiers (owner msg 295: "There's a bullet sponge"). Armour you can see: a vest or a plated suit that soaks body hits, then breaks and falls off,
 * after which the soldier is flesh. A headshot ignores the body plate (and already counts double), so where you aim matters and a sponge turns soft as you chew through it.
 *
 *   none    nothing: scouts, snipers and the plain troopers.
 *   vest    a vest plate: body hits do `body` of their damage while it lasts; it soaks `soak` of the soldier's health in damage before it breaks.
 *   plated  a plated suit: heavies and every big soldier; the plate soaks half his health in damage, body hits do 0.4 of their damage meanwhile.
 *
 * The soldier's health is untouched (the balance of balance.js stands); a plate adds `soak * (1 - body)` of his health to the damage it takes to kill him by body shots.
 */

/** The armour kinds: `body` the share of a body hit's damage that reaches his health while the plate holds, `soak` the plate's strength as a share of his full health. */
export const ARMOR = {
  none: {body: 1, soak: 0},
  vest: {body: 0.7, soak: 0.3},
  plated: {body: 0.4, soak: 0.5},
};
/** The plate's steel colour per kind (a vest plate is bright, a plated suit dark). */
export const PLATE_COLOR = {vest: "#8d96a3", plated: "#59616c"};
/** A soldier from this health up (and not a scout or a sniper) wears a vest unless his row says otherwise. */
const VEST_HEALTH = 18;
/** Roles that go light: fast and light scouts, snipers on their posts. */
const LIGHT_ROLES = new Set(["scout", "sniper"]);

/**
 * Pure function. The armour kind of a loadout row: its own `armor` field, else plated for heavies and big soldiers, a vest for the sturdier of the rest, none for the light ones.
 * @param {{armor?: string, role: string, health: number, weight?: number, look?: {big?: boolean}}} row
 * @returns {"none"|"vest"|"plated"}
 * @example armorOf({role: "heavy", health: 70, look: {big: true}}) // "plated"
 * @example armorOf({role: "line", health: 26, look: {}}) // "vest"
 * @example armorOf({role: "line", health: 16, look: {}}) // "none"
 * @example armorOf({role: "scout", health: 30, look: {}}) // "none"
 * @example armorOf({role: "line", health: 16, look: {}, armor: "vest"}) // "vest"
 * @example armorOf({role: "heavy", health: 190, weight: 0, look: {big: true}}) // "vest" (a boss)
 */
export function armorOf(row) {
  if (row.armor) return row.armor;
  if (row.weight === 0) return "vest"; // a boss: his health is on the boss curve of balance.js, a plate would only lengthen the fight
  if (row.role === "heavy" || row.look?.big) return "plated";
  return !LIGHT_ROLES.has(row.role) && row.health >= VEST_HEALTH ? "vest" : "none";
}

/**
 * Pure function. What one hit does to a soldier in armour.
 * @param {number} plate - plate strength left (damage it can still soak) @param {number} amount - the hit's damage @param {number} body - the armour's body share @param {boolean} head - a headshot
 * @returns {{damage: number, plate: number, broke: boolean}} the damage that reaches his health, the plate left, whether this hit broke it
 * @example absorb(10, 4, 0.5, false) // {damage: 2, plate: 6, broke: false}
 * @example absorb(10, 4, 0.5, true) // {damage: 4, plate: 10, broke: false}
 * @example absorb(3, 4, 0.5, false) // {damage: 2.5, plate: 0, broke: true} (3 soaked at half, the last 1 point reaches him whole)
 * @example absorb(0, 4, 0.5, false) // {damage: 4, plate: 0, broke: false} (no plate: flesh)
 */
export function absorb(plate, amount, body, head) {
  if (head || plate <= 0) return {damage: amount, plate, broke: false};
  if (amount < plate) return {damage: amount * body, plate: plate - amount, broke: false};
  return {damage: plate * body + (amount - plate), plate: 0, broke: true};
}

/** Pure function. A soldier's starting plate strength from his armour kind and his full health. @example plateOf("vest", 20) // 6 @example plateOf("none", 20) // 0 */
export const plateOf = (kind, health) => ARMOR[kind].soak * health;

/**
 * Command. The hurt hook of an armoured soldier (enemies `hurt`: the mob, the damage, where from): a body hit goes into the plate with a clink and sparks, a headshot goes through. When the plate
 * breaks it falls off in sparks. `m.hitHead` is set by the player's gun while it applies a headshot (military/guns.js `hitMob`).
 * @param {object} m - the soldier @param {number} amount @param {string} kind - the armour kind @param {object} mobs - for the hooks
 * @returns {number} the damage that reaches his health
 */
export function armourHurt(m, amount, kind, mobs) {
  const bst = m.bst ??= {};
  if (kind === "none" || bst.plate === undefined) return amount;
  const out = absorb(bst.plate, amount, ARMOR[kind].body, !!m.hitHead), b = m.body, at = [b.x, b.y + b.h * 0.6, b.z];
  if (bst.plate > 0 && !m.hitHead) {
    mobs.hooks.sound(out.broke ? "impact_metal" : "mil_metal_hit", b.x, b.y + 1, b.z, {volume: 0.5, pitch: out.broke ? 0.8 : 1.1});
    mobs.hooks.particles.burst(at, [1, 0.85, 0.4], out.broke ? 14 : 4, 3.5, 0.04, 0.3, 12);
  }
  bst.plate = out.plate;
  return out.damage;
}
