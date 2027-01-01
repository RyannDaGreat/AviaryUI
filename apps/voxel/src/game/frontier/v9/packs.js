// Frontier v9 packs (kernel4, main's ruling of 12-30, theory1 spec 7.21 NF3; switch ID.v9.packs, off by default; Not approved by the owner). A "pack of p" is ONE ledger place per person for the goods a near body carries outside a stall
// (logs on the way home, fiber, a tool in hand). While a body is near, its inventory is the truth; the near side reports a pick-up (pack_up) and a put-down (pack_down) as ordinary moves between the pack and a named place: the person's own store
// ("store": their house crate) or the ground at the town's place ("ground": stock nobody listed). There is no second counter: the pack is w.packs[person] = {good index: centi-units}, held by the ledger holder PACK(person), owned by the person.
// NEAR/FAR SWITCH: the pack is a field of the world keyed by the person, so it moves with the person; nothing in the far sim reads or changes it, so every total per good (and coin, which a pack never holds) is the same on both sides.
// DEATH: kill (sim.js) runs the stall's settle step first (stallsync.js closeStallOf), then packToEstate: the pack's goods go into the dead person's own store by the event "pack_dropped", so the usual estate rule (heirs, or the estate chest with the
// estateChest switch) owns them; the sim log row "pack_dropped" names the goods, and the near side lays them as drops at the body (claimed by the estate). The same step runs on the far side: the goods then go straight to the estate.
// Items are whole: pack_up and pack_down move whole units (technical: a body carries whole items; a fraction of a log has no body). w.packs is made on first use (a world with no pack has no such field and its hash is unchanged).
import {ID, G, GOODS, FOODS, JOBS, Q, mealsPerUnit} from "./data.js";
import {EPS, packMove, packGiven, foundedWith, outsideMove, handOver} from "./ledger.js";
import {heldBy} from "./custody.js";
import {giveGoods, takeGoods} from "./hold.js";
import {nearDrop} from "./nearitems.js";
import {foodOf, FOOD_MAX, hungerOfFood} from "./bodyhunger.js";
import {log, nameOf, estateHeirs} from "./sim.js";

/** The places a pack can be loaded from or put down at: the person's own store (their house crate) and the ground at the town's place (stock nobody listed). */
export const PLACES = ["store", "ground"];
/**
 * The places by direction (each a named ledger holder, ledger.js PACK_PLACES). Up: the store, the ground, and "work" (what a near body fells or makes: a source, the sim's stock does not change). Down: the store, the ground, "used" (what a near body uses up: a
 * sink) and "lost" (what it drops where the sim counts no ground: a sink).
 */
export const PLACES_UP = [...PLACES, "work", "water", "other"], PLACES_DOWN = [...PLACES, "used", "lost", "eaten", "other"];

/** Query. The living person whose store a pack command names as "other" ({owner}): another person in the town of the body. Throws naming the call. */
function otherOf(w, n, cmd) {
  const m = w.npcs[cmd.owner];
  if (!m?.alive || m.id === n.id || m.town !== n.town) fail("owner is another living person in the same town (their store is the crate's holder)", cmd);
  return m;
}

/** Pure function (always throws). An Error naming the offending call and record. @example fail("bad", {person: 1}) // throws "frontier v9 packs: bad {"person":1}" */
const fail = (what, extra) => { throw new Error("frontier v9 packs: " + what + " " + JSON.stringify(extra)); };

/**
 * Query (kernel18; main's ruling, not approved by the owner). The living people a dead person's store passed to: the estate chain's recipients when the sim's chain placed it (switch estateChain, w.chained from estatechain.js: creditors, kin in any town, friends, the finder), else the heirs (sim.js estateHeirs).
 * @param {object} w @param {object} dead - the dead person @returns {object[]} living people
 * @example recipientsOf(w, widower).map(p => p.id) // [12, 15] (the two children; with the chain on and no heir: the creditor and the kin the chain found)
 */
function recipientsOf(w, dead) {
  const chained = w.chained?.[dead.id];
  return chained ? Object.keys(chained.to).map(id => w.npcs[id]).filter(p => p.alive) : estateHeirs(w, dead).filter(p => p.alive);
}

/**
 * Query. The living heirs of a dead person (sim.js estateHeirs) with what their stores hold free of each good: the people whose stores the dead person's goods passed to. Goods are fungible in a store: the sim keeps no record of which units came from the estate. Throws when `dead` is alive.
 * @param {object} w @param {number} dead - person id @returns {{heirs: number[], tray: number|null|undefined, goods: Object<string, number>}} goods: whole units across the heirs' stores, by good name; tray (kernel26): the person the dead's tray lots passed to (nearitems.js trayEstate), null when they were lost, undefined when he left none
 * @example estateOfCmd(w, {kind: "estate_of", person: 12}) // {heirs: [15], goods: {wood: 6, grain: 3}}
 */
export function estateOfCmd(w, cmd) {
  const dead = w.npcs[cmd.person];
  if (!dead || dead.alive) fail("estate_of names a person the sim logged dead", cmd);
  const heirs = recipientsOf(w, dead), chained = w.chained?.[dead.id];
  return {heirs: heirs.map(p => p.id), tray: w.trayPassed?.[dead.id], chain: ID.v9.estateChain ? {to: chained?.to ?? {}, towns: Object.fromEntries(heirs.map(p => [p.id, p.town])), lost: chained?.lost ?? {}} : null, goods: Object.fromEntries(GOODS.map((name, g) => [name, Math.floor(heirs.reduce((s, p) => s + Math.max(0, p.hold[g] - heldBy(w, p, g)), 0) / Q)]).filter(([, u]) => u > 0))};
}

/**
 * Command (kernel17; main's ruling, not approved by the owner; market17 Glenrock: 'the person's own store holds less than that'). The sim splits a dead person's store among the heirs in centi-units (goods.js bequeath: two heirs of 1 bread hold 0.5 each), the near side keeps the dead's whole items as ONE lump under his name. Before a take of `need` centi-units of good `g` by (or from) `to`, the other heirs hand him what his free store lacks (event "estate_settle", a plain store-to-store hand-over, nothing made or lost), as long as the heirs together hold that much free; if they do not, nothing moves and the take fails as before. Mutates the heirs' stores and the ledger.
 * @param {object} w @param {number} g - good index @param {number} need - centi-units @param {object} to - the heir who is to hold `need` free @param {object[]} heirs - the living heirs (estateHeirs)
 * @example // heirs 3 and 4 hold 0.5 bread each; poolEstate(w, G.bread, 100, heir3, [heir3, heir4]) leaves heir3 holding 1.0 and heir4 holding 0
 */
function poolEstate(w, g, need, to, heirs) {
  const free = p => p.hold[g] - heldBy(w, p, g), donors = heirs.filter(p => p !== to).sort((a, b) => free(b) - free(a));
  let lack = need - free(to);
  if (lack <= EPS || donors.reduce((sum, d) => sum + Math.max(0, free(d)), 0) < lack - EPS) return;
  for (const donor of donors) {
    const q = Math.min(lack, Math.max(0, free(donor)));
    if (q <= EPS) continue;
    takeGoods(w, undefined, donor, g, q, "estate"); giveGoods(w, undefined, to, g, q, "estate"); handOver(w, "estate_settle", g, q, donor, to); lack -= q;
    if (lack <= EPS) return;
  }
}

/**
 * Command-prep (reads the world; returns a changed command). pack_up from "estate" {dead}: the taker picks up goods that lie beside a dead person's body, which the sim already moved to the heirs' stores at death. An heir takes from his own store (consent); anyone else takes from the
 * heir whose store holds the most of the good (a theft by the same event as pack_up from "other" with theft: the owner did not agree, event pack_theft). No heir holding that much: from the ground of the town when it holds that much (the sim puts an heirless estate there, goods.js bequeath), else throws. The estate chest (estates.js estateChest) is not wired. Not approved by the owner.
 * @param {object} w @param {{kind: "pack_up", person: number, good: string, qty: number, from: "estate", dead: number}} cmd
 * @returns {object} the same command as from "store" (the taker is an heir) or from "other" {owner, theft: true}
 * @example viaEstate(w, {kind: "pack_up", person: 9, good: "wood", qty: 2, from: "estate", dead: 12}) // {..., from: "other", owner: 15, theft: true}
 */
function viaEstate(w, cmd) {
  const dead = w.npcs[cmd.dead], g = G[cmd.good];
  if (!dead || dead.alive) fail("pack_up from estate names a person the sim logged dead ({dead})", cmd);
  if (g === undefined) fail("unknown good", cmd);
  const free = p => p.hold[g] - heldBy(w, p, g), heirs = recipientsOf(w, dead), need = cmd.qty * Q;
  const taker = heirs.find(p => p.id === cmd.person);
  if (taker) { poolEstate(w, g, need, taker, heirs); return {...cmd, from: "store"}; } // an heir takes his own
  const holder = [...heirs].sort((a, b) => free(b) - free(a))[0];
  if (holder) poolEstate(w, g, need, holder, heirs);
  if (!holder || free(holder) < need - EPS) { // no heir holds it: with no heir the sim puts the estate on the ground of the town (goods.js bequeath: the town stock), so the taker picks it up from the ground; econ9 estateChain will replace this
    const taker = w.npcs[cmd.person], t = taker && w.towns[taker.town];
    if (t && !w.chained?.[dead.id] && groundOf(t, g) >= need - EPS) return {...cmd, from: "ground"}; // an estate the chain placed has no ground heap: its goods are the recipients' or booked lost (estatechain.js)
    fail("no heir of the dead person holds that much free and the town ground has not either", {cmd, heirs: heirs.map(p => p.id)});
  }
  return {...cmd, from: "other", owner: holder.id, theft: true};
}

/** Query. Centi-units of good g in the pack of person id n (0 when none). @example packHeld({packs: {7: {2: 300}}}, 7, 2) // 300 */
export const packHeld = (w, id, g) => w.packs?.[id]?.[g] ?? 0;

/** Query. Centi-units of good g lying on the ground of town t (the stock less what is listed). Reads the town only. @example groundOf({stock: [500], claims: [[[1, 200, 1]]]}, 0) // 300 */
export const groundOf = (t, g) => t.stock[g] - t.claims[g].reduce((s, c) => s + c[1], 0);

/** Query. Checks a pack command: the switch, the living person in a town, the good, the whole units, the place. Returns {n, t, g, q (centi-units)}. Throws naming the call. */
function check(w, cmd, place) {
  if (!ID.v9.packs) fail("switch packs is off", cmd);
  const n = w.npcs[cmd.person], g = G[cmd.good];
  if (!n?.alive || n.town < 0 || !w.towns[n.town]?.alive) fail("the person is not alive in a living town", cmd);
  if (g === undefined) fail("unknown good", cmd);
  if (!Number.isInteger(cmd.qty) || cmd.qty < 1) fail("qty is a whole number of units, 1 or more", cmd);
  const allowed = cmd.kind === "pack_up" ? PLACES_UP : PLACES_DOWN;
  if (!allowed.includes(place)) fail("place is one of " + allowed.join(", "), cmd);
  if (cmd.at !== undefined && !(Array.isArray(cmd.at) && cmd.at.length === 3 && cmd.at.every(Number.isFinite))) fail("at is [x, y, z] of the body, three numbers", cmd);
  if (cmd.at) (w.packAt ??= {})[n.id] = cmd.at; // where the body was at its last pack change: the log row of a death names it (the near side lays the drops there)
  return {n, t: w.towns[n.town], g, q: cmd.qty * Q};
}

/**
 * Command. pack_up: the person picks up `qty` whole units of `good` from their store or from the ground of their town into their pack. Mutates the store or the town's stock, w.packs and the ledger (event "pack_up"). The part of the store the person holds for others
 * (custody.js) cannot be picked up; ground goods cannot be listed ones.
 * @param {object} cmd {kind: "pack_up", person, good, qty (whole units), from: "store"|"ground"|"other" {owner}|"estate" {dead}}
 * @returns {{units: number}} whole units of the good now in the pack
 * @example packUp(w, {kind: "pack_up", person: 7, good: "wood", qty: 3, from: "ground"}) // {units: 3}: three logs left the ground and ride in the pack of person 7
 */
export function packUp(w, cmd) {
  if (cmd.from === "other" && w.npcs[cmd.owner] && !w.npcs[cmd.owner].alive) cmd = viaEstate(w, {...cmd, from: "estate", dead: cmd.owner}); // a crate share whose owner died is the estate's: it comes from his heirs (a theft unless the taker is one)
  if (cmd.from === "estate") cmd = viaEstate(w, cmd);
  let {n, t, g, q} = check(w, cmd, cmd.from);
  if (cmd.upto) { // a kit: the person gets as many whole units as their own store has free, up to qty (none is an answer, not an error)
    if (cmd.from !== "store") fail("upto is for the person's own store", cmd);
    q = Math.min(cmd.qty, Math.floor((n.hold[g] - heldBy(w, n, g) + EPS) / Q)) * Q;
    if (q < Q) return {units: packHeld(w, n.id, g) / Q, granted: 0};
  }
  let other = null, theft = false;
  if (cmd.from === "store") {
    if (n.hold[g] - heldBy(w, n, g) < q - EPS) fail("the person's own store holds less than that", {cmd, hold: n.hold[g]});
    takeGoods(w, t, n, g, q, "pack");
  } else if (cmd.from === "ground") {
    if (groundOf(t, g) < q - EPS) fail("less than that lies on the ground of the town", {cmd, ground: groundOf(t, g)});
    t.stock[g] -= q;
  } else if (cmd.from === "other") {
    other = otherOf(w, n, cmd); theft = !!cmd.theft; // theft: the crate is not the body's own household's: taking from it with no promise is an event, never silent
    if (other.hold[g] - heldBy(w, other, g) < q - EPS) fail("the owner's store holds less than that", {cmd, hold: other.hold[g]});
    takeGoods(w, t, other, g, q, "pack");
  }
  const pack = ((w.packs ??= {})[n.id] ??= {});
  pack[g] = (pack[g] ?? 0) + q;
  packMove(w, theft ? "pack_theft" : "pack_up", g, q, n, t, cmd.from, true, other);
  if (theft) log(w, "pack_theft", t.id, [n.id, other.id], -1, nameOf(n) + " took " + cmd.qty + " " + GOODS[g] + " from the crate of " + nameOf(other) + " without asking", {good: GOODS[g], qty: cmd.qty});
  return {units: pack[g] / Q, granted: q / Q};
}

/**
 * Command. pack_down: the person puts `qty` whole units of `good` from their pack into their store (the house crate), onto the ground of their town, or (to "eaten") into their mouth: the units leave to the sink "eaten" and w.nearAte[person] gains their meals. Mutates w.packs, the store or the town's stock and the ledger (event "pack_down").
 * @param {object} cmd {kind: "pack_down", person, good, qty (whole units), to: "store"|"ground"}
 * @returns {{units: number}} whole units of the good left in the pack
 * @example packDown(w, {kind: "pack_down", person: 7, good: "wood", qty: 3, to: "store"}) // {units: 0}: the logs lie in the house crate
 */
export function packDown(w, cmd) {
  const {n, t, g, q} = check(w, cmd, cmd.to);
  if (packHeld(w, n.id, g) < q - EPS) fail("the pack holds less than that", {cmd, pack: packHeld(w, n.id, g)});
  if (cmd.crate && cmd.settled !== false && ID.v9.nearEat && ID.v9.nearCrate && w.nearEaters && !eatenNear(w, n)) fail(`person ${n.id} puts into a crate but is not marked near_eat: the far sim still runs his food and work and would draw the store the crate's items are booked in (syncNearMarks / near_eat must mark every person with a body before his body puts anything in a crate)`, {cmd, alive: n.alive, town: n.town});
  if (cmd.to === "eaten") { // the body ate it: the person's meals of the day (sim.js eat) are credited by what it gave, once (w.nearAte, in meals); a good that is no food cannot be eaten
    const meals = cmd.qty * mealsPerUnit(g); // wheat counts as the porridge it makes (a third of a bread with the kiln)
    if (!(meals > 0)) fail("that good is no food (a meal of it gives no meals)", cmd);
    const eater = cmd.eater === undefined ? n : w.npcs[cmd.eater]; // eater: another person of the town who ate it (a household's meal carried by one body)
    if (!eater?.alive || eater.town !== n.town) fail("eater is a living person of the same town", cmd);
    if (!eatenNear(w, eater)) (w.nearAte ??= {})[eater.id] = (w.nearAte?.[eater.id] ?? 0) + meals; // a person the sim does not feed (near_eat) needs no credit: there is no sim meal to subtract it from
  }
  const pack = w.packs[n.id];
  pack[g] -= q;
  if (pack[g] < EPS) delete pack[g];
  if (!Object.keys(pack).length) delete w.packs[n.id];
  let other = null;
  if (cmd.to === "other") other = otherOf(w, n, cmd);
  if (cmd.to === "store") giveGoods(w, t, n, g, q, "pack"); else if (cmd.to === "ground") t.stock[g] += q; else if (other) giveGoods(w, t, other, g, q, "pack");
  packMove(w, "pack_down", g, q, n, t, cmd.to, false, other);
  return {units: packHeld(w, n.id, g) / Q};
}

/**
 * Command. pack_give: person `person` hands `qty` whole units of `good` from their pack to the pack of person `to` (two near bodies, in one town). Mutates w.packs and the ledger (event "pack_give").
 * @param {object} cmd {kind: "pack_give", person, to, good, qty (whole units)}
 * @returns {{units: number}} whole units of the good left in the giver's pack
 * @example packGive(w, {kind: "pack_give", person: 7, to: 9, good: "wood", qty: 2}) // {units: 1}
 */
export function packGive(w, cmd) {
  const {n, g, q} = check(w, {...cmd, kind: "pack_down"}, "store"), m = w.npcs[cmd.to];
  if (!m?.alive || m.town !== n.town || m.id === n.id) fail("the receiver is another living person in the same town", cmd);
  if (packHeld(w, n.id, g) < q - EPS) fail("the pack holds less than that", {cmd, pack: packHeld(w, n.id, g)});
  const mine = w.packs[n.id], theirs = ((w.packs[m.id]) ??= {});
  mine[g] -= q; if (mine[g] < EPS) delete mine[g]; if (!Object.keys(mine).length) delete w.packs[n.id];
  theirs[g] = (theirs[g] ?? 0) + q;
  packGiven(w, g, q, n, m);
  return {units: packHeld(w, n.id, g) / Q};
}

/**
 * Command. founding_grant: `qty` whole units of `good` enter the store of `person` from the ledger source "founding" (detail "grant"), logged as the event row "founding_grant". A start stock for a household the far sim never stocked (farm households hold 0 seed
 * and 0 tools at year ~100): only a near-town check sends it, never the game. Mutates the store, the ledger and the sim log.
 * @param {object} cmd {kind: "founding_grant", person, good, qty (whole units)}
 * @returns {{units: number}} whole units of the good the store holds now
 * @example foundingGrant(w, {kind: "founding_grant", person: 7, good: "grain", qty: 12}) // {units: 12}: the store of person 7 holds 12 grain, 12 came from the source founding
 */
export function foundingGrant(w, cmd) {
  const {n, g, q} = check(w, {...cmd, kind: "pack_up"}, "store");
  giveGoods(w, undefined, n, g, q, "grant");
  foundedWith(w, g, q, n);
  log(w, "founding_grant", n.town, [n.id], -1, nameOf(n) + " was granted " + cmd.qty + " " + cmd.good + " to start the near day (not from the sim: a logged founding grant)", {good: cmd.good, qty: cmd.qty});
  return {units: n.hold[g] / Q};
}

/**
 * Query + log (kernel13; not approved by the owner). crate_stock: people go near and their food must be real items in a crate. Each person's own store IS his share of the crate (no household's food is merged into another's: a share is one person's store), so nothing moves and the ledger is untouched:
 * the answer is the whole units of food each member's free store holds (not held for others), which the near side puts in the crate as items. The fraction below one unit stays in the store only. Logged as the row "crate_stock" (nothing made, nothing moved: a record that these stores are crate shares from now).
 * @param {object} cmd {kind: "crate_stock", members: number[] (person ids of the house; the ones alive in the house's town get shares), town?: number (the house's town; default: the town most members live in), former?: number[] (ids that held a share before: the answer says which of them are dead now)}
 * @returns {{shares: Object<number, Object<string, number>>, gone: number[], away: number[], awayFormer: number[]}} (away: members alive in another town; awayFormer: the same for `former`, only when the house's town is known) shares: person id -> good name -> whole units (food goods only, zero ones and empty persons left out); gone: the ids of `former` who are not alive (their stores went to their heirs)
 * @example crateStock(w, {kind: "crate_stock", members: [7, 8]}) // {shares: {7: {grain: 4}, 8: {bread: 2}}}
 */
export function crateStock(w, cmd) {
  if (!ID.v9.packs) fail("switch packs is off", cmd);
  const shares = {}, members = cmd.members ?? [], livesIn = id => { const n = w.npcs[id]; return n?.alive && n.town >= 0 && w.towns[n.town]?.alive ? n.town : null; };
  const townsOf = members.map(livesIn).filter(t => t !== null), town = cmd.town ?? [...new Set(townsOf)].sort((a, b) => townsOf.filter(t => t === b).length - townsOf.filter(t => t === a).length)[0] ?? null; // the house stands in the town the caller names (the near town), else the town most of its people live in
  const awayOf = ids => ids.filter(id => w.npcs[id]?.alive && livesIn(id) !== town); // kernel17: ONE rule for members and former holders: a bandit alive in no town is away too (awayFormer had skipped him: the desk kept his house crate, and a housemate's put crashed "owner is another living person", Ashglade 443 at 7.007)
  const away = awayOf(members); // alive, but they live in another town now (a marriage, a move) or in none (a bandit on the road, kernel16): their food went with their store and is no crate share here
  for (const id of members) {
    if (livesIn(id) !== town) continue; // away, or dead (the dead are in gone)
    const n = w.npcs[id];
    for (const g of FOODS) { const units = Math.floor((n.hold[g] - heldBy(w, n, g) + EPS) / Q); if (units > 0) (shares[id] ??= {})[GOODS[g]] = units; }
  }
  if (Object.keys(shares).length) log(w, "crate_stock", town, Object.keys(shares).map(Number), -1, "Food in the stores of " + Object.keys(shares).length + " people is crate shares now: " + JSON.stringify(shares), {shares});
  return {shares, gone: [...new Set([...(cmd.former ?? []), ...members])].filter(id => !w.npcs[id]?.alive), away, awayFormer: town === null ? [] : awayOf(cmd.former ?? [])};
}

/**
 * Command. crate_outside: the PLAYER puts goods into (`into` true) or takes goods out of (`into` false) the crate that is the store of person `owner` (a house crate: the household's one place). The player is outside the sim: a put is a gift from the ledger source "outside" into the owner's store
 * (event player_put), a taking is a theft from the owner's store to the sink "outside" (event player_theft, a log row) unless the goods were bought (a bought good moves by the stall's own commands, never by this one). So the sim's store always equals the crate and no villager's later take throws. Needs packs.
 * Not approved by the owner. Mutates the owner's store and the ledger.
 * @param {object} cmd {kind: "crate_outside", owner, good, qty (whole units), into: boolean}
 * @returns {{units: number}} whole units of the good the owner's store holds now
 * @example crateOutside(w, {kind: "crate_outside", owner: 7, good: "planks", qty: 3, into: true}) // {units: 3}: the player left 3 planks in the crate of 7's household
 */
export function crateOutside(w, cmd) {
  if (!ID.v9.packs) fail("switch packs is off", cmd);
  const n = w.npcs[cmd.owner], g = G[cmd.good];
  if (!n?.alive || n.town < 0 || !w.towns[n.town]?.alive) fail("the owner is not alive in a living town", cmd);
  if (g === undefined) fail("unknown good", cmd);
  if (!Number.isInteger(cmd.qty) || cmd.qty < 1 || typeof cmd.into !== "boolean") fail("qty is a whole number of units, 1 or more; into is true or false", cmd);
  const q = cmd.qty * Q;
  if (!cmd.into && n.hold[g] - heldBy(w, n, g) < q - EPS) fail("the owner's store holds less than that", {cmd, hold: n.hold[g]});
  if (cmd.into) giveGoods(w, undefined, n, g, q, "crate"); else takeGoods(w, undefined, n, g, q, "crate");
  outsideMove(w, g, q, n, cmd.into);
  if (!cmd.into) log(w, "player_theft", n.town, [n.id], -1, "The traveller took " + cmd.qty + " " + GOODS[g] + " from the crate of " + nameOf(n) + "'s household", {good: GOODS[g], qty: cmd.qty});
  return {units: n.hold[g] / Q};
}

/**
 * Command. near_work: marks (on) or unmarks (off) person `person` as working trade `job` with their BODY: while marked, the sim's day step (sim.js work) makes none of that trade's goods for them (the body's pick-ups from "work" are the output). Mutates w.nearWorkers {person: job index}
 * (made on first use, deleted when empty: a world with no near worker has no such field and its hash is unchanged). The near side sends "off" when the town goes far again, so the far rule makes the goods again. Switch nearWork needed.
 * @param {object} cmd {kind: "near_work", person, on: boolean} (the person's job now is the trade)
 * @returns {{on: boolean, job: string|null}}
 * @example nearWorkCmd(w, {kind: "near_work", person: 7, on: true}) // {on: true, job: "farmer"}: the day step makes no grain for person 7 until "off"
 */
export function nearWorkCmd(w, cmd) {
  if (!ID.v9.nearWork || !ID.v9.packs) fail("switches nearWork and packs are on only together", cmd);
  const n = w.npcs[cmd.person];
  if (!n?.alive || n.town < 0) fail("the person is not alive in a town", cmd);
  if (cmd.on) (w.nearWorkers ??= {})[n.id] = n.job;
  else if (w.nearWorkers) { delete w.nearWorkers[n.id]; if (!Object.keys(w.nearWorkers).length) delete w.nearWorkers; }
  return {on: w.nearWorkers?.[n.id] !== undefined, job: w.nearWorkers?.[n.id] === undefined ? null : JOBS[w.nearWorkers[n.id]]};
}

/**
 * Command (kernel14; main's ruling, not approved by the owner; the ONLY writer of a near_eat person's n.hunger and n.hungry). The far no longer feeds a person whose body eats (sim.js consume), so its hunger values would freeze while the far still reads them (needs, plans, job choice, household pushes, pay, effort): they are derived from the body's pool instead (bodyhunger.js hungerOfFood),
 * each time the pool is set (near_food with food; the page's near sync sends it when the mark goes on and once a game day). n.hungry (days the far found him short) is 0: the far runs no starvation roll for him, the body's bar is the truth. Works with switch bodyHunger off too (the page runs v9 with it off: the pushed pool is then the only pool he has). Mutates n.hunger and n.hungry.
 * @param {object} n a living npc @example deriveHunger({food: 5, hunger: 0, hungry: 2}) // n.hunger is 0.75, n.hungry 0
 */
function deriveHunger(n) { n.hunger = hungerOfFood(foodOf(n)); n.hungry = 0; }

/**
 * Command. near_eat: marks (on) or unmarks (off) person `person` as EATEN BY THEIR BODY (switch nearEat, needs packs; main's ruling, not approved by the owner): while marked the sim's day step feeds them nothing and does not touch their hunger
 * or health (sim.js consume); the only eating is the body's meal, booked once when the body eats (pack_down to "eaten"). Their store is the household's crate (one pool): nothing but the pack desk moves it. "off" (the town goes far) gives the
 * person back to the sim's eating; what the crate holds is already their store. Mutates w.nearEaters (made on first use, deleted when empty: a world with no near eater has no such field and its hash is unchanged).
 * @param {object} cmd {kind: "near_eat", person, on}
 * @returns {{on: boolean}}
 * @example nearEatCmd(w, {kind: "near_eat", person: 7, on: true}) // {on: true}: the sim feeds person 7 nothing until "off"
 */
export function nearEatCmd(w, cmd) {
  if (!ID.v9.nearEat || !ID.v9.packs) fail("switches nearEat and packs are on only together", cmd);
  const n = w.npcs[cmd.person];
  if (!n?.alive || n.town < 0) fail("the person is not alive in a town", cmd);
  if (cmd.on) { (w.nearEaters ??= {})[n.id] = 1; if (w.nearAte) delete w.nearAte[n.id]; } // meals credited before the mark would be fed twice: the body's meals now are the only ones
  else if (w.nearEaters) { delete w.nearEaters[n.id]; if (!Object.keys(w.nearEaters).length) delete w.nearEaters; }
  return {on: w.nearEaters?.[n.id] === 1};
}

/**
 * Command or query. near_food: the food pool of a person (n.food, bodyhunger.js: 0 to FOOD_MAX = hunger 0-20 plus saturation 0-5). Without `food` it answers the sim's value (a body that starts from the far person's pool). With `food` it SETS it from the BODY's bar (the sim does not feed a near_eat person, so
 * the pool is frozen in the sim until the body's value is sent: send it at each day end and BEFORE near_eat off). Needs nearEat and packs, and the person must be marked near_eat (a person the sim feeds is not set by a body). A pool of 0 sets the flag hp1 when bodyHunger is on, as eat() does. Not approved by the owner. Mutates n.food (and n.hp1).
 * @param {object} cmd {kind: "near_food", person, food?: number in 0..FOOD_MAX}
 * @returns {{food: number}} the pool now
 * @example nearFoodCmd(w, {kind: "near_food", person: 7}) // {food: 25}: full (a person never counted)
 * @example nearFoodCmd(w, {kind: "near_food", person: 7, food: 11.5}) // {food: 11.5}
 */
export function nearFoodCmd(w, cmd) {
  if (!ID.v9.nearEat || !ID.v9.packs) fail("switches nearEat and packs are on only together", cmd);
  const n = w.npcs[cmd.person];
  if (!n?.alive || n.town < 0) fail("the person is not alive in a town", cmd);
  if (cmd.food === undefined) return {food: foodOf(n)};
  if (!eatenNear(w, n)) fail("the sim feeds this person: only a near_eat person's pool is set by the body", cmd);
  if (!(cmd.food >= 0 && cmd.food <= FOOD_MAX)) fail("food is a number from 0 to " + FOOD_MAX, cmd);
  n.food = cmd.food; deriveHunger(n);
  if (ID.v9.bodyHunger && n.food <= 0) n.hp1 = true;
  return {food: n.food};
}

/**
 * Query. Whether the sim leaves the feeding of person n to their body (near_eat marked them).
 * @example eatenNear({nearEaters: {7: 1}}, {id: 7}) // true
 * @example eatenNear({}, {id: 7}) // false
 */
export const eatenNear = (w, n) => !!ID.v9.nearEat && w.nearEaters?.[n.id] === 1;

/**
 * Query. Whether the body of person n makes trade j's goods (near_work marked them for that trade): the day step skips the making.
 * @example madeNear({nearWorkers: {7: 2}}, {id: 7}, 2) // true
 * @example madeNear({}, {id: 7}, 2) // false
 */
export const madeNear = (w, n, j) => !!ID.v9.nearWork && w.nearWorkers?.[n.id] === j;

/**
 * Command. Called by sim.js kill BEFORE the estate rule (and after the stall's settle step): every good in the pack of the dying person goes into their own store (event "pack_dropped"), so the estate rule below owns it: the heirs, or with no heir the estate chest.
 * Logs "pack_dropped" with the goods (the near side lays them as drops at the body, claimed by the estate). No-op for a person with no pack.
 * @example packToEstate(w, n) // n's 6 logs are in n.hold now; the estate rule hands them on
 */
export function packToEstate(w, n) {
  const pack = w.packs?.[n.id];
  if (w.nearAte) { delete w.nearAte[n.id]; if (!Object.keys(w.nearAte).length) delete w.nearAte; } // a meal credit dies with the person
  const items = nearDrop(w, n); // the near items (nearitems.js) with their origins
  if (!pack && !items.length) return;
  const t = w.towns[n.town], goods = {}, at = w.packAt?.[n.id] ?? null;
  for (const [g, q] of Object.entries(pack ?? {})) { giveGoods(w, t, n, g, q, "estate"); goods[GOODS[g]] = q / Q; packMove(w, "pack_dropped", +g, q, n, t, "store", false); }
  if (pack) delete w.packs[n.id];
  if (w.packAt) { delete w.packAt[n.id]; if (!Object.keys(w.packAt).length) delete w.packAt; }
  log(w, "pack_dropped", t.id, [n.id], -1, nameOf(n) + " died carrying " + Object.entries(goods).map(([g, u]) => u + " " + g).join(", ") + ": it lies at the body and belongs to the estate", {goods, at, items});
}
