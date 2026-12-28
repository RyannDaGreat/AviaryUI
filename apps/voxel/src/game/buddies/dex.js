/**
 * The Buddy Dex: a book of every kind of creature that can go in a Buddyball, with what you have caught and what you have only seen.
 *
 * "Caught" is the roster's `dex` ({kind: {n, best}}: how many of the kind you caught, and the highest level it was caught or grown at). It is
 * filled by `Buddies.addRecord`, so every Buddy counts, a gym's gift too, and a Buddy you lose later stays in the book. "Seen" is the Field
 * Guide's sightings (sundries/fieldguide.js), so a creature you saw once and never caught shows its name and picture but no Buddy facts.
 * The list is read from mobs.js KINDS, so a kind added later by any system is in the book with no change here.
 */
import {buddyOf} from "../bestiary/schema.js";

/** The three states of an entry, in the order they fill in. */
export const STATES = ["unknown", "seen", "caught"];

/**
 * Pure function. The kinds the book lists: every creature kind except the ones no ball takes (a trainer, a practice dummy) and the ones the
 * Field Guide hides (`guide: false`).
 *
 * @param {Record<string, {name: string, trainer?: boolean, dummy?: boolean, guide?: boolean}>} kinds - mobs.js KINDS
 * @returns {Array<{kind: string, name: string}>} in table order
 *
 * @example dexKinds({frog: {name: "Frog"}, ranger: {name: "Ranger", trainer: true}, post: {name: "Post", dummy: true}}) // [{kind: "frog", name: "Frog"}]
 * @example dexKinds({sheep: {name: "Sheep"}, ghost: {name: "Ghost", guide: false}}).length // 1
 */
export const dexKinds = kinds => Object.entries(kinds)
  .filter(([, d]) => !d.trainer && !d.dummy && d.guide !== false)
  .map(([kind, d]) => ({kind, name: d.name}));

/**
 * Pure function. A kind's state: "caught" when the dex holds it, "seen" when the Field Guide has it, else "unknown".
 *
 * @param {Record<string, object>} dex - roster.dex
 * @param {{has: function(string): boolean}} seen - the Field Guide's seen creature kinds (a Map or Set)
 * @param {string} kind
 * @returns {"unknown"|"seen"|"caught"}
 *
 * @example stateOf({frog: {n: 1, best: 2}}, new Map(), "frog") // "caught"
 * @example stateOf({}, new Map([["frog", {}]]), "frog") // "seen"
 * @example stateOf({}, new Map(), "frog") // "unknown"
 */
export const stateOf = (dex, seen, kind) => dex[kind] ? "caught" : seen.has(kind) ? "seen" : "unknown";

/**
 * Pure function. Counts for the completion bar.
 *
 * @param {Array<{kind: string}>} entries - `dexKinds`
 * @param {Record<string, object>} dex
 * @param {{has: function(string): boolean}} seen
 * @returns {{total: number, caught: number, seen: number, pct: number}} `seen` counts every kind met (caught ones too); `pct` is the caught share, 0..100, whole numbers
 *
 * @example progress([{kind: "a"}, {kind: "b"}, {kind: "c"}, {kind: "d"}], {a: {n: 1, best: 1}}, new Set(["b"])) // {total: 4, caught: 1, seen: 2, pct: 25}
 * @example progress([], {}, new Set()) // {total: 0, caught: 0, seen: 0, pct: 0}
 */
export function progress(entries, dex, seen) {
  const states = entries.map(e => stateOf(dex, seen, e.kind));
  const caught = states.filter(s => s === "caught").length, met = states.filter(s => s !== "unknown").length;
  return {total: entries.length, caught, seen: met, pct: entries.length ? Math.round(100 * caught / entries.length) : 0};
}

/**
 * Pure function. The dex after one more Buddy of a kind: the count goes up, and `best` keeps the highest level.
 *
 * @param {Record<string, {n: number, best: number}>} dex
 * @param {string} kind
 * @param {number} level - the Buddy's level
 * @returns {Record<string, {n: number, best: number}>} a new object (the argument is not changed)
 *
 * @example noteCaught({}, "frog", 2) // {frog: {n: 1, best: 2}}
 * @example noteCaught({frog: {n: 1, best: 4}}, "frog", 2).frog // {n: 2, best: 4}
 */
export const noteCaught = (dex, kind, level) => ({...dex, [kind]: {n: (dex[kind]?.n ?? 0) + 1, best: Math.max(dex[kind]?.best ?? 0, level)}});

/**
 * Pure function. The dex a roster from an older save implies: one Buddy per kind it holds a record of (levels from the records). A roster that
 * has a dex already keeps it, and any kind of its records that the dex lacks is added.
 *
 * @param {Record<string, {kind: string, level: number}>} records - roster.records
 * @param {Record<string, {n: number, best: number}>} [dex]
 * @returns {Record<string, {n: number, best: number}>}
 *
 * @example dexFromRecords({1: {kind: "frog", level: 3}, 2: {kind: "frog", level: 5}}) // {frog: {n: 1, best: 5}}
 * @example dexFromRecords({1: {kind: "frog", level: 3}}, {frog: {n: 4, best: 6}}) // {frog: {n: 4, best: 6}}
 */
export function dexFromRecords(records, dex = {}) {
  const found = {};
  for (const r of Object.values(records)) found[r.kind] = {n: 1, best: Math.max(found[r.kind]?.best ?? 0, r.level)};
  return {...found, ...dex};
}

/**
 * Pure function. What the book says about a kind you have caught: its element, how rare it is and the catch rate that goes with that.
 *
 * @param {string} kind @param {object} def - the KINDS entry
 * @returns {{element: string, rarity: number, catchPct: number}} `catchPct` is a whole percent at full health with a plain ball (0 for a boss: it is caught only when weak)
 *
 * @example dexFacts("blob", {name: "Blob", size: [0.4, 0.3], health: 2}) // {element: "beast", rarity: 1, catchPct: 60}
 */
export function dexFacts(kind, def) {
  const b = buddyOf(kind, def);
  return {element: b.element, rarity: b.rarity, catchPct: Math.round(b.catch * 100)};
}
