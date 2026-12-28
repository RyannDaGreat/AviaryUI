/**
 * The supply chain behind the shops (owner msg 279): every good a shop sells comes from a villager job that runs, and the jobs feed each other.
 * Farmers grow wheat, millers grind it into flour, bakers turn that into bread, beekeepers make honey, confectioners turn honey into candy, herbalists and brewers make potions,
 * miners and smelters and smiths make tools, scribes and bookbinders make books; what no one in the settlement can make arrives by caravan or from orbit.
 *
 * It is a light model, per settlement and in aggregate: a stock number per good, a production rate per job, a consumption rate per good. Nothing here
 * touches the world. `buildRoster` works out which jobs a settlement needs for its shops, `stepState` runs the jobs for a slice of a day, `advance`
 * catches a settlement up to the clock, and `moodOf` gives the price drift from the stock (the shelves fill when the jobs keep up, a good sells out when
 * they do not, and the price rises as the stock falls). The runtime (shops/runtime.js) owns the states, the visible deliveries and the trade window.
 */
import {KIND, LINK_BOOKS} from "./kinds.js";
import {mood, valueOf} from "./value.js";

/** Days of a good's use a settlement tries to hold on the shelf and in the stores: producers slow down as the stock passes it. */
export const TARGET_DAYS = 4;
/**
 * Units of a cheap sold good the folk of a settlement use per day for each settlement tier, the price (coins) at which they use half as much (dearer
 * goods sell slower: 2 / (1 + price / this)), and units a day of a good a shop buys that trickle out to the buyers.
 */
export const USE_SOLD = 2, HALF_USE_PRICE = 4, USE_BOUGHT = 0.5;
/** Jobs are sized to run at this multiple of what the settlement uses of their goods (they throttle back, so the extra is idle time, not waste). */
export const CAPACITY_SLACK = 1.25;
/** A caravan or an orbital run brings a good at this many times what the settlement uses of it, and the shopkeepers ask this much more for it. */
export const IMPORT_RATE = 1.3, IMPORT_MARKUP = 1.25;
/** Producers run at full speed up to this share of the target stock, and stop at this share (a straight ramp between). */
const FULL_SPEED_UNTIL = 0.75, STOP_AT = 1.25;
/** Hours of a game day. */
const DAY_HOURS = 24;
/** Longest catch-up that is stepped hour by hour, in hours (beyond it a settlement is stepped a day at a time, in this many slices a day: one step a day is too coarse for the chain). */
const HOURLY_CATCHUP = 72, SLICES_PER_DAY = 6;
/**
 * Most days stepped when a settlement was away for long. This is not a cap on the economy: producers throttle on their own stock, so every
 * settlement settles to its steady state within about this many days, and a longer absence would end in the same numbers.
 */
const SETTLE_DAYS = 30;
/** Starting stock as a share of the target (the shelves start nearly full). */
const START_SHARE = 0.9;

/**
 * One job: its key, the name on a worker, the smallest settlement tier it exists in (1 hamlet, 2 town, 3 large town, 4 city), what one worker makes
 * in a day, and what one worker uses in a day to do it. Ordered so that a job's inputs come from jobs listed before it.
 */
const job = (key, name, tier, makes, needs = {}) => ({key, name, tier, makes, needs});

export const JOBS = [
  job("farmer", "farmer", 1, {wheat: 14, potato: 8, carrot: 8, berries: 10, pumpkin: 3, watermelon: 3, wheat_seeds: 8, seedling: 6, fiber: 14, sugar: 6}),
  job("miller", "miller", 1, {flour: 12}, {wheat: 12}), // the mill (a windmill or a watermill) grinds the farmers' wheat; the baker works from flour
  job("gardener", "gardener", 1, {apple: 8, cherries: 6, blueberries: 6, acorn: 4, sapling_oak: 2, sapling_cherry: 2, flower_sunpoppy: 8, flower_bluebell: 6, fertilizer: 4, plant_ficus: 1}),
  job("herder", "herder", 1, {egg: 8, chop: 6, hide: 8, bone: 6, feather: 6, wool_white: 6, wool_cream: 4, wool_charcoal: 4, tuft: 6}),
  job("beekeeper", "beekeeper", 1, {honey: 8, wax: 4}, {flower_sunpoppy: 2}),
  job("fisher", "fisher", 1, {raw_fish: 8, raw_salmon: 5, kelp: 6, seaweed: 4, bait: 8, eel_skin: 2, tide_pearl: 1}),
  job("woodcutter", "woodcutter", 1, {oak_planks: 16, twig_ball: 4}),
  job("miner", "miner", 1, {copper_lump: 10, iron_lump: 10, coal: 12, flint: 6, pebble: 40, glow_dust: 4, salt: 3, rock_salt: 4, slag_chunk: 2}),
  job("herbalist", "herbalist", 1, {fern: 5, glowcap: 5, spore: 4, toadcap: 3, moon_spore: 2}),
  job("ropemaker", "ropemaker", 1, {string: 8, rope: 8}, {fiber: 6}),
  job("papermaker", "papermaker", 1, {paper: 14, ink: 7}, {fiber: 6, berries: 2}),
  job("smelter", "smelter", 1, {copper_ingot: 6, iron_ingot: 6}, {copper_lump: 6, iron_lump: 6, coal: 4}),
  job("glassblower", "glassblower", 2, {glass: 8, lens_fragment: 1, jump_bottle: 1}, {pebble: 8, coal: 1}),
  job("baker", "baker", 1, {trail_loaf: 6, bread: 6, cookie: 8, jelly_pop: 4, fruit_tart: 3, pumpkin_pie: 3, cake: 3}, {flour: 6, honey: 1, berries: 3, egg: 2, pumpkin: 1}),
  job("cook", "cook", 1, {meat_pie: 3, sausage: 4, smoked_fish: 3, grilled_chop: 3, cooked_fish: 3, cooked_salmon: 3, baked_potato: 3, forager_mix: 2, dried_kelp: 4, cider: 3, herbal_tea: 3, glow_stew: 2},
    {chop: 3, raw_fish: 2, raw_salmon: 2, potato: 3, apple: 4, kelp: 2, fern: 1, glowcap: 1, egg: 1, salt: 1}),
  job("confectioner", "confectioner", 2, {lollipop_red: 4, lollipop_lime: 4, lollipop_blue: 4, rock_candy: 4, honey_drop: 6, toffee: 4}, {honey: 3, berries: 2, sugar: 3}),
  job("brewer", "potion brewer", 2, {potion_heal: 3, potion_antidote: 3, potion_night: 3, potion_swift: 3}, {glass: 4, fern: 3, glowcap: 3, toadcap: 2, spore: 2, honey: 1}),
  job("smith", "smith", 1, {copper_pickaxe: 1, copper_hatchet: 1, copper_spade: 1, iron_pickaxe: 1, iron_hatchet: 1, iron_spade: 1, shears: 1, flint_steel: 2, copper_hoe: 1, pail: 1, water_pail: 1, watering_can: 1, fishing_rod: 1},
    {copper_ingot: 3, iron_ingot: 3, coal: 1, oak_planks: 2}),
  job("tinker", "tinker", 2, {reel_hook: 1, zip_handle: 1, bolt: 14, glimmer_wand: 1, fuse_lighter: 1, pointer: 1, spyglass: 1, clock: 1, depth_meter: 1, bridge_roll: 1, leaf_glider: 1},
    {iron_ingot: 3, copper_ingot: 2, glass: 1, paper: 1, string: 1}),
  job("weaponsmith", "weapon smith", 2, {copper_sword: 1, iron_sword: 1, slag_sword: 1, pebble_pistol: 1, bolt_slinger: 1, rivet_bow: 1, frost_cell: 6, spark_cell: 6}, {iron_ingot: 4, copper_ingot: 2, slag_chunk: 1, coal: 1}),
  job("armourer", "armourer", 2, {copper_cap: 1, copper_vest: 1, copper_boots: 1, copper_legs: 1, iron_cap: 1, iron_vest: 1, iron_boots: 1, iron_legs: 1, slag_vest: 1}, {iron_ingot: 4, copper_ingot: 3, hide: 1, slag_chunk: 1}),
  job("chandler", "chandler", 1, {torch: 14, lantern: 2, glow_stick: 6, hand_lantern: 1, lamp_cap: 1, candle: 5, candle_holder: 1, lantern_paper_warm: 2, lantern_paper_blue: 1}, {wax: 4, string: 2, coal: 2, glow_dust: 1, iron_ingot: 1, paper: 1}),
  job("tailor", "tailor", 2, {dye_red: 4, dye_blue: 4, dye_yellow: 4, dye_green: 4, curtain_red: 1, carpet_red: 3, gnome_hat: 1, hide_cap: 1, hide_vest: 1, hide_boots: 1, hide_legs: 1, backpack: 1, umbrella: 1, fluff_pink: 6, fluff_yellow: 6, saddle: 1, lead: 1, name_tag: 1},
    {wool_white: 3, hide: 3, flower_sunpoppy: 1, flower_bluebell: 1, string: 1}),
  job("carpenter", "carpenter", 1, {chair_oak: 1, stool_oak: 1, bench_oak: 1, table_round_oak: 1, wardrobe_oak: 1, bookcase_oak: 1, rowboat: 1, flower_pot: 2, beehive: 1, buddy_box: 1, rug_red: 1, picture_hills: 1, lamp_floor_brass: 1, mirror: 1, clock_dark: 1},
    {oak_planks: 8, glass: 1, wool_white: 1, iron_ingot: 1}),
  job("toymaker", "toymaker", 2, {spring_pad: 1, toy_bear: 1, toy_blocks: 1, music_box: 1, copper_ball: 2, pet_treat: 6, buddy_feed: 2}, {oak_planks: 2, wool_white: 2, honey: 1, wheat: 2, copper_ingot: 1}),
  job("scribe", "scribe", 2, {wayfarer_map: 2, field_guide: 1, almanac: 1, songbook: 1}, {paper: 4, ink: 2}),
  job("luthier", "luthier", 3, {jukebox: 1, disc_brook: 1, disc_market: 1, disc_lantern: 1, disc_dune: 1, disc_frost: 1, disc_deep: 1, disc_moon: 1, disc_harbour: 1, bell: 1, chimestone: 4}, {oak_planks: 3, copper_ingot: 2, paper: 1}),
  job("gemcutter", "gemcutter", 3, {shard_rose: 1, shard_amber: 1, shard_jade: 1, shard_teal: 1, shard_azure: 1, shard_violet: 1, frostgem: 1, sunstone: 1}, {pebble: 8, coal: 1}),
  job("bookbinder", "bookbinder", 3, Object.fromEntries(["home", "kettle", "bough", "noonwatch", "gloam", "moor", "kilnglass", "hushbell", "ropeway", "mirrormere", "saltcellar", "moon", "garden", "tide", "ember", "frost", "lowtide"].map(a => [`book_${a}`, 0.8])),
    {paper: 14, ink: 7, wax: 7, loose_page: 14}),
  job("astronaut", "astronaut", 4, {diving_helm: 1, glow_visor: 1, rocket_boots: 1, fuel_can: 2, power_cell: 2, ship_glass: 1, pilot_seat: 1, ship_thruster: 1, ship_kit: 1, vehicle_seat: 1, shield_visor: 1, radiation_shield: 2, regolith: 6, lunar_ice: 4}, {}),
];

/** Pure function. A job by key. @example jobOf("baker").name // "baker" */
export const jobOf = key => JOBS.find(j => j.key === key);

/** Where goods come from when no one in the settlement can make them: the job that brings them in and the word for the route. */
export const IMPORT_ROUTE = {caravan: "a caravan", orbit: "a run from orbit"};

/** Pure function. The route that brings a good in: orbit for what an astronaut sells, a caravan for the rest. @example routeOf("diving_helm") // "orbit" */
export const routeOf = item => jobOf("astronaut").makes[item] ? "orbit" : "caravan";

/**
 * Pure function. The goods a shop kind deals in: what it sells and what it buys (its own stock and the fair set).
 *
 * @param {string} kindKey @returns {{sold: string[], bought: string[]}}
 * @example goodsOfKind("potion").sold.includes("potion_heal") // true
 */
export function goodsOfKind(kindKey) {
  const k = KIND[kindKey];
  return {sold: [...(k.rotate ? LINK_BOOKS.map(a => `book_${a}`) : []), ...k.sells.map(s => s[0])], bought: k.buys};
}

/**
 * Pure function. Units a day the folk of a settlement of a tier use of a sold good: cheap goods more, dear goods less.
 *
 * @example useOfSold("pebble", 1) // 2 (a pebble is worth almost nothing: close to the full 2 a day)
 */
export const useOfSold = (item, tier) => USE_SOLD * tier / (1 + valueOf(item) / HALF_USE_PRICE);

/**
 * Pure function. The jobs and imports a settlement needs for its shops. Starts from the goods the shops deal in and follows each good to the job
 * that makes it (the first job of a tier the settlement has), and that job's inputs to theirs, until nothing new is needed. A good no local job
 * makes is imported. Linking books are always bound by the bookbinder or imported whole, like any other good.
 *
 * @param {string[]} kindKeys - shop kinds standing in the settlement
 * @param {number} tier - 1 hamlet, 2 town, 3 large town, 4 city (workers per job = tier)
 * @returns {{tier: number, jobs: object[], imports: string[], folk: Object<string, number>, use: Object<string, number>, target: Object<string, number>, items: string[]}}
 *   `folk` is the units per day the people use of each good, `use` the same plus what the jobs use, `target` the stock producers aim for; a job's
 *   `workers` is its capacity in workers (not a whole number)
 *
 * @example buildRoster(["bakery"], 1).jobs.map(j => j.key).includes("farmer") // true (the baker's wheat)
 * @example buildRoster(["pawn"], 1).jobs.length > 0 // true (it sells what others make)
 */
export function buildRoster(kindKeys, tier) {
  const sold = new Set(), bought = new Set();
  for (const k of kindKeys) { const g = goodsOfKind(k); g.sold.forEach(i => sold.add(i)); g.bought.forEach(i => bought.add(i)); }
  const maker = new Map(), imports = new Set(), chosen = new Set(), queue = [...sold];
  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    if (maker.has(item) || imports.has(item)) continue;
    const j = JOBS.find(j => j.tier <= tier && j.makes[item] !== undefined);
    if (!j) { imports.add(item); continue; }
    maker.set(item, j);
    if (!chosen.has(j.key)) { chosen.add(j.key); for (const n of Object.keys(j.needs)) queue.push(n); }
  }
  const folk = {};
  for (const i of sold) folk[i] = useOfSold(i, tier);
  for (const i of bought) if (!sold.has(i) && (maker.has(i) || imports.has(i) || JOBS.some(j => chosen.has(j.key) && j.needs[i]))) folk[i] = (folk[i] ?? 0) + USE_BOUGHT * tier;
  const use = {...folk}, jobs = [];
  for (const j of [...JOBS].reverse()) {
    if (!chosen.has(j.key)) continue;
    const runs = Math.max(0, ...Object.entries(j.makes).filter(([i]) => maker.get(i) === j).map(([i, q]) => (use[i] ?? 0) / q));
    const workers = runs * CAPACITY_SLACK;
    for (const [n, q] of Object.entries(j.needs)) use[n] = (use[n] ?? 0) + q * workers;
    jobs.unshift({...j, workers});
  }
  const target = Object.fromEntries(Object.entries(use).map(([i, u]) => [i, u * TARGET_DAYS]));
  return {tier, jobs, imports: [...imports], maker, folk, use, target, items: Object.keys(use)};
}

/**
 * Pure function. A new state for a settlement at an hour: every stocked good at START_SHARE of its target.
 *
 * @param {object} roster - from buildRoster @param {number} hour - game hours since the world began
 * @returns {{at: number, stock: Object<string, number>}}
 * @example startState(buildRoster(["bakery"], 1), 0).stock.bread > 0 // true
 */
export function startState(roster, hour) {
  return {at: hour, stock: Object.fromEntries(roster.items.map(i => [i, roster.target[i] * START_SHARE]))};
}

/**
 * Pure function. How hard a producer works for a good with this stock against its target: full speed while the shelves are below three quarters
 * of the target, nothing once they pass one and a quarter, a straight ramp between.
 *
 * @example throttle(0, 10) // 1
 * @example throttle(10, 10) // 0.5
 * @example throttle(13, 10) // 0
 */
export function throttle(stock, target) {
  if (target <= 0) return 0;
  const k = stock / target;
  return Math.min(1, Math.max(0, (STOP_AT - k) / (STOP_AT - FULL_SPEED_UNTIL)));
}

/**
 * Command. Runs the settlement for a slice of a day: the folk use their goods, then every job in order works as hard as its stock allows (limited
 * by what it has to work with), and the caravans and the orbital runs bring in what no job here makes. Changes `state.stock` and counts what
 * the folk wanted and could not get in `state.short`.
 *
 * @param {{at: number, stock: Object<string, number>, short?: Object<string, number>}} state
 * @param {object} roster @param {number} days - length of the slice in days (1/24 is an hour)
 */
export function stepState(state, roster, days) {
  const st = state.stock, short = state.short ??= {};
  for (const [item, u] of Object.entries(roster.folk)) {
    if (roster.maker.has(item) || roster.imports.includes(item)) {
      const want = u * days, have = st[item] ?? 0;
      if (want > have) short[item] = (short[item] ?? 0) + want - have;
      st[item] = Math.max(0, have - want);
    }
  }
  const work = (makes, needs, workers) => {
    const outs = Object.entries(makes).filter(([i]) => roster.target[i] > 0);
    if (!outs.length) return;
    const thr = outs.map(([i]) => throttle(st[i] ?? 0, roster.target[i])), mean = thr.reduce((a, b) => a + b, 0) / thr.length;
    if (mean <= 0) return;
    const full = mean * workers * days;
    let ratio = 1;
    for (const [n, q] of Object.entries(needs)) ratio = Math.min(ratio, (st[n] ?? 0) / (q * full));
    ratio = Math.max(0, Math.min(1, ratio));
    for (const [n, q] of Object.entries(needs)) st[n] = Math.max(0, (st[n] ?? 0) - q * full * ratio);
    outs.forEach(([i, q], k) => { st[i] = (st[i] ?? 0) + q * workers * days * thr[k] * ratio; });
  };
  for (const j of roster.jobs) work(j.makes, j.needs, j.workers);
  for (const item of roster.imports) work({[item]: roster.use[item] * IMPORT_RATE / roster.tier}, {}, roster.tier);
}

/**
 * Command. Catches a state up to a game hour. A short absence is stepped hour by hour; a long one a day at a time for at most SETTLE_DAYS (the
 * numbers have settled by then).
 *
 * @param {object} state @param {object} roster @param {number} hour - game hours since the world began
 * @returns {number} the number of steps taken
 */
export function advance(state, roster, hour) {
  const gone = hour - state.at;
  if (gone <= 0) return 0;
  let steps = 0;
  if (gone <= HOURLY_CATCHUP) {
    for (let h = gone; h > 0; h -= 1) { stepState(state, roster, Math.min(1, h) / DAY_HOURS); steps++; }
  } else {
    const days = Math.min(SETTLE_DAYS, Math.floor(gone / DAY_HOURS));
    for (let d = 0; d < days * SLICES_PER_DAY; d++) { stepState(state, roster, 1 / SLICES_PER_DAY); steps++; }
  }
  state.at = hour;
  return steps;
}

/**
 * Pure function. The price mood of a good in a settlement: below 1 when the shelves are over full, above 1 when they run low, times the import
 * markup for a good that is brought in.
 *
 * @param {object} state @param {object} roster @param {string} item
 * @returns {number}
 * @example moodOf({at: 0, stock: {bread: 8}}, {target: {bread: 8}, imports: []}, "bread") // 1
 */
export function moodOf(state, roster, item) {
  const target = roster.target[item];
  if (!target) return 1;
  return mood(state.stock[item] ?? 0, target) * (roster.imports.includes(item) ? IMPORT_MARKUP : 1);
}

/**
 * Command. A trade moves stock: the player buys (stock falls) or sells (stock rises).
 *
 * @param {object} state @param {string} item @param {number} n - positive buys from the shop, negative sells to it
 * @returns {boolean} false when the shop has fewer than n (nothing changes)
 */
export function take(state, item, n) {
  const have = state.stock[item] ?? 0;
  if (n > have) return false;
  state.stock[item] = have - n;
  return true;
}

/**
 * Pure function. A plain-words line for a shop or a worker: what a kind makes or sells, who makes it, what they need.
 *
 * @param {object} roster @param {string} kindKey @returns {string}
 * @example describeKind(buildRoster(["bakery"], 1), "bakery").includes("baker") // true
 */
export function describeKind(roster, kindKey) {
  const {sold} = goodsOfKind(kindKey), makers = new Set(), imported = new Set();
  for (const item of sold) { const j = roster.maker.get(item); if (j) makers.add(j.name); else if (roster.imports.includes(item)) imported.add(IMPORT_ROUTE[routeOf(item)]); }
  const parts = [];
  if (makers.size) parts.push(`stocked by the ${[...makers].join(", the ")}`);
  if (imported.size) parts.push(`some of it comes in by ${[...imported].join(" and ")}`);
  return parts.join("; ");
}

/**
 * Pure function. The one line a shop says as its trade window opens (owner: "short and meaningful"): what is running low, which the player can act on, else who stocks it.
 *
 * @param {string} name - the shop's name @param {string} stocked - from `describeKind` @param {number} low - goods running low @param {number} total - goods the shop sells
 * @returns {string}
 * @example greetLine("Bakery", "stocked by the baker; some of it comes in by road", 0, 8) // "Bakery: stocked by the baker."
 * @example greetLine("Bakery", "stocked by the baker", 2, 8) // "Bakery: 2 of 8 goods are running low."
 * @example greetLine("Bakery", "", 0, 8) // "Bakery."
 */
export const greetLine = (name, stocked, low, total) => low ? `${name}: ${low} of ${total} goods are running low.` : stocked ? `${name}: ${stocked.split(";")[0]}.` : `${name}.`;

/**
 * Pure function. A plain-words line for a worker: what they make and what they need.
 *
 * @param {object} j - a job @returns {string}
 * @example describeJob(jobOf("baker")).startsWith("A baker") // true
 */
export function describeJob(j) {
  const name = s => s.replace(/_/g, " ");
  const makes = Object.keys(j.makes).slice(0, 4).map(name).join(", "), needs = Object.keys(j.needs).slice(0, 4).map(name).join(", ");
  return `A ${j.name}. Makes ${makes}${Object.keys(j.makes).length > 4 ? " and more" : ""}${needs ? `, from ${needs}` : ""}.`;
}
