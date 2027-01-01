// Frontier v9 held goods (custody.js, kernel3): goods one person HOLDS and another OWNS. C1 a lent tool is usable by the holder and counted once, a return closes the promise, C2 a taking without consent has no promise and the owner does not know,
// C3 a holder who dies: the tool lies in their estate chest, still the owner's, collected by the real act, C4 an owner who dies: the claim passes to the heir (custody stays) or lapses to the holder, C5 a held tool that wears out becomes an IOU of a price
// someone paid, C6 a month of the real sim with a lent tool: the daily check and the ledger audit stay clean, the world is the same with the ledger off and on, C7 bad calls throw.
// Run: node tests/frontier_custody.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, Q} from "../src/game/frontier/v9/data.js";
import {kill} from "../src/game/frontier/v9/sim.js";
import {startLedger, endOfDay, ledgerOf} from "../src/game/frontier/v9/ledger.js";
import {bookOf, startBook} from "../src/game/frontier/v9/commitments.js";
import {estatesDay} from "../src/game/frontier/v9/estates.js";
import {lendGoods, takeGoods, returnGoods, heldBy, heldDay} from "../src/game/frontier/v9/custody.js";
import {wearTool, takeUpTool} from "../src/game/frontier/v9/goods.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const throws = f => { try { f(); } catch (e) { return e.message; } return ""; };
const v9 = iterations.v9, TOOLS = G.tools, LOAN_DAYS = 30, TOOL_PRICE = 7, MONTH_STEPS = 30;
const total = (w, g) => w.npcs.reduce((s, n) => s + n.hold[g], 0);

/** Command. A fresh world, the first town's four adults (owner a, holder b, heir c, witness d) set up, the strict ledger started. a has two tools and heir c, b has none. */
function scene(seed, {heir = true} = {}) {
  ID.v9.ledger.on = 0; ID.v9.estateChest = 1; ID.v9.lending = 1;
  const sim = v9.create(seed), w = sim.world, t = w.towns[0];
  const [a, b, c, d] = w.living.filter(n => n.town === t.id && n.alive && n.job >= 0);
  for (const n of [a, b, c, d]) { n.hold[TOOLS] = 0; n.tool = 0; n.iou = []; }
  a.hold[TOOLS] = 2 * Q; a.spouse = -1; a.kids = heir ? [c.id] : []; a.mother = a.father = -1; a.coin = 0; a.cost[TOOLS] = TOOL_PRICE;
  c.mother = a.id; c.town = a.town; b.spouse = -1; b.kids = []; b.mother = b.father = -1; b.coin = 0; b.home = 0;
  startLedger(w, {strict: true, keepEvents: true}); startBook(w, {keepClosed: true});
  return {sim, w, t, a, b, c, d};
}
const lend = (w, a, b, d) => lendGoods(w, {from: a, to: b, good: "tools", qty: Q, due: w.day + LOAN_DAYS, witnesses: [d.id]});

// ---- C1
{
  const {w, a, b, d} = scene("t-cust1"), all0 = total(w, TOOLS);
  const rec = lend(w, a, b, d);
  check(a.hold[TOOLS] === Q && b.hold[TOOLS] === Q && total(w, TOOLS) === all0 && heldBy(w, b, TOOLS) === Q, "lend: custody moves to the holder, the total is the same (counted once), the record says whose it is");
  takeUpTool(b);
  check(b.tool > 0 && rec.claimant === a.id && rec.knownTo.includes(a.id) && rec.knownTo.includes(d.id), "the holder can take the tool up and work with it; the owner and the witness know who holds it");
  check(endOfDay(w).length === 0 && bookOf(w).open.size === 1, "the audit is clean (claim stays with the owner), one promise is open on the book");
  returnGoods(w, rec);
  check(a.hold[TOOLS] === 2 * Q && b.hold[TOOLS] === 0 && (w.held ?? []).length === 0 && bookOf(w).counts.done === 1 && bookOf(w).open.size === 0 && endOfDay(w).length === 0, "return: custody is home, the record is gone, the promise is done, the audit is clean");
}

// ---- C2
{
  const {w, a, b, d} = scene("t-cust2"), open0 = bookOf(w).open.size;
  const rec = takeGoods(w, {thief: b, owner: a, good: "tools", qty: Q, witnesses: [d.id]});
  check(rec.how === "taken" && !rec.knownTo.includes(a.id) && rec.knownTo.includes(d.id) && bookOf(w).open.size === open0 && b.hold[TOOLS] === Q && a.hold[TOOLS] === Q, "taking without consent: no promise, the owner is not in knownTo, the witness is, the claim stays the owner's");
  check(endOfDay(w).length === 0, "the audit is clean");
  returnGoods(w, rec);
  check(a.hold[TOOLS] === 2 * Q && endOfDay(w).length === 0, "and it can be given back");
}

// ---- C3
{
  const {w, t, a, b, d} = scene("t-cust3"), all0 = total(w, TOOLS);
  lend(w, a, b, d);
  kill(w, b, "old age");
  const chest = w.pools.find(p => p.chest);
  check(b.hold[TOOLS] === 0 && chest?.gclaims[TOOLS][a.id] === Q && (w.held ?? []).length === 0, "the holder dies: the borrowed tool lies in their estate chest, still the owner's, nobody carried it");
  check(endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0, "the audit is clean");
  a.town = t.id; estatesDay(w);
  check(a.hold[TOOLS] === 2 * Q && total(w, TOOLS) === all0 && endOfDay(w).length === 0, "the owner collects it by the real act of the estate day; the total is the same");
}

// ---- C4
{
  const {w, a, b, c, d} = scene("t-cust4");
  lend(w, a, b, d);
  kill(w, a, "old age");
  const rec = w.held[0];
  check(w.held.length === 1 && rec.claimant === c.id && rec.holder === b.id && b.hold[TOOLS] === Q, "the owner dies: the claim passes to the heir, custody stays with the holder");
  check(endOfDay(w).length === 0 && bookOf(w).open.size === 1 && [...bookOf(w).open.values()][0].creditor === c.id, "the audit is clean; the promise now runs to the heir (the old one was released)");
  returnGoods(w, rec);
  check(c.hold[TOOLS] >= Q && endOfDay(w).length === 0, "the holder returns it to the heir");
  const s2 = scene("t-cust4b", {heir: false});
  lend(s2.w, s2.a, s2.b, s2.d); kill(s2.w, s2.a, "old age");
  check((s2.w.held ?? []).length === 0 && s2.b.hold[TOOLS] === Q && endOfDay(s2.w).length === 0 && ledgerOf(s2.w).violations.count === 0, "no heir: the claim lapses to the holder (custody and claim together), the audit is clean");
}

// ---- C5
{
  const {w, a, b, d} = scene("t-cust5");
  lend(w, a, b, d); b.tool = 1; // one day of life left
  wearTool(w, b);
  const iou = b.iou[0];
  check(b.hold[TOOLS] === 0 && (w.held ?? []).length === 0 && iou?.to === a.id && iou.coin === TOOL_PRICE, "the held tool wears out: the record is gone, the claim became an IOU of " + TOOL_PRICE + " coin (the owner's own cost: no deal was ever struck in this test)");
  check(w.events.some(e => e.kind === "claim_converted" && /what .* paid or made it for/.test(e.data.priceFrom)) && endOfDay(w).length === 0 && ledgerOf(w).violations.count === 0, "the event names where the price came from; the audit is clean");
  check(bookOf(w).counts.released === 1 && [...bookOf(w).open.values()].some(c => c.source === "conversion"), "the old promise is released and the IOU is a promise on the book (source conversion)");
}

// ---- C6: a month of the real sim with a lent tool, ledger off against on
{
  const run = on => {
    const s = scene("t-cust6"); // scene starts a ledger; the off run just ignores it
    if (!on) { s.w.__off = 1; }
    lend(s.w, s.a, s.b, s.d);
    s.sim.step(MONTH_STEPS);
    return s;
  };
  const s = run(true);
  const rec = (s.w.held ?? [])[0];
  check(!rec || s.b.hold[TOOLS] >= rec.qty - 1e-6, "after " + MONTH_STEPS + " steps of the real sim (the daily check ran every day) the holder holds at least what the record says");
  check(ledgerOf(s.w).mismatches.count === 0 && ledgerOf(s.w).violations.count === 0, "0 mismatches, 0 violations over " + MONTH_STEPS + " steps with a lent tool (" + ledgerOf(s.w).days + " audited days)");
}
{
  ID.v9.ledger.on = 0; ID.v9.estateChest = 1; ID.v9.lending = 1;
  const hashOf = on => { ID.v9.ledger.on = on; const sim = v9.create("t-cust7"), w = sim.world; const [a, b] = w.living.filter(n => n.town === 0 && n.alive && n.job >= 0); a.hold[TOOLS] = 2 * Q; b.hold[TOOLS] = 0; if (on) startLedger(w, {strict: true}); const r = lendGoods(w, {from: a, to: b, good: "tools", qty: Q, due: w.day + LOAN_DAYS}); sim.step(MONTH_STEPS); if ((w.held ?? []).includes(r)) returnGoods(w, r); return sim.hash(); };
  check(hashOf(0) === hashOf(1), "the world is the same with the ledger off and on (the record is a world fact, the books only watch)");
}

// ---- C7
{
  const {w, a, b, c, d} = scene("t-cust8");
  const bad = f => throws(f) || "";
  check(/only these goods can be held/.test(bad(() => lendGoods(w, {from: a, to: b, good: "grain", qty: Q, due: 1}))), "lending a good whose exits are not hooked throws");
  check(/owns less of it/.test(bad(() => lendGoods(w, {from: a, to: b, good: "tools", qty: 3 * Q, due: w.day + 1}))), "lending more than the lender owns throws");
  lend(w, a, b, d);
  check(/owns less of it/.test(bad(() => lendGoods(w, {from: b, to: c, good: "tools", qty: Q, due: w.day + 1}))), "the holder cannot lend what they hold for another");
  check(/two different living people/.test(bad(() => lendGoods(w, {from: a, to: a, good: "tools", qty: Q, due: 1}))), "lending to oneself throws");
  b.hold[TOOLS] = 0;
  check(/holds less than the records say/.test(bad(() => heldDay(w))), "the daily check throws, naming the record, when a holder lost a held item by an exit nobody hooked");
  ID.v9.lending = 0;
  check(/switches lending/.test(bad(() => lendGoods(w, {from: a, to: c, good: "tools", qty: Q, due: 1}))), "with the switch off the commands throw");
  ID.v9.lending = 0; ID.v9.estateChest = 0;
}
console.log(failed ? failed + " FAILED" : "all custody checks passed");
process.exit(failed ? 1 : 0);
