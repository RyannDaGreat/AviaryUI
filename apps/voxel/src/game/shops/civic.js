/**
 * Civic life of a settlement (review289 ideas 2, 3 and 4): the notice board of the town hall (jobs for coins), the player's standing in the town, and the
 * treasury that pays for it all. The numbers live in the settlement's ledger (`l.civic`: standing, treasury, back-room goods bought this week); the quest log
 * (jobs the player took, jobs done) is the one list kept here.
 *
 *   quests    shops/quests.js posts the jobs; `accept` sets the reward aside from the treasury, `handIn` pays it, `drop` gives it back
 *   standing  shops/standing.js: trades, jobs and gifts earn points, a killed villager costs them; the level moves prices and opens back rooms
 *   treasury  shops/treasury.js: the town's tax on its sales funds the rewards
 *
 * Opened by right-clicking the Town Board block (shops/boardblock.js) through `Shops.use`; the panel is ui/TownBoard.svelte.
 */
import {ITEM} from "../items.js";
import {NATURAL, planAt} from "../structures.js";
import {townName} from "../structures/town.js";
import {KIND} from "./kinds.js";
import {sellOffer, COIN} from "./offers.js";
import {postings, dayOfPosting, compass, WINDOW_DAYS} from "./quests.js";
import {levelOf, progressOf, priceFactors, tradePoints, backRoomGoods, weekOf, QUEST_WEIGHT, GIFT_WEIGHT, MURDER_PENALTY, BACK_ROOM_MARKUP} from "./standing.js";
import {steadyTreasury, taxOn, TAX_RATE} from "./treasury.js";

/** Cells of the town grid searched on each side of a settlement for the settlements a parcel can go to, and how many of the nearest are offered. */
const NEIGHBOUR_CELLS = 2, NEIGHBOURS_OFFERED = 3;
/** Share of the goods running low (stock against target) below which a notice names them, and how many the notice names. */
const LOW_SHARE = 0.3, NAMED_LOW = 3;
/** Points are kept to two decimals. */
const CENT = 100;
/** Name of the city's settlement (its plan has no name of its own). */
const CITY_NAME = "Big City";

/** Pure function. The id of a settlement from its plan: kind and centre. @example settlementId({kind: "town", centre: [10, -20]}) // "town:10,-20" */
export const settlementId = plan => `${plan.kind}:${plan.centre[0]},${plan.centre[1]}`;

/** Query. The name of a settlement (the region's first word and "Town" or "Hamlet"; the city is Lantern City). Reads the terrain's region names. */
export const settlementName = (terrain, plan) => plan.kind === "city" ? CITY_NAME : townName(terrain, plan.centre[0], plan.centre[1], plan.K);

/**
 * Pure function. The civic state of a settlement that was never met: no standing, the treasury at rest.
 *
 * @param {number} income - coins a day the folk pay in tax
 * @returns {{standing: number, treasury: number, backBought: object}}
 * @example freshCivic(10) // {standing: 0, treasury: 40, backBought: {}}
 */
export const freshCivic = income => ({standing: 0, treasury: steadyTreasury(income), backBought: {}});

/** Pure function. A number rounded to two decimals. @example cents(1.23456) // 1.23 */
const cents = x => Math.round(x * CENT) / CENT;

/**
 * Query. The nearest other settlements of a settlement (towns), nearest first: id, name, distance and compass word. Plans are cached by the generator, so after
 * the first look this costs nothing.
 *
 * @param {object} terrain @param {object} plan - the settlement's plan
 * @returns {Array<{id: string, name: string, dist: number, dir: string}>}
 */
export function neighboursOf(terrain, plan) {
  const cell = NATURAL.find(k => k.name === "town").cell, [cx, cz] = plan.centre, ix = Math.floor(cx / cell), iz = Math.floor(cz / cell), out = [];
  for (let dz = -NEIGHBOUR_CELLS; dz <= NEIGHBOUR_CELLS; dz++) for (let dx = -NEIGHBOUR_CELLS; dx <= NEIGHBOUR_CELLS; dx++) {
    const p = planAt(terrain, "town", ix + dx, iz + dz);
    if (!p || p === plan || !p.shopKinds?.length) continue;
    const sx = p.centre[0] - cx, sz = p.centre[1] - cz;
    out.push({id: settlementId(p), name: settlementName(terrain, p), dist: Math.hypot(sx, sz), dir: compass(sx, sz)});
  }
  return out.sort((a, b) => a.dist - b.dist).slice(0, NEIGHBOURS_OFFERED);
}

/**
 * Pure function. The words for what a level gives: price terms and back rooms.
 *
 * @param {{ask: number, backRoom: number}} level @param {{name: string, backRoom: number}|null} next
 * @returns {string}
 * @example perkText({ask: 0.94, backRoom: 1}, {name: "Friend of the Town", backRoom: 2}) // "Shops charge 6% less and pay 6% more. Shopkeepers keep 1 rare good back for you."
 * @example perkText({ask: 1, backRoom: 0}, {name: "Regular", backRoom: 0}) // "No special terms yet."
 */
export function perkText(level, next) {
  const percent = Math.round(Math.abs(1 - level.ask) * 100);
  const terms = level.ask < 1 ? `Shops charge ${percent}% less and pay ${percent}% more.` : level.ask > 1 ? `Shops charge ${percent}% more and pay ${percent}% less.` : "No special terms yet.";
  const back = level.backRoom ? ` Shopkeepers keep ${level.backRoom} rare ${level.backRoom > 1 ? "goods" : "good"} back for you.` : next?.backRoom ? ` At ${next.name} the shopkeepers open their back rooms.` : "";
  return terms + back;
}

export class Civic {
  /** @param {object} shops - the Shops runtime that owns the ledgers (shops/runtime.js) */
  constructor(shops) {
    this.shops = shops;
    /** Jobs the player took and has not finished: {id, board, boardName, kind, reward, text, ...the job's fields, got?}. */
    this.active = [];
    /** Ids of the postings the player finished. */
    this.done = new Set();
  }

  get g() { return this.shops.g; }

  /** Command. A world starts: takes the saved quest log. @param {{active: object[], done: string[]}|null|undefined} saved */
  start(saved) { this.active = saved?.active ?? []; this.done = new Set(saved?.done ?? []); }

  /** Command. Leaving a world. */
  clear() { this.active = []; this.done.clear(); }

  /** Query. The quest log as save data: postings older than the board's window are no longer posted, so their ids are dropped. */
  toJSON() {
    const oldest = this.shops.day() - WINDOW_DAYS;
    return {active: this.active, done: [...this.done].filter(id => dayOfPosting(id) > oldest)};
  }

  /** Query. The civic numbers of a ledger as save data (back-room goods bought in earlier weeks are forgotten). */
  saveOf(l) {
    const week = `${weekOf(this.shops.day())}:`, c = l.civic;
    return {standing: cents(c.standing), treasury: cents(c.treasury), backBought: Object.fromEntries(Object.entries(c.backBought).filter(([k]) => k.startsWith(week)))};
  }

  /** Query. The civic numbers of a settlement by id: the running ledger's, else the saved one's; null when the player never met it. */
  civicOf(id) { return this.shops.ledgers.get(id)?.civic ?? this.shops.saved.get(id)?.civic ?? null; }

  /* ---------------- standing and prices ---------------- */

  /** Query. The price factors of a settlement for the player: {ask, pay}. */
  factors(l) { return priceFactors(l.civic.standing); }

  /** Command. Standing changes by some points; a rise to a new level is said aloud. @param {object} c - a civic state @param {number} points @param {string} name - the settlement */
  earn(c, points, name) {
    const before = levelOf(c.standing);
    c.standing = cents(c.standing + points);
    const after = levelOf(c.standing);
    if (after !== before && points > 0) this.g.say(`${name}: you are now known as ${after.name}.`);
    if (after !== before && points < 0) this.g.say(`${name}: people look at you differently now. You are ${after.name}.`);
  }

  /** Command. The player bought something at a counter of a town: the town gains its tax and thinks better of the player. @param {object} l - ledger @param {number} coins - paid */
  onSale(l, coins) { l.civic.treasury += taxOn(coins); this.earn(l.civic, tradePoints(coins), l.name); }

  /** Command. A shop of a town bought something from the player. */
  onBuy(l, coins) { this.earn(l.civic, tradePoints(coins), l.name); }

  /**
   * Query. The back-room offers of one shop kind: rare goods at BACK_ROOM_MARKUP times the shelf price, one of each a week, as many as the level allows.
   *
   * @param {object} l - ledger @param {string} kindKey
   * @returns {Array<{give: Array, get: Array, tag: string, blocked: Function, done: Function}>}
   */
  backRoom(l, kindKey) {
    const c = l.civic, level = levelOf(c.standing), week = weekOf(this.shops.day()), f = priceFactors(c.standing);
    return backRoomGoods(l.id, kindKey, week, level.backRoom).map(item => {
      const key = `${week}:${kindKey}:${item}`, offer = sellOffer(item, 1, BACK_ROOM_MARKUP * f.ask);
      return {...offer, tag: "Back room", blocked: () => c.backBought[key] ? "Sold" : "", done: () => { c.backBought[key] = 1; this.onSale(l, offer.give[1]); }};
    });
  }

  /* ---------------- the board ---------------- */

  /** Query. The goods a settlement's shops sell, as sorted item keys (what a fetch job can ask for). */
  soldGoods(l) { return l.sold ??= [...new Set(l.kinds.flatMap(k => KIND[k].sells.map(s => s[0])))].sort(); }

  /** Query. The jobs on a settlement's board today, with their state: "open", "taken" or (not listed) done. */
  posted(l) {
    const neighbours = l.neigh ??= neighboursOf(this.shops.g.world.terrain, l.plan);
    return postings({id: l.id, day: this.shops.day(), sold: this.soldGoods(l), neighbours}).filter(p => !this.done.has(p.id));
  }

  /**
   * Query. Everything the board panel shows for a settlement the player has met: the town, the player's standing, the treasury and tax, the notices, the jobs
   * on the board and the jobs the player carries. Null for an unknown settlement.
   *
   * @param {string} id - settlement id
   */
  view(id) {
    const l = this.shops.ledgers.get(id);
    if (!l) return null;
    const c = l.civic, {level, next, toNext} = progressOf(c.standing), inv = this.g.inventory;
    const taken = new Set(this.active.map(q => q.id));
    return {
      id, name: l.name, coins: inv.count(COIN), points: Math.floor(c.standing), level: level.name, next: next?.name ?? null, toNext, perk: perkText(level, next),
      treasury: Math.floor(c.treasury), taxPercent: Math.round(TAX_RATE * 100), notices: this.notices(l),
      jobs: this.posted(l).map(p => ({id: p.id, kind: p.kind, text: p.text, reward: p.reward, state: taken.has(p.id) ? "taken" : "open", problem: taken.has(p.id) || c.treasury >= p.reward ? "" : "The treasury cannot cover it yet"})),
      mine: this.active.map(q => ({id: q.id, kind: q.kind, text: q.text, reward: q.reward, from: q.boardName, ...this.progressOf(q, id, inv)})),
    };
  }

  /** Query. The lines of the notice part of the board: the tax, the goods running low in the town's shops. */
  notices(l) {
    const table = this.shops.ledgerTable(l.id), low = table.rows.filter(r => r.share < LOW_SHARE).slice(0, NAMED_LOW).map(r => r.name);
    return [`The hall takes ${Math.round(TAX_RATE * 100)}% of every sale at the counters of this town.`, low.length ? `Running low in the shops: ${low.join(", ")}.` : "The shelves are well stocked today."];
  }

  /** Query. How far a carried job is, and whether this board can take it: {progress, ready, problem}. */
  progressOf(q, boardId, inv) {
    const here = boardId === (q.kind === "deliver" ? q.to : q.board);
    const where = q.kind === "deliver" ? `Take it to ${q.toName}.` : `Hand it in at ${q.boardName}.`;
    if (q.kind === "fetch") { const have = Math.min(q.n, inv.count(q.item)); return {progress: `${have} of ${q.n}`, ready: here && have >= q.n, problem: here ? (have >= q.n ? "" : `Needs ${q.n - have} more`) : where}; }
    if (q.kind === "hunt") return {progress: `${q.got} of ${q.count}`, ready: here && q.got >= q.count, problem: here ? (q.got >= q.count ? "" : `${q.count - q.got} still to hunt`) : where};
    return {progress: "in your log", ready: here, problem: here ? "" : where};
  }

  /* ---------------- actions of the panel (each returns a line to show) ---------------- */

  /** Command. Takes a job: its reward is set aside from the treasury. @param {string} boardId @param {string} jobId @returns {string} */
  accept(boardId, jobId) {
    const l = this.shops.ledgers.get(boardId), job = l && this.posted(l).find(p => p.id === jobId);
    if (!job) return "That job is gone.";
    if (this.active.some(q => q.id === jobId)) return "You already took that one.";
    if (l.civic.treasury < job.reward) return "The treasury cannot cover it yet.";
    l.civic.treasury -= job.reward;
    this.active.push({...job, board: boardId, boardName: l.name, got: 0});
    this.g.sound("gnome_trade");
    return `Taken. ${job.reward} coins are set aside for it.`;
  }

  /** Command. Gives a job back: its reward returns to the treasury it came from. @param {string} jobId @returns {string} */
  drop(jobId) {
    const at = this.active.findIndex(q => q.id === jobId);
    if (at < 0) return "You have no such job.";
    const [q] = this.active.splice(at, 1);
    this.civicOf(q.board).treasury += q.reward;
    return "Given back. The coins return to the treasury.";
  }

  /** Command. Hands a job in at a board: takes the goods of a fetch job (they stock the shops), pays the reward, earns standing. @param {string} boardId @param {string} jobId @returns {string} */
  handIn(boardId, jobId) {
    const l = this.shops.ledgers.get(boardId), q = this.active.find(x => x.id === jobId);
    if (!l || !q) return "You have no such job.";
    const state = this.progressOf(q, boardId, this.g.inventory);
    if (!state.ready) return state.problem;
    if (q.kind === "fetch") {
      this.g.inventory.remove(q.item, q.n);
      if (q.item in l.state.stock) l.state.stock[q.item] += q.n;
    }
    this.active.splice(this.active.indexOf(q), 1);
    this.done.add(q.id);
    this.pay(q.reward);
    const points = QUEST_WEIGHT * tradePoints(q.reward);
    this.earn(this.civicOf(q.board), points, q.boardName);
    if (boardId !== q.board) this.earn(l.civic, points, l.name);
    return `Done. ${q.reward} coins.`;
  }

  /** Command. Gives coins to the treasury of a town; the town thinks well of the gift. @param {string} boardId @param {number} coins @returns {string} */
  donate(boardId, coins) {
    const l = this.shops.ledgers.get(boardId), inv = this.g.inventory;
    if (!l) return "The board is closed.";
    if (inv.count(COIN) < coins) return `You do not have ${coins} coins.`;
    inv.remove(COIN, coins);
    l.civic.treasury += coins;
    this.earn(l.civic, GIFT_WEIGHT * coins, l.name);
    this.g.sound("gnome_trade");
    return `The hall thanks you for the ${coins} ${coins === 1 ? "coin" : "coins"}.`;
  }

  /** Command. Pays coins to the player: into the pack, and what does not fit falls at their feet. */
  pay(coins) {
    const g = this.g, left = g.inventory.add(ITEM[COIN], coins);
    if (left > 0) g.drop(COIN, left, ...g.player.eye);
    g.sound("gnome_trade");
  }

  /* ---------------- events of the world ---------------- */

  /**
   * Command. A creature died (alive/runtime.js `died`). A creature that was struck lately counts toward the bounties of the jobs the player carries; a villager
   * killed in a settlement costs the player standing there.
   *
   * @param {object} m - the mob
   */
  onDeath(m) {
    if (!(m.provoked > 0)) return;
    if (m.kind === "gnome") {
      const l = this.shops.settlementAt(m.body.x, m.body.z);
      if (l) this.earn(l.civic, -MURDER_PENALTY, l.name);
      return;
    }
    for (const q of this.active) {
      if (q.kind !== "hunt" || q.mob !== m.kind || q.got >= q.count) continue;
      q.got++;
      this.g.say(q.got >= q.count ? `Bounty done. Hand it in at ${q.boardName}.` : `Bounty: ${q.got} of ${q.count} ${m.def.name}${q.count > 1 ? "s" : ""}.`);
    }
  }
}
