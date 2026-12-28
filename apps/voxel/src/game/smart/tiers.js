/**
 * Smart enemies, the ONE table (owner R220-R222: "I'm asking for intelligent AI", not unnatural advantages). Retune the fights here.
 *
 *  - INTEL_TIERS: how a mind senses and what it may do. Tier 0 mindless (follows sound and the last seen spot, then wanders), 1 pack or rabble
 *    (fair senses, last-known-position search, retreats when hurt, circles), 2 simple humanoid (adds cover, strafing, dodging, peeking),
 *    3 tactical humans (adds squad plans, talk, medics). Animals and undead never talk.
 *  - THREAT_TIERS: how dangerous and how rich a hostile group or site is: rabble, raiders, organized, elite. A tier fixes the intelligence,
 *    the resources of the site (medic, medkits, horn) and the loot, so gear and brains agree.
 *  - KIND_THREAT / SITE_THREAT / TABLE_THREAT: which kind, site and loot table belongs to which threat tier. One table each, no literals in the enemies.
 * Every number says why. Perception is FAIR: line of sight, a view cone, hearing within a radius, a human reaction delay, memory of the last
 * seen spot. Aim never uses the player's true position, only what the enemy saw or heard.
 */

/** Intelligence tiers by number. Distances in blocks, times in seconds, angles in radians. */
export const INTEL_TIERS = [
  // sight: how far it sees you in the open. fov: the whole view cone (humans see about 200 degrees with the sides). react: seconds between first seeing you and
  // knowing it (human reaction, 0.2 to 0.5). forget: seconds it searches after the last sign of you. hear: a multiplier on how far a loud sound carries to it.
  // skill: 0..1 how well it leads a moving target and how tight it holds its aim. Flags: what it may do.
  {name: "mindless", sight: 14, fov: 2.4, react: [0.5, 1.0], forget: 30, hear: 1.0, skill: 0.0, cover: false, strafe: false, dodge: false, squad: false, talks: false, heals: false},
  {name: "pack", sight: 22, fov: 3.0, react: [0.3, 0.5], forget: 20, hear: 1.2, skill: 0.3, cover: false, strafe: true, dodge: false, squad: false, talks: false, heals: false},
  {name: "simple", sight: 30, fov: 3.4, react: [0.25, 0.5], forget: 25, hear: 1.0, skill: 0.55, cover: true, strafe: true, dodge: true, squad: false, talks: false, heals: true},
  {name: "tactical", sight: 36, fov: 3.6, react: [0.2, 0.4], forget: 35, hear: 1.0, skill: 0.8, cover: true, strafe: true, dodge: true, squad: true, talks: true, heals: true},
];
export const INTEL = {mindless: 0, pack: 1, simple: 2, tactical: 3};

/**
 * Threat tiers. `intel`: index into INTEL_TIERS. Resources of one site (a squad shares them): `medkits` the stock a hurt member can use, `medic` whether one
 * member is a medic, `horn` whether the squad can call others in earshot. Loot: `dropMul` scales the chance and the amount of what a member drops, `chestMul`
 * the stacks of the site's chests (both are factors on the EXPECTED value: a drop's chance and amount each scale by the square root of `dropMul`), `bonus` the chance of one extra find from BONUS_DROPS. `gear` names the outfit the model shows (rags, plain, kit, plate).
 * Reasons: raiders are today's strength (every multiplier is 1), so existing worlds do not get poorer or richer; rabble are a lone few with nothing to lose
 * and nothing to carry; organized crews plan and carry a stock; elite are a fortified base or a boss retinue.
 */
export const THREAT_TIERS = {
  rabble: {rank: 0, intel: INTEL.pack, medkits: 0, medic: false, horn: false, dropMul: 0.6, chestMul: 0.6, bonus: 0, gear: "rags"},
  raiders: {rank: 1, intel: INTEL.simple, medkits: 1, medic: false, horn: false, dropMul: 1, chestMul: 1, bonus: 0, gear: "plain"},
  organized: {rank: 2, intel: INTEL.tactical, medkits: 3, medic: true, horn: true, dropMul: 1.5, chestMul: 1.5, bonus: 0.2, gear: "kit"},
  elite: {rank: 3, intel: INTEL.tactical, medkits: 5, medic: true, horn: true, dropMul: 2.2, chestMul: 2.2, bonus: 0.4, gear: "plate"},
};

/** One extra find per tier (rolled with chance `bonus`): coherent with who carries it (coins, medicine, metal). A row is [item key, least, most, weight]. */
export const BONUS_DROPS = {
  organized: [["gnome_coin", 2, 5, 3], ["bandage", 1, 2, 2]],
  elite: [["gnome_coin", 4, 10, 3], ["bandage", 1, 3, 2], ["iron_lump", 1, 3, 2]],
};

/** Threat tier of each hostile kind. A kind not listed has no smart brain (animals, monsters and machines keep their own AI). */
export const KIND_THREAT = {
  bandit: "rabble", bandit_slinger: "rabble",
  bandit_gunman: "raiders", bandit_rifleman: "raiders", bandit_chief: "raiders",
  pirate: "organized", pirate_gunner: "organized", pirate_captain: "organized",
  hollow_cultist: "organized",
  hollowarmor: "elite", jailer: "elite", // Vesper Keep: the castle guard (enemies/castle.js keep their own brains; only their loot and tier label come from here)
};

/** Threat tier of each site kind (structures and camps): where the crew's resources come from. */
export const SITE_THREAT = {bandit_camp: "raiders", pirate_cove: "organized", cult_shrine: "organized", vesper_keep: "elite", front_base: "elite"};

/** Threat tier of the loot tables that belong to a hostile site (loot.js scales the stacks by `chestMul`). A table not listed is left as it is. */
export const TABLE_THREAT = {bandit_stash: "raiders", smuggler: "raiders", cult: "organized", pirate_haul: "organized", keep: "elite", keep_treasure: "elite", keep_key: "elite", front_armoury: "elite"};

/**
 * Pure function. The threat tier record of a kind, or null when the kind has no smart brain.
 * @example threatOf("bandit_gunman").rank // 1
 * @example threatOf("sheep") // null
 */
export const threatOf = kind => (KIND_THREAT[kind] ? THREAT_TIERS[KIND_THREAT[kind]] : null);

/**
 * Pure function. The mind parameters of a kind (INTEL_TIERS row), or null when it has none.
 * @example intelOf("pirate_gunner").squad // true
 * @example intelOf("bandit").cover // false (rabble: no cover, they just charge)
 */
export const intelOf = kind => { const t = threatOf(kind); return t ? INTEL_TIERS[t.intel] : null; };

/**
 * Pure function. Stacks a chest of a table holds after the threat tier of its site: `count * chestMul`, rounded so the average is exact when `u` (0..1) is the roll.
 * @example scaledCount("cult", 2, 0.0) // 3 (2 * 1.5)
 * @example scaledCount("crate", 2, 0.9) // 2 (not a hostile site's table)
 * @example scaledCount("keep", 3, 0.5) // 7 (3 * 2.2 = 6.6, rounded up half the time)
 */
export function scaledCount(table, count, u) {
  const key = TABLE_THREAT[table];
  if (!key) return count;
  const x = count * THREAT_TIERS[key].chestMul, whole = Math.floor(x);
  return whole + (u < x - whole ? 1 : 0);
}

/**
 * Pure function. The drops of a creature after its threat tier: chance and amount scaled by `dropMul` (a chance never passes 1: it is a probability), plus
 * the tier's bonus find when `u` (0..1) is below `bonus`. `pick` (0..1) chooses the bonus row. Returns [item key, amount] pairs for the rolls given as `rolls`
 * (one 0..1 number per drop row, and one per amount), so the function stays pure.
 *
 * @param {string} kind @param {Array<[string, number, number, number]>} drops - the kind's own rows [key, least, most, chance]
 * @param {() => number} rand - a 0..1 source
 * @returns {Array<[string, number]>}
 * @example dropsFor("sheep", [["wool", 1, 2, 1]], () => 0.5) // [["wool", 2]] (no threat tier: the plain roll, 1 + floor(0.5 * 2))
 * @example dropsFor("bandit", [["gnome_coin", 1, 2, 1]], () => 0.7) // [] (rabble: chance 0.6 and the roll is 0.7)
 */
export function dropsFor(kind, drops, rand) {
  const t = threatOf(kind), out = [], k = Math.sqrt(t?.dropMul ?? 1); // chance and amount each carry half of the factor, so the expected value scales by `dropMul`
  for (const [key, lo, hi, chance] of drops) {
    if (rand() >= Math.min(1, chance * k)) continue; // a chance is a probability: it cannot pass 1
    const top = Math.max(lo, Math.round(hi * k));
    out.push([key, lo + Math.floor(rand() * (top - lo + 1))]);
  }
  const key = KIND_THREAT[kind], rows = BONUS_DROPS[key];
  if (rows && rand() < t.bonus) {
    const total = rows.reduce((s, r) => s + r[3], 0);
    let r = rand() * total, row = rows[0];
    for (const x of rows) { r -= x[3]; if (r <= 0) { row = x; break; } }
    out.push([row[0], row[1] + Math.floor(rand() * (row[2] - row[1] + 1))]);
  }
  return out;
}
