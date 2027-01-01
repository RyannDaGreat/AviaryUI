// Frontier v9 placed blocks (kernel7, bar PL1; switch ID.v9.packs, off by default; not approved by the owner). A block a near body sets in the world is one unit that left its pack for a named holder, so it neither vanishes nor stays in the pack:
// w.placed = {"x,y,z": {town, by, day, good | item (+ origin)}}, one record per placed block, keyed by its cell (the position is kept: a break names the cell). A sim good (stone, planks, logs) is held by the ledger holder PLACED(town)
// (ledger.js; goods owned by nobody, outside the far sim's stock: the far sim never reads w.placed); a near item (a torch, a workbench made near: nearitems.js) keeps its lot origin in the record.
// block_place: pack (or register) -> record. block_break: record -> the breaker's pack (any person in the same town; the origin of a near item is kept in the new lot, how "broken", via the record's origin). w.placed is made on first use.
import {ID, GOODS, Q} from "./data.js";
import {EPS, packPlaced} from "./ledger.js";
import {packHeld} from "./packs.js";
import {who, addLot, takeLots} from "./nearitems.js";
import {log, nameOf, householdsOf, peopleOf} from "./sim.js";
import {purseOf} from "./shopsync.js";
import {poolPayOut} from "./pools.js";

/** Pure function (always throws). An Error naming the offending call. @example fail("bad", {at: [1, 2, 3]}) // throws "frontier v9 placed: bad {"at":[1,2,3]}" */
const fail = (what, extra) => { throw new Error("frontier v9 placed: " + what + " " + JSON.stringify(extra)); };

/** Pure function. The registry key of a cell. @example cellKey([1, 0, -2]) // "1,0,-2" */
export const cellKey = at => {
  if (!Array.isArray(at) || at.length !== 3 || !at.every(Number.isInteger)) fail("at is [x, y, z] whole numbers (a cell)", {at});
  return at.join(",");
};

/**
 * Command. block_place: the person sets one block at cell `at`: a sim `good` leaves their pack for the town's placed blocks (event "block_place"), or a near `item` leaves their register (it keeps its origin in the record). The cell must be free of a record.
 * Mutates w.placed, w.packs or the register, the ledger.
 * @param {object} cmd {kind: "block_place", person, at: [x, y, z], good | item}
 * @returns {{placed: number}} blocks placed in the world by near bodies, all towns
 * @example blockPlace(w, {kind: "block_place", person: 7, at: [3, 0, 1], good: "stone"}) // {placed: 1}: one stone left the pack of person 7 and sits at (3,0,1)
 */
export function blockPlace(w, cmd) {
  const n = who(w, {...cmd, qty: 1}, "qty", cmd.good ?? cmd.item), key = cellKey(cmd.at), t = w.towns[n.town];
  if (w.placed?.[key]) fail("a placed block is already at this cell", cmd);
  if ((cmd.good === undefined) === (cmd.item === undefined)) fail("name a good or an item, not both", cmd);
  const rec = {town: t.id, by: n.id, day: w.day, ...(ID.v9.placedOwner ? {owner: n.id} : {})}; // placedOwner: the placer owns the block
  if (cmd.good !== undefined) {
    const g = GOODS.indexOf(cmd.good);
    if (g < 0) fail("unknown good", cmd);
    if (packHeld(w, n.id, g) < Q - EPS) fail("the pack holds none of that", cmd);
    const pack = w.packs[n.id]; pack[g] -= Q; if (pack[g] < EPS) delete pack[g]; if (!Object.keys(pack).length) delete w.packs[n.id];
    packPlaced(w, "block_place", g, Q, n, t, false);
    rec.good = cmd.good;
  } else {
    rec.item = cmd.item; rec.origin = takeLots(w, n.id, cmd.item, 1)[0].origin;
  }
  (w.placed ??= {})[key] = rec;
  log(w, "block_place", t.id, [n.id], -1, nameOf(n) + " set " + (cmd.good ?? cmd.item) + " at " + key, {at: cmd.at, good: cmd.good, item: cmd.item});
  return {placed: Object.keys(w.placed).length};
}

/**
 * Command. block_break: the person takes back the block placed at cell `at` into their pack (a good) or register (a near item). The record must exist (a block nobody placed gives its drops as the source "work"). Mutates w.placed, w.packs or the register, the ledger.
 * @param {object} cmd {kind: "block_break", person, at: [x, y, z]}
 * @returns {{good?: string, item?: string}} what came back
 * @example blockBreak(w, {kind: "block_break", person: 7, at: [3, 0, 1]}) // {good: "stone"}
 */
export function blockBreak(w, cmd) {
  const n = who(w, {...cmd, qty: 1}, "qty", "block"), key = cellKey(cmd.at), rec = w.placed?.[key], t = w.towns[n.town];
  if (!rec) fail("no placed block at this cell", cmd);
  if (rec.town !== n.town) fail("the block was placed in another town", cmd);
  const theft = ID.v9.placedOwner && rec.owner !== undefined && !ownsBlock(w, n.id, rec); // placedOwner: a break of another household's block with no sale is a taking without consent: booked, never blocked
  if (rec.good !== undefined) {
    const g = GOODS.indexOf(rec.good);
    packPlaced(w, theft ? "block_theft" : "block_break", g, Q, n, t, true);
    const pack = ((w.packs ??= {})[n.id] ??= {}); pack[g] = (pack[g] ?? 0) + Q;
  } else addLot(w, n.id, rec.item, 1, {how: "broken", by: n.id, day: w.day, via: rec.origin});
  delete w.placed[key]; if (!Object.keys(w.placed).length) delete w.placed;
  log(w, "block_break", t.id, [n.id], -1, nameOf(n) + " took back " + (rec.good ?? rec.item) + " from " + key, {at: cmd.at, good: rec.good, item: rec.item});
  if (theft) log(w, "block_theft", t.id, [n.id, rec.owner], -1, nameOf(n) + " broke " + (rec.good ?? rec.item) + " at " + key + " off the block of " + nameOf(w.npcs[rec.owner]) + " without asking", {at: cmd.at, good: rec.good, item: rec.item, owner: rec.owner});
  return {...(rec.good !== undefined ? {good: rec.good} : {item: rec.item}), ...(theft ? {theft: true} : {})};
}

/**
 * Query (reads the town's households). Whether person `person` owns the placed block `rec`: its owner, or someone of the owner's household (a couple and their children: householdsOf).
 * A record with no owner (placedOwner off when it was set) belongs to nobody: every person owns it.
 * @param {object} w @param {number} person @param {{owner?: number}} rec
 * @example ownsBlock(w, 7, {owner: 7}) // true
 * @example ownsBlock(w, 9, {owner: 7}) // false when 9 is no one of the household of 7 (a stranger)
 */
export function ownsBlock(w, person, rec) {
  if (rec.owner === undefined || rec.owner === person) return true;
  const o = w.npcs[rec.owner], n = w.npcs[person];
  if (!o || !n || o.town !== n.town) return false;
  return householdsOf(w, peopleOf(w, n.town)).some(f => f.some(m => m.id === rec.owner) && f.some(m => m.id === person));
}

/**
 * Command. block_sale (switch placedOwner): the owner of a placed block sells it to a buyer: `coin` whole copper go from the buyer's open purse (shop_open) to the owner's coin, and the block's owner becomes the buyer, who may then break it
 * as his own. Coin 0 is a sale wholly on a tab (tab_sale with deal block_sale books the tab). The block stays where it is. Mutates the purse pool, the owner's coin, w.placed, the books and the ledger (poolOut).
 * @param {object} cmd {kind: "block_sale", town, owner, buyer, at: [x, y, z], coin (whole copper, 0 or more)}
 * @returns {{at: number[], coin: number}}
 * @example blockSale(w, {kind: "block_sale", town: 0, owner: 7, buyer: 9, at: [3, 0, 1], coin: 2}) // {at: [3, 0, 1], coin: 2}: person 9 paid 2 copper to person 7 and now owns the block
 */
export function blockSale(w, cmd) {
  if (!ID.v9.placedOwner) fail("switch placedOwner is off", cmd);
  const key = cellKey(cmd.at), rec = w.placed?.[key], owner = w.npcs[cmd.owner], buyer = w.npcs[cmd.buyer];
  if (!rec) fail("no placed block at this cell", cmd);
  if (!owner?.alive || !buyer?.alive || owner.town !== buyer.town || owner.town !== cmd.town || rec.town !== cmd.town) fail("owner and buyer are alive in the town of the block", cmd);
  if (cmd.owner === cmd.buyer) fail("nobody buys from themselves", cmd);
  if (!ownsBlock(w, cmd.owner, rec)) fail("the seller does not own the block", {cmd, owner: rec.owner});
  if (!Number.isInteger(cmd.coin) || cmd.coin < 0) fail("coin is whole copper, 0 or more", cmd);
  if (cmd.coin > 0) {
    const purse = purseOf(w, buyer.id);
    if (!purse) fail("the buyer has no purse open", cmd);
    const pool = w.pools.find(p => p.id === purse.pool), payer = w.npcs[purse.donor ?? purse.person];
    poolPayOut(w, pool, payer, owner, cmd.coin, "block_sale");
  }
  rec.owner = buyer.id;
  log(w, "block_sale", rec.town, [owner.id, buyer.id], -1, nameOf(buyer) + " bought the block " + (rec.good ?? rec.item) + " at " + key + " from " + nameOf(owner) + " for " + cmd.coin + " coin", {at: cmd.at, coin: cmd.coin});
  return {at: cmd.at, coin: cmd.coin};
}

/**
 * Command. block_unbooked (switch placedOwner): a near body set a block of an item the sim has no place for (not a good, not a near item): the sim cannot book it, so it NAMES it in the log (event "block_unbooked") instead of the desk skipping it silently. Moves nothing. Mutates the log.
 * @param {object} cmd {kind: "block_unbooked", person, at: [x, y, z], item}
 * @returns {{item: string}}
 * @example blockUnbooked(w, {kind: "block_unbooked", person: 7, at: [3, 0, 1], item: "dirt"}) // {item: "dirt"}
 */
export function blockUnbooked(w, cmd) {
  if (!ID.v9.placedOwner) fail("switch placedOwner is off", cmd);
  const n = w.npcs[cmd.person]; cellKey(cmd.at);
  if (!n?.alive || n.town < 0) fail("the person is not alive in a town", cmd);
  if (typeof cmd.item !== "string") fail("item is the key of the placed item", cmd);
  log(w, "block_unbooked", n.town, [n.id], -1, nameOf(n) + " set " + cmd.item + " at " + cmd.at.join(",") + ": the sim has no place for it, nothing is booked", {at: cmd.at, item: cmd.item});
  return {item: cmd.item};
}
