/**
 * Occupations of the village gnomes, as one table (owner msg 247: "does each gnome have an occupation? what are their purposes?").
 *
 * Each row says: the block the gnome works at (a block the player can build too), the tool in hand, the work animation, the good it makes,
 * how long one good takes, how many it carries to a stall at once, and its working hours. Everything else (walking, stock, trade) is generic
 * code that reads this table (occupations/runtime.js, schedule.js, economy.js), so a new occupation is one more row.
 *
 * The farmer, the lamplighter and the caravan driver already exist as clock-driven figures (finds/people.js); they are listed in FIGURES
 * so their name tags and cards read the same way. The courier is a new figure of that kind.
 */

/** Working hours as time of day 0..1 (alive/dayphase.js: the sun rises at 0 and sets at 0.5). */
const MORNING = [0.04, 0.44], MARKET = [0.08, 0.42];

/**
 * Goods: what gnomes make and trade. `item` is the pack item a stall hands the player (null: the good has no pack form, it is read or looked at),
 * `price` is in brass coins, `color` and `trim` draw it as a small box model (occupations/gear.js).
 */
export const GOODS = {
  book: {name: "book", plural: "books", item: null, price: 3, color: "#a8483a", trim: "#efe6c8"},
  bread: {name: "loaf of bread", plural: "loaves of bread", item: "bread", price: 1, color: "#c88a3e", trim: "#e8b868"},
  flower: {name: "bunch of flowers", plural: "bunches of flowers", item: "flower_bluebell", price: 1, color: "#e06a9a", trim: "#4a8a3a"},
  fish: {name: "fish", plural: "fish", item: "raw_fish", price: 2, color: "#7a9ab0", trim: "#c8d8e0"},
  tool: {name: "tool", plural: "tools", item: "copper_spade", price: 4, color: "#8a8f98", trim: "#7a5a34"},
  // what the cook ladles out at meal times (alive/life.js): no pack form, it is eaten at the pot
  stew: {name: "bowl of stew", plural: "bowls of stew", item: null, price: 1, color: "#8a5a32", trim: "#c8843a"},
  // the goods of the Mine Shaft Colony (mineshaft/colony.js): no pack form here, the colony's store trades the real items (lumps, ingots)
  ore: {name: "lump of ore", plural: "lumps of ore", item: null, price: 1, color: "#5a4a44", trim: "#c88a3e"},
  ingot: {name: "ingot", plural: "ingots", item: null, price: 3, color: "#b8bcc4", trim: "#8a8f98"},
  // what the Rec Hall's staff hand over (leisure/staff.js): not sold at village stalls, so no pack form
  shoes: {name: "pair of bowling shoes", plural: "pairs of bowling shoes", item: null, price: 2, color: "#c0392b", trim: "#f2f2ea"},
  drink: {name: "drink", plural: "drinks", item: null, price: 2, color: "#d8d8e0", trim: "#e0902a"},
  snack: {name: "burger and fries", plural: "burgers and fries", item: null, price: 4, color: "#a86a32", trim: "#f2f0e4"},
};

/**
 * Occupations that gnome mobs take. Fields:
 *   title      what the name tag says ("Pell the scribe")
 *   place      test on a block's base key (blocks[id].furn ?? key) for the workplace block
 *   placeName  the workplace in plain words (the card)
 *   tools      gear parts in hand while working (occupations/gear.js)
 *   pose       work animation (occupations/poses.js)
 *   good       what one round of work makes (GOODS key), `work` seconds per good, `batch` goods carried to a stall at once, `cap` goods the workplace shows
 *   hours      [start, end] time of day
 *   kind       "bench" (works standing at the block), "garden" (walks the beds round the block), "shore" (fishes at the water, the block holds the catch), "stall" (keeps a stall)
 *   tunic/hat  clothes, so the trade can be told apart
 *   doing      the card line while at work
 *   lines      what it says when you talk to it
 */
export const OCCUPATIONS = {
  scribe: {
    title: "scribe", place: /^desk_/, placeName: "writing desk", tools: ["pen"], pose: "write", good: "book", work: 16, batch: 2, cap: 4, hours: MORNING, kind: "bench",
    tunic: "#6a4a8a", hat: "#3a2a5a", doing: "writes a book at the desk",
    lines: ["Mind the ink.", "This one is about a lost hat. They are all about hats.", "Two more pages and the book is done.", "Take a book from the stall. Read it by a lamp."],
  },
  gardener: {
    title: "gardener", place: /^planter_box$/, placeName: "garden bed", tools: ["can"], pose: "water", good: "flower", work: 10, batch: 3, cap: 3, hours: MORNING, kind: "garden",
    tunic: "#4a8a3a", hat: "#e0c060", doing: "plants and waters the flower beds",
    lines: ["Flowers need water at dawn.", "Do not step on the bluebells.", "Three bunches ready for the stall.", "Rain is free watering. I still come out to see it."],
  },
  baker: {
    title: "baker", place: /^(stove|stove_lit|kiln)$/, placeName: "bake oven", tools: ["peel"], pose: "bake", good: "bread", work: 18, batch: 3, cap: 5, hours: [0.02, 0.4], kind: "bench",
    tunic: "#e8e0d0", hat: "#f8f4ec", doing: "kneads dough and bakes bread at the oven",
    lines: ["Bread is warm for ten minutes. Then it is just bread.", "The oven wants more wood. It always wants more wood.", "Take a loaf. It is one coin.", "I start before the sun does."],
  },
  smith: {
    title: "tinker", place: /^(anvil|anvil_z|forge)$/, placeName: "anvil", tools: ["hammer"], pose: "hammer", good: "tool", work: 20, batch: 2, cap: 4, hours: MORNING, kind: "bench",
    tunic: "#6a6a72", hat: "#3a3a42", doing: "hammers a tool on the anvil",
    lines: ["Ring, ring, ring. That is the sound of a spade.", "Copper bends. Iron argues.", "I mend what you bring. The anvil does the real work.", "Mind the sparks."],
  },
  fisher: {
    title: "fisher", place: /^fish_tank$/, placeName: "fish tank", tools: ["rod"], pose: "cast", good: "fish", work: 22, batch: 3, cap: 4, hours: [0.04, 0.46], kind: "shore",
    tunic: "#3a6a9a", hat: "#c8b06a", doing: "fishes at the water",
    lines: ["The quiet is the whole trick.", "Nothing yet. Something soon.", "Fish for the stall. Salt for the winter.", "Bring bait next time."],
  },
  cook: {
    title: "cook", place: /^campfire$/, placeName: "campfire", tools: [], pose: "stir", good: "stew", work: 5, batch: 0, cap: 8, hours: [0, 1], kind: "bench", // hours: the pot is on from just before each meal (alive/daily.js cookOnDuty), not by this span
    tunic: "#c8643a", hat: "#f4efe4", doing: "stirs the pot at meal times",
    lines: ["Soup at breakfast, lunch and supper. A different soup every time.", "Line up, line up. One bowl each, and no thumbs in it.", "A pot is never done. It is only between meals.", "Smells like soup? Good. That is the whole job."],
  },
  shopkeeper: {
    title: "shopkeeper", place: null, placeName: "stall", tools: [], pose: "tidy", good: null, work: 0, batch: 0, cap: 6, hours: [0, 1], kind: "stall",
    tunic: null, hat: null, doing: "keeps the stall",
    lines: ["Coins for goods, goods for coins.", "Look all you like.", "Fresh from the village today.", "Gnomes bring me their work and I find them a buyer."],
  },
};

/** Occupations of the clock-driven figures (finds/people.js): their card words. */
export const FIGURES = {
  farmer: {title: "farmer", doing: "tends the crops", lines: ["The field grows back overnight. I do not ask how.", "Three crops to a trip. My back says two.", "Rain is for sleeping through."]},
  lamplighter: {title: "lamplighter", doing: "walks the road with a lamp pole", lines: ["One lamp at a time.", "Night comes on its own. I only help it along.", "Out at dawn, lit at dusk."]},
  caravan: {title: "caravan driver", doing: "drives goods between the towns", lines: ["Three days to the next town, one to come back.", "Wares for coins, coins for wares."]},
  courier: {title: "courier", doing: "carries letters between the towns", lines: ["Letters from one town to the next. Mind the satchel.", "Never read the mail. Always want to.", "Nobody writes to me."]},
};

/** What a gnome with no workplace nearby is: no occupation, it shops at a stall now and then (occupations/economy.js customerTrip). */
export const RESIDENT = {title: "villager", doing: "looks after the house", lines: ["Nothing to do today but be a neighbour.", "I buy my bread at the stall.", "My desk is somewhere in the attic."]};

/** Height of the top of a block (blocks above its floor) where goods are laid, by base key; anything else is a full block, 1. */
const SURFACES = [[/^campfire$/, 0.3], [/^desk_/, 0.88], [/^stove/, 0.88], [/^counter_/, 0.88], [/^fish_tank$/, 0.9]];

/**
 * Pure function. Height of the top of a workplace or counter block where goods are laid.
 *
 * @param {string} baseKey - blocks[id].furn ?? blocks[id].key
 * @returns {number}
 *
 * @example surfaceOf("desk_oak") // 0.88
 * @example surfaceOf("kiln") // 1
 */
export const surfaceOf = baseKey => SURFACES.find(([re]) => re.test(baseKey))?.[1] ?? 1;

/** Occupation ids that need a workplace block, in table order. */
export const WORKER_IDS = Object.keys(OCCUPATIONS).filter(id => OCCUPATIONS[id].place);

/**
 * Pure function. The occupation whose workplace a block key is, or null.
 *
 * @param {string} baseKey - blocks[id].furn ?? blocks[id].key (furniture keys lose their facing suffix)
 * @returns {string|null}
 *
 * @example occupationOfBlock("desk_oak") // "scribe"
 * @example occupationOfBlock("stove_lit") // "baker"
 * @example occupationOfBlock("stone") // null
 */
export function occupationOfBlock(baseKey) {
  for (const id of WORKER_IDS) if (OCCUPATIONS[id].place.test(baseKey)) return id;
  return null;
}

/**
 * Pure function. The name tag of a gnome: "Pell the scribe" (the first name, then the title).
 *
 * @param {string} fullName - "Pell Thimblewick"
 * @param {string} title - "scribe"
 * @returns {string}
 *
 * @example tagOf("Pell Thimblewick", "scribe") // "Pell the scribe"
 * @example tagOf("Wren", "baker") // "Wren the baker"
 */
export const tagOf = (fullName, title) => `${fullName.split(" ")[0]} the ${title}`;

/**
 * Pure function. The line a gnome says on its n-th talk (the table's lines, in turn).
 *
 * @param {{lines: string[]}} row - an OCCUPATIONS, FIGURES or RESIDENT row
 * @param {number} n
 * @returns {string}
 *
 * @example lineOf({lines: ["a", "b"]}, 3) // "b"
 */
export const lineOf = (row, n) => row.lines[n % row.lines.length];
