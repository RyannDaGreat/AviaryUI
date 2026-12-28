/**
 * The plague, as numbers. Pure rules only: how likely an undead creature is to infect a living one, how the chance falls with each generation, how long the
 * sickness lasts, which creature a victim becomes, and how often each kind of zombie is met. plague/infection.js runs them; plague/zombies.js draws the kinds.
 *
 * WHY IT CANNOT EAT THE WORLD (the numbers, so they can be argued with):
 *  - Only an undead creature infects (a sick one does not spread it), and only from the dark side of a rare chance: PER_SECOND of contact (about 1.6 blocks).
 *    A wild zombie that chases a player past a gnome is in contact a few seconds, so one pass infects with a chance under 2 percent.
 *  - Each generation weakens it: a creature turned by the plague (generation 1) infects at DECAY times the chance of a wild one (generation 0), generation 2 at DECAY
 *    squared, and from MAX_GENERATION on it cannot infect at all. A chain of infection is cut after MAX_GENERATION steps whatever happens.
 *  - The sun burns every undead creature in open daylight (enemies/night.js), so a carrier lives seconds by day. At night a zombie lives until it is killed.
 *  - The expected number of new victims per carrier (R0) is contacts per life times seconds of each contact times the chance (see `reproduction`). A wild zombie that
 *    brushes past three gnomes for ten seconds each: 0.12. A crowded village, ten victims for half a minute each: 1.2 for the wild zombie, but only 0.42 for the next
 *    generation and 0.15 for the one after, and 0 from MAX_GENERATION on. The chain shrinks and is cut after at most MAX_GENERATION steps; it never grows without end.
 *  - Nothing is saved: a reload clears every sickness and every turned creature, so a bad night never outlives the session.
 *  - A cure (the Antidote) heals a sick creature and makes it immune for IMMUNE_SECONDS.
 */

/** The tuning. Seconds, blocks, chances per second. */
export const PLAGUE = {
  /** Horizontal and vertical distance (blocks) within which an undead creature exposes a living one. */
  contact: 1.6, contactY: 1.5,
  /** Seconds between scans for exposure (the scan is O(carriers x creatures) so it runs about once a second). */
  scanPeriod: 1,
  /** Chance per second of contact that a wild (generation 0) undead creature infects a living one. */
  perSecond: 0.004,
  /** Share of the chance kept by each generation after the wild one (0.35: generation 1 has 35 percent, generation 2 has 12 percent). */
  decay: 0.35,
  /** Generations that may still infect: a creature of this generation or later cannot (the chain is cut here). */
  maxGeneration: 3,
  /** Seconds of sickness before the victim turns: [least, most]. The symptoms show the whole time. */
  incubation: [75, 150],
  /** Seconds a cured creature cannot be infected again. */
  immune: 900,
  /** Seconds a creature given the Plague Serum cannot be infected: ten game days of 720 seconds (nothing is saved, so a reload ends it). */
  serumSeconds: 7200,
  /** A Bloater's burst: radius (blocks) and the chance each living creature inside it is infected (before the generation decay). */
  burstRadius: 4, burstChance: 0.08,
  /** Seconds of the cure: the creature floats up in a golden glow, then comes down well. */
  cureSeconds: 2.5,
};

/**
 * The player can catch it too, from an undead creature in contact: the chance of `infectChance` times `factor` (a player stays in a fight for seconds and is bitten,
 * a gnome only brushes past), less the share a hazmat set takes off (plague/gear.js). A sick player is slowed for `seconds` (the slowness of the spore: the Potion Shop's Antidote
 * drink or a Plague Cure on oneself ends it), and is not infectious: only undead creatures pass the plague on, so nothing chains through the player.
 */
export const PLAYER = {factor: 6, seconds: 75, speedPenalty: -0.3};

/** Creatures the plague can turn, and what each becomes (plague/zombies.js defines the rotted kinds). A gnome becomes a plain zombie in its own tunic. */
export const TURNS = {gnome: "zombie", pig: "rot_pig", cow: "rot_cow", sheep: "rot_sheep", wolf: "rot_wolf", goat: "rot_goat", ox: "rot_ox", boar: "rot_boar", fox: "rot_fox"};

/**
 * Pure function. The chance per second that an undead creature of a generation infects a living creature in contact with it.
 *
 * @param {number} generation - 0 for a zombie of the wild, 1 for one the plague made, and so on
 * @returns {number} 0..1
 *
 * @example infectChance(0) // 0.004
 * @example infectChance(1).toFixed(5) // "0.00140"
 * @example infectChance(2).toFixed(5) // "0.00049"
 * @example infectChance(3) // 0 (the chain is cut)
 */
export const infectChance = generation => generation >= PLAGUE.maxGeneration ? 0 : PLAGUE.perSecond * PLAGUE.decay ** generation;

/**
 * Pure function. The expected number of creatures one carrier of a generation infects in its life, for a given number of contacts and seconds of each.
 * Under 1 means the chain dies out. This is the number the tuning above is argued from.
 *
 * @param {number} generation @param {number} contacts - living creatures it touches in its life @param {number} seconds - contact time with each
 * @returns {number}
 *
 * @example reproduction(0, 3, 10).toFixed(3) // "0.120" (a wild zombie that brushes past three gnomes for ten seconds each)
 * @example reproduction(1, 10, 30).toFixed(2) // "0.42" (the next generation, in the same crowded village: the chain shrinks)
 * @example reproduction(3, 100, 100) // 0
 */
export const reproduction = (generation, contacts, seconds) => contacts * seconds * infectChance(generation);

/**
 * Pure function. Seconds of sickness for a roll 0..1.
 * @example sickSeconds(0) // 75
 * @example sickSeconds(1) // 150
 */
export const sickSeconds = roll => PLAGUE.incubation[0] + roll * (PLAGUE.incubation[1] - PLAGUE.incubation[0]);

/**
 * Pure function. Whether a creature can catch the plague: a kind the plague turns, not a friend, owned animal, Buddy, trainer or shopkeeper, not already
 * sick or turned or being cured, not immune.
 *
 * @param {{kind: string, friend?: boolean, owner?: any, buddy?: any, trainer?: any, shop?: any, plague?: any, held?: boolean, immuneUntil?: number, puppet?: boolean}} m
 * @param {number} now - the manager's clock (mobs.time)
 * @returns {boolean}
 *
 * @example canCatch({kind: "pig"}, 0) // true
 * @example canCatch({kind: "pig", plague: {left: 5}}, 0) // false (already sick)
 * @example canCatch({kind: "gnome", shop: "potion"}, 0) // false (a shopkeeper: its stall would break)
 * @example canCatch({kind: "wolf", friend: true}, 0) // false (a friend is looked after)
 * @example canCatch({kind: "cow", immuneUntil: 100}, 50) // false (cured lately)
 * @example canCatch({kind: "zombie"}, 0) // false (not a kind the plague turns)
 */
export const canCatch = (m, now) => TURNS[m.kind] !== undefined && !m.friend && !m.owner && !m.buddy && !m.trainer && !m.shop && !m.plague && !m.held && !m.puppet && !(m.immuneUntil > now);

/**
 * How often each zombie is met. A wild zombie (the biome night rows and the plain caves) is swapped for one of these by weight. The plain zombie stays the
 * commonest by far; the others are the odd one among them.
 */
export const ZOMBIE_MIX = [["zombie", 70], ["runner", 10], ["spitter", 6], ["armored", 5], ["bloater", 5], ["brute", 4]];

/**
 * Pure function. The zombie kind a roll picks from ZOMBIE_MIX.
 *
 * @param {number} roll - 0..1
 * @returns {string}
 *
 * @example zombieKind(0) // "zombie"
 * @example zombieKind(0.69) // "zombie"
 * @example zombieKind(0.71) // "runner"
 * @example zombieKind(0.999) // "brute"
 */
export function zombieKind(roll) {
  const total = ZOMBIE_MIX.reduce((s, [, w]) => s + w, 0);
  let at = roll * total;
  for (const [kind, w] of ZOMBIE_MIX) { at -= w; if (at < 0) return kind; }
  return ZOMBIE_MIX[ZOMBIE_MIX.length - 1][0];
}
