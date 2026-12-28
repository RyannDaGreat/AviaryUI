/**
 * Who owns each container table, and why. One row per loot table (loot.js TABLES), in the same order as the tables of loot.js. Plain data (loot.js reads `needs`, the loot tests read the rest).
 * See agents/reports/loot295_rules.md for the rules these rows are held to.
 *
 *   themes  the owners of the place (vocabulary: itemthemes.js). The table may hold an item only if it shares a theme.
 *   tier    the rarity ceiling of the place, by danger, depth, distance and effort: 1 a roadside crate, 2 a hidden stash, 3 a guarded vault, 4 a boss hoard, 5 a unique prize.
 *   size    how full the container is: "small" 1 to 5 stacks, "medium" 2 to 8, "large" 3 to 12 (rules.js STACKS_BY_SIZE); "empty" for storage the player builds.
 *   needs   guaranteed basics the player would need here (loot.js adds one stack of each: light, food, heal), for places far from help.
 *   unique  items of tier 5 that this place may hold on purpose (nothing else may hold a tier 5 item).
 *   always  items the place holds every time on purpose (the relic); they do not count toward the chance rule R5.
 *   why     the story of the place in one line: who built it and what they would own.
 */

/** The guaranteed basics a place may ask for in `needs`. A row is [item key, least, most, weight]. */
export const NEED_ROWS = {
  light: [["torch", 4, 8, 3], ["glow_stick", 2, 4, 2]],
  food: [["trail_loaf", 2, 4, 3], ["berries", 3, 6, 2]],
  heal: [["bandage", 1, 3, 1]],
};

/**
 * Pure function. The loot rolls of a place's `needs`: one stack from each need, always.
 *
 * @param {string[]|undefined} needs - names from NEED_ROWS
 * @returns {Array<{rows: Array, least: number, spread: number}>}
 * @example needRolls(["food"]).length // 1
 * @example needRolls(undefined) // []
 */
export const needRolls = needs => (needs ?? []).map(name => {
  if (!NEED_ROWS[name]) throw new Error(`loot needs: unknown need "${name}"`);
  return {rows: NEED_ROWS[name], least: 1, spread: 1};
});

/** @type {Record<string, {themes: string, tier: number, size: string, needs?: string[], unique?: string[], always?: string[], why: string}>} */
export const PLACES = {
  crate: {themes: "basic wild miner", tier: 1, size: "large", why: "Storage Crates are set dressing in camps, mines, shops and ships: plain supplies, never a find."},
  vault: {themes: "wealth basic scholar sea home", tier: 2, size: "large", why: "The old chest of a house, maze or ruin with no story of its own: coins, keepsakes, a lamp, a map scrap."},
  urn: {themes: "wealth holy scholar", tier: 2, size: "small", why: "An old urn holds what mourners and travellers left in it: a few coins and small keepsakes."},
  treasure: {themes: "wealth sea scholar", tier: 3, size: "large", why: "A treasure map's buried chest: a purse of coins, gems and keepsakes; effort is the price, so it is the richest plain chest."},
  household: {themes: "home basic", tier: 1, size: "small", why: "Wardrobes and nightstands hold cloth, dyes and small change."},
  pantry: {themes: "home food basic", tier: 2, size: "small", why: "Kitchens and fridges hold food."},
  flatpack: {themes: "furniture", tier: 1, size: "small", why: "A flat-pack parcel in the warehouse holds one piece of furniture."},
  none: {themes: "", tier: 1, size: "empty", why: "Storage the player builds starts empty."},
  keep: {themes: "wealth forge basic scholar military", tier: 3, size: "large", needs: ["light"], why: "Vesper Keep's lived-in chests: coins, iron, light and a little gear of its garrison."},
  keep_key: {themes: "wealth forge basic scholar military", tier: 3, size: "medium", why: "The steward's chest: the brass key and a few supplies."},
  keep_treasure: {themes: "wealth forge crystal scholar military food", tier: 3, size: "large", why: "The treasury under the boss hall: coins, gems, shards and the garrison's best iron."},
  footlocker: {themes: "military basic wild", tier: 2, size: "medium", why: "A soldier's trunk: field supplies."},
  glovebox: {themes: "military basic wild", tier: 1, size: "small", why: "A vehicle's glovebox: a few rounds and a bandage."},
  ammo: {themes: "military", tier: 3, size: "medium", why: "An ammo crate holds ammunition of the common kinds."},
  gun_rack: {themes: "military", tier: 3, size: "medium", why: "A gun rack: common sidearms and shoulder guns with their rounds."},
  shop: {themes: "military", tier: 3, size: "medium", why: "A gun shop's stock: a gun or two and matching ammunition."},
  police: {themes: "military scholar wealth", tier: 3, size: "medium", why: "A police evidence locker: sidearms, shells, a vest and the odd confiscated trinket."},
  desk: {themes: "scholar wealth military", tier: 2, size: "small", why: "An office desk: keys, papers and a purse."},
  keybox: {themes: "scholar wealth military", tier: 2, size: "small", why: "The officer's locker: always the armoury key."},
  armoury: {themes: "military", tier: 3, size: "large", why: "Locked armoury crates hold the army's long and heavy guns."},
  depot: {themes: "military forge miner basic", tier: 3, size: "large", why: "A depot crate: fuel, shells and metal, sometimes a heavy gun."},
  dungeon_1: {themes: "basic forge wealth scholar wild miner undead tech", tier: 2, size: "large", needs: ["light"], why: "An Old Chest in a shallow dungeon: supplies and some metal."},
  dungeon_2: {themes: "basic forge wealth scholar wild miner undead tech", tier: 3, size: "large", needs: ["light"], why: "A Gilded Chest in a deeper dungeon: good tools and arms."},
  dungeon_key: {themes: "basic scholar", tier: 2, size: "medium", why: "The chest that holds the dungeon key."},
  dungeon_3: {themes: "basic forge wealth scholar wild miner undead tech crystal", tier: 4, size: "large", needs: ["light"], why: "A Relic Chest at the bottom of a dungeon: relic arms and gems, never a Portal Gun (that is a lab's work)."},
  moon_sample: {themes: "moon crystal tech optics", tier: 3, size: "small", why: "A Moon sample capsule: what the Moon gives (glass, ice, dust), nothing brought from Earth."},
  glider_rack: {themes: "tech", tier: 2, size: "small", why: "Folded wings on a summit rack: gliders only."},
  lunar_cache: {themes: "moon tech basic crystal miner forge", tier: 3, size: "large", why: "A supply box left in a lunar tube: light, metal, moon finds and radiation gear."},
  pirate_haul: {themes: "sea wealth tech military forge optics", tier: 5, size: "medium", unique: ["portal_gun"], why: "A wrecked raider's canister: loot, ammunition, things taken from other ships; once in a great while a real prize."},
  vampire_crypt: {themes: "undead wealth scholar holy basic forge", tier: 3, size: "medium", needs: ["light"], why: "A coffin: remains, keepsakes and a little light for the visitor."},
  cinder_keep: {themes: "cinder forge basic wealth undead scholar", tier: 3, size: "medium", why: "The Cinderlands' reliquary: ember metal, glowcaps, keepsakes."},
  front_supply: {themes: "military", tier: 2, size: "medium", why: "A supply drop at the Front: ammunition and medicine."},
  front_mess: {themes: "food military basic", tier: 2, size: "medium", why: "A field kitchen: food, some medicine, a few rounds."},
  front_cache: {themes: "military basic wild", tier: 3, size: "large", why: "A field cache: sidearms, light ammunition, a blade."},
  front_armoury: {themes: "military tech wild", tier: 4, size: "huge", why: "The armoury: main guns, every ammunition kind, attachments, light armour."},
  front_heavy: {themes: "military tech wild", tier: 4, size: "huge", why: "Heavy crates: machine guns, launchers, heavy armour."},
  front_officer: {themes: "military", tier: 4, size: "medium", why: "The officer's footlocker: a good sidearm, a medkit, the armoury key, a recon set."},
  hoard: {themes: "wealth sea scholar crystal forge wild miner tech", tier: 3, size: "large", why: "A lair's hoard: coins, trinkets and gems the creature gathered, a tool or two taken from travellers."},
  maze_cache: {themes: "fungal basic scholar crystal", tier: 3, size: "medium", needs: ["light"], why: "A Spore Maze cache: lights, spores and what lost travellers carried."},
  cocoon: {themes: "spider undead basic", tier: 1, size: "small", why: "A spider's pantry: string, bones, a few coins."},
  cocoon_victim: {themes: "basic wealth wild forge miner scholar tech", tier: 3, size: "medium", why: "A cocooned traveller's pack: coins, supplies, a tool."},
  pharaoh: {themes: "wealth holy crystal forge scholar", tier: 5, size: "small", unique: ["sun_crown"], always: ["sun_crown"], why: "The sarcophagus of the Column Hall: the Sun Crown (the relic, always), gold and gems."},
  bandit_stash: {themes: "wealth sea basic forge wild military", tier: 3, size: "medium", why: "A bandit strongbox: the take, plain goods, a stolen weapon."},
  smuggler: {themes: "wealth sea scholar moon crystal basic", tier: 3, size: "medium", why: "A smuggler's cache: small valuable goods, tide coins, sometimes a map."},
  cult: {themes: "holy wealth crystal undead tech fungal", tier: 3, size: "small", why: "A cult altar: offerings of bones, idols and stones."},
  dig_site: {themes: "fossil miner basic wealth", tier: 3, size: "medium", why: "A fossil hunter's field crate: brush, light, rope, finds and tools for the dig."},
  picnic: {themes: "food basic fungal wealth", tier: 2, size: "small", why: "A picnic hamper in the Moon Meadow: packed food and meadow gifts."},
  potter_pot: {themes: "craft wealth", tier: 1, size: "small", why: "A potter's pot: bricks, pots, clay and a coin or two."},
  clockwork_vault: {themes: "clock forge wealth basic tech", tier: 3, size: "medium", needs: ["light"], why: "The brass chests of the clock hall hold what the keepers of the machine owned: brass and iron, a mechanic's tools, a few coins."},
  cathedral_relics: {themes: "holy wealth scholar sea", tier: 3, size: "medium", why: "The Flooded Cathedral's reliquary and high altar: relics, offerings, tide coins and pages of the cloister."},
  chapel_offerings: {themes: "holy wealth crystal", tier: 2, size: "small", why: "The salt chapel's altar chest: small offerings left by travellers of the salt road."},
  ossuary_hoard: {themes: "undead wealth forge scholar holy", tier: 3, size: "medium", why: "The Ossuary's bone chests: remains, old iron, keepsakes and coins of whoever ruled the dead."},
  shelf_house: {themes: "scholar home", tier: 1, size: "small", why: "A bookshelf in a house: a few household books, an almanac, perhaps a blank book (shelves/tables.js)."},
  shelf_school: {themes: "scholar home", tier: 1, size: "medium", why: "A bookshelf in a schoolroom: textbooks and blank books to write in."},
  shelf_study: {themes: "scholar", tier: 2, size: "medium", why: "A tome shelf or a bookshelf in a study, keep or wizard's room: lore, old pages, a blank book."},
  shelf_library: {themes: "scholar home", tier: 2, size: "huge", why: "A bookshelf in a library, where shelves stand in crowds: many books of every kind."},
  wild_camp: {themes: "wild basic miner", tier: 2, size: "large", why: "A trapper's stores: food, hide, rope, a hand tool."},
  wild_wreck: {themes: "sea wealth scholar basic", tier: 2, size: "large", why: "The hold of a beached wreck: coins, powder, rope, a compass."},
  wild_ruin: {themes: "wealth scholar fungal forge", tier: 2, size: "medium", why: "Old foundations: small things left under the stones."},
  giant_rest: {themes: "giant basic wild wealth scholar", tier: 2, size: "medium", why: "Down the side of a hall giant's rest seat: what fell out of a pocket (a coin, crumbs, thread, a pencil stub, a torn page)."},
  giant_throne: {themes: "giant basic wealth scholar", tier: 3, size: "medium", why: "The old giants' seat: what the old ones left and the young ones keep adding, with maps and a magic bean."},
  backrooms_reel: {themes: "backrooms basic", tier: 2, size: "small", why: "The box the Survey left beside each level's reel: the reel itself, and a drink or a tool for whoever comes after."},
  backrooms_outpost: {themes: "backrooms basic", tier: 1, size: "small", why: "A safe room in the Backrooms (a lamp, a sofa, a chest): what a wanderer leaves for the next one through."},
  wild_ship: {themes: "tech forge miner optics basic", tier: 5, size: "large", unique: ["portal_gun"], why: "A crashed ship: salvage of a machine from far away; the one wild place that may hold a Portal Gun."},
};

/**
 * Creatures allowed to drop a mined stone (sunstone or frostgem), each with the reason. Every other creature drops its own body and what it hoards: nobody carries the parts of a Portal Gun.
 * Lenses, lens fragments, Portal Guns, coils and cannons are never dropped (tests/loot_rules.mjs).
 */
export const GEM_BEARERS = {
  scarab_matriarch: "a desert beetle queen: sunstone like the sun-baked dunes",
  cinder_dragon: "a dragon's hoard: sunstone",
  pirate_captain: "loot on a pirate captain",
  slagheart: "a slag hulk with a sunstone heart",
  stone_guardian: "the keeper of a sun altar",
  temple_guardian: "a statue in a light shaft",
  fire_elemental: "fire made solid",
  cinder_colossus: "a slag giant of the deep",
  gale_herald: "a cold wind spirit: frostgem",
  rime_stag: "a stag of ice",
  dripfang: "an ice cave creature: a chip of frostgem",
  rime_lurker: "an ice cave creature: a chip of frostgem",
  frost_hulk: "a giant of blue ice",
  prism_golem: "a golem of crystal",
};
