// Frontier v3 (copied from v2, then changed; report section 20) constants. Every number here is invented and NOT approved by the owner (report section 16).
// v2 design (report section 18), kept in v3: towns allocate labor from shortages; producers are paid on output by the town store;
// food is rationed from the store (money buys comforts, not survival); births follow smooth bed and food slack.

/** Goods are integer centi-units (Q per unit) so the goods ledger balances exactly. */
export const Q = 100;
export const DAYS_PER_YEAR = 12;
/** Season of a day of the year (4 seasons of 3 days). */
export const SEASON_DAYS = 3;

// ---- goods and jobs: the table lives in goods_table.js (v9: no base price per good; seed = a first belief, see there)
import {GOOD_ROWS, JOB_ROWS} from "./goods_table.js";
export const GOODS = GOOD_ROWS.map(r => r.id);
export const G = Object.fromEntries(GOODS.map((g, i) => [g, i]));
export const GOOD = Object.fromEntries(GOOD_ROWS.map(({id, ...rest}) => [id, rest]));
export const FOODS = [G.grain, G.fish, G.bread];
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
/** Farm output by season (spring, summer, autumn, winter); averages 1. */
export const FARM_SEASON = [1.0, 1.3, 1.2, 0.5];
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
/**
 * Coin a person keeps, and the share of coin above it a household spends each day at the town's market and inns (back to the treasury).
 * The town pays for public works out of what people spend, so this is what keeps money going round.
 */
export const COMFORT_BUFFER = 20, SPEND = 0.15;
/** Days of food in store at which births are no longer held back by food (half rate at half of it). */
export const BIRTH_FOOD_DAYS = 4;
/** Treasury per resident at which the town price level is 1 (level = 0.5 + T / (T + target), so 0.5..1.5). */
export const TREASURY_PER_HEAD = 40;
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
/** Share of the price gap the trader keeps as a fee (paid by the buying town). */
export const TRADER_CUT = 0.3;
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
export const COMFORT_SPEND = 0.1, HOUSEHOLD_GOODS = {tools: 0.25, plank: 0.35, paper: 0.2, fireworks: 0.2};
/** Share of its own want a supplier keeps when it carries a standing order (v3: half). */
export const ORDER_SELF_KEEP = 0.25;

// ---- v5 food works (report section 22.1)
/**
 * Food works a town builds in this order. yield: farm and fishing output factor (they multiply); spoil: food spoilage factor (they
 * multiply); cost in units, labor in builder-days, coin from the treasury (held by the project, paid to its builders when done),
 * pop: residents the town needs before it starts it; upkeep: units a day it uses as far as the store has them (wear and repairs: real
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
/** A town starts a works only while its treasury holds this many times the works' coin (it still has to pay its producers). */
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
  raid: 13, trip: 14, attend: 15, alloc: 16, found: 17, mind: 18, gossip: 19, activity: 20, weather: 21, taste: 22, curve: 23};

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
  pyrotechnist: {metal: 0.4, craft: 0.4, word: 0.2}, builder: {wood: 0.3, stone: 0.3, craft: 0.4}, trader: {trade: 0.7, word: 0.3}, guard: {fight: 1}};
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
export const OUTDOOR_JOBS = ["farmer", "fisher", "woodcutter", "quarrier", "builder", "guard"];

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
 * Market (market.js; stage (a) of the owner-approved market programme, 2026-12-29). A producer owns what they make and sells it on the town's stall; buyers pay the sellers.
 * askStep: how far the asking price of a good moves in a day (up when buyers asked for more than was sold, down when the store holds more than the town wants); askRevert: the
 * share of its distance from 1 that the asking price gives back each day. Both invented, NOT approved by owner. The switch is ID.market.on (below); on implies goods on.
 * Stage (b), levy (the treasury's only source of coin besides sales of town-owned goods): levyKeep: coin a person keeps for their own food, which a levy never takes (a household that cannot pay
 * from the coin above it owes the rest and repays it from later coin above it). Invented, NOT approved by owner, as is the whole levy rule (equal share per adult, raised when a project is decided
 * or when a day's wages exceed the treasury).
 */
ID.market = {on: 0, askStep: 0.02, askRevert: 0.05, levyKeep: 5};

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
export const RESERVE_MONTHS = 3; // what the reserve switch sets ID.market.reserveMonths to: a quarter of the year's meals held back (invented, not approved by owner)
export const BREAD_TASTE = 1.5; // a bread meal is worth this many plain meals to an eater (a baked meal; invented, not approved by owner)
ID.v9 = {
  // rates (rates.js): 0 = the sim reads its old constants (goods table `base`, TOOL_WEAR), bit-identical; 1 = it reads the physical rates file (match1's rates.json, else rates_standin.json)
  rates: {on: 0},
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
  // meals (meals.js): 1 = every person's day at the table is an event (item, count, seconds, source, bar before and after) and missed food is an event with its reason; 0 = no events, no bar (the sim itself is unchanged either way)
  meals: {on: 0},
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
// no founding endowment into a treasury: the founding coin (TREASURY_PER_HEAD per head) and the founding stock go to the founding households (endowFounders)

/**
 * Command. Sets switches from a "name=0,name=1" list (names: act, taste, goods, site, likes, kin, move, trade, blind, estate, travelFood, wageShare; "all=0" sets every one); throws on an unknown name.
 * @example applySwitches("act=0,taste=0") // the chooser and the food taste are off
 */
export function applySwitches(spec) {
  const set = {act: v => { ID.act.on = v; }, taste: v => { ID.taste.on = v; }, goods: v => { ID.goods.on = v; }, site: v => { ID.siteMin = v ? SITE_MIN : 0; }, likes: v => { ID.fix.likes = v; }, kin: v => { ID.fix.kin = v; }, move: v => { ID.fix.move = v; }, trade: v => { ID.fix.trade = v; }, blind: v => { ID.fix.blind = v; }, estate: v => { ID.fix.estate = v; }, travelFood: v => { ID.fix.travelFood = v; }, wageShare: v => { ID.fix.wageShare = v; }};
  set.market = v => { ID.market.on = v; }; // market (market.js): the end of this function makes goods follow it
  const sub = {credit: v => { ID.v9.credit.on = v; }, bidAdapt: v => { ID.v9.bidAdapt = v; }, adopt: v => { ID.v9.adoptMonthly = v; }, need: v => { ID.v9.needBid.on = v; }, feed: v => { ID.v9.feed.on = v; }, holds: v => { ID.v9.holdsCount = v; }, meals: v => { ID.v9.meals.on = v; }, reserve: v => { ID.market.reserveMonths = v * RESERVE_MONTHS; }, rates: v => { ID.v9.rates.on = v; }, stores: v => { ID.market.stores = v; }, paths: v => { ID.paths.on = v; }, walkCredit: v => { ID.paths.walkCredit = v; }, hire: v => { ID.hire.on = v; }}; // market sub-switch (stores.js), paths (paths.js) and hire (hire.js): "all=0" turns them off, "all=1" does NOT turn them on (they are measured on their own)
  Object.assign(set, sub);
  set.curves = v => { ID.curves = v; }; // curves (curves.js): trait-driven decisions follow five-point probability curves measured on LLM villagers (see ID.curves)
  for (const part of spec.split(",").filter(Boolean)) {
    const [name, value] = part.split("="), v = +value;
    if (name === "all") Object.values(set).forEach(f => { if (v === 0 || !Object.values(sub).includes(f)) f(v); });
    else if (set[name] && (v === 0 || v === 1)) set[name](v);
    else throw new Error("frontier v9: bad switch " + JSON.stringify(part) + " (names " + Object.keys(set).join(", ") + ", all; values 0 or 1)");
  }
  if (ID.market.on) ID.goods.on = 1; // the market needs households that own goods
}
if (typeof process !== "undefined" && process.env && process.env.FRONTIER_V9_SWITCHES) applySwitches(process.env.FRONTIER_V9_SWITCHES);

/**
 * Command. Sets constants from a "group.name=value" list, for experiments (group: act, taste, goods); throws on an unknown group or name.
 * @example applyOverrides("taste.mixMax=0.25,taste.pull=0") // the curious take at most 0.75 of their meals from one kind, and taste no longer steers price
 */
export function applyOverrides(spec) {
  for (const part of spec.split(",").filter(Boolean)) {
    const [path, value] = part.split("="), [group, name] = path.split(".");
    if (!["act", "taste", "goods", "market"].includes(group) || !(name in ID[group]) || !Number.isFinite(+value)) throw new Error("frontier v9: bad override " + JSON.stringify(part));
    ID[group][name] = +value;
  }
}
if (typeof process !== "undefined" && process.env && process.env.FRONTIER_V9_SET) applyOverrides(process.env.FRONTIER_V9_SET);
