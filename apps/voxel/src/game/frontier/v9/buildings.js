// Frontier v9 buildings as a QUANTITY counted in items (kernel2, theory1 spec 3.1: "houses"). ACCOUNTING ONLY, behind the ledger switch (ledger.js): with the switch off nothing here runs and nothing here changes the world.
// With the `items` switch one sim unit is one game item (goods_table.js ITEMS_BASE), so the counts below are real items: a house is 91 planks, 38 logs and 48 rubble (24 stone_brick); the thatch and fittings of the game's real
// house (about 248 blocks in all) are not goods in the sim yet, so they are not counted.
//
// THE MODEL. A building under construction is a holder of the items laid so far (PRJ). A finished building is a holder of its items (BLD): "completed" moves everything laid in the project into it. Damage destroys items: a building
// at damage d holds full x (1 - REPAIR_SHARE x d) (ruined: d = 1), because the sim's repairs cost REPAIR_SHARE of the lost share: the rest stays in the rubble and is reused (SALVAGE: it never leaves the building, repair lays only
// what was destroyed). What is destroyed goes to the sink "decayed". A repair lays items into a project, and when it finishes the building holds them again: a mended building holds exactly its `full` strength again (the sim rounds a repair's
// materials up to whole units: of the goods the building is made of, what was laid beyond what it lacked is booked to the sink "leftover", so a like-for-like mend conserves and the building does not grow; a good it is not made of (a cabin mend in wood) stays in it; a mend that laid LESS than was lacking leaves the building
// weaker, and its `full` falls to what it holds). A mend project replaced by a bigger damage drops its laid items into the sink "lost" (a finding). Houses the sim
// makes with no materials (a founded town's first houses) come from the source "founding". Materials a builder makes by hand come from the source "work" (detail by_hand).
// Structures keep their own books in the ledger (led.bld: custody, claim, the day's touched set, `full` per building): the world holds no item counts for them. The day-end audit (auditBuildings) compares the books with what the
// world implies: every project in the world (cost0 less what it still needs), every standing building that is damaged or ruined (full x (1 - REPAIR_SHARE x damage)), and every structure an event touched that day.
import {BUILD, FOOD_WORKS, RING_COST, REPAIR_SHARE, GOODS, G, Q} from "./data.js";
import {apply, ledgerOf, goodQty, itemOf, bump, BLD, PRJ, ROAD, SRC, SNK, EPS} from "./ledger.js";

/** The state of a building that stands whole. */
export const WHOLE = {damage: 0, ruined: false};

/** Pure function. A cost table in units ({plank: 10}) as centi-units ({plank: 1000}). @example centiOf({plank: 10, stone: 4}) // {plank: 1000, stone: 400} */
export const centiOf = cost => Object.fromEntries(Object.entries(cost).map(([g, units]) => [g, units * Q]));

/** Pure function. Items scaled by a factor. @example scaleItems({plank: 1000}, 0.75) // {plank: 750} */
export const scaleItems = (items, k) => Object.fromEntries(Object.entries(items).map(([g, v]) => [g, v * k]));

/** Pure function. Items added together. @example addItems({plank: 5}, {plank: 2, wood: 1}) // {plank: 7, wood: 1} */
export const addItems = (a, b) => { const out = {...a}; for (const g in b) out[g] = (out[g] ?? 0) + b[g]; return out; };

/** Pure function. The share of its full items a building holds at a given state: 1 - REPAIR_SHARE x damage (ruined: damage 1). @example heldShare({damage: 0.5, ruined: false}) // 0.75  @example heldShare({damage: 0, ruined: true}) // 0.5 */
export const heldShare = ({damage = 0, ruined}) => 1 - REPAIR_SHARE * (ruined ? 1 : damage);

/** Pure function. The state of a building record. @example stateOf({damage: 0.2, ruined: false}) // {damage: 0.2, ruined: false} */
export const stateOf = b => ({damage: b.damage || 0, ruined: !!b.ruined});

/** Pure function. The items a project has had laid into it so far: what it asked for (cost0) less what it still needs, per good id, in centi-units. @example laidOf({cost0: {plank: 1000}, need: {plank: 400}}) // {plank: 600} */
export const laidOf = p => Object.fromEntries(Object.keys(p.cost0).map(g => [g, p.cost0[g] - Math.max(0, p.need[g] ?? 0)]).filter(([, v]) => v > EPS));

/**
 * Query (reads the BUILD, FOOD_WORKS and RING_COST tables, which the `items` switch rewrites). The full-strength items of standing building b when the books have no record of what built it (the opening world), in centi-units per good id.
 * A ring costs RING_COST.stone times its number. Throws for a kind with no cost.
 * @example defaultFull({built: []}, {kind: "house"}) // {plank: 1000, stone: 400} (the v9 table; 91 planks, 38 logs and 48 stone with the items switch)
 */
export function defaultFull(t, b) {
  if (b.kind === "ring") return centiOf({stone: RING_COST.stone * (t.built.filter(x => x.kind === "ring").indexOf(b) + 1)});
  const spec = FOOD_WORKS.find(x => x.name === b.kind) ?? BUILD[b.kind];
  if (!spec) throw new Error("frontier v9 buildings: no cost for a building of kind " + JSON.stringify(b.kind));
  return centiOf(spec.cost);
}

const keyOf = (t, b) => t.id + ":" + b.id;
/** Query. The full-strength items of building b: what its builders laid (the books' record), else the table's cost. */
const fullOf = (led, t, b) => led.bld.full.get(keyOf(t, b)) ?? defaultFull(t, b);
/** Query. The items the world says building b holds. */
const impliedItems = (led, t, b) => scaleItems(fullOf(led, t, b), heldShare(stateOf(b)));
/** Query. What the books say structure `holder` holds, per good id, in centi-units. */
const bookedAt = (led, holder) => Object.fromEntries(GOODS.map((g, i) => [g, led.bld.cust.get(goodQty(i))?.get(holder.c) ?? 0]).filter(([, v]) => v > EPS));
/** Command. Books each item of `items` moving from one holder to another under `kind`. */
const moveAll = (w, kind, items, from, to) => { for (const g in items) apply(w, kind, goodQty(G[g]), items[g], from, to); };

/** Command. The opening balance: every standing building holds its table cost at its damage, every project holds what is laid in it (nothing is booked as an event). Called by startLedger. */
export function genesisBuildings(w, led) {
  const open = (holder, items) => { for (const g in items) { bump(led.bld.cust, goodQty(G[g]), holder.c, items[g]); bump(led.bld.claim, goodQty(G[g]), holder.o, items[g]); } };
  for (const t of w.towns) {
    for (const b of t.built) open(BLD(t, b), impliedItems(led, t, b));
    for (const p of t.projects) open(PRJ(t, p), laidOf(p));
  }
}

// ---------------------------------------------------------------- the hooks (each is a no-op without a ledger)

/** Command. Hook: a builder made `name` (a good id) by hand for project p (sim.js gatherByHand): `before` is p.need[name] before it fell. The items appear from the source "work" (by_hand) inside the project. */
export function handLaid(w, t, p, name, before) {
  if (ledgerOf(w)) apply(w, "laid_by_hand", goodQty(G[name]), before - Math.max(0, p.need[name]), SRC("work", "by_hand"), PRJ(t, p));
}

/**
 * Pure function. What a mended building keeps of the items laid in its repair project: per good the building is made of, what it lacks to be whole again (full less held), at most what was laid; the rest is surplus (the sim rounds a repair up to whole units). A good the building is NOT made of (a cabin's wood laid into a plank house when the store ran short) is kept whole: the building changes its make-up (the repair's materials are the town's choice).
 * @example mendSplit({plank: 1000}, {plank: 750}, {plank: 300}) // {kept: {plank: 250}, surplus: {plank: 50}}
 * @example mendSplit({plank: 1000}, {plank: 750}, {plank: 200}) // {kept: {plank: 200}, surplus: {plank: 0}} (laid less than lacking: the building stays weaker)
 * @example mendSplit({plank: 1000}, {plank: 750}, {wood: 400}) // {kept: {wood: 400}, surplus: {wood: 0}} (a cabin mend in wood)
 */
export function mendSplit(full, held, laid) {
  const kept = {}, surplus = {};
  for (const g in laid) { kept[g] = g in full ? Math.min(laid[g], Math.max(0, full[g] - (held[g] ?? 0))) : laid[g]; surplus[g] = laid[g] - kept[g]; }
  return {kept, surplus};
}

/**
 * Command. Hook: project p of town t is finished and building b (a new building, a mended or rebuilt one, or a tavern built up into a hall) now holds what was laid in it. Everything in the project's holder moves into the building
 * ("completed"); the building's full strength becomes what it then holds at the state `after` (WHOLE for a new, mended or rebuilt one; its own state for a tavern built up while ruined). Call BEFORE the sim clears b.damage.
 * @example finished(w, t, p, b) // house 7 holds the 91 planks, 38 logs and 48 stone its builders laid
 */
export function finished(w, t, p, b, after = WHOLE) {
  const led = ledgerOf(w);
  if (!led) return;
  const laid = bookedAt(led, PRJ(t, p)), held = bookedAt(led, BLD(t, b));
  const {kept, surplus} = Object.keys(held).length && heldShare(after) === 1 ? mendSplit(fullOf(led, t, b), held, laid) : {kept: laid, surplus: {}}; // a new building keeps all it was given
  moveAll(w, "completed", kept, PRJ(t, p), BLD(t, b));
  moveAll(w, "mend_surplus", surplus, PRJ(t, p), SNK("leftover", "mend"));
  led.bld.full.set(keyOf(t, b), scaleItems(addItems(held, kept), 1 / heldShare(after)));
}

/** Command. Hook: the project of a road segment is finished: what was laid stays in the road of edge e. */
export function roadFinished(w, t, p, e) {
  const led = ledgerOf(w);
  if (led) moveAll(w, "completed", bookedAt(led, PRJ(t, p)), PRJ(t, p), ROAD(e));
}

/** Command. Hook: a building came into being with no project and no materials (a founded town's first houses): from the source "founding", at the table's cost. */
export function raised(w, t, b) {
  const led = ledgerOf(w);
  if (!led) return;
  const full = defaultFull(t, b);
  led.bld.full.set(keyOf(t, b), full);
  moveAll(w, "founding", full, SRC("founding", b.kind), BLD(t, b));
}

/**
 * Command. Hook: building b changed state (damage, a ruin) from `before`: the items it no longer holds are destroyed (sink "decayed", detail `why`). The rest stays in it as rubble that a repair reuses.
 * @example damaged(w, t, b, {damage: 0, ruined: false}, "storm") // a house ruined: half its items decayed
 */
export function damaged(w, t, b, before, why) {
  const led = ledgerOf(w);
  if (!led) return;
  const full = fullOf(led, t, b), was = scaleItems(full, heldShare(before)), now = scaleItems(full, heldShare(stateOf(b)));
  for (const g in full) apply(w, "decay", goodQty(G[g]), Math.max(0, was[g] - now[g]), BLD(t, b), SNK("decayed", why));
}

/** Command. Hook: project p is dropped before it is finished (an older mend replaced by one for the new total): what was laid in it is lost (sink "lost", a finding). */
export function dropped(w, t, p) {
  const led = ledgerOf(w);
  if (led) for (const [g, v] of Object.entries(bookedAt(led, PRJ(t, p)))) apply(w, "dropped_project", goodQty(G[g]), v, PRJ(t, p), SNK("lost", "dropped project"));
}

// ---------------------------------------------------------------- the day-end audit and the queries

/**
 * Query. Day-end audit of the structures: the books against what the world implies, for every project in the world, every building that is damaged or ruined, and every structure an event touched today. Returns the mismatches
 * ({key: "quantity|holder", book, world, which}); clears the touched set. Roads are not checked (the world holds no item count for them).
 */
export function auditBuildings(w, led) {
  const implied = impliedOf(w, led, false);
  for (const name of led.bld.touched) {
    if (implied.has(name) || name.startsWith("br")) continue;
    const [town, id] = name.replace(/^bp?/, "").split(":").map(Number), t = w.towns[town], isBuilding = !name.startsWith("bp");
    const b = isBuilding ? t.built.find(x => x.id === id) : null;
    implied.set(name, b ? impliedItems(led, t, b) : {}); // a project that is gone, or a building that is not there, holds nothing
  }
  led.bld.touched.clear();
  return mismatchesOf(led, implied);
}

/** Query. Every project in the world and every building (all of them when `all`, else only the damaged or ruined ones, whose items the world changes without telling the books) with the items the world implies: holder name -> items. */
function impliedOf(w, led, all) {
  const implied = new Map();
  for (const t of w.towns) {
    for (const p of t.projects) implied.set(PRJ(t, p).c, laidOf(p));
    for (const b of t.built) if (all || b.ruined || b.damage > 0) implied.set(BLD(t, b).c, impliedItems(led, t, b));
  }
  return implied;
}

/** Query. The holders whose books differ from the items the world implies: [{key: "quantity|holder", book, world, which}]. */
function mismatchesOf(led, implied) {
  const found = [];
  for (const [name, items] of implied) {
    for (let i = 0; i < GOODS.length; i++) {
      const book = led.bld.cust.get(goodQty(i))?.get(name) ?? 0, world = items[GOODS[i]] ?? 0;
      if (Math.abs(book - world) > EPS) found.push({key: goodQty(i) + "|" + name, book, world, which: "custody"});
    }
  }
  return found;
}

/** Query. The audit over EVERY building and project, not only the damaged ones and the touched ones (a test that the cheaper daily audit misses nothing). Does not clear the touched set. */
export function auditAllBuildings(w) {
  const led = ledgerOf(w);
  return led ? mismatchesOf(led, impliedOf(w, led, true)) : [];
}

/**
 * Query. The items every standing structure of town t holds in real game items, by game item name: {"b3:7": {oak_planks: 91, oak_log: 38, rubble: 48}, ...} (with the `items` switch one sim unit is one game item; without it
 * the counts are in sim units). Buildings, projects with something laid, and roads. Empty without a ledger.
 * @example itemsHeld(w, t) // {"b0:1": {oak_planks: 91, oak_log: 38, rubble: 48}, "bp0:4": {oak_planks: 12}}
 */
export function itemsHeld(w, t) {
  const led = ledgerOf(w), out = {};
  if (!led) return out;
  const add = holder => { const items = bookedAt(led, holder); if (Object.keys(items).length) out[holder.c] = Object.fromEntries(Object.entries(items).map(([g, v]) => [itemOf(G[g]), v / Q])); };
  for (const b of t.built) add(BLD(t, b));
  for (const p of t.projects) add(PRJ(t, p));
  return out;
}
