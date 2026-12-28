/**
 * Where a hostile creature is found, for the field guide (sundries/fieldguide.js `creatureEntry`): the spawn audit's records (enemies/audit.js) built once from the live tables.
 */
import {KINDS, CAVE_FALLBACK} from "../mobs.js";
import {BIOMES} from "../biomes.js";
import {BIOMES as DEEP_BIOMES} from "../deep/biomes/index.js";
import {CAVE_POOLS} from "./index.js";
import {NEST} from "./caves.js";
import {CREWS} from "../deep/biomes/crews.js";
import {BESTIARY} from "../bestiary/index.js";
import {ZOMBIE_MIX} from "../plague/rules.js";
import {channelsOf, foundLines, elsewhereOf} from "./audit.js";

let channels = null;

/**
 * Query (builds the tables on first use). The guide lines of where a kind lives and how common it is there; nothing for a creature that is not hostile or has no row.
 * @param {string} kind @returns {string[]}
 * @example foundOf("zombie") // ["Found at night in: Clover Flats, Brindle Woods, ... (Common)"]
 * @example foundOf("sheep") // []
 */
export function foundOf(kind) {
  if (!KINDS[kind]?.hostile && kind !== "spore_balloon") return [];
  channels ??= channelsOf({biomes: BIOMES, cavePools: CAVE_POOLS, fallback: CAVE_FALLBACK, deepBiomes: DEEP_BIOMES, nests: NEST.kinds, nestShare: NEST.share, crews: CREWS,
    habitats: Object.fromEntries(Object.entries(BESTIARY).map(([k, e]) => [k, e.def])), plague: ZOMBIE_MIX});
  return foundLines(channels.get(kind), elsewhereOf(kind));
}
