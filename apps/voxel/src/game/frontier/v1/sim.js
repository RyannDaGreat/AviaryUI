// Frontier v1 macro sim: one call of stepDay advances the world one Frontier day (report section 3 lists the order). Deterministic:
// every draw is keyed by (seed, channel, ids, day); NPCs and towns are processed in id order; money and goods move as integers.
import {rand} from "./rng.js";
import {GOODS, G, GOOD, FOODS, DEMAND_FLOOR, JOBS, J, JOB, Q, DAYS_PER_YEAR, DAYS_PER_SEASON, BLOCKS_PER_DAY, COAL_SEAM, FURNACE_FUEL,
  TIER, HOUSE, FIRE_KINDS, INSTITUTION, STAGE_AT, STAGE_DOWN, BASE_PLOTS, RING_PLOTS, RING_STONE_PER_ROOT, RING_LABOR_PER_ROOT, WALL_LEAK,
  SEG_BLOCKS, SEG_LABOR, SEG_STONE, BRIDGE_PLANK, TRAIL_SPEED, CARRY_FOOT, CARRY_CART, CART_STAGE, ADULT_AGE, YOUTH_AGE, ELDER_AGE,
  NEED_FOOD, GARDEN, HEAT_WOOD, TOOL_WEAR, TOOL_BONUS, DEATH_BASE, DEATH_AGE, STARVE_DAYS, STARVE_P, BIRTH_RATE, FERTILE, MARRY_RATE,
  MARRY_GAP, SKILL_GAIN, SKILL_SAT, BOOK_MULT, REVIEW_P, SWITCH_EDGE, SWITCH_DAYS, MOVE_P, MOVE_EDGE, EMA, SPREAD, LEVY, LEVY_FREE_DAYS,
  TICKET, FESTIVAL_STOCK, FESTIVAL_USE, FESTIVAL_NOTICE, FUN_DECAY, BOOK_PER_RESIDENTS, HAZARDS, FIRE_P, ZOMBIE_PRESSURE, CAMP_P,
  GUARD_WAGE_MULT, CH, COMFORT_KEEP_DAYS, COMFORT_SPEND, COMFORTS, ADVANCE_DAYS} from "./data.js";
import {newNpc, newTown, ageYears, plotsUsed, buildingPlots} from "./world.js";
import {townName, familyName} from "./names.js";

/** Farm output by season (spring, summer, autumn, winter): harvest in autumn, little in winter. */
const FARM_SEASON = [0.7, 1.2, 1.4, 0.3];
/** Days a deliver bounty stays open before its escrow goes back to the treasury. */
const BOUNTY_DAYS = 6;
/** Days ahead a worker looks when judging where a price is going (stock now plus the flow imbalance over this many days). */
const HORIZON = 4;
/** Treasury reserve per resident; above it the town buys food for its granary and pays builders more (coin goes back to people). */
const TREASURY_RESERVE = 15;
/** Days of food a granary aims to hold. */
const GRANARY_DAYS = 6;
/** Treasury keeps this many coin per resident before it spends on roads and halls (report 3.5 reserve). */
const RESERVE_PER_HEAD = 6;
/** Share of the treasury above 2x its reserve that is paid back to residents each day (keeps coin circulating; a hoarding treasury starves the market). */
const DIVIDEND = 0.05;
/** Output share of a worker with no free workplace slot (works by hand: buildings make work better, not possible; this breaks the plank<-sawmill<-plank deadlock). */
const HAND_MULT = 0.5;
const HAND = {slots: Infinity, mult: HAND_MULT, tier: 1};
/** Job review: with SEEN_WORKERS or more people in a job, its value is REALIZED_W of their real income EMA plus the rest model; an empty job counts GUESS_W of the model. */
const SEEN_WORKERS = 2, REALIZED_W = 0.7, GUESS_W = 0.6;
/** A skill crossing a multiple of this is a milestone event (the "musician got better" beat). */
const MILESTONE = 10;
/** Fun a show gives: base + per skill point (report section 7: 0.1 + 0.5 x skill/100). */
const SHOW_FUN = 0.1, SHOW_FUN_SKILL = 0.005;
/** Days between venue hiring reviews. */
const HIRE_EVERY = 3;
/** A visiting musician is hired only if this much better than the current performer. */
const HIRE_GAP = 10;
/** Thoughts: mood points and days. */
const THOUGHT = {fireworks: [20, 6], grief: [-40, 12], griefChild: [-25, 8], married: [15, 12], born: [10, 6], hungry: [-15, 2], raid: [-10, 4]};

// ---------------------------------------------------------------- helpers

/** Pure function. Season index 0..3 of a day. */
export const seasonOf = day => Math.floor((day % DAYS_PER_YEAR) / DAYS_PER_SEASON);
/** Pure function. Skill to output factor: novice 0.6, master (100) 1.4 (report section 3, the "chaotic attractor"). */
export const skillFactor = s => 0.6 + 0.8 * s / 100;
/** Pure function. Price from cover ratio r = cover/target: 5x base at empty, 1x at target, falling smoothly on a glut. */
export const priceFactor = r => 1.25 / (r + 0.25);

/**
 * Command (appends to w.events). Logs an event and returns its index (the id later events use as `cause`).
 */
function log(w, kind, town, actors, cause, text, data) {
  w.events.push({day: w.day, kind, town, actors, cause, text, data: data || null});
  return w.events.length - 1;
}

const nameOf = n => n.name + " " + n.fam;
const isAdult = (w, n) => ageYears(w, n) >= ADULT_AGE;
const bid = (t, g) => t.price[g] * (1 - SPREAD / 2);
const ask = (t, g) => t.price[g] * (1 + SPREAD / 2);
const bidEma = (t, g) => t.priceEma[g] * (1 - SPREAD / 2);
const askEma = (t, g) => t.priceEma[g] * (1 + SPREAD / 2);

/**
 * Command. A seller puts q centi-units of good g on the market of town t as a lot; it is paid the bid of the day a buyer takes it
 * (consignment: unsold goods earn nothing, which is the overproduction signal). owner = npc id, or -1 for the town.
 */
function sell(w, t, owner, g, q) {
  if (q <= 0) return;
  const lots = t.lots[g], last = lots[lots.length - 1];
  if (last && last[0] === owner) last[1] += q; else lots.push([owner, q]);
  t.stock[g] += q;
}

/** Command. Takes up to q centi-units from the oldest lots; with `payBid` each seller is paid the bid for its part. Returns {taken, paid}. */
function takeLots(w, t, g, q, payBid) {
  const lots = t.lots[g], unit = bid(t, g);
  let left = q, paid = 0;
  while (left > 0 && lots.length) {
    const lot = lots[0], take = Math.min(left, lot[1]);
    lot[1] -= take; left -= take;
    if (payBid && lot[0] >= 0) {
      const p = Math.floor(unit * take / Q), s = w.npcs[lot[0]];
      const repay = Math.min(s.debt, p); // an input advance is repaid from the first sales
      s.debt -= repay; t.treasury += repay;
      s.coin += p - repay; s.earned += p; paid += p;
    }
    if (lot[1] === 0) lots.shift();
  }
  t.stock[g] -= q - left;
  return {taken: q - left, paid};
}

/**
 * Command. A buyer takes up to q centi-units of good g at the ask, limited by stock and coin; sellers get the bid, the treasury the
 * spread. `wallet` is an npc or the town itself (then the treasury pays the sellers). Returns centi-units bought.
 */
function buy(w, t, wallet, g, q) {
  const unit = ask(t, g), town = wallet === t;
  const coin = town ? t.treasury : wallet.coin;
  q = Math.min(q, t.stock[g], unit > 0 ? Math.floor(coin * Q / unit) : q);
  if (q <= 0) return 0;
  const cost = Math.min(coin, Math.ceil(unit * q / Q));
  if (town) t.treasury -= cost; else wallet.coin -= cost;
  const {paid} = takeLots(w, t, g, q, true);
  t.treasury += cost - paid;
  t.soldToday[g] += q;
  return q;
}

/** Command. The town buys q centi-units for its own use (construction, festivals, relief, orphans' food) and uses them. Returns used. */
function useStock(w, t, g, q) {
  const got = buy(w, t, t, g, q);
  w.ledger.used[g] += got;
  return got;
}

/** Query. Beds in finished houses of a town. */
function bedsOf(t) {
  let n = 0;
  for (const b of t.buildings) if (b.kind === "house" && b.done && !b.destroyed) n += HOUSE[b.tier].beds;
  return n;
}

/** Query. Workplace info for a building kind: worker slots, slot-weighted output multiplier and best tier. */
function workplace(t, kind) {
  let slots = 0, mult = 0, best = 0;
  for (const b of t.buildings) if (b.kind === kind && b.done && !b.destroyed) {
    const T = TIER[b.tier]; slots += T.slots; mult += T.slots * T.mult; if (b.tier > best) best = b.tier;
  }
  return {slots, mult: slots ? mult / slots : 0, tier: best};
}

/** Query. Has the town a finished building of a kind. */
const hasBuilding = (t, kind) => t.buildings.some(b => b.kind === kind && b.done && !b.destroyed);

/** Query. Edges touching a town. */
const edgesOf = (w, tid) => w.edges.filter(e => e.a === tid || e.b === tid);
const otherEnd = (e, tid) => (e.a === tid ? e.b : e.a);

/** Pure function. Road progress 0..1 (fraction of segment-stages done). */
export function roadProgress(e) {
  let s = 0;
  for (const v of e.stage) s += v;
  return s / (5 * e.stage.length);
}

/** Pure function. Days one leg of the edge takes, from segment stages: finished road at full pace, unfinished at trail pace, an unbuilt
 * bridge is a slow ford. */
export function legDays(e) {
  let blocks = 0;
  for (let k = 0; k < e.stage.length; k++) {
    const st = e.stage[k];
    const pace = st >= 5 ? 1 : st >= CART_STAGE ? 0.7 : TRAIL_SPEED;
    blocks += SEG_BLOCKS * (e.bridge[k] && st < 5 ? 3 : 1) / (pace * (st >= 5 ? 1 : e.terrain));
  }
  return Math.max(1, Math.ceil(blocks / BLOCKS_PER_DAY));
}

/** Pure function. Carry limit (kg) on an edge: a cart only when every segment is at least CART_STAGE. */
export function carryKg(e) {
  for (const st of e.stage) if (st < CART_STAGE) return CARRY_FOOT;
  return CARRY_CART;
}

/** Query. Kin test: parent, child, sibling or spouse. */
function kin(w, a, b) {
  if (a.spouse === b.id || a.mother === b.id || a.father === b.id || b.mother === a.id || b.father === a.id) return true;
  return (a.mother >= 0 && a.mother === b.mother) || (a.father >= 0 && a.father === b.father);
}

// ---------------------------------------------------------------- day context

/** Query. Per-town lists of present residents (alive, home, not on a trip, not in a camp) for this day. */
function residents(w) {
  const out = w.towns.map(() => []);
  for (const n of w.living) if (n.camp < 0 && n.away < 0 && n.town >= 0) out[n.town].push(n);
  return out;
}

/** Query. Count of workers per job per town (present residents only). */
function jobCounts(w, res) {
  return res.map(list => {
    const c = new Array(JOBS.length).fill(0);
    for (const n of list) if (isAdultOrYouth(w, n)) c[n.job]++;
    return c;
  });
}
const isAdultOrYouth = (w, n) => ageYears(w, n) >= YOUTH_AGE;

// ---------------------------------------------------------------- main step

/**
 * Command (mutates w). Advances the world one day.
 *
 * @param {object} w - world from createWorld
 */
export function stepDay(w) {
  for (const t of w.towns) { t.soldToday.fill(0); t.madeToday.fill(0); }
  let res = residents(w);
  hazards(w, res);
  res = residents(w);
  const counts = jobCounts(w, res);
  work(w, res, counts);
  trade(w);
  consume(w, res);
  culture(w, res, counts);
  incomes(w);
  needs(w, res);
  life(w, res);
  res = residents(w);
  choices(w, res, jobCounts(w, res));
  camps(w);
  res = residents(w);
  const counts2 = jobCounts(w, res);
  for (const t of w.towns.slice()) plan(w, t, res[t.id] || [], counts2[t.id] || new Array(JOBS.length).fill(0));
  w.living = w.living.filter(n => n.alive);
  w.day++;
}

// ---------------------------------------------------------------- hazards

/** Command. Biome-bound storms, kitchen and forge fires, zombie nights. */
function hazards(w, res) {
  const s = w.seed, d = w.day;
  for (const f of w.forced || []) if (f.day === d) storm(w, w.towns[f.town], res[f.town], f.kind, 0.6);
  if (w.forced) w.forced = w.forced.filter(f => f.day > d);
  for (const t of w.towns) {
    if (!t.alive) continue;
    const doy = d % DAYS_PER_YEAR;
    for (let h = 0; h < HAZARDS.length; h++) {
      const H = HAZARDS[h];
      if (H.biome !== t.biome || !H.days.includes(doy)) continue; // biome-bound: other towns never sample this row
      if (rand(s, CH.hazard, t.id, h, d) < H.rate / H.days.length) storm(w, t, res[t.id], H.kind, rand(s, CH.hazard, t.id, h + 50, d));
    }
    for (const b of t.buildings) {
      if (!FIRE_KINDS.has(b.kind) || !b.done || b.destroyed) continue;
      if (rand(s, CH.fire, t.id, b.id, d) < FIRE_P * TIER[b.tier].fire) {
        b.destroyed = true;
        const ev = log(w, "hazard", t.id, [], -1, "Fire in the " + b.kind + " of " + t.name + (b.tier === 1 ? " (a wooden one)" : ""), {hazard: "fire", building: b.id, tier: b.tier});
        log(w, "building_destroyed", t.id, [], ev, "The " + b.kind + " of " + t.name + " burned down", {building: b.id, kind: b.kind, tier: b.tier, count: 1});
        t.threat += 1;
      }
    }
    const list = res[t.id];
    if (!list.length) continue;
    const guards = list.filter(n => n.job === J.guard).length;
    const exposure = 0.5 + plotsUsed(t) / t.plotCap;
    const rate = ZOMBIE_PRESSURE[t.biome] * exposure * WALL_LEAK[Math.min(t.rings, 3)] / (1 + 0.4 * guards);
    if (rand(s, CH.zombie, t.id, 0, d) < rate) {
      t.zombieLoss += 1; t.threat += 1;
      const ev = log(w, "hazard", t.id, [], -1, "Zombies came over the edge of " + t.name + " in the night", {hazard: "zombies"});
      if (rand(s, CH.zombie, t.id, 1, d) < 0.6) {
        const victim = list[Math.floor(rand(s, CH.zombie, t.id, 2, d) * list.length)];
        victim.health -= 0.5;
        if (victim.health <= 0) kill(w, victim, "zombies", ev);
      } else {
        const houses = t.buildings.filter(b => b.kind === "house" && b.done && !b.destroyed);
        if (houses.length) {
          const b = houses[Math.floor(rand(s, CH.zombie, t.id, 3, d) * houses.length)];
          b.destroyed = true;
          log(w, "building_destroyed", t.id, [], ev, "Zombies wrecked a house at the edge of " + t.name, {building: b.id, kind: "house", tier: b.tier, count: 1});
        }
      }
    }
  }
}

/** Command. A tornado or coastal storm hits a town: heavy-tailed share of buildings destroyed (brick and stone resist), a few deaths. */
function storm(w, t, list, kind, u) {
  const s = w.seed, d = w.day;
  const severity = 0.08 + 0.32 * u * u * u;
  const ev = log(w, "hazard", t.id, [], -1, (kind === "tornado" ? "A tornado tore through " : "A storm hit ") + t.name, {hazard: kind, severity});
  let count = 0;
  for (const b of t.buildings) {
    if (!b.done || b.destroyed) continue;
    const resist = b.tier === 1 ? 1 : b.tier === 2 ? 0.5 : 0.3;
    if (rand(s, CH.hazard, t.id, 100 + b.id, d) < severity * resist) { b.destroyed = true; count++; }
  }
  if (count) log(w, "building_destroyed", t.id, [], ev, count + " buildings in " + t.name + " were destroyed by the " + kind, {count, kind: "many"});
  for (const n of list) if (rand(s, CH.hazard, n.id, 7, d) < 0.02 * severity) kill(w, n, kind, ev);
  t.threat += 2;
  t.lastDisaster = ev;
}

// ---------------------------------------------------------------- work

/** Query. Units one worker would make today in a production job (before inputs), and the input need per unit. */
function yieldOf(w, t, n, j, wp) {
  const spec = JOB[JOBS[j]];
  let y = spec.base * skillFactor(n.skill[j]) * (spec.tools ? (n.toolLife > 0 ? TOOL_BONUS : 1) : 1);
  if (spec.bldg) y *= wp.mult;
  if (spec.site) y *= t.res[spec.site];
  if (j === J.farmer) y *= FARM_SEASON[seasonOf(w.day)] * (t.smog > 40 ? 0.9 : 1);
  if (j === J.collier && t.res.coal >= COAL_SEAM) y *= t.res.coal * 1.5;
  const age = ageYears(w, n);
  if (age < ADULT_AGE) y *= 0.6;
  else if (age > ELDER_AGE) y *= Math.max(0.2, 1 - (age - ELDER_AGE) / 30);
  y *= n.mood < 25 ? 0.8 : n.mood > 75 ? 1.1 : 1;
  if (n.diligent) y *= 1.15;
  return y;
}

/** Pure function. Input units per output unit for a job in a town (furnace tier saves coal; a coal seam needs no wood). */
function inputsOf(t, j, wp) {
  const ins = JOB[JOBS[j]].inputs;
  const out = [];
  for (const g in ins) {
    let r = ins[g];
    if (j === J.smelter && g === "coal") r *= FURNACE_FUEL[Math.max(1, wp.tier)];
    if (j === J.collier && t.res.coal >= COAL_SEAM) continue;
    out.push([G[g], r]);
  }
  return out;
}

/** Command. Production, builders, guards; skill growth; income averages per job. */
function work(w, res, counts) {
  for (const t of w.towns) {
    const list = res[t.id];
    if (!list.length) continue;
    const wps = {};
    const used = new Array(JOBS.length).fill(0);
    for (const n of list) {
      if (!isAdultOrYouth(w, n) || n.job === J.idle) continue;
      if (n.retool > 0) { n.retool--; n.lastIncome = 0; continue; }
      const j = n.job, spec = JOB[JOBS[j]];
      let got = 0;
      if (spec.service) {
        if (j === J.builder) got = build(w, t, n);
        else if (j === J.guard) got = t.guardSlots > used[j] ? pay(t, n, Math.round(t.builderWage * GUARD_WAGE_MULT)) : 0;
        else if (j === J.musician || j === J.trader) continue; // paid in culture() / trade()
        if (j === J.builder || j === J.guard) used[j]++;
      } else {
        let wp = spec.bldg ? (wps[spec.bldg] ||= workplace(t, spec.bldg)) : {slots: Infinity, mult: 1, tier: 1};
        if (used[j] >= wp.slots) wp = HAND; // no free workplace slot today: work by hand
        used[j]++;
        got = j === J.scribe ? write(w, t, n, wp) : produce(w, t, n, j, wp);
      }
      void got;
      grow(w, n, j);
      if (spec.tools && n.toolLife > 0) n.toolLife -= TOOL_WEAR;
    }
  }
}

/** Command. Each adult's income today (earned - spent) and the per-job income average of every town. */
function incomes(w) {
  const sum = w.towns.map(() => new Array(JOBS.length).fill(0)), cnt = w.towns.map(() => new Array(JOBS.length).fill(0));
  for (const n of w.living) {
    if (!n.alive || n.town < 0 || n.camp >= 0) { n.earned = 0; n.spent = 0; continue; }
    n.lastIncome = n.earned - n.spent;
    if (n.away < 0 || n.job === J.trader) { n.incEma += EMA * (n.lastIncome - n.incEma); n.jobDays++; }
    if (n.job !== J.idle && (n.away < 0 || n.job === J.trader) && isAdultOrYouth(w, n)) { sum[n.town][n.job] += n.lastIncome; cnt[n.town][n.job]++; }
    n.earned = 0; n.spent = 0;
  }
  for (const t of w.towns) for (let j = 0; j < JOBS.length; j++) if (cnt[t.id][j]) t.incomeEma[j] += EMA * (sum[t.id][j] / cnt[t.id][j] - t.incomeEma[j]);
}

/** Command. Treasury pays a wage if it can; returns paid. */
function pay(t, n, wage) {
  const p = Math.max(0, Math.min(wage, t.treasury));
  t.treasury -= p; n.coin += p; n.earned += p;
  return p;
}

/** Command. One worker-day of a production job: buy inputs, make output, sell it. Returns net income. */
function produce(w, t, n, j, wp) {
  const spec = JOB[JOBS[j]];
  const y = yieldOf(w, t, n, j, wp);
  let total = y * Q + n.acc, out = Math.floor(total);
  n.acc = total - out;
  const ins = inputsOf(t, j, wp);
  let unitCost = 0;
  for (const [g, r] of ins) { unitCost += ask(t, g) * r; out = Math.min(out, Math.floor(t.stock[g] / r)); }
  if (unitCost > 0) {
    const need = Math.ceil(unitCost * out / Q) + 1;
    if (n.coin < need && n.debt < ADVANCE_DAYS * need && t.treasury > need) {
      const lend = Math.min(need - n.coin, t.treasury - need); // input advance (repaid from sales in takeLots)
      t.treasury -= lend; n.coin += lend; n.debt += lend;
    }
    out = Math.min(out, Math.floor(n.coin * Q / unitCost * 0.98));
  }
  if (out <= 0) { n.acc = 0; return 0; }
  const before = n.coin;
  for (const [g, r] of ins) {
    const need = Math.ceil(out * r);
    const got = buy(w, t, n, g, need);
    w.ledger.used[g] += got;
    if (got < need) out = Math.floor(got / r);
  }
  n.spent += before - n.coin; // work inputs only: food and comforts are not costs of the job
  const g = G[spec.out];
  w.ledger.produced[g] += out; t.produced[g] += out; t.madeToday[g] += out;
  sell(w, t, n.id, g, out);
  return 0;
}

/** Command. Skill growth from a day of work (books and the gifted trait speed it); milestone events every MILESTONE points. */
function grow(w, n, j) {
  const before = n.skill[j];
  let gain = SKILL_GAIN * (1 - before / SKILL_SAT) * (0.6 + 0.4 * n.mood / 100) * (n.gifted === j ? 1.5 : 1);
  const booked = n.readJob === j && n.readLevel > before;
  if (booked) gain *= BOOK_MULT;
  n.skill[j] = before + gain;
  if (Math.floor(n.skill[j] / MILESTONE) > Math.floor(before / MILESTONE)) {
    const lvl = Math.floor(n.skill[j] / MILESTONE) * MILESTONE;
    if (booked) log(w, "book_read_gain", n.town, [n.id, n.readAuthor], n.readEvent, nameOf(n) + " reached " + JOBS[j] + " skill " + lvl + " with the help of a book by " + nameOf(w.npcs[n.readAuthor]), {job: JOBS[j], level: lvl, book: n.readBook});
    else if (lvl >= 30) log(w, "skill_milestone", n.town, [n.id], -1, nameOf(n) + " is now a " + JOBS[j] + " of skill " + lvl, {job: JOBS[j], level: lvl});
  }
}

/** Command. A scribe writes: buys paper for a new book, progresses it, and when done sells it to a library that wants books (here or a
 * neighbour) or to the market. Returns income. */
function write(w, t, n, wp) {
  if (n.bookProgress === 0) {
    if (t.stock[G.paper] < 2 * Q || n.coin < ask(t, G.paper) * 2 + 1) return 0;
    const before = n.coin;
    const got = buy(w, t, n, G.paper, 2 * Q);
    w.ledger.used[G.paper] += got;
    n.spent += before - n.coin;
  }
  n.bookProgress += JOB.scribe.base * skillFactor(n.skill[J.scribe]) * (n.diligent ? 1.15 : 1);
  if (n.bookProgress < 1) return 0;
  n.bookProgress = 0;
  let topic = -1, level = 0;
  for (let k = 0; k < JOBS.length; k++) if (k !== J.scribe && JOB[JOBS[k]].out && n.skill[k] > level) { level = n.skill[k]; topic = k; }
  level = Math.floor(Math.min(level, 25 + n.skill[J.scribe]));
  const book = {id: w.books.length, topic: level >= 10 ? topic : -1, level: level >= 10 ? level : 0, author: n.id, day: w.day, town: -1};
  w.books.push(book);
  const title = book.topic >= 0 ? "a book on " + JOBS[book.topic] + " (level " + level + ")" : "a book of stories";
  const ev = log(w, "book_written", t.id, [n.id], -1, nameOf(n) + " of " + t.name + " wrote " + title, {book: book.id, topic: book.topic >= 0 ? JOBS[book.topic] : "stories", level});
  w.ledger.produced[G.books] += Q; t.produced[G.books] += Q;
  // a library that posted a book bounty buys it (here first, then neighbours)
  const towns = [t, ...edgesOf(w, t.id).map(e => w.towns[otherEnd(e, t.id)])];
  for (const lib of towns) {
    const bo = lib.bounties.find(b => b.kind === "book" && !b.filled);
    if (!bo) continue;
    bo.filled = w.day; bo.filler = n.id;
    n.coin += bo.escrow; n.earned += bo.escrow; bo.escrow = 0;
    book.town = lib.id; lib.shelf.push(book.id);
    w.ledger.used[G.books] += Q; // shelved books leave the market goods
    log(w, "bounty_filled", lib.id, [n.id], bo.event, nameOf(n) + " delivered " + title + " to the library of " + lib.name, {bounty: bo.id, kind: "book", book: book.id, cause2: ev});
    return 0;
  }
  sell(w, t, n.id, G.books, Q);
  return 0;
}

/** Command. A builder adds a day of labor to the town's first workable project; the treasury pays the wage. Returns income. */
function build(w, t, n) {
  const ready = t.projects.filter(p => p.reserved);
  if (!ready.length) return 0;
  const urgent = ready.filter(p => p.urgent);
  const pool = urgent.length ? urgent : ready;
  const p = pool[n.id % pool.length]; // builders spread over the ready projects (so a road advances beside a house)
  const labor = skillFactor(n.skill[J.builder]) * (n.diligent ? 1.15 : 1) * (n.mood < 25 ? 0.8 : 1);
  p.done += labor;
  if (p.done >= p.labor) finish(w, t, p);
  return pay(t, n, t.builderWage);
}

/** Command. Completes a project: a building (new, upgrade, rebuild), a wall ring or a road stretch. */
function finish(w, t, p) {
  t.projects.splice(t.projects.indexOf(p), 1);
  if (p.type === "road") {
    const e = w.edges[p.edge];
    for (const k of p.segs) e.stage[k] = Math.max(e.stage[k], p.to);
    if (p.to === 5) log(w, "road_segment", t.id, [], p.event, "Builders of " + t.name + " finished " + p.segs.length + " more stretches of the road to " + w.towns[otherEnd(e, t.id)].name, {edge: e.id, progress: roadProgress(e)});
    if (roadProgress(e) >= 1 && !e.doneDay) {
      e.doneDay = w.day;
      log(w, "road_done", t.id, [], p.event, "The road between " + w.towns[e.a].name + " and " + w.towns[e.b].name + " is finished", {edge: e.id});
    }
    return;
  }
  if (p.type === "ring") {
    t.rings++; t.plotCap += RING_PLOTS;
    log(w, "wall_done", t.id, [], p.event, t.name + " finished wall ring " + t.rings, {rings: t.rings});
    return;
  }
  const b = t.buildings[p.building];
  const wasDestroyed = b.destroyed, oldTier = b.tier;
  b.tier = p.tier; b.done = true; b.destroyed = false;
  if (p.kind === "hall") { b.kind = "hall"; t.venue = b.id; }
  if (p.kind === "tavern" && t.venue < 0) t.venue = b.id;
  const what = (p.tier > 1 && (FIRE_KINDS.has(b.kind) || b.kind === "house") ? (p.tier === 2 ? "brick " : "stone ") : "") + b.kind;
  if (wasDestroyed) log(w, "building_done", t.id, [], p.event, t.name + " rebuilt its " + what, {building: b.id, kind: b.kind, tier: b.tier, rebuilt: true, oldTier});
  else if (p.upgrade) log(w, "upgrade", t.id, [], p.event, t.name + " upgraded a " + b.kind + " to tier " + b.tier, {building: b.id, kind: b.kind, tier: b.tier, oldTier});
  else log(w, "building_done", t.id, [], p.event, t.name + " built a new " + what, {building: b.id, kind: b.kind, tier: b.tier});
}

// ---------------------------------------------------------------- trade

/** Command. Traders at home pick a route and leave; caravans that arrive today sell, fill bounties, and turn around or come home. */
function trade(w) {
  const d = w.day;
  for (const c of w.caravans) if (c.arrive === d) arrive(w, c);
  w.caravans = w.caravans.filter(c => c.arrive > d);
  for (const n of w.living) {
    if (n.job !== J.trader || n.away >= 0 || n.camp >= 0 || !n.alive || n.retool > 0 || n.homeDay === d) continue;
    if (!isAdult(w, n)) continue;
    depart(w, n, w.towns[n.town], null, -1);
  }
}

/** Query. Best cargo for a leg from town `from` to `to` over edge e, judged on the stale prices `known` of `to`. */
function bestCargo(w, n, from, to, e, known) {
  const kg = carryKg(e), days = legDays(e);
  let best = null;
  for (let g = 0; g < GOODS.length; g++) {
    if (g === G.books) continue; // books go to libraries through bounties, not by caravan (v1 simplification)
    const bounty = to.bounties.find(b => b.kind === "deliver" && b.good === g && !b.filled);
    const sellAt = known[g] * (1 - SPREAD / 2) + (bounty ? bounty.escrow / Math.max(1, bounty.qty / Q) : 0);
    const margin = sellAt - ask(from, g);
    if (margin <= 0) continue;
    const spoil = GOOD[GOODS[g]].spoil * days;
    const cap = Math.floor(kg / GOOD[GOODS[g]].kg * Q);
    const q = Math.min(cap, Math.floor(from.stock[g] * 0.5), Math.floor(n.coin * Q / ask(from, g)));
    if (q < Q) continue;
    const gain = (margin - sellAt * spoil) * q / Q - riskOf(w, e) * ask(from, g) * q / Q;
    if (!best || gain > best.gain) best = {g, q, gain};
  }
  return best;
}

/** Query. Raid risk fraction on an edge from the camps sitting on it. */
function riskOf(w, e) {
  let m = 0;
  for (const c of w.camps) if (c.edge === e.id) m += c.members.length;
  return m ? m / (m + 4) * 0.3 : 0;
}

/** Command. A trader buys cargo in `from` and sets out along the best edge (or `forceEdge` on the way home). */
function depart(w, n, from, forceEdge, homeward) {
  const d = w.day;
  const options = forceEdge ? [forceEdge] : edgesOf(w, from.id);
  let pick = null;
  const explore = !forceEdge && rand(w.seed, CH.explore, n.id, 0, d) < 0.1;
  for (const e of options) {
    const to = w.towns[otherEnd(e, from.id)];
    if (!to.alive) continue;
    const known = from.news[to.id] ? from.news[to.id].price : to.price;
    const c = bestCargo(w, n, from, to, e, known);
    const tripCost = legDays(e) * 2 * 2;
    const gain = c ? c.gain - tripCost : -tripCost;
    if (!pick || gain > pick.gain || (explore && rand(w.seed, CH.explore, n.id, e.id + 1, d) < 0.5)) pick = {e, to, c, gain};
  }
  if (!pick) return;
  if (!forceEdge && pick.gain <= 0) { n.lastIncome = 0; return; }
  const cargo = [];
  if (pick.c && pick.c.gain > 0) {
    const before = n.coin;
    const q = buy(w, from, n, pick.c.g, pick.c.q);
    n.spent += before - n.coin;
    if (q > 0) cargo.push([pick.c.g, q]);
  }
  const days = legDays(pick.e);
  n.away = d + days; n.awayTo = pick.to.id;
  w.caravans.push({trader: n.id, from: from.id, to: pick.to.id, edge: pick.e.id, cargo, arrive: d + days, homeward, priceSeen: from.price.slice()});
}

/** Command. A caravan reaches its destination: raids on the way, sale, bounty fills, price news; then the trader turns home or is home. */
function arrive(w, c) {
  const n = w.npcs[c.trader], to = w.towns[c.to], from = w.towns[c.from], e = w.edges[c.edge];
  if (!n.alive) { lose(w, c, "trader died"); return; }
  raids(w, c, n, from, e);
  for (const [g, q] of c.cargo) {
    if (q <= 0) continue;
    e.traffic += q; e.trafficEma += GOOD[GOODS[g]].base * q / Q;
    sell(w, to, n.id, g, q);
    for (const bo of to.bounties) {
      if (bo.kind !== "deliver" || bo.good !== g || bo.filled) continue;
      bo.filled = w.day; bo.filler = n.id;
      n.coin += bo.escrow; n.earned += bo.escrow; bo.escrow = 0;
      log(w, "bounty_filled", to.id, [n.id], bo.event, nameOf(n) + " of " + from.name + " brought " + GOODS[g] + " to " + to.name + " for the bounty", {bounty: bo.id, kind: "deliver", good: GOODS[g]});
    }
    log(w, "caravan_arrived", to.id, [n.id], -1, nameOf(n) + " arrived in " + to.name + " from " + from.name + " with " + (q / Q).toFixed(0) + " " + GOODS[g], {good: GOODS[g], qty: q / Q, from: from.id});
  }
  c.cargo = [];
  if (c.homeward >= 0) {
    // home again: report the far town's prices as seen when the trader left it
    to.news ||= {}; to.news[c.from] = {day: w.day, price: c.priceSeen};
    n.away = -1; n.awayTo = -1; n.homeDay = w.day; // a day at home: sell, rest, and reconsider the trade (job review sees them)
    return;
  }
  from.news ||= {};
  depart(w, n, to, e, c.from);
}

/** Command. Camps on the edge may raid the caravan (never one from a town where camp members have kin or came from). */
function raids(w, c, n, from, e) {
  for (const camp of w.camps) {
    if (camp.edge !== e.id || !camp.members.length) continue;
    if (camp.origins.includes(c.from) || camp.members.some(m => kin(w, w.npcs[m], n))) continue; // kin and home towns are spared
    const guards = w.living.filter(g => g.town === c.from && g.job === J.guard && g.away < 0).length;
    const strength = camp.members.length;
    if (rand(w.seed, CH.raid, n.id, camp.id, w.day) >= strength / (strength + guards + 2) * 0.6) continue;
    let value = 0;
    for (const item of c.cargo) {
      const take = Math.floor(item[1] * 0.5);
      item[1] -= take; camp.loot[item[0]] += take;
      value += GOOD[GOODS[item[0]]].base * take / Q;
    }
    e.raids++; from.raidLoss += value + 10; from.threat += 1;
    camp.raids++;
    const ev = log(w, "raid", c.from, [n.id, ...camp.members], camp.event, (e.water ? "Pirates" : "Bandits") + " robbed " + nameOf(n) + " of " + from.name + " on the road to " + w.towns[otherEnd(e, from.id)].name, {camp: camp.id, edge: e.id, value});
    addThought(n, "raid", w.day);
    if (rand(w.seed, CH.raid, n.id, camp.id + 999, w.day) < 0.05) kill(w, n, "bandits", ev);
    return;
  }
}

/** Command. Cargo of a caravan whose trader died is lost on the road (a goods sink counted in the ledger). */
function lose(w, c) {
  for (const [g, q] of c.cargo) w.ledger.lost[g] += q;
  c.cargo = [];
}

// ---------------------------------------------------------------- consumption

/** Query. The town market a person shops at today (a family on a trip shops where they are). */
const shopTown = (w, n) => w.towns[n.away >= 0 && n.awayTo >= 0 && n.job !== J.trader ? n.awayTo : n.town];

/** Command. Everyone eats (cheapest nutrition, bread a little preferred), burns wood for heat, replaces worn tools; the treasury feeds the
 * hungry from stock; the levy on hoards; spoilage. */
function consume(w, res) {
  const winter = seasonOf(w.day) === 3;
  for (const n of w.living) {
    if (n.camp >= 0 || n.town < 0) continue;
    const t = shopTown(w, n);
    const age = ageYears(w, n);
    const need = age < YOUTH_AGE ? NEED_FOOD.child : age >= ELDER_AGE ? NEED_FOOD.elder : NEED_FOOD.adult;
    const wallet = age < ADULT_AGE ? guardian(w, n) || t : n;
    let eaten = age >= ADULT_AGE ? GARDEN : 0;
    for (let pass = 0; pass < 3 && eaten < need - 1e-9; pass++) {
      let bestG = -1, bestCost = Infinity;
      for (const g of FOODS) {
        if (t.stock[g] <= 0) continue;
        const cost = ask(t, g) / GOOD[GOODS[g]].food * (g === G.bread ? 0.87 : 1);
        if (cost < bestCost) { bestCost = cost; bestG = g; }
      }
      if (bestG < 0) break;
      const units = Math.ceil((need - eaten) / GOOD[GOODS[bestG]].food * Q);
      const got = wallet === t ? useStock(w, t, bestG, units) : buy(w, t, wallet, bestG, units);
      if (wallet !== t) w.ledger.used[bestG] += got;
      eaten += got / Q * GOOD[GOODS[bestG]].food;
      if (!got) break;
    }
    if (eaten < need * 0.6 && t.treasury > 0) {
      // granary relief: the town feeds the hungry from its stock (report 3.5 stabilizer)
      for (const g of FOODS) {
        if (eaten >= need * 0.6) break;
        const got = useStock(w, t, g, Math.ceil((need * 0.6 - eaten) / GOOD[GOODS[g]].food * Q));
        eaten += got / Q * GOOD[GOODS[g]].food;
      }
    }
    const ratio = Math.min(1, eaten / need);
    n.food += 0.5 * (ratio - n.food);
    n.hungry = ratio < 0.3 ? n.hungry + 1 : 0;
    if (age >= ADULT_AGE) {
      const wood = Math.ceil(HEAT_WOOD * (winter ? 2 : 1) * Q * (1 + n.kids.length * 0.5));
      const got = buy(w, t, n, G.wood, wood);
      w.ledger.used[G.wood] += got;
      n.cold = got < wood * 0.5 && winter;
      if (n.job !== J.idle && JOB[JOBS[n.job]].tools && n.toolLife <= 0 && n.coin > ask(t, G.tools) + 20) {
        const q = buy(w, t, n, G.tools, Q);
        w.ledger.used[G.tools] += q;
        if (q === Q) n.toolLife = 1;
      }
      comfort(w, t, n);
    }
  }
  for (const t of w.towns) {
    const list = res[t.id];
    if (list.length) {
      const incomes = list.filter(n => isAdult(w, n)).map(n => n.lastIncome).sort((a, b) => a - b);
      const median = Math.max(3, incomes[incomes.length >> 1] || 0);
      t.medianIncome = median;
      for (const n of list) {
        const free = LEVY_FREE_DAYS * median;
        if (n.coin > free) { const lv = Math.floor((n.coin - free) * LEVY); n.coin -= lv; t.treasury += lv; }
      }
    }
    for (let g = 0; g < GOODS.length; g++) {
      const sp = GOOD[GOODS[g]].spoil;
      if (!sp || !t.stock[g]) continue;
      const lost = Math.floor(t.stock[g] * sp + rand(w.seed, CH.town, t.id, 200 + g, w.day));
      w.ledger.spoiled[g] += takeLots(w, t, g, lost, false).taken;
    }
  }
}

/** Command. An adult with coin above COMFORT_KEEP_DAYS of the town's median income spends a share of the excess on comforts (fun). */
function comfort(w, t, n) {
  const keep = COMFORT_KEEP_DAYS * Math.max(3, t.medianIncome || 3);
  if (n.coin <= keep) return;
  let budget = Math.floor((n.coin - keep) * COMFORT_SPEND);
  const goods = Object.keys(COMFORTS).map(name => [G[name], COMFORTS[name] / ask(t, G[name])]).filter(([g]) => t.stock[g] >= Q).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  for (let i = 0; i < goods.length && budget > 0; i++) {
    const g = goods[i][0], unit = ask(t, g);
    const share = Math.floor(budget / (goods.length - i));
    const q = Math.min(t.stock[g], Math.floor(share / unit) * Q);
    if (q < Q) continue;
    const before = n.coin;
    const got = buy(w, t, n, g, q);
    w.ledger.used[g] += got;
    budget -= before - n.coin;
    n.fun = Math.min(1, n.fun + COMFORTS[GOODS[g]] * got / Q);
  }
}

/** Query. The adult who pays for a child: mother, father, else a grown sibling in the same town. */
function guardian(w, n) {
  for (const id of [n.mother, n.father]) if (id >= 0 && w.npcs[id].alive && w.npcs[id].town === n.town) return w.npcs[id];
  return null;
}

// ---------------------------------------------------------------- culture

/** Command. Evening shows at the venue, buskers, library reading, fireworks festivals and the family trips they draw. */
function culture(w, res, counts) {
  const d = w.day, s = w.seed;
  for (const t of w.towns) {
    const list = res[t.id];
    if (!list.length) continue;
    const venue = t.venue >= 0 ? t.buildings[t.venue] : null;
    const venueOk = venue && venue.done && !venue.destroyed;
    if (venueOk && d % HIRE_EVERY === t.id % HIRE_EVERY) hire(w, t, list, venue);
    let perf = t.performer >= 0 ? w.npcs[t.performer] : null;
    if (perf && (!perf.alive || perf.town !== t.id || perf.job !== J.musician)) { t.performer = -1; perf = null; }
    for (const m of list) {
      if (m.job !== J.musician || !isAdultOrYouth(w, m) || m.retool > 0) continue;
      const hired = venueOk && perf === m;
      const fun = (SHOW_FUN + SHOW_FUN_SKILL * m.skill[J.musician]) * (hired ? (venue.kind === "hall" ? 1.3 : 1) : 0.4);
      const ticket = hired ? TICKET[venue.kind] : 0;
      let audience = 0, got = 0;
      for (const n of list) {
        if (n === m || n.fun > 0.8) continue;
        if (!hired && rand(s, CH.busk, n.id, m.id, d) > 0.15) continue; // a busker reaches a few passers-by
        const payer = isAdult(w, n) ? n : guardian(w, n);
        const fee = hired ? ticket : (rand(s, CH.busk, n.id, m.id + 7, d) < m.skill[J.musician] / 100 ? 1 : 0);
        if (payer && fee && payer.coin < fee + 10) continue;
        if (payer && fee) { payer.coin -= fee; got += fee; }
        n.fun = Math.min(1, n.fun + fun);
        audience++;
      }
      m.coin += got; m.earned += got;
      if (hired && venue.kind === "hall") pay(t, m, 2);
      grow(w, m, J.musician);
      if (hired && audience >= 8 && d % 3 === 0) log(w, "performance", t.id, [m.id], -1, nameOf(m) + " played to " + audience + " in the " + venue.kind + " of " + t.name, {audience, skill: Math.floor(m.skill[J.musician])});
    }
    library(w, t, list);
    festival(w, t, list, counts[t.id]);
  }
}

/** Command. A venue hires the best musician among residents, or lures a clearly better one from a neighbouring town (they move). */
function hire(w, t, list, venue) {
  const cur = t.performer >= 0 ? w.npcs[t.performer] : null;
  let best = cur && cur.alive && cur.town === t.id ? cur : null;
  for (const m of list) if (m.job === J.musician && isAdult(w, m) && (!best || m.skill[J.musician] > best.skill[J.musician])) best = m;
  if (venue.kind === "hall") {
    for (const e of edgesOf(w, t.id)) {
      const o = w.towns[otherEnd(e, t.id)];
      for (const m of w.living) {
        if (m.town !== o.id || m.job !== J.musician || !isAdult(w, m) || m.away >= 0 || o.performer === m.id && o.venue >= 0 && o.buildings[o.venue].kind === "hall") continue;
        const bar = best ? best.skill[J.musician] + HIRE_GAP : 25;
        if (m.skill[J.musician] >= bar) {
          const ev = log(w, "hired", t.id, [m.id], m.lastMilestone ?? -1, nameOf(m) + " (" + JOBS[J.musician] + " skill " + Math.floor(m.skill[J.musician]) + ") left " + o.name + " to play in the hall of " + t.name, {role: "musician", from: o.id, skill: Math.floor(m.skill[J.musician])});
          moveHousehold(w, m, t, ev, "hired");
          if (o.performer === m.id) o.performer = -1;
          best = m;
        }
      }
    }
  }
  if (best && best.id !== t.performer) {
    if (best.town === t.id && (!cur || cur.id !== best.id) && !(best.lastHiredAt === t.id)) {
      log(w, "hired", t.id, [best.id], -1, nameOf(best) + " now plays in the " + venue.kind + " of " + t.name, {role: "musician", skill: Math.floor(best.skill[J.musician])});
    }
    best.lastHiredAt = t.id;
    t.performer = best.id;
  }
}

/** Command. Library: residents read (fun, and a book on their trade lets them learn x3 up to its level); a shelf short of books posts a
 * book bounty. */
function library(w, t, list) {
  if (!hasBuilding(t, "library")) return;
  const d = w.day;
  if (t.shelf.length < list.length / BOOK_PER_RESIDENTS && !t.bounties.some(b => b.kind === "book" && !b.filled)) {
    const reward = Math.round(GOOD.books.base * 1.3);
    if (t.treasury > reward * 2) postBounty(w, t, {kind: "book", qty: Q, reward}, "The library of " + t.name + " wants a new book (" + t.shelf.length + " on the shelf)", -1);
  }
  for (const n of list) {
    n.readJob = -1;
    if (!t.shelf.length || ageYears(w, n) < 8) continue;
    if (rand(w.seed, CH.skill, n.id, 1, d) > 0.3 + (1 - n.fun) * 0.3) continue;
    let pick = -1;
    for (const id of t.shelf) {
      const b = w.books[id];
      if (b.topic === n.job && b.level > n.skill[n.job] && (pick < 0 || b.level > w.books[pick].level)) pick = id;
    }
    n.fun = Math.min(1, n.fun + 0.12);
    if (pick >= 0) {
      const b = w.books[pick];
      n.readJob = b.topic; n.readLevel = b.level; n.readAuthor = b.author; n.readBook = b.id;
      n.readEvent = w.events.findLastIndex(e => e.kind === "book_written" && e.data && e.data.book === b.id);
    }
  }
}

/** Command. A pyrotechnist town with fireworks in stock announces a festival; on the day it fires them, residents and visiting families
 * gain fun; families from neighbouring towns go on trips to see it (owner story). */
function festival(w, t, list, count) {
  const d = w.day, s = w.seed;
  if (t.festivalDay === d) {
    const used = useStock(w, t, G.fireworks, FESTIVAL_USE * Q);
    const here = w.living.filter(n => (n.town === t.id && n.away < 0 && n.camp < 0) || (n.awayTo === t.id && n.trip === t.festivalEvent));
    for (const n of here) { n.fun = Math.min(1, n.fun + 0.6); addThought(n, "fireworks", d); }
    const visitors = here.filter(n => n.town !== t.id);
    for (const v of visitors) if (isAdult(w, v)) { const fee = Math.min(v.coin, 2); v.coin -= fee; t.treasury += fee; }
    t.showEvent = log(w, "festival", t.id, t.pyros || [], t.festivalEvent, "Fireworks over " + t.name + " for " + here.length + " people" + (visitors.length ? ", " + visitors.length + " of them visitors" : ""), {phase: "show", visitors: visitors.length, used: used / Q});
    t.festivalDay = -1; t.lastFestival = d;
    return;
  }
  if (t.festivalDay >= 0 || !count[J.pyrotechnist] || t.stock[G.fireworks] < FESTIVAL_STOCK * Q || d - (t.lastFestival ?? -99) < 4) return;
  t.festivalDay = d + FESTIVAL_NOTICE;
  t.pyros = list.filter(n => n.job === J.pyrotechnist).map(n => n.id);
  t.festivalEvent = log(w, "festival", t.id, t.pyros, -1, t.name + " announces a fireworks night in " + FESTIVAL_NOTICE + " days", {phase: "announce", day: t.festivalDay});
  for (const e of edgesOf(w, t.id)) {
    const o = w.towns[otherEnd(e, t.id)];
    const days = legDays(e);
    if (days > FESTIVAL_NOTICE || !o.alive) continue;
    for (const p of w.living) {
      if (p.town !== o.id || p.sex !== "f" || p.spouse < 0 || p.away >= 0 || p.camp >= 0 || !isAdult(w, p)) continue;
      const h = w.npcs[p.spouse];
      if (!h.alive || h.town !== o.id || h.away >= 0) continue;
      const kids = p.kids.map(id => w.npcs[id]).filter(k => k.alive && k.town === o.id && ageYears(w, k) < YOUTH_AGE);
      const fam = [p, h, ...kids];
      const fun = (p.fun + h.fun) / 2;
      if (fun > 0.55 || p.coin + h.coin < fam.length * 4 + 20) continue;
      if (rand(s, CH.trip, p.id, t.id, d) > 0.4) continue;
      const back = t.festivalDay + days;
      for (const m of fam) { m.away = back; m.awayTo = t.id; m.trip = t.festivalEvent; }
      log(w, "trip_start", o.id, fam.map(m => m.id), t.festivalEvent, "The " + h.fam + " family (" + fam.length + ") set out from " + o.name + " to see the fireworks in " + t.name, {to: t.id, family: fam.map(m => m.id), back});
    }
  }
}

// ---------------------------------------------------------------- needs and life

/** Command. Thoughts are timed mood modifiers (report section 4). */
function addThought(n, key, day) {
  const [v, days] = THOUGHT[key];
  n.thoughts = n.thoughts.filter(t => t.key !== key);
  n.thoughts.push({key, v, until: day + days});
}

/** Command. Needs decay and restore; health; mood. */
function needs(w, res) {
  const d = w.day;
  for (const t of w.towns) {
    const list = res[t.id];
    const beds = bedsOf(t);
    const pop = w.living.filter(n => n.town === t.id && n.camp < 0).length;
    const rest = pop ? Math.min(1, beds / pop) : 1;
    for (const n of list) {
      n.fun = Math.max(0, n.fun - FUN_DECAY);
      const famHere = (n.spouse >= 0 && w.npcs[n.spouse].town === t.id) || n.kids.some(id => w.npcs[id].alive && w.npcs[id].town === t.id);
      n.social += 0.2 * ((famHere ? 0.85 : 0.45) - n.social);
      if (n.hungry >= 2) n.health -= 0.15;
      else if (n.food > 0.6 && n.health < 1) n.health = Math.min(1, n.health + 0.05);
      if (n.cold) n.health -= 0.02;
      if (n.hungry === 1) addThought(n, "hungry", d);
      n.thoughts = n.thoughts.filter(th => th.until > d);
      let mood = 100 * (0.35 * n.food + 0.15 * rest + 0.2 * n.fun + 0.15 * n.social + 0.15 * Math.max(0, n.health));
      for (const th of n.thoughts) mood += th.v;
      n.mood = mood;
    }
  }
  // travellers return
  for (const n of w.living) {
    if (n.away >= 0 && n.away <= d && n.job !== J.trader && n.trip >= 0) {
      const host = n.awayTo;
      n.away = -1; n.awayTo = -1;
      if (n.sex === "f" && n.spouse >= 0) {
        const tr = w.towns[host];
        log(w, "trip_end", n.town, [n.id, n.spouse], tr.showEvent ?? n.trip, "The " + w.npcs[n.spouse].fam + " family came home to " + w.towns[n.town].name + " from the fireworks in " + tr.name, {from: host});
      }
      n.trip = -1;
    }
  }
}

/** Command. A person dies: inheritance (spouse, else children, else treasury), grief, performer and camp cleanup. */
function kill(w, n, cause, causeEvent) {
  if (!n.alive) return;
  n.alive = false; n.died = w.day; n.deathCause = cause;
  w.stats.deaths++;
  if (cause === "starvation") w.stats.starved++;
  const t = n.town >= 0 ? w.towns[n.town] : null;
  log(w, "died", n.town, [n.id], causeEvent ?? -1, nameOf(n) + " died (" + cause + ") at " + Math.floor(ageYears(w, n)) + (t ? " in " + t.name : ""), {cause, age: Math.floor(ageYears(w, n)), job: JOBS[n.job], skill: Math.floor(n.skill[n.job])});
  const sp = n.spouse >= 0 ? w.npcs[n.spouse] : null;
  const kids = n.kids.map(id => w.npcs[id]).filter(k => k.alive);
  if (sp && sp.alive) { sp.coin += n.coin; sp.spouse = -1; sp.widowed = w.day; addThought(sp, "grief", w.day); }
  else if (kids.length) { const share = Math.floor(n.coin / kids.length); kids.forEach((k, i) => (k.coin += share + (i === 0 ? n.coin - share * kids.length : 0))); }
  else if (t) t.treasury += n.coin;
  else if (w.towns.length) w.towns[0].treasury += n.coin; // a camp member with no heirs and no town: the coin goes to the first town (conservation)
  n.coin = 0;
  const heir = sp && sp.alive ? sp.id : kids.length ? kids[0].id : -1;
  for (const tw of w.towns) for (const lots of tw.lots) for (const lot of lots) if (lot[0] === n.id) lot[0] = heir;
  for (const k of kids) addThought(k, "griefChild", w.day);
  if (t && t.performer === n.id) t.performer = -1;
  if (n.camp >= 0) { const c = w.camps.find(c => c.id === n.camp); if (c) c.members = c.members.filter(id => id !== n.id); }
}

/** Command. Aging and death, marriages, births, coming of age. */
function life(w, res) {
  const s = w.seed, d = w.day;
  for (const n of w.living) {
    if (!n.alive) continue;
    const age = ageYears(w, n);
    let h = DEATH_BASE + (age > 30 ? DEATH_AGE * (age - 30) * (age - 30) : 0);
    if (n.frail) h *= 1.5;
    if (rand(s, CH.death, n.id, 0, d) < h / DAYS_PER_YEAR) { kill(w, n, "old age"); continue; }
    if (n.hungry >= STARVE_DAYS && rand(s, CH.death, n.id, 1, d) < STARVE_P) { kill(w, n, "starvation"); continue; }
    if (n.health <= 0) { kill(w, n, n.hungry ? "starvation" : "sickness"); continue; }
    if (Math.floor(age) === ADULT_AGE && Math.floor(ageYears(w, n) - 1 / DAYS_PER_YEAR) === ADULT_AGE - 1) {
      // coming of age: parents give a start in life
      for (const id of [n.mother, n.father]) {
        const p = id >= 0 ? w.npcs[id] : null;
        if (p && p.alive) { const gift = Math.floor(p.coin * 0.15); p.coin -= gift; n.coin += gift; }
      }
    }
  }
  for (const t of w.towns) {
    const list = res[t.id].filter(n => n.alive);
    if (!list.length) continue;
    const beds = bedsOf(t);
    const pop = w.living.filter(n => n.alive && n.town === t.id && n.camp < 0).length;
    const foodUnits = FOODS.reduce((a, g) => a + t.stock[g] / Q * GOOD[GOODS[g]].food, 0);
    const foodF = Math.min(1, foodUnits / Math.max(1, pop) / 3);
    const bedF = beds > pop ? 1 : 0.3;
    for (const n of list) {
      if (n.sex !== "f" || !n.alive) continue;
      const age = ageYears(w, n);
      if (n.spouse < 0 && age >= ADULT_AGE && age < 50 && rand(s, CH.marry, n.id, 0, d) < MARRY_RATE / DAYS_PER_YEAR) marry(w, t, n, list);
      if (n.spouse >= 0 && age >= FERTILE[0] && age <= FERTILE[1]) {
        const h = w.npcs[n.spouse];
        if (!h.alive || h.town !== t.id || h.away >= 0) continue;
        const kids = n.kids.filter(id => w.npcs[id].alive).length;
        const p = BIRTH_RATE / DAYS_PER_YEAR * foodF * bedF * (n.mood > 45 ? 1 : 0.5) / (1 + 0.4 * kids);
        if (rand(s, CH.birth, n.id, 0, d) < p) {
          const baby = newNpc(w, t.id, rand(s, CH.birth, n.id, 1, d) < 0.5 ? "f" : "m", 0, h.fam, n.id, h.id);
          baby.born = d;
          n.kids.push(baby.id); h.kids.push(baby.id);
          w.living.push(baby);
          w.stats.births++;
          addThought(n, "born", d); addThought(h, "born", d);
          log(w, "born", t.id, [baby.id, n.id, h.id], -1, baby.name + " " + baby.fam + " was born in " + t.name, {});
        }
      }
    }
  }
}

/** Command. An unmarried woman marries a suitable man of her town, or of a neighbouring town who moves to hers. */
function marry(w, t, n, list) {
  const age = ageYears(w, n);
  const ok = m => m.alive && m.sex === "m" && m.spouse < 0 && m.camp < 0 && isAdult(w, m) && Math.abs(ageYears(w, m) - age) <= MARRY_GAP && !kin(w, n, m);
  let cands = list.filter(ok);
  let moved = false;
  if (!cands.length && rand(w.seed, CH.marry, n.id, 1, w.day) < 0.3) {
    const near = new Set(edgesOf(w, t.id).map(e => otherEnd(e, t.id)));
    cands = w.living.filter(m => near.has(m.town) && m.away < 0 && ok(m));
    moved = true;
  }
  if (!cands.length) return;
  const m = cands[Math.floor(rand(w.seed, CH.marry, n.id, 2, w.day) * cands.length)];
  const ev = log(w, "married", t.id, [n.id, m.id], -1, nameOf(n) + " married " + nameOf(m) + (moved ? " of " + w.towns[m.town].name : ""), {});
  if (moved) moveHousehold(w, m, t, ev, "married");
  n.spouse = m.id; m.spouse = n.id;
  n.fam = m.fam;
  addThought(n, "married", w.day); addThought(m, "married", w.day);
}

/** Command. Moves a person with their spouse and young children to another town. */
function moveHousehold(w, n, to, cause, why) {
  const from = n.town;
  const fam = [n];
  if (n.spouse >= 0 && w.npcs[n.spouse].alive && w.npcs[n.spouse].town === from) fam.push(w.npcs[n.spouse]);
  for (const p of fam.slice()) for (const id of p.kids) { const k = w.npcs[id]; if (k.alive && k.town === from && ageYears(w, k) < ADULT_AGE && !fam.includes(k)) fam.push(k); }
  for (const m of fam) { m.town = to.id; if (w.towns[from] && w.towns[from].performer === m.id) w.towns[from].performer = -1; }
  log(w, "moved", to.id, fam.map(m => m.id), cause ?? -1, nameOf(n) + (fam.length > 1 ? " and family (" + fam.length + ")" : "") + " moved from " + (w.towns[from] ? w.towns[from].name : "?") + " to " + to.name + " (" + why + ")", {from, to: to.id, why});
}

// ---------------------------------------------------------------- choices

/** Query. Expected daily income of job j for person n in town t (prices smoothed: the expectation lag that damps cobwebs). */
export function expected(w, t, n, j, count, list) {
  const spec = JOB[JOBS[j]];
  if (j === J.idle) return 0;
  if (spec.service) {
    if (j === J.builder) return (count[J.builder] < t.builderNeed + (n.job === J.builder ? 1 : 0) ? t.builderWage : 0) * skillFactor(n.skill[j]) / skillFactor(30);
    if (j === J.guard) return count[J.guard] < t.guardSlots + (n.job === J.guard ? 1 : 0) ? t.builderWage * GUARD_WAGE_MULT : 0;
    if (j === J.trader) {
      const model = arbitrage(w, t, count[J.trader] - (n.job === J.trader ? 1 : 0));
      return count[J.trader] ? 0.6 * t.incomeEma[J.trader] + 0.4 * model : model; // realized trips correct the model
    }
    if (j === J.musician) {
      const hall = t.venue >= 0;
      return (t.performer === n.id ? Math.max(t.incomeEma[J.musician], 4) : hall ? 1 + n.skill[j] / 25 : 0.5 + n.skill[j] / 50);
    }
    return 0;
  }
  let wp = spec.bldg ? workplace(t, spec.bldg) : {mult: 1, tier: 1};
  if (spec.bldg) {
    const workers = count[j] + (n.job === j ? 0 : 1);
    if (workers > wp.slots) {
      if (n.job !== j) t.slotWanted[j] = (t.slotWanted[j] || 0) + 1;
      // the average worker: some in slots, the rest by hand
      wp = {mult: (wp.slots * wp.mult + (workers - wp.slots) * HAND_MULT) / workers, tier: Math.max(1, wp.tier)};
    }
  }
  if (spec.site && t.res[spec.site] < 0.05) return 0;
  let y = yieldOf(w, t, n, j, wp);
  // inputs limit output: a worker can count on a share of what is in stock and what flows in each day
  for (const [g, r] of inputsOf(t, j, wp)) y = Math.min(y, (t.stock[g] / Q / 3 + t.supplyEma[g]) / r / (count[j] + (n.job === j ? 0 : 1)));
  if (j === J.scribe) {
    const lib = [t, ...edgesOf(w, t.id).map(e => w.towns[otherEnd(e, t.id)])].find(o => o.bounties.some(b => b.kind === "book" && !b.filled));
    const value = lib ? GOOD.books.base * 1.3 : projected(t, G.books, n.job === j ? 0 : y) * (1 - SPREAD / 2);
    const legacy = ageYears(w, n) >= ELDER_AGE && Math.max(...n.skill) >= 40 ? 1.6 : 1; // an old master wants to leave a book
    return (y * value - y * 2 * askEma(t, G.paper)) * legacy;
  }
  const extra = n.job === j ? 0 : y;
  let v = y * projected(t, G[spec.out], extra) * (1 - SPREAD / 2) * sellShare(t, G[spec.out], extra);
  for (const [g, r] of inputsOf(t, j, wp)) v -= y * r * askEma(t, g);
  if (spec.tools) v -= TOOL_WEAR * askEma(t, G.tools);
  // what the town's workers of this job really earned corrects the model (sales lag, stale prices)
  return count[j] > (n.job === j ? 1 : 0) ? 0.5 * v + 0.5 * t.incomeEma[j] : v;
}

/**
 * Query. Expected price of good g once `extra` more units a day are made here: half the smoothed price now, half the price the flow balance
 * (supply / demand) points to. This is what keeps a whole town from switching to the job with today's best price (report 1.4, cobweb).
 */
function projected(t, g, extra) {
  const D = Math.max(t.demandEma[g], DEMAND_FLOOR[GOODS[g]] * Math.max(1, t.popNow || 1), 0.01);
  const stockLater = Math.max(0, t.stock[g] / Q + HORIZON * (t.supplyEma[g] + extra - D));
  return 0.5 * t.priceEma[g] + 0.5 * GOOD[GOODS[g]].base * priceFactor(stockLater / D / GOOD[GOODS[g]].cover);
}

/** Query. Share of output that sells when `extra` more units a day are made (consignment: only what buyers take is paid). */
function sellShare(t, g, extra) {
  const D = Math.max(t.demandEma[g], DEMAND_FLOOR[GOODS[g]] * Math.max(1, t.popNow || 1), 0.01);
  const S = t.supplyEma[g] + extra;
  return S <= D ? 1 : D / S;
}

/**
 * Query. Coin a day the town's traders could make together from price gaps to neighbours (both directions, as far as the far town buys and
 * this one has stock); a new trader gets a share of it, so trading saturates instead of everyone becoming a trader.
 */
export function arbitrage(w, t, traders) {
  let pool = 0, single = 0;
  for (const e of edgesOf(w, t.id)) {
    const o = w.towns[otherEnd(e, t.id)];
    if (!o.alive) continue;
    const known = t.news[o.id] ? t.news[o.id].price : o.price;
    const days = legDays(e) * 2, kg = carryKg(e);
    let bestOut = 0, bestBack = 0;
    for (let g = 0; g < GOODS.length; g++) {
      if (g === G.books) continue;
      const perTrip = kg / GOOD[GOODS[g]].kg;
      const out = known[g] * (1 - SPREAD / 2) - ask(t, g);
      if (out > 0) {
        const vol = Math.min(Math.max(o.demandEma[g], 0.2), t.stock[g] / Q / 5);
        pool += out * vol;
        bestOut = Math.max(bestOut, out * Math.min(perTrip, t.stock[g] / Q / 2));
      }
      const back = t.price[g] * (1 - SPREAD / 2) - known[g] * (1 + SPREAD / 2);
      if (back > 0) {
        const vol = Math.min(Math.max(t.demandEma[g], 0.2), o.stock[g] / Q / 5);
        pool += back * vol;
        bestBack = Math.max(bestBack, back * Math.min(perTrip, o.stock[g] / Q / 2));
      }
    }
    single = Math.max(single, (bestOut + bestBack) / days);
  }
  // a new trader gets a share of the pool, never more than one trader's carry per round trip allows
  return Math.min(pool * 0.7 / (traders + 1), single * 0.7);
}

/** Command. Job reviews (staggered), migration reviews, desperate people joining camps. */
function choices(w, res, counts) {
  const s = w.seed, d = w.day;
  for (const t of w.towns) t.slotWanted = {};
  for (const t of w.towns) {
    const list = res[t.id];
    const count = counts[t.id];
    for (const n of list) {
      if (!n.alive) continue;
      const age = ageYears(w, n);
      if (age < YOUTH_AGE) continue;
      const fresh = n.job === J.idle;
      if (!fresh && rand(s, CH.review, n.id, 0, d) >= REVIEW_P) continue;
      // the current job is judged half by what this person really earned in it lately (a trader with no coin to buy cargo earns nothing)
      const model = expected(w, t, n, n.job, count, list);
      const cur = n.jobDays >= 4 ? 0.5 * model + 0.5 * n.incEma : model;
      let best = n.job, bestV = cur;
      for (let j = 0; j < JOBS.length; j++) {
        if (j === n.job) continue;
        // what neighbours in that job really earn beats the model when there are enough of them; an empty job is a guess, discounted
        const m = expected(w, t, n, j, count, list), seen = count[j] >= SEEN_WORKERS;
        const v = (seen ? REALIZED_W * t.incomeEma[j] + (1 - REALIZED_W) * m : GUESS_W * m) * (1 + 0.15 * (rand(s, CH.job, n.id, j, d) - 0.5));
        if (v > bestV) { bestV = v; best = j; }
      }
      if (best !== n.job && bestV > cur * (1 + SWITCH_EDGE) + 0.5) {
        const was = n.job;
        count[was]--; count[best]++;
        n.job = best; n.retool = fresh ? 0 : SWITCH_DAYS; n.jobDays = 0; n.incEma = 0;
        if (n.skill[best] < 1 && n.mother >= 0) { const p = w.npcs[n.mother]; if (p.skill[best] > 20) n.skill[best] = 5; }
        log(w, "job_change", t.id, [n.id], -1, nameOf(n) + " of " + t.name + " became a " + JOBS[best] + (fresh ? "" : " (was " + JOBS[was] + ")"), {from: JOBS[was], to: JOBS[best], expected: Math.round(bestV)});
        if (JOB[JOBS[best]].tools) n.toolLife = Math.max(n.toolLife, 0);
      }
    }
    // migration: households look at neighbouring towns
    for (const n of list) {
      if (!n.alive || !isAdult(w, n) || n.town !== t.id) continue;
      if (n.sex === "f" && n.spouse >= 0) continue; // the household decides once (through the husband)
      if (rand(s, CH.move, n.id, 0, d) >= MOVE_P * (n.wanderer ? 2 : 1)) continue;
      const here = attract(w, t, n);
      let best = null, bestV = here;
      for (const e of edgesOf(w, t.id)) {
        const o = w.towns[otherEnd(e, t.id)];
        if (!o.alive) continue;
        const size = 1 + (n.spouse >= 0 ? 1 : 0) + n.kids.filter(id => w.npcs[id].alive && ageYears(w, w.npcs[id]) < ADULT_AGE).length;
        const pop = w.living.filter(m => m.town === o.id && m.alive).length;
        if (bedsOf(o) - pop < size) continue;
        const v = attract(w, o, n) - legDays(e);
        if (v > bestV) { bestV = v; best = o; }
      }
      if (best && bestV > here * (1 + MOVE_EDGE) + 2) {
        const why = n.job === J.builder && best.builderNeed > 0 ? "builder wanted" : "better prospects";
        moveHousehold(w, n, best, best.lastDisaster ?? -1, why);
      }
    }
  }
}

/** Query. How attractive a town looks to a person: their best expected income there, food prices, and safety. */
function attract(w, t, n) {
  const count = new Array(JOBS.length).fill(0);
  for (const m of w.living) if (m.town === t.id && m.alive && m.camp < 0) count[m.job]++;
  let best = 0;
  for (let j = 0; j < JOBS.length; j++) {
    if (j === J.idle) continue;
    const v = j === n.job ? expected(w, t, n, j, count, null) : expected(w, t, n, j, count, null) * 0.8;
    if (v > best) best = v;
  }
  const foodCost = Math.min(...FOODS.map(g => t.priceEma[g] / GOOD[GOODS[g]].food));
  return best - foodCost - t.threat * 0.3;
}

// ---------------------------------------------------------------- camps (bandits / pirates)

/** Command. Desperate people leave town for a camp on the busiest road; camps eat from loot, shrink when poor, get cleared by guards. */
function camps(w) {
  const s = w.seed, d = w.day;
  for (const n of w.living) {
    if (!n.alive || n.camp >= 0 || n.town < 0 || n.away >= 0 || !isAdult(w, n) || ageYears(w, n) > 50) continue;
    if (n.mood >= 30 || n.lastIncome > 1 || (n.spouse >= 0 && !n.greedy)) continue;
    const p = CAMP_P * (n.greedy ? 2 : 1) * (n.brave ? 1.5 : 1);
    if (rand(s, CH.camp, n.id, 0, d) >= p) continue;
    const edges = edgesOf(w, n.town).filter(e => w.towns[otherEnd(e, n.town)].alive).sort((a, b) => b.trafficEma - a.trafficEma || a.id - b.id);
    if (!edges.length || edges[0].trafficEma < 1) continue;
    const e = edges[0];
    let camp = w.camps.find(c => c.edge === e.id && c.members.length);
    const from = n.town;
    if (!camp) {
      camp = {id: w.nextCamp = (w.nextCamp ?? 0) + 1, edge: e.id, members: [], origins: [], loot: new Array(GOODS.length).fill(0), raids: 0, founded: d, event: -1};
      w.camps.push(camp);
      camp.event = log(w, "camp_formed", from, [n.id], -1, nameOf(n) + " left " + w.towns[from].name + " and started a " + (e.water ? "pirate" : "bandit") + " camp on the road to " + w.towns[otherEnd(e, from)].name, {camp: camp.id, edge: e.id, water: e.water});
    }
    camp.members.push(n.id);
    if (!camp.origins.includes(from)) camp.origins.push(from);
    n.camp = camp.id; n.campFrom = from; n.town = -1; n.job = J.idle;
  }
  for (const c of w.camps) {
    if (!c.members.length) continue;
    // camp members eat from their loot; hungry camps break up
    let food = 0;
    for (const g of FOODS) food += c.loot[g] / Q * GOOD[GOODS[g]].food;
    const need = c.members.length * 0.8;
    let short = need;
    for (const g of FOODS) {
      if (short <= 0) break;
      const take = Math.min(c.loot[g], Math.ceil(short / GOOD[GOODS[g]].food * Q));
      c.loot[g] -= take; w.ledger.used[g] += take;
      short -= take / Q * GOOD[GOODS[g]].food;
    }
    // sell some non-food loot to buy food is not modelled: they forage instead (garden-like floor)
    const e = w.edges[c.edge];
    for (const id of c.members.slice()) {
      const m = w.npcs[id];
      if (short > 0 && rand(s, CH.camp, m.id, 1, d) < 0.04) {
        c.members = c.members.filter(x => x !== id);
        const home = w.towns[m.campFrom].alive ? w.towns[m.campFrom] : w.towns[e.a];
        m.camp = -1; m.town = home.id;
        log(w, "moved", home.id, [m.id], c.event, nameOf(m) + " gave up the camp life and came back to " + home.name, {why: "left camp", from: -1, to: home.id});
      }
    }
    // guards of the towns at both ends try to clear the camp
    for (const tid of [e.a, e.b]) {
      if (!c.members.length) break;
      const t = w.towns[tid];
      const guards = w.living.filter(g => g.alive && g.town === tid && g.job === J.guard && g.away < 0);
      if (!guards.length) continue;
      const power = guards.reduce((a, g) => a + skillFactor(g.skill[J.guard]), 0);
      if (rand(s, CH.camp, c.id, tid, d) < power / (power + c.members.length * 1.5) * 0.12) clearCamp(w, c, t, guards);
    }
  }
  w.camps = w.camps.filter(c => c.members.length);
}

/** Command. Guards clear a camp: loot back into the town's stock, some outlaws die, the rest go home; the guard bounty pays out. */
function clearCamp(w, c, t, guards) {
  const ev = log(w, "camp_cleared", t.id, guards.map(g => g.id), c.event, "Guards of " + t.name + " cleared the camp on the road to " + w.towns[otherEnd(w.edges[c.edge], t.id)].name, {camp: c.id, raids: c.raids});
  for (let g = 0; g < GOODS.length; g++) { sell(w, t, -1, g, c.loot[g]); c.loot[g] = 0; }
  for (const id of c.members.slice()) {
    const m = w.npcs[id];
    if (rand(w.seed, CH.camp, m.id, 9, w.day) < 0.4) kill(w, m, "fight", ev);
    else { m.camp = -1; m.town = w.towns[m.campFrom].alive ? m.campFrom : t.id; }
  }
  c.members = [];
  const bo = t.bounties.find(b => b.kind === "guard" && !b.filled);
  if (bo) {
    bo.filled = w.day; bo.filler = guards[0].id;
    const share = Math.floor(bo.escrow / guards.length);
    guards.forEach((g, i) => (g.coin += share + (i === 0 ? bo.escrow - share * guards.length : 0)));
    bo.escrow = 0;
    log(w, "bounty_filled", t.id, guards.map(g => g.id), bo.event, "The guard bounty of " + t.name + " was paid out", {bounty: bo.id, kind: "guard"});
  }
  t.raidLoss *= 0.3;
}

// ---------------------------------------------------------------- town planning

/** Command. Posts a bounty with its reward held in escrow (taken from the treasury now, so money stays conserved). */
function postBounty(w, t, spec, text, cause) {
  const reward = Math.min(spec.reward, Math.max(0, t.treasury));
  if (reward <= 0) return null;
  t.treasury -= reward;
  const bo = {id: ++t.lastBountyId, town: t.id, kind: spec.kind, good: spec.good ?? -1, qty: spec.qty ?? 0, reward, escrow: reward, posted: w.day,
    expires: w.day + (spec.days ?? BOUNTY_DAYS), filled: -1, filler: -1, text, event: -1};
  bo.filled = 0; bo.filled = false;
  bo.event = log(w, "bounty_posted", t.id, [], cause, text + " (reward " + reward + ")", {bounty: bo.id, kind: spec.kind, good: spec.good >= 0 ? GOODS[spec.good] : null, reward});
  t.bounties.push(bo);
  return bo;
}

/** Command. A town's daily decisions: prices, stage, builder wage, bounties, guards, which project to start, roads, founding. */
function plan(w, t, list, count) {
  if (!t.alive) return;
  const d = w.day, pop = list.length + w.living.filter(n => n.alive && n.town === t.id && n.away >= 0 && n.camp < 0).length;
  if (pop === 0) {
    t.alive = false;
    log(w, "town_abandoned", t.id, [], -1, t.name + " is empty now", {});
    for (const bo of t.bounties) if (!bo.filled) { t.treasury += bo.escrow; bo.escrow = 0; bo.filled = d; }
    // the treasury and stock wait for resettlers (stay in the town record: conservation)
    return;
  }
  t.popNow = pop;
  // prices from cover
  for (let g = 0; g < GOODS.length; g++) {
    const floor = DEMAND_FLOOR[GOODS[g]] * pop;
    t.demandEma[g] += EMA * (t.soldToday[g] / Q - t.demandEma[g]);
    t.supplyEma[g] += EMA * (t.madeToday[g] / Q - t.supplyEma[g]);
    const cover = t.stock[g] / Q / Math.max(floor, t.demandEma[g], 0.01);
    t.price[g] = GOOD[GOODS[g]].base * priceFactor(cover / GOOD[GOODS[g]].cover);
    t.priceEma[g] += EMA * (t.price[g] - t.priceEma[g]);
  }
  // stage with hysteresis
  let st = t.stage;
  while (st < STAGE_AT.length - 1 && pop >= STAGE_AT[st + 1]) st++;
  while (st > 0 && pop < STAGE_AT[st] * STAGE_DOWN) st--;
  if (st !== t.stage) {
    log(w, "stage_change", t.id, [], -1, t.name + " is now a " + ["hamlet", "village", "town", "city"][st], {from: t.stage, to: st});
    t.stage = st;
  }
  // bounties expire
  for (const bo of t.bounties) if (!bo.filled && bo.expires <= d && bo.kind !== "book" && bo.kind !== "guard") { t.treasury += bo.escrow; bo.escrow = 0; bo.filled = true; bo.expired = true; }
  t.bounties = t.bounties.filter(bo => !bo.filled || d - (bo.filled === true ? bo.posted : bo.filled) < 4);
  // food shortage bounty (S9)
  const foodUnits = FOODS.reduce((a, g) => a + t.stock[g] / Q * GOOD[GOODS[g]].food, 0);
  if (foodUnits < pop * 1.5 && !t.bounties.some(b => b.kind === "deliver" && !b.filled && FOODS.includes(b.good))) {
    const g = t.res.fertile > 0.4 ? G.grain : G.fish;
    const cheapest = FOODS.slice().sort((a, b) => t.price[a] / GOOD[GOODS[a]].food - t.price[b] / GOOD[GOODS[b]].food || a - b)[0];
    const qty = Math.ceil(pop * 3 / GOOD[GOODS[cheapest]].food) * Q;
    const ev = log(w, "shortage", t.id, [], -1, t.name + " is running out of food (" + foodUnits.toFixed(0) + " meals for " + pop + " people)", {food: foodUnits});
    postBounty(w, t, {kind: "deliver", good: cheapest, qty, reward: Math.round(GOOD[GOODS[cheapest]].base * 0.8 * qty / Q)}, t.name + " wants " + (qty / Q) + " " + GOODS[cheapest] + ": food is short", ev);
    void g;
  }
  // guards: raids and zombie nights raise the guard posts; they fall back slowly
  t.raidLoss *= 0.985; t.zombieLoss *= 0.97; t.threat *= 0.97;
  const want = Math.min(Math.ceil(pop / 8), Math.round(t.raidLoss / 60 + t.zombieLoss / 2));
  if (want > t.guardSlots) {
    t.guardSlots = want;
    if (!t.bounties.some(b => b.kind === "guard" && !b.filled) && t.raidLoss > 30) {
      postBounty(w, t, {kind: "guard", reward: Math.round(20 + t.raidLoss / 4), days: 999}, "Guards wanted in " + t.name + ": the roads are not safe", w.events.findLastIndex(e => e.kind === "raid" && e.town === t.id));
    }
  } else if (want < t.guardSlots && d % 6 === 0) t.guardSlots--;
  // builder wage and need: base on what producers earn, raised by the backlog
  const prodIncome = [];
  for (let j = 0; j < JOBS.length; j++) if (!JOB[JOBS[j]].service && count[j]) prodIncome.push(t.incomeEma[j]);
  prodIncome.sort((a, b) => a - b);
  const median = Math.max(3, prodIncome[prodIncome.length >> 1] || 3);
  let backlog = 0;
  for (const p of t.projects) backlog += p.labor - p.done;
  t.builderNeed = Math.ceil(backlog / 8);
  const rush = t.projects.some(p => p.urgent) ? 1.5 : 1;
  const surplus = Math.max(0, t.treasury - pop * TREASURY_RESERVE);
  t.builderWage = Math.max(2, Math.round(Math.min(median * 1.1 * rush * (1 + backlog / 200) + surplus * 0.02 / Math.max(1, count[J.builder]),
    t.treasury / Math.max(4, count[J.builder] * 6))));
  granary(w, t, pop, surplus);
  const excess = t.treasury - pop * TREASURY_RESERVE * 2;
  const adults = list.filter(n => isAdult(w, n));
  if (excess > adults.length && adults.length) {
    const each = Math.floor(excess * DIVIDEND / adults.length);
    for (const n of adults) n.coin += each;
    t.treasury -= each * adults.length;
  }
  if (rush > 1 && !t.bounties.some(b => b.kind === "repair" && !b.filled) && t.lastDisaster !== undefined && d - w.events[t.lastDisaster].day < 3) {
    postBounty(w, t, {kind: "repair", reward: Math.round(15 + backlog), days: 12}, "Builders wanted in " + t.name + " to rebuild after the " + (w.events[t.lastDisaster].data.hazard), t.lastDisaster);
  }
  for (const bo of t.bounties) if (bo.kind === "repair" && !bo.filled && !t.projects.some(p => p.urgent)) {
    const bs = list.filter(n => n.job === J.builder);
    bo.filled = d; bo.filler = bs.length ? bs[0].id : -1;
    if (bs.length) { const share = Math.floor(bo.escrow / bs.length); bs.forEach((b, i) => (b.coin += share + (i === 0 ? bo.escrow - share * bs.length : 0))); }
    else t.treasury += bo.escrow;
    bo.escrow = 0;
    log(w, "bounty_filled", t.id, bs.map(b => b.id), bo.event, t.name + " is rebuilt; the repair bounty is paid to its builders", {bounty: bo.id, kind: "repair"});
  }
  reserve(w, t);
  const repairWaiting = t.buildings.some(b => b.destroyed && !t.projects.some(p => p.building === b.id));
  if (repairWaiting || t.projects.filter(p => p.type !== "road").length < 2) chooseProject(w, t, pop, count); // repairs never wait behind a full queue
  if (t.treasury > pop * RESERVE_PER_HEAD && !t.projects.some(p => p.urgent)) roadWork(w, t, (p, text) => { p.event = log(w, "build_started", t.id, [], -1, text, {type: p.type, kind: p.kind}); p.done = 0; p.reserved = false; t.projects.push(p); return p; });
  if (d % 3 === t.id % 3) found(w, t, pop, list);
}

/** Command. With coin above its reserve the town buys food from sellers' lots into its own granary (up to GRANARY_DAYS of food): a standing
 * bid that pays farmers and fishers and keeps relief food for bad days (report 3.5, economy note 9.2). */
function granary(w, t, pop, surplus) {
  if (surplus <= 0) return;
  let held = 0;
  for (const g of FOODS) for (const lot of t.lots[g]) if (lot[0] < 0) held += lot[1] / Q * GOOD[GOODS[g]].food;
  let want = Math.min(pop * GRANARY_DAYS - held, pop);
  for (const g of FOODS) {
    if (want <= 0) break;
    const q = Math.min(Math.ceil(want / GOOD[GOODS[g]].food * Q), t.stock[g]);
    const cost = Math.ceil(bid(t, g) * q / Q);
    if (q <= 0 || cost > surplus) continue;
    const {taken, paid} = takeLots(w, t, g, q, true);
    t.treasury -= paid;
    sell(w, t, -1, g, taken);
    t.soldToday[g] += taken;
    want -= taken / Q * GOOD[GOODS[g]].food;
  }
}

/**
 * Command. Buys materials for queued projects in order, a little at a time (the treasury pays the sellers at once,
 * so a sawyer is paid for the first planks, not when twenty have piled up). A project with all its materials is
 * ready for builders. A repair still missing materials posts a deliver bounty for the rest.
 */
function reserve(w, t) {
  const order = t.projects.filter(p => p.urgent).concat(t.projects.filter(p => !p.urgent));
  for (const p of order) {
    if (p.reserved) continue;
    p.got ||= {};
    let ok = true;
    for (const g in p.cost) {
      const miss = p.cost[g] * Q - (p.got[g] || 0);
      if (miss <= 0) continue;
      const q = Math.min(miss, t.stock[G[g]]);
      if (q > 0) p.got[g] = (p.got[g] || 0) + useStock(w, t, G[g], q);
      const left = p.cost[g] * Q - (p.got[g] || 0);
      if (left <= 0) continue;
      ok = false;
      t.soldToday[G[g]] += Math.min(left, Q * 10) / 4; // a waiting project is demand the price should see
      if (p.urgent && !t.bounties.some(b => b.kind === "deliver" && b.good === G[g] && !b.filled)) {
        postBounty(w, t, {kind: "deliver", good: G[g], qty: left, reward: Math.round(GOOD[g].base * 0.6 * left / Q)}, t.name + " needs " + Math.ceil(left / Q) + " " + g + " to rebuild", p.event);
      }
    }
    if (ok) { p.reserved = true; continue; }
    if (p.urgent) break; // repairs first: do not let later projects take the stone
  }
}

/** Command. Picks the next project by urgency: repairs > housing > crowded workplaces > institutions > walls > roads. */
function chooseProject(w, t, pop, count) {
  const busy = new Set(t.projects.map(p => p.building).filter(b => b !== undefined));
  const free = t.plotCap - plotsUsed(t) - t.projects.filter(p => p.newPlots).reduce((a, p) => a + p.newPlots, 0);
  const add = (p, text) => { p.event = log(w, "build_started", t.id, [], p.cause ?? -1, text, {type: p.type, kind: p.kind}); p.done = 0; p.reserved = false; t.projects.push(p); return p; };
  // 1. repairs
  const broken = t.buildings.find(b => b.destroyed && !busy.has(b.id));
  if (broken) {
    const fireKind = FIRE_KINDS.has(broken.kind) || broken.kind === "house";
    const brick = fireKind && broken.tier === 1 && t.treasury > 60 + 20 * pop / 10 && inStock(t, specOf(broken.kind, 2).cost);
    const tier = brick ? 2 : broken.tier; // rebuild in brick when it can (owner); only with the materials on hand, or it waits forever
    const spec = specOf(broken.kind, tier);
    add({type: "building", building: broken.id, kind: broken.kind, tier, cost: spec.cost, labor: spec.labor, urgent: true, cause: t.lastDisaster}, t.name + " starts rebuilding its " + broken.kind);
    return;
  }
  // 2. housing
  const beds = bedsOf(t) + t.projects.filter(p => p.kind === "house").reduce((a, p) => a + HOUSE[p.tier].beds, 0);
  if (beds < pop + 3) {
    if (free >= 1) return addBuilding(w, t, "house", t.treasury > pop * 25 && inStock(t, HOUSE[2].cost) ? 2 : 1, add, "more beds");
    if (upgrade(w, t, "house", busy, add)) return;
    return ring(w, t, add);
  }
  // 3. a workplace people queue for
  let wantJ = -1, wantN = 0;
  for (const j in t.slotWanted) if (t.slotWanted[j] > wantN && JOB[JOBS[j]].bldg) { wantN = t.slotWanted[j]; wantJ = +j; }
  if (wantJ >= 0 && wantN >= 1) {
    const kind = JOB[JOBS[wantJ]].bldg;
    if (free >= 1 && (!workplace(t, kind).slots || free >= 3)) return addBuilding(w, t, kind, 1, add, "workers want to be " + JOBS[wantJ] + "s");
    if (upgrade(w, t, kind, busy, add)) return;
    if (free < 1) return ring(w, t, add);
  }
  // 4. institutions
  if (t.stage >= INSTITUTION.tavern.stage && t.venue < 0 && free >= 1) return addBuilding(w, t, "tavern", 1, add, "a place for music");
  if (t.stage >= INSTITUTION.library.stage && !t.buildings.some(b => b.kind === "library") && free >= 2 && t.treasury > pop * 15) return addBuilding(w, t, "library", 1, add, "a library");
  if (t.stage >= INSTITUTION.hall.stage && t.venue >= 0 && t.buildings[t.venue].kind === "tavern" && free >= 1 && t.treasury > pop * 25 && !busy.has(t.venue)) {
    const spec = INSTITUTION.hall;
    add({type: "building", building: t.venue, kind: "hall", tier: 2, cost: spec.cost, labor: spec.labor, newPlots: 1}, t.name + " starts a concert hall in place of its tavern");
    return;
  }
  // 5. walls against zombie nights
  if (t.zombieLoss > 2.5 && t.rings < 3) return ring(w, t, add);
}

/** Query. True when the town's market holds every material of a cost table ({plank: 20, ...}). */
function inStock(t, cost) {
  for (const g in cost) if (t.stock[G[g]] < cost[g] * Q) return false;
  return true;
}

/** Pure function. Cost and labor of a building kind at a tier. */
function specOf(kind, tier) {
  if (kind === "house") return HOUSE[tier];
  if (INSTITUTION[kind]) return INSTITUTION[kind];
  return TIER[tier];
}

/** Command. Queues a new building on a free plot. */
function addBuilding(w, t, kind, tier, add, why) {
  const b = {id: t.buildings.length, kind, tier, done: false, destroyed: false, progress: 0};
  t.buildings.push(b);
  const spec = specOf(kind, tier);
  add({type: "building", building: b.id, kind, tier, cost: spec.cost, labor: spec.labor}, t.name + " starts a " + (tier > 1 ? "tier " + tier + " " : "") + kind + " (" + why + ")");
  return true;
}

/** Command. Upgrades the lowest-tier building of a kind when the plots allow; returns false if none can be. */
function upgrade(w, t, kind, busy, add) {
  const free = t.plotCap - plotsUsed(t);
  const cands = t.buildings.filter(b => b.kind === kind && b.done && !b.destroyed && b.tier < 3 && !busy.has(b.id)).sort((a, b) => a.tier - b.tier || a.id - b.id);
  for (const b of cands) {
    const next = b.tier + 1;
    const extra = (kind === "house" ? HOUSE[next].plots - HOUSE[b.tier].plots : TIER[next].plots - TIER[b.tier].plots);
    if (extra > free) continue;
    const spec = specOf(kind, next);
    add({type: "building", building: b.id, kind, tier: next, cost: spec.cost, labor: spec.labor, upgrade: true, newPlots: extra}, t.name + " starts upgrading a " + kind + " to tier " + next + " (no free land)");
    return true;
  }
  return false;
}

/** Command. Queues a new wall ring: more plots and fewer zombie nights; stone grows with the square root of the town's area. */
function ring(w, t, add) {
  if (t.projects.some(p => p.type === "ring")) return;
  const root = Math.sqrt(t.plotCap);
  add({type: "ring", cost: {stone: Math.round(RING_STONE_PER_ROOT * root), plank: Math.round(root * 4)}, labor: RING_LABOR_PER_ROOT * root, kind: "wall"},
    t.name + " starts wall ring " + (t.rings + 1) + " (" + (t.zombieLoss > 2.5 ? "zombie nights" : "the town is full") + ")");
}

/** Command. Commissions the next stretch (up to 4 segments, one stage step) of the most used unfinished road, from this town's end. */
function roadWork(w, t, add) {
  if (t.projects.some(p => p.type === "road")) return;
  let pick = null, score = 0;
  for (const e of edgesOf(w, t.id)) {
    const prog = roadProgress(e);
    if (prog >= 1 || !w.towns[otherEnd(e, t.id)].alive) continue;
    const sc = (e.trafficEma + 2) * (1.2 - prog);
    if (sc > score) { score = sc; pick = e; }
  }
  if (!pick) return;
  const e = pick, n = e.stage.length;
  const fromA = e.a === t.id;
  const order = [];
  for (let k = 0; k < n; k++) order.push(fromA ? k : n - 1 - k);
  const first = order.find(k => e.stage[k] < 5);
  if (first === undefined) return;
  const to = e.stage[first] + 1;
  const segs = order.filter(k => e.stage[k] === to - 1).slice(0, 4);
  let stone = 0, plank = 0;
  for (const k of segs) { stone += SEG_STONE[to]; if (e.bridge[k]) plank += BRIDGE_PLANK; }
  const labor = segs.reduce((a, k) => a + SEG_LABOR * (e.bridge[k] ? 2 : 1), 0);
  const other = w.towns[otherEnd(e, t.id)];
  add({type: "road", edge: e.id, segs, to, cost: stone || plank ? {stone, plank} : {}, labor, kind: "road"}, t.name + " works on the road to " + other.name + " (stage " + to + ")");
}

/** Command. A full town sends settler families to found a new town at a free (or abandoned) site nearby. */
function found(w, t, pop, list) {
  if (t.stage < 2 || pop < 45 || plotsUsed(t) < t.plotCap - 1) return;
  if (rand(w.seed, CH.found, t.id, 0, w.day) > 0.25 / (DAYS_PER_YEAR / 3)) return;
  const site = w.sites.filter(s => (s.town < 0 || !w.towns[s.town].alive) && Math.hypot(s.x - t.x, s.z - t.z) < 1300)
    .sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z) || a.id - b.id)[0];
  if (!site) return;
  const couples = list.filter(n => n.sex === "f" && n.spouse >= 0 && ageYears(w, n) < 36 && w.npcs[n.spouse].town === t.id && w.npcs[n.spouse].away < 0);
  if (couples.length < 2) return;
  const take = couples.slice(0, 3);
  let nt;
  const old = site.town >= 0 ? w.towns[site.town] : null;
  if (old) { nt = old; nt.alive = true; nt.founded = w.day; }
  else nt = newTown(w, w.towns.length, site, townName(w.seed, w.towns.length, site.biome, new Set(w.towns.map(x => x.name))), w.day);
  nt.foundedBy = t.id;
  const ev = log(w, old ? "town_founded" : "town_founded", nt.id, take.map(n => n.id), -1, (old ? "Settlers from " + t.name + " moved into the ruins of " + nt.name : "Settlers from " + t.name + " founded " + nt.name), {from: t.id, resettled: !!old});
  for (const n of take) moveHousehold(w, n, nt, ev, "settlers");
  const gift = Math.min(Math.floor(t.treasury * 0.2), 400);
  t.treasury -= gift; nt.treasury += gift;
  if (!old) {
    const settlers = w.living.filter(n => n.town === nt.id);
    for (let i = 0; i * 4 < settlers.length + 2; i++) nt.buildings.push({id: nt.buildings.length, kind: "house", tier: 1, done: true, destroyed: false, progress: 0});
    const res = Object.entries(nt.res).sort((a, b) => b[1] - a[1]);
    const kindFor = {fertile: "farm", fish: "fishery", forest: "lumbercamp", stone: "quarry", ore: "mine", coal: "coalpit"};
    for (const [r] of res.slice(0, 2)) nt.buildings.push({id: nt.buildings.length, kind: kindFor[r], tier: 1, done: true, destroyed: false, progress: 0});
    if (!nt.buildings.some(b => b.kind === "farm" || b.kind === "fishery")) nt.buildings.push({id: nt.buildings.length, kind: "farm", tier: 1, done: true, destroyed: false, progress: 0});
    for (const g of [...FOODS, G.wood, G.plank, G.stone]) sell(w, nt, -1, g, useStock(w, t, g, Math.floor(t.stock[g] * 0.1)));
    for (const g of [...FOODS, G.wood, G.plank, G.stone]) w.ledger.used[g] -= nt.stock[g]; // moved, not used up
    const nearest = w.towns.filter(x => x !== nt && x.alive).sort((a, b) => Math.hypot(a.x - nt.x, a.z - nt.z) - Math.hypot(b.x - nt.x, b.z - nt.z) || a.id - b.id);
    for (const o of nearest.slice(0, 2)) linkPair(w, o, nt);
    for (const n of settlers) if (isAdult(w, n)) n.job = J.idle;
  }
}

/** Command. A new unbuilt road between two towns. */
function linkPair(w, a, b) {
  if (w.edges.some(e => (e.a === a.id && e.b === b.id) || (e.a === b.id && e.b === a.id))) return;
  const id = w.edges.length;
  const terrain = 1.15 + rand(w.seed, CH.world, 9, id, 0) * 0.5;
  const length = Math.round(Math.hypot(a.x - b.x, a.z - b.z) * terrain);
  const nSeg = Math.ceil(length / SEG_BLOCKS);
  const water = a.biome === "coast" || b.biome === "coast";
  const bridge = new Uint8Array(nSeg);
  if (water) { const mid = Math.floor(nSeg / 2); for (let k = mid - 2; k <= mid + 2; k++) bridge[k] = 1; }
  w.edges.push({id, a: a.id, b: b.id, length, terrain, stage: new Uint8Array(nSeg), bridge, water: water ? 1 : 0, traffic: 0, trafficEma: 0, danger: 0, raids: 0});
}

/** Command. Daily decay of edge traffic averages (called by the adapter after stepDay). */
export function decayTraffic(w) {
  for (const e of w.edges) e.trafficEma *= 1 - EMA * 0.2;
}
