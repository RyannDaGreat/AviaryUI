// Frontier player commands (sim.command kinds other than "hazard"), for the playable demo: the player trades with a town, is paid by it,
// fills its bounties and clears road camps. The player's wallet lives outside the sim, so these move coin into or out of the sim (the
// closed-money property holds only for worlds without player commands). Goods moved are counted in w.ledger.player (in: sold to towns,
// out: bought from towns; centi-units), so the goods ledger still balances.
import {GOODS, G, Q} from "./data.js";
import {leaveCamp} from "./sim.js";
import {payTown} from "./market.js";

/** Command. Appends an event and returns its index (the same record sim.js logs). */
function log(w, kind, town, actors, cause, text, data = {}) {
  w.events.push({day: w.day, kind, town, actors, cause, text, data});
  return w.events.length - 1;
}

/** Query. A living town by id; throws for an unknown or empty one. */
function townOf(w, id) {
  const t = w.towns[id];
  if (!t) throw new Error("frontier player: no town " + id);
  if (!t.alive) throw new Error("frontier player: " + t.name + " is empty");
  return t;
}

/** Command (creates w.ledger.player on first use). The player goods ledger. */
function playerLedger(w) { return (w.ledger.player ??= {in: new Array(GOODS.length).fill(0), out: new Array(GOODS.length).fill(0)}); }

/**
 * Command. Runs one player command on world w (mutates it).
 *
 * @param {object} w - sim world
 * @param {object} cmd - one of:
 *   {kind: "player_trade", town, good, qty, mode: "buy" | "sell"} -> {ok, units, coin, unit, reason?}: units moved at the town's price, clamped to the
 *     town's stock (buy) or treasury (sell); coin is what the player pays (buy) or gets (sell); reason says what clamped it
 *   {kind: "player_pay", town, coin, why} -> coin actually paid (the treasury may hold less)
 *   {kind: "player_fill_bounty", town, id} -> escrow paid to the player (logs bounty_filled)
 *   {kind: "player_clear_camp", edge} -> {ok, paid}: clears the camp on the edge (its loot goes to an end town), pays open guard bounties of both ends
 * @returns {object|number}
 * @throws {Error} for an unknown kind, town, good, mode, bounty or edge
 * @example playerCommand(w, {kind: "player_trade", town: 0, good: "stone", qty: 5, mode: "buy"}) // {ok: true, units: 5, coin: 6, unit: 1.2}
 */
export function playerCommand(w, cmd) {
  if (cmd.kind === "player_trade") {
    const t = townOf(w, cmd.town), g = G[cmd.good];
    if (g === undefined) throw new Error("frontier player: unknown good " + cmd.good);
    if (cmd.mode !== "buy" && cmd.mode !== "sell") throw new Error("frontier player: trade mode must be buy or sell, not " + cmd.mode);
    if (!(cmd.qty > 0)) return {ok: false, units: 0, coin: 0, unit: t.price[g], reason: "nothing asked"};
    const unit = t.price[g];
    let units = cmd.qty, reason;
    if (cmd.mode === "buy") {
      if (units * Q > t.stock[g]) { units = Math.floor(t.stock[g] / Q); reason = t.name + " has only " + units + " " + cmd.good; }
      const coin = Math.ceil(units * unit);
      t.stock[g] -= units * Q; payTown(w, t, g, units * Q, coin); playerLedger(w).out[g] += units * Q; // market.js: the stall's owners are paid (the treasury with the market off)
      if (units > 0) log(w, "player_trade", t.id, [], -1, "A traveller bought " + units + " " + cmd.good + " in " + t.name + " for " + coin, {good: cmd.good, qty: units, coin, mode: "buy"});
      return {ok: units > 0, units, coin, unit, ...(reason ? {reason} : {})};
    }
    if (unit > 0 && units * unit > t.treasury) { units = Math.floor(t.treasury / unit); reason = t.name + " can pay for only " + units + " " + cmd.good; }
    const coin = Math.floor(units * unit);
    t.stock[g] += units * Q; t.treasury -= coin; playerLedger(w).in[g] += units * Q;
    if (units > 0) log(w, "player_trade", t.id, [], -1, "A traveller sold " + units + " " + cmd.good + " to " + t.name + " for " + coin, {good: cmd.good, qty: units, coin, mode: "sell"});
    return {ok: units > 0, units, coin, unit, ...(reason ? {reason} : {})};
  }
  if (cmd.kind === "player_pay") {
    const t = townOf(w, cmd.town), coin = Math.max(0, Math.min(t.treasury, Math.floor(cmd.coin)));
    t.treasury -= coin;
    if (coin > 0) log(w, "player_paid", t.id, [], -1, t.name + " paid a traveller " + coin + (cmd.why ? " for " + cmd.why : ""), {coin, why: cmd.why ?? ""});
    return coin;
  }
  if (cmd.kind === "player_fill_bounty") {
    const t = townOf(w, cmd.town), bo = t.bounties.find(b => b.id === cmd.id && !b.filled);
    if (!bo) throw new Error("frontier player: " + t.name + " has no open bounty " + cmd.id);
    const paid = bo.escrow;
    bo.filled = true; bo.escrow = 0;
    log(w, "bounty_filled", t.id, [], bo.event, "A traveller filled the bounty of " + t.name + ": " + bo.text, {bounty: bo.id, kind: bo.kind, player: true, paid});
    return paid;
  }
  if (cmd.kind === "player_clear_camp") {
    const e = w.edges[cmd.edge];
    if (!e) throw new Error("frontier player: no edge " + cmd.edge);
    if (e.camp < 0) return {ok: false, paid: 0};
    const c = w.camps[e.camp], A = w.towns[e.a], B = w.towns[e.b], back = A.alive ? A : B;
    for (const id of c.members.slice()) leaveCamp(w, c, w.npcs[id], "caught"); // v7: the traveller catches the bandits; they are brought home
    c.strength = 0; c.cleared = w.day; e.camp = -1;
    for (let g = 0; g < GOODS.length; g++) { back.stock[g] += c.loot[g]; c.loot[g] = 0; }
    log(w, "camp_cleared", back.id, [], c.event, "A traveller cleared the camp on the road between " + A.name + " and " + B.name, {edge: e.id, player: true});
    let paid = 0;
    for (const t of [A, B]) {
      const bo = t.bounties.find(b => b.kind === "guard" && !b.filled);
      if (!bo) continue;
      paid += bo.escrow;
      log(w, "bounty_filled", t.id, [], bo.event, "A traveller earned the guard bounty of " + t.name, {bounty: bo.id, kind: bo.kind, player: true, paid: bo.escrow});
      bo.filled = true; bo.escrow = 0;
    }
    return {ok: true, paid};
  }
  throw new Error("frontier player: unknown command " + cmd.kind);
}
