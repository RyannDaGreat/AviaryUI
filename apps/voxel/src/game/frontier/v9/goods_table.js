// Frontier v9 goods and recipes: THE ONE TABLE. Every good the sim knows and what each trade makes from what lives here and nowhere else, because a later agent (actor1) will
// generate these rows from the game's real item list. The goods are abstract (one unit of "grain" is not one item) but each names the nearest real game item (`item`).
// Nothing here is a price: v9 has no base price per good. `seed` is a rough first belief about what one unit fetches, in coin: it is only (a) what each new person believes before
// they have traded the good and (b) the number a town's `price` shows until the first deal there (priceOf says "unknown" until then). The seeds are the old v8 base prices:
// invented, NOT approved by owner. `cover` is days of use a town wants in store (invented, not approved by owner), `useFloor` the least use per resident per day a stock target is computed from.
import {HUNT_ON, HUNT_GOOD_ROWS, HUNT_JOB_ROWS} from "./hunt.js";
// Tools: the `tools` good is a tool someone crafted (a pickaxe-style item); `toolItem` names the tool a trade works with (a hoe, a rod, a pickaxe...). Wear (TOOL_WEAR, MIND.toolLife) is in data.js.

/**
 * The goods, in sim order (the index of a good is its position here; the snapshot keys goods by `id`).
 * id: sim key | item: nearest real game item | seed: first belief, coin per unit | food: meals per unit | spoil: share lost per month in store | cover: days of use wanted in store | useFloor: least use per resident per day
 * @type {Array<{id: string, item: string, seed: number, food: number, spoil: number, cover: number, useFloor: number}>}
 */
export const GOOD_ROWS = [
  {id: "grain",     item: "wheat",           seed: 2,  food: 1,   spoil: 0.005, cover: 8,  useFloor: 0.1},
  {id: "fish",      item: "raw_fish",           seed: 3,  food: 1.2, spoil: 0.04,  cover: 6,  useFloor: 0.05},
  {id: "bread",     item: "bread",           seed: 6,  food: 2.5, spoil: 0.03,  cover: 4,  useFloor: 0.05},
  {id: "wood",      item: "oak_log",         seed: 2,  food: 0,   spoil: 0,     cover: 8,  useFloor: 0.02},
  {id: "plank",     item: "oak_planks",      seed: 5,  food: 0,   spoil: 0,     cover: 8,  useFloor: 0.05},
  {id: "stone",     item: "stone",           seed: 3,  food: 0,   spoil: 0,     cover: 8,  useFloor: 0.05},
  {id: "ore",       item: "iron_lump",         seed: 4,  food: 0,   spoil: 0,     cover: 8,  useFloor: 0.02},
  {id: "tools",     item: "iron_pickaxe",    seed: 15, food: 0,   spoil: 0,     cover: 10, useFloor: 0.01},
  {id: "paper",     item: "paper",           seed: 4,  food: 0,   spoil: 0,     cover: 8,  useFloor: 0.01},
  {id: "fireworks", item: "firework_rocket", seed: 20, food: 0,   spoil: 0,     cover: 12, useFloor: 0},
];
if (HUNT_ON) GOOD_ROWS.push(...HUNT_GOOD_ROWS); // switch hunt (hunt.js): appended after the old goods, so every old good keeps its index

/**
 * The trades that make a good (a job with `out`) and the service trades (no `out`). out: id of the good made | inputs: {good id: units per unit made} | site: resource of the town the trade works (null: a workshop) |
 * base: units per worker-day at skill factor 1 (the physical rate; stand-in for the measured per-second rate, invented, not approved by owner) | tools: whether the trade wears a tool | toolItem: the real game tool it works with.
 */
export const JOB_ROWS = {
  farmer:       {out: "grain", inputs: {}, site: "fertile", base: 5.0, tools: true, toolItem: "iron_hoe"},
  fisher:       {out: "fish", inputs: {}, site: "fish", base: 4.0, tools: true, toolItem: "fishing_rod"},
  baker:        {out: "bread", inputs: {grain: 2}, site: null, base: 3.0, tools: false},
  woodcutter:   {out: "wood", inputs: {}, site: "forest", base: 5.0, tools: true, toolItem: "iron_axe"},
  sawyer:       {out: "plank", inputs: {wood: 1}, site: null, base: 4.0, tools: true, toolItem: "iron_axe"},
  quarrier:     {out: "stone", inputs: {}, site: "stone", base: 4.0, tools: true, toolItem: "iron_pickaxe"},
  miner:        {out: "ore", inputs: {}, site: "ore", base: 3.0, tools: true, toolItem: "iron_pickaxe"},
  smith:        {out: "tools", inputs: {ore: 1, wood: 0.5}, site: null, base: 1.0, tools: false},
  papermaker:   {out: "paper", inputs: {wood: 1}, site: null, base: 3.0, tools: false},
  scribe:       {out: null, inputs: {paper: 0.5}, site: null, base: 0, tools: false},
  pyrotechnist: {out: "fireworks", inputs: {paper: 1, ore: 0.5}, site: null, base: 1.0, tools: false},
  builder:      {out: null, service: true},
  trader:       {out: null, service: true},
  guard:        {out: null, service: true},
  musician:     {out: null, service: true},
  idle:         {out: null, service: true},
};
if (HUNT_ON) Object.assign(JOB_ROWS, HUNT_JOB_ROWS); // switch hunt (hunt.js): appended after idle, so every old job keeps its index

/** Coin one meal of grain is worth at the start, the one starting constant of the labour seeds (theory1 spec 3.3; invented, not approved by owner). */
export const COIN_PER_MEAL_0 = 1;

/**
 * Pure function. First price beliefs by labour content (theory1 spec 3.3, switch seedLabour): the worker-days to make one unit of each good down its recipe chain (1 / base per day of the maker, plus the days of its inputs), over the days to make one meal of grain, times COIN_PER_MEAL_0. No hand-typed price table.
 * @param {Array<{id: string, food: number}>} goods rows like GOOD_ROWS @param {Object} jobs rows like JOB_ROWS @param {number} coinPerMeal coin one grain meal is worth
 * @returns {Object<string, number>} id -> coin per unit
 * @example labourSeeds([{id: "grain", food: 1}, {id: "wood", food: 0}], {farmer: {out: "grain", inputs: {}, base: 5}, woodcutter: {out: "wood", inputs: {}, base: 2.5}}, 1) // {grain: 1, wood: 2}
 * @example labourSeeds([{id: "grain", food: 1}, {id: "bread", food: 2.5}], {farmer: {out: "grain", inputs: {}, base: 5}, baker: {out: "bread", inputs: {grain: 2}, base: 5}}, 1) // {grain: 1, bread: 3} (a loaf: a baker's fifth of a day plus two grain)
 */
export function labourSeeds(goods, jobs, coinPerMeal) {
  const maker = Object.fromEntries(Object.values(jobs).filter(j => j.out && j.base > 0).map(j => [j.out, j]));
  const days = id => (1 / maker[id].base) + Object.entries(maker[id].inputs || {}).reduce((s, [g, r]) => s + r * days(g), 0);
  const mealDays = days("grain") / goods.find(g => g.id === "grain").food;
  return Object.fromEntries(goods.map(g => [g.id, maker[g.id] ? +(days(g.id) / mealDays * coinPerMeal).toFixed(2) : g.seed])); // a good no job makes by itself (hide, the second thing a kill gives) keeps its hand-typed seed
}

/** Seconds in one game day (the world's day, 720 s: rates_body.json, data.js BODY_BLOCKS_PER_DAY). */
export const DAY_SECONDS = 720;
/**
 * Kiln (switch `kiln`): seconds of a baker's time for one loaf at skill 0: the actor layer's craft time (actor/actor.js CRAFT_SECONDS = 4; one bread craft gives 1 loaf from 3 wheat, the game's recipe). The actor's craft time is itself "not approved by owner" and the walk to the kiln is not added yet.
 * Replaces the items base's baker rate of 3 a day (invented), which made bakers, not wheat, the limit of the whole food supply. A test should keep this equal to CRAFT_SECONDS (v9 does not import the actor).
 */
export const KILN_SECONDS_PER_LOAF = 4;

/**
 * Items base (switch `items`): one sim unit is one game item. Every value is a game fact or a named measurement; what is invented is marked. NOT approved by owner.
 * mealPoints: hunger points one sim meal is worth (farm1's household of 4 = 3.2 adult meals = 9.6 wheat a day = 3 wheat a bread, so a meal is one bread = 8 points; bread hunger from light/blockdefs.js BREAD_HUNGER, cooked fish from gaps/fishing/items.js).
 * goods: id -> {item, food (meals per item: raw wheat and raw fish are NOT food in the game; PLACEHOLDER: wheat counts as a third of a bread (the baking chain) and is eaten raw until the kiln step is enforced)}.
 * jobs: id -> recipe and rate. Rates are items per worker-day (720 s) at skill factor 1: woodcutter 10.0, miner 2.0, quarrier 0.89, smith 0.67 are mind2's body measurements (one town, 3 days); farmer is farm1's player rate (0.625 wheat per working second, 450 a day) over the unskilled villager time factor M=6 (invented link); sawyer, baker are INVENTED (unmeasured).
 * Game recipes: planks 4 per log (theory2), bread = 3 wheat at a kiln (larder/items.js), iron_pickaxe = 3 iron_ingot + 2 stick (iron_ingot = iron_lump + coal; coal is NOT modelled, 2 sticks = 1 plank), stone = 2 rubble pressed.
 * house: 91 planks, 38 logs, 24 stone_brick = 24 stone = 48 rubble, 8 builder-days (theory2/build3's work lists, 31.5 blocks per builder-day); the 116 thatch (174 fiber) and 13 fittings are NOT modelled yet (no fiber good).
 */
export const ITEMS_BASE = {
  mealPoints: 8,
  goods: {grain: {item: "wheat", food: 1 / 3}, fish: {item: "cooked_fish", food: 6 / 8}, bread: {item: "bread", food: 1}, stone: {item: "rubble", food: 0}},
  jobs: {
    farmer: {base: 450 / 6}, woodcutter: {base: 10.0}, quarrier: {base: 0.89}, miner: {base: 2.0}, smith: {base: 0.67, inputs: {ore: 3, plank: 1}},
    sawyer: {base: 16, inputs: {wood: 0.25}}, baker: {base: 3, inputs: {grain: 3}},
  },
  house: {cost: {plank: 91, wood: 38, stone: 48}, labor: 8},
};
if (HUNT_ON) ITEMS_BASE.goods.meat_pie = {item: "meat_pie", food: 1}; // a meat pie is one bread of hunger (hunt.js pieFood)
