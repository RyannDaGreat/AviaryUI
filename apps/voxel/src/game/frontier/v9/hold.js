// Frontier v9 THE ONE DOOR for a person's goods. A person's goods are n.hold[g] (centi-units per good). Every change to them goes through giveGoods / takeGoods
// below and nowhere else (tests/frontier_onedoor.mjs scans v9/ and fails if another file writes `.hold`). Today the door does exactly what the direct write did
// and nothing more: no cap, no ledger event, no new number. It exists so that a rule about WHERE goods may sit (a container for every unit) has one place to live.
// No imports on purpose: every far file imports this one, so it must not close a cycle.

/**
 * Command. Creates the (empty) goods list of a person: n.hold = [0 x count]. The only place a hold list is created.
 *
 * @param {object} n person; gets n.hold
 * @param {number} count number of goods (GOODS.length)
 * @example const n = {}; initHold(n, 3); n.hold // [0, 0, 0]
 */
export function initHold(n, count) { n.hold = new Array(count).fill(0); }

/**
 * Command. Adds q centi-units of good g to person n's goods: n.hold[g] += q. Mutates only n.hold. w and t are the world and the town (not read today;
 * they are in the signature so the container rule can read them later). `why` is a short kind: make, harvest, buy, sell, eat, gift, bequest, estate, cargo,
 * loot, tool, spoil, move, list, unlist, use ...
 *
 * @param {object} w world
 * @param {object} t town (may be undefined where the old write had none at hand)
 * @param {object} n person
 * @param {number} g good index
 * @param {number} q centi-units (may be negative where the old code added a negative number)
 * @param {string} why kind of the change
 * @example const n = {hold: [0, 100]}; giveGoods(w, t, n, 1, 250, "harvest"); n.hold // [0, 350]
 */
export function giveGoods(w, t, n, g, q, why) {
  if (holdProbe.inflow !== null && q > 0) noteInflow(holdProbe.inflow, n.id, g, q, why);
  n.hold[g] += q;
}

/** The room probe's tally (roomprobe.js, switch roomProbe): null when off, else a Map "person id:good" -> {why: centi-units given today}. Lives here because every inflow passes this door and this file imports nothing. */
export const holdProbe = {inflow: null};

/**
 * Command. Adds q to the tally of the room probe. Mutates `inflow` only.
 * @example const m = new Map(); noteInflow(m, 4, 1, 250, "harvest"); noteInflow(m, 4, 1, 50, "buy"); m.get("4:1") // {harvest: 250, buy: 50}
 */
function noteInflow(inflow, id, g, q, why) {
  const key = id + ":" + g, kinds = inflow.get(key) ?? inflow.set(key, {}).get(key);
  kinds[why] = (kinds[why] ?? 0) + q;
}

/**
 * Command. Takes q centi-units of good g from person n's goods: n.hold[g] -= q. Mutates only n.hold. Throws if that would make the hold negative,
 * except for the kinds in MAY_GO_NEGATIVE: the old code did let those go negative, and the door keeps that (each such site is named in the report).
 *
 * @param {object} w world
 * @param {object} t town (may be undefined)
 * @param {object} n person
 * @param {number} g good index
 * @param {number} q centi-units
 * @param {string} why kind of the change
 * @example const n = {hold: [0, 350]}; takeGoods(w, t, n, 1, 250, "eat"); n.hold // [0, 100]
 * @example takeGoods(w, t, {hold: [0, 100]}, 1, 250, "eat") // throws: hold would be -150
 */
export function takeGoods(w, t, n, g, q, why) {
  const left = n.hold[g] - q;
  if (left < 0 && !MAY_GO_NEGATIVE.has(why)) throw new Error("takeGoods(" + why + "): good " + g + " would go to " + left + " (held " + n.hold[g] + ", taking " + q + ")");
  n.hold[g] = left;
}

/** Kinds whose old write could make a hold negative; filled in as sites are read. Query-only data. */
export const MAY_GO_NEGATIVE = new Set([
  "lend", "steal", "return", // custody.js: the old guard allows a shortfall of led.EPS
  "burn", // nearitems.js trayBurn: the same guard
  "chest", // pools.js chestHold: the same guard
  "pack", "crate", // packs.js packUp (store / other's store) and crateOutside: the same guard (a shortfall of EPS)
]);
