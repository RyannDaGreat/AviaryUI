// Frontier v9 hunters, fletchers, bowyers, gatherers and pie bakers (huntjob1; switch `hunt`, default 0; NOT approved by the owner).
// The rows exist only when the world is loaded with FRONTIER_V9_SWITCHES containing hunt=1: the goods and jobs arrays are read once at import by many modules (ledger names, skills mix, eating),
// so they cannot grow later. With the switch off the arrays are exactly what they were, so every digest is unchanged.
// This file imports nothing: goods_table.js and data.js read it. Every number that is not a game fact is in HUNT below and is "invented, not approved" unless its comment says measured.
// The far deer law is theory14's bar HJ1 (spec.txt): one herd per town, found by chance, cleared by about one kill per hunter-day, ~2 births a year on a herd of two or more left alone; a grove hunted empty is recolonised by a pair after pairWaitYears (main's ruling).

/** Pure function. True when the switch list names name=1. @example switchedOn("a=0,hunt=1", "hunt") // true  @example switchedOn("hunt=0", "hunt") // false  @example switchedOn(undefined, "hunt") // false */
export const switchedOn = (spec, name) => (spec ?? "").split(",").includes(name + "=1");

/**
 * Query. Whether this load of the sim has the hunt rows, read once at import: in node the env list applySwitches reads (FRONTIER_V9_SWITCHES hunt=1); in the page the query ?hunt=1 (the sim cannot start without its rows, and the page's switches are set after import).
 * @example // node: FRONTIER_V9_SWITCHES=hunt=1 -> true; page: ".../?sim=v9&real=1&hunt=1" -> true
 */
export const HUNT_ON = switchedOn(typeof process !== "undefined" && process.env ? process.env.FRONTIER_V9_SWITCHES : "", "hunt")
  || (typeof location !== "undefined" && new URLSearchParams(location.search).get("hunt") === "1");

/**
 * Every number of the far hunt. fact = a game fact (file named); measured = a near measurement; otherwise invented, not approved by the owner. One far step is one near game day (a year is DAYS_PER_YEAR steps).
 * findPerHunterDay: chance a single hunter finds the herd in a step (NOT MEASURED, theory14's p1; the measured number is for a pair: BR3 hazard .058 per herd-day for 2 hunters, one build, 95% range .02-.13; .03 for one gives .059 for two).
 * startDeer: herd a wood starts with (theory14 HJ1; BR3 saw herds of 4-6). deerCap: most deer a herd grows to (STAND-IN: the near ANIMAL_CAP.deer 8, a flagged no-Nintendo number until DK1 measures what a wood feeds).
 * birthsPerYear: births a herd left alone has a year (theory14 HJ1, from the near fawn count: the herd grew 4 to 6). Births need `breeders` deer (fact: farm/deer.js, a doe and a stag breed; one deer alone has none).
 * pairWaitYears: years a grove stands empty before a pair (`breeders` deer) walks in from the wild (STAND-IN, main's ruling, not approved by the owner: no measurement; 10 years is about three times the 3 years a pair takes to grow to the cap at birthsPerYear, so a herd hunted out costs its hunters their living for a long stretch and does not come back at once).
 * chopPerDeer, hidePerDeer: mean drop of one deer (fact: animals.js deer drops hide 1-2, chop 1-2, chance 1).
 * arrowsPerDeer: arrows used up per deer killed (NOT MEASURED, invented: some of those loosed are found again; hunt8 will measure after the stalk lands). bowShots: shots a bow lasts (fact: weapons/bows.js BOW_WEAR 500).
 * arrowsPerCraft: arrows one craft gives (fact: weapons/bows.js 8 per 2 stick + 1 iron_ingot + 1 fiber). craftsPerDay: crafts a worker finishes in a day (NOT MEASURED, invented: the bench time of a craft is seconds (actor.js CRAFT_SECONDS 4) but fetching from the crate, walking and selling fill the day; the pure craft-time rate made one bowyer out of 180 bows a day).
 * sticksPerPlank: 2 sticks make 1 plank (the items-base note in goods_table.js). fiberPerDay: fiber cut by hand per gatherer-day (NOT MEASURED: invented, asked of hunt8).
 * pieWheat, pieChop: wheat and chop of one meat pie (fact: shops/items.js meat_pie = 2 wheat + 1 chop at a kiln). pieFood: meals per pie (meat_pie hunger 8 = a bread: the same 2.5 as the bread row; the items base sets both to 1).
 * seed: first price beliefs, coin per unit (invented). useFloor (least use per resident a stock target is computed from) is invented: with 0 (makers only for demand SEEN) nothing started in 4 seeds x 120 days, 0 kills (measured, huntjob1).
 */
export const HUNT = {
  findPerHunterDay: 0.03, startDeer: 4, deerCap: 8, birthsPerYear: 2, breeders: 2, pairWaitYears: 10,
  chopPerDeer: 1.5, hidePerDeer: 1.5, arrowsPerDeer: 2, bowShots: 500,
  arrowsPerCraft: 8, craftsPerDay: 8, sticksPerPlank: 2, fiberPerDay: 20,
  pieWheat: 2, pieChop: 1, pieFood: 2.5,
  seed: {chop: 5, hide: 4, arrow: 1.5, bow: 16, fiber: 1, meat_pie: 9},
};

const H = HUNT;
const sticks = n => n / H.sticksPerPlank; // planks that make n sticks

/** Goods the hunt adds, appended after the old goods (same row shape as GOOD_ROWS). */
export const HUNT_GOOD_ROWS = [
  {id: "chop",     item: "chop",        seed: H.seed.chop,     food: 0, spoil: 0.04,  cover: 6, useFloor: 0.02},
  {id: "hide",     item: "hide",        seed: H.seed.hide,     food: 0, spoil: 0,     cover: 8, useFloor: 0.01},
  {id: "arrow",    item: "rnd_arrow",   seed: H.seed.arrow,    food: 0, spoil: 0,     cover: 8, useFloor: 0.02},
  {id: "bow",      item: "hunting_bow", seed: H.seed.bow,      food: 0, spoil: 0,     cover: 8, useFloor: 0.002},
  {id: "fiber",    item: "fiber",       seed: H.seed.fiber,    food: 0, spoil: 0,     cover: 8, useFloor: 0.02},
  {id: "meat_pie", item: "meat_pie",    seed: H.seed.meat_pie, food: H.pieFood, spoil: 0.03, cover: 4, useFloor: 0.05},
];

/** Ids of the goods the hunt adds (nobody starts with any of them). @example HUNT_GOOD_IDS.has("chop") // true  @example HUNT_GOOD_IDS.has("grain") // false */
export const HUNT_GOOD_IDS = new Set(HUNT_GOOD_ROWS.map(r => r.id));

/**
 * Jobs the hunt adds (same row shape as JOB_ROWS). Rates are items per worker-day at skill 1: the arrow and bow makers by the actor's craft time (one craft of 8 arrows, one bow), the pieman like the kiln baker (one pie per craft).
 * hunter: chop from the herd (econ.js output reads the herd; inputs are the arrows loosed and the share of a bow worn by them), `by` = the second good a kill gives (hide per chop).
 * Arrow recipe per arrow: 1/8 of (2 sticks, 1 iron_ingot, 1 fiber); iron_ingot is stood in for by ore (as the smith's pickaxe does: coal not modelled). Bow: 3 sticks, 3 fiber, 1 plank.
 */
export const HUNT_JOB_ROWS = {
  hunter:    {out: "chop", inputs: {arrow: H.arrowsPerDeer / H.chopPerDeer, bow: H.arrowsPerDeer / H.chopPerDeer / H.bowShots}, site: "forest", base: 1, tools: false, herd: true, exact: true, by: {good: "hide", per: H.hidePerDeer / H.chopPerDeer}},
  fletcher:  {out: "arrow", inputs: {plank: sticks(2) / H.arrowsPerCraft, ore: 1 / H.arrowsPerCraft, fiber: 1 / H.arrowsPerCraft}, site: null, base: H.arrowsPerCraft * H.craftsPerDay, tools: false, exact: true},
  bowyer:    {out: "bow", inputs: {plank: sticks(3) + 1, fiber: 3}, site: null, base: H.craftsPerDay, tools: false, exact: true},
  gatherer:  {out: "fiber", inputs: {}, site: null, base: H.fiberPerDay, tools: false, exact: true},
  pieman:    {out: "meat_pie", inputs: {grain: H.pieWheat, chop: H.pieChop}, site: null, base: H.craftsPerDay, tools: false, exact: true},
};

/** Skill mix of the new jobs (invented). */
export const HUNT_JOB_MIX = {hunter: {fight: 0.5, wood: 0.5}, fletcher: {wood: 0.5, craft: 0.5}, bowyer: {wood: 0.5, craft: 0.5}, gatherer: {grain: 0.5, wood: 0.5}, pieman: {grain: 0.6, craft: 0.4}};

/**
 * Pure function. Chance a herd is found in a step by n hunters: 1 - (1 - p1)^n.
 * @example findChance(2) // 0.0591
 * @example findChance(0) // 0
 */
export const findChance = n => 1 - (1 - H.findPerHunterDay) ** n;

/**
 * Pure function. One step of a town's herd. A herd is found with chance findChance(hunters) (uFind below it); once found, hunters kill one deer each a step until it is gone (found resets when the last deer dies);
 * on a step with no kill a herd of `breeders` or more below the cap has a birth with chance birthsPerYear / daysPerYear (uBirth below it): one deer alone has none. A grove (away is a number) that stands empty for pairWaitYears
 * gets a pair (`breeders` deer) from the wild, booked as born (away counts the steps it has stood empty; null = a town with no wood, which never gets deer). Nothing stops hunters from hunting a herd out.
 * @param {{n: number, found: boolean, away: number|null}} herd @param {number} hunters hunters at work (effective, 1 = one full-time hunter) @param {number} uFind uniform [0,1) @param {number} uBirth uniform [0,1) @param {number} daysPerYear
 * @returns {{n: number, found: boolean, kills: number, born: number, away: number|null}}
 * @example huntStep({n: 4, found: false, away: 0}, 2, 0.01, 0.9, 12) // {n: 2, found: true, kills: 2, born: 0, away: 0}
 * @example huntStep({n: 4, found: false, away: 0}, 2, 0.5, 0.9, 12) // {n: 4, found: false, kills: 0, born: 0, away: 0}
 * @example huntStep({n: 1, found: true, away: 0}, 3, 0.9, 0.9, 12) // {n: 0, found: false, kills: 1, born: 0, away: 1}
 * @example huntStep({n: 1, found: false, away: 0}, 0, 0, 0, 12) // {n: 1, found: false, kills: 0, born: 0, away: 0} (one deer alone has no birth)
 * @example huntStep({n: 0, found: false, away: 5}, 3, 0, 0, 12) // {n: 0, found: false, kills: 0, born: 0, away: 6}
 * @example huntStep({n: 0, found: false, away: 119}, 0, 0, 0, 12) // {n: 2, found: false, kills: 0, born: 2, away: 0} (a pair walks in after 10 years)
 * @example huntStep({n: 0, found: false, away: null}, 0, 0, 0, 12) // {n: 0, found: false, kills: 0, born: 0, away: null} (no wood: no deer)
 * @example huntStep({n: 4, found: false, away: 0}, 0, 0, 0.1, 12) // {n: 5, found: false, kills: 0, born: 1, away: 0}
 */
export function huntStep(herd, hunters, uFind, uBirth, daysPerYear) {
  let {n, found, away} = herd, kills = 0, born = 0;
  if (hunters > 0 && n > 0) {
    if (!found && uFind < findChance(hunters)) found = true;
    if (found) { kills = Math.min(n, Math.round(hunters)); n -= kills; }
  }
  if (n === 0) found = false;
  if (n >= H.breeders && kills === 0 && n < H.deerCap && uBirth < H.birthsPerYear / daysPerYear) born = 1;
  if (away !== null) away = n === 0 ? away + 1 : 0;
  if (away !== null && away >= H.pairWaitYears * daysPerYear) { born = H.breeders; away = 0; }
  return {n: n + born, found, kills, born, away};
}

/**
 * Pure function. Chop a herd can give in a step to L hunters, found or not (what the job board plans staff with: a hunter beyond the deer adds nothing, so a herd of 4 never asks for 5 hunters; finding the herd is a delay the hunters' pay shows, not a capacity).
 * @example expectedChop({n: 4}, 2) // 3
 * @example expectedChop({n: 4}, 9) // 6
 * @example expectedChop({n: 0}, 2) // 0
 */
export const expectedChop = (herd, L) => H.chopPerDeer * Math.min(herd.n, Math.round(L));

/** Pure function. Chop (units) the kills give. @example chopOfKills(2) // 3 */
export const chopOfKills = kills => kills * H.chopPerDeer;
