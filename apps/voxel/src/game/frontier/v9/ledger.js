// Frontier v9 event ledger (theory1 spec, migration STEP 1; kernel1). ACCOUNTING ONLY: behind the switch ID.v9.ledger.on (off by default) the sim books every change of coin, goods and people as an event
// between two named holders, with named sources and sinks for everything that appears or vanishes. With the switch off nothing here runs; with it on nothing here changes the world (the books live in a
// WeakMap beside the world, never in it, so the world's hash is the same on or off; tests/frontier_ledger.mjs proves it).
//
// CUSTODY AND CLAIM are two separate fields of every holder: `c` = who physically holds the thing and where, `o` = who is believed to own it. Today they are equal for people ({c: "p7", o: "p7"}); on the stall a
// seller's listing is held by the listing ({c: "l3:7"}) and owned by the seller ({o: "p7"}); unlisted stall stock is held by the ground at the place ({c: "g3"}) and owned by nobody ({o: "-"}). A theft, a loan or
// a borrowing is later the same event with a different `o`. NO event has a town as payer, payee, holder or owner: a town is only a place (people stand "at" it, goods lie on its "ground").
//
// THE CHECKS. (1) `apply` checks every event as it is booked: a finite amount of 0 or more, holders of the right kind for the quantity, registered source and sink names, no holder (but a source, a sink or the
// frontier's account) ever below zero. (2) `endOfDay` compares the books with a snapshot of the world: any difference is a change that bypassed the ledger (a "mismatch": quantity, holder, book, world).
// Goods are fractional centi-units in the sim, so goods compare to EPS (IEEE-double rounding of fractions like 1/3 of a unit); coin and people compare exactly.
// SPEED: holders are built once and cached (kind numbers, not regexes), books are one Map per quantity keyed by holder, events are objects only when something is wrong or the test keeps them.
import {ID, GOODS, GOOD, Q} from "./data.js";
import {genesisBuildings, auditBuildings} from "./buildings.js";
import {auditNear} from "./nearitems.js";
import {auditTabs} from "./tabs.js";

/** Largest difference between the books and the world that is still rounding, in centi-units (technical: the sim splits goods into thirds and shares in floating point, so sums differ in the 10th digit). */
export const EPS = 1e-6;
/** Most examples of mismatches and violations kept (memory only: a world with no hooks yields one mismatch per holder per day; the counts are always complete). */
const MAX_EXAMPLES = 2000;

// ---------------------------------------------------------------- quantities

export const COIN = "coin", PERSON = "person";
const GOOD_NAMES = GOODS.map(g => "g:" + g);
/** Pure function. Quantity name of good index g. @example goodQty(0) // "g:grain" */
export const goodQty = g => GOOD_NAMES[g];
/** Query. The game item a sim good names, read from goods_table.js through GOOD (reads it at call time: the `items` switch rewrites it). Throws for an unknown good index. @example itemOf(G.plank) // "oak_planks" */
export const itemOf = g => { const row = GOOD[GOODS[g]]; if (!row) throw new Error("itemOf: no good with index " + g); return row.item; };
/** What kind of thing a quantity is: 0 coin, 1 people, 2 goods. @example qtyKind("g:wood") // 2 */
const qtyKind = q => (q === COIN ? 0 : q === PERSON ? 1 : 2);

// ---------------------------------------------------------------- holders (custody c, claim o)

/** Holder kinds (numbers, so a check is an array lookup): person, listing, ground, caravan, camp, place, frontier account, nobody, source, sink. */
const K = {P: 0, L: 1, G: 2, C: 3, K: 4, AT: 5, OUT: 6, NOBODY: 7, SRC: 8, SNK: 9, PL: 10, B: 11, BAD: 12};
const KIND_NAMES = ["p", "l", "g", "c", "k", "at", "out", "-", "src", "snk", "pool", "bld"];
/** Pure function. A lookup table of which holder kinds are in `list`. @example kindTable([K.P])[K.P] // true */
const kindTable = list => { const a = new Array(K.BAD + 1).fill(false); for (const k of list) a[k] = true; return a; };
/**
 * Which kinds may hold (custody) or own (claim) each quantity kind (coin, people, goods): coin only people, the frontier's account and a named POOL (custody only: a pool holds coin for its claimants, who are people); people only places;
 * goods anything physical, and nobody may own them.
 */
const MAY_HOLD = [[K.P, K.OUT, K.SRC, K.SNK, K.PL], [K.AT, K.SRC, K.SNK], [K.P, K.L, K.G, K.C, K.K, K.SRC, K.SNK, K.B]].map(kindTable);
// Coin may be nobody's only in an estate chest (pools.js: the dead's coin nobody has claimed); the pool constructor checks where.
const MAY_OWN = [kindTable([K.P, K.OUT, K.SRC, K.SNK, K.NOBODY]), MAY_HOLD[1], MAY_HOLD[2].map((v, k) => v || k === K.NOBODY)];

/** The names a source may have (things appearing): work = a job's output from field, grove, rock, water or workshop (detail = the job); arrival = a newcomer from beyond the frontier; birth; garden. */
export const SOURCES = new Set(["work", "water", "arrival", "birth", "garden", "founding", "mint", "outside", "unaccounted"]);
/** The names a sink may have (things vanishing): leftover (the whole units a mend was rounded up by, beyond what the building lacked), eaten, used_in_work (inputs used up), worn (tools), spoiled, built_into (materials into a building), consumed (upkeep and comforts used up), lost (loot nobody took), death, outside (goods the player bought and took out of the frontier; the same name as the source "outside": goods the player sells in), cargo_lost. */
export const SINKS = new Set(["leftover", "eaten", "used_in_work", "worn", "spoiled", "built_into", "consumed", "made_into", "decayed", "lost", "death", "outside", "cargo_lost", "unaccounted"]);
// "unaccounted" is the name of a source or sink the sim uses today without a reason a villager could see (a duplicate or a vanishing the sim does by accident); each use is a finding listed in the bypass list.

/** Pure function. A holder: custody string c, owner string o, and their kind numbers k, ko. Not for strings the sim makes up: use the constructors below. @example hold("p7", "p7", K.P, K.P).c // "p7" */
const hold = (c, o, k, ko) => ({c, o, k, ko});
const cache = (map, key, make) => map.get(key) ?? (map.set(key, make()), map.get(key));
const PERSONS = [], LISTINGS = [], GROUNDS = [], CARAVANS = [], CAMPS = [], PLACES = new Map(), SRCS = new Map(), SNKS = new Map();
/** Pure function. A person: holds their own coin and store, owns them. @example P({id: 7}).c // "p7" */
export const P = n => PERSONS[n.id] ??= hold("p" + n.id, "p" + n.id, K.P, K.P);
/** Pure function. The listing of seller `sellerId` on the stall of town t: held at the stall, owned by the seller. @example L({id: 3}, 7) // {c: "l3:7", o: "p7", ...} */
export const L = (t, sellerId) => ((LISTINGS[t.id] ??= [])[sellerId] ??= hold("l" + t.id + ":" + sellerId, "p" + sellerId, K.L, K.P));
const CHESTGOODS = new Map();
/**
 * Pure function. The goods in an estate chest (pools.js) for the claim of `claimantId` (a person id, or null: nobody's): held by the chest, owned by the claimant (the holder kind is a listing's: goods held at a place).
 * @example GCHEST({id: 2}, 7) // {c: "chest:2", o: "p7", ...}  @example GCHEST({id: 2}, null).o // "-"
 */
export const GCHEST = (pool, claimantId) => cache(CHESTGOODS, pool.id + ":" + claimantId, () => hold("chest:" + pool.id, claimantId === null ? "-" : "p" + claimantId, K.L, claimantId === null ? K.NOBODY : K.P));
const HELDS = new Map();
/**
 * Pure function. Goods a person HOLDS (custody) that another person OWNS (claim): custody p<holder>, owner p<claimant> (custody.js: a lent or taken tool). Both are people; the holder kind is a person's.
 * @example HELD(9, 4) // {c: "p9", o: "p4", ...}
 */
export const HELD = (holderId, claimantId) => cache(HELDS, holderId + "|" + claimantId, () => hold("p" + holderId, "p" + claimantId, K.P, K.P));
const CRATES = new Map();
/**
 * Pure function. The crate of an open market stall (stallsync.js): the goods a seller took off the town's numbers to sell them as real items at the stall. Held by the crate, owned by the seller (the holder kind is a listing's: goods held at the stall).
 * @example CRATE({id: 3}, 7) // {c: "x3:7", o: "p7", ...}
 */
export const CRATE = (t, sellerId) => cache(CRATES, t.id + ":" + sellerId, () => hold("x" + t.id + ":" + sellerId, "p" + sellerId, K.L, K.P));
const PACKS = new Map();
/**
 * Pure function. The pack of person p (packs.js): the goods a near body carries outside a stall. Held by the pack, owned by the person (the holder kind is a listing's: goods held at a place).
 * @example PACK({id: 7}) // {c: "pack7", o: "p7", ...}
 */
export const PACK = n => cache(PACKS, n.id, () => hold("pack" + n.id, "p" + n.id, K.L, K.P));
/** Pure function. The ground at the place of town t(stall stock nobody listed, lying about): held there, owned by nobody. @example G0({id: 3}).c // "g3" */
export const G0 = t => GROUNDS[t.id] ??= hold("g" + t.id, "-", K.G, K.NOBODY);
const PLACEDS = [];
/** Pure function. The blocks a near body placed in town t (packs.js blocks): held by the town, owned by nobody (kind ground, apart from G0: the far sim never reads it). @example PLACED({id: 3}).c // "w3" */
export const PLACED = t => PLACEDS[t.id] ??= hold("w" + t.id, "-", K.G, K.NOBODY);
/** Pure function. A caravan's cargo: held by the caravan on the road, owned by its trader. @example CAR({id: 2, trader: 9}).o // "p9" */
export const CAR = c => ((CARAVANS[c.id] ??= new Map()).get(c.trader) ?? (CARAVANS[c.id].set(c.trader, hold("c" + c.id, "p" + c.trader, K.C, K.P)), CARAVANS[c.id].get(c.trader)));
const COINGROUNDS = [];
/** Pure function (switch coinLand; econ21). The coin lying on the ground of town t: a place (kind place), owned by nobody. @example COINGROUND({id: 3}).c // "cg3" */
export const COINGROUND = t => COINGROUNDS[t.id] ??= hold("cg" + t.id, "-", K.PL, K.NOBODY);
/** Pure function. A bandit camp's loot: held by the camp, owned by nobody. @example LOOT({id: 1}).c // "k1" */
export const LOOT = k => CAMPS[k.id] ??= hold("k" + k.id, "-", K.K, K.NOBODY);
/** Pure function. A place where people are (a town id, -1 = on the road with the bandits). @example AT(3).c // "at3" */
export const AT = townId => cache(PLACES, townId, () => hold("at" + townId, "at" + townId, K.AT, K.AT));
const STRUCTURES = new Map();
/** Pure function. A structure that holds goods: a building, a project under construction or a road (the key is its name, e.g. "b3:7"). Held by itself, owned by nobody. @example STRUCTURE("b3:7").c // "b3:7" */
export const STRUCTURE = key => cache(STRUCTURES, key, () => hold(key, key, K.B, K.B));
/** Pure function. The holder of the items laid into building b of town t. @example BLD({id: 3}, {id: 7}).c // "b3:7" */
export const BLD = (t, b) => STRUCTURE("b" + t.id + ":" + b.id);
/** Pure function. The holder of the items laid so far into project p of town t (a building under construction). @example PRJ({id: 3}, {id: 2}).c // "bp3:2" */
export const PRJ = (t, p) => STRUCTURE("bp" + t.id + ":" + p.id);
/** Pure function. The holder of the stone and the like laid into the road of edge e. @example ROAD({id: 5}).c // "br5" */
export const ROAD = e => STRUCTURE("br" + e.id);
const POOLED = new Map();
/**
 * Pure function. The share of claimant (a person id) in the coin of a named pool (pools.js): CUSTODY is the pool (named, held by its custodian person), CLAIM is the claimant. Throws for a pool without a name or a person as custodian:
 * no coin may sit in a holder nobody holds.
 * @example POOL({id: 3, name: "order 12 escrow", custodian: 7}, 9) // {c: "pool:3", o: "p9", ...}
 */
export const POOL = (pool, claimant) => {
  if (!pool.name || !(Number.isInteger(pool.custodian) || pool.chest) || !(Number.isInteger(claimant) || claimant === null)) throw new Error("frontier v9 ledger: a pool needs a name, a custodian person (or to be an estate chest at a house) and a claimant person (or null: nobody's): " + JSON.stringify({pool, claimant}));
  return cache(POOLED, pool.id + ":" + claimant, () => hold("pool:" + pool.id, claimant === null ? "-" : "p" + claimant, K.PL, claimant === null ? K.NOBODY : K.P));
};
/** The world beyond the frontier: its balance is what left the world (negative: it gave). Holds coin only; may go below zero. */
export const OUT = hold("out", "out", K.OUT, K.OUT);
/** Pure function. A named source (throws on an unregistered name). @example SRC("work", "farmer").c // "src:work:farmer" */
export const SRC = (name, detail = "") => cache(SRCS, name + "|" + detail, () => { if (!SOURCES.has(name)) throw new Error("frontier v9 ledger: unregistered source " + name); return hold("src:" + name + ":" + detail, "src:" + name + ":" + detail, K.SRC, K.SRC); });
/** Pure function. A named sink (throws on an unregistered name). @example SNK("eaten").c // "snk:eaten:" */
export const SNK = (name, detail = "") => cache(SNKS, name + "|" + detail, () => { if (!SINKS.has(name)) throw new Error("frontier v9 ledger: unregistered sink " + name); return hold("snk:" + name + ":" + detail, "snk:" + name + ":" + detail, K.SNK, K.SNK); });

// ---------------------------------------------------------------- the books

/** The ledgers by world (WeakMap: never in the world, so never saved or hashed). */
const LEDGERS = new WeakMap();

/** Query. The ledger of a world (undefined when the switch was off at its start). */
export const ledgerOf = w => LEDGERS.get(w);
/** Query. Whether the ledger switch is on. */
export const ledgerOn = () => ID.v9.ledger.on === 1;

/** Command. Adds d to a holder's balance in a book (one Map per quantity, keyed by holder); returns the new balance. */
export function bump(book, qty, holder, d) {
  let m = book.get(qty);
  if (!m) book.set(qty, (m = new Map()));
  const v = (m.get(holder) || 0) + d;
  m.set(holder, v);
  return v;
}

/** Command (mutates nothing in w). Starts a ledger for w from a snapshot of its present state, which is the OPENING BALANCE (genesis: the founders' coin and stock, the people drawn at world creation). Returns it. `strict`: throw at the first violation; `keepEvents`: keep every event (tests). */
export function startLedger(w, {strict = false, keepEvents = false} = {}) {
  const snap = snapshotOf(w);
  const led = {cust: snap.cust, claim: snap.claim, events: keepEvents ? [] : null, strict, count: 0, byKind: new Map(), violations: {count: 0, examples: []}, mismatches: {count: 0, byKey: new Map(), examples: []}, unheld: {days: 0, coin: 0, examples: []}, days: 0, snapDay: w.day,
    sources: new Set(), sinks: new Set(), kindMask: 0};
  led.bld = {cust: new Map(), claim: new Map(), touched: new Set(), full: new Map()}; // the books of structures (buildings, projects, roads) persist from day to day: the world holds no item counts for them (buildings.js)
  LEDGERS.set(w, led);
  genesisBuildings(w, led);
  return led;
}

/** Pure function. The holder kinds named in a ledger's kind mask. @example kindsOf((1 << K.P) | (1 << K.SRC)) // ["p", "src"] */
export const kindsOf = mask => KIND_NAMES.filter((_, k) => mask & (1 << k));

/** Command. Records a violation (count always, example up to MAX_EXAMPLES); throws it when the ledger is strict. Returns undefined (so `return violate(...)` leaves apply). */
function violate(led, w, why, kind, qty, amount, from, to, extra = {}) {
  led.violations.count++;
  const rec = {day: w.day, why, kind, qty, amount, from: from.c + "/" + from.o, to: to.c + "/" + to.o, ...extra};
  if (led.violations.examples.length < MAX_EXAMPLES) led.violations.examples.push(rec);
  if (led.strict) throw new Error("frontier v9 ledger: " + why + " " + JSON.stringify(rec));
}

/**
 * Command. Books one event: `amount` of `qty` moves from holder `from` to holder `to` ({c, o, k, ko}), because of `kind`. Checks the event (see the header) and updates both books (custody by c, claim by o).
 * Does nothing without a ledger or for an amount of 0. A source/sink endpoint is where a thing appears or vanishes; every other event conserves by construction (one amount out, the same in).
 * @param {object} w world @param {string} kind what happened (paid, sale, spoil...) @param {string} qty COIN, PERSON or goodQty(g) @param {number} amount 0 or more @param {object} from @param {object} to @param {string} [rule] id of the rule instance that caused the event (theory1 vocabulary merge; no hook passes one yet; kept on the event when keepEvents is on)
 * @example apply(w, "paid", COIN, 5, P(ann), P(bo)) // ann's coin -5, bo's +5, in both the custody and the claim book
 */
export function apply(w, kind, qty, amount, from, to, rule) {
  const led = LEDGERS.get(w);
  if (!led) return;
  if (!(amount >= 0) || !Number.isFinite(amount)) return violate(led, w, "bad amount", kind, qty, amount, from, to);
  const qk = qtyKind(qty), hold_ = MAY_HOLD[qk], own = MAY_OWN[qk];
  if (!hold_[from.k] || !hold_[to.k]) return violate(led, w, "holder of the wrong kind for " + qty + " (a town or treasury?)", kind, qty, amount, from, to);
  if (!own[from.ko] || !own[to.ko]) return violate(led, w, "owner of the wrong kind for " + qty, kind, qty, amount, from, to);
  if (from.k === K.SNK || to.k === K.SRC) return violate(led, w, "a sink gives or a source takes", kind, qty, amount, from, to);
  if (amount === 0) return;
  const a = bump(from.k === K.B ? led.bld.cust : led.cust, qty, from.c, -amount), b = bump(from.ko === K.B ? led.bld.claim : led.claim, qty, from.o, -amount);
  bump(to.k === K.B ? led.bld.cust : led.cust, qty, to.c, amount); bump(to.ko === K.B ? led.bld.claim : led.claim, qty, to.o, amount);
  if (from.k === K.B) led.bld.touched.add(from.c); if (to.k === K.B) led.bld.touched.add(to.c); // the day-end audit looks at every structure an event touched (buildings.js)
  if (from.k !== K.SRC && from.k !== K.OUT && a < -EPS) violate(led, w, "overdraft: custody holder gave more than it held", kind, qty, amount, from, to, {balance: a});
  if (from.ko !== K.SRC && from.ko !== K.OUT && b < -EPS) violate(led, w, "overdraft: owner gave more than it owned", kind, qty, amount, from, to, {balance: b});
  led.count++;
  const bk = led.byKind.get(kind); // per kind: how many events and how much moved in all (coin, centi-units or people)
  if (bk) { bk.n++; bk.sum += amount; } else led.byKind.set(kind, {n: 1, sum: amount});
  if (from.k === K.SRC) led.sources.add(from.c); else if (to.k === K.SNK) led.sinks.add(to.c);
  led.kindMask |= (1 << from.k) | (1 << to.k) | (1 << from.ko) | (1 << to.ko);
  if (led.events) led.events.push(rule === undefined ? {day: w.day, kind, qty, amount, from: from.c + "/" + from.o, to: to.c + "/" + to.o} : {day: w.day, kind, qty, amount, from: from.c + "/" + from.o, to: to.c + "/" + to.o, rule});
}

// ---------------------------------------------------------------- thin hooks (each is a no-op without a ledger)
// They take the sim's own objects, so with no ledger a call costs one WeakMap lookup and builds nothing.

/** Command. A payment: `payer` gives `payee` coin for `what` (economy.js payOut). */
export function pay(w, what, amount, payer, payee) { if (LEDGERS.has(w)) apply(w, what, COIN, amount, P(payer), P(payee)); }
/** Command. Person `from` sends coin to the world beyond the frontier (a stranger's estate, a trip) for `why` (economy.js toOutside). */
export function coinOut(w, why, amount, from) { if (LEDGERS.has(w)) apply(w, "to_outside:" + why, COIN, amount, P(from), OUT); }
/** Command. The world beyond the frontier gives person `to` coin for `why` (a newcomer's purse; later the mint). */
export function coinIn(w, why, amount, to) { if (LEDGERS.has(w)) apply(w, "from_outside:" + why, COIN, amount, OUT, P(to)); }
/** Command (switch coinLand; econ21). Person `from` loses coin for `why`: it lies on the ground of town t (holder cg<t>, owner nobody). */
export function coinLost(w, why, amount, from, t) { if (LEDGERS.has(w)) apply(w, "coin_lost:" + why, COIN, amount, P(from), COINGROUND(t)); }
/** Command (switch coinLand; econ21). Person `to` finds the coin lying on the ground of town t. */
export function coinFound(w, amount, to, t) { if (LEDGERS.has(w)) apply(w, "coin_found", COIN, amount, COINGROUND(t), P(to)); }
/** Command. A sale off the stall of town t: order `o` takes `qty` centi-units of its good from seller's listing (economy.js fill, credit.js tryCredit). The coin side is booked by payOut. */
export function sale(w, kind, t, o, seller, qty) { if (LEDGERS.has(w)) apply(w, kind, goodQty(o.g), qty, L(t, seller.id), destOf(o, t)); }
/** Command. The player's traveller buys qty of good g from seller's listing; the seller is paid c coin by the frontier's account (economy.js buyForTraveller). */
export function playerBuys(w, t, g, seller, qty, c) {
  if (!LEDGERS.has(w)) return;
  apply(w, "player_buys", COIN, c, OUT, P(seller)); apply(w, "player_buys", goodQty(g), qty, L(t, seller.id), SNK("outside"));
}
/** Command. q centi-units of good g go between seller `sellerId`'s listing on town t's stall and their stall crate: `into` true = the stall opens (listing -> crate), false = what is left comes back (crate -> listing). */
export function stallMove(w, g, q, t, sellerId, into) { if (LEDGERS.has(w)) apply(w, into ? "stall_open" : "stall_close", goodQty(g), q, into ? L(t, sellerId) : CRATE(t, sellerId), into ? CRATE(t, sellerId) : L(t, sellerId)); }
/** Command (kernel18, stall_take). q centi-units of good g go from the stall crate of seller `sellerId` in town t into person n's pack (the inverse of stallPut). */
export function stallTake(w, g, q, t, sellerId, n) { if (LEDGERS.has(w)) apply(w, "stall_take", goodQty(g), q, CRATE(t, sellerId), PACK(n)); }
/** Command. q centi-units of good g go from person n's pack into the stall crate of seller `sellerId` in town t (stall_put: a keeper carries goods he holds in his pack to his open stall). */
export function stallPut(w, g, q, t, sellerId, n) { if (LEDGERS.has(w)) apply(w, "stall_put", goodQty(g), q, PACK(n), CRATE(t, sellerId)); }
/**
 * The named places a pack exchanges goods with (packs.js), each a ledger holder: "store" the person's own store (their house crate), "ground" the ground at the town's place, "work" the source of what a near body makes or fells (the world beyond the sim's numbers:
 * source "work" detail "near"), "used" the sink of what a near body uses up (inputs, food, blocks placed: sink "used_in_work"), "lost" the sink of what a near body drops where the sim has no ground to count (sink "lost"), "eaten" the sink of a meal the near body ate from its pack (sink "eaten": packs.js packDown also credits w.nearAte).
 */
const PACK_PLACES = {water: () => SRC("water", "near"), store: n => P(n), ground: (n, t) => G0(t), work: () => SRC("work", "near"), used: () => SNK("used_in_work"), lost: () => SNK("lost"), eaten: () => SNK("eaten")};
/** Command. Person `from`'s pack gives q centi-units of good g to person `to`'s pack (pack_give: a near body hands goods to another near body). */
export function packGiven(w, g, q, from, to) { if (LEDGERS.has(w)) apply(w, "pack_give", goodQty(g), q, PACK(from), PACK(to)); }
/** Command. q centi-units of good g go between person n's pack and `place` ("store": n's own store, "ground": the ground at town t's place): `into` true = picked up (place -> pack), false = put down (pack -> place). `kind` names the event (pack_up, pack_down, pack_dropped). */
export function packMove(w, kind, g, q, n, t, place, into, other = null) {
  if (!LEDGERS.has(w)) return;
  const there = place === "other" ? (other ? P(other) : null) : PACK_PLACES[place]?.(n, t); // "other": another person's store (a household's or a workshop's crate: the crate's holder is its owner's store)
  if (!there) throw new Error("frontier v9 ledger: no holder for the pack place " + place);
  apply(w, kind, goodQty(g), q, into ? there : PACK(n), into ? PACK(n) : there);
}
/** Command (kernel19). q centi-units of good g leave person n's own store burnt in a kiln tray: the sink "lost" with the detail burnt_loaf (a named loss; event "tray_burn"). */
export function trayBurnt(w, g, q, n) { if (LEDGERS.has(w)) apply(w, "tray_burn", goodQty(g), q, P(n), SNK("lost", "burnt_loaf")); }
/** Command. A near body sets (into false: pack -> the town's placed blocks) or takes back (into true) q centi-units of good g as a block in the world (placed.js; events block_place, block_break). */
export function packPlaced(w, kind, g, q, n, t, into) { if (LEDGERS.has(w)) apply(w, kind, goodQty(g), q, into ? PLACED(t) : PACK(n), into ? PACK(n) : PLACED(t)); }
/** Command. A founding grant: q centi-units of good g enter person n's store from the source "founding" (detail "grant"). Used by a near-town check to give a household a start stock that the far sim never made (packs.js foundingGrant). */
export function foundedWith(w, g, q, n) { if (LEDGERS.has(w)) apply(w, "founding_grant", goodQty(g), q, SRC("founding", "grant"), P(n)); }
/** Command. The player moves goods across a villager's crate (packs.js crate_outside): `into` true = a gift from the source "outside" into the owner's store (event player_put), false = a taking from the owner's store to the sink "outside" (event player_theft). */
export function outsideMove(w, g, q, owner, into) { if (LEDGERS.has(w)) apply(w, into ? "player_put" : "player_theft", goodQty(g), q, into ? SRC("outside") : P(owner), into ? P(owner) : SNK("outside")); }
/** Command. A near body struck `amount` whole copper of coin of `metal` (copper, silver or gold; the value in copper) at a forge: coin enters person n's purse from the source "mint" (detail = the metal; nearitems.js nearMint). */
export function coinMinted(w, metal, amount, n) { if (LEDGERS.has(w)) apply(w, "near_mint", COIN, amount, SRC("mint", metal), P(n)); }
/** Command. q centi-units of good g leave person n's pack as an input of a near craft of `item` (event "pack_make"; sink "made_into", detail = the item made: nearitems.js packMake). */
export function packMade(w, g, q, n, item) { if (LEDGERS.has(w)) apply(w, "pack_make", goodQty(g), q, PACK(n), SNK("made_into", item)); }
/** Command. The keeper at a stall sold q centi-units of good g from their crate to the player's traveller (sink "outside"; the coin side is poolFromOutside). */
export function stallSold(w, g, q, t, sellerId) { if (LEDGERS.has(w)) apply(w, "player_buys", goodQty(g), q, CRATE(t, sellerId), SNK("outside")); }
/**
 * Command. A villager buys at an open stall (shopsync.js stall_deal): q centi-units of good g go from the keeper's crate to the buyer's pack, and `coin` goes from the buyer's purse pool (claim: the buyer) to the keeper's stall pack (claim: the keeper).
 * `ownerId` is whose claim the purse holds (the buyer's own coin by default; the household holder's when a member shops with it, shop_open household).
 * @example stallDealt(w, g, 200, t, keeper.id, buyer.id, purse, pack, 7) // 2 units to the buyer's pack, 7 coin to the keeper's pack
 */
export function stallDealt(w, g, q, t, keeperId, buyerId, purse, pack, coin, ownerId = buyerId) {
  if (!LEDGERS.has(w)) return;
  apply(w, "stall_deal", goodQty(g), q, CRATE(t, keeperId), PACK({id: buyerId}));
  apply(w, "stall_deal", COIN, coin, POOL(purse, ownerId), POOL(pack, keeperId));
}
/** Command. The world beyond the frontier (the player's wallet) pays `amount` coin into a pool for the claim of person `claimantId` (a keeper's pack at a stall): custody goes to the pool, the claim to the keeper. */
export function poolFromOutside(w, pool, claimantId, amount) { if (LEDGERS.has(w)) apply(w, "player_buys", COIN, amount, OUT, POOL(pool, claimantId)); }
/** Command. Pool coin leaves for the world beyond the frontier (the player sold goods to the claimant): custody and claim go from the pool to OUT (pools.js poolToOutside). */
export function poolToOutside(w, pool, claimantId, amount) { if (LEDGERS.has(w)) apply(w, "player_sells", COIN, amount, POOL(pool, claimantId), OUT); }
/** Command. The player's goods enter the sim: q centi-units of good g go from the source "outside" (the world beyond the frontier; the sink of the same name takes goods the player buys) into the buyer's pack. */
export function playerSold(w, g, q, buyerId) { if (LEDGERS.has(w)) apply(w, "player_sells", goodQty(g), q, SRC("outside"), PACK({id: buyerId})); }
/** Command. Person `claimant` puts coin into named pool `pool` (pools.js poolDeposit): custody goes from them to the pool, the claim stays with them. */
export function poolIn(w, why, pool, claimant, amount) { if (LEDGERS.has(w)) apply(w, "pool_in:" + why, COIN, amount, P(claimant), POOL(pool, claimant.id)); }
/** Command. Person `from` puts coin into the pool for the claim of `claimantId` (a person id, or null: nobody's): custody goes to the pool, the claim to the claimant (pools.js chestFill: a dead person's coin, claimed by their creditors and kin). */
export function poolFill(w, why, pool, from, claimantId, amount) { if (LEDGERS.has(w)) apply(w, "pool_in:" + why, COIN, amount, P(from), POOL(pool, claimantId)); }
/** Command. Coin of the share of `claimantId` (a person id or null) in `pool` goes to person `to` (pools.js): custody goes from the pool to `to`, and so does the claim (a refund is `to` = the claimant; null: taking what is nobody's). */
export function poolOut(w, why, pool, claimantId, to, amount) { if (LEDGERS.has(w)) apply(w, "pool_out:" + why, COIN, amount, POOL(pool, claimantId), P(to)); }
/** Command. A claim on coin in the pool passes from one claimant to another (ids or null) with no custody change (a claimant died: their share becomes nobody's). */
export function poolClaim(w, why, pool, fromId, toId, amount) { if (LEDGERS.has(w)) apply(w, "claim_moved:" + why, COIN, amount, POOL(pool, fromId), POOL(pool, toId)); }
/** Command. Person n's store loses q centi-units of good g to the named sink (eaten, used_in_work, worn, spoiled...). Without a sink name nothing is booked (the audit then reports the change). */
export function storeOut(w, sink, g, q, n) { if (sink && LEDGERS.has(w)) apply(w, sink, goodQty(g), q, P(n), SNK(sink)); }
/** Command. Person `from` hands q of good g from their store to person `to`'s store (bequest, gift, tool delivery). */
export function handOver(w, kind, g, q, from, to) { if (LEDGERS.has(w)) apply(w, kind, goodQty(g), q, P(from), P(to)); }
/** Command. Person n's q of good g goes onto the ground at the place of town t (stock nobody listed). */
export function toGround(w, kind, g, q, n, t) { if (LEDGERS.has(w)) apply(w, kind, goodQty(g), q, P(n), G0(t)); }
/** Command. Person `giver`'s listing on town t's stall gives q of good g to person `to` (help.js). */
export function listingGift(w, g, q, t, giver, to) { if (LEDGERS.has(w)) apply(w, "gift", goodQty(g), q, L(t, giver.id), P(to)); }
/** Command. A person comes into the world (kind "birth" or "arrival", both registered sources) at place n.town. */
export function born(w, kind, n) { if (LEDGERS.has(w)) apply(w, kind, PERSON, 1, SRC(kind), AT(n.town)); }
/** Command. Person n has just died (call after alive was cleared, before n.town changes): they leave their place for the sink "death". */
export function died(w, n) { if (LEDGERS.has(w)) apply(w, "death", PERSON, 1, AT(n.town), SNK("death")); }
/** Command. A person moves between two places (town ids, -1 = the road with the bandits). */
export function moved(w, from, to) { if (LEDGERS.has(w)) apply(w, "moved", PERSON, 1, AT(from), AT(to)); }
/** Command. A camp's loot of good g (q centi-units) goes to guard `to` (the camp's first captor) or, with no guard, is lost (sink "lost"). */
export function lootOut(w, camp, g, q, to) { if (LEDGERS.has(w)) apply(w, "loot_seized", goodQty(g), q, LOOT(camp), to ? P(to) : SNK("lost")); }
/**
 * Command. Caravan c is loaded: its cargo (c.good, c.q) moves from trader n's store onto the caravan (switch cargoOnce on: depart took it out of the store). With the switch off the trader's store still holds what buyNow
 * delivered to it, so the cargo is booked from the registered source "unaccounted" detail "cargo_copied" (FINDING C1: the goods exist twice).
 */
export function cargoLoaded(w, c, n, fromStore) {
  if (!LEDGERS.has(w)) return;
  apply(w, "cargo_loaded", goodQty(c.good), c.q, fromStore ? P(n) : SRC("unaccounted", "cargo_copied"), CAR(c));
}
/** Command. A camp takes `stolen` centi-units of caravan c's cargo: the custody goes to the camp, the claim to nobody (a robbery). */
export function cargoRobbed(w, c, camp, stolen) { if (LEDGERS.has(w)) apply(w, "robbed", goodQty(c.good), stolen, CAR(c), LOOT(camp)); }
/** Command. q of caravan c's cargo spoils on the road. */
export function cargoSpoiled(w, c, q) { if (LEDGERS.has(w)) apply(w, "spoiled", goodQty(c.good), q, CAR(c), SNK("spoiled")); }
/** Command. q of caravan c's cargo goes to person p's store (estateChain: a dead trader's cargo passes by the chain). */
export function cargoToPerson(w, kind, c, q, p) { if (LEDGERS.has(w)) apply(w, kind, goodQty(c.good), q, CAR(c), P(p)); }
/** Command. A person's caravan c is lost with its trader (kill). */
export function cargoLost(w, c) { if (LEDGERS.has(w)) apply(w, "cargo_lost", goodQty(c.good), c.q, CAR(c), SNK("cargo_lost")); }
/** Command. The rest of caravan c's cargo goes to the stall of town `to`: onto the trader's listing, or (a dead trader) onto the ground. */
export function cargoToStall(w, c, to, traderAlive) { if (LEDGERS.has(w)) apply(w, "caravan_arrived", goodQty(c.good), c.q, CAR(c), traderAlive ? L(to, c.trader) : G0(to)); }
/** Command. Person n grows q of good g in their own garden (sim.js garden): source "garden". */
export function gardened(w, g, q, n) { if (LEDGERS.has(w)) apply(w, "garden", goodQty(g), q, SRC("garden"), P(n)); }
/** Command. The listing of person n on town t's stall is taken back into n's own store (market.js withdraw). */
export function fromListing(w, kind, g, q, t, n) { if (LEDGERS.has(w)) apply(w, kind, goodQty(g), q, L(t, n.id), P(n)); }
/** Command. Person n lists q of good g from their own store on town t's stall (heldlist.js listHeld, switch listHeld): store -> listing. */
export function toListing(w, kind, g, q, t, n) { if (LEDGERS.has(w)) apply(w, kind, goodQty(g), q, P(n), L(t, n.id)); }
/** Command. Seller `sellerId`'s listing in town t loses q of good g to a named sink (spoiled, worn). */
export function fromListingTo(w, sink, g, q, t, sellerId) { if (LEDGERS.has(w)) apply(w, sink, goodQty(g), q, L(t, sellerId), SNK(sink)); }
/**
 * Command. The stall of town t has lost q centi-units of good g to a named sink (market.js lose). `claims` are the listings [seller id, centi, askK] AFTER the loss and `cut[i]` what listing i was cut by (the sim rounds each
 * listing down, so the cuts add up to R, a little more or less than q). R <= q: each listing's cut goes to the sink and the ground loses the rest. R > q: the sink gets q in all, in proportion to the cuts, and the rest of each cut
 * stays on the stall as unlisted goods on the ground (a seller's rounding loss of ownership, custody unchanged).
 * @example listingsLose(w, "spoiled", 0, 10, t, [[7, 40, 1]], [6]) // listing 7 -> sink 6, ground -> sink 4
 */
export function listingsLose(w, sink, g, q, t, claims, cut) {
  if (!LEDGERS.has(w)) return;
  let R = 0; for (const x of cut) R += x;
  const k = R > q + EPS ? q / R : 1, qty = goodQty(g), snk = SNK(sink), ground = G0(t);
  claims.forEach((c, i) => { apply(w, sink, qty, cut[i] * k, L(t, c[0]), snk); if (k < 1) apply(w, "lapse", qty, cut[i] - cut[i] * k, L(t, c[0]), ground); });
  apply(w, sink, qty, Math.max(0, q - R), ground, snk);
}
/** Command. Person n makes q of good g by the work of `job`: it appears (source "work", detail the job) `where`: "store" (n's own), "pack" (the body made it into its pack: nearitems.js packMake), "listing" (n's listing on town t's stall) or "ground" (t's unlisted stock). */
export function made(w, job, g, q, n, t, where) { if (LEDGERS.has(w)) apply(w, "made", goodQty(g), q, SRC("work", job), where === "store" ? P(n) : where === "pack" ? PACK(n) : where === "listing" ? L(t, n.id) : G0(t)); }

/**
 * Pure function. Where goods bought through an order end up: used up (upkeep, comforts), laid into the project the order names (the building under construction holds them: buildings.js), used up in another take (the mill's upkeep,
 * the festival: the sink "built_into" with the order's kind), or into the holder's own store.
 * @example destOf({consume: true, kind: "upkeep", holder: {id: 4}}, {id: 3}) // the sink "consumed:upkeep"
 * @example destOf({take() {}, kind: "material", project: {id: 2}}, {id: 3}).c // "bp3:2"
 */
export function destOf(o, t) { return o.consume ? SNK("consumed", o.kind) : o.take ? (o.project ? PRJ(t, o.project) : SNK("built_into", o.kind)) : P(o.holder); }

// ---------------------------------------------------------------- the snapshot and the day-end audit

/**
 * Query. The world as two books: custody (by holder) and claim (by owner), for coin, goods and people. Coin: every person's, the frontier's account (w.outside), and any town treasury, escrow or project coin (these are NOT holders: they show up as a
 * mismatch, which is the test that no town holds coin). Goods: every person's store, every stall listing, the ground at each town (stall stock less the listings), caravans, camp loot. People: the living, by place.
 * @returns {{cust: Map<string, Map<string, number>>, claim: Map<string, Map<string, number>>}} quantity -> holder -> amount
 */
export function snapshotOf(w) {
  const cust = new Map(), claim = new Map(), unheld = [];
  const add = (qty, h, v) => { if (v) { bump(cust, qty, h.c, v); bump(claim, qty, h.o, v); } };
  const odd = (qty, name, v) => { bump(cust, qty, name, v); bump(claim, qty, name, v); unheld.push({name, coin: v}); }; // coin held by something that is not a holder: a town-level or unnamed place that nobody holds
  for (const n of w.npcs) {
    add(COIN, P(n), n.coin);
    if (n.hold) for (let g = 0; g < GOODS.length; g++) add(goodQty(g), P(n), n.hold[g]);
    if (n.alive) add(PERSON, AT(n.town), 1);
  }
  add(COIN, OUT, w.outside);
  for (const t of w.towns) for (const e of t.placed ?? []) if (!e.dead) for (let g = 0; g < GOODS.length; g++) add(goodQty(g), P(w.npcs[e.owner]), e.q[g]); // roomplace.js (switch room): a living owner's goods placed in another house stay his, custody p<id> as in his store (a dead owner's entry IS his store, counted above)
  for (const t of w.towns) if (t.coinGround) add(COIN, COINGROUND(t), t.coinGround); // coinLand: coin lying on a town's ground
  for (const pool of w.pools ?? []) addPool(w, pool, cust, claim, unheld);
  for (const t of w.towns) {
    if (t.treasury) odd(COIN, "treasury" + t.id, t.treasury);
    for (const b of t.bounties) if (b.escrow) odd(COIN, "escrow" + t.id, b.escrow);
    for (const p of t.projects) if (p.coin) odd(COIN, "works" + t.id, p.coin);
    for (let g = 0; g < GOODS.length; g++) {
      let listed = 0;
      for (const c of t.claims[g]) { add(goodQty(g), L(t, c[0]), c[1]); listed += c[1]; }
      add(goodQty(g), G0(t), t.stock[g] - listed);
    }
  }
  for (const pool of w.pools ?? []) for (const [g, shares] of Object.entries(pool.gclaims ?? {})) for (const [key, v] of Object.entries(shares)) add(goodQty(+g), GCHEST(pool, key === "-" ? null : +key), v); // goods in estate chests, by claimant (pools.js)
  for (const r of w.held ?? []) { bump(claim, goodQty(r.g), "p" + r.holder, -r.qty); bump(claim, goodQty(r.g), "p" + r.claimant, r.qty); } // goods a person holds for another: custody stays with the holder, the claim is the claimant's (custody.js)
  for (const r of Object.values(w.placed ?? {})) if (r.good) add(goodQty(GOODS.indexOf(r.good)), PLACED({id: r.town}), Q); // goods set as blocks in the world by near bodies (placed.js): one unit each
  for (const s of w.stalls ?? []) add(goodQty(s.g), CRATE({id: s.town}, s.person), s.centi); // goods in the crate of an open stall (stallsync.js)
  for (const [id, pack] of Object.entries(w.packs ?? {})) for (const [g, q] of Object.entries(pack)) add(goodQty(+g), PACK({id: +id}), q); // goods a body carries outside a stall (packs.js)
  for (const c of w.caravans) add(goodQty(c.good), CAR(c), c.q);
  for (const k of w.camps) for (let g = 0; g < GOODS.length; g++) add(goodQty(g), LOOT(k), k.loot[g]);
  return {cust, claim, unheld};
}

/**
 * Command (mutates the three accumulators). Adds a named pool (pools.js) to a snapshot: its coin in custody under the pool, its claims under each claimant. Throws when the claims do not add up to the coin. A pool that holds coin but whose
 * custodian is not a living person is reported in `unheld` (coin that nobody holds) and the audit counts it.
 */
function addPool(w, pool, cust, claim, unheld) {
  let claimed = 0;
  for (const [id, v] of Object.entries(pool.claims)) { if (v) { bump(claim, COIN, id === "-" ? "-" : "p" + id, v); claimed += v; } }
  if (claimed !== pool.coin) throw new Error("frontier v9 ledger: the claims on pool " + JSON.stringify(pool) + " add up to " + claimed + ", not to its coin");
  if (!pool.coin) return;
  bump(cust, COIN, "pool:" + pool.id, pool.coin);
  if (!pool.chest && !w.npcs[pool.custodian]?.alive) unheld.push({name: "pool " + pool.name + " (custodian " + pool.custodian + " is not alive)", coin: pool.coin});
}

/**
 * Pure function. The differences between two books (quantity -> holder -> amount): every holder whose balances differ by more than EPS (coin and people: by any amount), as {key: "quantity|holder", book, world}. Sources and sinks
 * are left out (they are not in the world: they only balance the books).
 * @example diffBooks(new Map([["coin", new Map([["p1", 5]])]]), new Map([["coin", new Map([["p1", 4]])]])) // [{key: "coin|p1", book: 5, world: 4}]
 */
export function diffBooks(book, world) {
  const out = [];
  for (const qty of new Set([...book.keys(), ...world.keys()])) {
    const b = book.get(qty) || new Map(), x = world.get(qty) || new Map(), tol = qty.startsWith("g:") ? EPS : 0;
    for (const h of new Set([...b.keys(), ...x.keys()])) {
      if (h.startsWith("src:") || h.startsWith("snk:")) continue;
      const bv = b.get(h) || 0, xv = x.get(h) || 0;
      if (Math.abs(bv - xv) > tol) out.push({key: qty + "|" + h, book: bv, world: xv});
    }
  }
  return out;
}

/**
 * Command. The day-end audit: the snapshot of the world minus the snapshot of the day before must equal the sum of the day's events (the books, which started from the day before's snapshot). Every difference is a change that bypassed the ledger.
 * Then the books restart from today's snapshot, so each day is judged alone. Returns the day's mismatches.
 * PRODUCTION MAY SWITCH THE DAILY AUDIT OFF: it is a check, not part of the simulation. A world with no ledger (startLedger never called, switch ledger off) skips it in one WeakMap lookup and the world is identical (tests/frontier_ledger.mjs S1c);
 * the audit costs about 3.6 CPU points (measured by kernel2). The tests call it through sim.js dayOf, which runs endOfDay at the end of every day.
 */
export function endOfDay(w) {
  const led = LEDGERS.get(w);
  if (!led) return [];
  const snap = snapshotOf(w), found = [...diffBooks(led.cust, snap.cust).map(d => ({...d, which: "custody"})), ...diffBooks(led.claim, snap.claim).map(d => ({...d, which: "claim"})), ...auditBuildings(w, led), ...auditNear(w), ...auditTabs(w)];
  for (const d of found) {
    led.mismatches.count++;
    const k = d.which + " " + d.key.split("|")[0] + " " + d.key.split("|")[1].replace(/[0-9:]+/g, "#");
    led.mismatches.byKey.set(k, (led.mismatches.byKey.get(k) || 0) + 1);
    if (led.mismatches.examples.length < MAX_EXAMPLES) led.mismatches.examples.push({day: w.day, ...d});
  }
  if (snap.unheld.length) {
    led.unheld.days++;
    for (const u of snap.unheld) { led.unheld.coin += u.coin; if (led.unheld.examples.length < MAX_EXAMPLES) led.unheld.examples.push({day: w.day, ...u}); }
  }
  led.cust = snap.cust; led.claim = snap.claim; led.days++; led.snapDay = w.day;
  return found;
}
