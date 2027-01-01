// Frontier v9 tool orders (switch ID.v9.order, off by default; econ1h). A person who works with a tool and has none, and the stall has none, pays a smith of their town a deposit for one tool:
// a payment between two named people (what "tool_order"). The smith spends it on ore and wood, makes the tool and hands it over (event "tool_delivered"). Found needed: smiths held no coin
// (they buy their ore first and earn only after a sale), the stall held a tool in 23 of 21493 town-months, so 61861 person-months of people who wanted a tool and could pay found none to buy.
// An order the smith does not fill in ORDER_MONTHS (or whose smith dies, leaves the town or stops being a smith) lapses: a living smith in the town owes the deposit back as an IOU
// (credit.js settles it), a dead one's is the buyer's loss. No coin is made or lost here. Every number is invented, NOT approved by owner.
import {ID, G, J, JOB, JOBS, Q, MIND, ORDER_MONTHS} from "./data.js";
import {log, nameOf, skillF, peopleOf} from "./sim.js";
import {payOut, believed} from "./economy.js";
import {heldBy} from "./custody.js";
import {mealFloor, dayValue} from "./hire.js";
import {baseOf} from "./rates.js";
import {takeUpTool} from "./goods.js";
import {giveGoods, takeGoods} from "./hold.js";
import * as led from "./ledger.js";
import * as cm from "./commitments.js";

/**
 * Pure function. The coin a smith asks for a tool they have yet to make: what they paid or would pay for its inputs at their beliefs, plus their day's worth over the tools a day of theirs makes (their cost to make it, as economy.js noteMade counts it).
 * @param {number} inputs coin of ore and wood for one tool @param {number} dayWorth coin a day of their time is worth @param {number} perDay tools they make in a day
 * @example askFor(3.2, 1, 0.5) // 5.2 (inputs 3.2 and a day worth 1 over half a tool)
 */
export function askFor(inputs, dayWorth, perDay) { return inputs + dayWorth / Math.max(perDay, 1e-9); }

/** Query. A smith's ask for a tool: their unit cost once they have made one, else askFor their inputs, their day and their rate. */
export function toolAsk(w, t, smith) {
  if (smith.cost[G.tools] !== null && smith.cost[G.tools] !== undefined) return smith.cost[G.tools];
  const inputs = Object.entries(JOB.smith.inputs).reduce((s, [name, r]) => s + r * believed(smith, G[name]), 0);
  return askFor(inputs, dayValue(smith, t), baseOf("smith") * skillF(smith.skill[J.smith]));
}

/** Query. Buyers whose open order is with this smith, oldest first. */
export function openOrders(w, t, smith) { return peopleOf(w, t.id).filter(b => b.tOrder && b.tOrder.smith === smith.id).sort((a, b) => a.tOrder.day - b.tOrder.day || a.id - b.id); }

/** Query. The smiths of a town who can take an order from n: adult smiths at home, not n, the shortest queue first (then the cheapest ask, then the lowest id). */
function smithsFor(w, t, n) {
  return peopleOf(w, t.id).filter(s => s.job === J.smith && s !== n && s.away < 0 && s.alive).map(s => ({s, queue: openOrders(w, t, s).length, ask: toolAsk(w, t, s)}))
    .sort((a, b) => a.queue - b.queue || a.ask - b.ask || a.s.id - b.s.id);
}

/** Command. Person n's order, if they have one, is checked: filled orders are gone already; one that lapsed (too old, or its smith is dead, away or no longer a smith) is closed. Returns true while n still waits for a tool. */
export function waitingForTool(w, t, n) {
  const o = n.tOrder;
  if (!o) return false;
  const smith = w.npcs[o.smith], gone = !smith.alive || smith.town !== t.id || smith.job !== J.smith, old = w.day - o.day > ORDER_MONTHS;
  if (!gone && !old) return true;
  cm.broke(w, o, gone ? "smith gone" : "lapsed"); n.tOrder = null;
  const text = gone ? nameOf(smith) + " is no longer a smith here" : "after " + ORDER_MONTHS + " months";
  if (smith.alive) { // the smith gives back what coin they hold now; the rest is an IOU settled by credit.js (credit switch on) or the buyer's loss
    const back = Math.min(smith.coin, o.coin), owed = ID.v9.credit.on ? o.coin - back : 0;
    if (back > 0) payOut(w, smith, n, back, "repay", t.id);
    if (owed > 0) { const iou = {to: n.id, coin: owed, day: w.day, by: w.day + ID.v9.credit.creditDays, what: "tools"}; smith.iou.push(iou); cm.record(w, {debtor: smith.id, creditor: n.id, give: [{kind: "coin", amount: owed}], ask: [], due: iou.by, where: t.id, source: "tool_order_refund", token: iou}); w.credit.out[n.id] = (w.credit.out[n.id] || 0) + owed; w.credit.made++; w.credit.coin += owed; } // the rest is lent to the smith: booked like any loan so credit.js balances
    log(w, "tool_order_lapsed", t.id, [n.id, smith.id], -1, nameOf(n) + "'s order of a tool from " + nameOf(smith) + " lapsed (" + text + "): " + nameOf(smith) + " gave back " + back + " of " + o.coin + " coin" + (owed > 0 ? " and owes " + owed : ""), {buyer: n.id, smith: smith.id, coin: o.coin, back, owed});
  } else log(w, "tool_order_lapsed", t.id, [n.id], -1, nameOf(n) + "'s order of a tool lapsed (" + text + "): the smith is dead and the " + o.coin + " coin is lost", {buyer: n.id, smith: smith.id, coin: o.coin, lost: true});
  return false;
}

/**
 * Command. Person n (a tool worker with no tool, none on the stall) orders one from a smith of their town: they bid what a tool is worth to them (its extra output over its life at the pay they believe the trade gives) or what they can spare,
 * the smith asks toolAsk, the deposit is the midpoint (whole coin) and is paid at once. Nothing happens when n has no coin to spare, there is no smith, or the ask is above the bid. Returns whether an order was placed.
 */
export function orderTool(w, t, n) {
  const spare = n.coin - mealFloor(t), worth = (MIND.toolBonus - 1) * n.bp[n.job] * MIND.toolLife, bid = Math.min(worth, spare);
  if (bid <= 0) return false;
  for (const {s, ask} of smithsFor(w, t, n)) {
    if (ask > bid) continue;
    const coin = Math.max(1, Math.round((bid + ask) / 2));
    if (coin > spare) continue;
    payOut(w, n, s, coin, "tool_order", t.id);
    n.tOrder = {smith: s.id, coin, day: w.day};
    cm.record(w, {debtor: s.id, creditor: n.id, give: [{kind: "goods", good: "tools", amount: Q}], ask: [{kind: "coin", amount: coin, done: coin}], due: w.day + ORDER_MONTHS, where: t.id, source: "tool_order", token: n.tOrder}); // commitments.js: the deposit is paid, the tool is owed
    log(w, "tool_ordered", t.id, [n.id, s.id], -1, nameOf(n) + " paid " + nameOf(s) + " " + coin + " coin for a tool (a tool is worth " + worth.toFixed(1) + " to them, the smith asked " + ask.toFixed(1) + ")", {buyer: n.id, smith: s.id, coin, worth: +worth.toFixed(2), ask: +ask.toFixed(2)});
    return true;
  }
  return false;
}

/** Query. Centi-units of the tools a smith has just made that they keep for their open orders (the rest of the batch goes on the stall as before): orders x Q less the tools already in their store. */
export function keptForOrders(w, t, smith, q) { return Math.min(q, Math.max(0, openOrders(w, t, smith).length * Q - smith.hold[G.tools])); }

/** Command. A smith hands a tool from their store to each buyer with an open order, the oldest first, while they hold a whole one. The buyer takes it up (their tool at work) at once. Returns tools handed over. */
export function deliverTools(w, t, smith) {
  let k = 0;
  for (const b of openOrders(w, t, smith)) {
    if (smith.hold[G.tools] - heldBy(w, smith, G.tools) < Q) break; // only the smith's own tools (custody.js: tools held for another are not theirs to hand over)
    takeGoods(w, t, smith, G.tools, Q, "tool"); giveGoods(w, t, b, G.tools, Q, "tool"); led.handOver(w, "tool_delivered", G.tools, Q, smith, b); cm.paid(w, b.tOrder, Q, ["tool_delivered"]); b.tOrder = null; takeUpTool(b); k++;
    log(w, "tool_delivered", t.id, [smith.id, b.id], -1, nameOf(smith) + " handed " + nameOf(b) + " the tool they paid for", {smith: smith.id, buyer: b.id});
  }
  return k;
}
