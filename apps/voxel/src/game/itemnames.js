/**
 * Standard display names (owner msg 193: "if the names are different between Minecraft and Terraria, people may also get confused and not
 * even know they're there. So, try to conform to some standards"). Things we first named ourselves (a pail, a spade, a whetwheel) show the
 * name every sandbox game uses. Item and block keys never change (saves store them); the name the key had before becomes a search alias,
 * and so do the names a player of one game knows the thing by (EXTRA_ALIASES). The table of what was renamed and why is
 * agents/reports/voxel-item-gaps.md, section 1.
 *
 * Applied once, at the end of items.js, to the block registry and the item registry together (a block item copies its block's name when
 * it is registered, so both must change).
 */

/** Key to standard name, for single things. */
export const STANDARD_NAMES = {
  pail: "Bucket", water_pail: "Water Bucket", lava_pail: "Lava Bucket",
  reel_hook: "Grappling Hook", pointer: "Compass", wayfarer_map: "Map", diving_helm: "Diving Helmet", hide: "Leather", chop: "Raw Meat", grilled_chop: "Cooked Meat",
  tuft: "Wool",
  kiln: "Furnace", whetwheel: "Grindstone", stone_saw: "Stonecutter", fletch_bench: "Fletching Table", map_table: "Cartography Table", compost_bin: "Composter",
  tinker_table: "Smithing Table", crate: "Chest", cot: "Bed", mine_cart: "Minecart", blast_keg: "TNT", web: "Cobweb", coal_ore: "Coal Ore", bedrock: "Bedrock",
};

/** Armour slot suffix (the item key ends with it) to the standard piece name. */
export const ARMOR_PIECE_NAMES = {cap: "Helmet", vest: "Chestplate", legs: "Leggings", boots: "Boots"};
/** Armour tier key to the material word in its names (hide is leather). */
export const ARMOR_TIER_WORDS = {hide: "Leather", copper: "Copper", iron: "Iron", slag: "Slag", crystal: "Crystal"};
/** Tool kind suffix (the item key ends with it) to the standard tool name. */
export const TOOL_NAMES = {hatchet: "Axe", spade: "Shovel", mallet: "Hammer"};

/** Names a player of one game knows a thing by, as extra search words (not shown). */
export const EXTRA_ALIASES = {
  workbench: ["crafting table"], kiln: ["smelter", "smelting"], leaf_glider: ["wings", "glider", "parachute"], reel_hook: ["grapple"],
  pointer: ["spawn compass"], blast_keg: ["dynamite", "explosive", "bomb"], jelly_block: ["slime block"], syrup_block: ["honey block"], jelly: ["slimeball"],
  cot: ["bedroll", "sleeping bag"], crate: ["storage"], glow_stick: ["glowstick"], mine_rail_x: ["rails"], track_x: ["rails"], hay_bale: ["hay"],
  fin_boots: ["flippers"], spring_boots: ["lucky horseshoe", "feather fall"], sig_lever: ["lever"],
};

/**
 * Pure function. The standard name of every key that gets one, from the tables above and the tier lists.
 *
 * @param {Array<{key: string, name: string}>} tiers - items.js TIERS (tool tiers: key and display word)
 * @param {Array<string>} armorTierKeys - armour tier keys (ARMOR_TIER_WORDS keys)
 * @returns {Record<string, string>}
 *
 * @example standardNames([{key: "iron", name: "Iron"}], ["iron"]).iron_spade // "Iron Shovel"
 * @example standardNames([], ["hide"]).hide_vest // "Leather Chestplate"
 * @example standardNames([], []).pail // "Bucket"
 */
export function standardNames(tiers, armorTierKeys) {
  const names = {...STANDARD_NAMES};
  for (const t of tiers) for (const [suffix, tool] of Object.entries(TOOL_NAMES)) names[`${t.key}_${suffix}`] = `${t.name} ${tool}`;
  for (const k of armorTierKeys) for (const [suffix, piece] of Object.entries(ARMOR_PIECE_NAMES)) names[`${k}_${suffix}`] = `${ARMOR_TIER_WORDS[k]} ${piece}`;
  names.crystal_cap = "Crystal Helmet";
  return names;
}

/**
 * Pure function. The name with every "Fluff" turned into "Wool" (fluff blocks are wool). A name without it comes back the same.
 *
 * @example woolName("White Fluff Slab") // "White Wool Slab"
 * @example woolName("Stone") // "Stone"
 */
export const woolName = name => name.replace(/\bFluff\b/g, "Wool");

/**
 * Command. Renames items and blocks to their standard names and records the old names as search aliases (`aliases` on the definitions).
 * Throws when a key in STANDARD_NAMES or EXTRA_ALIASES matches neither an item nor a block, so a typo cannot pass silently (the generated
 * tool and armour names skip the keys a family does not have).
 *
 * @param {{items: Array<object|null>, blocks: Array<object>, ITEM: Record<string, number>, ID: Record<string, number>, TIERS: Array<{key: string, name: string}>}} registry
 */
export function applyStandardNames({items, blocks, ITEM, ID, TIERS}) {
  const names = standardNames(TIERS, Object.keys(ARMOR_TIER_WORDS)), exists = key => items[ITEM[key]] || blocks[ID[key]];
  for (const key of Object.keys(names)) if (!(key in STANDARD_NAMES) && !exists(key)) delete names[key]; // a tier family has gaps (mallets start at iron)
  for (const d of [...items, ...blocks]) if (d && /\bFluff\b/.test(d.name) && d.key !== "tuft") names[d.key] ??= woolName(d.name);
  const rename = (def, name, extra) => {
    if (!def) return;
    const old = def.name;
    if (old !== name) def.aliases = [...(def.aliases ?? []), old.toLowerCase()];
    if (extra) def.aliases = [...(def.aliases ?? []), ...extra];
    def.name = name;
  };
  for (const [key, name] of Object.entries(names)) {
    const item = items[ITEM[key]], block = blocks[ID[key]];
    if (!item && !block) throw new Error(`itemnames: no item or block with key ${key}`);
    rename(item, name, EXTRA_ALIASES[key]); rename(block, name, EXTRA_ALIASES[key]);
  }
  for (const [key, extra] of Object.entries(EXTRA_ALIASES)) {
    if (key in names) continue;
    const item = items[ITEM[key]], block = blocks[ID[key]];
    if (!item && !block) throw new Error(`itemnames: no item or block with key ${key}`);
    rename(item, item?.name ?? block.name, extra); rename(block, block?.name ?? item.name, extra);
  }
}
