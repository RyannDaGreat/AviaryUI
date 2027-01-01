// Frontier v9 near items (kernel7, bar MR1; switch ID.v9.packs, off by default; not approved by the owner). Some things a near body holds have no sim good: a torch, an arrow, a bow (and the sticks, coal and fibre they are made of).
// The sim cannot count them as goods, so it keeps a REGISTER of them: w.nearItems = {person: [lot]}, a lot = {item (game item key), qty (whole units), origin}. The origin says how the lot came to be and is never dropped:
//   {how: "work", by, day}                      the world gave it (a drop picked up: source "work", as for the goods of a pack)
//   {how: "made", by, day, from: [[key, n]]}    a near act made it; `from` is exactly the game recipe's inputs for this craft (the desk sends the recipe it ran)
//   {how: "given", by, day, via: origin}        another body handed it over (the origin of the giver's lot is kept in `via`)
// The sim-good inputs of a craft (planks, logs) leave the pack at the ledger sink "made_into" with the made item as its detail, one ledger move per good; the near items among the inputs leave the register in the same command.
// The register moves with the person across a far/near/far switch like w.packs (a world field keyed by the person; nothing in the far sim reads it). w.nearBook = {item: {in, out}} counts every unit that entered and left, so the audit can
// tell a lot that was changed without a command. Death: the lots go out of the register by the event "pack_dropped" row (packs.js packToEstate: data.items keeps each origin); the near side lays them as drops at the body.
// Not tracked, so no origin: items outside NEAR (the desk's list, world/packdesk.js): they stay as they were (kit items the body started with, and everything else the sim was never told about).
import {ID, GOODS, Q} from "./data.js";
import {EPS, packMade, coinMinted, made, trayBurnt} from "./ledger.js";
import {heldBy} from "./custody.js";
import {giveGoods, takeGoods} from "./hold.js";
import {COPPER_PER_SILVER, SILVER_PER_GOLD} from "../coins.js";
import {packHeld} from "./packs.js";
import {log, nameOf} from "./sim.js";

/** Pure function (always throws). An Error naming the offending call. @example fail("bad", {person: 1}) // throws "frontier v9 near items: bad {"person":1}" */
const fail = (what, extra) => { throw new Error("frontier v9 near items: " + what + " " + JSON.stringify(extra)); };

/** Query. The living person a near-item command names (switch on, whole units). Throws naming the call. */
export function who(w, cmd, qtyName = "qty", item = cmd.item) {
  const n = w.npcs[cmd.person];
  if (!ID.v9.packs) fail("switch packs is off", cmd);
  if (!n?.alive || n.town < 0 || !w.towns[n.town]?.alive) fail("the person is not alive in a living town", cmd);
  if (typeof item !== "string") fail("item is a game item key", cmd);
  if (!Number.isInteger(cmd[qtyName]) || cmd[qtyName] < 1) fail(qtyName + " is a whole number of units, 1 or more", cmd);
  return n;
}

/** Query. Units of a near item the register holds for a person. @example nearHeld({nearItems: {7: [{item: "torch", qty: 3, origin: {}}]}}, 7, "torch") // 3 */
export const nearHeld = (w, id, item, at) => (w.nearItems?.[id] ?? []).filter(l => l.item === item && l.at === at).reduce((s, l) => s + l.qty, 0);
// TRAY LOTS (kernel19, need8's kiln tray; not approved by the owner): a lot with `at` (a cell key "x,y,z") lies in the container at that cell, not in the pack; its holder is still the person whose register it is (the one who loaded it). nearHeld(w, id, item) counts the PACK
// (`at` undefined); nearHeld(w, id, item, cell) counts what that person holds in the tray at the cell. The book (w.nearBook) counts both: a stash or a fetch moves a lot between pack and tray and changes no book line.

/** Command. Adds a lot to a person's register and counts it in the book. Mutates w.nearItems, w.nearBook. @example addLot(w, 7, "torch", 4, {how: "made", by: 7, day: 3, from: [["stick", 1], ["coal", 1]]}) */
export function addLot(w, id, item, qty, origin, at) {
  ((w.nearItems ??= {})[id] ??= []).push({item, qty, origin, ...(at ? {at} : {})});
  ((w.nearBook ??= {})[item] ??= {in: 0, out: 0}).in += qty;
}

/**
 * Command. Takes `qty` units of `item` from a person's register, oldest lot first; counts them out in the book. Throws when the register holds less. Mutates w.nearItems, w.nearBook.
 * @returns {Array<{item: string, qty: number, origin: object}>} the lots taken (each with its own origin)
 * @example takeLots(w, 7, "stick", 2) // [{item: "stick", qty: 2, origin: {how: "work", ...}}]
 */
export function takeLots(w, id, item, qty, at) {
  if (nearHeld(w, id, item, at) < qty) fail("the register holds less of " + item + (at ? " in the tray at " + at : "") + " than that", {person: id, qty, held: nearHeld(w, id, item, at)});
  const lots = w.nearItems[id], taken = [];
  let need = qty;
  for (const lot of [...lots]) {
    if (lot.item !== item || lot.at !== at || need === 0) continue;
    const take = Math.min(lot.qty, need);
    taken.push({item, qty: take, origin: lot.origin}); lot.qty -= take; need -= take;
    if (lot.qty === 0) lots.splice(lots.indexOf(lot), 1);
  }
  if (!lots.length) delete w.nearItems[id];
  if (!Object.keys(w.nearItems).length) delete w.nearItems;
  w.nearBook[item].out += qty;
  return taken;
}

/**
 * Command. near_up: a body picked up `qty` units of a near item the world gave (a drop): the lot's origin is {how: "work"}. Mutates the register. Event row "near_up".
 * @param {object} cmd {kind: "near_up", person, item (game item key), qty (whole units)}
 * @returns {{units: number}} units of that item the person now holds
 * @example nearUp(w, {kind: "near_up", person: 7, item: "coal", qty: 2}) // {units: 2}
 */
export function nearUp(w, cmd) {
  const n = who(w, cmd);
  const how = cmd.how ?? "work";
  if (how !== "work" && how !== "water") fail("how is work (a drop picked up) or water (a catch)", cmd);
  addLot(w, n.id, cmd.item, cmd.qty, {how, by: n.id, day: w.day});
  return {units: nearHeld(w, n.id, cmd.item)};
}

/**
 * Command. pack_make: a near act made `qty` units of `out` from real inputs. `inputs` = [[game item key, n]], the whole game recipe's inputs of this craft (the desk sends the recipe it ran); `goods` = [[sim good name, whole units]], the part of
 * those inputs that is a sim good: it leaves the pack at the ledger sink "made_into" (detail = out), one move per good. The other inputs leave the register. The made lot is added with origin {how: "made", from: inputs}. Mutates w.packs, the register, the ledger. Event row "near_make".
 * @param {object} cmd {kind: "pack_make", person, out, qty, inputs, goods, near}
 * @returns {{units: number}} units of `out` the person now holds
 * @example packMake(w, {kind: "pack_make", person: 7, out: "torch", qty: 4, inputs: [["stick", 1], ["coal", 1]], goods: [], near: [["stick", 1], ["coal", 1]]}) // {units: 4}: one stick and one coal left the register
 */
export function packMake(w, cmd) {
  const n = who(w, cmd, "qty", cmd.out), t = w.towns[n.town];
  takeInputs(w, n, cmd, cmd.out);
  if (cmd.outGood) { // the product is a sim good (bread baked from wheat): it enters the pack as the good (ledger source work, detail near), not the register
    const g = GOODS.indexOf(cmd.outGood);
    if (g < 0) fail("unknown good " + cmd.outGood, cmd);
    const pack = ((w.packs ??= {})[n.id] ??= {});
    pack[g] = (pack[g] ?? 0) + cmd.qty * Q;
    made(w, "near", g, cmd.qty * Q, n, t, "pack"); // detail near: the source label of every crafted sim good (a baker's bread, a farmer's plank) is near work, never a trade (farm5 found "baker" on every craft; the tests assert src:work:near)
    log(w, "near_make", t.id, [n.id], -1, nameOf(n) + " made " + cmd.qty + " " + cmd.out + " from " + cmd.inputs.map(([k, c]) => c + " " + k).join(", "), {item: cmd.out, qty: cmd.qty, from: cmd.inputs});
    return {units: pack[g] / Q};
  }
  addLot(w, n.id, cmd.out, cmd.qty, {how: "made", by: n.id, day: w.day, from: cmd.inputs});
  log(w, "near_make", t.id, [n.id], -1, nameOf(n) + " made " + cmd.qty + " " + cmd.out + " from " + cmd.inputs.map(([k, c]) => c + " " + k).join(", "), {item: cmd.out, qty: cmd.qty, from: cmd.inputs});
  return {units: nearHeld(w, n.id, cmd.out)};
}

/**
 * Command. Checks the inputs of a near craft (pack_make, near_mint) against the pack and the register, then consumes them: the sim goods `cmd.goods` [[good, whole units]] leave the pack at the ledger sink "made_into" (detail = `made`), the near items
 * `cmd.near` [[item key, n]] leave the register. Throws (naming the call) when `cmd.inputs` (the recipe, not empty) is not an array or the pack or register holds less than the recipe takes: nothing is consumed then. Mutates w.packs, the register, the ledger.
 * @param {object} w @param {object} n - the person @param {{inputs: Array, goods: Array, near: Array}} cmd @param {string} made - what the craft makes (the sink's detail)
 * @example takeInputs(w, n, {inputs: [["stick", 1]], goods: [], near: [["stick", 1]]}, "torch") // one stick leaves the register
 */
function takeInputs(w, n, cmd, made) {
  if (![cmd.inputs, cmd.goods, cmd.near].every(Array.isArray) || !cmd.inputs.length) fail("inputs is the recipe's [[item key, n]] (not empty), goods the sim-good part [[good, units]], near the rest [[item key, n]]", cmd);
  for (const [name, units] of cmd.goods) {
    const g = GOODS.indexOf(name);
    if (g < 0) fail("unknown good " + name, cmd);
    if (!Number.isInteger(units) || units < 1 || packHeld(w, n.id, g) < units * Q - EPS) fail("the pack holds less of " + name + " than the recipe takes", {cmd, pack: packHeld(w, n.id, g) / Q});
  }
  for (const [key, count] of cmd.near) if (nearHeld(w, n.id, key) < count) fail("the register holds less of " + key + " than the recipe takes", {cmd, held: nearHeld(w, n.id, key)});
  for (const [name, units] of cmd.goods) {
    const g = GOODS.indexOf(name), pack = w.packs[n.id];
    pack[g] -= units * Q; if (pack[g] < EPS) delete pack[g]; if (!Object.keys(pack).length) delete w.packs[n.id];
    packMade(w, g, units * Q, n, made);
  }
  for (const [key, count] of cmd.near) takeLots(w, n.id, key, count);
}

/** Coins by metal: the copper value of one coin of each (coins.js: 100 copper coins are 1 silver coin, 100 silver coins are 1 gold coin). */
const COIN_COPPER = {copper: 1, silver: COPPER_PER_SILVER, gold: COPPER_PER_SILVER * SILVER_PER_GOLD};

/**
 * Pure function. The copper value of a strike: {copper: n, silver: n, gold: n} coins struck (any metal may be missing) -> whole copper. Throws on a metal that is not copper, silver or gold or a count that is not a whole number above 0.
 * @example copperOfStrike({silver: 4}) // 400
 * @example copperOfStrike({copper: 10, gold: 2}) // 20010
 */
export function copperOfStrike(coin) {
  const metals = Object.entries(coin ?? {});
  if (!metals.length) fail("coin is {copper|silver|gold: coins struck}, not empty", {coin});
  return metals.reduce((sum, [metal, count]) => {
    if (!(metal in COIN_COPPER) || !Number.isInteger(count) || count < 1) fail("coin is {copper|silver|gold: whole number of coins, 1 or more}", {coin});
    return sum + count * COIN_COPPER[metal];
  }, 0);
}

/**
 * Command. near_mint: a body struck coins at a forge. `inputs` is the whole strike recipe [[item key, n]] (coins.js STRIKES), `goods` the sim-good part [[good, units]] (it leaves the pack at the sink "made_into", detail "coin"), `near` the near-item part
 * [[item key, n]] (it leaves the register); `coin` {copper|silver|gold: coins struck}. The coin enters the person's purse (n.coin, in whole copper) from the ledger source "mint" (detail = the metal), counted in w.minted so money (moneyOf) stays constant: the
 * minted coin is matched by the metal that left. Mutates the pack, the register, n.coin, w.minted and the ledger. Event row "near_mint".
 * @param {object} cmd {kind: "near_mint", person, inputs, goods, near, coin}
 * @returns {{coin: number}} whole copper the person holds now
 * @example nearMint(w, {kind: "near_mint", person: 7, inputs: [["copper_ingot", 1]], goods: [], near: [["copper_ingot", 1]], coin: {copper: 10}}) // {coin: 10 + what person 7 held}
 */
export function nearMint(w, cmd) {
  const n = who(w, {...cmd, qty: 1}, "qty", "coin"); // the person is alive in a living town, the switch is on (qty 1 only satisfies who: a strike has no qty)
  const copper = copperOfStrike(cmd.coin), t = w.towns[n.town];
  takeInputs(w, n, cmd, "coin");
  for (const [metal, count] of Object.entries(cmd.coin)) coinMinted(w, metal, count * COIN_COPPER[metal], n);
  n.coin += copper; w.minted = (w.minted ?? 0) + copper;
  log(w, "near_mint", t.id, [n.id], -1, nameOf(n) + " struck " + Object.entries(cmd.coin).map(([m, c]) => c + " " + m).join(", ") + " coin (" + copper + " copper) from " + cmd.inputs.map(([k, c]) => c + " " + k).join(", "), {coin: cmd.coin, copper, from: cmd.inputs});
  return {coin: n.coin};
}

/**
 * Command. near_down: a body used up or dropped `qty` units of a near item where the sim keeps no place for them (`to`: "used" or "lost"). The units leave the register and the book. Mutates the register. Event row "near_down".
 * @param {object} cmd {kind: "near_down", person, item, qty, to: "used"|"lost"}
 * @returns {{units: number}} units of that item left
 * @example nearDown(w, {kind: "near_down", person: 7, item: "torch", qty: 1, to: "used"}) // {units: 3}
 */
export function nearDown(w, cmd) {
  const n = who(w, cmd);
  if (cmd.to !== "used" && cmd.to !== "lost") fail("to is used or lost", cmd);
  takeLots(w, n.id, cmd.item, cmd.qty);
  log(w, "near_down", n.town, [n.id], -1, nameOf(n) + " " + cmd.to + " " + cmd.qty + " " + cmd.item, {item: cmd.item, qty: cmd.qty, to: cmd.to});
  return {units: nearHeld(w, n.id, cmd.item)};
}

/**
 * Command. near_give: a body hands `qty` units of a near item to another near body in the same town; each lot keeps its origin (the receiver's lot is {how: "given", via: the old origin}). Mutates both registers. Event row "near_give".
 * @param {object} cmd {kind: "near_give", person, to, item, qty}
 * @returns {{units: number}} units of that item the giver has left
 * @example nearGive(w, {kind: "near_give", person: 7, to: 9, item: "torch", qty: 2}) // {units: 1}
 */
export function nearGive(w, cmd) {
  const n = who(w, cmd), m = w.npcs[cmd.to];
  if (!m?.alive || m.town !== n.town || m.id === n.id) fail("the receiver is another living person in the same town", cmd);
  for (const lot of takeLots(w, n.id, cmd.item, cmd.qty)) addLot(w, m.id, cmd.item, lot.qty, {how: "given", by: n.id, day: w.day, via: lot.origin});
  log(w, "near_give", n.town, [n.id, m.id], -1, nameOf(n) + " gave " + cmd.qty + " " + cmd.item + " to " + nameOf(m), {item: cmd.item, qty: cmd.qty});
  return {units: nearHeld(w, n.id, cmd.item)};
}

/**
 * Command. Called by packs.js packToEstate when a person dies: the lots of their PACK leave the register and the book (they lie at the body; the near side lays them as drops). Lots in a tray (`at`) stay: trayEstate passes them on. Returns [{item, qty, origin}] (empty for a person with none). Mutates the register.
 * @example nearDrop(w, n) // [{item: "torch", qty: 3, origin: {how: "made", ...}}]
 */
export function nearDrop(w, n) {
  const lots = (w.nearItems?.[n.id] ?? []).filter(l => !l.at).map(l => ({...l}));
  for (const lot of lots) takeLots(w, n.id, lot.item, lot.qty);
  return lots;
}

/**
 * Command (kernel19; main's ruling, not approved by the owner). A person died with lots in kiln trays (sim.js kill, after the heirs are known): they pass like the goods of his store, never to the ground. To the first heir (the lot keeps its tray cell and its origin, now {how: "given", via}); no heir:
 * the finder of the chain (switch estateChain; finderOf) when there is one; else the lot is LOST, booked out of the book and named in the event "tray_lost". Mutates the register and the book; logs "tray_estate" or "tray_lost".
 * @param {object} w @param {object} t - the dead's town @param {object} n - the dead @param {object[]} heirs - estateHeirs @param {object|null} finder - the chain's finder (null when estateChain is off or nobody adult lives there)
 * @returns {{to: number|null, lots: Array}} the recipient id and the lots passed or lost
 * @example trayEstate(w, t, n, [son], null) // {to: 12, lots: [{item: "dough", qty: 2, at: "4,40,9"}]}: the son holds the dough in that tray now
 */
export function trayEstate(w, t, n, heirs, finder) {
  const lots = (w.nearItems?.[n.id] ?? []).filter(l => l.at).map(l => ({item: l.item, qty: l.qty, at: l.at, origin: l.origin})), to = heirs[0] ?? finder ?? null;
  if (!lots.length) return {to: null, lots};
  (w.trayPassed ??= {})[n.id] = to?.id ?? null; // kernel26: whom the tray lots went to (null: lost), for the near side's pack desk (estate_of); made on first use: a world with no such death has no such field
  for (const lot of lots) {
    takeLots(w, n.id, lot.item, lot.qty, lot.at);
    if (to) addLot(w, to.id, lot.item, lot.qty, {how: "given", by: n.id, day: w.day, via: lot.origin}, lot.at);
  }
  const what = lots.map(l => l.qty + " " + l.item).join(", ");
  log(w, to ? "tray_estate" : "tray_lost", t.id, to ? [n.id, to.id] : [n.id], -1, to ? what + " in the trays of " + nameOf(n) + " passed to " + nameOf(to) : what + " in the trays of " + nameOf(n) + " were lost: nobody could take them", {lots: lots.map(({item, qty, at}) => ({item, qty, at}))});
  return {to: to?.id ?? null, lots};
}

/** Query (pure but for throwing). The tray cell key "x,y,z" a command names. Throws naming the call. @example cellOf({cell: "4,40,9"}) // "4,40,9" */
function cellOf(cmd) {
  if (typeof cmd.cell !== "string" || !/^-?\d+,-?\d+,-?\d+$/.test(cmd.cell)) fail("cell is the tray's cell key \"x,y,z\"", cmd);
  return cmd.cell;
}

/** Command. Moves `qty` units of a person's lots of `item` from place `from` to place `to` (a cell key, or undefined for the pack), each lot keeping its origin; the book is unchanged (the lots only change place). Throws when `from` holds less. Mutates the register, w.nearBook. */
function relocate(w, id, item, qty, from, to) {
  for (const lot of takeLots(w, id, item, qty, from)) addLot(w, id, item, lot.qty, lot.origin, to);
  w.nearBook[item].in -= qty; w.nearBook[item].out -= qty; // takeLots counted them out and addLot in: a move is neither
}

/**
 * Command (kernel19; need8's kiln tray, not approved by the owner). near_stash: the person puts `qty` units of a near item from their pack into the tray (a container) at `cell`. The lots keep their origin and the person stays their holder. Mutates the register. Event row "near_stash".
 * @param {object} cmd {kind: "near_stash", person, item, qty, cell: "x,y,z"}
 * @returns {{units: number}} units of the item the person now holds in that tray
 * @example nearStash(w, {kind: "near_stash", person: 7, item: "dough", qty: 2, cell: "4,40,9"}) // {units: 2}
 */
export function nearStash(w, cmd) {
  const n = who(w, cmd), cell = cellOf(cmd);
  relocate(w, n.id, cmd.item, cmd.qty, undefined, cell);
  log(w, "near_stash", n.town, [n.id], -1, nameOf(n) + " put " + cmd.qty + " " + cmd.item + " into the tray at " + cell, {item: cmd.item, qty: cmd.qty, cell});
  return {units: nearHeld(w, n.id, cmd.item, cell)};
}

/**
 * Command (kernel19). near_fetch: the person takes `qty` units of a near item of THEIR OWN lots out of the tray at `cell` into their pack. Throws when their share of the tray holds less (a renter does not take the baker's dough here). Mutates the register. Event row "near_fetch".
 * @param {object} cmd {kind: "near_fetch", person, item, qty, cell}
 * @returns {{units: number}} units of the item the person now holds in their pack
 * @example nearFetch(w, {kind: "near_fetch", person: 7, item: "burnt_loaf", qty: 1, cell: "4,40,9"}) // {units: 1}
 */
export function nearFetch(w, cmd) {
  const n = who(w, cmd), cell = cellOf(cmd);
  relocate(w, n.id, cmd.item, cmd.qty, cell, undefined);
  log(w, "near_fetch", n.town, [n.id], -1, nameOf(n) + " took " + cmd.qty + " " + cmd.item + " out of the tray at " + cell, {item: cmd.item, qty: cmd.qty, cell});
  return {units: nearHeld(w, n.id, cmd.item)};
}

/**
 * Command (kernel19). tray_bake: `qty` units of the person's own dough in the tray at `cell` become `qty` loaves of bread in place: the dough lots leave the register (book out), the bread enters the person's own store (ledger made, source work:near, as every crafted sim good) and stays
 * theirs, the holder does not change. One dough, one loaf (the sim's bread batch: 3 wheat make 1 loaf, and the craft of dough took 3 wheat). Mutates the register, the store, the ledger. Event row "tray_bake".
 * @param {object} cmd {kind: "tray_bake", person, qty, cell}
 * @returns {{units: number}} whole units of bread the person's store holds now
 * @example trayBake(w, {kind: "tray_bake", person: 7, qty: 2, cell: "4,40,9"}) // {units: 2 + the loaves the store held}
 */
export function trayBake(w, cmd) {
  const n = who(w, cmd, "qty", "dough"), cell = cellOf(cmd), g = GOODS.indexOf("bread"), t = w.towns[n.town];
  takeLots(w, n.id, "dough", cmd.qty, cell);
  giveGoods(w, t, n, g, cmd.qty * Q, "make");
  made(w, "near", g, cmd.qty * Q, n, t, "store");
  log(w, "tray_bake", t.id, [n.id], -1, nameOf(n) + " baked " + cmd.qty + " loaves in the tray at " + cell, {qty: cmd.qty, cell});
  return {units: n.hold[g] / Q};
}

/**
 * Command (kernel19). tray_burn: `qty` units of the person's own `item` ("dough": their dough lots in the tray at `cell`; "bread": loaves of their store, which stand in that tray) burn and become `qty` burnt_loaf lots in the same tray, the same holder. Nothing vanishes unnamed: dough lots go out of
 * the book and burnt lots come in (origin made from [[item, qty]]); burnt bread leaves the store at the ledger sink "lost" with the detail burnt_loaf. Mutates the register, the store, the ledger. Event row "tray_burn".
 * @param {object} cmd {kind: "tray_burn", person, item: "dough"|"bread", qty, cell}
 * @returns {{units: number}} burnt_loaf units the person holds in that tray
 * @example trayBurn(w, {kind: "tray_burn", person: 7, item: "dough", qty: 3, cell: "4,40,9"}) // {units: 3}
 */
export function trayBurn(w, cmd) {
  const n = who(w, cmd), cell = cellOf(cmd), t = w.towns[n.town];
  if (cmd.item !== "dough" && cmd.item !== "bread") fail("item is dough or bread", cmd);
  if (cmd.item === "dough") takeLots(w, n.id, "dough", cmd.qty, cell);
  else {
    const g = GOODS.indexOf("bread"), q = cmd.qty * Q;
    if (n.hold[g] - heldBy(w, n, g) < q - EPS) fail("the person's own store holds less bread than that", {cmd, hold: n.hold[g]});
    takeGoods(w, t, n, g, q, "burn");
    trayBurnt(w, g, q, n);
  }
  addLot(w, n.id, "burnt_loaf", cmd.qty, {how: "made", by: n.id, day: w.day, from: [[cmd.item, cmd.qty]]}, cell);
  log(w, "tray_burn", t.id, [n.id], -1, nameOf(n) + "'s " + cmd.qty + " " + cmd.item + " burnt in the tray at " + cell, {item: cmd.item, qty: cmd.qty, cell});
  return {units: nearHeld(w, n.id, "burnt_loaf", cell)};
}

/**
 * Query. The audit of the register (the day-end audit adds it, ledger.js endOfDay): every lot has a whole positive qty, an origin with how/by/day, a made lot a non-empty `from`, the owner is alive, and for each item the units held equal
 * the book's in minus out. Returns mismatches {key: "nearitem|<what>", book, world, which: "near"} (empty when clean).
 * @example auditNear({npcs: {}, nearItems: {7: [{item: "torch", qty: 1, origin: {}}]}, nearBook: {torch: {in: 1, out: 0}}}).length // 2: no origin, owner not alive
 */
export function auditNear(w) {
  const bad = [], flag = (what, book, world) => bad.push({key: "nearitem|" + what, book, world, which: "near"});
  const held = {};
  for (const [id, lots] of Object.entries(w.nearItems ?? {})) {
    if (!w.npcs[id]?.alive) flag("owner " + id + " not alive", 0, lots.length);
    for (const lot of lots) {
      held[lot.item] = (held[lot.item] ?? 0) + lot.qty;
      const o = lot.origin;
      if (!Number.isInteger(lot.qty) || lot.qty < 1) flag(lot.item + " qty " + id, 1, lot.qty);
      if (!o?.how || o.by === undefined || o.day === undefined) flag(lot.item + " no origin " + id, 1, 0);
      else if (o.how === "made" && !(o.from?.length > 0)) flag(lot.item + " made from nothing " + id, 1, 0);
    }
  }
  for (const [cell, r] of Object.entries(w.placed ?? {})) if (r.item !== undefined && !r.origin?.how) flag(r.item + " placed at " + cell + " no origin", 1, 0); // a near item set as a block keeps its origin (placed.js)
  for (const item of new Set([...Object.keys(held), ...Object.keys(w.nearBook ?? {})])) {
    const book = (w.nearBook?.[item]?.in ?? 0) - (w.nearBook?.[item]?.out ?? 0);
    if (book !== (held[item] ?? 0)) flag(item + " held", book, held[item] ?? 0);
  }
  return bad;
}
