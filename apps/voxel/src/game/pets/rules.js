/**
 * Pets that go down instead of dying (owner msg 348, decision D4). A tamed dog, wolf, cat or other befriended companion never dies by accident:
 * when its health runs out it is DOWN (`m.injured`): it lies where it is, whimpers, and gets up again by resting, eating, a bandage or a vet.
 * Only the player's own deliberate act (the pet menu's Say goodbye) lets a pet go, or the Hardcore pets setting, which turns all of this off.
 * This file is the plain rules (no imports, so the test and the worker can read it); pets/down.js does the work on a creature.
 */

/**
 * Health a down pet keeps. Many places in the game read `health <= 0` as "dead" (hunts, shots, hostages, herds), so a pet that is down keeps a sliver;
 * the sliver is not a number the player sees.
 */
export const DOWN_HEALTH = 0.5;
/** A down pet gets up when it has this share of its full health. */
export const STAND_SHARE = 0.5;
/** Seconds of plain rest that take a pet from the sliver to standing (resting while you stay near is not faster: it needs time). */
export const REST_SECONDS = 240;
/** Share of full health one feeding gives a down pet (a pet that is only hurt, not down, is healed by one feeding, as before). */
export const FEED_SHARE = 0.25;
/** Share of full health a bandage or a Healing Draught gives a pet. */
export const MEDICINE_SHARE = 0.6;
/** Seconds between two whimpers of a down pet, and the volume of one. */
export const WHIMPER_EVERY = 7, WHIMPER_VOLUME = 0.35;
/** A vet visit heals every down pet within this many blocks of you (the vet looks at the animals that came with you). */
export const VET_REACH = 24;
/** What a vet visit is worth in coins at neutral prices (shops/offers.js asks the table's rate on top). */
export const VET_VISIT_VALUE = 3;
/** A villager within this many blocks of you says where the vet is while a pet of yours is down; then it stays quiet for HINT_QUIET seconds. */
export const HINT_RANGE = 12, HINT_QUIET = 90;

/**
 * Pure function. Whether a creature is a pet of the player: a friend that is not a Buddy (Buddies faint, buddies/) and not a trainer's.
 * @example isPet({friend: true}) // true
 * @example isPet({friend: true, buddy: true}) // false
 * @example isPet({friend: false}) // false
 */
export const isPet = m => !!m.friend && !m.buddy && !m.trainer;

/**
 * Pure function. Whether a creature that ran out of health goes down (true) or really dies (false).
 * @param {object} m - the creature
 * @param {boolean} hardcore - the Hardcore pets setting
 * @example goesDown({friend: true}, false) // true
 * @example goesDown({friend: true}, true) // false
 * @example goesDown({friend: false}, false) // false
 */
export const goesDown = (m, hardcore) => isPet(m) && !hardcore;

/**
 * Pure function. Health a down pet has after resting for dt seconds.
 * @param {number} health @param {number} max - full health of its kind @param {number} dt - seconds
 * @example restHealth(0.5, 14, 0) // 0.5
 * @example restHealth(0.5, 14, 120) // 3.75 (a dog of 14 is half way to its 7 after two minutes of the four)
 */
export const restHealth = (health, max, dt) => health + dt * (max * STAND_SHARE - DOWN_HEALTH) / REST_SECONDS;

/**
 * Pure function. Whether a down pet has enough health to get up.
 * @example standsUp(7, 14) // true
 * @example standsUp(3, 14) // false
 */
export const standsUp = (health, max) => health >= max * STAND_SHARE;

/**
 * Pure function. Words for a compass direction from a vector in blocks (-z is north, +x is east, locate/math.js).
 * @example compassWord(0, -30) // "north"
 * @example compassWord(20, 20) // "south-east"
 * @example compassWord(-9, 1) // "west"
 */
export function compassWord(dx, dz) {
  const names = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
  return names[((Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) % 8) + 8) % 8];
}

/**
 * Pure function. What a villager says to a player whose pet is down: where the vet is (the nearest loaded one) or that bigger towns have one.
 * @param {{dx: number, dz: number}|null} vet - blocks from the villager to the nearest vet, or null when none is near
 * @example vetLine({dx: 0, dz: -40}) // "Hey, there's a vet over here! 40 blocks north."
 * @example vetLine(null) // "Is your pet hurt? Large towns have a vet."
 */
export function vetLine(vet) {
  if (!vet) return "Is your pet hurt? Large towns have a vet.";
  return `Hey, there's a vet over here! ${Math.round(Math.hypot(vet.dx, vet.dz))} blocks ${compassWord(vet.dx, vet.dz)}.`;
}
