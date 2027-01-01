// Frontier v3 (copied from v2, then changed; report section 20) constants. Every number here is invented and NOT approved by the owner (report section 16).
// v2 design (report section 18), kept in v3: towns allocate labor from shortages; producers are paid on output by the town store;
// food is rationed from the store (money buys comforts, not survival); births follow smooth bed and food slack.

/** Goods are integer centi-units (Q per unit) so the goods ledger balances exactly. */
export const Q = 100;
export const DAYS_PER_YEAR = 12;
/** Season of a day of the year (4 seasons of 3 days). */
export const SEASON_DAYS = 3;

// ---- goods and jobs: the table lives in goods_table.js (v9: no base price per good; seed = a first belief, see there)
import {EXHAUSTION, saturationOf} from "../../saturation.js";
import {NEAR_RF1, rf1Farm} from "./farmlaw.js";
import {items, ITEM} from "../../items.js";
import {GOOD_ROWS, JOB_ROWS, labourSeeds, COIN_PER_MEAL_0, ITEMS_BASE, DAY_SECONDS, KILN_SECONDS_PER_LOAF} from "./goods_table.js";
import {HUNT_ON, HUNT_JOB_MIX} from "./hunt.js";
export const GOODS = GOOD_ROWS.map(r => r.id);
export const G = Object.fromEntries(GOODS.map((g, i) => [g, i]));
export const GOOD = Object.fromEntries(GOOD_ROWS.map(({id, ...rest}) => [id, rest]));
export const FOODS = HUNT_ON ? [G.grain, G.fish, G.bread, G.meat_pie] : [G.grain, G.fish, G.bread]; // switch hunt: a meat pie is a fourth kind of food (hunt.js)
/** Smallest use per resident per day a stock target is computed from (a good nobody uses yet still keeps a little stock). */
export const USE_FLOOR = Object.fromEntries(GOOD_ROWS.map(r => [r.id, r.useFloor]));

// ---- jobs: out good, inputs per unit out, site resource, base units per worker-day, uses tools (rows in goods_table.js)
export const JOBS = Object.keys(JOB_ROWS);
export const J = Object.fromEntries(JOBS.map((j, i) => [j, i]));
export const JOB = JOB_ROWS;
/** Producing job of each good (one maker per good). */
export const MAKER = Object.fromEntries(JOBS.filter(j => JOB[j].out).map(j => [JOB[j].out, J[j]]));
/**
 * Site capacity: a site job's output per worker falls as 1 / (1 + workers / SITE_K), so a field or fishing ground has a natural
 * carrying capacity (total output tends to base x richness x SITE_K; no hard cap). SITE_K = workers at which each yields half.
 */
export const SITE_K = 15;
/** A town with no such site at all still works it at this richness (gathering, small pits): every chain has a bootstrap path. */
export const POOR_SITE = 0.15;
/**
 * Smallest site resource a town can work at all (invented, not approved by owner; owner idea 2026-12-29: no lake, no fishing). Below it the site
 * job gives no output and nobody may take it. Between SITE_MIN and POOR_SITE the site still works at POOR_SITE richness.
 */
export const SITE_MIN = 0.1;
/**
 * v3 regional goods: forest, stone and ore sites yield richness ^ GOODS_RICH_POWER, so a rich site (0.95 -> 0.9) out-works a poor one
 * (0.3 -> 0.09) ten to one and poor towns buy instead of cutting their own (v2: woodcutting was the trade of 38 of 52 trade towns).
 * Food sites stay linear: towns still feed themselves while small (v2's population criteria passed with that).
 */
export const GOODS_RICH_POWER = 2;
export const GOODS_SITES = ["forest", "stone", "ore"];
/** Half-yield crew of forest, stone and ore sites (food sites use SITE_K): a mine or forest is limited by hands, not by land, so the best site keeps its lead as it grows. */
export const GOODS_SITE_K = 45;
/**
 * v3 guilds: workshop crafts get better with company. Output per worker x (1 + GUILD_GAIN x L / (L + GUILD_HALF)) for L workers of the
 * craft in town: a town that already has smiths makes tools cheaper than a neighbour starting out (agglomeration; saturates, no cap).
 */
export const GUILD_GAIN = 0.5, GUILD_HALF = 8;
export const GUILD_JOBS = ["sawyer", "smith", "papermaker", "pyrotechnist"];
/** Output multiplier for a worker in a workplace slot (others work by hand at 1). */
export const WORKPLACE_MULT = 1.4;
export const WORKPLACE_SLOTS = 4;
/** Tool wear per tool-using worker-day and the output bonus while the town has tools. */
export const TOOL_WEAR = 1 / 30, TOOL_BONUS = 1.25;
/**
 * Far farmer v2 (switch farmV2; econ6, main's ruling, NOT approved by the owner). The farm rule from the near game's bodies (measured by farm1/farm3 on real villagers): a farmer holds `cellsInTime` cells sown in time a year (25-33 measured, top of the range
 * taken; farm3's latest number was asked and has not come), a ripe cell gives `wheatPerCell` wheat and `seedBackPerCell` seed back, a cell is sown `cropsPerYear` times a year and one seed is sown per cell. All invented-from-measurement, named here and nowhere else.
 */
/** farmLand (econ7, not approved by the owner): arable cells a town has per unit of farm richness (invented: 33 cells x 15 farmers, so a richness-1 town holds 15 farmers at 33 cells each, as the old SITE_K fall-off halved yield at 15 farmers). */
export const CELLS_PER_RICHNESS = 495;
export const FARM_V2 = {cellsInTime: 33, cropsPerYear: 2, wheatPerCell: 1.57, seedBackPerCell: 0.95, seedSownPerCell: 1};
/** farmFlat (econ8): a first-year farm makes about 45 wheat a farmer-year against about 100 established (farm3 near-body measurement: median established field 104, first year about 45). */
export const FIRST_YEAR_SHARE = 45 / 100;
/**
 * farmField (econ9; not approved by the owner): a farm is a FIELD of cells a household holds. Wheat a year = oldCells x wheatPerCellYear + cellsClearedThisYear x newCellWheatPerYear.
 * wheatPerCellYear 2.6 and newCellWheatPerYear 1.0 and cap 122: farm3 per-field data (theory8, FM2b FARM LAW; cap = the most cells a farmer was seen to work; new clearing yields little the same year).
 * clearPerYear 45: invented, set so a first year gives about 45 wheat (the measured first-year farm). graceDays 2: a field nobody worked for 2 days is free for the next farmer (heir or buyer): invented.
 * lapseDays: a field nobody works for a year is overgrown and gone: invented.
 */
export const FARM_FIELD = {wheatPerCellYear: 2.6, newCellWheatPerYear: 1.0, cap: 122, clearPerYear: 45, graceDays: 2, lapseDays: DAYS_PER_YEAR};
/** toolUses (econ9; main ruling, not approved by the owner): a farmer's hoe lasts this many cells tilled (about 24 work-days at 5.5 cells a day), not MIND.toolLife work-days. */
export const TOOL_USES = 130;
/** farmFieldLow (econ9; main, provisional, not approved by the owner): the two-year mean per field from farm3 (144 wheat a field-year at the cap, first year 26): yields per cell that give those at FARM_FIELD.cap and clearPerYear. */
export const FARM_FIELD_LOW = {...FARM_FIELD, wheatPerCellYear: 144 / 122, newCellWheatPerYear: 26 / 45};
/** farmFieldC (econ9; theory8 arm A3c, provisional, not approved by the owner): 2.6 a cell as measured on small steady fields, but one farmer works only 55 cells (pooled open ground: 144 a field-year on about 110 cells). */
export const FARM_FIELD_C = {...FARM_FIELD, cap: 55};
/** farmFieldD (econ9; theory10 arm A3d, not approved by the owner): the NET law from farm4's two near towns (town 0 year 2: net 177 at 74 cells; Glenrock: net 152 at about 75 cells a farmer): 2.4 wheat per established cell a year, 1.0 per cell cleared within the year, growth stops at 90 cells a farmer. The far still books its seed (sowFarm: the seed sack, 5% lost a sowing), so got is a little under this. */
export const FARM_FIELD_D = {...FARM_FIELD, wheatPerCellYear: 2.4, cap: 90};
/**
 * Query (reads switch farmFieldLow). The wheat a year per old cell and per cell cleared within the year.
 * @example fieldRates() // {wheatPerCellYear: 2.6, newCellWheatPerYear: 1} with farmFieldLow 0
 */
export function fieldRates() { return ID.v9.farmFieldLow ? FARM_FIELD_LOW : ID.v9.farmFieldD ? FARM_FIELD_D : ID.v9.farmFieldC ? FARM_FIELD_C : FARM_FIELD; }
/** farmRing (econ9; farm4 count/ring_flat.json, cumulative arable cells of the nearest-town-wins count within RING_EDGES blocks of a farm lot, by near town; not approved by the owner). A far town of a biome takes one of its biome's near towns by its id. */
export const RING_EDGES = [25, 50, 100, 200, 400];
export const RING_BY_BIOME = {forest: [[7996, 19488, 49648, 101985, 218341]], plains: [[9236, 20276, 47514, 63383, 63383], [1477, 5350, 19153, 50977, 105523]], desert: [[57, 95, 103, 103, 103]], coast: [[84, 161, 239, 743, 743], [51, 97, 249, 946, 946], [44, 99, 137, 449, 449]], hills: [[2089, 5690, 13920, 34527, 77919]], snow: [[60, 87, 115, 115, 115], [27, 55, 1174, 3517, 10526]]};
/** farmRing2 (econ9; farm4 count/ring2_flat.json, same count with snow dirt counted as arable and the nearest-town-wins share out to 400 blocks; not approved by the owner): replaces RING_BY_BIOME. A desert town reaches 1848 cells at 200 blocks (103 before), a snow town 7191 within 25 blocks. */
export const RING2_BY_BIOME = {forest: [[7996, 19488, 49648, 101985, 218341]], plains: [[9236, 20276, 47514, 63383, 63383], [1477, 5350, 19705, 51561, 106107]], desert: [[57, 95, 103, 1848, 16108]], coast: [[289, 1805, 3252, 7450, 7450], [51, 97, 249, 5547, 16988], [44, 99, 287, 2882, 2926]], hills: [[2089, 5690, 13920, 34527, 77919]], snow: [[7191, 17939, 46036, 114155, 282799], [3819, 10974, 29643, 69819, 176999]]};
/** Walking speed (blocks a second, FA1 walk 4.4) for the round-trip walk to a field; a work day is DAY_SECONDS (goods_table.js) long. */
export const WALK_SPEED = 4.4;
/** farMint (econ9; coins.js STRIKES: one copper ingot is struck into 10 copper coins; one ore = one ingot is invented, not approved by the owner). */
export const MINT_COPPER_PER_ORE = 10;
/**
 * farMint = 2: the near's own chain for one struck copper lump (econ32; the near's numbers, not approved by the owner as far values): three crafts, each CRAFT_SECONDS (actor.js:53, the player's craft time at a skill factor of 1):
 * make a coal from a log at the kiln (items.js:303 coal <- 1 #log), smelt the ingot at the kiln (items.js:295 copper_ingot <- 1 copper_lump + 1 coal), strike 10 copper coin at the forge (coins.js:30 STRIKES, no coal).
 * Walks between crate, kiln and forge are not counted (the far has no places). Replaces the invented 60 s of econ21.
 */
export const STRIKE_CRAFT_SECONDS = 4, STRIKE_CRAFTS_PER_LUMP = 3, STRIKE_SECONDS_PER_LUMP = STRIKE_CRAFT_SECONDS * STRIKE_CRAFTS_PER_LUMP;
/** farMint = 2: logs (wood units, goods_table.js wood = oak_log) burnt per struck lump: one log makes the one coal the smelt takes (items.js:303, :295). */
export const STRIKE_WOOD_PER_LUMP = 1;
/**
 * Query (reads switch toolUses and MIND). Life of a new tool in the unit wear counts in: TOOL_USES cells for a farmer under toolUses, else MIND.toolLife work-days.
 * @example toolLifeOf({job: J.farmer}) // 120 with toolUses 0, 130 with toolUses 1
 */
export function toolLifeOf(n) { return ID.v9.toolUses && n.job === J.farmer ? TOOL_USES : MIND.toolLife; }
/**
 * Query (reads switch toolUses). What one work-day wears off a tool: the cells the farmer tilled today under toolUses (n.dayCells, set by sowFarm), else 1.
 * @example toolWearOf({job: J.farmer, dayCells: 5.5}) // 5.5 with toolUses 1, 1 with toolUses 0
 */
export function toolWearOf(n) { return ID.v9.toolUses && n.job === J.farmer ? n.dayCells ?? 0 : 1; }
/** Farm output by season (spring, summer, autumn, winter); averages 1. */
export const FARM_SEASON = [1.0, 1.3, 1.2, 0.5];
/** The old FARM_SEASON and FARM_V2, kept so switching farmRF1 off restores them (farmlaw.js). */
const FARM_SEASON_OLD = [...FARM_SEASON], FARM_V2_OLD = {...FARM_V2};
/** Skill factor 0.6 + 0.8 x skill / 100 (a master yields about 2.3x a novice). */
export const SKILL_BASE = 0.6, SKILL_SPAN = 0.8;
export const SKILL_GAIN = 0.35, BOOK_MULT = 3;

// ---- labor allocation (the town's job board)
/** Days over which a town wants to close a stock gap (a slow controller: no overshoot). */
export const ADJUST_DAYS = 10;
/** Workers moved to a new job per town per day: at least 1, else this share of the workforce (damping). */
export const MOVE_SHARE = 0.03;
/** Days of backlog builders aim to clear. */
export const BUILD_HORIZON = 12;
export const WORK_AGE = [16, 70];

// ---- people
export const ADULT_AGE = 18;
/** Meals per day by age group: child, adult, elder (70+). */
export const MEALS = {child: 0.6, adult: 1, elder: 0.8};
/** Death hazard per year: DEATH_BASE + DEATH_AGE * (age - 30)^2 past age 30. */
export const DEATH_BASE = 0.003, DEATH_AGE = 0.00006;
export const STARVE_DAYS = 3, STARVE_P = 0.25;
/** Births per married woman of 18-42 per year at full bed and food slack; falls with each living child. */
export const BIRTH_RATE = 0.45, FERTILE = [18, 42], KID_DAMP = 0.35;
/** Slack: factor = clamp01(0.5 + (ratio - 1) / SLACK_SPAN); ratio = beds / residents or food stock / target. A probability factor, so 0..1. */
export const SLACK_SPAN = 0.2;
export const MARRY_RATE = 0.6, MARRY_GAP = 12;
/** v8 (sex-blind courtship): each unmarried adult under MARRY_MAX_AGE courts at MARRY_EACH per year (half of v7's rate, which only women used, so couples form at about the v7 pace); ELDER_AGE: from it a death is labelled old age (a label only). Invented, not approved by owner. */
export const MARRY_EACH = MARRY_RATE / 2, MARRY_MAX_AGE = 46, ELDER_AGE = 55;
export const START_COIN = 30;
/** Coin a person keeps before comforts are bought (invented, not approved by owner). Comfort spending is COMFORT_SPEND below; people pay each other, no town takes it. */
export const COMFORT_BUFFER = 20;
/** Days of food in store at which births are no longer held back by food (half rate at half of it). */
export const BIRTH_FOOD_DAYS = 4;
/** Founding coin per resident, handed to the founding households when an original town is made (sim.js endowFounders). Invented, not approved by owner; it appears from nowhere at world creation (the ledger's opening balance). No town holds it: world.js parks it on t.treasury only until endowFounders runs. */
export const FOUNDING_COIN_PER_HEAD = 40;
/** Moving between towns: chance per household-year to look, and the attraction edge needed to go. */
export const MOVE_P = 0.08, MOVE_EDGE = 0.25;
/** Years a household stays after moving before it looks again (no ping-pong between two towns). */
export const MOVE_STAY_YEARS = 5;
/** Share of fear (0..1) a household keeps after it moves town because of fear: the move is the cure, so they do not flee again (invented, not approved by owner). */
export const FEAR_AFTER_MOVE = 0.2;
/** Lowest skill level (of the book's subject) at which a scribe can write a book: a book of level L only helps readers below L, so level 0 helps nobody (invented, not approved by owner). */
export const BOOK_MIN_LEVEL = 1;

// ---- buildings (cost in units, labor in builder-days, plots)
export const HOUSE_BEDS = 5;
export const BUILD = {
  house:     {plots: 1, cost: {plank: 10, stone: 4}, labor: 6},
  workplace: {plots: 1, cost: {plank: 12, stone: 6}, labor: 8},
  tavern:    {plots: 1, cost: {plank: 15, stone: 5}, labor: 10},
  hall:      {plots: 1, cost: {plank: 30, stone: 40, tools: 2}, labor: 30},
  library:   {plots: 2, cost: {plank: 20, stone: 20}, labor: 20},
  // v7: a log cabin, the house a town builds when its store lacks the plank or stone for a house; same beds (a family lives in it).
  // Cost and labor not approved by owner.
  cabin:     {plots: 1, cost: {wood: 16}, labor: 8},
};
/** Repairs cost this share of a new building. */
export const REPAIR_SHARE = 0.5;
export const BASE_PLOTS = 20, RING_PLOTS = 12;
/** Wall ring n (1, 2, ...) costs n times this. */
export const RING_COST = {stone: 40, labor: 30};
/** Town stages by residents, with a step down at STAGE_DOWN of the threshold (hysteresis). */
export const STAGES = ["hamlet", "village", "town", "city"];
export const STAGE_AT = [0, 15, 35, 70], STAGE_DOWN = 0.75;
/** Musician places per venue. */
export const VENUE_SLOTS = {tavern: 1, hall: 2};

// ---- roads and trade
export const SEG_BLOCKS = 25, SEG_LABOR = 2, SEG_STONE = 1;
/** Walking speed in blocks per day on a trail and on a built road; carry per trip on foot and by cart (all segments built). */
export const TRAIL_SPEED = 150, ROAD_SPEED = 300, CARRY_FOOT = 25, CARRY_CART = 120;
/** A body's walk in blocks per game day: the world's walk speed (rigacts.js T.walkSpeed, 1.2 blocks a second) over a 720 s game day (found by match2: the sim's 150 a day is 5.8 times slower). Used with the v9 walk switch; the speeds are measured in the game, not approved as a design choice by owner. */
export const BODY_BLOCKS_PER_DAY = 1.2 * 720;
/**
 * v3 standing orders: a town buys a non-food good from the neighbour that makes it with clearly less labor (IMPORT_EDGE in sim.js); the
 * supplier staffs for the order and its carriers keep the buyer's store full. Reviewed every ORDER_REVIEW_DAYS per town; an order whose
 * buyer is short while less than ORDER_KEEP of the planned amount arrived is cancelled, and that supplier is not asked again for
 * ORDER_RETRY_YEARS. The buyer pays the carrier ORDER_FEE of the cargo value. A carrier leaves when the buyer's gap is at least
 * ORDER_MIN_LOAD of a full load (shorter trips are not worth the walk).
 */
export const ORDER_GOODS = ["wood", "plank", "stone", "ore", "tools", "paper", "fireworks"];
export const ORDER_REVIEW_DAYS = 12, ORDER_KEEP = 0.5, ORDER_RETRY_YEARS = 2, ORDER_FEE = 0.1, ORDER_MIN_LOAD = 0.1;
/** v4: reviews an order gets before it can be judged (v3: 2; a supplier needs time to staff up and walk the first loads over). */
export const ORDER_GRACE_REVIEWS = 4;
/** A trip is taken when its margin is at least this many days of the trader's wage. */
export const TRADE_MIN_DAYS = 1;
/** Margin a buying town needs over the selling town's price to bother (handling and spoilage). */
export const TRADE_MARGIN = 0.15;

// ---- danger
/** Camp formation per edge per year, scaled up by traffic; raid chance per caravan trip at full camp strength. */
export const CAMP_P = 0.06, TRAFFIC_REF = 50, CAMP_STRENGTH = 6, RAID_P = 0.35;
/** Camp strength removed per guard-day of patrol by the two end towns. */
export const CLEAR_RATE = 0.08;
/** Threat (coin value lost to raids) per guard a town wants, and its decay per day. */
export const THREAT_PER_GUARD = 40, THREAT_DECAY = 0.97;
/** Hazards per year by biome. Severity is a heavy-tailed share of buildings destroyed. */
export const HAZARDS = [
  {kind: "tornado", biome: "plains", rate: 0.3},
  {kind: "storm", biome: "coast", rate: 0.3},
  {kind: "blight", biome: "plains", rate: 0.02},
  {kind: "blight", biome: "forest", rate: 0.015},
];
/** v4 blight: share of food in store that rots, farm and fishing yield factor while it lasts, and how many days it lasts (a year). */
export const BLIGHT = {store: 0.8, yield: 0.3, days: 12};
/** v4 storm severity of the famine command (u in storm(): severity 0.05 + 0.3 u^3, so 1 is the worst storm) and of other forced storms. */
export const FAMINE_STORM_U = 1, FORCED_STORM_U = 0.5;
/** Fire chance per workplace per year. */
export const FIRE_P = 0.01;
/** Zombie nights per year by biome (each may hurt one person; every wall ring halves it). */
export const ZOMBIE_RATE = {plains: 0.2, forest: 0.4, hills: 0.5, coast: 0.2, desert: 0.6, snow: 0.6};
/** A zombie night: the health the struck resident loses (a person has 1), and the most zombies that come (1 to ZOMBIE_PACK, drawn per night). ZOMBIE_PACK invented, not approved by owner. */
export const ZOMBIE_HURT = 0.4, ZOMBIE_PACK = 3;

// ---- culture
export const MUSIC_TRAIT_P = 0.12, PRACTICE_GAIN = 0.25, HIRE_SKILL = 30, MILESTONES = [30, 50, 70];
/** Ticket per evening show, and the share of residents with spare coin who go. */
export const TICKET = 1, ATTEND_P = 0.25, PERFORMANCE_EVERY = 6;
/** Days of a scribe's work per book at skill factor 1; libraries want a book per this many residents. */
export const BOOK_DAYS = 10, BOOK_PER_RESIDENTS = 4;
export const FESTIVAL_GAP = 12, FESTIVAL_NOTICE = 3, SHOW_FIREWORKS = 3, TRIP_COST = 6, TRIP_P = 0.35, TRIP_MAX_DAYS = 4;
/** Founding a new town: residents a town needs before a group leaves, people in the group, years between foundings. */
export const FOUND_POP = 70, FOUND_GROUP = 10, FOUND_GAP_YEARS = 8;

// ---- v4 needs and demand (report section 21.1)
/** Hunger follows the share of a day's meals missed (EMA weight per day); output and building speed x (1 - HUNGER_DRAG x hunger). */
export const HUNGER_EMA = 0.3, HUNGER_DRAG = 0.5;
/** The jobPay moving-average rate a day (sim.js settlePay): the one window of pay beliefs; makeToDemand (maketodemand.js) learns sales and household use at the same rate. */
export const JOBPAY_EMA = 0.2;
/** Hunger (share of meals missed) a body bears without harm; past it health falls up to HEALTH_LOSS a day at no food at all, and the
 * starvation roll (STARVE_P after STARVE_DAYS hungry days) is scaled by ((hunger - HUNGER_SAFE) / (1 - HUNGER_SAFE))^2. */
export const HUNGER_SAFE = 0.4, HEALTH_LOSS = 0.1;
/** Fear (0..1) added to a household when its trader is robbed, to a zombie victim's household, to everyone in a storm; kept x FEAR_DECAY a day. */
export const FEAR_RAID = 0.6, FEAR_ZOMBIE = 0.15, FEAR_STORM = 0.05, FEAR_DECAY = 0.97;
/** Need of a person for a paid slot: hunger x NEED_HUNGER, NEED_POOR if under the comfort buffer, NEED_KID per young child. A need point
 * counts as NEED_SKILL skill points when the job board picks whom to move. */
export const NEED_HUNGER = 1, NEED_POOR = 0.5, NEED_KID = 0.1, NEED_SKILL = 20;
/** A household's push to move: chance x (1 + sum of PUSH x need), and the same sum x PUSH_ATTRACT taken off its town's attraction. */
export const PUSH = {fear: 1, hunger: 3, jobless: 2}, PUSH_ATTRACT = 0.5;
/** A town's share of jobless adults lowers its attraction to movers by this weight. */
export const JOBLESS_WEIGHT = 1;
/** A store above GLUT_COVER x the town's want stops every hand going to its makers: it sells from stock (no endless piles). */
export const GLUT_COVER = 3;
/** Spare hands with nothing to sell still go to the fields while the food store is under FOOD_SPARE x its cover (food spoils; hunger is worse). */
export const FOOD_SPARE = 1.5;
/** Comforts: each adult spends COMFORT_SPEND of its coin above COMFORT_BUFFER / 2 a day on goods, split by these shares and bought at the
 * town's price as far as the store holds them (real buyers for goods; richer towns buy more). */
/** Upkeep: units per adult per day a household uses whatever its coin (house repairs, worn tools, slates), paid as far as it can. */
export const HOUSEHOLD_UPKEEP = {plank: 0.04, tools: 0.02, stone: 0.02, paper: 0.01};
/**
 * Query (reads ID.v9.mendUpkeep). Units of a good an adult's household uses up a day as flat upkeep: HOUSEHOLD_UPKEEP, except that with mendUpkeep only paper stays (a hole in a house is mended from real stock, damage.js).
 * @param {string} name - good name @returns {number}
 * @example upkeepOf("stone") // 0.02 (mendUpkeep 0), 0 (mendUpkeep 1)
 * @example upkeepOf("paper") // 0.01 either way
 */
export const upkeepOf = name => ID.v9.mendUpkeep && name !== "paper" ? 0 : HOUSEHOLD_UPKEEP[name] ?? 0;
export const COMFORT_SPEND = 0.1, HOUSEHOLD_GOODS = {tools: 0.25, plank: 0.35, paper: 0.2, fireworks: 0.2, ...(HUNT_ON ? {hide: 0.2} : {})}; // hunt.js: a household also spends comfort coin on hide (clothes, straps: the share is invented, not approved), the one household use of the hunter's second product

// ---- v5 food works (report section 22.1)
/**
 * Food works a town builds in this order. yield: farm and fishing output factor (they multiply); spoil: food spoilage factor (they
 * multiply); cost in units, labor in builder-days; coin: NOT a payment and held by nobody, only the size of the gate in WORKS_COIN_MARGIN (a works is
 * started only while the coin its residents hold together is WORKS_COIN_MARGIN times this; its materials and builders are paid person to person by
 * the households that subscribe to it, commons.js); pop: residents the town needs before it starts it; upkeep: units a day it uses as far as the store has them (wear and repairs: real
 * demand for goods). Once built a works runs for good, upkeep met or not (v5 round 1 switched a works off when its upkeep ran short:
 * towns fell into a trap of works off, more farmers, no goods makers, works still off).
 */
export const FOOD_WORKS = [
  {name: "mill", yield: 1.3, spoil: 1, plots: 1, cost: {plank: 20, stone: 10}, labor: 15, coin: 200, pop: 15, upkeep: {plank: 0.5}},
  {name: "granary", yield: 1, spoil: 0.3, plots: 1, cost: {plank: 25, stone: 30}, labor: 25, coin: 300, pop: 25, upkeep: {stone: 0.5}},
  {name: "irrigation", yield: 1.5, spoil: 1, plots: 0, cost: {stone: 60, tools: 4}, labor: 40, coin: 500, pop: 35, upkeep: {stone: 1, tools: 0.3}},
  {name: "plough teams", yield: 1.5, spoil: 1, plots: 0, cost: {tools: 12, plank: 30}, labor: 30, coin: 800, pop: 50, upkeep: {tools: 1, plank: 0.5}},
];
/** A starting town has one works per this many years since it was founded (the 140-year-old town has three). */
export const WORKS_START_YEARS = 40;
/** A town starts a works only while its residents together hold this many times the works' `coin` (sim.js townCoin: the people's own coin, no treasury). The factor 2 is an arbitrary limit: invented, no hard reason, flagged to main 12-30, not approved by owner. */
export const WORKS_COIN_MARGIN = 2;

// ---- v6 minds (report section 23). Every number here is invented and NOT approved by the owner.
/**
 * naive: share of people in the control group (take openings, never plan). decideDays: days between a person's thinks (staggered);
 * horizon: days a plan looks ahead. traitNoise: spread of a child's traits around the parents' mean. startNoise: how wrong starting pay
 * beliefs are (+-). ownWeight: pull of one's own day's pay on the belief; publicWeight: pull of a posted opening; gossipWeight: pull of
 * a talk at full trust, gossipNoise: distortion of what is told, baseTrust: trust in anyone met, contacts: people heard per evening,
 * talkTie: trust gained per talk; fearShare: share of a
 * told road fear taken on. witnessWeight: how much more a robbed trader's own account of the road weighs (v7; not approved by owner). tiesKeep / memoryKeep: ties and memories a person keeps (save size and gossip cost per day grow with them).
 * switchHurdle: gain needed to change job (x (1.5 - boldness)); decisionNoise: each option's personal noise (x (0.5 + boldness));
 * commitDays: days a person gives a new job before weighing another (unless out of work).
 * hungryFood / hungerPull: below this food store ratio food jobs count extra (own hunger + pull) x the town wage. masterSkill,
 * masterTrust, apprenticeMult (learning speed beside a master), apprenticeDone (skill that ends it), apprenticeTie. saveGreed: greed
 * from which a person saves for tools; toolSave: coin goal in tool prices; toolBonus / toolLife: own tools' output factor and working
 * days. dangerDecay: daily fading of a road fear; rumorAt: fear level that is news; safeEase: fear kept after a safe trip. raidLoss:
 * expected share of cargo lost per unit of fear (RAID_P x half the cargo); escortFee / escortCut: coin to a guard and the raid chance
 * left with one. raidValueRef: cargo value (coin) at which bandits always try; campFlee: camp strength share at which bandits leave a
 * patrolled road (a camp that moved stays a year). bonusShare: daily bonus for a job with openings, in shares of the town's producer wage.
 */
export const MIND = {
  naive: 0.1, decideDays: 6, horizon: 60, traitNoise: 0.2,
  startNoise: 0.3, ownWeight: 0.3, publicWeight: 0.5, gossipWeight: 0.3, gossipNoise: 0.2, baseTrust: 0.3, contacts: 2,
  talkTie: 0.02, fearShare: 1, witnessWeight: 3, tiesKeep: 8, memoryKeep: 6,
  switchHurdle: 0.25, decisionNoise: 0.15, commitDays: 30, hungryFood: 0.5, hungerPull: 0.5,
  masterSkill: 50, masterTrust: 0.1, apprenticeMult: 2, apprenticeDone: 30, apprenticeTie: 0.3,
  saveGreed: 0.6, toolSave: 1.5, toolBonus: 1.2, toolLife: 120,
  dangerDecay: 0.99, rumorAt: 0.3, safeEase: 0.7, raidLoss: 0.175, escortFee: 3, escortCut: 0.3, raidValueRef: 40, campFlee: 0.5,
  bonusShare: 0, // v7 (X1): no town bonus; trade towns must come from real price gaps and merchant profit
  // talk and goals (23.3): loanShare of a lender's spare coin lent; masterGoal skill; comfortGoal and workshopGoal coin; familyAge by
  // which a family goal fails; friendsGoal ties above friendTie; traumaYears a robbery, hunger or loss weighs on needs; goalStay: extra
  // value of the current job while working toward mastering it (share of its pay); retireAge from which a comfortable elder may stop;
  // loanDays: days a borrower promises to repay in; restless: fear or hunger from which a person asks about other towns; askWeight:
  // pull of a worker's answer about their own job's pay (x trust).
  loanShare: 0.5, masterGoal: 70, comfortGoal: 100, workshopGoal: 60, familyAge: 45, friendsGoal: 3, friendTie: 0.3, traumaYears: 5,
  goalStay: 0.2, retireAge: 60, loanDays: 120, restless: 0.3, askWeight: 0.6,
  // v7: comfortDays of the cheapest meal is what a comfort goal puts by; a saving goal not met in saveYears is given up
  comfortDays: 30, saveYears: 2,
  // confidence of a pay belief: a guess, a posted notice, an answer from a worker (x trust), own experience = 1; risk: discount of an
  // option's value per unit of doubt (x (1.2 - boldness))
  confGuess: 0.2, confNotice: 0.8, confAsked: 0.7, risk: 0.6,
  // crowding: another job's pay is expected to scale with (need + 1) / (hands after the move + 1) (a fixed demand split among more hands),
  // at most crowdMax (a short-handed job does not pay without bound: its price is capped too)
  crowdMax: 2,
  // v7 merchants: tradeStake: coin below which a trader cannot buy a load worth the walk, so they quit (event trader_broke);
  // tripMin: a leg is taken when its expected profit is at least tripMin x the town's daily wage per day on the road; roadSpoil: food
  // spoils roadSpoil x its store rate per day on the road (no granary, sun and rain); scoutDays: a trader with nothing worth carrying
  // goes to look at a neighbour they have not seen for this long (or never); tradeWeight: per-day weight of a trader's own result in
  // their pay belief (lumpy income needs a longer memory than ownWeight)
  tradeStake: 30, tripMin: 0.5, roadSpoil: 2, scoutDays: 60, tradeWeight: 0.05,
  // sellFloor: a town store sells to traders down to this share of what it wants in store (its own people come first; its price rises as it empties)
  sellFloor: 0.5,
  // v7 fire response: everyone of working age at home drops work for the day to fight a workshop fire; the workshop is saved with
  // chance hands / (hands + fireHands) (fireHands helpers give an even chance)
  fireHands: 6,
  // v7 N2/N3: learnDays of work beside a builder who knows a recipe teaches it; at the start an adult knows each building of their own
  // town with knowStart and any other recipe with knowRare; a threat (raid, zombie night) moves a town to build a wall for wallYears
  learnDays: 4, knowStart: 0.25, knowRare: 0.03, wallYears: 5,
  // v7: at each think a person's pay belief for another self-employed job moves marketWeight toward what the town's prices say one more
  // maker earns (sim.js marketPay), with at least confMarket confidence
  marketWeight: 0.3, confMarket: 0.5,
  // evening pay talk: told only when the listener's belief is off by more than newsGap of it (payFloor: beliefs under it count as it)
  newsGap: 0.3, payFloor: 0.5,
};

/**
 * Units audit (econ9; main and theory9 rulings, not approved by the owner). A sim day is a MONTH (DAYS_PER_YEAR 12); these MIND values were written as if it were a day. Each is set from its own meaning, not divided by 30:
 * loanDays: the same constant as the tab credit period (ID.v9.credit.creditDays, 24 months) | comfortDays: one month of the cheapest meal put by (a household's comfort goal) | scoutDays: a season (3 months) before a trader goes to look at a neighbour again |
 * FADE_HALF_LIFE_DAYS: a road fear, a household's fear and a town's threat fade by half in a year (invented; was 0.99 and 0.97 "a day", 5.8 and 1.9 years, per sim day).
 * Left alone on purpose: MIND.commitDays (read by nothing: settling is ID.commitYears, replaced by settleRule), MIND.toolLife (needs near uses per game day), MIND.horizon (the expected job spell), STARVE_DAYS and HEALTH_LOSS (need the near body's days to starve).
 * UNITS_FIX: the MIND values under switch unitsFix; UNITS_OLD: as written.
 */
export const FADE_HALF_LIFE_DAYS = DAYS_PER_YEAR, FADE_PER_DAY = 0.5 ** (1 / FADE_HALF_LIFE_DAYS), CREDIT_MONTHS = 24, SCOUT_DAYS_FIX = 3, COMFORT_DAYS_FIX = 1;
export const UNITS_FIX = {loanDays: CREDIT_MONTHS, comfortDays: COMFORT_DAYS_FIX, scoutDays: SCOUT_DAYS_FIX, dangerDecay: FADE_PER_DAY};
export const UNITS_OLD = {...MIND};

/**
 * Query (reads switch unitsFix). The fade factor per sim day: the written one d, or under unitsFix the half-a-year-half-life FADE_PER_DAY (0.944).
 * @example decayOf(0.97) // 0.97 (unitsFix 0); 0.944 (unitsFix 1)
 */
export const decayOf = d => ID.v9.unitsFix ? FADE_PER_DAY : d;

/**
 * v6 time budgets and finer roles (23.4). sideMin: smallest unmet need (in workers) a side role is taken for; sideMax: largest share
 * of a day given to a side role; splitEff: output kept when a day is split (setup and walking between tasks); finerPop: residents from
 * which a craft splits into finer roles (finerMin workers of it needed), finerGain: their output factor (a narrower task done better).
 */
export const ROLES = {sideMin: 0.15, sideMax: 0.5, splitEff: 0.85, finerPop: 70, finerMin: 3, finerGain: 1.1,
  finer: {smith: ["toolsmith", "nailer", "bladesmith"], sawyer: ["carpenter", "cooper"], quarrier: ["mason"], papermaker: ["bookbinder"],
    farmer: ["herder", "orchard keeper"], fisher: ["net maker"], baker: ["pastry cook"], woodcutter: ["charcoal burner"], miner: ["smelter"]}};

/** v6 needs (23.3) a person weighs, from childhood to old age. */
export const NEEDS = ["care", "belonging", "ambition", "partner", "safety", "savings", "rest", "respect", "legacy"];

/**
 * v7 P1 bandits are people (invented, not approved by owner). band: members of a full-strength camp; recruitP / returnP / reformP: yearly
 * chance a camp recruits a desperate person of an end town, a member with kin at home is talked into coming back, a member gives it up;
 * catchAt: guard patrol pressure that catches one member; hunger: hunger from which a famine drives people to the road (poorHunger: the
 * same for the poor); memoryYears: how
 * long a loss, debt or robbery drives them.
 */
/** v7: newcomers from beyond the frontier per world-year (each a young adult of NEWCOMER_AGE..+NEWCOMER_SPAN) who settle in the most
 * attractive town with a free bed. Not approved by owner. */
export const NEWCOMER_PER_YEAR = 1, NEWCOMER_AGE = 18, NEWCOMER_SPAN = 12;

export const BANDIT = {band: 3, recruitP: 1, returnP: 0.15, reformP: 0.08, catchAt: 1, hunger: 0.5, poorHunger: 0.25, memoryYears: 3};

/** Random channels (one per kind of draw). */
export const CH = {world: 1, town: 2, npc: 3, trait: 4, death: 5, birth: 6, marry: 7, move: 8, hazard: 9, fire: 10, zombie: 11, camp: 12,
  raid: 13, trip: 14, attend: 15, alloc: 16, found: 17, mind: 18, gossip: 19, activity: 20, weather: 21, taste: 22, curve: 23, hunt: 24};

/**
 * v8 identity (report section 25.2 item 1; every number invented, not approved by owner). traitSd: sd of a trait in the population;
 * traitShared: share of a trait's draw common to all six (weak correlation, 0.4 gives r = 0.16); inherit: share of the parents' mean in a
 * child's trait; trans / gay / bi: shares of people whose gender differs from their sex, who love their own gender, who love any gender
 * (about 10% in all, owner asked 5-10%); calling: share of people with a calling; thirdLike / thirdValue: chance of a third like or
 * value; likeInherit: chance a like is drawn from the parents' likes; valueFloor: base weight of every value in the draw.
 */
export const ID = {traitSd: 0.2, traitShared: 0.4, inherit: 0.25, trans: 0.03, gay: 0.04, bi: 0.04, calling: 0.7, thirdLike: 0.4, thirdValue: 0.4, likeInherit: 0.4, valueFloor: 0.3};
/** v8: defining: how many defining memories a person keeps (owner: 3-5); weight: how much each kind of real event weighs for that (invented, not approved by owner). */
ID.defining = 5;
ID.weight = {outlaw: 0.7, arrived: 0.6, wed: 0.9, loss: 0.9, born: 0.8, adopt: 0.8, robbed: 0.7, done: 0.6, apprenticed: 0.5, hunger: 0.5, move: 0.4};
/**
 * v8 projects (report section 25.2 item 2; invented, not approved by owner). courtTie: trust from which someone is courted; courtKind /
 * teachKind: kindness above which a person without the family value courts / teaches; courtYears (x 0.5 + patience): years before a
 * courtship is given up; kinTie: trust a relative counts as for a pupil; pupilAge: ages a pupil may be; startShare: share of a comfort
 * fund handed to a child as a start; masterFrom: skill from which a master project is set; patientMaster: patience above which a
 * person without calling or craft value still sets one; masterUntil: age after which no new master project; shopYears / teachYears /
 * befriendYears / avengeYears: patience before giving up; befriendSocial: sociability above which a person without the community
 * value looks for friends; nudge: how far a lost person's trait moves.
 */
Object.assign(ID, {courtTie: 0.02, courtKind: 0.6, teachKind: 0.6, courtYears: 6, kinTie: 0.3, pupilAge: [12, 30], startShare: 0.5, masterFrom: 20, patientMaster: 0.6, masterUntil: 50,
  shopYears: 5, teachYears: 6, befriendYears: 3, avengeYears: 8, befriendSocial: 0.55, nudge: 0.05});
ID.courtBoost = 3; // v8: a person courting someone specific marries ID.courtBoost times as often (courtship rate, sim.js life)
ID.tripTraining = 10; // v8: a finished trade trip trains the trader like this many days of work (invented, not approved by owner: about 2 trips a year, so a trader reaches skill about 30 after about 5 years; traders worked only through caravans and never trained)
ID.maxValues = 3; // v8: a person holds at most this many values (owner: 2-3)

/**
 * v8 skill mix (report section 25.2 item 3; invented, not approved by owner): the base skills and the weights each mixed job draws on
 * them with (normalised in skills.js). Musician and idle are not mixed.
 */
export const BASE_SKILLS = ["grain", "wood", "stone", "metal", "craft", "trade", "fight", "word"];
export const JOB_MIX = {farmer: {grain: 1}, fisher: {grain: 0.4, wood: 0.6}, baker: {grain: 0.6, craft: 0.4}, woodcutter: {wood: 1}, sawyer: {wood: 0.7, craft: 0.3},
  quarrier: {stone: 1}, miner: {stone: 0.5, metal: 0.5}, smith: {metal: 0.7, craft: 0.3}, papermaker: {wood: 0.4, craft: 0.3, word: 0.3}, scribe: {word: 0.8, craft: 0.2},
  pyrotechnist: {metal: 0.4, craft: 0.4, word: 0.2}, builder: {wood: 0.3, stone: 0.3, craft: 0.4}, trader: {trade: 0.7, word: 0.3}, guard: {fight: 1}, ...(HUNT_ON ? HUNT_JOB_MIX : {})};
/**
 * v8 commitment for trades (report section 25.2 item 3; invented, not approved by owner). commitYears: years a new trade is given before
 * another is thought of (x 0.5 + patience); freedomShort: that x this for people who value freedom; satLow: satisfaction below which a
 * person may leave; callingHold / callingPull: how much a calling met raises, and a calling unmet lowers, satisfaction (and the
 * value of the calling's trade rises by callingPull); craftHold: the switching hurdle x (1 + this) for people who value craft;
 * freedomItch: hurdle x this for people who value freedom; callingStay: hurdle x (1 + this) while in the trade of their calling;
 * altConf: confidence (from own work, the market, a notice, asking: not hearsay) an alternative needs to count as known; shockFear,
 * shockPay: fear and pay share (of the usual) that are hard times; chance: pay ratio that is a clear chance alone.
 */
Object.assign(ID, {commitYears: 3, freedomShort: 0.6, satLow: 0.9, callingHold: 0.5, callingPull: 0.3, craftHold: 0.5, freedomItch: 0.7, callingStay: 0.5, altConf: 0.5, shockFear: 0.5, shockPay: 0.6, chance: 0.6});
/** v8: cushion: working adults below this many comfort-coin amounts (comfortCoin) keep their coin: no comforts, no spending (the v7 comfort-saving exemption; invented, not approved by owner; diagnosis: gini 0.758 -> 0.709 at 96 seeds). */
ID.cushion = 1;
/** v8 L7 (trait test, report 25.3): giveKind: kindness above which a person gives to poor close kin; giveShare: share of their coin above the cushion they give (invented, not approved by owner). */
Object.assign(ID, {giveKind: 0.5, giveShare: 0.5});

/**
 * Pure function. A job with its article for texts: "a baker", "an idler" (idle is a state, not a trade, so "a idle" never appears).
 * @param {number} j - job index into JOBS
 * @returns {string}
 * @example aJob(J.baker) // "a baker"
 * @example aJob(J.idle) // "an idler"
 */
export function aJob(j) {
  const name = j === J.idle ? "idler" : JOBS[j];
  return (/^[aeiou]/.test(name) ? "an " : "a ") + name;
}

/** v8 item 4 life schedule (all invented, not approved by owner). choreAge: age a child starts helping the household's trade; choreGain: base skill gained per month beside the adult (1.4 skill by 16 from age 10). */
ID.choreAge = 10;
ID.choreGain = 0.02;
/** v8 item 4: termYears: length of a term of apprenticeship or service, from a young person's first job before ADULT_AGE (invented, not approved by owner). */
ID.termYears = 5;

/** v8 item 4: thinGap: when nobody within MARRY_GAP suits, the age gap tolerated is this many times wider (a thin pool lowers standards); invented, not approved by owner. */
ID.thinGap = 2;

/**
 * v8 beliefs with a source (report section 25.2 item 5; invented, not approved by owner). callingConf: confidence in a trade a person
 * likes but has not seen practised (low, under altConf: hearsay level, it only opens the question); familyShare: share of the household's
 * confidence a child takes over with the household's beliefs (the task asked for half).
 */
Object.assign(ID, {callingConf: 0.3, familyShare: 0.5});

/** v8 step A: jobs done outside (rain wets the worker; miners work underground, the rest are indoors or travel by their own rules). */
export const OUTDOOR_JOBS = ["farmer", "fisher", "woodcutter", "quarrier", "builder", "guard", ...(HUNT_ON ? ["hunter", "gatherer"] : [])];

/**
 * v8 step A activities (report section 25.2 step A; every number invented, not approved by owner). A month is split into `blocks` blocks
 * (a week each); a person picks an activity for each by imagining it `samples` times from their own beliefs. Value units: about 1 is a
 * good block. blocks/workNormal: blocks of work that make a month's usual output (less work scales output, pay and skill by worked /
 * workNormal, at most 1); samples/feelNoise: imagined outcomes per option and the spread of one (work's spread grows with doubt about its
 * pay); pool: how many of the most loved people a visit or game picks from; repeat: value lost per earlier block of the same kind this
 * month (a fourth visit in a month is worth less); wet / jobWet: value lost walking out in rain, and the share of it an outdoor job
 * costs (the job needs it); wetBase / wetSeason: chance of rain in a block by biome, times a factor by season (spring, summer, autumn,
 * winter; snow counts as wet); duty: work is expected of those with a trade, famine: a food worker works for the town's table in proportion to how short its food is (x 1 + hunger); pay..heart: work (pay x payRatio x (payBase + payGreed x greed), poor: more when below the comfort
 * buffer, payCap: most a pay ratio counts, heart: its trade is their calling, workTrait: patience); rest / tired / restTrait: rest, more
 * when unwell, more for the unbold; company / companyBase / lonely / companyRef: company (kin or friend) scaled by sociability and
 * how much they care for the person, loneliness = how far recent company (an average of blocks) is under companyRef; fun / funBase /
 * funCurious / gameCompany: a game (curiosity, and company at gameCompany of a visit's weight); market / marketBase / marketCurious:
 * the market (curiosity, boldness); court / teach / practice / practiceBase: courting, teaching, practising; value: what holding a
 * matching value adds; tie: share of the gap to full trust a block with someone closes (both ways); restHealth / wetHealth: health
 * a rest block gives and an outdoor block in rain costs; practiceK / teachK: skill gained by a practice block and by a pupil's block, as
 * a share of a month's work; joyEma / joyRef / joyHold: joy is the average value of recent blocks, 1 = usual, and satisfaction with the
 * trade moves by joyHold x (joy - joyRef); companyEma: how fast recent company moves; rainLogYears: a rainy stay-in is news for a
 * person once in this many years; marketTie: share of tie a market meeting gives.
 */
ID.act = {blocks: 4, workNormal: 2, samples: 3, feelNoise: 0.25, pool: 3, repeat: 0.25, wet: 0.4, jobWet: 0.5,
  wetBase: {plains: 0.25, forest: 0.35, hills: 0.3, coast: 0.4, desert: 0.04, snow: 0.35}, wetSeason: [1.2, 0.6, 1.0, 1.3],
  duty: 0.6, famine: 4, pay: 1.0, payBase: 0.6, payGreed: 0.8, payCap: 2, poor: 0.5, heart: 0.3, workTrait: 0.4, rest: 0.45, tired: 2, restTrait: 0.4,
  company: 1.2, companyBase: 0.3, lonely: 0.8, companyRef: 0.4, companyEma: 0.25, kindVisit: 0.3, fun: 0.7, funBase: 0.2, funCurious: 0.6, gameCompany: 0.4,
  market: 1.0, marketBase: 0.2, marketCurious: 0.6, marketBold: 0.3, court: 1.0, teach: 0.9, practice: 0.8, practiceBase: 0.1, value: 0.3,
  tie: 0.03, restHealth: 0.03, wetHealth: 0.01, practiceK: 0.5, teachK: 0.5, joyEma: 0.25, joyRef: 1, joyHold: 0.15, rainLogYears: 3, marketTie: 0.5, projectFond: 0.3};
/**
 * Food taste and variety (taste.js; all invented, not approved by owner). culture: spread of a town's liking per food; palate: spread of a
 * person's own liking; wobble: share of a palate added to the culture at the start; startConf / triedConf / toldConf: confidence of a taste by source;
 * pull: price per meal falls by this much per unit of liking; varietyPull: same for a curious person's craving for a kind they ate little; mixMax:
 * the most a fully curious person takes from one kind (1 - mixMax of a month's meals); dietEma: memory of the diet (about 4 months); feastEma /
 * tasteK / varietyK: pleasure of eating and its parts; joyK: share of it that adds to joy; noticed: share of a month's meals that counts as having
 * eaten a kind; learn: taste moves toward the person's palate by this much per month eaten; talkP: chance a month of a friend's talk about a food;
 * opinion: least strength of a friend's opinion worth passing on; listen: share of it taken.
 */
ID.taste = {culture: 0.5, palate: 0.5, wobble: 0.4, startConf: 0.5, triedConf: 0.3, toldConf: 0.3, pull: 0.15, varietyPull: 0.25, mixMax: 0.25, dietEma: 0.25, feastEma: 0.25,
  tasteK: 1, varietyK: 0.6, joyK: 0.1, noticed: 0.05, learn: 0.03, talkP: 0.2, opinion: 0.3, listen: 0.3};

/**
 * Household goods (goods.js; all invented, not approved by owner). coverDays: how many sim days (12 to the year) of its meals a household keeps in its own store (what a food
 * or wood maker keeps from their output until the household has that much, and what a household buys at the market when it holds less); woodUse: firewood
 * a person is meant to have per month, in units (the temperature stressor will burn it; nothing burns it yet); kept: the trades whose output the household
 * keeps its share of (the others sell all of theirs). The switch is ID.goods.on (below).
 */
ID.goods = {coverDays: 0.5, woodUse: 0.05, kept: ["farmer", "fisher", "woodcutter"]};

/**
 * Market (market.js; stage (a) of the owner-approved market programme, 2026-12-29). A producer owns what they make and sells it on the town's stall; buyers pay the sellers. The switch is ID.market.on (below); on implies goods on.
 * (The v8 asking-price drift askStep / askRevert and the levy's levyKeep are gone: nothing in v9 reads them; there is no levy and no town price.)
 */
ID.market = {on: 0};

/**
 * Market sub-switch (stores.js; it only does anything while ID.market.on is 1; 0 is the landed stage (a)+(b)+(d) market world; invented, NOT approved by owner, the coordinator named the idea):
 * stores (h): a household that grows, catches or bakes food keeps what its members will eat until its food next comes in (a farm household over the farm's lean months, see stores.js leanMonths; a fisher's or
 * baker's household for the month, never longer than the food keeps) and sells only the surplus; coverDays no longer sets a food cover; the household's food store spoils at the town store's rates (it did not spoil before).
 * idleMonths: months of meals a household with no food producer buys ahead at the stall (its pay comes monthly). shelfLoss: the share of a store that is gone when we say a food "no longer keeps" (half-life; the cover of
 * a fisher or baker is never longer than this: at the sim's rates it never binds).
 */
Object.assign(ID.market, {stores: 0, idleMonths: 1, shelfLoss: 0.5, reserveMonths: 0}); // reserveMonths (econ1, B): months of meals a household that makes food keeps back on top of its cover, so it does not sell its last meals for nothing in a glut and buy them back in a famine (not approved by owner)

/** Walking speeds in a town, relative to walking over grass (GRASS_SPEED 1): a made path is faster. Invented, NOT approved by owner; named by the coordinator (paths.js). */
export const PATH_SPEED = 2.0, GRASS_SPEED = 1.0;

/**
 * ID.paths (paths.js; the paths switch, off by default; all invented, NOT approved by owner). The owner's words: "what's the reason that they build paths? Paths maybe help them walk faster... and then maybe they know... a how many times
 * traversed stat per NPC... and they pay the path maker to make a path there." The world layer tells the sim once a month which cells people crossed (command "walked"); a person knows the time they lose on their regular trips; a
 * household (or the households of a street together) pays the town's builders to make a path on a cell when the time it saves is worth more than the price.
 * blocksPerHour: cells (blocks) a person walks in an hour over grass (a block is about a metre; a walk is about 4 km an hour). workHoursPerMonth: hours of work in a month (the value of an hour is pay a month over this; 8 hours x 20 days).
 * workHoursPerDay: hours in a working day (a month of lost hours is shown in days of this length). stonePerCell: units of stone in one cell of path. laborHoursPerCell: builder hours to make one cell.
 * horizonYears: years of saved time a household counts when it weighs a path against its price (a path stays for good; this is how far ahead they look). ema: how fast the monthly crossing rate of a cell follows the month's count.
 * forget: a person who crosses a cell less than this many times a month (a rate that has faded away) is forgotten there (this keeps the walk book from growing with every person who ever lived in town).
 * routeShare: a cell belongs to a person's regular trip when they cross it at least this share as often as the trip happens (the most they cross any cell of that trip).
 */
// walkCredit (sub-switch of paths, off by default, "walkCredit=1"; all=0 turns it off; invented, NOT approved by owner): time walked is time not worked. The world layer's monthly "walked" command may carry persons {personId: {blocks, seconds}} (the blocks and
// seconds each person walked that month on their regular trips: home to work, work to the meal, back); a person's work that month is scaled by (hours of a work month - hours walked) / hours of a work month (paths.js applyWalkCredit, through timeShare), so a long
// walk costs output and a path (the world walks it faster) gives it back. Without the switch the persons are checked and ignored.
ID.paths = {on: 0, walkCredit: 0, blocksPerHour: 4000, workHoursPerMonth: 160, workHoursPerDay: 8, stonePerCell: 0.05, laborHoursPerCell: 0.25, horizonYears: 5, ema: 0.2, routeShare: 0.5, forget: 0.001};

/**
 * ID.hire (hire.js; the hire switch, off by default; all invented, NOT approved by owner). The owner's words: "What's their reason for working instead of just doing it themselves? ... What's the economic reason for doing such
 * a thing? Why pay someone else to do something you can do yourself?" A household that needs house work done (it sleeps outside and the town has a house project with its materials: a house, a repair after a storm, a mend of damage)
 * either does it itself (sim.js selfBuild: its grown members give half their day) or pays one other person to do it. The reason to pay comes from the world: skill (skillF of the builder skill), a tool (a tool gives MIND.toolBonus), and
 * time (a sim-day of someone's time is worth what they earn in it). The price is what the hired person would have earned in the time (their pay belief for a day), at least a day's meals, plus the wear of their tool at the town's tool price.
 * floorMeals: a person will not work for less than this many adult days of meals a day (at the cheapest meal at the town's prices); without it an idle person, who earns nothing, would work for nothing.
 */
ID.hire = {on: 0, floorMeals: 1};
/**
 * hand (theory1 spec 7.4, the skill-time law; every number invented, not approved by owner): 1 = a household's own hands (garden, gathering by hand, building its own house) work at the specialist's production function (site richness, crowding, season, tools) and take
 * M - (M - m) x skill / 100 times as long per unit as the base time (M: a novice's multiple, m: a master's; m >= 1 so nobody beats the base), instead of base x skillF. 0 = the old hand rates (0.6 + 0.8 x skill / 100 of the base, no site, season or crowding).
 */
ID.hand = {on: 0, M: 6, m: 1.5};
// HOLD: ID.hire.on (hire.js) is off by default; with it off the world, its digest and its snapshot are the old ones. 24 seeds, then 96 seeds x 3 sets (s, f, g) x 100 years against off, same seeds, 288 seeds: households decide house work 0.87 times a town-year (0.51 pay someone, 0.36 do it themselves; 58.5% pay; 0.036 a town-year are priced out: the cheaper hire cost less than their time but they had not the coin), 12.0 coin quoted per hire (5.3 days at 2.2 a day) but only 1.8 coin paid per contract, because 85% of contracts end when the town's builders finish the project first (0.8 days worked); 0.93 coin a town-year moves from households to workers (of about 11800 in a world); poorest quartile pays 15.5% of the time, richest 88%; a household with a tool pays 72% against 57% without; builder skill is below 50 for 99.97% of doers and 96% of hired (it is trained only by building), so skill barely decides; 82% of hires are strangers, 10% kin, 8% friends (price only, no preference). Starvation share 6.41% -> 6.41% (+0.00 +- 0.17 points), extinction 7.29% -> 6.94% (-0.4 +- 2.0 points), population +1.5 +- 2.7, Gini person 0.658 -> 0.660 (+0.002 +- 0.003), in band 97.2% -> 98.6% (+1.4 +- 1.2 points), houses per town-year unchanged, money constant, CPU +1.2%. House repairs wait 26.5 -> 28.1 months (+1.6 +- 0.5): a household that pays puts one hired worker on the project where its own hands, now back at their jobs, would have put theirs. Verdict HOLD (works and does no harm, adds no benefit the sim can measure; the cost is a slower repair); see agents/.scratchpad/frontier_v8/hire_notes.txt and agents/.scratchpad/hire1/.

/**
 * SWITCHES (owner rule: every new mechanic has a named on/off switch). 1 = on, 0 = off; all off reproduces the world before step A (digest equal, see
 * tests/frontier_v8.mjs). act: the activity chooser (activity.js); taste: food taste and variety (taste.js); goods: households own goods (goods.js); site: no site, no job (ID.siteMin, SITE_MIN or 0);
 * likes: a liked trade is known (beliefs.js likedJobs); kin: befriend never aims at kin (projects.js); move: a household with a recently moved member stays put (sim.js); trade: a finished trade trip trains the trader (sim.js sell); blind: the trip home, the founding group and the wish for a bigger house do not look at who is "the wife" (sim.js leads, coupleAge, canBear); wageShare: when the treasury cannot cover a day's wages everyone owed gets the same share of what they are owed, not the first ids in order (sim.js settleWages; off = id order); estate: a death splits the coin equally among the spouse and all living children in town, a dead child leaves it to the parents (sim.js estateHeirs), off = one grown heir; travelFood: a trader on a caravan leg eats each month from the nearest town's store and pays from their coin (travelfood.js), off = a leg costs no meals; market: producers own what they make and buyers pay the sellers, not the treasury (market.js; on turns goods on), off = the treasury buys all output.
 * Set at run time with the FRONTIER_V9_SWITCHES environment variable ("act=0,taste=0") or by calling applySwitches.
 */
// HOLD: ID.act.on is off by default; it would turn on when the chooser's CPU cost is <= +20% over off (measured +37% to +43%, report 25.3).
ID.act.every = 1; // a person chooses their blocks every this many months (effects scaled up by it): 2 halves the chooser's cost
// HOLD: ID.market.on is off by default (stage (a) of the market programme: producers own what they make and buyers pay them, the treasury buys only common goods, everything else as before); with it on (goods on too), 3 sets x 96 seeds x 100 years, same seeds: end gini in band 0.97 -> 0.00 (gini 0.66 -> 0.96), starved deaths per seed 29.9 -> 33.9 (+4.0 +- 0.9), starvation share 6.4% -> 7.2%, extinction 7.3% -> 10.4% (+3.1 +- 2.2 points), CPU +12.6%; farmers get 0.05 to 0.20 coin per sim-day from sales (1.5 to 7.6 before): once the treasury stops buying output no household has a source of coin; see agents/.scratchpad/frontier_v8/market_stage_a_notes.txt and agents/.scratchpad/market_a/.
// HOLD: stages (b)+(d) are in the same switch (a levy of an equal share per adult pays for the town's common spending, no daily sweep, the founding endowment goes to the founding households, no caravan pay from the treasury); 3 sets x 96 seeds x 100 years, same seeds, market on against off: starvation share of deaths 6.4% -> 8.6% (+2.2 +- 0.2 points, starved deaths +8.6 +- 1.0 per seed, worse on every set), extinction 7.3% -> 1.4%, end gini 0.66 -> 0.91 (in band 0.97 -> 0), population -19%, houses -32%, roads -60%; the levy collects about 34 coin per town-year against about 530 of sales and 55% of person-years have no income at all; see agents/.scratchpad/frontier_v8/market_stage_bd_notes.txt and agents/.scratchpad/market_bd/.
// HOLD: the market sub-switch ID.market.stores (stores.js) is off by default and the market-on world is unchanged with it off (same digest). The sub-switches barter and noCharity were measured and their code deleted (verdict DROP, result below). 3 sets x 96 seeds x 100 years, same seeds, against plain market on (off world in brackets): stores alone: starvation share 8.60% -> 9.74% (+1.14 +- 0.18 points; off world 6.41%), starved deaths per seed 38.4 -> 44.5, extinction 1.4% -> 0.7%, population 298 -> 305, Gini person 0.907 -> 0.845 (off 0.658), still out of the 0.25-0.75 band (in band 0.35%), houses, walls and roads per town-year unchanged, CPU -9%; households keep 295 of 509 meals produced per town-year (85 before), the unpaid food the stall gives away falls from 263 to 102 coin per town-year, but the stall has less food for people with no food-making member (idle adults' starved deaths +27%). Barter (set s, 96 seeds): 3.3 deals per town-year worth 0.4 coin, no measurable effect (starvation +0.35 +- 0.34 points): a buyer short of coin seldom holds spare goods a seller lacks. noCharity (set s, 96 seeds): starvation 75.7% of deaths, extinction 88.5%, population 58: the 260 coin a year of unpaid meals fed the world; recorded kin gifts replace 5.5 coin a year of it. Verdicts: stores HOLD, barter DROP (does nothing), noCharity DROP as a world rule (the numbers are the finding); see agents/.scratchpad/frontier_v8/market_stage_hij_notes.txt and agents/.scratchpad/market_hij/.
// HOLD: ID.paths.on (paths.js) is off by default; with it off the world, its digest and its snapshot are the old ones. 24 seeds, then 96 seeds x 3 sets (s, f, g) x 100 years against off, same seeds, with a SYNTHETIC world layer (harness/walks.js: houses in a grid, a work row, a venue at the centre; 40 crossings a month of each cell of the workplace route, 8 of the venue route; invented, the real routes are not known here): 288 seeds, paths made 0.030 per town-year (0.25 cells a town-year, 0.045 coin a town-year), 1.5 households per purchase, the biggest payer pays 87% of it, 2.7% of the cells people cross have a path at the end, the paths save 0.025 hours (1.5 minutes) a month per person; starvation share 6.41% -> 6.42% (+0.01 +- 0.15 points), extinction 7.29% -> 7.29%, Gini person 0.658 -> 0.661, in band 97.2% -> 98.3% (+1.0 +- 1.3 points), top town's wealth share +0.9 +- 0.6 points, money constant; CPU 7.7 s -> 30.9 s a seed (of which 5 s is the synthetic world layer; the sim's book-keeping of about 2000 crossing rows per town-month is the rest). Break-even: a cell is worth its price (about 0.16 coin: 0.05 stone at 3 coin and a quarter hour of builder) over 5 years only at about 570 crossings a month for someone paid 6 coin a month. The sim does not use the time a path saves (it has no walking time), so with the switch on a path is a payment from households to builders and the town and nothing else; the benefit is the world's faster walk. Verdict HOLD (works, inert at these numbers); see agents/.scratchpad/frontier_v8/paths_notes.txt and agents/.scratchpad/paths1/.
// HOLD: ID.taste.on is off by default; gini in band fell 10-13 points at the landed strengths; see landed_check.
// HOLD: ID.goods.on is off by default; with it on (estate on), the in-band gini share (end gini in 0.25..0.75, target 0.9) fell from 0.99/0.94/0.93 to 0.88/0.83/0.84 on seed sets s/f/g (96 seeds each), CPU was +10% (about +9% to +11% per set), and lives were no more varied (nothing yet uses what a household owns); see agents/.scratchpad/goods2/.
ID.act.on = 0; ID.taste.on = 0; ID.goods.on = 0; ID.siteMin = SITE_MIN; ID.fix = {likes: 1, kin: 1, move: 1, trade: 1, blind: 1, estate: 1, travelFood: 1, wageShare: 1}; ID.travelSplit = 0.5; // wageShare: pro rata wages when the treasury is dry, a world rule chosen by the lead, NOT approved by owner; invented switch. travelFood (travelfood.js): a trader on a leg eats from the store of the town they are nearest, at its price, from their own coin; before it a leg cost no meals. A world rule chosen by the lead, NOT approved by owner. travelSplit: share of a leg that is fed from the town left (then from the town reached), invented, NOT approved by owner. // estate: equal inheritance, a world rule chosen by the lead, NOT approved by owner; invented switch, tested: gini in band .882 -> .924 pooled over s/f/g sets, see agents/.scratchpad/frontier_v8/mech/
// HOLD: ID.curves is off by default (switch "curves"): 1 = the CPU's trait decisions (give to kin, court, teach, befriend, drop a courtship, save for tools, switch job, scout, move town, risky road, ask about trades, master rank) follow the five-point probability curves in curves.js, copied from the LLM-villager measurement agents/.scratchpad/qwen7/cpu_curves.txt; every number invented, NOT approved by owner. 0 = the old trait thresholds and ramps.
ID.curves = 0; ID.curveLog = null; ID.curveOff = typeof process !== "undefined" && process.env && process.env.FRONTIER_V9_CURVE_OFF ? new Set(process.env.FRONTIER_V9_CURVE_OFF.split(",")) : null; // curveOff: experiment list of decisions that keep the old rule while curves are on (curves.js curved)

// ---- v9: the skeleton economy (economy.js, commons.js, credit.js). Owner decisions behind it (2026-12-30): "Obviously they're supposed to pay each other, that's how economies work... any amount of money is fine as long as there's liquidity";
// prices "determined based on what people are willing to pay... If nobody actually wants these things, the price is zero". There is NO central payer: no treasury buys output, no formula price, no levy, no flat wage, no founding endowment into a treasury.
// Households own output, tools, goods and coin. A price is a deal between one buyer and one seller, at the midpoint of the buyer's bid and the seller's ask. Every number below is invented, NOT approved by owner.
ID.market.on = 1; ID.goods.on = 1; ID.market.stores = 1; // the v9 world (v8's market-on world with the stores rule); the old v8 switches stay only so a few shared helpers read them
/** Months a tool order (toolorder.js) waits for its smith before it lapses and the smith owes the deposit back (invented, not approved by owner). */
export const ORDER_MONTHS = 36;
export const RESERVE_MONTHS = 3; // what the reserve switch sets ID.market.reserveMonths to: a quarter of the year's meals held back (invented, not approved by owner)
export const BREAD_TASTE = 1.5; // a bread meal is worth this many plain meals to an eater (a baked meal; invented, not approved by owner)

/**
 * Query (reads the kiln switch). Meals a unit of good g will give once it is made edible: its own meals if it is food, and for wheat with the kiln enforced what the bread baked from it gives (a bread's meals over the wheat a bread takes). For planning stocks and hands, never for eating.
 * @example mealsPerUnit(G.fish) // 0.75 (the items base: a cooked fish is 6 of a bread's 8 points)
 * @example mealsPerUnit(G.grain) // 1 / 3 with the kiln on and the items base (1 bread = 1 meal = 3 wheat)
 */
export const mealsPerUnit = g => (g === G.grain && ID.v9.kiln ? GOOD.bread.food / JOB.baker.inputs.grain : GOOD[GOODS[g]].food);

/**
 * Pure function. Coin per meal of food g at `price` coin per unit: price over meals per unit (and over BREAD_TASTE for bread when `taste`). Infinity for a good that is not food (wheat once the kiln is enforced), so no meal price ever divides by zero.
 * @example mealCostOf(6, G.bread, false) // 6 (a loaf is 1 meal with the items base; with the old table 2.5 meals: 2.4)
 * @example mealCostOf(2, G.grain) // Infinity when GOOD.grain.food is 0
 */
export const mealCostOf = (price, g, taste = true) => { const food = GOOD[GOODS[g]].food; return food > 0 ? price / food / (taste && g === G.bread ? BREAD_TASTE : 1) : Infinity; };
ID.v9 = {
  // rates (rates.js): 0 = the sim reads its old constants (goods table `base`, TOOL_WEAR), bit-identical; 1 = it reads the physical rates file (match1's rates.json, else rates_standin.json)
  items: 0, // items base (econ2): 1 = one sim unit is one game item (applyItems)
  provisions: 0, // provisions (econ4, job 2): 1 = a trader packs the meals of the leg from their household's store before taking the road and eats them there (needs cargoOnce); 0 = they eat only what their own coin buys at a stall (85% of starved deaths were such traders)
  provisionsBuy: 0, // provisionsBuy (econ5, E3-road, needs provisions): 1 = if the household's stores still lack the leg's meals, the adults of the trader's household buy them at the stall for the trader (before the cargo takes the coin); 0 = no purchase
  roundTrip: 0, // roundTrip (econ5, needs provisionsBuy): 1 = leaving home, the trader packs the meals of the way back too (twice the leg): the far end may give them no coin or no market; 0 = one leg at a time
  farmV2: 0, // farmV2 (econ6, main's ruling, not approved by the owner): 1 = the farm rule of the near bodies (FARM_V2): a farmer's wheat a day is cells in time x wheat per cell x crops a year / days a year (not the invented 75 a day), a sowing needs seed (the farmer's seed sack, topped up from the household store; no seed, no sowing), the harvest returns seed to the sack, and farming needs an own tool (worn by use, bought from the smith; the town stock of tools neither helps nor wears for farmers); 0 = as before
  farmToolSignal: 0, // farmToolSignal (econ6, needs farmV2; not approved by the owner): 1 = a farmer's own tool in use counts as the town's use of tools (a tool's share of life a day), the signal the job board reads to staff smiths; 0 = only wear of the town's stock counted, which farmV2 removed (econ6 trace, seed s1: no smith for 17 years, no hoe made, every founding hoe gone at year 10)
  farmOldRate: 0, // farmOldRate (econ7, needs farmV2; an experiment arm, not approved by the owner): 1 = a farmer keeps the old invented wheat rate and needs no seed, but still needs an own tool (separates the tool chain from the farm rate); 0 = the farmV2 rate and seed
  farmFlat: 0, // farmFlat (econ8, needs farmV2; main ruling R4 from the farm3 land count, not approved by the owner): 1 = a farmer makes the measured crop (FARM_V2: about 104 wheat a year) with no richness, crowding or land cap (arable cells in reach are 90-130x the old 495 x richness); a farmer in the first year of the job makes FIRST_YEAR_SHARE of it; 0 = as before
  farmKeepAll: 0, // farmKeepAll (econ8, needs farmV2; job 4, not approved by the owner): 1 = the farmer keeps back from the harvest enough seed for the next sowing of the cells he could sow today (the sack ramps up as his farm grows: a household keeps back its next sowing); 0 = see farmKeep
  farmKeep: 0, // farmKeep (econ8, needs farmV2; job 4, not approved by the owner): 1 = a farmer keeps back from the harvest the seed the crop did not return (seedSownPerCell - seedBackPerCell), so the sack holds the next sowing; 0 = the sack decays 5 pct a sowing and the household store must top it up (it mostly cannot: got/asked .66)
  ownTool: 0, // ownTool (econ8, needs farmV2, main ruling 3 from the game's tool tiers, not approved by the owner): 1 = a farmer with no hoe makes his own rubble hoe: that sowing day goes to making it (rubble and sticks are gathered in the day, no coin, no smith) and the hoe lasts MIND.toolLife work-days; 0 = a farmer without a hoe cannot sow
  farmField: 0, // farmField (econ9, needs farmV2 and farmFlat; main ruling, not approved by the owner): 1 = wheat a farmer-year = cells of his household field x FARM_FIELD yield (new cells yield little the same year); the field is kept by the household and passes to the heir or the next farmer, so only newly cleared ground is first-year; no skill, no time share on it; 0 = as before
  scarceCap: 0, // scarceCap (econ9, needs scarcePay; not approved by the owner): 1 = scarcityPay values only the units a day the town still lacks (its unmet need over the window) at the scarcity price, the rest at the stall price (0: every unit at the scarcity price: a sawyer worth 1700 coin a day in a 4-person town); 0 = as before
  farmFieldD: 0, // farmFieldD (econ9, needs farmField; theory10 arm A3d, not approved by the owner): 1 = the net law of farm4's near towns: 2.4 wheat a cell a year, 1.0 for cells cleared within the year, at most 90 cells a farmer (FARM_FIELD_D); 0 = as before
  farmFieldC: 0, // farmFieldC (econ9, needs farmField; theory8 arm A3c, provisional, not approved by the owner): 1 = a farmer works at most 55 cells (2.6 wheat a cell, 1.0 for cells cleared that year); 0 = cap 122
  farmFieldLow: 0, // farmFieldLow (econ9, needs farmField; main: the 2.6 a cell is an UPPER reading, farm3 books unclean): 1 = a full field gives 144 wheat a year and a first year 26 (FARM_FIELD_LOW); 0 = FARM_FIELD (2.6 and 1.0 a cell)
  leaveTakeBack: 0, // leaveTakeBack (econ19, main's ruling, not approved by the owner): 1 = a person whose job changes away from a trade (setJob, retirement, a hired musician) takes his unsold listing of that trade's good back into his own store (market.js withdraw; it stays his, his household eats it first); 0 = it stays on the stall for decades as a claim at a collapsed ask (econ19 stale-listing read: 85 pct of the listed bread, median age 13-21 years)
  estateChain: 0, // estateChain (econ9, main ruling, not approved by the owner; estatechain.js): 1 = the goods of a person who dies with no heir in town, and a dead trader's cargo, pass by a chain (creditors by IOUs, kin in any town, friends by tie, the nearest household finds the rest) instead of falling on the ground stock nobody owns; 0 = as before
  kidsBuy: 0, // kidsBuy (econ9, buy-path trace, not approved by the owner; economy.js foodPayersOf, foodHolderOf): 1 = the coin of every member of a household (a working minor included) pays its food order, and a household with no adult still makes one (its richest member holds it); 0 = only adults pay, and a household with no adult makes none (a 17-year-old held 89 coin beside seven hungry kin)
  orphanHome: 0, // orphanHome (econ9, main ruling, not approved by the owner; orphans.js): 1 = a minor with no adult at home (parents dead, away or in another town) is taken in, daily, by kin at home, then his parents' friends by tie, then a kind neighbour; whoever takes him in feeds him as their own (his guardian is set); w.orphanBook counts who was taken by whom and who nobody took; 0 = he heads a household of minors that makes no food order
  needFirst: 0, // needFirst (econ9, main ruling, not approved by the owner; economy.js reserveOf, spendable): 1 = a household spends on its most urgent need first, the same order for every good: hearth wood keeps back the coin for this month's meals, and inputs, comforts and upkeep keep back that and the wood the hearth lacks (a starving household spent its last coin on inputs, comforts and wood: econ9 flows); 0 = every order spends all its payers hold
  needInputsFree: 0, // needInputsFree (econ9, with needFirst, not approved by the owner): 1 = needFirst holds nothing back from INPUT orders (a baker buys the grain that earns tomorrow's food); 0 = inputs wait behind the household's food like every other order
  scribeReal: 0, // scribeReal (econ9, CM1, main ruling, not approved by the owner): 1 = a household's interest in scribes is only the adults whose trade has a book above their skill; 0 = plus 0.1 per adult (so every household with adults and free coin pays scribe wages)
  mendUpkeep: 0, // mendUpkeep (econ23, U1, main ruling, not approved by the owner): 1 = a household's flat upkeep of plank, stone and tools (HOUSEHOLD_UPKEEP; paper stays) and ALL comfort buys are 0, because in the near a house gets a hole only from a force (player, fire, storm, tornado) and the household mends it from its own crates; a hole in a house someone lives in (damage.js, the play-god damage_building) is mended by that household (hire.js mendOwn), not by the town's builders; far hazards ruin whole buildings and never make partial holes, so an unforced far run wants none of these goods for upkeep; 0 = the old flat upkeep and comforts
  payService: 1, // payService (levy1 seat, theory seat's T45-17/T45-18, not approved by the owner; commons.js payService, sim.js planner): 1 = today's far sim: builders, guards and scribes are paid a wage by a CODED pledge of every funder (subscribeShare of the coin above keepMonths of meals; rows wage_builder / wage_guard / wage_scribe); 0 = that formula is off: nobody pledges, nobody is paid by it, and with hire1 off the planner assigns no builder, guard or scribe posts (nobody pays them; a household hiring is hire1)
  payProjects: 1, // payProjects (levy1 seat, main's order after the levy table, not approved by the owner; commons.js projectOrders): 1 = today's far sim: project materials, the works' upkeep and the festival's fireworks are bought with the funders' CODED pledge (capOf: subscribeShare of the coin above keepMonths of meals; ledger kinds material, upkeep_works, festival); 0 = that formula is off: no such order is made, except a person's purchase for his own workshop (his own act). The second coded pledge flow next to payService; with hire1 on, a house gets no materials (hire1 leaves them to this flow)
  comfortBuy: 0, // comfortBuy (levy1 seat, theory seat's T45-19, not approved by the owner; economy.js ordersFor): 0 = comfort buys follow mendUpkeep as before (on when mendUpkeep is 0, off when it is 1); 1 = comfort buys are on whatever mendUpkeep says (mendUpkeep 1 then zeroes the flat upkeep only)
  lot: 0, // lot (lot1, theory seat rows T42-8 / T43-3 / T45-15; NOT approved by the owner; economy.js lotDeal, fill): 1 = a stall deal is n whole units for k >= 1 whole copper: no sub-copper remainder is carried (n.carry untouched), no credit, a buyer who cannot pay 1 copper buys nothing
  roundDeal: 0, // roundDeal (econ20, main ruling, not approved by the owner; economy.js fill, wholeCoin): 1 = a deal's total is rounded to the nearest whole coin (10 stone at 0.3 = 3 copper; a half rounds up) and the signed remainder is carried to the next deal of the same buyer and seller, for every order (a funded one too); at a death the dead's carries (owed and owing) pass to the first heir, or are forgiven in w.bills.forgiven (economy.js carryAtDeath, econ22); the bills audit runs daily; 0 = the part of a coin below one is dropped
  partCoin: 0, // partCoin (econ9, theory13 find, main ruling, not approved by the owner; economy.js fill, checkBills): 1 = a funded order (common work: roads, works, projects) carries the part-coin of its bill to the next deal of the same buyer and seller like every other order, and a daily audit throws when the worth of the goods moved on cash deals differs from the coin paid plus the part-coin bills carried; 0 = a funded order drops the part-coin (a cheap good came free)
  tabCredit: 0, // tabCredit (econ9, main ruling, theory13 bar CR1, not approved by the owner; credit.js tryCredit): 1 = the far seller lends (sells on an IOU) by the NEAR tab rule (tabrule.js askTab: Beta belief p from his tie, kin and his record with the buyer, friendship f, extend when (1 - p - f) x (owed + v) <= s), the debt counted over the buyer's household; every iou event carries p, f, s, owed, v and risk; 0 = the old trust rule (tie + kinTrust + kept - broken against trustMin)
  giftWheat: 1, // giftWheat (econ9; default 1 since econ11, main's ruling 12-31, not approved by the owner: a kin donor whose meals counted his wheat gave 0.0 meals, the later-famine children of working families; deaths AFTER the opening (years 6-20, seeds 7-9) on the cover opening 27 -> 1; NOT MATCHED TO THE NEAR until the far's free home kiln is settled (K1: a far household bakes wheat with no kiln; a near household needs the player's kiln or a baker), so the gain rests on a far-only rule; acts only where homeBake is on, wheat is no meal elsewhere, and where homeBake is off with giftWheat on the sim logs one event gift_wheat_idle per world; help.js moveFood, feedHungry): 1 = the feed rule (feed=1) may give WHEAT, counted at the bread it will bake, to a hungry household (which bakes it at home before it eats); 0 = it gives only food, and a giver who holds only wheat gives nothing although his meals counted it (Hollowfell, Saltwick: kin with 300-1100 meals of wheat gave 0)
  giftPerPerson: 1, // ON by default (econ14, main's ruling 12-31, not approved by the owner; HH2 20 seeds: later starvation deaths per seed houseKeep 0.60 more, + this switch -0.60, t -2.70). giftPerPerson (econ13, theory19's HH2 R1, main's order, not approved by the owner; help.js isRecipient): 1 = a household is a recipient of the feed rule when a member is at hunger >= feed.hungerMin and it lacks any meal (as in the near, where help starts at a person's stop); 0 = it must lack at least feed.shortShare of a month of its meals (a merged household of 9 holding 1.2 of 2.2 meals got no gift: the 4 recipient-test deaths of the houseKeep trace). far only
  giftToLack: 0, // giftToLack (econ13, theory19's HH2 R2, main's order, not approved by the owner; help.js donorShare): 1 = kin give up to the lack from everything above their own feed.keepMonths of meals (share 1; non-kin keep feed.share); 0 = every donor gives feed.share of that surplus. The kin share 1 is invented until mind15's TIE-RULE table gives the near amount. far only
  giftFromLarder: 1, // ON by default (econ14, main's ruling 12-31, not approved by the owner; the matching argument: in the near a larder belongs to the house; HH2 20 seeds, not a significant effect: later starvation deaths per seed against giftPerPerson alone -0.25, t -1.56; food gifts 231 meals a seed against 238). giftFromLarder (econ13, theory19's HH2 R3, main's order, not approved by the owner; help.js moveFromHousehold): 1 = a donor household gives from its whole larder (the giver's store first, then each other member's); 0 = only the giver's own store and listing move, although feedHungry counts the whole household's food as giveable (733-872 gifts over 10 seeds moved nothing: the food was another member's). far only
  homeKeep: 0, // homeKeep (kernel28, not approved by the owner; sim.js homes, keptHouses): 1 = a household keeps the house its head sleeps in as owner, a person with no bed of his household's keeps last night's bed in any house where it is still free (else a free bed of last night's house), and a change of house is the event moved_house with its cause in data.cause (household_changed, household_moved, bed_taken, house_gone). moved_house is an instant reassignment in the books, NOT yet a move act that takes time and carries goods (that act is owed later); 0 (default, the far sim as before) = households sharing a house swap houses day by day (35 of 83 people in 5 days); on in the near (neartown.js NEAR_SWITCHES)
  houseKeep: 1, // ON by default (econ14, main's ruling 12-31, not approved by the owner; goes with giftPerPerson: houseKeep alone raised later starvation deaths +0.60 per seed, t 2.11, because it needs the gift rule). houseKeep (econ12, main's ruling 12-31, not approved by the owner; sim.js householdsOf, guardianAt): 1 = a minor whose parent is not at home stays in the household of the house he was in (the persistent n.head the housing pass gives, the traveller's own household): an adult of it at home takes him in, kin first, and he heads his own only when the house holds no adult at home; an unmarried parent living with his own parents keeps his own children with him; 0 = such a minor heads his own household (an adultless household of minors with no food order). Pack opening, seeds 1-10, blight yr 12, later deaths: giftWheat 0 72 -> 55 (paired t -2.2), giftWheat 1 4 -> 13 (t 1.6), so it stays 0
  roadCover: 0, // roadCover (econ12, main's ruling 12-31, not approved by the owner; help.js leaveCover, sim.js depart): 1 = a person who leaves for the road leaves at home, out of his OWN coin and his OWN surplus food (beyond his own leg), what the people left at home need for the days he is away (the cover rule the house already uses: the meals of the people at home for the days away, less what they hold), the coin at the cheapest meal price; he takes his own provisions, trade stock and the rest of his coin. No town payer, no free food; 0 = he takes all his own coin and stock and the family at home may hold nothing (72 later deaths with giftWheat 0, 10 seeds: 19 in such households)
  workFood: 0, // workFood (econ9, WF1, main's order, not approved by the owner; needs feed=1 and homeBake=1; workfood.js): 1 = a hungry household that cannot buy its lack sends its best worker for a day to a household holding grain, paid in grain (event work_for_grain); 0 = off
  gossipDefault: 0, // gossipDefault (econ9, GS1, theory13's rule, not approved by the owner; needs tabCredit=1; gossip.js): 1 = a default is told along ties (the lender tells his kin and friends, each hearer tells his own); a hearer lowers his own belief that the household repays by what he heard times his trust in the teller; 0 = only the lender knows
  gossipAge: 0, // gossipAge (econ9, GS2 (b), not approved by the owner; needs gossipDefault=1): 1 = no due day: an unpaid IOU adds 1/creditDays of a default a month to the lender's suspicion and he tells his kin and friends that part; he writes it off himself when it reaches a whole default; 0 = default at the due day
  gossipOwes: 0, // gossipOwes (econ9, GS2 (c), not approved by the owner; needs tabCredit=1): 1 = when a household takes a tab the lender tells his kin and friends the coin it has out, and a lender who hears it counts it in what the household owes (taken back when repaid or written off); 0 = a lender knows only his own tab
  noBlight: 0, // noBlight (econ9, main ruling, not approved by the owner): 1 = the blight hazard does nothing (no 80% loss of a town's stored food, no yield fall): the near has no blight, so the far-only loss breaks near = far; 0 = as before
  farmRing2: 0, // farmRing2 (econ9, needs farmRing; theory10 arm A3d-R2, not approved by the owner): 1 = the ring table is farm4 ring2_flat (snow dirt counted, desert and snow reach out to 400 blocks: RING2_BY_BIOME); 0 = RING_BY_BIOME
  farmRing: 0, // farmRing (econ9, needs farmField; main ruling FR4, not approved by the owner): 1 = a town has the measured arable cells by distance ring (farm4; a far town takes the table of a near town of its biome), fields claim cells nearest first, a farmer cannot clear past the pool, and the round-trip walk to the middle of his field is taken out of his work day; 0 = no pool
  coinLand: 0, // coinLand (econ21, MINT1, main ruling, not approved by the owner; economy.js toOutside, landCoin; sim.js findCoin): 1 = coin lost where the sim used to send it beyond the frontier (a festival trip's money with no hosts, a caught bandit's purse with no guards, an estate nobody finds) lies on the ground of the town where it was lost (t.coinGround, ledger holder cg<town>, owner nobody); each day one adult at home there (rotating by day) finds the pile lost the day before or earlier; w.outside no longer grows; 0 = it goes to the outside account
  noOutsidePurse: 0, // noOutsidePurse (econ21, MINT1, not approved by the owner; sets newcomerCoin to 0): 1 = newcomers arrive with no coin (the outside account gives nothing after the founding grant); 0 = START_COIN each
  realPayOwn: 0, // realPayOwn (econ33 A2, theory37 T36-7, not approved by the owner; realpay.js ownUsePrice; needs realPay; far only): 1 = a maker's own household use (units kept or struck) is valued at the realized price, and when no deal happened in the window at the average price of the last window that traded (counted in w.ownUse as stale), so a trade whose output the household eats no longer books 0 for those units; 0 = as realPay (no trade in the window: own use at its cost, no gain)
  askHelp: 0, // askHelp (ask1, theory46 T46-1, not approved by the owner; ask.js): 1 = a household in lack ASKS the households of its town and each giver answers from his own surplus and the pair's record (rho x pi >= sigma); help.js's coded feed (share .5) is OFF while it is on. Far only.
  realPay: 0, // realPay (econ28A, theory34 T34-6, not approved by the owner; realpay.js): 1 = every pay number counts REALIZED prices (coin / units traded in the jobPay window; no trade in it: 0 beyond own use) and a maker's own pay is matched books (units sold x coin + units kept x realized price - the input cost of those units; inputs wait as work in progress; unsold units carry their cost, marked each day to min(cost, realized value), the markdown counts in pay); 0 = pay from the believed price and inputs charged when used. far only
  farMint: 0, // farMint (econ9; main ruling after the coin census, not approved by the owner): 2 (econ21, MINT1, near-matched, not approved by the owner; sim.js strikeOre) = a miner strikes EVERY lump he made beyond the ore the town's smiths still lack today (the reserve: smiths at home x their ore a day, less the ore on the stall), with no price gate; each struck lump costs STRIKE_SECONDS_PER_LUMP of his day (less ore stocked) and STRIKE_WOOD_PER_LUMP log from his household's store or bought at the stall (econ32: no logs, no strike; the logs are booked used_in_work); the coin comes from the ledger source mint with the miner named in the log row far_mint; 1 =a miner strikes whole ore units into copper coin (MINT_COPPER_PER_ORE = 10, the near strike of one copper ingot) when ore sells for less than that at the stall; coin enters from the ledger source mint and is counted in w.minted; 0 = coin comes only from the founding grant and newcomers
  listHeld: 0, // listHeld (econ9, needs market=1; main ruling, not approved by the owner): 1 = every day each household lists, for every good, what its stores hold beyond its own need of the coming year (heldlist.js), whoever made it (near pack or far work); 0 = only a far worker's day of making lists
  keepUnfilled: 0, // keepUnfilled (econ9, needs keepMarginal; theory9 S3b, not approved by the owner): 1 = a unit a household keeps beyond its need is worth the price only up to the demand that went unfilled in the town yesterday (what households asked for less what sold), nothing beyond (0: the last deal price)
  keepMarginal: 0, // keepMarginal (econ9, theory9 step 3; not approved by the owner): 1 = what a household keeps of what it made is worth the town price only up to its own need over the coming year; units beyond it are worth the price the marginal unit sold for in town yesterday or today (0 if none sold); 0 = every kept unit at the town price
  bodyHunger: 0, // bodyHunger (econ9, spec 7.25, main ruling (a); not approved by the owner): 1 = hunger does not kill: a food pool drains by the meals missed (rate k = hungerRate or 1), below 3 points a person stops work (output x work share), at 0 they sit at health 1 (hp1) and die only of damage at that health (bodyhunger.js); STARVE_DAYS and HEALTH_LOSS unused; 0 = the far starvation rule
  settleRule: 0, // settleRule (econ9, theory9 GL1 step 2; not approved by the owner): 1 = a new trade is given the longer of one pay cycle (a farmer: a year) and (pay CV / hurdle)^2 sim days, and going back to a trade held before has no wait (mind.js settleDaysOf); 0 = ID.commitYears x (0.5 + patience) years
  jobGap: 0, // jobGap (econ25, J2; theory32 ruling, not approved by the owner; mind.js chooseJob): 1 = the gap is the test for a change of trade: the commit clock (settledIn) no longer holds a person once his best trade clears the hurdle (the doubt in each value already prices the uncertainty); 0 = the clock holds him ID.commitYears x (0.5 + patience) years after a change
  bestRef: 0, // bestRef (econ9, theory9 GL1 step 2; not approved by the owner): 1 = satisfaction and the change trigger compare a person's pay with the best job they MAY take less the switching cost (best / (1 + hurdle)), not the town's wage average; 0 = the town average
  unitsFix: 0, // unitsFix (econ9 units audit; main ruling, not approved by the owner): 1 = the MIND values written as real days (commitDays, loanDays, comfortDays, scoutDays, toolLife in work-days, dangerDecay) and the daily fades FEAR_DECAY and THREAT_DECAY are converted to sim days (a sim day is a month): UNITS_FIX; 0 = as written
  toolUses: 0, // toolUses (econ9, needs farmV2; main ruling, not approved by the owner): 1 = a farmer hoe lasts TOOL_USES (130) cells tilled, not MIND.toolLife work-days; 0 = as before
  rubbleTools: 0, // rubbleTools (econ8, main ruling after the game's tool tiers (acts11), not approved by the owner): 1 = a smith makes a tool from 3 stone (rubble) and 2 wood (sticks) instead of 3 ore and 1 plank: the game's rubble hoe/pick/hatchet break stone, coal and copper ore, fell and till (iron, silver, gold ore need a copper pick: not modelled); 0 = ore and plank
  farmLand: 0, // farmLand (econ7, needs farmV2; not approved by the owner): 1 = a farmer makes the game crop on min(cells their time holds, arable cells in reach / farmers), with no richness or crowding multiplier on the crop (CELLS_PER_RICHNESS arable cells per unit of richness); 0 = richness and crowding scale the yield as before
  farmRF1: 0, // farmRF1 (econ10, needs farmV2 and farmFlat, not farmField; theory16's law, working standard, NODE-ONLY near numbers, not approved by the owner): 1 = the far farmer's cells, crops, wheat a reap and seed come from the near measurements (farmlaw.js NEAR_RF1), the season shape is the near crop clock, and the first-year share is off; 0 = as before
  openCover: 0, // openCover (econ10, main ruling, not approved by the owner): 1 = a founding town starts with FOOD_COVER (8) days of its people's real meals in food (sim.js openingFood), not START_DAYS (10) days at one meal a person a day (world.js fitTown), which at the sim's meal need is about 37 days; 0 = as before
  openPack: 0, // openPack (econ10, main ruling, not approved by the owner): 1 = a founding town starts with NO food in its store; each founder carries one year of his own meals as bread (INVENTED, no source: a pack's worth); 0 = as before
  farmCells: 0, // farmCells (econ7; experiment, not approved by the owner): N > 0 = cells a farmer holds in time (FARM_V2.cellsInTime) instead of 33; 0 = leave at 33
  toolNeed: 0, // toolNeed (econ7, needs farmV2; not approved by the owner): 1 = a farmer without a hoe saves for and buys one whatever their greed (under farmV2 a hoe is a must, not a bonus for the greedy); 0 = only people with greed >= MIND.saveGreed (or the save_tools curve) do
  farmSeedFree: 0, // farmSeedFree (econ7, needs farmV2; an experiment arm, NOT a rule, not approved by the owner): 1 = every cell the farmer can sow has seed (seed from nowhere; separates the seed shortfall from the crop rate); 0 = seed from the sack and the household store
  vacancy: 0, // vacancy (econ7, main-accepted rule TC1, not approved by the owner): 1 = a self-employed job the town board posts and nobody holds is taken, gates skipped, by the next adult who consults, knows it, and whose own non-food job pays below the town wage average; 0 = the job rule as before
  scarcePay: 0, // scarcePay (econ7, theory7 SV1 restricted to tools, main-accepted, not approved by the owner): 1 = a person weighing a trade nobody does also sees what one more worker would add counting the town's need for tools (sim.js scarcityPay), not only the stall-price margin; 0 = as before
  farmNoTool: 0, // farmNoTool (econ7, needs farmV2; an experiment arm, not approved by the owner): 1 = farming needs no tool at all (farm rate and seed only); 0 = an own hoe is a must
  farmNoWear: 0, // farmNoWear (econ7, needs farmV2; an experiment arm, not approved by the owner): 1 = a farmer's own tool never wears out (separates the farm rate from the tool chain); 0 = it wears as before
  takeBack: 0, // takeBack (econ6, main's ruling, not approved by the owner, needs homeBake): 1 = a household that lacks meals today takes its own listed wheat back off the stall into its store before it bakes (econ6 trace: farm households sat hungry beside listed wheat; ownFirst could not use it, the home kiln bakes only held wheat); 0 = as before
  tripMeals: 0, // tripMeals (econ5, main's ruling, needs provisionsBuy and roundTrip): 1 = a trader counts their own meals for the round trip when they choose a trip: the trip's value is less those meals, the load is bought from the coin left after them, and a trip the household cannot provision (food held plus coin of the adults at home) is not taken, scouting trips included; 0 = no such test
  hungerRate: 0, // hungerRate (econ4): k > 0 = people need the player's hunger rule times k (MEALS from applyHungerRate: idle drain by the second, saturation counted, no drain asleep, a worker's blocks and jumps); 0 = the sim's own MEALS (1 a day). k is not approved by the owner: runs at 1, 3, 8
  noSpoil: 0, // noSpoil (econ3): 1 = grain, fish and bread do not rot (the game has no food spoilage; the sim's rates are invented)
  homeBake: 0,// homeBake (econ3, needs kiln): 1 = a household that holds wheat bakes the bread its meals lack, before it eats (sim.js bakeHome); wheat in a store counts as meals in waiting
  wheatKiln: 0, // wheatKiln (wheat1, theory T46-6, main's order, NOT approved by the owner; needs homeBake and kiln; kilnown.js): 1 = wheat counts as meals ONLY in a household that owns a kiln (its house's, or a baker's workshop kiln) AND whose value test says bake (3 x wheat price + bake time < bread price); the bake takes real adult time (4 s a loaf, capped by the adults' day, off their work); a household with no kiln holds wheat as goods and builds a kiln iff the saving over its life pays 8 rubble + one craft; 0 = as before (a free home kiln for everyone, wheat counted at its baked value)
  hunt: 0, // hunt (huntjob1): 1 = hunters, fletchers, bowyers, gatherers and piemen work (hunt.js); set only by a load made with FRONTIER_V9_SWITCHES hunt=1
  kiln: 0, // kiln (econ3, job 1): 1 = wheat is not food (it is in the game only after a kiln bakes 3 wheat into a bread); GOOD.grain.food is 0 and people eat bread, cooked fish and the like. The planners count grain at its baked value (mealsPerUnit)
  rates: {on: 0, body: 0}, // body (econ2, switch bodyRates): 1 = with rates on, read rates_body.json (mind2 measured the game bodies: woodcutter, miner, quarrier, smith) instead of the stand-in file
  // ledger (ledger.js, kernel1, theory1 spec step 1): 1 = every change of coin, goods and people is booked as an event between named holders (custody and claim apart), checked each day against the world; accounting only, the world and its hash are the same on or off
  ledger: {on: 0},
  // cargoOnce (kernel1, found by the ledger): 1 = a trader's cargo leaves their store when the caravan departs (before, buyNow put it in the store AND the caravan carried it: about 1.7% of all goods made came from nothing); changes the world
  cargoOnce: {on: 0},
  // exactLoss (kernel1, found by the ledger): 1 = when the stall's stock spoils or wears, the sellers' listings lose the share they own, in whole centi-units that add up exactly (largest remainder); before, each listing was floored alone and the rounding moved ownership to nobody; changes the world
  exactLoss: {on: 0},
  // travellerEats (kernel1, found by the ledger): 1 = the meal a traveller buys at the stall (a person with no household) leaves their store when eaten (before the goods stayed in their store for good); changes the world
  travellerEats: {on: 0},
  // seller: a listing's ask = what the good cost its maker (inputs bought + their time at what else they could do with it) x askK; askK starts at askStart, rises by askRise when the listing sold out today, falls by askFall when nothing sold (no floor: it can fall to nothing)
  askStart: 1, askRise: 0.15, askFall: 0.25,
  // beliefs: a person's belief about a good's price moves by beliefRate toward each deal price they make and by seeRate toward the town's last trade price when the town traded that good today; costRate: weight of today's cost of making in a maker's unit cost
  beliefRate: 0.3, seeRate: 0.1, costRate: 0.5,
  // buyer: a household's bid for a meal = its cheapest believed meal price x (1 + urgency x emptiness of its larder + hungerPremium x its hungriest member's hunger); a hungry traveller eats at the same premium
  urgency: 1, hungerPremium: 2,
  // need adjusts the bid (ID.v9.bidAdapt, 0 = off): a household whose food order went unfilled while the asks were above its bid raises its bid by bidRise a day, one that was filled lowers it by bidFall, never below its believed price (invented, not approved by owner). Found needed: without it bids and asks fell together to nothing and listed food went unbought
  bidAdapt: 0, bidRise: 0.25, bidFall: 0.1,
  // orphans (econ1, change A): 0 = taken in once a year (v8); 1 = taken in every month, so a child with no adult is not left a year with nobody to buy its food (not approved by owner)
  adoptMonthly: 0,
  // need sets the price level (econ1, change B): with needBid.on a household's bid for a meal is at least needBid.share x its adults' coin spread over the meals it lacks, weighted by how empty its larder is squared, so a household that holds coin and has no food pays what it can for food.
  // Why: prices were made only from believed prices and cost, which chase each other down to nothing (grain at 0.02 coin while the next town starved), so no coin reached food makers and food jobs paid nothing. "Prices are determined by what people are willing to pay." (needBid.share not approved by owner)
  needBid: {on: 0, share: 0.5},
  // feed the hungry (help.js, econ1 change A2): a person who holds food over their cover may give it to a household that cannot feed itself (shortShare: the household holds less than this share of a month of its meals; hungerMin: a member is at least this hungry). Not approved by owner.
  feed: {on: 0, shortShare: 0.5, hungerMin: 0.1, keepMonths: 1, share: 0.5}, // keepMonths: months of its own meals a giver keeps before giving; share: part of what is over that they give
  // holdsCount (econ1, change A3): 1 = the town's food and goods stock that births, job pull, planning, founding and moving read includes what its households hold in their own stores, not only the stall (v8's market-on world had the same blind spot: households kept food off the stall and every town looked hungry)
  holdsCount: 0,
  // ownFirst (econ1): 1 = a household eats what it has itself put on the stall before it goes short (0: a farmer who lists the whole harvest sits hungry beside it because a household never buys from itself; found by logging 25k missed meals: 92% of the households that went short held coin and food was on the stall)
  ownFirst: 0,
  // diy (econ1): 1 = a household with a member sleeping outside (or a couple wanting room) gathers a house project's missing wood, planks and stone by hand, slowly (sim.js selfBuild); 0 = only a cabin's wood, and everything else waits for the market, where stone has no seller
  diy: 0,
  // askFloor (econ1): 1 = a maker's ask is never below what a day of their time would earn in the best other trade they believe in, per unit their trade makes in a day (economy.js timeFloor); 0 = no floor, an ask can fall to nothing (grain sold at 0.00 for ninety years)
  askFloor: 0,
  // payJobs (econ1): 1 = a person weighs a trade by what it pays them (their own pay belief, skill, doubt) alone: no crowding factor from the town's computed need and no pull toward food jobs from the town's stall; 0 = v8's board need and food pull
  payJobs: 0,
  // keepValue (econ1, from theory1): 1 = a seller's ask never falls below what keeping the unit is worth to them (their slow long-run price belief less a year of spoilage), instead of falling 25% a day to nothing (0.75^16 = 0.01); 0 = the old decay
  keepValue: 0,
  // floorSeen (market24, theory31's ruling, not approved by the owner): 1 = a seller's keep-value floor uses the lower of his long-run belief and his price belief (the tape he saw), not the long-run belief alone, which starts at the good's invented seed and moves only on his own deals; 0 = the long-run belief alone. Needs keepValue. Only ever lowers a floor
  floorSeen: 0,
  askFalls: 0, // askFalls (econ28C, theory34's T34-11 switch C, not approved by the owner; askfalls.js; far only): 1 = a seller whose listed stock is above his target stock and went unsold lowers his ask toward the best price with evidence (highest refused bid, last deal price), a floor of 0 for a good he cannot eat, and raises it when he sells out; 0 = askK alone
  farmSale2: 0, // farmSale2 (hire8 seat, theory seat's T45-10 marginal rule, not approved by the owner; hire1.js saleYield; needs hire1 and farmSale): 1 = the food work for sale is worth the MARGINAL yield: (output(H' + ts) - output(H')) / ts x season x hand speed, H' = the town's job holders of that work plus the for-sale hands already at it today (their work enters H' for the later ones); 0 without a field site (grain) or fish site (fish) in his town. 0 = farmSale's average yield (handUnits), as before
  farmSale: 0, // farmSale (hire7 seat, theory seat's T43-5 cause, not approved by the owner; hire1.js saleOffer; needs hire1): 1 = food work for sale (grain, fish; NO field or shore check, the hand's yield is handUnits; farmSale2 adds the check and the marginal yield) is an offer beside the hire offers: worth = his yield per day x the price posted in his town; taken by the same value test (wage >= his dayValue); beats a hire offer that pays less
  hire1: 0, // hire1 (hire2 seat, theory38's T38-3, not approved by the owner; hire1.js; far only): 1 = a builder post exists only where a NAMED household offers for it (value = the cost of its own labour on the house, wage between the hand's day value and that value, paid household to hand, the finished house is the hirer's home), spare hands work for their own household instead of the plan's food line; 0 = the planner's backlog / BUILD_HORIZON and commons.js payService
  makeToSales: 0, // makeToSales (econ17, theory23's BS1, not approved by the owner; maketosales.js; far only): 1 = a baker makes what he expects to sell and use plus a 2-day reserve, not his capacity (his input order buys for that); 0 = a maker plans his full capacity, as before. Idle time is counted
  makeToDemand: 0, // makeToDemand (switch B of the T34-11 bar, NOT APPROVED BY THE OWNER; maketodemand.js; far only): 1 = a maker makes what he expects to sell (his realized sales) plus his household's use until he can make again, less what he holds; inputs follow the make
  makeToDemandDrew: 0, // makeToDemandDrew (switch B2, theory36's T36-7, NOT APPROVED BY THE OWNER; maketodemand.js; far only; needs makeToDemand): 1 = a food maker learns his household's use from what it DREW of his good (eaten, baked, given) plus the meals it LACKED, not from what it KEPT of his make (kept <= make <= S - held never shows a short day); 0 = B's kept rule
  makeToSalesAll: 0,// makeToSalesAll (econ17, theory23's BS1 arm A2, not approved by the owner): 1 = the same rule for every daily maker except farmers and hunters (includes bakers); 0 = as makeToSales says
  room: 0, // room (room1, theory's T37-9 / ROOM1, NOT APPROVED BY THE OWNER; room.js; far only): 1 = a household has the room of the near's own containers (house crate + adults' packs); a maker makes and a buyer takes delivery only while its stock of the good is below that room, and a refusal is a no_room event; stock in the room stays giveable. 0 = no limit, as before
  roomProbe: 0, // roomProbe (room8, NOT APPROVED BY THE OWNER; roomprobe.js): 1 = every day each household's goods are measured against its room (crate + adults' packs) and the day's inflows by kind are tallied. Measures only: no behaviour changes.
  lrDealsOnly: 0, // lrDealsOnly (econ14, theory19's GF1 information arm, not approved by the owner; economy.js learnFromUnsold): 1 = a seller's long-run price belief (the floor of keepValue) learns from deals only, not from his own unsold ask (which falls 25% a step and reached 0 in weeks); 0 = it also follows the unsold ask. Far only. Never on by default until the Qwen arm "unsold" says so
  // bake (econ2): 1 = a baker's grain is bought at the market like any maker's input (economy.js ordersFor); 0 = food goods return before the input orders, so no baker ever bids for grain (bread 0.12 per person-year against v8's 1.14)
  bake: 0,
  // walk (econ2, from match2's calendar audit): 1 = a trip along an edge takes the days a body needs (1.2 blocks a second over a 720 s game day) instead of the sim's 150 blocks a day, so a caravan is not 5.8 times slower than a body; 0 = old speeds
  walk: 0,
  // salvage (econ2, theory1 spec 3.3 split holdings): 1 = a surplus unit's ask floor is its salvage value (food: keep value after spoilage; wood and planks: firewood; stone, ore, tools, paper, fireworks: nothing) instead of keepValue's long-run belief for every good (which froze stone at 3.00 with no deals); needs keepValue; 0 = keepValue floor
  salvage: 0,
  // estateChest (kernel2, estates.js): 1 = a dead person's coin that no heir takes stays in a named chest in their house (claimed by their creditors and kin, no custodian until a person takes custody) instead of leaving the world; 0 = it leaves (booked outside). Not approved by the owner.
  estateChest: 0,
  // stallSync (kernel3, stallsync.js): 1 (default) = the commands stall_open and stall_close work: a keeper's goods and coin at a market stall of a NEAR town leave the sim's numbers and live as real items in the stall's crate and the keeper's pack, and come back at close; 0 = both commands throw. Not approved by the owner.
  stallSync: 1,
  // lending (kernel3, custody.js): 1 = goods a person HOLDS for another (a lent tool, a taking without consent) are records in w.held: custody with the holder, the claim with the owner; the commands lendGoods, takeGoods and returnGoods work (needs estateChest); 0 = they throw. Nothing in the sim calls them yet. Not approved by the owner.
  lending: 0,
  // packs (kernel4, packs.js): 1 = the commands pack_up and pack_down work: a near body's carried goods are the "pack of p", one ledger place per person (w.packs); at a death they go to the estate; 0 = both commands throw and the world has no packs. Not approved by the owner.
  packs: 0,
  // nearWork (kernel8, packs.js nearWork): 1 = the command near_work marks a person whose BODY works their trade (a real errand): the sim's day step then makes none of that trade's goods for them (work() in sim.js); what enters their store is what the body took from the world (pack_up from "work") and put in the crate; 0 = the command throws and the sim makes everyone's goods as before. Needs packs. Not approved by the owner.
  nearWork: 0,
  // keeper1 (market19, theory spec row KEEPER1; NEAR only, not approved by the owner): 1 = a buyer who wants a good that no open stall lists, while a person of another household with a stall place lists it, waits for that stall (until stallbuy.js MARKET_WAIT_UNTIL of the day) instead of taking a door sale at once; the sim ignores it.
  keeper1: 0,
  // tabs (kernel9, tabs.js, spec 7.23; NOT approved by the owner): 1 = the commands tab_add, tab_cancel, tab_settle, tab_default and tab_sale keep a debt between two people in centi-copper (a tab is not coin); a tab passes to the estate heir at death.
  tabs: 0,
  // tabHouse (kernel10, tabs.js; main's ruling, NOT approved by the owner): 1 = a tab is between two HOUSEHOLDS, keyed by each side's household head (the lower id of a couple: sim.js householdsOf; fixed for the game day, moved at day end by rekeyTabs); tab_settle pays from the whole household's coin; the villager's record of the player (cr[-1], ties[-1]) is written by a settled or defaulted tab; 0 = a tab is between two persons as in kernel9. Needs tabs.
  tabHouse: 0,
  // nearSpoil (kernel10, main ruling (b), NOT approved by the owner): 1 = the sim does not spoil the food in the stores of near_eat people (stores.js spoilStores): their food is the house crate, and a real crate does not rot yet (the sim store and the crate would otherwise disagree after a day step); 0 = every store spoils. Open design item: food should rot as a REAL thing in a near crate (whole items lost over game days) and the far rate be matched to it; until then near and far differ on spoilage.
  nearSpoil: 0,
  // nearCrate (kernel11, main ruling, NOT approved by the owner): 1 = no sim path draws goods from the store of a near_eat person except the pack desk (goods.js drawHeld skips them): an unmarked member of the same sim household (householdsOf differs from the near homes) used to eat, bake and work from the marked person's crate share, so the share said 11 and the store held 2.4 (Dunwell crash, pack_up). The unmarked member then finds less food in the household's stores. 0 = as before. Needs nearEat.
  nearCrate: 0,
  // noRawNear (farm11, theory32 S3a ruling, NEAR only, NOT approved by the owner; needs nearEat): 1 = the raw-wheat stand-in (world/fieldwork.js eatDays) skips the members of a household who are near_eat: they eat by their own hunger bar, and the wheat the stand-in took for them left the crate and was credited to nobody (packs.js packDown "eaten" credits a near_eat eater nothing). 0 = as before. No effect on a person who is not near_eat.
  noRawNear: 0,
  // kilnFire (need11, main ruling 12-31, NOT approved by the owner): 1 = a kiln burns wood: bread needs a HOT kiln, which logs light and keep (actor/kilnfire.js, kilnheat.js). Off: a kiln bakes as before.
  kilnFire: 0,
  // ovenRent (bread2, main ruling 12-31, theory35 T35-9; NEAR only, NOT approved by the owner; needs kilnFire and packs): 1 = a farmer brings his own wheat to a baker's oven: the baker lights it, the farmer pays a toll in wheat worked out from the books (his fuel at the realized wood price and his hours at his pay, over the realized wheat price: homekiln.js ovenToll; query oven_books) and takes his loaves home. 0 = as before.
  ovenRent: 0,
  // wantsHeld (kernel11, main ruling, NOT approved by the owner): 1 = the meal gap a household wants to buy (shopsync.js wantsIn, query wants_of) counts the food its members have listed on the stall (town claims) and the food in their open stall crates at its baked value, like the food they hold: a household that lists thousands of grain no longer goes to buy 3 grain on a tab (market11's node day of Ashglade); 0 = only the food held and carried counts.
  wantsHeld: 0,
  // placedOwner (kernel11, main ruling, NOT approved by the owner; needs packs): 1 = a placed block has an owner (the placer; his household counts as him): block_sale moves it to a buyer who pays (coin from his purse, or a tab by tab_sale with deal block_sale), and block_break by another person with no sale is a booked taking without consent (ledger and log "block_theft", like pack_theft), never blocked and never free; the pack desk books rubble as the good stone and throws on an item it cannot book (the desk needs the capability block_owner); 0 = a placed block has no owner and a break is free.
  placedOwner: 0,
  // ceiling (econ2, theory1 spec 3.3): 1 = a building project's funders bid for wood, planks and stone up to what doing it themselves costs them (a day of their time over the units their own hands make: ceilingPerUnit), not up to their belief of the last price, so unsold piles cannot drag the bid to 0; 0 = bid at belief. Meant with salvage
  ceiling: 0,
  // roofFirst (econ2): 1 = nobody buys planks as household comfort (used up) while a building project of their town still waits for planks (the ledger: 129 of 148 planks made a year were used up as comfort, 9 built into houses and works); 0 = comfort planks are bought whenever an adult holds coin above the comfort buffer
  roofFirst: 0,
  // landFree (econ2, theory1 run 2): 1 = the land ratio (meals the next farmer adds against the mouths a worker must feed) is never below 1, so a full land never cuts births or newcomers: a crude stand-in for households clearing and tilling more land (an experiment, not a design); 0 = as before
  landFree: 0,
  // gardenNeed (econ2, theory2 fact 1): 1 = a household with a member hungrier than HUNGER_SAFE gardens even when a day of its hands makes less grain than a day earns elsewhere (the value test refused starving households at slow hand rates); 0 = the value test always applies
  gardenNeed: 0,
  // needValue (econ2, theory2 idea a): 1 = a hungry person (hunger above HUNGER_SAFE) is pulled toward food jobs by their own need whatever payJobs says; 0 = as before (payJobs removes the hunger pull)
  needValue: 0,
  // garden (econ1): 1 = a household with no food maker and under a month of meals in store grows grain on a plot with part of each adult's day when that is worth more to them than the time (sim.js garden); 0 = it buys or goes without
  garden: 0,
  // help (econ1, reciprocity): 1 = friends (a tie above FRIEND_TIE) who are free give part of a day to a friend's house project, gathering materials by hand or building, each a work_for event; 0 = a household builds alone
  help: 0,
  // meals (meals.js): 1 = every person's day at the table is an event (item, count, seconds, source, bar before and after) and missed food is an event with its reason; 0 = no events, no bar (the sim itself is unchanged either way)
  meals: {on: 0},
  // shop (econ1h): 0 = a person's own workshop project (projects.js payWorkshop) is funded only by that person, up to a price of MIND.workshopGoal coin, and stays for ever when they die or leave. Found: that price is below the market cost of its planks, stone and builder days (so it never finishes), owners die, and an unready project blocks every new house (sim.js chooseProjects) and the town's own workshop for that trade; 1 = the workshop is funded like any workplace (by the households of the trade, commons.js interestOf) with no price cap, and a master adds none while one for the trade is under way (not approved by owner)
  shop: 0,
  // order (econ1h, toolorder.js): 0 = a tool worker buys a tool only off the stall, and no tool is ever on it (smiths hold no coin to buy ore); 1 = a tool worker with none and none on the stall pays a smith of their town a deposit for one (a payment between two named people), the smith makes and hands it over (not approved by owner)
  order: 0,
  // matBid (econ1h): 0 = the funders of a building project bid for its planks and stone at what they believe they cost (beliefs that chase asks down to 0: stone sold at 0.00 and no quarrier stayed, so projects stayed unready); on = the bid is at least matBid.share of the pledge room the funders have this month, spread over the units the project still needs (what they are willing to pay: the price signal makers read). share not approved by owner
  matBid: {on: 0, share: 0.5},
  // common work (commons.js): a household keeps keepMonths of its cheapest meals in coin and pledges at most subscribeShare of the coin above that, per month, to all common work together (nobody is compelled: no levy, no vote)
  keepMonths: 1, subscribeShare: 0.25,
  // a trader pays up to traderBidShare of the gap between the believed far price and the local price above the local price; a service worker's input bid is serviceInputShare of their believed day's pay
  traderBidShare: 0.5, serviceInputShare: 0.3,
  // EXTERNAL COIN SOURCE (to be removed when a mint exists): newcomers bring newcomerCoin coin from beyond the frontier (v8: START_COIN, drawn from w.outside). 0 = they come with nothing.
  newcomerCoin: START_COIN,
  // credit (credit.js; its own switch): a seller lets a buyer take goods or a service against a promise (an IOU), if its trust in the buyer allows and it can carry the debt. creditDays: the promise (months) | trustMin: tie from which a seller extends credit | carryShare: most of its coin-equivalent a seller lets out | repayKeep: coin a debtor keeps before repaying | kinTrust: trust added for kin | keptTrust, brokenTrust: trust added per IOU repaid, taken per IOU defaulted
  // estateToFriends: an estate with no kin heir in town is shared among the friends there (a tie of MIND.friendTie or more); 0: it leaves the frontier (w.ext.estate), which drained most of the coin in a first run (not approved by owner)
  estateToFriends: 1,
  credit: {on: 1, creditDays: 24, trustMin: 0.05, carryShare: 0.5, repayKeep: 5, kinTrust: 0.3, keptTrust: 0.1, brokenTrust: 0.3},
};
// no founding endowment into a treasury: the founding coin (FOUNDING_COIN_PER_HEAD per head) and the founding stock go to the founding households (endowFounders)

/**
 * Command. Sets switches from a "name=0,name=1" list (names: act, taste, goods, site, likes, kin, move, trade, blind, estate, travelFood, wageShare; "all=0" sets every one); throws on an unknown name.
 * @example applySwitches("act=0,taste=0") // the chooser and the food taste are off
 */
/**
 * Awake share of a game day (the player's day clock: up at 0.02, to bed at 0.70; a slept night costs no hunger because the cot sets the clock to the morning, interact.js). From theory3's spec 7.13. */
export const AWAKE_DAY_SHARE = 0.68;
/** Placeholders for the body's work in one worker-day (a worker is anyone of working age): blocks broken and jumps. Not approved by the owner; acts6's strokes per trade replace them. */
export const WORKER_BLOCKS = 100, WORKER_JUMPS = 20;

/**
 * Pure function. Hunger points the player's body loses in one day (the player's EXHAUSTION costs: idle per second awake, per block mined, per jump), times `rate`.
 * @param {number} awakeSeconds seconds awake  @param {number} blocks blocks broken  @param {number} jumps jumps  @param {number} rate multiplier (1 = the player's rule)
 * @example drainPoints(490, 100, 20, 1) // 5.69 (a worker's day: 4.45 idle, 1 for the blocks, 0.24 for the jumps)
 * @example drainPoints(490, 0, 0, 3) // 13.36 (an idle person's day at rate 3)
 */
export const drainPoints = (awakeSeconds, blocks, jumps, rate) => rate * (awakeSeconds * EXHAUSTION.idle + blocks * EXHAUSTION.mine + jumps * EXHAUSTION.jump);

/**
 * Pure function. Meals (the sim's unit: one meal = a bread's meals, GOOD.bread.food, so the unit differs by rule set) a day's drain needs, when a food point is hunger plus the saturation it brings (saturationOf: the player's rule).
 * @param {number} points drain points  @param {number} loafPoints hunger of a loaf  @param {number} loafMeals meals of a loaf in this rule set
 * @example mealsNeeded(5.69, 8, 1) // 0.296 (items base: a loaf is 1 meal and 19.2 points, a worker needs 0.3 loaf a day)
 */
export const mealsNeeded = (points, loafPoints, loafMeals) => points / (loafPoints + saturationOf(loafPoints)) * loafMeals;

/**
 * Command (switch hungerRate=k, k > 0). Replaces MEALS (meals per day by age, the sim's need) by the player's hunger rule times k: a person of working age pays the idle
 * drain of the awake day plus a worker's blocks and jumps, a child or elder only the idle drain. Call after the items base (it uses GOOD.bread.food). Mutates MEALS.
 */
export function applyHungerRate(k) {
  const loaf = items[ITEM.bread].hunger, awake = AWAKE_DAY_SHARE * DAY_SECONDS, bread = GOOD.bread.food;
  const idle = mealsNeeded(drainPoints(awake, 0, 0, k), loaf, bread);
  Object.assign(MEALS, {child: idle, adult: mealsNeeded(drainPoints(awake, WORKER_BLOCKS, WORKER_JUMPS, k), loaf, bread), elder: idle});
}

/**
 * Command. Items base (switch items): one sim unit is one game item. Rewrites, in place, the goods' item and meals, the jobs' recipes and rates and the house's cost from ITEMS_BASE (goods_table.js). Mutates GOOD, JOB and BUILD; call once before a world is made.
 */
export function applyItems() {
  for (const [id, row] of Object.entries(ITEMS_BASE.goods)) Object.assign(GOOD[id], row);
  for (const [id, row] of Object.entries(ITEMS_BASE.jobs)) Object.assign(JOB[id], row);
  Object.assign(BUILD.house, ITEMS_BASE.house);
}

/** Command. Applies a switch list. */
export function applySwitches(spec) {
  const set = {act: v => { ID.act.on = v; }, taste: v => { ID.taste.on = v; }, goods: v => { ID.goods.on = v; }, site: v => { ID.siteMin = v ? SITE_MIN : 0; }, likes: v => { ID.fix.likes = v; }, kin: v => { ID.fix.kin = v; }, move: v => { ID.fix.move = v; }, trade: v => { ID.fix.trade = v; }, blind: v => { ID.fix.blind = v; }, estate: v => { ID.fix.estate = v; }, travelFood: v => { ID.fix.travelFood = v; }, wageShare: v => { ID.fix.wageShare = v; }};
  set.market = v => { ID.market.on = v; }; // market (market.js): the end of this function makes goods follow it
  const sub = {credit: v => { ID.v9.credit.on = v; }, bidAdapt: v => { ID.v9.bidAdapt = v; }, adopt: v => { ID.v9.adoptMonthly = v; }, need: v => { ID.v9.needBid.on = v; }, feed: v => { ID.v9.feed.on = v; }, holds: v => { ID.v9.holdsCount = v; }, own: v => { ID.v9.ownFirst = v; }, diy: v => { ID.v9.diy = v; }, askFloor: v => { ID.v9.askFloor = v; }, payJobs: v => { ID.v9.payJobs = v; }, keepValue: v => { ID.v9.keepValue = v; }, garden: v => { ID.v9.garden = v; }, bake: v => { ID.v9.bake = v; }, help: v => { ID.v9.help = v; }, meals: v => { ID.v9.meals.on = v; }, reserve: v => { ID.market.reserveMonths = v * RESERVE_MONTHS; }, rates: v => { ID.v9.rates.on = v; }, stores: v => { ID.market.stores = v; }, paths: v => { ID.paths.on = v; }, walkCredit: v => { ID.paths.walkCredit = v; }, hire: v => { ID.hire.on = v; }, shop: v => { ID.v9.shop = v; }, order: v => { ID.v9.order = v; }, matBid: v => { ID.v9.matBid.on = v; }}; // market sub-switch (stores.js), paths (paths.js) and hire (hire.js): "all=0" turns them off, "all=1" does NOT turn them on (they are measured on their own)
  sub.cargoOnce = v => { ID.v9.cargoOnce.on = v; };
  sub.provisions = v => { ID.v9.provisions = v; }; // provisions (econ4): a trader packs the leg's meals from their household's store and eats them on the road; needs cargoOnce (else the store still holds a copy of the cargo, which would be eaten)
  sub.provisionsBuy = v => { ID.v9.provisionsBuy = v; }; // provisionsBuy (econ5): the household buys the leg's meals when its stores lack them
  sub.roundTrip = v => { ID.v9.roundTrip = v; }; // roundTrip (econ5): a trader packs the way back too
  sub.farmV2 = v => { ID.v9.farmV2 = v; }; // farmV2 (econ6): the farm rule of the near bodies, seed and own tools
  sub.farmToolSignal = v => { ID.v9.farmToolSignal = v; }; // farmToolSignal (econ6): a farmer's tool in use is the town's use of tools
  sub.farmOldRate = v => { ID.v9.farmOldRate = v; }; // farmOldRate (econ7): the old farm rate and no seed, own tool still a must
  sub.farmLand = v => { ID.v9.farmLand = v; }; // farmLand (econ7): yield by the game crop on the cells in reach
  sub.farmFlat = v => { ID.v9.farmFlat = v; }; // farmFlat (econ8): measured crop, no land cap, first-year share
  sub.farmKeep = v => { ID.v9.farmKeep = v; }; // farmKeep (econ8): the farmer keeps back the seed the crop did not return
  sub.farmKeepAll = v => { ID.v9.farmKeepAll = v; }; // farmKeepAll (econ8): keep back the whole next sowing
  sub.ownTool = v => { ID.v9.ownTool = v; }; // ownTool (econ8): a tool-less farmer makes his own rubble hoe
  sub.farmField = v => { ID.v9.farmField = v; }; // farmField (econ9): a farm is a household field of cells (fields.js)
  sub.scarceCap = v => { ID.v9.scarceCap = v; }; // scarceCap (econ9): scarcity price only on the unmet units
  sub.farmFieldD = v => { ID.v9.farmFieldD = v; }; // farmFieldD (econ9): the net field law, cap 90 cells
  sub.farmFieldC = v => { ID.v9.farmFieldC = v; }; // farmFieldC (econ9): cap 55 cells
  sub.farmFieldLow = v => { ID.v9.farmFieldLow = v; }; // farmFieldLow (econ9): the low reading of the farm3 books
  sub.leaveTakeBack = v => { ID.v9.leaveTakeBack = v; }; // leaveTakeBack (econ19): an unsold listing goes back to its owner when he leaves the trade
  sub.estateChain = v => { ID.v9.estateChain = v; }; // estateChain (econ9): heirless goods pass by the chain
  sub.kidsBuy = v => { ID.v9.kidsBuy = v; }; // kidsBuy (econ9): minors pay the household food order
  sub.orphanHome = v => { ID.v9.orphanHome = v; }; // orphanHome (econ9): minors with no adult at home are taken in
  sub.needFirst = v => { ID.v9.needFirst = v; }; // needFirst (econ9): coin for the more urgent needs is kept back from every other order
  sub.needInputsFree = v => { ID.v9.needInputsFree = v; }; // needInputsFree (econ9): needFirst exempts inputs
  sub.scribeReal = v => { ID.v9.scribeReal = v; }; // scribeReal (econ9, CM1): scribe interest without the 0.1 per adult floor
  sub.mendUpkeep = v => { ID.v9.mendUpkeep = v; }; // mendUpkeep (econ23, U1): no flat upkeep of plank, stone, tools and no comfort buys; a house hole is the household's to mend
  sub.payService = v => { ID.v9.payService = v; }; // payService (commons.js): the coded wage pledge of builders, guards, scribes
  sub.payProjects = v => { ID.v9.payProjects = v; }; // payProjects (commons.js projectOrders): the coded pledge for materials, works upkeep, fireworks
  sub.comfortBuy = v => { ID.v9.comfortBuy = v; }; // comfortBuy (economy.js): comfort buys stay on under mendUpkeep
  sub.lot =v => { ID.v9.lot = v; }; // lot (lot1): a stall deal is n whole units for k >= 1 whole copper (economy.js lotDeal)
  sub.roundDeal = v => { ID.v9.roundDeal = v; }; // roundDeal (econ20): a deal's total is rounded to whole coin, the remainder carried
  sub.partCoin = v => { ID.v9.partCoin = v; }; // partCoin (econ9): funded orders carry the part-coin; the bills audit runs daily
  sub.tabCredit = v => { ID.v9.tabCredit = v; }; // tabCredit (econ9): far credit by the near tab rule
  sub.giftPerPerson = v => { ID.v9.giftPerPerson = v; }; // giftPerPerson (econ13): the recipient test is any lack with a hungry member
  sub.giftToLack = v => { ID.v9.giftToLack = v; }; // giftToLack (econ13): kin give up to the lack from all above their own cover
  sub.giftFromLarder = v => { ID.v9.giftFromLarder = v; }; // giftFromLarder (econ13): a donor household gives from its whole larder
  sub.homeKeep = v => { ID.v9.homeKeep = v; }; // homeKeep (kernel28): a household keeps its house (sim.js keptHouses)
  sub.houseKeep = v => { ID.v9.houseKeep = v; }; // houseKeep (econ12): a minor whose parent is on the road stays with the adults of his house
  sub.roadCover = v => { ID.v9.roadCover = v; }; // roadCover (econ12): a traveller leaves the people at home their cover of coin and food for the days away
  sub.giftWheat = v => { ID.v9.giftWheat = v; }; // giftWheat (econ9): the feed rule gives wheat
  sub.workFood = v => { ID.v9.workFood = v; }; // workFood (econ9): work for grain
  sub.gossipDefault = v => { ID.v9.gossipDefault = v; }; // gossipDefault (econ9): defaults are told along ties
  sub.gossipAge = v => { ID.v9.gossipAge = v; }; // gossipAge (econ9): unpaid tabs age, no due day
  sub.gossipOwes = v => { ID.v9.gossipOwes = v; }; // gossipOwes (econ9): the tab a household has out is told along ties
  sub.noBlight = v => { ID.v9.noBlight = v; }; // noBlight (econ9): the blight hazard does nothing
  sub.farmRing2 = v => { ID.v9.farmRing2 = v; }; // farmRing2 (econ9): the ring2 table
  sub.farmRing = v => { ID.v9.farmRing = v; }; // farmRing (econ9): a field claims cells from the town ring pool and pays the walk
  sub.coinLand = v => { ID.v9.coinLand = v; }; // coinLand (econ21): lost coin lies on the ground of the town
  sub.noOutsidePurse = v => { ID.v9.noOutsidePurse = v; ID.v9.newcomerCoin = v ? 0 : START_COIN; }; // noOutsidePurse (econ21): newcomers arrive with no coin
  sub.farMintNear = v => { ID.v9.farMint = v ? 2 : 0; }; // farMintNear (econ21): farMint = 2, the near-matched strike (switch values are 0 or 1)
  sub.realPayOwn = v => { ID.v9.realPayOwn = v; }; // realPayOwn (econ33 A2, on top of realPay): own use valued at the last realized price when none in the window
  sub.askHelp = v => { ID.v9.askHelp = v; }; // askHelp (ask1, ask.js): households in lack ask; the coded feed share is off
  sub.realPay = v => { ID.v9.realPay = v; }; // realPay (econ28A): realized prices and matched books in every pay number (realpay.js)
  sub.farMint = v => { ID.v9.farMint = v; }; // farMint (econ9): miners strike ore into copper coin
  sub.listHeld = v => { ID.v9.listHeld = v; }; // listHeld (econ9): held goods beyond a year of need go on the stall (heldlist.js)
  sub.keepUnfilled = v => { ID.v9.keepUnfilled = v; }; // keepUnfilled (econ9): surplus worth the price up to yesterday's unfilled demand
  sub.makeToSales = v => { ID.v9.makeToSales = v; }; // makeToSales (econ17): bakers make to their sales (maketosales.js)
  sub.makeToDemand = v => { ID.v9.makeToDemand = v; }; // makeToDemand (maketodemand.js): makers make to their realized sales plus household use
  sub.makeToDemandDrew = v => { ID.v9.makeToDemandDrew = v; }; // makeToDemandDrew (maketodemand.js): a food maker learns his household's use from what it drew and lacked
  sub.makeToSalesAll = v => { ID.v9.makeToSalesAll = v; }; // makeToSalesAll (econ17): every daily maker except farmers and hunters makes to his sales
  sub.room = v => { ID.v9.room = v; }; // room (room1): a household makes and takes only what its near containers hold (room.js)
  sub.roomProbe = v => { ID.v9.roomProbe = v; }; // roomProbe (roomprobe.js): measures each household's goods against its room; changes nothing
  sub.lrDealsOnly = v => { ID.v9.lrDealsOnly = v; }; // lrDealsOnly (econ14): the long-run price belief learns from deals only (economy.js learnFromUnsold)
  sub.keepMarginal = v => { ID.v9.keepMarginal = v; }; // keepMarginal (econ9): kept units beyond the household need are worth the marginal sale price
  sub.bodyHunger = v => { ID.v9.bodyHunger = v; }; // bodyHunger (econ9): the body rule for hunger (bodyhunger.js)
  sub.settleRule = v => { ID.v9.settleRule = v; }; // settleRule (econ9): settling-in by pay cycle and pay spread
  sub.jobGap = v => { ID.v9.jobGap = v; }; // jobGap (econ25): no commit clock past the hurdle
  sub.bestRef = v => { ID.v9.bestRef = v; }; // bestRef (econ9): satisfaction against the best job they may take
  sub.unitsFix = v => { ID.v9.unitsFix = v; for (const k of Object.keys(UNITS_FIX)) MIND[k] = v ? UNITS_FIX[k] : UNITS_OLD[k]; }; // unitsFix (econ9): MIND values converted from real days to sim days
  sub.toolUses = v => { ID.v9.toolUses = v; }; // toolUses (econ9): a farmer hoe lasts TOOL_USES cells tilled
  sub.rubbleTools = v => { ID.v9.rubbleTools = v; JOB.smith.inputs = v ? {stone: 3, wood: 2} : {ore: 3, plank: 1}; }; // rubbleTools (econ8): the smith's recipe (the other value is goods_table.js rates.smith.inputs)
  sub.farmRF1 = v => { ID.v9.farmRF1 = v; Object.assign(FARM_V2, v ? rf1Farm(NEAR_RF1).farmV2 : FARM_V2_OLD); FARM_SEASON.splice(0, 4, ...(v ? rf1Farm(NEAR_RF1).season : FARM_SEASON_OLD)); }; // farmRF1 (econ10): the farm law from near facts (farmlaw.js)
  sub.openCover = v => { ID.v9.openCover = v; }; // openCover (econ10): the opening food is FOOD_COVER days of real meals
  sub.openPack = v => { ID.v9.openPack = v; }; // openPack (econ10): no opening food in the store, founders carry a year of bread
  sub.farmCells = v => { if (v > 0) FARM_V2.cellsInTime = v; ID.v9.farmCells = v; }; // farmCells (econ7): cells a farmer holds in time
  sub.toolNeed = v => { ID.v9.toolNeed = v; }; // toolNeed (econ7): a farmer buys their hoe whatever their greed
  sub.farmSeedFree = v => { ID.v9.farmSeedFree = v; }; // farmSeedFree (econ7): every cell has seed
  sub.vacancy = v => { ID.v9.vacancy = v; }; // vacancy (econ7): a posted, unfilled job is taken
  sub.scarcePay = v => { ID.v9.scarcePay = v; }; // scarcePay (econ7): a trade's pay counts the town's need for tools
  sub.farmNoTool = v => { ID.v9.farmNoTool = v; }; // farmNoTool (econ7): farming needs no tool
  sub.farmNoWear = v => { ID.v9.farmNoWear = v; }; // farmNoWear (econ7): a farmer's own tool never wears out
  sub.takeBack = v => { ID.v9.takeBack = v; }; // takeBack (econ6): a household takes its own listed wheat back before it bakes
  sub.tripMeals = v => { ID.v9.tripMeals = v; }; // tripMeals (econ5): the trip decision counts the trader's own meals
  sub.exactLoss = v => { ID.v9.exactLoss.on = v; };
  sub.travellerEats = v => { ID.v9.travellerEats.on = v; };
  sub.estateChest = v => { ID.v9.estateChest = v; }; // estates.js (own line: the line above is where every switch lands)
  sub.stallSync = v => { ID.v9.stallSync = v; }; // stallsync.js
  sub.lending = v => { ID.v9.lending = v; }; // custody.js
  sub.packs = v => { ID.v9.packs = v; }; // packs.js
  sub.ledger = v => { ID.v9.ledger.on = v; }; // ledger.js (kept on its own line: the line above is where every switch lands)
  Object.assign(sub, {floorSeen: v => { ID.v9.floorSeen = v; }, askFalls: v => { ID.v9.askFalls = v; },salvage: v => { ID.v9.salvage = v; }, walk: v => { ID.v9.walk = v; }, hand: v => { ID.hand.on = v; }, ceiling: v => { ID.v9.ceiling = v; }, roofFirst: v => { ID.v9.roofFirst = v; }, landFree: v => { ID.v9.landFree = v; }, gardenNeed: v => { ID.v9.gardenNeed = v; }, needValue: v => { ID.v9.needValue = v; }, bodyRates: v => { ID.v9.rates.on = v; ID.v9.rates.body = v; }, seedLabour: v => { const seeds = v ? labourSeeds(GOOD_ROWS, JOB_ROWS, COIN_PER_MEAL_0) : Object.fromEntries(GOOD_ROWS.map(r => [r.id, r.seed])); for (const id of GOODS) GOOD[id].seed = seeds[id]; }}); // seedLabour: first price beliefs from labour content (goods_table.js labourSeeds) instead of the hand-typed seeds; set before a world is created // econ2 switches (own line: the line above is where every switch lands)
  sub.hire1 = v => { ID.v9.hire1 = v; }; // hire1 (hire1.js)
  sub.farmSale2 = v => { ID.v9.farmSale2 = v; }; // farmSale2 (hire1.js saleYield; only with hire1 and farmSale on)
  sub.farmSale = v => { ID.v9.farmSale = v; }; // farmSale (hire1.js saleOffer; only with hire1 on)
  sub.wheatKiln = v => { ID.v9.wheatKiln = v; }; // wheatKiln (wheat1): wheat is meals only in a household that owns a kiln and bakes by the value test
  sub.homeBake = v => { ID.v9.homeBake = v; }; // homeBake (econ3): a household bakes its own bread from its own wheat
  sub.noSpoil = v => { ID.v9.noSpoil = v; }; // noSpoil (econ3, theory2 H1): the game has no food spoilage, so the sim's rot rates for grain, fish and bread are 0 (applied at the end of this function)
  sub.hunt = v => { if (v !== (HUNT_ON ? 1 : 0)) throw new Error("frontier v9: switch hunt is read when the sim loads: start with FRONTIER_V9_SWITCHES containing hunt=" + v); ID.v9.hunt = v; }; // hunt (huntjob1, hunt.js): the goods and jobs of hunters, fletchers, bowyers, gatherers and piemen exist only in a load made with hunt=1
  sub.kiln = v => { ID.v9.kiln = v; }; // kiln (econ3): wheat is not food; applied after the list below (the items base would reset it)
  sub.items = v => { ID.v9.items = v; if (v) applyItems(); }; // items base (econ2): one sim unit = one game item, see ITEMS_BASE in goods_table.js
  Object.assign(set, sub);
  set.curves = v => { ID.curves = v; }; // curves (curves.js): trait-driven decisions follow five-point probability curves measured on LLM villagers (see ID.curves)
  for (const part of spec.split(",").filter(Boolean)) {
    const [name, value] = part.split("="), v = +value;
    if (name === "all") Object.values(set).forEach(f => { if (v === 0 || !Object.values(sub).includes(f)) f(v); });
    else if (name === "hungerRate" && Number.isFinite(v) && v >= 0) ID.v9.hungerRate = v; // the one numeric switch: a multiplier, applied after the list
    else if (set[name] && (v === 0 || v === 1)) set[name](v);
    else throw new Error("frontier v9: bad switch " + JSON.stringify(part) + " (names " + Object.keys(set).join(", ") + ", all; values 0 or 1)");
  }
  if (ID.market.on) ID.goods.on = 1; // the market needs households that own goods
  if (ID.v9.noSpoil) for (const id of ["grain", "fish", "bread"]) GOOD[id].spoil = 0;
  if (ID.v9.provisionsBuy && !ID.v9.provisions) throw new Error("frontier v9: switch provisionsBuy needs provisions=1");
  if (ID.v9.roundTrip && !ID.v9.provisionsBuy) throw new Error("frontier v9: switch roundTrip needs provisionsBuy=1");
  if (ID.v9.realPayOwn && !ID.v9.realPay) throw new Error("frontier v9: switch realPayOwn needs realPay=1");
  if (ID.v9.keepUnfilled && !ID.v9.keepMarginal) throw new Error("frontier v9: switch keepUnfilled needs keepMarginal=1");
  if (ID.v9.askFalls && !ID.v9.makeToDemand) throw new Error("frontier v9: switch askFalls needs makeToDemand=1 (askfalls.js reads each maker's target stock from makeToDemand; without it every listed unit counts as surplus and the ask would fall to the evidence price on every unsold day, which is not the designed rule)");
  if (ID.v9.listHeld && !ID.market.on) throw new Error("frontier v9: switch listHeld needs market=1");
  if (ID.v9.farmToolSignal && !ID.v9.farmV2) throw new Error("frontier v9: switch farmToolSignal needs farmV2=1");
  if (ID.v9.farmOldRate && !ID.v9.farmV2) throw new Error("frontier v9: switch farmOldRate needs farmV2=1");
  if (ID.v9.farmLand && !ID.v9.farmV2) throw new Error("frontier v9: switch farmLand needs farmV2=1");
  if (ID.v9.farmFlat && !ID.v9.farmV2) throw new Error("frontier v9: switch farmFlat needs farmV2=1");
  if (ID.v9.farmKeep && !ID.v9.farmV2) throw new Error("frontier v9: switch farmKeep needs farmV2=1");
  if (ID.v9.farmKeepAll && !ID.v9.farmV2) throw new Error("frontier v9: switch farmKeepAll needs farmV2=1");
  if (ID.v9.ownTool && !ID.v9.farmV2) throw new Error("frontier v9: switch ownTool needs farmV2=1");
  if (ID.v9.farmField && !(ID.v9.farmV2 && ID.v9.farmFlat)) throw new Error("frontier v9: switch farmField needs farmV2=1 and farmFlat=1");
  if (ID.v9.scarceCap && !ID.v9.scarcePay) throw new Error("frontier v9: switch scarceCap needs scarcePay=1");
  if (ID.v9.farmRF1 && !(ID.v9.farmV2 && ID.v9.farmFlat)) throw new Error("frontier v9: switch farmRF1 needs farmV2=1 and farmFlat=1");
  if (ID.v9.openCover && ID.v9.openPack) throw new Error("frontier v9: switches openCover and openPack are two arms of the same thing: turn one off");
  if (ID.v9.farmRF1 && ID.v9.farmField) throw new Error("frontier v9: switch farmRF1 replaces farmField: turn farmField off");
  if (ID.v9.farmFieldD && !ID.v9.farmField) throw new Error("frontier v9: switch farmFieldD needs farmField=1");
  if (ID.v9.farmFieldC && !ID.v9.farmField) throw new Error("frontier v9: switch farmFieldC needs farmField=1");
  if (ID.v9.farmFieldLow && !ID.v9.farmField) throw new Error("frontier v9: switch farmFieldLow needs farmField=1");
  if (ID.v9.farmRing2 && !ID.v9.farmRing) throw new Error("frontier v9: switch farmRing2 needs farmRing=1");
  if (ID.v9.farmRing && !ID.v9.farmField) throw new Error("frontier v9: switch farmRing needs farmField=1");
  if (ID.v9.toolUses && !ID.v9.farmV2) throw new Error("frontier v9: switch toolUses needs farmV2=1");
  if (ID.v9.toolNeed && !ID.v9.farmV2) throw new Error("frontier v9: switch toolNeed needs farmV2=1");
  if (ID.v9.farmNoTool && !ID.v9.farmV2) throw new Error("frontier v9: switch farmNoTool needs farmV2=1");
  if (ID.v9.farmNoWear && !ID.v9.farmV2) throw new Error("frontier v9: switch farmNoWear needs farmV2=1");
  if (ID.v9.wheatKiln && !(ID.v9.homeBake && ID.v9.kiln)) throw new Error("frontier v9: switch wheatKiln needs homeBake=1 and kiln=1");
  if (ID.v9.takeBack && !ID.v9.homeBake) throw new Error("frontier v9: switch takeBack needs homeBake=1");
  if (ID.v9.workFood && !(ID.v9.feed.on && ID.v9.homeBake)) throw new Error("frontier v9: switch workFood needs feed=1 and homeBake=1");
  if (ID.v9.gossipDefault && !ID.v9.tabCredit) throw new Error("frontier v9: switch gossipDefault needs tabCredit=1");
  if (ID.v9.gossipAge && !ID.v9.gossipDefault) throw new Error("frontier v9: switch gossipAge needs gossipDefault=1");
  if (ID.v9.gossipOwes && !ID.v9.tabCredit) throw new Error("frontier v9: switch gossipOwes needs tabCredit=1");
  if (ID.v9.tripMeals && !ID.v9.roundTrip) throw new Error("frontier v9: switch tripMeals needs roundTrip=1 (and so provisionsBuy=1)");
  if (ID.v9.provisions && !ID.v9.cargoOnce.on) throw new Error("frontier v9: switch provisions needs cargoOnce=1 (without it the trader's store holds a copy of the cargo)");
  if (ID.v9.hungerRate > 0) applyHungerRate(ID.v9.hungerRate);
  if (ID.v9.kiln) { JOB.baker.base = DAY_SECONDS / KILN_SECONDS_PER_LOAF; GOOD.grain.food = 0; } // wheat is no food in the game (after the items base, which sets it to a third of a bread as a placeholder)
}
if (typeof process !== "undefined" && process.env && process.env.FRONTIER_V9_SWITCHES) applySwitches(process.env.FRONTIER_V9_SWITCHES);

/**
 * Command. Sets constants from a "group.name=value" list, for experiments (group: act, taste, goods); throws on an unknown group or name.
 * @example applyOverrides("taste.mixMax=0.25,taste.pull=0") // the curious take at most 0.75 of their meals from one kind, and taste no longer steers price
 */
export function applyOverrides(spec) {
  for (const part of spec.split(",").filter(Boolean)) {
    const [path, value] = part.split("="), [group, name] = path.split(".");
    if (!["act", "taste", "goods", "market", "hand"].includes(group) || !(name in ID[group]) || !Number.isFinite(+value)) throw new Error("frontier v9: bad override " + JSON.stringify(part));
    ID[group][name] = +value;
  }
}
if (typeof process !== "undefined" && process.env && process.env.FRONTIER_V9_SET) applyOverrides(process.env.FRONTIER_V9_SET);
