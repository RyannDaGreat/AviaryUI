/**
 * Shops at run time (owner msgs 278, 279): the seam between the game and the shops. For every town or city district the player comes near it keeps a
 * ledger (shops/chain.js: stock of every good, jobs that make and use them), and with it:
 *
 *   offersFor(mob)   the trade window of a shopkeeper: prices drift with the stock, a good can be sold out, a trade moves the stock
 *   keepPose(...)    what a shopkeeper does behind the counter (shops/acts.js), with a sound at the counter on each beat
 *   shelves          goods on the shelves and counter come and go with the stock (the same blocks that drew the shop)
 *   carriers         villagers walking goods from the plaza store to the shop doors (shops/haulers.js)
 *   ledgerTable      the numbers the Town ledger board in the hall shows (shops/ledgerboard.js)
 *   drink            what the potions do
 *   civic            the notice board of the town hall, the player's standing, the treasury and its tax (shops/civic.js)
 *
 * The ledgers advance once a game hour while the player is near, and catch up arithmetically (a bounded number of steps) when they were far. A far town
 * costs nothing. The states are saved with the world (toJSON / start). Hooked in gaps/index.js (`game.gaps.shops`).
 */
import {plansOverlapping} from "../structures.js";
import {items, ITEM} from "../items.js";
import {ID, blocks} from "../blocks.js";
import {KIND} from "./kinds.js";
import {buildRoster, startState, advance, moodOf, take, describeKind, describeJob, jobOf, greetLine} from "./chain.js";
import {sellOffer, buyOffer, linkShelf} from "./offers.js";
import {jobOffers, tradeKeyOf} from "./jobtrades.js";
import {valueOf, askFor, isForSale} from "./value.js";
import {tradesFor} from "../trades.js";
import {atCounter, slotsOf, satchelOffers, bagSeed} from "./satchel.js";
import {poseAt, beatsBetween} from "./acts.js";
import {Haulers, TALK_REACH} from "./haulers.js";
import {haulRoute, shopCell} from "./routes.js";
import {stockCells} from "./interiors.js";
import {host as ledgerHost} from "./ledgerboard.js";
import {Civic, settlementId, settlementName, freshCivic} from "./civic.js";
import {dailyIncome, treasuryAfter} from "./treasury.js";
import {hitPerson} from "../work/scenes.js";
import {gnomeName} from "../alive/villages.js";
import {hash01} from "../finds/motion.js";
import {vetVisitOffer} from "../pets/vet.js"; // the Vet's "Heal pets" offer
import {POTION_SHARE} from "../magic/tuning.js";
import {Folk} from "../deep/folk/runtime.js"; // the cave folk camps: their standing, jobs and bells ride in this runtime's save under FOLK_KEY

/** Hours of a game day. */
const DAY_HOURS = 24;
/** A villager outside the town plans trades with the nearest town within this many blocks (the distance a farm delivers to: fields/work.js), and a good is short when its stock is under this share of the target (the same share the shop greeting calls "running low"). */
const JOB_TOWN_REACH = 160, LOW_SHARE = 0.3;
/** Distance (blocks) from the player within which a town's ledger runs hour by hour and its shelves and carriers are looked after, and seconds between two such looks. */
const NEAR_RADIUS = 90, SCAN_PERIOD = 1;
/** A pawn shop pays this share of a shop's price for what it buys (it takes anything, so it pays less). */
const PAWN_MOOD = 0.8;
/** Potions: health a Healing Draught gives, how much faster a Swift Draught makes you (a share) and for how long (seconds), how long Night Vision lasts (seconds) and the light level it gives (like a lantern in hand). */
const HEAL = 10, SWIFT_BOOST = 0.35, SWIFT_SECONDS = 90, NIGHT_SECONDS = 180, NIGHT_LEVEL = 12;
/** Most health the player has (player.js PLAYER.maxHealth). */
const MAX_HEALTH = 20;
/** Key of the quest log in the saved shops (settlement ids are "town:x,z" or "city:x,z", so this never collides with one). */
const CIVIC_KEY = "@civic", FOLK_KEY = "@folk";
/** Share of the shelf cells that show goods at a stock share: all of them at or above FULL_SHARE of the target, none when the shop is sold out. */
const FULL_SHARE = 0.85;

/** Pure function. The cells of a shelf that show goods when a shop's stock is at a share of its target (0..1). @example shownCells(10, 0.5) // 6 */
export const shownCells = (count, share) => share <= 0 ? 0 : Math.min(count, Math.ceil(count * Math.min(1, share / FULL_SHARE)));

export class Shops {
  /** @param {object} game */
  constructor(game) {
    this.g = game;
    /** @type {Map<string, object>} settlement id to {id, plan, tier, kinds, roster, state, doors} */
    this.ledgers = new Map();
    /** Saved states from the last save: id to {at, stock}. */
    this.saved = new Map();
    this.cells = new Map();
    this.haulers = null;
    this.scanT = 0;
    this.swiftT = 0; this.nightT = 0;
    this.talked = new Map();
    this.civic = new Civic(this);
    this.folk = new Folk(game, () => this.day()); // the cave folk (deep/folk/runtime.js): game.folk is this
    ledgerHost.shops = this;
  }

  /** Query. Whole days since the world began. */
  day() { return Math.floor(this.hour() / DAY_HOURS); }

  /** Query. Game hours since the world began (the day count of sundries/runtime.js and the time of day). */
  hour() { return ((this.g.sundries?.days ?? 0) + this.g.timeOfDay) * DAY_HOURS; }

  /** Command. A world starts: takes the saved ledgers and the quest log. @param {object|null} saved - toJSON of the last save */
  start(saved) {
    const {[CIVIC_KEY]: log, [FOLK_KEY]: folk, ...ledgers} = saved ?? {};
    this.saved = new Map(Object.entries(ledgers));
    this.civic.start(log);
    this.folk.start(folk);
  }

  /** Query. Save data: the stock, standing and treasury of every ledger the player has met, to two decimals, and the quest log under CIVIC_KEY (no settlement id looks like it). */
  toJSON() {
    const out = Object.fromEntries(this.saved);
    for (const [id, l] of this.ledgers) out[id] = {at: l.state.at, stock: Object.fromEntries(Object.entries(l.state.stock).map(([k, v]) => [k, Math.round(v * 100) / 100])), civic: this.civic.saveOf(l)};
    out[CIVIC_KEY] = this.civic.toJSON();
    out[FOLK_KEY] = this.folk.toJSON();
    return out;
  }

  /** Command. Leaving a world. */
  clear() { this.haulers?.clear(); this.haulers = null; this.ledgers.clear(); this.saved.clear(); this.talked.clear(); this.cells.clear(); this.swiftT = 0; this.nightT = 0; this.civic.clear(); this.folk.clear(); }

  /* ---------------- settlements and ledgers ---------------- */

  /** Query. The settlement (town or city plan with shops) that holds a spot, or null. A hamlet counts: its plan is a town of the smallest size. */
  settlementAt(x, z) {
    const terrain = this.g.world.terrain;
    for (const name of ["town", "city"]) for (const plan of plansOverlapping(terrain, name, [x, z, x, z])) if (plan.shopKinds?.length) return this.ledgerOf(plan);
    return null;
  }

  /**
   * Command (creates a ledger on first use). The nearest settlement with shops within `radius` blocks of a spot, or null. Farms stand outside the town plans, so
   * the farmers' deliveries (fields/work.js) find their town with this.
   */
  settlementNear(x, z, radius) {
    const terrain = this.g.world.terrain;
    let best = null, bestD = Infinity;
    for (const name of ["town", "city"]) for (const plan of plansOverlapping(terrain, name, [x - radius, z - radius, x + radius, z + radius])) {
      const d = Math.hypot(plan.centre[0] - x, plan.centre[1] - z);
      if (plan.shopKinds?.length && d < bestD) { best = plan; bestD = d; }
    }
    return best && this.ledgerOf(best);
  }

  /** Command (creates on first use). The ledger of a plan: its roster from the shop kinds it has, its state from the last save or a fresh one. */
  ledgerOf(plan) {
    const id = settlementId(plan);
    let l = this.ledgers.get(id);
    if (l) return l;
    const tier = plan.kind === "city" ? 4 : plan.K, roster = buildRoster(plan.shopKinds, tier), fresh = startState(roster, this.hour()), s = this.saved.get(id);
    const state = s ? {at: s.at, stock: {...fresh.stock, ...s.stock}} : fresh;
    const income = dailyIncome(roster), civic = {...freshCivic(income), ...s?.civic};
    l = {id, plan, tier, kinds: plan.shopKinds, roster, state, civic, income, name: settlementName(this.g.world.terrain, plan), doors: (plan.shopDoors ?? []).map(d => ({...d, shown: null}))};
    this.ledgers.set(id, l);
    return l;
  }

  /** Command. Brings a ledger up to the clock: the stock steps, and the treasury takes in tax and pays upkeep for the days that passed. */
  catchUp(l) {
    const hour = this.hour();
    l.civic.treasury = treasuryAfter(l.civic.treasury, l.income, Math.max(0, (hour - l.state.at) / DAY_HOURS));
    advance(l.state, l.roster, hour);
    return l;
  }

  /** Query. The rows the Town ledger board shows: every good the town's shops sell, scarcest first; {day, rows: [{name, stock, target, price, pack}]} or null for an unknown town. */
  ledgerTable(id) {
    const l = this.ledgers.get(id);
    if (!l) return null;
    const rows = [], seen = new Set();
    for (const k of l.kinds) for (const [item, pack] of KIND[k].sells) {
      if (seen.has(item)) continue;
      seen.add(item);
      const stock = l.state.stock[item] ?? 0, target = l.roster.target[item] ?? 0;
      rows.push({name: items[ITEM[item]].name, stock: Math.floor(stock), target, price: askFor(valueOf(item), pack, moodOf(l.state, l.roster, item)), pack, share: target > 0 ? stock / target : 1});
    }
    rows.sort((a, b) => a.share - b.share);
    return {day: Math.floor(this.hour() / DAY_HOURS), rows};
  }

  /* ---------------- the trade window ---------------- */

  /**
   * Command. The offers of a shopkeeper: at the prices the town's stock makes today, sold out when the shelf is empty; a trade moves the stock. A keeper
   * outside a town (a market stall in a village) trades at neutral prices from the catalog.
   *
   * @param {object} m - the gnome mob
   * @returns {Array<{give: [string, number], get: [string, number], blocked?: Function, done?: Function}>}
   */
  offersFor(m) {
    const day = Math.floor(this.hour() / DAY_HOURS), kind = KIND[m.shop], l = kind && this.settlementAt(m.body.x, m.body.z);
    if (!l || !l.kinds.includes(m.shop)) return tradesFor(m.id, m.shop, day);
    this.catchUp(l);
    const {state, roster} = l, standing = this.civic.factors(l), mood = item => moodOf(state, roster, item), stockOf = item => state.stock[item] ?? 0; // the town's opinion of the player moves every price (shops/standing.js)
    const sells = [...(kind.rotate ? linkShelf(day).map(item => [item, 1]) : []), ...kind.sells].map(([item, n]) => {
      const o = sellOffer(item, n, mood(item) * standing.ask);
      o.blocked = () => stockOf(item) >= n ? "" : "Sold out";
      o.done = () => { take(state, item, n); this.civic.onSale(l, o.give[1]); };
      return o;
    });
    const keep = new Set([...kind.sells.map(s => s[0]), ...kind.buys]);
    const wanted = kind.pawn ? this.pawnWants() : [...keep];
    const buys = wanted.map(item => {
      const m2 = (kind.pawn ? PAWN_MOOD : mood(item)) * standing.pay, o = buyOffer(item, m2), pack = o.give[1];
      o.done = () => { if (item in state.stock) state.stock[item] += pack; this.civic.onBuy(l, o.get[1]); };
      return o;
    });
    return [...(m.shop === "vet" ? [vetVisitOffer(this.g, standing.ask)] : []), ...sells, ...buys, ...this.civic.backRoom(l, m.shop)];
  }

  /**
   * Command. The offers of a gnome in the trade window, by where it is. In its shop (a keeper at its counter) the whole catalog from the shop's
   * stock, as `offersFor`. Anywhere else (a keeper out walking, a villager, a trader at its work) only what it carries (shops/satchel.js): a few
   * goods it can run out of, and every buy of its trade. A keeper out walking offers its shop's goods at catalog prices from its satchel; the
   * shop's stock stays in the shop (the ledger is not touched).
   *
   * @param {object} m - the gnome mob
   * @returns {Array<object>}
   */
  tradeOffersOf(m) {
    if (atCounter(m)) return this.offersFor(m);
    const trade = m.shop ? "shopkeeper" : tradeKeyOf(m), offers = m.shop ? tradesFor(m.id, m.shop, this.day()) : this.jobOffersFor(m);
    return this.carry({key: m.spawnKey ?? null, holder: m, name: m.gnomeName ?? "The gnome"}, offers, slotsOf(trade));
  }

  /**
   * Command. Puts a trader's whole list of offers into its satchel (shops/satchel.js) for today. What was sold today is kept: in the world's memory
   * as a "satchel" deed under the person's key when it has one (saved with the world), else on `holder`. A new day fills the bag again.
   *
   * @param {{key: (string|null), holder: object, name: string}} who - `key` stable id of the person (a spawn key, "figure:<id>"), `holder` where an unkeyed bag is kept, `name` for its lines
   * @param {Array<object>} offers @param {number} slots
   * @returns {Array<object>}
   */
  carry({key, holder, name}, offers, slots) {
    const g = this.g, day = this.day(), seed = bagSeed(key ?? `gnome:${holder.id}`, day);
    const rec = key ? g.alive.memory.deed("satchel", key) : holder.satchel ?? null, sold = rec?.stockDay === day ? {...rec.sold} : {};
    const save = () => { if (key) g.alive.memory.record("satchel", key, g.alive.worldDay(), {stockDay: day, sold}); else holder.satchel = {stockDay: day, sold}; };
    return satchelOffers(offers, {seed, slots, sold, save, say: text => g.say(`${name}: ${text}`)});
  }

  /**
   * Command. The offers of a gnome with no shop of its own: what its job trades (shops/jobtrades.js). In or near a town the prices follow the town's
   * land (its culture) and stock like a shop's, a good the town holds can run out, and a trade moves the stock (a farmer's crops are the ones the farms
   * of the town delivered); the trader also pays for the goods of its trade the town is short of. Away from a town: neutral prices, no stock.
   *
   * @param {object} m - the gnome mob
   * @returns {Array<{give: [string, number], get: [string, number], blocked?: Function, done?: Function}>} empty for a gnome that must not trade by its job (a colony worker)
   */
  jobOffersFor(m) {
    const job = tradeKeyOf(m);
    return job ? this.workOffers(job, m.body.x, m.body.z) : [];
  }

  /**
   * Command. The offers of a job at a spot (a gnome, or a figure of the fields and roads): see `jobOffersFor`.
   *
   * @param {string} job - a key of JOB_TRADES @param {number} x @param {number} z
   */
  workOffers(job, x, z) {
    const l = this.settlementAt(x, z) ?? this.settlementNear(x, z, JOB_TOWN_REACH);
    if (!l) { const {sells, buys} = jobOffers(job); return [...sells, ...buys]; }
    this.catchUp(l);
    const {state, roster} = l, standing = this.civic.factors(l), held = item => roster.target[item] > 0, stockOf = item => state.stock[item] ?? 0;
    const lacks = Object.keys(roster.target).filter(item => stockOf(item) < roster.target[item] * LOW_SHARE);
    const {sells, buys} = jobOffers(job, {culture: l.plan.culture, lacks, mood: item => moodOf(state, roster, item), ask: standing.ask, pay: standing.pay});
    for (const o of sells) {
      const [item, n] = o.get;
      if (!held(item)) continue;
      o.blocked = () => stockOf(item) >= n ? "" : "Sold out";
      o.done = () => { take(state, item, n); this.civic.onSale(l, o.give[1]); };
    }
    for (const o of buys) { const [item, pack] = o.give; o.done = () => { if (held(item)) state.stock[item] += pack; this.civic.onBuy(l, o.get[1]); }; }
    return [...sells, ...buys];
  }

  /** Query. What a pawn shop would take: every different thing in the player's pack that has a price. */
  pawnWants() {
    const out = new Set();
    for (const s of this.g.inventory.slots) if (s) { const key = items[s.id].key; if (isForSale(key) && key !== "gnome_coin") out.add(key); }
    return [...out];
  }

  /** Command. Says one plain line about a shop as its trade window opens: what is running low, else who stocks it (chain.js `greetLine`). */
  greet(m) {
    const kind = KIND[m.shop], l = kind && this.settlementAt(m.body.x, m.body.z);
    if (!l || !l.kinds.includes(m.shop)) return;
    this.catchUp(l);
    const low = kind.sells.filter(([item]) => (l.state.stock[item] ?? 0) < (l.roster.target[item] ?? 0) * LOW_SHARE).length;
    this.g.say(greetLine(kind.name, describeKind(l.roster, m.shop), low, kind.sells.length));
  }

  /* ---------------- keepers ---------------- */

  /**
   * Command. Poses a shopkeeper at its counter: the act of its kind, and a sound at the counter on each beat that lands. Called from mobs.js for a gnome
   * with a shop that is not greeting the player.
   *
   * @param {object} m - the gnome mob @param {object} P - its parts @param {Function} set - (name, rx, ry, rz)
   * @returns {boolean} false when the shop has no act
   */
  keepPose(m, P, set) {
    const kind = KIND[m.shop];
    if (!kind) return false;
    const t = m.age + (m.id % 97) * 1.3, pose = poseAt(kind.act, t);
    for (const [joint, angles] of Object.entries(pose)) set(joint, ...angles);
    const last = m.actT ?? t;
    m.actT = t;
    if (t > last) for (const sound of beatsBetween(kind.act, last, t)) this.g.sound(sound, m.body.x, m.body.y + 1, m.body.z);
    return true;
  }

  /* ---------------- potions ---------------- */

  /**
   * Command. Drinks a potion. Returns false when it would do nothing (a Healing Draught at full health), so the bottle is kept.
   *
   * @param {string} potion - the item's `potion` field: heal, antidote, night or swift
   */
  drink(potion) {
    const g = this.g, p = g.player;
    switch (potion) {
      case "heal": if (p.health >= MAX_HEALTH) return false; p.health = Math.min(MAX_HEALTH, p.health + HEAL); return true;
      case "antidote": g.slowTimer = 0; if (p.speedBoost < 0) p.speedBoost = 0; return true;
      case "swift": this.swiftT = SWIFT_SECONDS; p.speedBoost = SWIFT_BOOST; return true;
      case "night": this.nightT = NIGHT_SECONDS; return true;
      case "mana": return g.magic.restore(POTION_SHARE); // Mana Potion (magic/items.js)
      default: throw new Error(`shops/runtime.js: no potion "${potion}"`);
    }
  }

  /** Query. The light level a Night Vision Draught gives (interact.js lampLevel takes the greater of this and the lamp in hand). */
  sight() { return this.nightT > 0 ? NIGHT_LEVEL : 0; }

  /* ---------------- per frame ---------------- */

  /** Command. One frame: potion timers, then once a second a look at the towns near the player (ledgers, shelves, carriers), and the carriers' walk. */
  update(dt) {
    const g = this.g, b = g.player.body;
    if (this.swiftT > 0 && (this.swiftT -= dt) <= 0) g.player.speedBoost = 0;
    if (this.nightT > 0) this.nightT -= dt;
    if ((this.scanT -= dt) <= 0) { this.scanT = SCAN_PERIOD; this.scan(b.x, b.z); }
    this.folk.update(dt); // a camp's bell
    if (this.haulers) this.haulers.update(dt, g.finds.clock, g.finds.clock / g.finds.daySeconds % 1, b, g.world);
  }

  /** Command. Looks over the towns near a spot: brings their ledgers up an hour at a time, sets their shelves, gives their shops carriers. */
  scan(x, z) {
    const terrain = this.g.world.terrain, hour = this.hour();
    for (const name of ["town", "city"]) for (const plan of plansOverlapping(terrain, name, [x - NEAR_RADIUS, z - NEAR_RADIUS, x + NEAR_RADIUS, z + NEAR_RADIUS])) {
      if (!plan.shopKinds?.length) continue;
      const l = this.ledgerOf(plan);
      if (hour - l.state.at >= 1) this.catchUp(l);
      this.setShelves(l);
      if (plan.kind === "town") this.addCarriers(l);
    }
  }

  /** Command. Puts the goods of each shop of a ledger on its shelves and counter in the number its stock allows (blocks changed unrecorded: a reload shows the generated state until the town is near again). */
  setShelves(l) {
    const world = this.g.world;
    for (const door of l.doors) {
      if (door.hw === undefined) continue;
      const kind = KIND[door.kind], goods = kind.sells.map(([item]) => item), share = goods.reduce((a, item) => a + Math.min(1, (l.state.stock[item] ?? 0) / (l.roster.target[item] ?? 1)), 0) / goods.length;
      const cells = door.cells ??= stockCells({L: door.L, hw: door.hw, d: door.d, floors: door.floors, shop: door.kind}), want = shownCells(cells.length, share);
      if (door.shown === want) continue;
      let ok = true;
      cells.forEach((c, i) => {
        const [wx, wz] = shopCell(door, c.u, c.v), id = i < want ? ID[c.block] : 0;
        const before = world.setBlock(wx, c.y, wz, id, false);
        if (before === -1) ok = false;
      });
      if (ok) door.shown = want;
    }
  }

  /** Command. Gives the shops of a town their carriers (once). */
  addCarriers(l) {
    if (l.carriers) return;
    l.carriers = true;
    this.haulers ??= new Haulers(this.g.renderer.scene);
    this.haulers.add(l.doors.map((d, i) => {
      const kind = KIND[d.kind], first = kind.sells[0][0], job = l.roster.maker.get(first) ?? jobOf("astronaut"), goods = kind.sells.slice(0, 3).map(([item]) => items[ITEM[item]].name.toLowerCase());
      return {id: `${l.id}:${i}`, pts: haulRoute(l.plan.centre, d), tunic: ["#7a8a3a", "#8a5a2a", "#3a6a8a", "#8a3a4a", "#5a5a8a", "#4a7a5a", "#9a7a2a"][Math.floor(hash01(i + job.key.length * 13) * 7)], title: "carrier",
        line: `Taking ${goods.join(", ")} to the ${kind.name}. ${describeJob(job)}`};
    }));
  }

  /** Command. A right click on a Town Board block: the panel of the settlement it stands in opens (ui/TownBoard.svelte). Always true: the click was for the board. */
  openBoard(target) {
    const g = this.g, l = this.settlementAt(target.x, target.z);
    if (!l) { g.say("The board is blank."); return true; }
    this.catchUp(l);
    g.sound("ui_open", target.x, target.y, target.z, {volume: 0.4});
    g.emit("townboard", {id: l.id});
    return true;
  }

  /* ---------------- talking to a carrier ---------------- */

  /**
   * Command. A right click: when the aimed ray meets a carrier before any block, the carrier says what they bring and who makes it. True when it did.
   *
   * @param {{t: number}|null} target - block hit
   */
  use(target) {
    if (target && blocks[target.id].townBoard) return this.openBoard(target);
    const g = this.g, eye = g.player.eye, dir = g.player.dir;
    let best = null;
    for (const p of this.haulers?.talkers() ?? []) { const t = hitPerson(eye, dir, p, TALK_REACH); if (t !== null && (!best || t < best.t)) best = {p, t}; }
    if (!best || (target && target.t < best.t)) return false;
    g.sound("mob_gnome_hello", best.p.x, best.p.y + 1, best.p.z);
    g.say(`${gnomeName(best.p.key, 0)}, ${best.p.title}: ${best.p.line}`);
    return true;
  }
}
