/**
 * The Field Guide pages of the dungeons: one page per kind (its traps, boss and relics), the tiers, and the Delve Key. A page is a "?" until you
 * have been in a dungeon of that kind (or carry a Delve Key), then it shows plain facts read from the same tables the generator uses (kinds.js,
 * encounters.js, tier.js), so the guide never disagrees with the game. Shown as the Field Guide's "Dungeons" section (sundries/fieldguide.js).
 */
import {KINDS} from "./kinds.js";
import {kindIsBuilt} from "./rooms/index.js";
import {BOSS_OF, MINI_OF} from "./encounters.js";
import {OLD_LANDS} from "./constants.js";
import {TIERS, TIER_STEP, DELVE_KEY} from "./tier.js";

/** What each trap id of kinds.js is called in the guide. */
const TRAP_NAMES = {darts: "dart walls", crumble: "crumbling floors", boulder: "rolling boulders", blade: "swinging blades", spikes: "spike floors", grinder: "grinding rams", icicle: "falling icicles", slide: "ice floors", vent: "updrafts"};

/** Pure function. Words joined for a list. @example listOf(["a", "b", "c"]) // "a, b and c" */
const listOf = words => words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

/**
 * Pure function. The pages of the dungeons.
 *
 * @param {(kind: string) => string} kindName - creature kind -> its name
 * @returns {{key: string, name: string, icon: string, blurb: string, facts: string[]}[]} `icon` is the item key of the page's picture: the first relic of the kind
 *
 * @example dungeonEntries(k => k)[0].key // "vine"
 * @example dungeonEntries(k => k).find(e => e.key === "tiers").facts[0] // "Tier 1 within 2500 blocks of the start"
 * @example dungeonEntries(k => k)[0].facts.some(f => f.startsWith("Boss: moss_colossus")) // true
 */
export function dungeonEntries(kindName) {
  const kinds = KINDS.filter(kindIsBuilt).map(k => ({
    key: k.id, name: k.name, icon: k.relics[0][0],
    blurb: `A ${k.name.toLowerCase()} under the ground. Rooms of traps lead down to a vault with a boss and a relic.`,
    facts: [`Traps: ${listOf(k.traps.map(t => TRAP_NAMES[t]))}`, `${k.levels[1]} levels at most, danger ${k.danger} on the first`, `Boss: ${kindName(BOSS_OF[k.id])}`, `Guard: ${kindName(MINI_OF[k.id])}`, `Relics: ${listOf(k.relics.map(r => r[1]))}`],
  }));
  return [
    ...kinds,
    {key: "tiers", name: "Tiers", icon: kinds[0].icon, blurb: "The farther a dungeon is from where you began, the tougher its creatures and the better its chests.",
      facts: [`Tier 1 within ${OLD_LANDS} blocks of the start`, `One more tier every ${TIER_STEP} blocks, up to tier ${TIERS}`, "More creatures, more health, and rarer loot at each tier", "The Places menu lists the nearest dungeon of each kind"]},
    {key: "delve", name: "Delve Key", icon: DELVE_KEY, blurb: "A key you carry in, and keep. Each one makes the dungeon harder and richer.",
      facts: ["Carry several: the effects add up", "Make it at a bench from a Temple Key, coins and glow dust", "Rare drops from bosses and chests get likelier"]},
  ];
}

/**
 * Query. The page keys that apply right now: the kind of the dungeon the player is in, the tiers page inside any dungeon, and the Delve Key page
 * while one is carried.
 *
 * @param {{vast: {dungeons: {site: {kind: string}|null, delve: {delveLevel: () => number}}}}} g - the game
 * @returns {Set<string>}
 */
export function dungeonSightings(g) {
  const keys = new Set(), {site, delve} = g.vast.dungeons;
  if (site) { keys.add(site.kind); keys.add("tiers"); }
  if (delve.delveLevel() > 0) keys.add("delve");
  return keys;
}
