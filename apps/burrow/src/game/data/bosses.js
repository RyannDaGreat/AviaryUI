/**
 * Boss table: the seven bosses of Penguin Burrow. Pure data plus pure helpers. The fights themselves are in core/bosses/<key>.js,
 * the manager in core/bosses/index.js, the art in art/bosses.js.
 *
 * Entry fields:
 *   key, name, title, tier (the tier whose gear the fight is balanced for), hp (total pool; Gearwright and Sovereign add up their parts: see `parts`),
 *   defense (of the main body), size [w, h] px of the main hit box, damage {light, medium, heavy} (player-facing hit numbers BEFORE the player's defense),
 *   arena {rx, ry} tiles (the soft barrier: an ellipse around the fight centre), summon {item, area, time, via?} (what the item needs; the item's own row in data/items is the source),
 *   music (audio key), blood (hit particle colours), palette [phase 1, 2, 3] flash colours of the phase roar, lines {start, phase2, phase3, win, lose} (player-facing messages),
 *   arenaShift (tiles the arena centre sits below the built arena site: the Sovereign hall), drops {table (key in DROPS), bag (key in LOOT), trophy (item key)}, parts (extra hit point pools: {key: hp}).
 * Phase thresholds are PHASE_AT: the share of the whole pool left at which phase 2 and phase 3 start.
 */
import {DROPS} from "./drops.js";

export const PHASE_AT = [0.66, 0.33];  // design: phase changes at 66% and 33% of the health pool
const TIER_DAMAGE_GROWTH = 0.3;  // fraction of the tier 1 damage added per tier: keeps a hit near the same share of the player's health at every tier
const TIER1_DAMAGE = {light: 14, medium: 20, heavy: 30};  // tier 1 numbers: a light hit is about 6 percent of a tier 1 character's health after defense

/**
 * Pure function. The hit numbers {light, medium, heavy} of a boss balanced for a tier.
 *
 * @example tierDamage(1) // {light: 14, medium: 20, heavy: 30}
 * @example tierDamage(7).heavy // 84
 */
export function tierDamage(tier) {
  const k = 1 + TIER_DAMAGE_GROWTH * (tier - 1);
  return Object.fromEntries(Object.entries(TIER1_DAMAGE).map(([name, v]) => [name, Math.round(v * k)]));
}

/**
 * Pure function. The hit numbers of a tier scaled by `share` (a boss whose attacks come often hits softer per attack).
 *
 * @example scaledDamage(1, 0.5) // {light: 7, medium: 10, heavy: 15}
 */
export const scaledDamage = (tier, share) => Object.fromEntries(Object.entries(tierDamage(tier)).map(([name, v]) => [name, Math.max(1, Math.round(v * share))]));

const boss = (key, name, title, tier, hp, defense, size, arena, summon, extra) => ({
  key, name, title, tier, hp, defense, size, arena, summon, damage: tierDamage(tier), phaseAt: PHASE_AT, drops: {table: key, bag: `bag_${key}`, trophy: `trophy_${key}`}, ...extra,
});

const PYRRHOS_DAMAGE_SHARE = 0.6;  // his geysers, waves and arcs come close together on a small island: each hit is softer so a careful player lives through a few

export const BOSSES = {
  vigil: boss("vigil", "Vigil", "the Wakeful Eye", 1, 1500, 2, [44, 44], {rx: 30, ry: 18},
    {item: "lantern_lure", area: "surface", time: "night"},
    {music: "boss_vigil", blood: ["#ffe890", "#fff8d0", "#e8c050"], palette: [[1, 0.85, 0.4], [0.7, 0.5, 1], [1, 0.3, 0.25]],
      lines: {start: "Something above you opens one very large eye.", phase2: "Vigil turns violet. Lights circle it.", phase3: "Vigil goes red and stops blinking.", win: "Vigil shuts its eye. The night goes quiet.", lose: "Vigil drifts off into the dark."}}),
  tunnelmaw: boss("tunnelmaw", "Tunnelmaw", "the Burrowing Wyrm", 2, 2600, 6, [30, 30], {rx: 30, ry: 20},
    {item: "rumbling_lure", area: "underground", time: "any"},
    {music: "boss_tunnelmaw", blood: ["#8a6a3a", "#b89258", "#c8d060"], palette: [[0.8, 0.6, 0.35], [0.7, 0.9, 0.3], [1, 0.5, 0.2]], segments: 24,
      lines: {start: "The ground hums. Something very long is coming.", phase2: "Tunnelmaw spits acid and starts to coil.", phase3: "Tunnelmaw slams the floor. The stone rings.", win: "Tunnelmaw goes still, in many pieces.", lose: "Tunnelmaw sinks back into the rock."}}),
  amberwing: boss("amberwing", "Queen Amberwing", "Queen of the Hive", 3, 3400, 8, [56, 48], {rx: 20, ry: 10},
    {item: "royal_jelly_lure", area: "amberhive", time: "any"},
    {music: "boss_amberwing", blood: ["#f2c04a", "#ffe890", "#b8861a"], palette: [[1, 0.8, 0.3], [1, 0.55, 0.15], [1, 0.3, 0.2]], parts: {guard: 600},
      lines: {start: "A buzz that you feel in your teeth. The queen arrives.", phase2: "Two guards fold in around the queen.", phase3: "The queen goes red and the whole hive hums.", win: "The queen falls. The hive goes quiet and sticky.", lose: "The queen retreats into the comb."}}),
  rimeheart: boss("rimeheart", "Rimeheart", "the Frozen Colossus", 4, 5200, 80, [64, 88], {rx: 28, ry: 18},
    {item: "frostheart_idol", area: "frost", time: "any"},
    {music: "boss_rimeheart", blood: ["#d8f8ff", "#9ee8ff", "#ffffff"], palette: [[0.7, 0.9, 1], [0.5, 0.7, 1], [0.9, 1, 1]],
      lines: {start: "The snow shifts. Something stands up.", phase2: "A blizzard rolls in around Rimeheart.", phase3: "Rimeheart cracks. White light leaks out.", win: "Rimeheart shatters into slow, falling frost.", lose: "Rimeheart sinks into the snow."}}),
  gearwright: boss("gearwright", "Gearwright", "the Clockwork Foreman", 5, 4200, 85, [56, 56], {rx: 28, ry: 18},
    {item: "cogwork_beacon", area: null, time: "night"},
    {music: "boss_gearwright", blood: ["#e6b25c", "#9aa0a8", "#ffd070"], palette: [[1, 0.8, 0.4], [1, 0.55, 0.2], [1, 0.25, 0.15]], parts: {saw_arm: 1800, cannon_arm: 1800},
      lines: {start: "Gears grind overhead. The foreman has clocked in.", phase2: "Gearwright overclocks. Everything speeds up.", phase3: "Gearwright is running hot. Steam everywhere.", win: "Gearwright winds down with one long groan.", lose: "Gearwright clocks out and drifts away."}}),
  pyrrhos: boss("pyrrhos", "Pyrrhos", "Warden of the Cinderdeep", 6, 7600, 130, [44, 84], {rx: 11, ry: 17},
    {item: "warden_brand", area: "cinderdeep", time: "any", via: "lava"},
    {damage: scaledDamage(6, PYRRHOS_DAMAGE_SHARE), music: "boss_pyrrhos", blood: ["#ff7a3a", "#ffd070", "#5a2a26"], palette: [[1, 0.55, 0.2], [1, 0.9, 0.6], [1, 0.2, 0.15]], parts: {shield: 900},
      lines: {start: "The lava parts. The Warden climbs out, sword first.", phase2: "The floor glows. The lava is coming up.", phase3: "Pyrrhos burns white and raises his shield.", win: "Pyrrhos kneels. The flames go out one by one.", lose: "Pyrrhos sinks back into the lava."}}),
  sovereign: boss("sovereign", "The Hollow Sovereign", "Crown of Nothing", 7, 9000, 100, [64, 48], {rx: 31, ry: 5.5},
    {item: "sovereign_idol", area: "vault_altar", time: "any"},
    {arenaShift: 1, music: "boss_sovereign", blood: ["#e8e0ff", "#b8aef0", "#5a5690"], palette: [[0.8, 0.8, 1], [0.7, 0.5, 1], [1, 1, 1]], parts: {hand: 3500},
      lines: {start: "Two hands and a crown rise from the altar. Nothing is under the crown.", phase2: "The crown shines. Stars fall.", phase3: "The hands are gone. The crown cracks and the face behind it is a hole.", win: "The crown drops. Light comes back to the vault.", lose: "The Sovereign fades into the dark."}}),
};

export const BOSS_KEYS = Object.keys(BOSSES);

/**
 * Pure function. The whole health pool of a boss: its own hit points plus every part pool (hands, arms), counted per part instance.
 *
 * @example totalPool(BOSSES.gearwright) // 7800 (core 4200, two arms 1800 each)
 * @example totalPool(BOSSES.vigil) // 1500
 */
export function totalPool(def) {
  const counts = {saw_arm: 1, cannon_arm: 1, hand: 2};
  let total = def.hp;
  for (const [name, hp] of Object.entries(def.parts ?? {})) total += hp * (counts[name] ?? 0);
  return total;
}

/**
 * Query. Check the table against data/drops.js: every boss needs a drop entry whose bag matches. Returns problems (empty when fine).
 *
 * @example bossDataProblems() // []
 */
export function bossDataProblems() {
  const problems = [];
  for (const def of Object.values(BOSSES)) {
    const entry = DROPS[def.drops.table];
    if (!entry) { problems.push(`${def.key}: no DROPS entry`); continue; }
    if (entry.bag !== def.drops.bag) problems.push(`${def.key}: DROPS bag is ${entry.bag}, boss table says ${def.drops.bag}`);
    if (!entry.rolls.some(r => r.item === def.drops.trophy)) problems.push(`${def.key}: DROPS has no ${def.drops.trophy}`);
  }
  return problems;
}
