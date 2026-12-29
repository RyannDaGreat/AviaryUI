// Frontier v1 data tables and tuning constants. Every number is a starting value for the balance harness (agents/reports/frontier295.md
// sections 3-7 and 14) and is NOT approved by the owner. Limits carry their reason; tuning values are not limits on the player.

/** Goods quantities are integers in hundredths of a unit (exact conservation with integer math). */
export const Q = 100;
/** Frontier days per year: 4 seasons of 3 days (report section 1.1: a season changes every 36 real minutes at 1x). */
export const DAYS_PER_YEAR = 12;
export const DAYS_PER_SEASON = 3;
/** Blocks a loaded walker covers in one working day on a finished road (720 s day, 4.3 blocks/s, about a third of the day on the road). */
export const BLOCKS_PER_DAY = 1000;

// ---- goods ----
export const GOODS = ["grain", "fish", "bread", "wood", "stone", "ore", "coal", "plank", "iron", "tools", "paper", "books", "fireworks"];
export const G = Object.fromEntries(GOODS.map((g, i) => [g, i]));
/** Per good: kg per unit (haul cost), base value in coin, spoil fraction per day, target cover days, nutrition per unit (food). */
export const GOOD = {
  grain:     {kg: 1,   base: 3,  spoil: 0.005, cover: 6, food: 0.7},
  fish:      {kg: 1,   base: 5,  spoil: 0.05,  cover: 4, food: 1.0},
  bread:     {kg: 0.5, base: 8,  spoil: 0.03,  cover: 4, food: 1.3},
  wood:      {kg: 3,   base: 2,  spoil: 0,     cover: 6, food: 0},
  stone:     {kg: 8,   base: 2,  spoil: 0,     cover: 6, food: 0},
  ore:       {kg: 6,   base: 4,  spoil: 0,     cover: 6, food: 0},
  coal:      {kg: 2,   base: 4,  spoil: 0,     cover: 6, food: 0},
  plank:     {kg: 2,   base: 5,  spoil: 0,     cover: 6, food: 0},
  iron:      {kg: 3,   base: 18, spoil: 0,     cover: 6, food: 0},
  tools:     {kg: 2,   base: 50, spoil: 0,     cover: 8, food: 0},
  paper:     {kg: 0.3, base: 8,  spoil: 0,     cover: 6, food: 0},
  books:     {kg: 0.8, base: 70, spoil: 0,     cover: 8, food: 0},
  fireworks: {kg: 0.5, base: 45, spoil: 0,     cover: 6, food: 0},
};
export const FOODS = ["grain", "fish", "bread"].map(g => G[g]);
/** Background demand per resident per day (units) for the price's cover estimate: a good nobody bought this week still has some use. */
export const DEMAND_FLOOR = {grain: 0.3, fish: 0.2, bread: 0.3, wood: 0.15, stone: 0.05, ore: 0.02, coal: 0.03, plank: 0.05, iron: 0.01, tools: 0.01, paper: 0.01, books: 0.005, fireworks: 0.005};

// ---- jobs ----
// out: good made; inputs: units used per unit made; site: town resource that scales raw yield; bldg: workplace kind; base: units per worker-day
// at skill factor 1; tools: whether tools raise output.
export const JOBS = ["farmer", "fisher", "woodcutter", "quarrier", "miner", "collier", "baker", "sawyer", "smelter", "smith", "papermaker",
  "scribe", "pyrotechnist", "musician", "builder", "trader", "guard", "idle"];
export const J = Object.fromEntries(JOBS.map((j, i) => [j, i]));
export const JOB = {
  farmer:       {out: "grain", inputs: {}, site: "fertile", bldg: "farm", base: 5.0, tools: true},
  fisher:       {out: "fish", inputs: {}, site: "fish", bldg: "fishery", base: 3.5, tools: true},
  woodcutter:   {out: "wood", inputs: {}, site: "forest", bldg: "lumbercamp", base: 5.0, tools: true},
  quarrier:     {out: "stone", inputs: {}, site: "stone", bldg: "quarry", base: 5.0, tools: true},
  miner:        {out: "ore", inputs: {}, site: "ore", bldg: "mine", base: 3.0, tools: true},
  collier:      {out: "coal", inputs: {wood: 2}, site: null, bldg: "coalpit", base: 3.0, tools: false},
  baker:        {out: "bread", inputs: {grain: 1}, site: null, bldg: "bakery", base: 8.0, tools: false},
  sawyer:       {out: "plank", inputs: {wood: 1}, site: null, bldg: "sawmill", base: 5.0, tools: true},
  smelter:      {out: "iron", inputs: {ore: 2, coal: 1}, site: null, bldg: "furnace", base: 2.0, tools: false},
  smith:        {out: "tools", inputs: {iron: 1, wood: 0.5}, site: null, bldg: "forge", base: 1.0, tools: false},
  papermaker:   {out: "paper", inputs: {wood: 0.5}, site: null, bldg: "papermill", base: 4.0, tools: false},
  scribe:       {out: "books", inputs: {paper: 2}, site: null, bldg: null, base: 0.25, tools: false},
  pyrotechnist: {out: "fireworks", inputs: {coal: 1, paper: 1}, site: null, bldg: "workshop", base: 1.5, tools: false},
  musician:     {service: true},
  builder:      {service: true},
  trader:       {service: true},
  guard:        {service: true},
  idle:         {service: true},
};
/** A collier on a coal seam this rich digs coal (no wood input) at base x seam richness instead of burning wood. */
export const COAL_SEAM = 0.3;
/** Fuel (coal per iron) multiplier by furnace tier: the big furnace wastes less (owner: one expensive furnace beats many cheap ones). */
export const FURNACE_FUEL = [0, 1.0, 0.7, 0.45];

// ---- buildings ----
/** Workplace tiers: plots used, worker slots, output multiplier, materials {stone, plank, iron}, labor (builder-days), fire risk factor. */
export const TIER = [null,
  {plots: 1, slots: 3, mult: 1.0, cost: {plank: 20, stone: 10, iron: 0}, labor: 6, fire: 1.0},
  {plots: 2, slots: 6, mult: 1.35, cost: {plank: 30, stone: 60, iron: 4}, labor: 16, fire: 0.2},
  {plots: 3, slots: 10, mult: 1.8, cost: {plank: 40, stone: 150, iron: 15}, labor: 40, fire: 0.05},
];
/** Houses by tier: plots, beds, materials, labor. */
export const HOUSE = [null,
  {plots: 1, beds: 4, cost: {plank: 15, stone: 5, iron: 0}, labor: 5, fire: 1.0},
  {plots: 1, beds: 6, cost: {plank: 20, stone: 40, iron: 1}, labor: 12, fire: 0.2},
  {plots: 2, beds: 16, cost: {plank: 40, stone: 120, iron: 6}, labor: 36, fire: 0.05},
];
/** Workplaces that hold a fire (owner: a brick kitchen is less likely to burn). */
export const FIRE_KINDS = new Set(["bakery", "forge", "furnace", "workshop"]);
/** Institutions: plots, materials, labor, minimum town stage index (0 hamlet .. 3 city). */
export const INSTITUTION = {
  tavern:  {plots: 1, cost: {plank: 20, stone: 10, iron: 0}, labor: 6, stage: 1},
  hall:    {plots: 2, cost: {plank: 40, stone: 80, iron: 4}, labor: 24, stage: 2},
  library: {plots: 2, cost: {plank: 40, stone: 40, iron: 2}, labor: 18, stage: 2},
};
/** Town stages by population (report 1.5); a town steps down at STAGE_DOWN of a threshold so the stage does not flicker. */
export const STAGES = ["hamlet", "village", "town", "city"];
export const STAGE_AT = [0, 15, 35, 70];
export const STAGE_DOWN = 0.75;
/** Plots a site holds before any wall, and plots each wall ring adds (clearing and defending land costs: owner "limited space"). */
export const BASE_PLOTS = 22;
export const RING_PLOTS = 14;
/** Stone per plot of perimeter for a wall ring: perimeter grows like sqrt(area), so walls have economies of scale. */
export const RING_STONE_PER_ROOT = 40;
export const RING_LABOR_PER_ROOT = 10;
/** Zombie leak multiplier by wall tier (0 rings, 1, 2, 3+). */
export const WALL_LEAK = [1, 0.35, 0.12, 0.05];

// ---- roads ----
/** Blocks per road segment (one stage value each); 8 blocks keeps the voxel stage function small per chunk. */
export const SEG_BLOCKS = 8;
/** Per segment and stage step: builder-days and stone (bridges also planks). Stages: 0 stakes .. 5 done. */
export const SEG_LABOR = 0.5;
export const SEG_STONE = [0, 0, 0, 1, 2, 2];
export const BRIDGE_PLANK = 4;
/** Walking speed factor on an unfinished trail vs a finished road. */
export const TRAIL_SPEED = 0.4;
/** Carry per trader trip in kg: on foot, and with a cart (needs every segment at stage >= CART_STAGE). */
export const CARRY_FOOT = 30;
export const CARRY_CART = 300;
export const CART_STAGE = 3;

// ---- people ----
export const ADULT_AGE = 18, YOUTH_AGE = 14, ELDER_AGE = 60;
/** Food (nutrition units) a person needs per day by age group; a household garden gives every adult GARDEN free (subsistence floor). */
export const NEED_FOOD = {child: 0.5, adult: 1.0, elder: 0.8};
export const GARDEN = 0.3;
/** Wood burnt per person per day for heat; winter doubles it. */
export const HEAT_WOOD = 0.1;
/** Tool wear per worker-day (a tool lasts about 1/TOOL_WEAR days) and the output bonus of having one. */
export const TOOL_WEAR = 1 / 30;
export const TOOL_BONUS = 1.25;
/** Death hazard per year: DEATH_BASE + DEATH_AGE * (age - 30)^2 past age 30. */
export const DEATH_BASE = 0.003, DEATH_AGE = 0.00005;
/** Days at near-zero food before starvation can kill, and the daily chance after that. */
export const STARVE_DAYS = 4, STARVE_P = 0.3;
/** Births per fertile married woman per year at full food, bed and mood factors; fertile age range. */
export const BIRTH_RATE = 0.4, FERTILE = [18, 42];
/** Marriage chance per unmarried adult woman per year when a partner is available; max age gap. */
export const MARRY_RATE = 0.5, MARRY_GAP = 12;
/** Skill gain per working day at skill 0 (falls linearly to 0 at SKILL_SAT), book multiplier while below the book's level. */
export const SKILL_GAIN = 0.35, SKILL_SAT = 120, BOOK_MULT = 3;
/** Job review chance per adult per day (the stagger that damps cobweb swings), switch edge, days lost retooling. */
export const REVIEW_P = 1 / 6, SWITCH_EDGE = 0.25, SWITCH_DAYS = 2;
/** Migration: review chance per household per day and the attractiveness edge a move needs. */
export const MOVE_P = 1 / 24, MOVE_EDGE = 0.5;
/** Smoothing weight of one day in price and income averages (about a 4-day memory). */
export const EMA = 0.25;
/** Market spread (bid below, ask above the price), kept by the treasury. */
export const SPREAD = 0.10;
/** Levy per day on a person's coin above LEVY_FREE_DAYS of the town's median income (anti-hoarding, report 3.5). */
export const LEVY = 0.01, LEVY_FREE_DAYS = 20;
/** Starting coin per adult and treasury coin per resident. */
export const START_COIN = 40, START_TREASURY = 30;
/** Coin a person keeps for daily needs (days of a median income); above it a share per day goes on comforts (books, fireworks, furniture):
 * the sink that brings coin back to the market (X3 lesson: money needs sinks, report section 3.5). */
export const COMFORT_KEEP_DAYS = 10, COMFORT_SPEND = 0.10;
/** Comfort goods and the fun one unit gives. */
export const COMFORTS = {plank: 0.04, iron: 0.06, tools: 0.08, paper: 0.03, books: 0.3, fireworks: 0.25};
/** Input advance: the treasury lends a producer up to this many days of input cost; sales repay it first (no coin is created). */
export const ADVANCE_DAYS = 2;

// ---- culture ----
export const TICKET = {tavern: 1, hall: 2};
export const FESTIVAL_STOCK = 6, FESTIVAL_USE = 4, FESTIVAL_NOTICE = 2;
export const FUN_DECAY = 0.06;
export const BOOK_PER_RESIDENTS = 4;

// ---- hazards ----
/** Biome hazard table: rate per town-year and the season days it can strike (0-based day of year). Only rows matching a town's biome
 * are ever sampled (owner: tornadoes stay in storm country). */
export const HAZARDS = [
  {kind: "tornado", biome: "plains", rate: 0.25, days: [3, 4, 5, 6, 7, 8]},
  {kind: "storm", biome: "coast", rate: 0.2, days: [6, 7, 8]},
];
export const FIRE_P = 0.004;
export const ZOMBIE_PRESSURE = {plains: 0.04, forest: 0.06, hills: 0.05, coast: 0.03, desert: 0.04, snow: 0.05};
export const CAMP_P = 0.003;
export const GUARD_WAGE_MULT = 1.3;

// ---- random channels (one per decision kind; see rng.js) ----
export const CH = Object.fromEntries(["world", "town", "npc", "name", "job", "move", "marry", "birth", "death", "hazard", "fire", "zombie",
  "camp", "raid", "trade", "trip", "festival", "skill", "trait", "found", "review", "busk", "explore"].map((k, i) => [k, i + 1]));
