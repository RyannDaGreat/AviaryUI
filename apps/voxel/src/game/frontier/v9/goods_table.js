// Frontier v9 goods and recipes: THE ONE TABLE. Every good the sim knows and what each trade makes from what lives here and nowhere else, because a later agent (actor1) will
// generate these rows from the game's real item list. The goods are abstract (one unit of "grain" is not one item) but each names the nearest real game item (`item`).
// Nothing here is a price: v9 has no base price per good. `seed` is a rough first belief about what one unit fetches, in coin: it is only (a) what each new person believes before
// they have traded the good and (b) the number a town's `price` shows until the first deal there (priceOf says "unknown" until then). The seeds are the old v8 base prices:
// invented, NOT approved by owner. `cover` is days of use a town wants in store (invented, not approved by owner), `useFloor` the least use per resident per day a stock target is computed from.
// Tools: the `tools` good is a tool someone crafted (a pickaxe-style item); `toolItem` names the tool a trade works with (a hoe, a rod, a pickaxe...). Wear (TOOL_WEAR, MIND.toolLife) is in data.js.

/**
 * The goods, in sim order (the index of a good is its position here; the snapshot keys goods by `id`).
 * id: sim key | item: nearest real game item | seed: first belief, coin per unit | food: meals per unit | spoil: share lost per month in store | cover: days of use wanted in store | useFloor: least use per resident per day
 * @type {Array<{id: string, item: string, seed: number, food: number, spoil: number, cover: number, useFloor: number}>}
 */
export const GOOD_ROWS = [
  {id: "grain",     item: "wheat",           seed: 2,  food: 1,   spoil: 0.005, cover: 8,  useFloor: 0.1},
  {id: "fish",      item: "cod",             seed: 3,  food: 1.2, spoil: 0.04,  cover: 6,  useFloor: 0.05},
  {id: "bread",     item: "bread",           seed: 6,  food: 2.5, spoil: 0.03,  cover: 4,  useFloor: 0.05},
  {id: "wood",      item: "oak_log",         seed: 2,  food: 0,   spoil: 0,     cover: 8,  useFloor: 0.02},
  {id: "plank",     item: "oak_planks",      seed: 5,  food: 0,   spoil: 0,     cover: 8,  useFloor: 0.05},
  {id: "stone",     item: "cobblestone",     seed: 3,  food: 0,   spoil: 0,     cover: 8,  useFloor: 0.05},
  {id: "ore",       item: "raw_copper",      seed: 4,  food: 0,   spoil: 0,     cover: 8,  useFloor: 0.02},
  {id: "tools",     item: "iron_pickaxe",    seed: 15, food: 0,   spoil: 0,     cover: 10, useFloor: 0.01},
  {id: "paper",     item: "paper",           seed: 4,  food: 0,   spoil: 0,     cover: 8,  useFloor: 0.01},
  {id: "fireworks", item: "firework_rocket", seed: 20, food: 0,   spoil: 0,     cover: 12, useFloor: 0},
];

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
