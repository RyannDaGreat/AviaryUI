// Frontier v9 commitment book (kernel1, theory1 spec 3.1 "commitment", agreed with theory2 and econ2): who promised what to whom, by when, and what they were promised in return.
// A commitment is a RECORD with a state (open, done, broken, released), not a conserved quantity: it never moves coin or goods (ledger.js does); a discharge only points at the ledger event kinds that paid it.
// The book lives in a WeakMap beside the world (never in w, so the world and its hash are the same with the book on or off) and is started together with the ledger (index.js wrap, switch ID.v9.ledger).
// Record-only: today's sim makes its promises as it always did (credit.js IOUs, toolorder.js tool orders); one-line hooks tell the book. A promise is found again by its TOKEN: the sim's own object (the IOU, the order), so the sim carries no new field.
// Every invalid call throws with the commitment (no silent fallback). Units: coin = coin, goods = centi-units, work = game seconds on a task. Every number is a fact of the sim except where a comment says invented.
import {EPS} from "./ledger.js";

const BOOKS = new WeakMap(); // world -> book

/** Entry kinds: what a promise is made in. */
export const KINDS = ["coin", "goods", "work"];
/** What an entry's amount counts when it names no unit: coin, centi-units of a good, game seconds of work. */
const DEFAULT_UNIT = {coin: "coin", goods: "centi", work: "s"};
/** The states of a commitment: it leaves "open" exactly once. */
export const STATES = ["open", "done", "broken", "released"];

/** Query. Whether this world has a commitment book (the ledger switch is on). */
export const bookOn = w => BOOKS.has(w);

/**
 * Command. Starts the book of world w (index.js, with the ledger). keepClosed: keep every closed commitment (tests); otherwise only the counts of them are kept, so a long run holds only what is open.
 * @example startBook(w, {keepClosed: true})
 */
export function startBook(w, {keepClosed = false} = {}) {
  BOOKS.set(w, {open: new Map(), byToken: new WeakMap(), next: 1, keepClosed, closed: [], made: 0, counts: {done: 0, broken: 0, released: 0, askBroken: 0}, bySource: new Map()});
}

/** Query. The book of world w (throws when there is none: a hook must check bookOn first, or call through the thin wrappers below). */
export function bookOf(w) {
  const b = BOOKS.get(w);
  if (!b) throw new Error("frontier v9 commitments: no book for this world");
  return b;
}

/**
 * Pure function. Checks one side of a commitment and returns it as {kind, good, task, unit, amount, quoted, done}; throws on anything else. `unit` says what `amount` counts: the default is "coin" for coin, "centi" (centi-units) for goods
 * and "s" (game seconds) for work; a promise of work should name the TASK's own measure (a project's builder-days, term days) rather than seconds when the seconds at the post are not known. `quoted` is the amount as first agreed.
 * @example entryOf({kind: "goods", good: "grain", amount: 300}) // {kind: "goods", good: "grain", task: null, unit: "centi", amount: 300, quoted: 300, done: 0}
 * @example entryOf({kind: "work", task: "build house 4", unit: "builder-day", amount: 8}) // {kind: "work", good: null, task: "build house 4", unit: "builder-day", amount: 8, quoted: 8, done: 0}
 * @example entryOf({kind: "coin", amount: 5, done: 5}) // {kind: "coin", good: null, task: null, unit: "coin", amount: 5, quoted: 5, done: 5} (a side already paid)
 */
export function entryOf(e) {
  const where = JSON.stringify(e);
  if (!KINDS.includes(e.kind)) throw new Error("frontier v9 commitments: bad kind in " + where);
  if (!(e.amount > 0) || !Number.isFinite(e.amount)) throw new Error("frontier v9 commitments: amount must be above 0 in " + where);
  const done = e.done ?? 0;
  if (!(done >= 0) || done > e.amount + EPS) throw new Error("frontier v9 commitments: done must be between 0 and the amount in " + where);
  if (e.kind === "goods" && !e.good) throw new Error("frontier v9 commitments: goods need a good in " + where);
  if (e.kind === "work" && !e.task) throw new Error("frontier v9 commitments: work needs a task in " + where);
  return {kind: e.kind, good: e.good ?? null, task: e.task ?? null, unit: e.unit ?? DEFAULT_UNIT[e.kind], amount: e.amount, quoted: e.quoted ?? e.amount, done};
}

/**
 * Pure function. Whether every entry of a side is paid.
 * @example allDone([{amount: 5, done: 5}, {amount: 2, done: 1}]) // false
 * @example allDone([{amount: 5, done: 5}]) // true
 */
export const allDone = entries => entries.every(e => e.done >= e.amount - EPS);

function count(b, source, state) {
  const row = b.bySource.get(source) || b.bySource.set(source, {made: 0, done: 0, broken: 0, released: 0, askBroken: 0}).get(source);
  row[state]++;
}

/**
 * Pure function. What happens to the CREDITOR'S side (what the debtor was promised in return, the ask) when the debtor's side closes in `state`: kept when the debtor's was; otherwise it falls away (released), unless the sim says the
 * creditor failed their part ("broken": a household that did not pay the wage). Throws for a bad state.
 * @example askStateOf("done", undefined) // "done"
 * @example askStateOf("released", "broken") // "broken"  (the worker's work was released because the household did not pay)
 */
export function askStateOf(state, asked) {
  if (!OUTCOMES.includes(state)) throw new Error("frontier v9 commitments: bad state " + state);
  if (asked !== undefined && !OUTCOMES.includes(asked)) throw new Error("frontier v9 commitments: bad ask outcome " + asked);
  return asked ?? (state === "done" ? "done" : "released");
}

function close(w, b, c, state, reason, asked) {
  if (c.state !== "open") throw new Error("frontier v9 commitments: commitment " + c.id + " is already " + c.state + " (" + JSON.stringify(c) + ")");
  c.state = state; c.askState = askStateOf(state, asked); c.closed = w.day; c.reason = reason;
  b.open.delete(c.id); b.counts[state]++; count(b, c.source, state);
  if (c.askState === "broken") { b.counts.askBroken++; b.bySource.get(c.source).askBroken++; }
  if (b.keepClosed) b.closed.push(c);
}

/**
 * Command. A promise is made: `debtor` owes the `give` entries to `creditor` by day `due`; `ask` is what the debtor was promised in return or has already received ({done} says how much). Returns the id.
 * @param {object} w world @param {object} spec {debtor, creditor (person ids, different), give: [{kind, good, task, amount, done}], ask: [], due (sim day), where (town id), witnesses (person ids), source (the code path), rule (rule instance id or null), token (the sim's own object for this promise)}
 * @example promise(w, {debtor: 4, creditor: 9, give: [{kind: "coin", amount: 12}], ask: [{kind: "goods", good: "grain", amount: 600, done: 600}], due: 40, where: 1, source: "credit", token: iou}) // 1
 */
export function promise(w, {debtor, creditor, give, ask = [], due, where = null, witnesses = [], source, rule = null, token = null}) {
  const b = bookOf(w), spec = JSON.stringify({debtor, creditor, give, ask, due, source});
  if (!Number.isInteger(debtor) || !Number.isInteger(creditor) || debtor === creditor) throw new Error("frontier v9 commitments: debtor and creditor must be two person ids in " + spec);
  if (!Array.isArray(give) || give.length === 0) throw new Error("frontier v9 commitments: a promise gives something in " + spec);
  if (!Number.isFinite(due)) throw new Error("frontier v9 commitments: due must be a day in " + spec);
  if (!source) throw new Error("frontier v9 commitments: a promise names its source in " + spec);
  const c = {id: b.next++, state: "open", debtor, creditor, give: give.map(entryOf), ask: ask.map(entryOf), made: w.day, due, closed: -1, reason: null, askState: "open", where, witnesses: [...witnesses], source, rule, paidBy: []};
  b.open.set(c.id, c); b.made++; count(b, source, "made");
  if (token) b.byToken.set(token, c);
  return c.id;
}

/** Query. The open or closed commitment made for this token, or undefined. */
export const forToken = (w, token) => bookOf(w).byToken.get(token);

/**
 * Command. `amount` of give entry `i` of commitment `c` is paid (by the ledger events of the kinds `kinds`). The commitment is "done" when every give entry is paid; paying more than is owed throws.
 * @example payEntry(w, c, 0, 12, ["repay"]) // a 12 coin IOU repaid: done
 */
export function payEntry(w, c, i, amount, kinds) {
  const e = c.give[i];
  if (!e) throw new Error("frontier v9 commitments: no give entry " + i + " in " + JSON.stringify(c));
  if (c.state !== "open") throw new Error("frontier v9 commitments: paying " + c.state + " commitment " + JSON.stringify(c));
  if (!(amount > 0) || e.done + amount > e.amount + EPS) throw new Error("frontier v9 commitments: paying " + amount + " more than is owed in " + JSON.stringify(c));
  e.done += amount; c.paidBy.push(...kinds);
  if (allDone(c.give)) close(w, bookOf(w), c, "done", null);
}

/** Command. The debtor did not keep the promise (it lapsed, they died...): the commitment is "broken" with a reason. */
export function breakIt(w, c, reason) { close(w, bookOf(w), c, "broken", requireReason(reason, c)); }

/** Command. The promise is let go (forgiven, the creditor died...): the commitment is "released" with a reason. */
export function releaseIt(w, c, reason) { close(w, bookOf(w), c, "released", requireReason(reason, c)); }

function requireReason(reason, c) {
  if (!reason) throw new Error("frontier v9 commitments: a break or release needs a reason: " + JSON.stringify(c));
  return reason;
}

/**
 * Command. A person dies: what they owe is "broken" (reason "debtor died"; whether heirs inherit it is for the villagers or the owner, not the book) and what they were owed is "released" (reason "creditor died").
 * Returns how many commitments closed.
 */
export function closeFor(w, personId) {
  const b = BOOKS.get(w);
  if (!b) return 0;
  let k = 0;
  for (const c of [...b.open.values()]) {
    if (c.debtor === personId) { close(w, b, c, "broken", "debtor died"); k++; } else if (c.creditor === personId) { close(w, b, c, "released", "creditor died"); k++; }
  }
  return k;
}

// ---------------------------------------------------------------- thin hooks for the sim (no-ops without a book)

/** Command. Hook: a promise the sim just made (see promise); nothing without a book. */
export function record(w, spec) { if (BOOKS.has(w)) promise(w, spec); }

/** Command. Hook: the commitment of `token` is paid `amount` on give entry 0 (ledger event kinds `kinds`). */
export function paid(w, token, amount, kinds) { if (BOOKS.has(w)) payEntry(w, forToken(w, token) ?? missing(token), 0, amount, kinds); }

/**
 * Command. Hook: the commitment of `token` is broken. A commitment already closed is left alone: closeFor closes everything of a person who dies, before the sim's own lapse code reaches it. A token the book never saw throws.
 */
export function broke(w, token, reason) {
  if (!BOOKS.has(w)) return;
  const c = forToken(w, token) ?? missing(token);
  if (c.state === "open") breakIt(w, c, reason);
}

/** The outcomes a promise can be settled with (the three closed states). */
export const OUTCOMES = ["done", "broken", "released"];

/**
 * Pure function. What is still owed on a side: [index, remaining amount] of every entry not yet paid.
 * @example owedOf([{amount: 5, done: 5}, {amount: 4, done: 1}]) // [[1, 3]]
 */
export const owedOf = entries => entries.map((e, i) => [i, e.amount - e.done]).filter(([, left]) => left > EPS);

/**
 * Command. Hook: the sim ends the promise of `token` and says how. "done": everything still owed on the give side was paid (the work was done, the term was served); "broken": the debtor did not keep it; "released": nobody is at fault
 * (the project was finished by others, the creditor could not pay, ...). `got[i]` is what the debtor received on ask entry i; an ask entry was a quote, so receiving more than it says (a longer job paid by the day) raises it to what was received.
 * A promise the book already closed is left alone: closeFor closes everything of a person who dies before the sim's own end code runs (that is the only way one is closed ahead of the sim). A token the book never saw throws. Nothing without a book.
 * BOTH SIDES CAN BREAK: the commitment's `state` is the debtor's side (the give entries) and `askState` the creditor's (the ask entries: what they owed in return). `asked` (an outcome, only with "broken" or "released") says how the
 * creditor's side closed; without it the ask is done when the give is, and released otherwise. A household that did not pay the wage: settle(..., "released", "the household ran out of coin", [paid], "broken"). The quote and what was
 * received stay apart on the ask entry (`quoted`, `amount`, `done`), so underpayment can be read off.
 * @example settle(w, contract, "done", "the work is done", [140]) // a hire contract that paid 140 coin by the day, and the work is finished
 */
export function settle(w, token, outcome, reason, got = [], asked) {
  if (!BOOKS.has(w)) return;
  const b = bookOf(w), c = forToken(w, token) ?? missing(token);
  if (!OUTCOMES.includes(outcome)) throw new Error("frontier v9 commitments: bad outcome " + outcome + " for " + JSON.stringify(c));
  if (c.state !== "open") return;
  got.forEach((x, i) => { const e = c.ask[i]; if (!e) throw new Error("frontier v9 commitments: no ask entry " + i + " in " + JSON.stringify(c)); e.amount = Math.max(e.amount, x); e.done = x; });
  if (outcome === "done") {
    if (asked !== undefined) throw new Error("frontier v9 commitments: a promise settled done is done on both sides, not " + asked + ": " + JSON.stringify(c));
    for (const [i, left] of owedOf(c.give)) payEntry(w, c, i, left, [reason]);
    if (c.state === "open") throw new Error("frontier v9 commitments: settled done but still open: " + JSON.stringify(c));
  } else close(w, b, c, outcome, requireReason(reason, c), asked);
}

function missing(token) { throw new Error("frontier v9 commitments: no commitment for " + JSON.stringify(token) + " (a promise the sim made without telling the book)"); }
