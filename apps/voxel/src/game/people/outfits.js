/**
 * Outfit sets: coherent clothes for a trade, a belief or a way of life. An outfit is NOT a random mix of parts. Each one names the garments that go together
 * (every field a list to pick one from, or `{f, m}` lists for the feminine and masculine cut), the colour families the garments come in, and `why`: who wears it,
 * what job or belief it shows, and where they live. Everyone of a trade wears its set; what differs from person to person is the pick inside the lists, the colour,
 * the hair, and the small quirks (appearance.js).
 *
 * Fields: id, name (plain common words), why, roles (job and shop words that choose it), clans (restricts it to clans of gnomes; omitted = all), wealth [lo, hi] (0 poor .. 1 rich),
 * weight (how common among everyday folk; 0 = only by role), ages (omitted = any), look {hat, top, bottom, apron, belt, boots, cape, scarf, glasses, bag, tool, badge, paint, sleeves, hair, beard},
 * colours {top, bottom, accent, hat, hat2, trim, boots, cape, apron, scarf, bag, belt, metal, wood}: each a list of #rrggbb.
 * The word "clan" for a hat means "the hat of the person's gnome clan" (CLAN_HATS).
 */

/** Pure function. A {f, m} pair from two lists (or one list for both). @example cut(["a"], ["b"]) // {f: ["a"], m: ["b"]} */
const cut = (f, m = f) => ({f, m});

/** Colour families used by the outfits. */
const C = {
  earth: ["#8a6a3a", "#7a5a34", "#9a7a4a", "#6a5a3a"], green: ["#58783a", "#3a7a4a", "#6a8a3a", "#4a6a3a"], blue: ["#3a6fc4", "#34506a", "#4a7aaa", "#2a4a7a"],
  red: ["#c4483a", "#a8362e", "#c8602e", "#9a3a3a"], cream: ["#f0eadc", "#e8dcc0", "#e0d4b0", "#f4efe4"], grey: ["#6a6a72", "#8a8f98", "#5a5a62", "#7a7e86"],
  dark: ["#2a2a34", "#3a2e32", "#2e3a3a", "#34303a"], purple: ["#6a4a8a", "#8a4ac4", "#5a3a7a", "#7a4a6a"], gold: ["#e8c040", "#d8a838", "#e0b848"],
  rust: ["#a8543a", "#8a4a2a", "#b86a3a"], olive: ["#4a5a3a", "#5a6a3a", "#4a5a40"], sand: ["#d8c088", "#c8a868", "#e0cc98"], white: ["#f4f0ea", "#ece8e0"],
  leather: ["#5a3a1a", "#6a4a2a", "#4a3220"], steel: ["#8a8f98", "#a0a6ae", "#7a8088"], bright: ["#e04a8a", "#4ac0d0", "#e8a02a", "#7ac04a", "#d84a3a", "#6a5ad8"],
  teal: ["#2f7f8a", "#3a8a7a", "#2a6a6a"], pink: ["#e8909a", "#d86a8a", "#e8a8b0"],
};

/** The hats of each gnome clan: worn by everyday folk, so a village reads as one clan from afar (design: econ295_F section 5.3). */
export const CLAN_HATS = {
  hill: ["floppy_cone", "floppy_cone", "bent_cone", "flat_cap"], forest: ["leaf_brim", "hood", "bent_cone", "flower_crown"], snow: ["bobble_beanie", "hood", "bobble_beanie"],
  dune: ["turban", "straw_wide", "fez", "turban"], marsh: ["mushroom_cap", "straw_wide", "sou_wester"], shore: ["flat_cap", "sailor_cap", "sou_wester", "flat_cap"], rock: ["miner_helmet", "hardhat", "pot_helm"],
};

/** Pure function. Builds an outfit row. */
const o = (id, name, why, roles, wealth, weight, look, colours, extra = {}) => ({id, name, why, roles, wealth, weight, look, colours, ...extra});

export const OUTFITS = [
  o("farmer", "Farmer", "Works the fields from dawn, so everything is made to be sun-proof and washable: a wide straw hat against the sun, a plain smock, sturdy boots and a rope belt. Lives in the farm cottages of the flats, the dells and the shore.",
    ["farmer", "shepherd_farm"], [0, 0.5], 3, {hat: ["straw_wide", "flat_cap", "bandana"], top: ["smock", "tunic", "shirt"], bottom: cut(["trousers", "long_skirt", "skirt"], ["trousers", "patched"]), belt: ["rope"], boots: ["boot", "clogs"], tool: ["pitchfork", "none", "pail"], sleeves: ["rolled", "long"]},
    {top: [...C.cream, ...C.earth], bottom: [...C.earth, ...C.green], accent: C.green, hat: C.sand, trim: C.earth, boots: C.leather, apron: C.cream}, {clans: ["hill", "shore", "marsh", "forest"]}),
  o("gardener", "Gardener", "Tends the flower beds and the herb rows of the village. Wears a flower crown or a bandana for the pollen, an apron with big pockets for seeds and shears, and green and pink to match the beds. Lives beside the village greens.",
    ["gardener"], [0.1, 0.6], 2, {hat: ["flower_crown", "bandana", "straw_wide"], top: ["tunic", "smock"], bottom: ["trousers", "skirt", "bloomers"], apron: ["pocket_apron"], belt: ["rope", "belt"], boots: ["clogs", "boot", "bare"], bag: ["basket", "none"], tool: ["pail", "none"], sleeves: ["rolled"]},
    {top: [...C.green, ...C.cream], bottom: C.earth, accent: C.pink, hat: [...C.pink, ...C.gold], hat2: C.pink, trim: C.green, apron: C.cream, boots: C.leather}),
  o("shepherd", "Shepherd", "Spends days out on the hills with the flock, so wears a long cloak against the wind, a hooded hat and carries a crook to catch a sheep by the leg. Lives in a hut at the edge of the pasture, in the flats, the peaks and the dunes.",
    ["shepherd"], [0, 0.4], 2, {hat: ["hood", "flat_cap", "clan"], top: ["tunic", "poncho"], bottom: ["trousers"], cape: ["long_cloak", "mantle"], belt: ["rope", "belt"], boots: ["boot", "tall_boot"], tool: ["crook"], bag: ["satchel", "pouch"]},
    {top: [...C.cream, ...C.earth], bottom: C.earth, accent: C.grey, cape: [...C.grey, ...C.earth, ...C.olive], hat: C.earth, trim: C.cream, boots: C.leather, bag: C.leather, wood: C.leather}),
  o("hunter", "Hunter", "Lives in the woods and has to be hard to see: greens and browns, a hood, a quiver and soft boots that make no noise. Sells meat and hides to the village. Lives at the forest edge, in the weald and the taiga.",
    ["hunter", "ranger", "forager"], [0, 0.5], 2, {hat: ["hood", "leaf_brim", "bandana"], top: ["jacket", "tunic", "poncho"], bottom: ["trousers"], cape: ["short_cape", "none"], belt: ["wide_leather", "belt"], boots: ["tall_boot", "boot"], bag: ["quiver", "satchel"], tool: ["none", "spear"]},
    {top: [...C.green, ...C.olive], bottom: C.earth, accent: C.olive, hat: [...C.green, ...C.olive], cape: [...C.green, ...C.earth], trim: C.leather, boots: C.leather, bag: C.leather}, {clans: ["forest", "snow", "hill", "rock"]}),
  o("fisher", "Fisher", "Out on the water before sunrise, so a wool jersey against the cold, a waterproof sou'wester for the spray and tall wellies for the shallows. Lives in the shore huts and the marsh stilt houses.",
    ["fisher", "angler"], [0, 0.4], 3, {hat: ["sou_wester", "flat_cap", "sailor_cap"], top: ["jersey", "jacket"], bottom: ["trousers"], belt: ["rope", "belt"], boots: ["wellies", "boot"], tool: ["net", "none", "pail"], bag: ["none", "pouch"]},
    {top: [...C.blue, ...C.cream], bottom: [...C.grey, ...C.dark], accent: C.red, hat: [...C.gold, ...C.blue], hat2: C.red, trim: C.cream, boots: C.leather}, {clans: ["shore", "marsh", "hill"]}),
  o("sailor", "Sailor", "Signs on to ships and boats, so wears the ship's navy and white stripes, a neckerchief to wipe sweat and a knit cap. Many have a tattoo for a voyage. Lives at the harbour and the shore.",
    ["sailor", "deckhand", "boatman"], [0, 0.5], 1, {hat: ["sailor_cap", "bandana", "flat_cap"], top: ["jersey", "shirt"], bottom: ["trousers"], belt: ["rope", "belt"], boots: ["boot", "bare"], scarf: ["neckerchief"], tool: ["none"]},
    {top: [...C.cream, ...C.white], bottom: C.blue, accent: C.blue, hat: [...C.white, ...C.blue], hat2: C.blue, scarf: C.red, trim: C.red, boots: C.leather}, {clans: ["shore", "marsh"]}),
  o("baker", "Baker", "Up at three to light the oven, so wears white that shows no flour, a tall toque to keep hair out of the dough, and an apron. Flour on the face gives the job away. Lives above the bakery on the village square.",
    ["baker", "bakery"], [0.2, 0.7], 2, {hat: ["toque", "coif"], top: ["smock", "shirt"], bottom: ["trousers", "skirt"], apron: ["long_apron", "apron"], belt: ["none"], boots: ["shoes", "clogs"], tool: ["peel", "none"], paint: ["flour", "none"], sleeves: ["rolled"]},
    {top: C.cream, bottom: C.grey, accent: C.red, hat: C.white, apron: C.white, trim: C.sand, boots: C.leather, wood: C.leather}),
  o("cook", "Cook", "Feeds the inn and the festival tables, in a toque, a spotted apron and rolled sleeves, with a ladle in hand. Keeps the sleeves rolled because of the stove. Works at the tavern, the market food stalls and the big houses.",
    ["cook", "innkeeper", "tavern", "grocer"], [0.2, 0.7], 2, {hat: ["toque", "bandana", "coif"], top: ["smock", "shirt"], bottom: ["trousers", "long_skirt"], apron: ["long_apron", "pocket_apron"], boots: ["shoes", "clogs"], tool: ["ladle"], sleeves: ["rolled"]},
    {top: [...C.red, ...C.cream], bottom: C.grey, accent: C.red, hat: C.white, apron: C.white, trim: C.red, boots: C.leather}),
  o("blacksmith", "Blacksmith", "Hammers hot metal all day, so wears a thick leather apron against sparks, bare forearms because sleeves catch fire, heavy boots and a soot-stained face. Lives by the forge on the edge of the village or in the mountain halls.",
    ["smith", "blacksmith", "forge", "armory", "weaponsmith"], [0.2, 0.8], 2, {hat: ["bandana", "none", "pot_helm"], top: ["shirt", "tunic"], bottom: ["trousers"], apron: ["leather_apron"], belt: ["tool_belt", "wide_leather"], boots: ["tall_boot", "boot"], tool: ["hammer"], paint: ["soot"], sleeves: ["rolled"]},
    {top: [...C.grey, ...C.rust], bottom: C.dark, accent: C.leather, hat: C.red, trim: C.rust, boots: C.leather, metal: C.steel}, {clans: ["rock", "hill", "snow", "dune"]}),
  o("miner", "Miner", "Works underground by lamp, so a hard helmet with a lamp, a heavy jacket, thick boots and soot on the cheeks. Spends the day with a pick at the rock face. Lives in the mine camps and the rock gnome halls.",
    ["miner", "tunneller", "digger"], [0, 0.4], 2, {hat: ["miner_helmet", "hardhat"], top: ["jacket", "tunic"], bottom: ["trousers", "patched"], belt: ["wide_leather", "tool_belt"], boots: ["tall_boot", "boot"], tool: ["pick"], paint: ["soot", "none"], bag: ["backpack", "pouch", "none"]},
    {top: [...C.earth, ...C.rust], bottom: [...C.dark, ...C.earth], accent: C.leather, hat: [...C.gold, ...C.red], trim: C.gold, boots: C.leather, metal: C.steel}, {clans: ["rock", "hill", "snow"]}),
  o("builder", "Builder", "Raises houses and walls, so wears a hard hat that is not made of leather, a tool belt, boots with steel in the toes and a high-colour vest so the carter sees them. Works on any village that is growing.",
    ["builder", "mason", "carter", "foreman"], [0.1, 0.6], 2, {hat: ["hardhat", "bandana"], top: ["jacket", "tunic", "vest"], bottom: ["trousers", "patched"], belt: ["tool_belt"], boots: ["tall_boot", "boot"], tool: ["hammer", "none"], bag: ["none", "pouch"]},
    {top: [...C.grey, ...C.earth], bottom: [...C.earth, ...C.dark], accent: C.rust, hat: [...C.gold, ...C.red], trim: C.gold, boots: C.leather}),
  o("carpenter", "Carpenter", "Makes doors, carts and furniture, so wears a long apron with a pocket for pencils, a flat cap against the sawdust and rolled sleeves. Smells of pine. Lives in a workshop in town or in the woods.",
    ["carpenter", "woodworker", "joiner"], [0.1, 0.6], 1, {hat: ["flat_cap", "bandana", "none"], top: ["shirt", "smock"], bottom: ["trousers"], apron: ["pocket_apron", "long_apron"], belt: ["tool_belt"], boots: ["boot", "clogs"], tool: ["hammer", "none"], sleeves: ["rolled"]},
    {top: [...C.cream, ...C.earth], bottom: C.earth, accent: C.earth, hat: C.earth, apron: C.sand, trim: C.leather, boots: C.leather}),
  o("miller", "Miller", "Grinds the village's grain between big stones, and is covered in flour like the baker, but wears a grey cap and a sack on the back. Lives in the mill by the stream or on the windy hill.",
    ["miller", "mill"], [0.1, 0.6], 1, {hat: ["flat_cap", "coif"], top: ["smock", "shirt"], bottom: ["trousers"], apron: ["apron"], belt: ["rope"], boots: ["boot", "clogs"], bag: ["sack"], paint: ["flour"], sleeves: ["rolled", "long"]},
    {top: [...C.cream, ...C.grey], bottom: C.grey, accent: C.earth, hat: C.grey, apron: C.cream, trim: C.sand, boots: C.leather, bag: C.sand}),
  o("merchant", "Merchant", "Buys in one town and sells in the next, so dresses well to look trustworthy: a long jacket, a hat with a trim, a belt with a purse and a satchel for the ledger. Travels the roads with the caravans and lives in the market town.",
    ["merchant", "trader", "caravan", "banker", "cartographer"], [0.5, 1], 2, {hat: ["derby", "plumed_cap", "beret", "top_hat"], top: ["jacket", "vest"], bottom: cut(["trousers", "long_skirt", "trousers"], ["trousers"]), belt: ["wide_leather", "keys"], boots: ["tall_boot", "boot", "shoes"], bag: ["satchel", "pouch"], scarf: ["scarf", "none"], glasses: ["none", "half_moon", "monocle"], tool: ["scroll", "none"], badge: ["medal", "none"]},
    {top: [...C.purple, ...C.teal, ...C.blue], bottom: C.dark, accent: C.gold, hat: [...C.purple, ...C.dark], trim: C.gold, scarf: C.gold, boots: C.leather, bag: C.leather}),
  o("shopkeeper", "Shopkeeper", "Stands behind the counter all day, so wears the shop's colour on an apron over plain clothes, a pencil-and-key belt and a friendly hat. The colour tells a child which shop it is. Lives above the shop.",
    ["shopkeeper", "shop", "clerk"], [0.1, 0.7], 3, {hat: ["clan", "flat_cap", "derby", "none"], top: ["shirt", "tunic", "vest"], bottom: ["trousers", "long_skirt"], apron: ["apron", "pocket_apron", "long_apron"], belt: ["keys", "belt"], boots: ["shoes", "boot"], badge: ["plaque", "none"], glasses: ["none", "none", "round", "half_moon"]},
    {top: [...C.cream, ...C.blue, ...C.green], bottom: [...C.grey, ...C.earth], accent: C.gold, hat: [...C.earth, ...C.blue], apron: [...C.teal, ...C.red, ...C.gold, ...C.green], trim: C.gold, boots: C.leather}),
  o("courier", "Courier", "Runs letters between villages, so wears light clothes, a cap with a feather so it is seen from far, a satchel across the chest and a red jacket, the colour of urgent post. Lives on the road and sleeps at the inns.",
    ["courier", "messenger", "postman"], [0, 0.6], 1, {hat: ["plumed_cap", "flat_cap", "beret"], top: ["jacket", "vest", "tunic"], bottom: ["trousers", "shorts"], belt: ["belt"], boots: ["tall_boot", "boot", "shoes"], bag: ["satchel"], tool: ["scroll", "none"]},
    {top: [...C.red, ...C.blue], bottom: C.dark, accent: C.dark, hat: C.dark, trim: C.gold, boots: C.leather, bag: C.leather}),
  o("lamplighter", "Lamplighter", "Walks the roads at dusk lighting the lamps and at dawn putting them out, so wears dark blue to vanish into the night and a gold hat so travellers can find them, with a long pole. Lives in a lamp house at the edge of town.",
    ["lamplighter"], [0.1, 0.5], 1, {hat: ["top_hat", "floppy_cone", "flat_cap"], top: ["jacket", "tunic"], bottom: ["trousers"], belt: ["belt"], boots: ["boot"], tool: ["none"], scarf: ["scarf", "none"]},
    {top: [...C.blue, ...C.dark], bottom: C.dark, accent: C.blue, hat: C.gold, hat2: C.gold, trim: C.gold, scarf: C.gold, boots: C.leather}),
  o("guard", "Town Guard", "Keeps the peace at the gate and the market. Wears a helmet with a nose bar, a tabard in the village colours so people know who they are, and carries a spear. Hired from the village, men and women alike. Lives in the guardhouse by the gate.",
    ["guard", "watchman", "gatekeeper"], [0.1, 0.6], 2, {hat: ["pot_helm", "soldier_helm"], top: ["tabard", "jacket"], bottom: ["trousers"], belt: ["wide_leather"], boots: ["tall_boot", "boot"], tool: ["spear"], badge: ["star", "emblem"], cape: ["none", "short_cape"], hair: cut(["braid", "ponytail", "crop", "bun"], ["crop", "bowl", "mop"])},
    {top: [...C.grey, ...C.olive], bottom: C.dark, accent: [...C.blue, ...C.red, ...C.green], hat: C.steel, hat2: C.red, trim: C.gold, cape: C.blue, boots: C.leather, metal: C.steel}),
  o("soldier", "Soldier", "Defends the village when raiders come: a steel helmet with a red crest, an olive tunic over a breastplate, a spear and a shield. Half the soldiers are women, because the village needs everyone who can hold a spear. Lives in the barracks.",
    ["soldier", "warrior", "defender"], [0, 0.5], 0, {hat: ["soldier_helm", "pot_helm"], top: ["cuirass", "tabard"], bottom: ["trousers"], belt: ["wide_leather"], boots: ["tall_boot"], tool: ["spear", "sword"], badge: ["emblem", "chevrons"], hair: cut(["braid", "ponytail", "bun", "crop"], ["crop", "bowl", "topknot"])},
    {top: C.olive, bottom: C.dark, accent: C.olive, hat: C.steel, hat2: C.red, trim: C.red, boots: C.leather, metal: C.steel}),
  o("officer", "Captain", "Leads a squad: the same steel as the soldiers but with a long cloak, a plume in the helmet and a sash, so the soldiers can find their captain in a fight. Rank is shown by the cloak and the sash, not by sex. Lives in the barracks or the watch tower.",
    ["captain", "officer", "commander"], [0.4, 0.9], 0, {hat: ["plumed_cap", "soldier_helm"], top: ["cuirass", "jacket"], bottom: ["trousers"], belt: ["sash"], boots: ["tall_boot"], cape: ["long_cloak"], tool: ["sword"], badge: ["medal", "chevrons"]},
    {top: C.blue, bottom: C.dark, accent: C.red, hat: C.steel, hat2: C.red, trim: C.gold, cape: C.red, boots: C.leather, metal: C.steel}),
  o("doctor", "Healer", "Treats the sick, so wears white that shows dirt, a red cross so a frightened child can find help, a satchel of bandages and herbs, and a mask only in a plague. Lives in the healer's house next to the well.",
    ["healer", "doctor", "nurse", "potion", "apothecary"], [0.3, 0.8], 1, {hat: ["coif", "none", "toque"], top: ["labcoat", "smock"], bottom: ["trousers", "long_skirt"], belt: ["belt"], boots: ["shoes"], bag: ["satchel"], badge: ["cross"], tool: ["none"], glasses: ["none", "half_moon"]},
    {top: C.white, bottom: C.grey, accent: C.red, hat: C.white, trim: C.red, boots: C.leather, bag: C.leather}),
  o("scholar", "Scholar", "Reads and writes all day, so wears a long dark robe that keeps the library cold out, a hood, round glasses for the small print and ink on the fingers. Carries a book wherever they go. Lives in the library or the observatory.",
    ["scholar", "scribe", "librarian", "teacher", "astronomer"], [0.2, 0.8], 2, {hat: ["hood", "beret", "none"], top: ["robe", "jacket"], bottom: ["trousers"], belt: ["rope", "belt", "none"], boots: ["shoes", "boot"], glasses: ["round", "half_moon", "monocle"], tool: ["book", "scroll"], bag: ["satchel", "none"], hair: cut(["bun", "long", "bob", "braid"], ["mop", "crop", "bald", "bowl"])},
    {top: [...C.purple, ...C.dark, ...C.blue], bottom: C.dark, accent: C.dark, hat: [...C.purple, ...C.dark], trim: C.gold, boots: C.leather, bag: C.leather}),
  o("wizard", "Wizard", "Studies the old magic, so wears a robe covered in stars and a tall pointed hat to catch what falls from the sky, a staff and a long beard or hair. Looks odd on purpose, which keeps visitors polite. Lives in a tower or a quiet cottage in the hills.",
    ["wizard", "witch", "mage", "sorcerer"], [0.2, 0.8], 0.5, {hat: ["wizard_cone"], top: ["robe"], bottom: ["trousers"], belt: ["sash", "rope"], boots: ["boot", "shoes"], tool: ["staff"], cape: ["none", "mantle"], bag: ["pouch", "none"], glasses: ["none", "round"], beard: cut(["none"], ["long", "forked", "braided", "long"]), hair: cut(["long", "braid", "bun", "curls"], ["long", "bald", "mop"])},
    {top: [...C.purple, ...C.blue, ...C.teal], bottom: C.dark, accent: C.gold, hat: [...C.purple, ...C.blue, ...C.teal], trim: C.gold, cape: C.purple, boots: C.leather, wood: C.leather}),
  o("herbalist", "Herbalist", "Gathers plants and brews them into teas and salves, so wears a green shawl, a basket for the picking and a flower in the hat. Learned the plants from an older relative. Lives at the forest edge and at the bog.",
    ["herbalist", "forager_herb", "tea"], [0, 0.5], 1, {hat: ["flower_crown", "straw_wide", "hood", "bandana"], top: ["smock", "tunic"], bottom: ["long_skirt", "trousers", "skirt"], cape: ["shawl", "none"], belt: ["rope", "belt"], boots: ["clogs", "boot", "bare"], bag: ["basket", "satchel"], tool: ["none"]},
    {top: [...C.green, ...C.earth], bottom: C.earth, accent: C.green, hat: [...C.pink, ...C.gold], hat2: C.pink, trim: C.pink, cape: C.green, boots: C.leather, bag: C.sand}),
  o("monk", "Monk", "Lives a quiet life of prayer, study and gardening, so wears a plain undyed robe tied with a rope, a hood folded on the shoulders and nothing that shows rank or wealth. Lives in the hill monastery.",
    ["monk", "priest", "pilgrim_guide"], [0, 0.2], 1, {hat: ["monk_cowl"], top: ["robe"], bottom: ["trousers"], belt: ["rope"], boots: ["sandals", "bare"], tool: ["staff", "none", "book"], hair: cut(["bald", "crop"], ["bald", "crop"]), beard: cut(["none"], ["none", "stubble", "short"])},
    {top: [...C.earth, ...C.sand], bottom: C.earth, accent: C.earth, hat: C.earth, trim: C.sand, boots: C.leather}),
  o("kimono", "Kimono wearer", "Walks the tea-house streets of Kyoto in a long wrapped robe with a wide sash, a hair bun, a white-powdered face and wooden sandals. Only the district's spawners ask for it (role kimono); nobody wears it in everyday villages.",
    ["kimono"], [0.3, 0.9], 0, {hat: ["none"], top: ["robe"], bottom: ["robe_skirt"], belt: ["sash"], boots: ["sandals"], tool: ["none"], paint: ["white_face"], hair: ["bun"], beard: ["none"], sleeves: ["long"]},
    {top: [...C.red, ...C.purple, ...C.teal, ...C.pink, ...C.blue], bottom: C.dark, accent: C.gold, trim: C.white, boots: C.leather}),
  o("noble", "Noble", "Owns land and does not work it, so dresses to be seen: a coat with a fur mantle, gold trim, a plumed hat and shoes no farmer could walk in. Young and old, women and men, wear the same riches. Lives in the manor on the hill.",
    ["noble", "lord", "lady", "heir"], [0.8, 1], 0.7, {hat: ["plumed_cap", "crown", "beret", "top_hat"], top: ["jacket", "vest"], bottom: cut(["long_skirt", "trousers"], ["trousers"]), belt: ["sash", "wide_leather"], boots: ["tall_boot", "shoes"], cape: ["mantle", "long_cloak"], scarf: ["none", "scarf"], badge: ["medal", "emblem"], glasses: ["none", "monocle"], tool: ["none", "cane"]},
    {top: [...C.purple, ...C.red, ...C.teal], bottom: C.dark, accent: C.gold, hat: [...C.purple, ...C.red], trim: C.gold, cape: [...C.purple, ...C.red], scarf: C.gold, boots: C.dark, metal: C.gold}),
  o("mayor", "Mayor", "Speaks for the village. Wears a tall hat with a gold band, a long coat in the village colours, a chain of office and carries a staff, so even a stranger finds the person in charge. Elected, so not always rich. Lives at the town hall.",
    ["mayor", "reeve", "elder_council"], [0.4, 0.9], 0, {hat: ["top_hat", "derby"], top: ["jacket"], bottom: ["trousers", "long_skirt"], belt: ["sash"], boots: ["shoes", "tall_boot"], badge: ["medal"], tool: ["staff", "cane"], cape: ["none", "short_cape"], glasses: ["none", "half_moon"]},
    {top: [...C.purple, ...C.blue], bottom: C.dark, accent: C.gold, hat: C.dark, trim: C.gold, cape: C.purple, boots: C.dark, wood: C.leather}),
  o("rogue", "Rogue", "Lives by wit and quick hands, in a dark hooded cloak that hides the face, soft boots, a belt of small pouches and a scarf over the chin. Not always a thief; some are scouts and spies for the village. Lives in the alley behind the market.",
    ["rogue", "thief", "bandit", "scout"], [0, 0.5], 0.8, {hat: ["hood", "bandana", "flat_cap"], top: ["jacket", "tunic"], bottom: ["trousers"], belt: ["wide_leather", "tool_belt"], boots: ["tall_boot", "boot"], cape: ["short_cape", "long_cloak"], scarf: ["neckerchief", "scarf"], bag: ["pouch"], tool: ["none", "sword"], glasses: ["none", "none", "eyepatch"]},
    {top: [...C.dark, ...C.grey], bottom: C.dark, accent: C.dark, hat: [...C.dark, ...C.olive], trim: C.red, cape: C.dark, scarf: [...C.red, ...C.dark], boots: C.leather, bag: C.leather}),
  o("bard", "Bard", "Plays and sings for coins in the square and the inn: bright colours to be noticed, a plumed cap, a lute, and a cloak that has been to many towns. Lives wherever the audience is, usually on the road.",
    ["bard", "busker", "musician", "minstrel"], [0, 0.6], 1, {hat: ["plumed_cap", "beret", "flat_cap"], top: ["vest", "tunic", "jacket"], bottom: ["trousers", "bloomers", "skirt"], belt: ["sash", "belt"], boots: ["tall_boot", "shoes"], cape: ["short_cape", "none"], tool: ["lute", "flute", "drum"], scarf: ["scarf", "none"]},
    {top: [...C.red, ...C.teal, ...C.bright], bottom: [...C.dark, ...C.blue], accent: [...C.gold, ...C.bright], hat: [...C.bright, ...C.teal], trim: C.gold, cape: C.bright, scarf: C.bright, boots: C.leather, wood: C.earth}),
  o("juggler", "Juggler", "A street performer who juggles balls, rings and now and then a very surprised chicken. Wears a bright two-colour tunic and a floppy cap so the crowd can see the hands. Travels with the fair troupe; rare outside it.",
    ["juggler", "troupe"], [0, 0.5], 0.5, {hat: ["jester", "beret", "bobble_beanie"], top: ["vest", "tunic"], bottom: ["trousers", "bloomers"], belt: ["sash"], boots: ["shoes", "socks"], tool: ["juggling"], paint: ["star_cheek", "none"]},
    {top: [...C.red, ...C.teal], bottom: [...C.blue, ...C.purple], accent: C.gold, hat: [...C.red, ...C.teal], hat2: [...C.gold, ...C.bright], trim: C.gold, boots: C.leather}, {fair: true}),
  o("acrobat", "Acrobat", "Flips and balances, so wears clothes that fit close and cannot catch on a rope: a striped jersey, bloomers, bare feet or soft shoes, a headband. Trains from childhood with the fair troupe. Rare outside it.",
    ["acrobat", "tumbler"], [0, 0.5], 0.5, {hat: ["headband", "none"], top: ["jersey"], bottom: ["bloomers", "shorts"], belt: ["sash", "none"], boots: ["bare", "shoes"], tool: ["none"], hair: cut(["ponytail", "braid", "bun", "crop"], ["topknot", "crop", "ponytail"]), paint: ["star_cheek", "none"]},
    {top: [...C.red, ...C.teal, ...C.purple], bottom: [...C.dark, ...C.blue], accent: C.white, hat: C.gold, trim: C.gold, boots: C.leather}, {fair: true}),
  o("fire_eater", "Fire Eater", "Swallows flames at the fair for a gasp from the crowd. Wears fireproofed leather and a dark cap, keeps a water pail close, and carries a lit torch. Takes the fire very seriously. Rare: travels with the fair troupe.",
    ["fire_eater"], [0, 0.5], 0.4, {hat: ["bandana", "none", "flat_cap"], top: ["jacket", "shirt"], bottom: ["trousers"], belt: ["wide_leather"], boots: ["tall_boot"], tool: ["torch"], paint: ["war_stripes", "soot"], sleeves: ["long"], bag: ["pouch"]},
    {top: [...C.red, ...C.dark], bottom: C.dark, accent: C.gold, hat: C.red, trim: C.gold, boots: C.leather}, {fair: true}),
  o("fire_dancer", "Fire Dancer", "Spins a burning staff at night festivals, in loose bright cloth that is not allowed near the flame, bare feet and a headband. A sacred dance in some marsh and dune villages, a show in the cities. Rare.",
    ["fire_dancer"], [0, 0.6], 0.4, {hat: ["headband", "turban", "none"], top: ["vest", "shirt"], bottom: ["bloomers", "skirt", "trousers"], belt: ["sash"], boots: ["bare", "sandals"], tool: ["fire_staff"], paint: ["cheek_stripes", "star_cheek"], scarf: ["none"]},
    {top: [...C.red, ...C.gold], bottom: [...C.red, ...C.dark, ...C.purple], accent: C.gold, hat: C.gold, trim: C.gold, boots: C.leather}, {fair: true}),
  o("stilt_walker", "Stilt Walker", "Walks tall on wooden stilts at festivals to hand out sweets from above and to see over the crowd. Wears long trousers to hide the stilts and a very tall hat. Marsh folk do it for real, to wade the reeds; the fair does it for fun. Rare.",
    ["stilt_walker", "reedwalker"], [0, 0.5], 0.4, {hat: ["top_hat", "jester", "floppy_cone"], top: ["jacket", "vest"], bottom: ["trousers"], belt: ["sash"], boots: ["shoes"], tool: ["flag", "none"], paint: ["clown", "cheek_stripes", "none"], stilts: true},
    {top: [...C.purple, ...C.red], bottom: [...C.blue, ...C.dark], accent: C.gold, hat: [...C.purple, ...C.red], hat2: C.gold, trim: C.gold, boots: C.leather, wood: C.earth}, {fair: true}),
  o("ringmaster", "Ringmaster", "Runs the troupe and the show: red coat with gold braid, a top hat, riding boots, a whistle and a loud voice. The one person in the circus who is allowed to look pleased with themselves. Rare.",
    ["ringmaster", "showman"], [0.3, 0.8], 0.4, {hat: ["top_hat"], top: ["jacket"], bottom: ["trousers"], belt: ["sash", "wide_leather"], boots: ["tall_boot"], tool: ["cane", "flag"], badge: ["medal", "star"], beard: cut(["none"], ["waxed_moustache", "moustache", "short"])},
    {top: C.red, bottom: C.dark, accent: C.gold, hat: C.dark, trim: C.gold, boots: C.dark}, {fair: true}),
  o("clown", "Clown", "Makes the children laugh at the fair with big boots, a red nose, mismatched socks and a tiny hat. A sad clown is a fine thing too. Part of the circus troupe; rare, and never found in a village that has no fair.",
    ["clown"], [0, 0.4], 0.4, {hat: ["bobble_beanie", "jester", "bent_cone"], top: ["vest", "jersey", "smock"], bottom: ["bloomers", "patched"], belt: ["rope", "none"], boots: ["socks"], tool: ["juggling", "none", "flag"], paint: ["clown"], hair: ["curls", "mop", "pigtails"], beard: ["none"]},
    {top: [...C.bright, ...C.red], bottom: [...C.bright, ...C.blue], accent: [...C.bright], hat: C.bright, hat2: C.bright, trim: C.bright, boots: C.leather}, {fair: true}),
  o("hipster", "Cafe Regular", "Takes the coffee very seriously and the rest not at all: a knit beanie, round glasses, a waxed moustache or a big untrimmed beard, a vest over a plaid shirt, a canvas tote bag, bright mismatched socks and a tiny cup. Opens a small cafe in a town, and will tell you about the beans. A gentle joke; everyone loves them anyway.",
    ["hipster", "cafe", "barista"], [0.2, 0.7], 0.8, {hat: ["bobble_beanie", "beret", "flat_cap"], top: ["vest", "shirt"], bottom: ["trousers", "bloomers"], belt: ["none"], boots: ["socks", "shoes"], glasses: ["round", "half_moon"], bag: ["tote"], scarf: ["scarf", "neckerchief", "none"], beard: cut(["none"], ["waxed_moustache", "short", "long", "goatee"]), hair: cut(["bun", "bob", "topknot", "braid"], ["topknot", "mop", "bun"])},
    {top: [...C.red, ...C.green, ...C.teal], bottom: [...C.blue, ...C.earth], accent: [...C.earth, ...C.rust], hat: [...C.teal, ...C.rust, ...C.dark], trim: C.rust, scarf: C.rust, boots: C.leather, bag: C.cream}, {quirks: ["bright_socks", "tiny_cup"]}),
  o("townsfolk", "Townsfolk", "Ordinary people of the village going about their day: a tunic or a smock in a faded colour, a hat of their clan, plain trousers or skirt, nothing that shows a trade. The hat tells you which clan they belong to; the rest is what they could afford. Lives in the cottages round the green.",
    ["villager", "citizen", "townsfolk", "wanderer"], [0, 0.7], 8, {hat: ["clan", "clan", "clan", "none"], top: ["tunic", "smock", "shirt", "vest"], bottom: cut(["trousers", "skirt", "long_skirt", "patched"], ["trousers", "trousers", "patched", "shorts"]), belt: ["belt", "rope", "none"], boots: ["boot", "shoes", "clogs", "bare"], scarf: ["none", "none", "scarf"], bag: ["none", "none", "satchel", "pouch"], apron: ["none"], tool: ["none"]},
    {top: [...C.blue, ...C.red, ...C.green, ...C.earth, ...C.purple], bottom: [...C.earth, ...C.dark, ...C.grey], accent: [...C.earth, ...C.cream], hat: [...C.red, ...C.green, ...C.blue, ...C.earth, ...C.gold], hat2: C.red, trim: [...C.cream, ...C.sand, ...C.gold], scarf: [...C.red, ...C.blue], boots: C.leather, bag: C.leather}),
  o("traveller", "Traveller", "Walks from place to place, so a wide hat, a long coat, a backpack, a staff, good boots and a scarf for the weather. Might be a pilgrim, a peddler or just curious. Meets you on the roads.",
    ["traveller", "pilgrim", "hiker", "peddler"], [0, 0.6], 1.2, {hat: ["straw_wide", "pith", "hood", "flat_cap"], top: ["jacket", "poncho", "tunic"], bottom: ["trousers"], belt: ["wide_leather", "belt"], boots: ["tall_boot", "boot"], bag: ["backpack", "satchel"], tool: ["staff", "cane"], scarf: ["scarf", "none"], cape: ["short_cape", "none"]},
    {top: [...C.earth, ...C.olive, ...C.blue], bottom: C.earth, accent: C.leather, hat: [...C.sand, ...C.earth], trim: C.rust, scarf: [...C.red, ...C.teal], cape: C.olive, boots: C.leather, bag: C.leather, wood: C.leather}),
  o("nomad", "Desert Nomad", "Crosses the dunes by day and night, so wears loose layers in pale cloth that reflect the sun, a turban that can wrap the face against sand, goggles and a water skin. Moves camp with the wells. Lives in the dunes, the mesa and the oasis.",
    ["nomad", "caravaner", "dune"], [0.1, 0.6], 1, {hat: ["turban", "fez"], top: ["robe", "poncho", "tunic"], bottom: ["trousers", "bloomers"], belt: ["sash"], boots: ["sandals", "boot"], scarf: ["scarf", "neckerchief"], glasses: ["goggles", "none"], bag: ["satchel", "pouch"], tool: ["staff", "none"], cape: ["mantle", "none"]},
    {top: [...C.sand, ...C.cream, ...C.rust], bottom: [...C.sand, ...C.earth], accent: [...C.blue, ...C.rust], hat: [...C.cream, ...C.blue, ...C.rust], hat2: C.blue, trim: C.gold, scarf: [...C.blue, ...C.rust], cape: C.sand, boots: C.leather, bag: C.leather}, {clans: ["dune"]}),
  o("trapper", "Snow Trapper", "Hunts and traps through the winter, so wears a hooded fur-trimmed parka, thick mittens, tall boots and a scarf pulled up. The colours are blue and white so they vanish in snow. Lives in the frost and taiga.",
    ["trapper", "snow", "iceman"], [0, 0.5], 1, {hat: ["bobble_beanie", "hood"], top: ["parka", "fur_mantle"], bottom: ["trousers"], belt: ["wide_leather"], boots: ["tall_boot", "wellies"], scarf: ["long_scarf", "scarf"], bag: ["backpack", "sack"], tool: ["spear", "none", "staff"], glasses: ["goggles", "none"]},
    {top: [...C.blue, ...C.white, ...C.grey], bottom: [...C.dark, ...C.grey], accent: C.white, hat: [...C.red, ...C.blue, ...C.white], trim: C.white, scarf: [...C.red, ...C.teal], boots: C.leather, bag: C.leather}, {clans: ["snow"]}),
  o("reed_cutter", "Reed Cutter", "Cuts reeds in the bog for thatch and baskets. Wears wellies up to the knee, a mushroom-cap hat that sheds the drizzle, an oiled cloak and carries a hooked knife. Lives on stilts in the marsh.",
    ["reed_cutter", "marsh", "thatcher"], [0, 0.4], 1, {hat: ["mushroom_cap", "sou_wester", "straw_wide"], top: ["tunic", "poncho"], bottom: ["trousers", "patched"], belt: ["rope"], boots: ["wellies"], cape: ["short_cape", "none"], bag: ["basket", "sack"], tool: ["net", "pail", "none"]},
    {top: [...C.olive, ...C.earth], bottom: C.dark, accent: C.rust, hat: [...C.olive, ...C.rust, ...C.red], trim: C.sand, cape: C.olive, boots: C.leather, bag: C.sand}, {clans: ["marsh"]}),
  o("artist", "Painter", "Paints the village and the hills for love more than money: a beret, a smock with paint on it, a brush behind the ear and a long scarf worn like a flag. Lives in a draughty loft with a good north window.",
    ["artist", "painter", "sculptor"], [0, 0.6], 1, {hat: ["beret", "bandana", "none"], top: ["smock", "shirt"], bottom: ["trousers", "bloomers", "long_skirt"], belt: ["rope", "none"], boots: ["shoes", "clogs"], scarf: ["long_scarf", "scarf"], tool: ["brush"], hair: cut(["curls", "bun", "bob", "ponytail"], ["mop", "curls", "ponytail"])},
    {top: [...C.cream, ...C.purple, ...C.teal], bottom: [...C.dark, ...C.earth], accent: [...C.bright], hat: [...C.red, ...C.purple], trim: C.bright, scarf: C.bright, boots: C.leather}),
  o("tinker", "Tinkerer", "Builds gadgets and mends clocks: brass goggles pushed up, a leather apron full of tools, a belt of spanners and oil on the fingers. The gnome inventors of the old stories. Lives in a workshop that is always a little on fire.",
    ["tinker", "inventor", "engineer", "clockmaker", "mechanic"], [0.1, 0.7], 1.2, {hat: ["aviator_cap", "flat_cap", "hardhat"], top: ["shirt", "vest"], bottom: ["trousers", "patched"], apron: ["leather_apron", "pocket_apron"], belt: ["tool_belt"], boots: ["tall_boot", "boot"], glasses: ["goggles", "round"], tool: ["hammer", "none"], bag: ["pouch", "backpack"], sleeves: ["rolled"]},
    {top: [...C.cream, ...C.teal, ...C.grey], bottom: [...C.dark, ...C.earth], accent: C.rust, hat: [...C.rust, ...C.leather], trim: C.gold, boots: C.leather, metal: [...C.gold, ...C.steel]}),
  o("beekeeper", "Beekeeper", "Looks after the hives, so wears all white from head to foot (white so the bees stay calm), a hat with a veil and thick gloves. Sells honey at the market. Lives at the meadow edge with the hives behind the house.",
    ["beekeeper", "apiarist", "honey"], [0, 0.6], 0.8, {hat: ["bee_veil"], top: ["smock", "labcoat"], bottom: ["trousers"], belt: ["rope"], boots: ["wellies", "boot"], tool: ["none", "pail"]},
    {top: C.white, bottom: C.white, accent: C.cream, hat: C.white, trim: C.gold, boots: C.leather}),
  o("gravekeeper", "Gravekeeper", "Digs and tends the graves and keeps the churchyard tidy, so wears a long dark coat, a tall hat, a lantern for the late burials and a spade. Quiet and kind, and not afraid of the dark. Lives in the little cottage at the cemetery gate.",
    ["gravekeeper", "undertaker", "sexton"], [0, 0.5], 0.6, {hat: ["top_hat", "derby", "flat_cap"], top: ["jacket"], bottom: ["trousers"], belt: ["belt"], boots: ["tall_boot"], tool: ["lantern", "pick"], scarf: ["scarf", "none"], cape: ["none", "short_cape"]},
    {top: [...C.dark, ...C.grey], bottom: C.dark, accent: C.dark, hat: C.dark, trim: C.grey, scarf: C.grey, boots: C.dark}),
  o("night_watch", "Night Watch", "Walks the empty streets after dark with a lantern and a stick, so wears a thick cloak against the cold, a woollen hat pulled down and a whistle for trouble. Sleeps through the day. Lives in the gatehouse of small towns.",
    ["night_watch", "nightwatch", "night"], [0, 0.4], 0.8, {hat: ["nightcap", "bobble_beanie", "flat_cap"], top: ["jacket", "poncho"], bottom: ["trousers"], belt: ["wide_leather"], boots: ["boot", "tall_boot"], cape: ["long_cloak"], tool: ["lantern", "cane"], scarf: ["long_scarf", "scarf"]},
    {top: [...C.blue, ...C.dark, ...C.grey], bottom: C.dark, accent: C.blue, hat: [...C.red, ...C.grey], trim: C.gold, cape: [...C.blue, ...C.dark], scarf: C.red, boots: C.leather}),
  o("schoolchild", "Schoolchild", "Goes to the village school and plays outside the rest of the time: bright, easy to see, with a bag of books, scuffed knees and a hat that is slightly too big, usually a hand-me-down. Plays in the lanes and on the green.",
    ["child", "schoolchild", "kid"], [0, 1], 6, {hat: ["clan", "beret", "bobble_beanie", "none"], top: ["tunic", "smock", "jersey", "shirt"], bottom: cut(["shorts", "skirt", "bloomers", "patched"], ["shorts", "patched", "trousers"]), belt: ["rope", "none"], boots: ["boot", "shoes", "bare"], bag: ["satchel", "backpack", "none"], tool: ["none"], hair: cut(["pigtails", "bob", "ponytail", "curls", "braid"], ["mop", "crop", "tuft", "bowl"]), beard: ["none"]},
    {top: [...C.bright, ...C.blue, ...C.red], bottom: [...C.earth, ...C.blue, ...C.dark], accent: C.bright, hat: C.bright, trim: C.cream, boots: C.leather, bag: C.leather}, {ages: ["child"]}),
  o("elder_home", "Grandparent", "Has retired from work and sits on the bench in the sun. Wears an old cardigan-like tunic, a shawl or a nightcap, soft shoes, round glasses for reading and leans on a cane. Knows every story in the village. Lives with the family.",
    ["elder", "grandparent", "retired"], [0, 1], 6, {hat: ["nightcap", "clan", "coif", "none"], top: ["tunic", "vest", "smock"], bottom: cut(["long_skirt", "trousers"], ["trousers"]), belt: ["none", "rope"], boots: ["shoes", "clogs"], scarf: ["none", "scarf"], cape: ["shawl", "none"], glasses: ["round", "half_moon", "none"], tool: ["cane", "none"]},
    {top: [...C.earth, ...C.grey, ...C.purple], bottom: [...C.earth, ...C.dark], accent: C.cream, hat: [...C.cream, ...C.grey], trim: C.cream, scarf: C.cream, cape: [...C.purple, ...C.grey], boots: C.leather}, {ages: ["elder"]}),
  // the two people of the Tardis (tardis/crewlook.js). Role-only (weight 0): nobody wears these by chance. One colour per field, so the same outfit is always the same clothes.
  o("first_doctor", "Doctor", "An old traveller of the 1960s: a long dark frock coat, a waistcoat with a watch chain, check trousers, a high white collar with a cravat and pin, polished shoes, a black walking stick and a gold ring. Dresses as if it were still a hundred years ago.",
    ["tardis_doctor"], [0.4, 0.6], 0, {hat: ["none"], top: ["frock_coat"], bottom: ["checked"], boots: ["shoes"], scarf: ["cravat"], tool: ["walking_stick"], hair: ["swept_back"], beard: ["none"], sleeves: ["long"]},
    {top: ["#2e2a30"], bottom: ["#8a867c"], accent: ["#5a4e56"], trim: ["#e8c040"], scarf: ["#e6e0d0"], boots: ["#1e1a1a"], metal: ["#b4b8c0"]}, {ages: ["elder"]}),
  o("tardis_teacher", "Schoolteacher", "A young schoolteacher of the 1960s: a cardigan over a white blouse with a round collar, a knee-length tweed skirt, sensible shoes, a string of pearls, a handbag and a notebook. Hair in a bouffant set, as in the magazines.",
    ["tardis_teacher"], [0.3, 0.6], 0, {hat: ["none"], top: ["cardigan"], bottom: ["tweed_skirt"], boots: ["shoes"], bag: ["handbag"], tool: ["notebook"], hair: ["bouffant"], sleeves: ["long"]},
    {top: ["#5e8c8a"], bottom: ["#6a5a4a"], accent: ["#8a7258"], trim: ["#f0e8d8"], boots: ["#3a2a24"], bag: ["#7a3a2a"], metal: ["#c8b070"]}, {ages: ["adult"]}),
  // the guests of the Backrooms' pool halls and the Terror Hotel's pool deck (liminal/guests.js). Role-only (weight 0).
  o("pool_guest", "Pool guest", "Spends the day by the pool, so wears bright swimming clothes: a vest and shorts, bare feet or sandals, a wide straw hat against the lamps and a tote bag for the towel. Lives in the pool halls and on the hotel's pool deck.",
    ["pool_guest"], [0.3, 0.7], 0, {hat: ["straw_wide", "none"], top: ["vest"], bottom: ["shorts"], boots: ["bare", "sandals"], bag: ["tote", "none"], tool: ["none"]},
    {top: [...C.teal, ...C.pink, ...C.cream], bottom: [...C.blue, ...C.teal, ...C.red], accent: C.cream, hat: C.sand, trim: C.cream, boots: C.leather, bag: C.cream}),
];

/** Pure function. Which outfit ids the fair troupe wears (rare, only where a fair or a festival is). @example FAIR_OUTFITS.includes("juggler") // true */
export const FAIR_OUTFITS = OUTFITS.filter(x => x.fair).map(x => x.id);

/** Pure function. The outfit with an id (throws for an unknown id). @example outfitById("baker").name // "Baker" */
export function outfitById(id) {
  const x = OUTFITS.find(y => y.id === id);
  if (!x) throw new Error(`people: no outfit "${id}"`);
  return x;
}

/**
 * Pure function. The outfit a role word asks for ("baker", "bakery", "soldier", "child"), or null when no outfit has the word.
 * @example outfitForRole("bakery").id // "baker"
 * @example outfitForRole("smith").id // "blacksmith"
 * @example outfitForRole("nothing") // null
 */
export const outfitForRole = role => OUTFITS.find(x => x.id === role || x.roles.includes(role)) ?? null;

/**
 * Pure function. The everyday outfits open to a person, with their weights: not a fair outfit, not role-only (weight 0), the right age, clan and wealth.
 *
 * @param {{clan: string, wealth: number, age: string}} who
 * @returns {Array<{outfit: object, weight: number}>}
 * @example everyday({clan: "hill", wealth: 0.5, age: "adult"}).some(r => r.outfit.id === "townsfolk") // true
 * @example everyday({clan: "hill", wealth: 0.1, age: "adult"}).some(r => r.outfit.id === "noble") // false (too poor)
 * @example everyday({clan: "hill", wealth: 0.5, age: "child"}).map(r => r.outfit.id) // ["schoolchild"]
 */
export function everyday({clan, wealth, age}) {
  return OUTFITS.filter(x => !x.fair && x.weight > 0 && (!x.ages || x.ages.includes(age)) && (!x.clans || x.clans.includes(clan)) && wealth >= x.wealth[0] && wealth <= x.wealth[1] && (age !== "child" || x.ages?.includes("child")))
    .map(x => ({outfit: x, weight: x.weight}));
}
