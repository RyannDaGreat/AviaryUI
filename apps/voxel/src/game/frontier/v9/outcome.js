// Frontier v9 outcome record: what the game's bodies actually did in a person-month (seconds worked, walked, blocked, eating, sleeping and the units they made), reported by match1's harness
// through the command {kind: "outcome", town, persons: {<person id>: {workSeconds, walkSeconds, blockedSeconds, mealSeconds, sleepSeconds, units: {<good>: n}}}}.
// The sim only KEEPS it (w.outcomes: per person the latest record, per town and for the world the sums) so the measured rates can be compared with the sim's own; it changes nothing the sim does.
// A bad id (not a living person of that town), an unknown good, or a negative or non-finite number throws, and nothing is kept (the whole command is checked first).
import {GOODS, G} from "./data.js";

/** Seconds in a sim month (30 days of 86400 s): the most any one kind of seconds in a person-month can add up to. A calendar fact, not a tunable. */
export const SECONDS_PER_MONTH = 30 * 86400;
const SECOND_FIELDS = ["workSeconds", "walkSeconds", "blockedSeconds", "mealSeconds", "sleepSeconds"];

/**
 * Command. Keeps one outcome command (mutates w.outcomes; creates it on first use). Throws on a bad id, unknown good, negative or non-finite value, or seconds that add up to more than a month for a person.
 * @param {object} w world @param {{town: number, persons: object}} cmd
 * @returns {number} how many people were recorded
 * @example recordOutcome(w, {kind: "outcome", town: 0, persons: {12: {workSeconds: 40000, walkSeconds: 9000, blockedSeconds: 0, mealSeconds: 3000, sleepSeconds: 28800, units: {grain: 2}}}}) // 1
 */
export function recordOutcome(w, cmd) {
  const t = w.towns[cmd.town];
  if (!t) throw new Error("frontier v9 outcome: no town " + cmd.town);
  const rows = Object.entries(cmd.persons || {});
  for (const [id, r] of rows) {
    const n = w.npcs[+id];
    if (!n || !n.alive || n.town !== t.id) throw new Error("frontier v9 outcome: " + id + " is not a living person of " + t.name);
    let sum = 0;
    for (const k of SECOND_FIELDS) {
      const x = r[k] ?? 0;
      if (typeof x !== "number" || !Number.isFinite(x) || x < 0) throw new Error("frontier v9 outcome: " + k + " of person " + id + " must be a number of 0 or more, not " + x);
      sum += x;
    }
    if (sum > SECONDS_PER_MONTH) throw new Error("frontier v9 outcome: person " + id + " has " + sum + " seconds in a month of " + SECONDS_PER_MONTH);
    for (const [g, q] of Object.entries(r.units || {})) {
      if (G[g] === undefined) throw new Error("frontier v9 outcome: unknown good " + g);
      if (typeof q !== "number" || !Number.isFinite(q) || q < 0) throw new Error("frontier v9 outcome: units of " + g + " of person " + id + " must be a number of 0 or more, not " + q);
    }
  }
  const book = (w.outcomes ||= {persons: {}, seconds: Object.fromEntries(SECOND_FIELDS.map(k => [k, 0])), units: Object.fromEntries(GOODS.map(g => [g, 0])), records: 0});
  for (const [id, r] of rows) {
    book.persons[id] = {day: w.day, ...Object.fromEntries(SECOND_FIELDS.map(k => [k, r[k] ?? 0])), units: {...(r.units || {})}};
    for (const k of SECOND_FIELDS) book.seconds[k] += r[k] ?? 0;
    for (const [g, q] of Object.entries(r.units || {})) book.units[g] += q;
    book.records++;
  }
  return rows.length;
}
