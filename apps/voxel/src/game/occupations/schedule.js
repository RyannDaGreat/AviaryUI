/**
 * The working day of an occupied gnome, as pure logic (the runtime, occupations/runtime.js, does the walking and the blocks):
 * whether it is on duty, what its next round of work is, and the step machine that turns the clock into "begin", "make", "give" events.
 *
 * A round is a short list of steps: {go: "stand"|"cell"|"shore"|"stall"|"home"} walks, {act: pose, dur} stands and works for `dur` seconds.
 * A step may also say `make` (one good appears at the workplace when it ends), `take` (the gnome picks goods up), `give` (it hands them over).
 */
import {OCCUPATIONS} from "./table.js";

/** Seconds a gnome may take to walk to a spot before it is put there (no pathfinding: a wall can block a straight walk; vast/residents.js does the same). */
export const GO_TIMEOUT = 25;
/** Seconds of a handover at a stall, of putting a catch on the barrel, of a shopkeeper's tidying, and of a villager eating what it bought. */
export const HAND_SECONDS = 1.6, PUT_SECONDS = 1.2, PICK_SECONDS = 1, TIDY_SECONDS = 18, EAT_SECONDS = 4;
/** Market hours of the villagers (time of day): they go to a stall once in this span. */
export const MARKET_HOURS = [0.1, 0.4];

/**
 * Pure function. Whether a gnome is on duty at a time of day: inside its hours, and not out in weather that sends outdoor workers home.
 *
 * @param {{hours: number[]}} occ - an OCCUPATIONS row
 * @param {number} tod - time of day 0..1
 * @param {boolean} wet - weather bad enough to seek cover (weather/index.js `wet`)
 * @param {boolean} indoor - the workplace has a roof over it (rain does not matter)
 * @returns {"work"|"off"}
 *
 * @example dutyAt(OCCUPATIONS.scribe, 0.25, false, false) // "work"
 * @example dutyAt(OCCUPATIONS.scribe, 0.25, true, false) // "off" (rain, desk in the open)
 * @example dutyAt(OCCUPATIONS.scribe, 0.25, true, true) // "work" (a desk under a roof)
 * @example dutyAt(OCCUPATIONS.scribe, 0.75, false, true) // "off" (night)
 * @example dutyAt(OCCUPATIONS.baker, 0.03, false, false) // "work" (the baker starts before the others)
 */
export function dutyAt(occ, tod, wet, indoor) {
  const [from, to] = occ.hours;
  if (tod < from || tod >= to) return "off";
  return wet && !indoor ? "off" : "work";
}

/**
 * Pure function. The steps of the next round of work. A gnome that has enough goods at its workplace and a stall to take them to makes a
 * delivery round; otherwise it works one more round at its workplace.
 *
 * @param {string} occId - key of OCCUPATIONS, or "resident"
 * @param {{stock: number, stall: boolean, beds: number, cell: number, shopped: boolean, good: (string|null)}} f - goods now at the workplace, whether a stall is known, garden cells, the next cell, whether a resident already shopped today, what a resident wants
 * @returns {Array<object>}
 *
 * @example roundFor("scribe", {stock: 0, stall: true, beds: 0, cell: 0}).map(s => s.act ?? "go") // ["go", "write"]
 * @example roundFor("scribe", {stock: 2, stall: true, beds: 0, cell: 0}).map(s => s.act ?? "go:" + s.go) // ["go:stand", "pick", "go:stall", "hand", "go:stand"]
 * @example roundFor("scribe", {stock: 2, stall: false, beds: 0, cell: 0}).length // 2 (no stall known: keep writing)
 * @example roundFor("gardener", {stock: 0, stall: false, beds: 3, cell: 1}).map(s => s.act ?? "go") // ["go", "plant", "water"]
 * @example roundFor("fisher", {stock: 0, stall: false, beds: 0, cell: 0}).map(s => s.act ?? "go:" + s.go) // ["go:shore", "cast", "go:stand", "put"]
 */
export function roundFor(occId, f) {
  if (occId === "resident") return f.shopped || !f.stall ? [{act: "idle", dur: TIDY_SECONDS}] : [{go: "stall"}, {act: "hand", dur: HAND_SECONDS, buy: f.good ?? "bread"}, {go: "home"}, {act: "eat", dur: EAT_SECONDS, eat: true}];
  const occ = OCCUPATIONS[occId];
  if (occ.kind === "stall") return [{go: "stand"}, {act: "tidy", dur: TIDY_SECONDS}];
  const haul = f.stall && occ.batch > 0 && f.stock >= occ.batch;
  if (haul) return [{go: "stand"}, {act: "pick", dur: PICK_SECONDS, take: occ.batch, from: "stock"}, {go: "stall"}, {act: "hand", dur: HAND_SECONDS, give: occ.good}, {go: "stand"}];
  if (occ.kind === "garden") return [{go: "cell", cell: f.cell}, {act: "plant", dur: occ.work / 2, effect: "plant"}, {act: "water", dur: occ.work / 2, effect: "bloom", make: occ.good}];
  if (occ.kind === "shore") return [{go: "shore"}, {act: occ.pose, dur: occ.work, take: 1, from: "water"}, {go: "stand"}, {act: "put", dur: PUT_SECONDS, make: occ.good}];
  if (f.stock >= occ.cap) return [{go: "stand"}, {act: "idle", dur: TIDY_SECONDS}]; // the display is full and nobody to sell to: it waits
  return [{go: "stand"}, {act: occ.pose, dur: occ.work, make: occ.good}];
}

/**
 * Command. Advances a gnome's job by one look at the clock and returns what happened, for the runtime to apply. `job` keeps its own state:
 * {step, queue, t0, carry, n}. Events: {ev: "begin", step}, {ev: "make", good}, {ev: "take", n}, {ev: "give", good, n}, {ev: "buy", good},
 * {ev: "stop"} (went off duty: the gnome drops what it carries back at the workplace), {ev: "stuck"} (the walk took too long: put it on its spot).
 *
 * @param {{step: object|null, queue: object[], t0: number, carry: (string|null), n: number, occ: string}} job
 * @param {{now: number, duty: "work"|"off", arrived: boolean, round: () => object}} f - round: gives the arguments of roundFor (called only when a new round starts)
 * @returns {Array<object>}
 *
 * @example
 *   const job = {occ: "scribe", step: null, queue: [], t0: 0, carry: null, n: 0};
 *   const f = {duty: "work", arrived: false, round: () => ({stock: 0, stall: false, beds: 0, cell: 0})};
 *   advance(job, {...f, now: 0}).map(e => e.ev) // ["begin"] (walks to the desk)
 *   advance(job, {...f, now: 3, arrived: true}).map(e => e.ev) // ["begin"] (arrived: starts to write)
 *   advance(job, {...f, now: 3 + 16}).map(e => e.ev) // ["make"] (the book is done)
 */
export function advance(job, f) {
  const out = [];
  if (f.duty === "off") {
    if (job.step || job.carry) out.push({ev: "stop", carry: job.carry, n: job.n});
    job.step = null; job.queue = []; job.carry = null; job.n = 0;
    return out;
  }
  if (!job.step) {
    if (!job.queue.length) job.queue = roundFor(job.occ, f.round());
    job.step = job.queue.shift(); job.t0 = f.now;
    out.push({ev: "begin", step: job.step});
    return out;
  }
  const s = job.step;
  if (s.go) {
    if (f.now - job.t0 > GO_TIMEOUT) { out.push({ev: "stuck"}); return out; }
    if (!f.arrived) return out;
  } else if (f.now - job.t0 < s.dur) return out;
  if (s.take) { job.carry = OCCUPATIONS[job.occ].good; job.n = s.take; out.push({ev: "take", n: s.take, from: s.from}); }
  if (s.make) out.push({ev: "make", good: s.make});
  if (s.effect) out.push({ev: "effect", effect: s.effect});
  if (s.give) { out.push({ev: "give", good: s.give, n: job.n}); job.carry = null; job.n = 0; }
  if (s.buy) { out.push({ev: "buy", good: s.buy}); job.carry = s.buy; job.n = 1; }
  if (s.eat) { job.carry = null; job.n = 0; }
  if (s.make && job.occ === "fisher") { job.carry = null; job.n = 0; } // the catch goes on the barrel
  job.step = job.queue.shift() ?? null; job.t0 = f.now;
  if (job.step) out.push({ev: "begin", step: job.step});
  return out;
}

/**
 * Pure function. The next garden bed to tend: the first at or after `from` that is not in flower and not blocked, else the first such from the start; -1 when every bed is in flower or blocked.
 *
 * @param {string[]} states - "air", "sprout", "flower" or "blocked" per bed
 * @param {number} from
 * @returns {number}
 *
 * @example nextBed(["flower", "sprout", "air"], 0) // 1
 * @example nextBed(["flower", "sprout", "air"], 2) // 2
 * @example nextBed(["air", "flower", "flower"], 1) // 0 (wraps round)
 * @example nextBed(["flower", "blocked"], 0) // -1
 */
export function nextBed(states, from) {
  const open = s => s !== "flower" && s !== "blocked";
  const i = states.findIndex((s, k) => k >= from && open(s));
  return i >= 0 ? i : states.findIndex(open);
}
