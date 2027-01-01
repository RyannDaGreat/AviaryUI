// Frontier v9 ASK (switch ID.v9.askHelp, default 0; theory row T46-1 as built by seat ask1; NOT APPROVED BY THE OWNER). A household in LACK asks the other households of its town for food; a giver answers from his own surplus and from what the pair has done for each other. Nothing is made, lost or
// coded as a share: the old coded feed (help.js feedHungry, feed share .5) is OFF while this switch is on (the A arms of T45-20 have no coded share).
// The owner's words: "friends will help pay for friends, people that are isolated and make enemies with people, maybe don't get as much money ... I don't expect you to help me if I don't help you. This is all mathematically encoded."
// LACK U = max(0, m tau - S - B) (m meals a day; tau days to the household's next own food, stores.js coverOf, 1 when no member grows food; S meals held + listed; B meals its coin buys at the posted prices, whole copper). Only U > 0 asks.
// SURPLUS X = max(0, S_g - m_g tau_g). ANSWER: g gives min(U, X) iff rho_ag pi_g >= sigma_g, else refuses. rho_ag = (1 + G_ag) / (2 + G_ag + D_ag) (G_ag meals the ASKER a gave g, D_ag meals a refused g while a had a surplus; see trustOf): the giver's estimate that the asker helps back.
// pi_g = (1 + g's lack days) / (2 + g's days) (g's own chance of needing help). sigma_g = g's sold share of the food he listed (moving average at JOBPAY_EMA). ORDER: the asker asks by rho_ga (what g gave a: the estimate that g helps a), ties kin first then household key.
// RECORD (w.askBook.rows): one row per unordered pair of household keys, written by the giver at each answer (gift, or refusal while X > 0). A refusal while X = 0 writes only the stat. Keys are stable household ids (the household keeps its id when its head changes; a household with no living member hands its rows to the household of a close kin in the town).
// The gift moves food through help.js moveFromHousehold -> hold.js with why "gift" and the ledger book "gift" (no new why). Plain objects only (no Map) so the book survives a copy of the world.
import {ID, FOODS, GOODS, GOOD, Q, JOBPAY_EMA} from "./data.js";
import {coverOf} from "./stores.js";
import {heldMeals} from "./goods.js";
import {moveFromHousehold, listedMeals} from "./help.js";
import {isKin} from "./credit.js";
import {log, nameOf} from "./sim.js";

const SIGMA_BUCKETS = 20, RHO_BUCKETS = 10; // histogram widths of the printed distributions (a print choice, not a rule)

/**
 * Pure function. Meals a household lacks: what it needs until its next own food (m x tau) less the meals it holds (S) and the meals its coin buys (B).
 * @example lackOf(2, 3, 1, 1) // 4 (2 meals a day for 3 days = 6, holds 1, can buy 1)
 * @example lackOf(2, 1, 5, 0) // 0
 */
export const lackOf = (m, tau, S, B) => Math.max(0, m * tau - S - B);

/**
 * Pure function. Meals a giver holds beyond his own need until his next own food.
 * @example surplusOf(10, 2, 3) // 4
 * @example surplusOf(3, 2, 3) // 0
 */
export const surplusOf = (S, m, tau) => Math.max(0, S - m * tau);

/**
 * Pure function. rho = the Laplace estimate that a gave and would give again: (1 + given) / (2 + given + refused); 1/2 for strangers. rho_ag = trust of g toward a with given = meals a gave g, refused = meals a refused g.
 * @example trustOf(0, 0) // 0.5
 * @example trustOf(6, 2) // 0.7
 * @example trustOf(0, 8) // 0.1
 */
export const trustOf = (given, refused) => (1 + given) / (2 + given + refused);

/**
 * Pure function. pi = chance a household needs help itself: (1 + lack days) / (2 + days).
 * @example needChance(0, 0) // 0.5
 * @example needChance(3, 8) // 0.4
 */
export const needChance = (lackDays, days) => (1 + lackDays) / (2 + days);

/**
 * Pure function. The giver's answer: {meals, reason}. No surplus -> 0 "no surplus"; rho x pi < sigma -> 0 "rho pi < sigma"; else min(U, X) "gift".
 * @example answerOf(3, 5, 0.5, 0.5, 0) // {meals: 3, reason: "gift"}
 * @example answerOf(8, 5, 0.5, 0.5, 0) // {meals: 5, reason: "gift"}
 * @example answerOf(3, 0, 0.5, 0.5, 0) // {meals: 0, reason: "no surplus"}
 * @example answerOf(3, 5, 0.1, 0.5, 0.2) // {meals: 0, reason: "rho pi < sigma"}
 */
export const answerOf = (U, X, rho, pi, sigma) => (X <= 0 ? {meals: 0, reason: "no surplus"} : rho * pi < sigma ? {meals: 0, reason: "rho pi < sigma"} : {meals: Math.min(U, X), reason: "gift"});

/**
 * Pure function. Meals a purse buys: cheapest meal first, whole units at a whole-copper unit price. offers = [{price (coin a unit, whole), meals (a unit), units (on sale)}].
 * @example buyableMeals(10, [{price: 3, meals: 1, units: 2}, {price: 2, meals: 1, units: 9}]) // 5 (5 units at 2 copper)
 * @example buyableMeals(1, [{price: 3, meals: 1, units: 2}]) // 0
 */
export function buyableMeals(coin, offers) {
  let left = Math.floor(coin), meals = 0;
  for (const o of [...offers].sort((a, b) => a.price / a.meals - b.price / b.meals)) { const u = Math.min(Math.floor(o.units), Math.floor(left / o.price)); left -= u * o.price; meals += u * o.meals; }
  return meals;
}

/**
 * Pure function. The asker's order: highest rho first, then kin, then the lowest household key. cands = [{rho, kin, key}].
 * @example askOrder([{rho: 0.5, kin: false, key: 2}, {rho: 0.5, kin: true, key: 9}, {rho: 0.9, kin: false, key: 5}]).map(c => c.key) // [5, 9, 2]
 */
export const askOrder = cands => [...cands].sort((a, b) => (b.rho - a.rho) || (b.kin - a.kin) || (a.key - b.key));

/**
 * Pure function. Whether an asker may ask a giver he was refused by: his lack rose, the pair has a new row, or the giver's next supply day passed.
 * @example mayAsk(undefined, 3, 7, 0) // true (never refused)
 * @example mayAsk({U: 3, ver: 1, until: 9}, 3, 7, 1) // false
 * @example mayAsk({U: 3, ver: 1, until: 9}, 4, 7, 1) // true (U rose)
 * @example mayAsk({U: 3, ver: 1, until: 9}, 3, 9, 1) // true (his next supply day came)
 */
export const mayAsk = (hold, U, day, ver) => !hold || U > hold.U || ver !== hold.ver || day >= hold.until;

/** Pure function. The pair key of two household keys, the smaller first. @example pairKey(7, 3) // "3|7" */
export const pairKey = (a, b) => (a < b ? a + "|" + b : b + "|" + a);

/** Pure function. Meals household `from` gave household `to` in a row (0 for no row). @example gaveOf({ids: [3, 7], G: [5, 1]}, 3) // 5 */
export const gaveOf = (row, from) => (row ? row.G[from === row.ids[0] ? 0 : 1] : 0);

/** Pure function. Meals household `from` refused household `to` in a row while it had a surplus (0 for no row). @example refusedOf({ids: [3, 7], D: [5, 1]}, 7) // 1 */
export const refusedOf = (row, from) => (row ? row.D[from === row.ids[0] ? 0 : 1] : 0);

/** Query. The world's ask book, made on first use. Mutates w.askBook only when it is missing. */
export const bookOf = w => (w.askBook ??= {next: 0, day: -1, ids: {}, mem: {}, claimed: {}, rows: {}, hh: {}, standing: {}, tally: {}, stats: {}});

const bump = (b, name, by = 1) => { b.stats[name] = (b.stats[name] ?? 0) + by; };
const histBump = (b, name, size, x) => { const h = (b.stats[name] ??= new Array(size).fill(0)); h[Math.min(size - 1, Math.floor(x * size))]++; };

/** Command. Gives the pool its stable household key: the key of the first member whose key no other pool has taken today, else a new one. Mutates b.ids, b.mem, b.claimed. Returns the key. */
function keyOfPool(b, p) {
  let key = p.members.map(m => b.ids[m.id]).find(k => k !== undefined && !b.claimed[k]);
  if (key === undefined) key = b.next++;
  b.claimed[key] = true; b.mem[key] = p.members.map(m => m.id);
  for (const m of p.members) b.ids[m.id] = key;
  return key;
}

/** Command. Merges the rows of dead household key `from` into key `to` (a close kin's household took the heirs' place). Mutates b.rows. */
function passRows(b, from, to) {
  for (const k of Object.keys(b.rows)) {
    const row = b.rows[k]; if (!row.ids.includes(from)) continue;
    delete b.rows[k];
    const other = row.ids[0] === from ? row.ids[1] : row.ids[0]; if (other === to) continue; // a pair with himself is gone
    const key = pairKey(other, to), into = b.rows[key] ??= {ids: [Math.min(other, to), Math.max(other, to)], G: [0, 0], D: [0, 0], asks: 0, last: -1, ver: 0};
    for (const side of [0, 1]) { const dest = row.ids[side] === from ? (to === into.ids[0] ? 0 : 1) : (other === into.ids[0] ? 0 : 1); into.G[dest] += row.G[side]; into.D[dest] += row.D[side]; }
    into.asks += row.asks; into.last = Math.max(into.last, row.last); into.ver++;
  }
  const hh = b.hh[from]; if (hh) { const to_ = b.hh[to] ??= {lackDays: 0, days: 0, sigma: 0}; to_.lackDays += hh.lackDays; to_.days += hh.days; delete b.hh[from]; }
}

/** Command. A household key with no living member hands its rows to the lowest key among the town's households that hold a close kin of one of its dead members (the estate rule's first step, kin; none: the rows stay). Mutates b. */
function settleDead(w, b, keysHere) {
  for (const k of Object.keys(b.mem)) {
    if (b.claimed[k] || b.mem[k].some(id => w.npcs[id].alive)) continue;
    const heirs = keysHere.filter(h => h.key !== +k && h.p.members.some(m => b.mem[k].some(id => isKin(w.npcs[id], m)))).sort((x, y) => x.key - y.key);
    if (heirs.length) { passRows(b, +k, heirs[0].key); delete b.mem[k]; }
  }
}

/** Command (reads towns' stalls). The sold share of the food a household listed today folds into its sigma at JOBPAY_EMA. Mutates b.hh and b.tally. */
function foldSigma(b, p, key) {
  let listed = 0, sold = 0;
  for (const m of p.members) { const r = b.tally[m.id]; if (r) { listed += r.listed; sold += r.sold; delete b.tally[m.id]; } }
  if (listed > 0) { const h = b.hh[key]; h.sigma += JOBPAY_EMA * (sold / listed - h.sigma); }
}

/** Command. A seller's food listed and sold today, noted per person (the stall loop of economy.js runMarket calls it once per good). Mutates the ask book's tally. @param {object[]} sellers the good's listings {c: [person id, centi-units, ask]} @param {Map} before units listed at the start of the day per listing */
export function noteStall(w, g, sellers, before) {
  if (!(GOOD[GOODS[g]].food > 0)) return;
  const tally = bookOf(w).tally;
  for (const s of sellers) { const listed = before.get(s); if (listed > 0) { const r = tally[s.c[0]] ??= {listed: 0, sold: 0}; r.listed += listed; r.sold += listed - s.c[1]; } }
}

/** Query. THE ONE PLACE where lack and surplus read a household's meals: meals held (goods.js heldMeals, which counts wheat at its baked value under homeBake) plus meals listed on the stall by its members. Change what counts as a meal here. */
export const mealsOfHousehold = (t, p) => heldMeals(p.members, p.packs) + p.members.reduce((s, m) => s + listedMeals(t, m), 0);

/** Query. One household's numbers today: {key, p, m (meals a day), tau (days to its next own food), S (meals held and listed), B (meals its coin buys), U (lack), X (surplus)}. */
export function viewOf(w, t, p, key) {
  const c = coverOf(p.members, w.day), tau = c.grows ? c.months : 1, S = mealsOfHousehold(t, p);
  const own = new Set(p.members.map(m => m.id)), coin = p.members.reduce((s, m) => s + m.coin, 0);
  const offers = FOODS.filter(g => GOOD[GOODS[g]].food > 0 && t.price[g] > 0).map(g => ({price: Math.ceil(t.price[g]), meals: GOOD[GOODS[g]].food, units: (t.stock[g] - t.claims[g].filter(c => own.has(c[0])).reduce((s, c) => s + c[1], 0)) / Q}));
  const B = buyableMeals(coin, offers);
  return {key, p, m: p.meals, tau, S, B, U: lackOf(p.meals, tau, S, B), X: surplusOf(S, p.meals, tau)};
}

/** Command. Writes the giver's answer into the pair's row (both owners; the giver writes). Mutates b.rows. Returns the row. */
function writeAnswer(b, w, giver, asker, gave, refused) {
  const key = pairKey(giver, asker), row = b.rows[key] ??= {ids: [Math.min(giver, asker), Math.max(giver, asker)], G: [0, 0], D: [0, 0], asks: 0, last: -1, ver: 0};
  const side = giver === row.ids[0] ? 0 : 1;
  row.G[side] += gave; row.D[side] += refused; row.asks++; row.last = w.day; row.ver++;
  return row;
}

/**
 * Command. One day's asking in town t (replaces help.js feedHungry when ID.v9.askHelp is on; called from the same place in sim.js). Counts every household's day (pi), folds the day's sales (sigma), then every household in lack asks the others in order; each giver answers by answerOf and a gift moves food by help.js moveFromHousehold.
 * Mutates the ask book, the stores, listings and ledger (kind "gift"). Returns the meals given.
 * @param {object} w world @param {object} t the town @param {object[]} list its residents @param {object} pools the day's household pools (sim.js poolsOf)
 */
export function askHelp(w, t, list, pools) {
  const b = bookOf(w);
  if (b.day !== w.day) { b.day = w.day; b.claimed = {}; }
  const here = pools.all.map(p => ({p, key: keyOfPool(b, p)}));
  settleDead(w, b, here);
  for (const {p, key} of here) { const h = b.hh[key] ??= {lackDays: 0, days: 0, sigma: 0}; foldSigma(b, p, key); h.days++; if (viewOf(w, t, p, key).U > 0) h.lackDays++; }
  let given = 0;
  for (const asker of here) {
    let v = viewOf(w, t, asker.p, asker.key); if (v.U <= 0) continue;
    bump(b, "lackDays");
    const holder = asker.p.adults.length ? asker.p.adults.reduce((a, c) => (c.coin > a.coin ? c : a)) : asker.p.members[0];
    const cands = here.filter(g => g.key !== asker.key && g.p.adults.length).map(g => ({g, rho: trustOf(gaveOf(b.rows[pairKey(g.key, asker.key)], g.key), refusedOf(b.rows[pairKey(g.key, asker.key)], g.key)), kin: g.p.members.some(m => asker.p.members.some(a => isKin(m, a))), key: g.key}));
    const surplusHeld = here.some(g => g.key !== asker.key && viewOf(w, t, g.p, g.key).X > 0);
    let asked = 0;
    for (const c of askOrder(cands)) {
      v = viewOf(w, t, asker.p, asker.key); if (v.U <= 0) break;
      const pk = pairKey(c.key, asker.key), hold = b.standing[asker.key + ">" + c.key]; // a standing refusal
      if (!mayAsk(hold, v.U, w.day, b.rows[pk]?.ver ?? 0)) continue;
      asked++; bump(b, "asks"); histBump(b, "rhoAsk", RHO_BUCKETS, c.rho);
      const gv = viewOf(w, t, c.g.p, c.key), h = b.hh[c.key], rhoAG = trustOf(gaveOf(b.rows[pk], asker.key), refusedOf(b.rows[pk], asker.key)), pi = needChance(h.lackDays, h.days);
      const ans = answerOf(v.U, gv.X, rhoAG, pi, h.sigma);
      if (h.sigma > 0) bump(b, "sigmaPos"); histBump(b, "sigma", SIGMA_BUCKETS, h.sigma);
      let got = 0;
      if (ans.reason === "gift") {
        const wasHeld = heldMeals(asker.p.members), giver = c.g.p.adults[0];
        moveFromHousehold(w, t, giver, c.g.p.members, holder, ans.meals, !!(ID.v9.giftWheat && ID.v9.homeBake));
        got = heldMeals(asker.p.members) - wasHeld;
      }
      const refused = ans.reason === "rho pi < sigma" ? v.U : 0; // D = the meals the asker asked for and the giver refused while he had a surplus (a gift that no room took writes G 0, D 0)
      const row = ans.reason === "no surplus" ? b.rows[pk] : writeAnswer(b, w, c.key, asker.key, got, refused);
      if (ans.reason === "gift" && got > 0) { given += got; bump(b, "gifts"); bump(b, "mealsGiven", got); if (c.kin) bump(b, "giftsKin"); }
      else { bump(b, ans.reason === "no surplus" ? "refusedNoSurplus" : ans.reason === "rho pi < sigma" ? "refusedTerm" : "refusedRoom"); if (ans.reason !== "no surplus") bump(b, "refusedSurplus"); b.standing[asker.key + ">" + c.key] = {U: v.U, ver: row?.ver ?? 0, until: w.day + gv.tau}; }
      if (b.trace) b.trace.push({day: w.day, town: t.id, asker: asker.key, giver: c.key, U: v.U, X: gv.X, rho: rhoAG, pi, sigma: h.sigma, reason: ans.reason, meals: ans.reason === "gift" ? got : 0, rowVer: row?.ver ?? 0});
      if (ans.reason === "gift" && got > 0) log(w, "gift", t.id, [c.g.p.adults[0].id, holder.id], -1, nameOf(c.g.p.adults[0]) + " gave " + got.toFixed(1) + " meals to " + nameOf(holder) + "'s household, who asked", {meals: +got.toFixed(2), kin: c.kin, rho: +rhoAG.toFixed(3), pi: +pi.toFixed(3), sigma: +h.sigma.toFixed(3), ask: true});
    }
    if (asked === 0 && surplusHeld && viewOf(w, t, asker.p, asker.key).U > 0) bump(b, "noAskWhileSurplus"); // a5: in lack, a household in reach had a surplus, and no ask was made
    if (asked > 0) b.lastAsk = {...b.lastAsk, [asker.key]: w.day};
  }
  return given;
}

/** Query. Whether the household of person n asked within the last `days` days (for the starved: how many had asked). @example askedWithin(w, n, 3) // true */
export const askedWithin = (w, n, days) => { const b = bookOf(w), key = b.ids[n.id]; return key !== undefined && b.lastAsk?.[key] !== undefined && w.day - b.lastAsk[key] <= days; };
