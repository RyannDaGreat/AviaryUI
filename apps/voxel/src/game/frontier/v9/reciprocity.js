/**
 * v9 reciprocity (econ1): the record of what named people did for each other, the base layer under help ("I do not expect you to help me if I do not help you", the owner's R537).
 * One sparse record per pair that ever dealt, kept as sums per kind and direction (count, coin, last day), filled from the event log in one place (sim.js log calls noteHelp).
 * It stores no feeling; social.js (social1) reads it through recordBetween / sumsBetween and owns feelings. Nothing here changes the sim by itself.
 *
 * Glossary: pair = two person ids, stored under the smaller id first; kind = what was done (a "paid" event's `what`, "gift_food", "gift_coin", "credit", "repay", "default", "tool_order", "tool", "work"); direction = who did it for whom.
 */

/**
 * Pure function. The act an event records as {from, to, kind, coin}, or null when it is not one person doing something for another.
 * @example actOf("gift", [3, 8], {what: "food", meals: 2}) // {from: 3, to: 8, kind: "gift_food", coin: 0}
 * @example actOf("paid", [8, 3], {payer: 8, payee: 3, what: "food", coin: 5}) // {from: 8, to: 3, kind: "food", coin: 5}
 * @example actOf("born", [1, 2, 3], {}) // null
 */
export function actOf(kind, actors, data) {
  switch (kind) {
    case "paid": return {from: data.payer, to: data.payee, kind: data.what, coin: data.coin};
    case "gift": return {from: actors[0], to: actors[1], kind: "gift_" + (data.what ?? "coin"), coin: data.coin ?? 0};
    case "iou": return {from: actors[0], to: actors[1], kind: "credit", coin: data.coin ?? 0};
    case "iou_repaid": return {from: data.debtor, to: data.lender, kind: "repay", coin: data.coin};
    case "iou_default": return {from: data.debtor, to: data.lender, kind: "default", coin: data.coin};
    case "tool_ordered": return {from: data.buyer, to: data.smith, kind: "tool_order", coin: data.coin};
    case "tool_delivered": return {from: data.smith, to: data.buyer, kind: "tool", coin: 0};
    case "work_for": return {from: data.worker, to: data.owner, kind: "work", coin: data.coin ?? 0};
    default: return null;
  }
}

/** Pure function. The key of a pair, smaller id first. @example pairKey(8, 3) // "3_8" */
export const pairKey = (a, b) => (a < b ? a + "_" + b : b + "_" + a);

/**
 * Command (mutates w.pair). Adds one act to the pair's record: count + 1, coin added, last day. No-op for an event that is not an act (null) or one a person does to themselves.
 * @example noteAct(w, {from: 3, to: 8, kind: "gift_food", coin: 0}) // w.pair["3_8"].gift_food.lo_to_hi.count is 1
 */
export function noteAct(w, act) {
  if (!act || act.from === act.to || act.from === undefined || act.to === undefined) return;
  const pairs = (w.pair ??= {}), rec = (pairs[pairKey(act.from, act.to)] ??= {}), dir = act.from < act.to ? "lo_to_hi" : "hi_to_lo";
  const side = ((rec[act.kind] ??= {lo_to_hi: {count: 0, coin: 0, day: -1}, hi_to_lo: {count: 0, coin: 0, day: -1}})[dir]);
  side.count++; side.coin += act.coin ?? 0; side.day = w.day;
}

/**
 * Query (reads w.pair). What a did for b and b for a, one row per kind: {kind, did: {count, coin, day} by a for b, got: {count, coin, day} by b for a}. [] for a pair that never dealt.
 * @example recordBetween(w, 3, 8) // [{kind: "gift_food", did: {count: 1, coin: 0, day: 40}, got: {count: 0, coin: 0, day: -1}}]
 */
export function recordBetween(w, aId, bId) {
  const rec = w.pair?.[pairKey(aId, bId)];
  if (!rec) return [];
  const aLow = aId < bId;
  return Object.entries(rec).map(([kind, r]) => ({kind, did: aLow ? r.lo_to_hi : r.hi_to_lo, got: aLow ? r.hi_to_lo : r.lo_to_hi}));
}

/**
 * Query. Totals over a pair, from a's side: coin and acts a gave b and b gave a, and the unpaid wrongs (defaults) either way. Trade counts as giving (it moves goods and coin); wrongs are counted apart.
 * @example sumsBetween(w, 3, 8) // {gaveCoin: 12, gotCoin: 5, gaveActs: 3, gotActs: 1, defaultedOnMe: 0, iDefaulted: 0}
 */
export function sumsBetween(w, aId, bId) {
  const out = {gaveCoin: 0, gotCoin: 0, gaveActs: 0, gotActs: 0, defaultedOnMe: 0, iDefaulted: 0};
  for (const {kind, did, got} of recordBetween(w, aId, bId)) {
    if (kind === "default") { out.iDefaulted += did.count; out.defaultedOnMe += got.count; continue; }
    out.gaveCoin += did.coin; out.gotCoin += got.coin; out.gaveActs += did.count; out.gotActs += got.count;
  }
  return out;
}
