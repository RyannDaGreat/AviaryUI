// Frontier v8 paths (switch ID.paths.on, off by default; every number is in ID.paths or PATH_SPEED / GRASS_SPEED in data.js: invented, NOT approved by owner).
// The owner's idea: "what's the reason that they build paths? Paths maybe help them walk faster... and then maybe they know... a how many times traversed stat per NPC... and they pay the path maker to make a path there."
// The sim has no cells of its own. The WORLD layer (the 3D town) tells it once a month where people walked: sim.command({kind: "walked", town, crossings: [[x, z, count, person?, leg?], ...]}) (block coordinates; count = crossings of that cell
// this month; person = who crossed (optional, a person id); leg = where the trip went from home, "workplace" or "venue" (optional)). A crossing without a person is shared equally among the town's adults.
// The sim keeps per cell a running total (n), a monthly crossing rate (an exponential average, ID.paths.ema) and the rate of each named person. Walking over a made path is faster (PATH_SPEED against GRASS_SPEED), so a
// crossing saves time; a person's time is worth their own pay an hour; once a month a household (or the households that cross a cell together) pays the town's builders, and the town's store for the stone, to make a path
// on the cells where the time saved over ID.paths.horizonYears is worth more than the price. Nobody walks a cell, no path. The builders' labour is paid but not taken from their project work (it is a few hours a month).
// Off worlds have none of these fields (their digest and snapshot are the old ones).
import {ID, G, J, Q, DAYS_PER_YEAR, ADULT_AGE, PATH_SPEED, GRASS_SPEED} from "./data.js";
import {ageOf} from "./world.js";
import {householdsOf, takeCommon, log, nameOf, SERVICE_WAGE} from "./sim.js";

/** Rounding slack for fractional coin and centi-units (far below one of either). */
const ROUNDING = 1e-9;

/** Pure function. Whether the paths switch is on. @example pathsOn() // false (default) */
export const pathsOn = () => ID.paths.on === 1;

/** Pure function. The key of a cell. @example cellKey(3, -4) // "3,-4" */
export const cellKey = (x, z) => x + "," + z;

/**
 * Pure function. Hours a person saves by one crossing of a cell that is a path: the hours it takes over grass minus the hours over the path.
 * @example hoursSaved() // 0.000125 (a block takes 1/4000 hour over grass, half of that over a path)
 */
export const hoursSaved = () => (1 / ID.paths.blocksPerHour) * (1 / GRASS_SPEED - 1 / PATH_SPEED);

/**
 * Pure function. The coin a person's pay says an hour of their time is worth: their pay a work month over the hours of a work month (0 for someone with no pay yet).
 * @example wagePerHour({workDays: 10, earned: 60}) // 0.0375 (6 coin a month over 160 hours)
 * @example wagePerHour({workDays: 0, earned: 0}) // 0
 */
export const wagePerHour = n => (n.workDays > 0 ? n.earned / n.workDays / ID.paths.workHoursPerMonth : 0);

/**
 * Pure function. What one cell of path costs at the town's prices: stone (units) and its coin, builder hours and their coin (the builders' monthly service wage over a work month's hours).
 * @example cellPrice(3, 5.4) // {stone: 0.05, stoneCoin: 0.15, hours: 0.25, labourCoin: 0.0084375, coin: 0.1584375}
 */
export function cellPrice(stonePrice, serviceWage) {
  const {stonePerCell: stone, laborHoursPerCell: hours, workHoursPerMonth} = ID.paths, stoneCoin = stone * stonePrice, labourCoin = hours * serviceWage / workHoursPerMonth;
  return {stone, stoneCoin, hours, labourCoin, coin: stoneCoin + labourCoin};
}

/** Command (throws). Reports a bad crossing row with its text. @example badRow("a crossing needs a count of 0 or more", [3, 4, -1]) // throws "frontier v8 paths: a crossing needs a count of 0 or more: [3,4,-1]" */
function badRow(what, row) { throw new Error("frontier v8 paths: " + what + ": " + JSON.stringify(row)); }

/**
 * Pure function. Checks the rows of a "walked" command and returns them as {x, z, count, person, leg} (person and leg null when missing). Throws on a row that is not [x, z, count, person?, leg?] with whole x and z, a
 * count of 0 or more, a person that is a whole number of 0 or more, and a leg that is text.
 * @example parseRows([[3, 4, 12], [3, 5, 2, 7, "workplace"]]) // [{x: 3, z: 4, count: 12, person: null, leg: null}, {x: 3, z: 5, count: 2, person: 7, leg: "workplace"}]
 * @example parseRows([[3, 4, -1]]) // throws "frontier v8 paths: a crossing needs a count of 0 or more: [3,4,-1]"
 */
export function parseRows(rows) {
  if (!Array.isArray(rows)) throw new Error("frontier v8 paths: crossings must be a list of [x, z, count] rows, got " + JSON.stringify(rows));
  const out = new Array(rows.length);
  for (let i = 0; i < rows.length; i++) { // plain indexing, no destructuring and no text of the row unless it is bad: a month has about 10^4 rows a town
    const row = Array.isArray(rows[i]) ? rows[i] : [], x = row[0], z = row[1], count = row[2], person = row[3] === undefined ? null : row[3], leg = row[4] === undefined ? null : row[4];
    if (!Number.isInteger(x) || !Number.isInteger(z)) badRow("a crossing needs whole block coordinates x and z", rows[i]);
    if (!Number.isFinite(count) || count < 0) badRow("a crossing needs a count of 0 or more", rows[i]);
    if (person !== null && !(Number.isInteger(person) && person >= 0)) badRow("the person of a crossing is a person id (a whole number of 0 or more)", rows[i]);
    if (leg !== null && typeof leg !== "string") badRow("the leg of a crossing is text such as \"workplace\"", rows[i]);
    out[i] = {x, z, count, person, leg};
  }
  return out;
}

/** Command. The town's walk book: cells by key ({x, z, n: running total, rate: crossings a month, by: {person: [rate, leg]}, since: day its path was made, if it was}), counters of what was bought (labourCarry: the fraction of a coin of labour not yet paid). Made on first use. */
function bookOf(t) { return t.walk || (t.walk = {cells: {}, bought: {deals: 0, cells: 0, coin: 0, stone: 0, labourCarry: 0}}); }

/**
 * Command (mutates t.walk). The month's crossings of a town: every cell adds its count to its running total and moves its monthly rate (and the rate of each person who crossed it) toward this month's count; a cell
 * or person not crossed this month moves toward 0. A cell seen for the first time takes the count as its rate. Rows are checked first (parseRows): a bad row throws and changes nothing.
 * @example recordWalk(t, parseRows([[1, 1, 40, 5, "workplace"]])); t.walk.cells["1,1"].n // 40 (rate 40; after a month with no crossings its rate is 32)
 */
export function recordWalk(t, rows) {
  const ema = ID.paths.ema, forget = ID.paths.forget, book = bookOf(t), byX = new Map(), month = []; // byX: x -> z -> the month's entry of that cell (a number key, no string made per row); month: the entries in the order cells were first seen
  for (const {x, z, count, person, leg} of rows) {
    let column = byX.get(x), m;
    if (!column) byX.set(x, column = new Map());
    if (!(m = column.get(z))) { column.set(z, m = {x, z, count: 0, by: null}); month.push(m); }
    m.count += count;
    if (person !== null) {
      if (!m.by) m.by = new Map();
      let b = m.by.get(person);
      if (!b) m.by.set(person, b = {count: 0, leg, done: false});
      b.count += count; if (leg !== null) b.leg = leg;
    }
  }
  const settle = (cell, m, fresh) => { // this month's count into one cell: its total, its rate and each named person's rate; a person not crossing it this month moves toward 0
    const count = m ? m.count : 0, crossed = m && m.by, people = peopleOf(cell);
    cell.n += count; cell.rate = fresh ? count : cell.rate + ema * (count - cell.rate);
    for (const [person, mine] of people) { // one pass: a person who crossed moves toward the count, the others toward 0 (the same sum for each as before, whatever the order)
      const b = crossed && crossed.get(person);
      if (b && mine[0] >= forget) { mine[0] += ema * (b.count - mine[0]); if (b.leg !== null) mine[1] = b.leg; b.done = true; continue; }
      if (!b) mine[0] -= ema * mine[0];
      if (mine[0] < forget) { people.delete(person); delete cell.by[person]; } // forgotten: bounds the book (a person who stopped crossing 40 a month falls under forget in about 47 months); a crosser forgotten before they crossed starts again below
    }
    if (crossed) for (const [person, b] of crossed) if (!b.done) { const mine = [fresh ? b.count : ema * b.count, b.leg]; cell.by[person] = mine; people.set(person, mine); }
  };
  for (const key in book.cells) { const cell = book.cells[key]; settle(cell, byX.get(cell.x)?.get(cell.z), false); }
  for (const m of month) {
    const key = cellKey(m.x, m.z);
    if (!book.cells[key]) settle(book.cells[key] = {x: m.x, z: m.z, n: 0, rate: 0, by: {}}, m, true);
  }
}

/** Cache of each cell's people as a Map (person id as a number -> its [rate, leg] array, the same array the cell's `by` holds): for-in over `by` makes a string of every id and is the slow part of a month's book-keeping. Not saved; rebuilt from `by` after a load. */
const PEOPLE_INDEX = new WeakMap();

/**
 * Query (fills a cache). The people of a cell as a Map(person id -> [rate, leg]) over the arrays of cell.by (kept in step by recordWalk, the only writer; made from cell.by the first time).
 * @example peopleOf({by: {5: [4, "workplace"]}}).get(5) // [4, "workplace"]
 */
function peopleOf(cell) {
  let people = PEOPLE_INDEX.get(cell);
  if (!people) PEOPLE_INDEX.set(cell, people = new Map(Object.entries(cell.by).map(([person, mine]) => [+person, mine])));
  return people;
}

/** Seconds in an hour (a unit, not a choice). */
const SECONDS_PER_HOUR = 3600;

/** Pure function. Whether walking time costs work (paths on and the walkCredit sub-switch on). @example walkCreditOn() // false (default) */
export const walkCreditOn = () => pathsOn() && ID.paths.walkCredit === 1;

/**
 * Pure function. Checks the `persons` of a "walked" command, {person id: {blocks, seconds}} (blocks and seconds each person walked that month on their regular trips), and returns them as [{id, blocks, seconds}] in id order.
 * Throws on anything that is not such a map: a key that is not a whole person id of 0 or more, or a blocks or seconds that is not a number of 0 or more.
 * @example parsePersons({7: {blocks: 2600, seconds: 2340}}) // [{id: 7, blocks: 2600, seconds: 2340}]
 * @example parsePersons({"-1": {blocks: 1, seconds: 1}}) // throws "frontier v8 paths: a walked person must be a person id (a whole number of 0 or more): \"-1\""
 * @example parsePersons({7: {blocks: 5, seconds: -2}}) // throws "frontier v8 paths: the walked seconds of person 7 must be a number of 0 or more: -2"
 */
export function parsePersons(persons) {
  if (persons === null || typeof persons !== "object" || Array.isArray(persons)) throw new Error("frontier v8 paths: persons must be a map {person id: {blocks, seconds}}, got " + JSON.stringify(persons));
  return Object.entries(persons).map(([key, row]) => {
    const id = Number(key);
    if (!Number.isInteger(id) || id < 0 || String(id) !== key) throw new Error("frontier v8 paths: a walked person must be a person id (a whole number of 0 or more): " + JSON.stringify(key));
    for (const field of ["blocks", "seconds"]) {
      const v = row ? row[field] : undefined;
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new Error("frontier v8 paths: the walked " + field + " of person " + id + " must be a number of 0 or more: " + JSON.stringify(v));
    }
    return {id, blocks: row.blocks, seconds: row.seconds};
  }).sort((a, b) => a.id - b.id);
}

/**
 * Pure function. The share of a person's work month that is left when they walk `seconds` in it: (hours of a work month - hours walked) / hours of a work month, never below 0 (a person cannot work less than no time).
 * @example workShareAfterWalking(0) // 1
 * @example workShareAfterWalking(8 * 3600) // 0.95 (8 hours of 160 walked)
 * @example workShareAfterWalking(1e9) // 0
 */
export const workShareAfterWalking = seconds => Math.max(0, 1 - seconds / SECONDS_PER_HOUR / ID.paths.workHoursPerMonth);

/**
 * Command (mutates the town's walk book; throws, changing nothing, when a person is not a living resident of the town). Keeps the month's walking times of the people the world named: t.walk.times = {person id: {blocks, seconds}}, replacing last month's.
 * applyWalkCredit takes them at the start of the next month's work.
 * @param {object} w the world @param {object} t the town @param {{id, blocks, seconds}[]} persons parsePersons
 */
export function recordTimes(w, t, persons) {
  for (const {id} of persons) {
    const n = w.npcs[id];
    if (!n || !n.alive || n.town !== t.id) throw new Error("frontier v8 paths: person " + id + " did not walk in " + t.name + ": " + (n ? (n.alive ? "lives in town " + n.town : "is dead") : "there is no such person"));
  }
  bookOf(t).times = Object.fromEntries(persons.map(({id, blocks, seconds}) => [id, {blocks, seconds}]));
}

/**
 * Command (mutates timeShare of people). Sets how much of their work month each of `people` can work this month: what the month's walking time (recordTimes) leaves of it (workShareAfterWalking), on top of the share the activity chooser gave them
 * (timeShare). Output and pay follow timeShare, so a long walk costs output and a path gives time back. Someone the world did not name this month works their own share again. The walking times are used up (one month's walk costs one month's work), and
 * the hours lost are kept in the book (t.walk.lost: {hours, months}). A person's own share before the walk is kept in walkBase beside walkK (the walk's share): a timeShare that is not walkBase x walkK was chosen anew by the chooser and is the new base.
 * @param {object} w the world @param {object} t the town @param {object[]} people the town's residents today
 */
export function applyWalkCredit(w, t, people) {
  const book = t.walk, times = book && book.times;
  for (const n of people) {
    const mine = times && times[n.id];
    if (!mine && n.walkK === undefined) continue; // never walked a time, nothing to set or to undo
    const k = mine ? workShareAfterWalking(mine.seconds) : 1, base = n.walkK !== undefined && n.timeShare === n.walkBase * n.walkK ? n.walkBase : n.timeShare;
    if (k === 1) { n.timeShare = base; delete n.walkK; delete n.walkBase; } else { n.walkBase = base; n.walkK = k; n.timeShare = base * k; }
    if (mine) { const lost = book.lost || (book.lost = {hours: 0, months: 0}); lost.hours += (1 - k) * ID.paths.workHoursPerMonth; lost.months++; }
  }
  if (times) book.times = {};
}

/**
 * Pure function. Each person's rate on a cell as {person id: crossings a month}: the named ones, plus what no row named (the cell's rate beyond the named) shared equally among `adults`.
 * @example ratesOf({rate: 10, by: {5: [4, "workplace"]}}, [{id: 5}, {id: 6}]) // {5: 7, 6: 3}
 */
export function ratesOf(cell, adults) {
  const out = {};
  let named = 0;
  for (const [person, [rate]] of Object.entries(cell.by)) { out[person] = rate; named += rate; }
  const rest = Math.max(0, cell.rate - named);
  if (rest > 0 && adults.length) for (const n of adults) out[n.id] = (out[n.id] || 0) + rest / adults.length;
  return out;
}

/**
 * Pure function. Splits `total` whole coin in proportion to `quotas` (largest remainder: the biggest fractions get the odd coin, ties to the first), then caps each part at `caps` and hands what a cap cut off to the others
 * with room, biggest quota first. Throws when the caps hold less than the total.
 * @example splitCoin(1, [0.5, 0.3, 0.2], [10, 10, 10]) // [1, 0, 0] (one coin goes to the biggest share, not one each)
 * @example splitCoin(10, [5, 3, 2], [10, 10, 10]) // [5, 3, 2]
 * @example splitCoin(10, [9, 1], [4, 10]) // [4, 6] (the first can pay only 4; the other pays the rest)
 */
export function splitCoin(total, quotas, caps) {
  const sum = quotas.reduce((s, q) => s + q, 0), exact = quotas.map(q => (sum > 0 ? q / sum : 0) * total), pay = exact.map(Math.floor);
  const byFraction = exact.map((e, i) => i).sort((a, b) => exact[b] - Math.floor(exact[b]) - (exact[a] - Math.floor(exact[a])) || a - b);
  for (let k = total - pay.reduce((s, p) => s + p, 0), i = 0; k > 0; k--, i++) pay[byFraction[i]]++;
  let excess = 0;
  pay.forEach((p, i) => { if (p > caps[i]) { excess += p - caps[i]; pay[i] = caps[i]; } });
  for (const i of quotas.map((q, k) => k).sort((a, b) => quotas[b] - quotas[a] || a - b)) { const give = Math.min(excess, caps[i] - pay[i]); pay[i] += give; excess -= give; }
  if (excess > 0) throw new Error("frontier v8 paths: " + total + " coin cannot be split among caps " + JSON.stringify(caps));
  return pay;
}

/**
 * Query (reads the world). What a household and its walkers get from a path on a cell: for each household (a list of people) the coin its members' saved time is worth over ID.paths.horizonYears.
 * Returns [{household, value}] with value > 0, in household order, and the hours saved a month.
 */
function valueOnCell(w, t, cell, adults, headOfMap) {
  const per = new Map(), months = ID.paths.horizonYears * DAYS_PER_YEAR, hours = hoursSaved();
  let saved = 0;
  for (const [person, rate] of Object.entries(ratesOf(cell, adults))) {
    const n = w.npcs[person], f = n && n.alive && n.town === t.id ? headOfMap().get(n.id) : null;
    if (!f || rate <= 0) continue;
    saved += rate * hours;
    per.set(f, (per.get(f) || 0) + rate * hours * wagePerHour(n) * months);
  }
  return {households: [...per].filter(([, v]) => v > 0).map(([household, value]) => ({household, value})), saved};
}

/**
 * Query (reads the world; changes nothing). The path the town's households would buy this month, or null: cells that have no path yet and whose value to the households that cross them over the horizon beats their price,
 * best first, as many as the town's spare stone makes, as many as every household that would pay can afford (a household pays each cell its price in proportion to the value the cell has for it). null when there is
 * no builder in town (nobody to make it). Returns {cells: [cell], pay: Map(household -> coin, whole coin, rounded up), value, hoursSaved, price: {stone, stoneCoin, labourCoin, coin}}.
 * @param {object} w the world @param {object} t the town @param {object[]} people the town's people today
 */
export function planPaths(w, t, people) {
  const book = t.walk, builders = people.filter(n => n.job === J.builder && n.away < 0 && ageOf(w, n) >= ADULT_AGE);
  if (!book || !builders.length) return null;
  const adults = people.filter(n => n.away < 0 && ageOf(w, n) >= ADULT_AGE), headOf = new Map();
  const headOfMap = () => { if (!headOf.size) for (const f of householdsOf(w, people)) for (const n of f) headOf.set(n.id, f); return headOf; }; // the households are worked out when a cell is worth a look (most months none is)
  const unit = cellPrice(t.price[G.stone], t.wageEma * SERVICE_WAGE * t.level), options = [], wageMax = Math.max(0, ...adults.map(wagePerHour)), dearest = hoursSaved() * wageMax * ID.paths.horizonYears * DAYS_PER_YEAR; // dearest: the most a crossing a month can be worth to anyone in town
  for (const cell of Object.values(book.cells)) {
    if (cell.since !== undefined || cell.rate <= 0 || cell.rate * dearest <= unit.coin) continue; // no path yet, and walked enough that even the best paid walker could make it worth the price
    const {households: who, saved} = valueOnCell(w, t, cell, adults, headOfMap), value = who.reduce((s, h) => s + h.value, 0);
    if (value > unit.coin) options.push({cell, who, value, saved});
  }
  options.sort((a, b) => b.value - a.value || a.cell.x - b.cell.x || a.cell.z - b.cell.z); // best first, ties by place
  const stoneProjects = t.projects.reduce((s, p) => s + (p.need.stone || 0), 0), spare = Math.max(0, t.stock[G.stone] - stoneProjects);
  const spent = new Map(), chosen = [];
  let stoneQ = 0;
  for (const o of options) {
    if ((stoneQ + unit.stone) * Q > spare) break;
    const next = o.who.map(({household, value}) => [household, (spent.get(household) || 0) + unit.coin * value / o.value]);
    if (next.some(([h, c]) => c > h.reduce((s, n) => s + n.coin, 0))) continue; // a household that would pay this cell cannot afford it: the cell waits
    for (const [h, c] of next) spent.set(h, c);
    chosen.push(o); stoneQ += unit.stone;
  }
  if (!chosen.length) return null;
  const homes = [...spent.keys()], total = Math.ceil(chosen.length * unit.coin - ROUNDING), shares = splitCoin(total, homes.map(h => spent.get(h)), homes.map(h => h.reduce((s, n) => s + n.coin, 0)));
  return {cells: chosen.map(o => o.cell), pay: new Map(homes.map((h, i) => [h, shares[i]]).filter(([, c]) => c > 0)), value: chosen.reduce((s, o) => s + o.value, 0), hoursSaved: chosen.reduce((s, o) => s + o.saved, 0),
    price: {stone: stoneQ, stoneCoin: chosen.length * unit.stoneCoin, labourCoin: chosen.length * unit.labourCoin, coin: chosen.length * unit.coin}, builders};
}

/**
 * Command (mutates people, treasury, store, builders and the walk book). Once a month: the town's households buy the path planPaths found. Each household pays its members' coin (the first member with coin
 * first); the town's treasury gets the coin for the stone and buys the stone from the store; the builders in town share the labour in whole coin (the fraction of a coin is carried to the next path), equally (the first gets the odd coin); the treasury keeps the rest. The cells get `since` (the day). Logs a
 * "path_made" event with the reason as words and numbers. Returns the number of cells made (0 when nothing was bought).
 * @param {object} w the world @param {object} t the town @param {object[]} people the town's people today
 */
export function buyPaths(w, t, people) {
  const plan = planPaths(w, t, people);
  if (!plan) return 0;
  let coin = 0;
  const payers = [];
  for (const [household, due] of plan.pay) {
    let left = due;
    for (const n of household) { const c = Math.min(n.coin, left); n.coin -= c; left -= c; }
    if (left > 0) throw new Error("frontier v8 paths: household " + household[0].id + " could not pay " + due + " (planPaths checked its coin)");
    coin += due; payers.push({head: household[0].id, pay: due});
  }
  const needStone = Math.min(coin, Math.ceil(plan.price.stoneCoin + ROUNDING)), due = t.walk.bought.labourCarry + plan.price.labourCoin, labour = Math.min(coin - needStone, Math.floor(due + ROUNDING)), stoneCoin = coin - labour, units = Math.ceil(plan.price.stone * Q - ROUNDING); // the treasury keeps the stone's price and the rounding slack; the builders get the labour in whole coin, the fraction is carried to the next path
  t.walk.bought.labourCarry = due - labour; t.treasury += stoneCoin;
  const got = takeCommon(w, t, G.stone, units); // the treasury has just been paid the stone's price
  if (got < units) throw new Error("frontier v8 paths: the store gave " + got + " of the " + units + " centi-units of stone the paths need (planPaths checked the spare stone)");
  const each = Math.floor(labour / plan.builders.length);
  plan.builders.forEach((b, i) => { b.coin += each + (i === 0 ? labour - each * plan.builders.length : 0); });
  for (const cell of plan.cells) cell.since = w.day;
  const book = t.walk.bought; book.deals++; book.cells += plan.cells.length; book.coin += coin; book.stone += plan.price.stone;
  const numbers = {cells: plan.cells.length, paid: coin, stoneCoin, labourCoin: labour, price: +plan.price.coin.toFixed(2), valueOfTimeSaved: +plan.value.toFixed(2), hoursSavedPerMonth: +plan.hoursSaved.toFixed(3), horizonYears: ID.paths.horizonYears, households: payers.length};
  const credit = walkCreditOn(), outputPerMonth = plan.value / (ID.paths.horizonYears * DAYS_PER_YEAR); // walkCredit: the hours saved are hours of work given back, worth the walkers' pay an hour
  if (credit) Object.assign(numbers, {workHoursBackPerMonth: numbers.hoursSavedPerMonth, outputCoinBackPerMonth: +outputPerMonth.toFixed(3)});
  log(w, "path_made", t.id, [...plan.builders.map(b => b.id), ...payers.map(p => p.head)], -1,
    payers.length + " household" + (payers.length === 1 ? "" : "s") + " in " + t.name + " paid " + coin + " coin (" + stoneCoin + " for the stone to the town, " + labour + " to " + nameOf(plan.builders[0]) + (plan.builders.length > 1 ? " and the other builders" : "") + ") for a path of " + plan.cells.length + (plan.cells.length === 1 ? " cell" : " cells") + ": the " + plan.hoursSaved.toFixed(2) +
    " hours a month it saves them are worth " + plan.value.toFixed(1) + " coin over " + ID.paths.horizonYears + " years against a price of " + plan.price.coin.toFixed(1) + (credit ? "; the time they no longer lose walking comes back as work, " + outputPerMonth.toFixed(3) + " coin of output a month" : ""), {numbers, payers});
  return plan.cells.length;
}

/**
 * Pure function. The trips of one person from the cells of each leg they walk ([{rate, path}] by leg): for each leg {from: "home", to: leg, perMonth (trips a month: the most any cell of the leg is crossed by them, since a trip
 * crosses each cell of its route once), cells (the cells of the route: crossed at least ID.paths.routeShare of perMonth), lostMonthHours (hours a month they lose on the cells of the route that have no path yet, at the path
 * speed), lostMonthDays (the same in working days)}.
 * @example tripsFromLegs(new Map([["workplace", [{rate: 40, path: false}, {rate: 40, path: true}, {rate: 2, path: false}]]])) // [{from: "home", to: "workplace", perMonth: 40, cells: 2, lostMonthHours: 0.005, lostMonthDays: 0.00063}]
 */
export function tripsFromLegs(legs) {
  const hours = hoursSaved();
  return [...legs].map(([to, cells]) => {
    const trips = Math.max(...cells.map(c => c.rate)), route = cells.filter(c => c.rate >= trips * ID.paths.routeShare), lost = route.reduce((s, c) => s + (c.path ? 0 : c.rate * hours), 0);
    return {from: "home", to, perMonth: +trips.toFixed(2), cells: route.length, lostMonthHours: +lost.toFixed(4), lostMonthDays: +(lost / ID.paths.workHoursPerDay).toFixed(5)};
  });
}

/**
 * Query. Every named person's regular trips in a town as they know them from the crossings the world told the sim about: Map(person id -> tripsFromLegs). One pass over the town's cells, whoever asks (a list of people takes one pass, not one each).
 * @example tripsIndex(t).get(ada.id) // [{from: "home", to: "workplace", perMonth: 40, cells: 12, lostMonthHours: 0.06, lostMonthDays: 0.0075}]
 */
export function tripsIndex(t) {
  const legsOf = new Map();
  for (const cell of t.walk ? Object.values(t.walk.cells) : []) {
    for (const [person, [rate, leg]] of Object.entries(cell.by)) {
      if (rate <= 0) continue;
      const legs = legsOf.get(+person) || legsOf.set(+person, new Map()).get(+person), to = leg ?? "somewhere";
      (legs.get(to) || legs.set(to, []).get(to)).push({rate, path: cell.since !== undefined});
    }
  }
  return new Map([...legsOf].map(([person, legs]) => [person, tripsFromLegs(legs)]));
}

/** Query. One person's regular trips (see tripsIndex); empty with no named crossings. @example tripsOf(w, t, ada) // [{from: "home", to: "workplace", perMonth: 40, cells: 12, lostMonthHours: 0.06, lostMonthDays: 0.0075}] */
export function tripsOf(w, t, n) { return tripsIndex(t).get(n.id) ?? []; }

/**
 * Pure function. The snapshot fields of a town with the switch on: paths {cells: [{x, z, since}], speed: {path, grass}} (the cells made), crossings [[x, z, running total], ...] (cells with a total above 0), and with walkCredit walked {hoursLost, personMonths} (the work hours lost to walking so far over the months a person was named).
 * @example pathFieldsOf({walk: {cells: {"1,1": {x: 1, z: 1, n: 40, since: 12}}}}) // {paths: {cells: [{x: 1, z: 1, since: 12}], speed: {path: 2, grass: 1}}, crossings: [[1, 1, 40]]}
 */
export function pathFieldsOf(t) {
  const cells = t.walk ? Object.values(t.walk.cells) : [];
  return {paths: {cells: cells.filter(c => c.since !== undefined).map(c => ({x: c.x, z: c.z, since: c.since})), speed: {path: PATH_SPEED, grass: GRASS_SPEED}}, crossings: cells.filter(c => c.n > 0).map(c => [c.x, c.z, c.n]), ...(t.walk && t.walk.lost ? {walked: {hoursLost: +t.walk.lost.hours.toFixed(3), personMonths: t.walk.lost.months}} : {})};
}
