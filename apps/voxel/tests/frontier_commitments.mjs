// Frontier v9 commitment book (commitments.js, kernel1). C1 the grammar (what the book accepts and rejects), C2 on real runs every IOU and tool order of the sim is an open commitment and
// no commitment is open for one the sim closed, C3 the book never changes the world (digest with the ledger and book off and on is the same). Run: node tests/frontier_commitments.mjs  (env COMMIT_SEEDS, COMMIT_YEARS)
import {iterations} from "../src/game/frontier/index.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {startLedger} from "../src/game/frontier/v9/ledger.js";
import {startBook, bookOf, promise, payEntry, breakIt, releaseIt, closeFor, forToken, entryOf, settle, owedOf, askStateOf} from "../src/game/frontier/v9/commitments.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const throwsWith = (fn, text) => { try { fn(); } catch (e) { return e.message.includes(text); } return false; };
const SEEDS = +(process.env.COMMIT_SEEDS ?? 3), YEARS = +(process.env.COMMIT_YEARS ?? 12);
const v9 = iterations.v9;
const coin = n => ({kind: "coin", amount: n});

// ---- C1: the grammar, on a world with a fresh book that keeps its closed commitments
ID.v9.ledger.on = 0;
const w = v9.create("t-commit").world;
startLedger(w); startBook(w, {keepClosed: true});
const base = {debtor: 1, creditor: 2, give: [coin(10)], due: 5, source: "test"};
check(throwsWith(() => promise(w, {...base, debtor: 2}), "two person ids"), "a person cannot promise themself");
check(throwsWith(() => promise(w, {...base, give: []}), "gives something"), "a promise gives something");
check(throwsWith(() => promise(w, {...base, give: [{kind: "gold", amount: 1}]}), "bad kind"), "a bad kind throws");
check(throwsWith(() => promise(w, {...base, give: [coin(0)]}), "above 0"), "an amount of 0 throws");
check(throwsWith(() => promise(w, {...base, give: [{kind: "goods", amount: 5}]}), "need a good"), "goods name a good");
check(throwsWith(() => promise(w, {...base, give: [{kind: "work", amount: 5}]}), "needs a task"), "work names a task");
check(throwsWith(() => promise(w, {...base, source: ""}), "names its source"), "a promise names its source");
check(throwsWith(() => promise(w, {...base, due: NaN}), "must be a day"), "a due day is a number");
check(JSON.stringify(entryOf({kind: "work", task: "build house 4", amount: 7200})) === JSON.stringify({kind: "work", good: null, task: "build house 4", unit: "s", amount: 7200, quoted: 7200, done: 0}), "work is in game seconds on a task unless it names a unit");
check(entryOf({kind: "work", task: "build house 4", unit: "builder-day", amount: 8}).unit === "builder-day" && entryOf(coin(3)).unit === "coin" && entryOf({kind: "goods", good: "grain", amount: 1}).unit === "centi", "an entry names its unit (coin, centi-units, seconds, or the task's own measure)");

const id = promise(w, {...base, give: [{kind: "goods", good: "grain", amount: 300}, coin(4)], ask: [coin(9)], witnesses: [7], where: 1});
const c = bookOf(w).open.get(id);
check(c.state === "open" && c.give.length === 2 && c.witnesses[0] === 7 && c.made === w.day, "a barter bundle is made open, with its witnesses");
payEntry(w, c, 0, 100, ["x"]);
check(c.state === "open" && c.give[0].done === 100, "a partial payment leaves it open");
check(throwsWith(() => payEntry(w, c, 0, 201, ["x"]), "more than is owed"), "paying more than is owed throws");
payEntry(w, c, 0, 200, ["x"]); payEntry(w, c, 1, 4, ["y"]);
check(c.state === "done" && c.closed === w.day && bookOf(w).counts.done === 1, "every entry paid: done");
check(throwsWith(() => breakIt(w, c, "late"), "already done"), "a closed commitment cannot close again");
const a = promise(w, base), b = promise(w, {...base, debtor: 3, creditor: 1});
check(throwsWith(() => breakIt(w, bookOf(w).open.get(a), ""), "needs a reason"), "a break needs a reason");
breakIt(w, bookOf(w).open.get(a), "lapsed"); releaseIt(w, bookOf(w).open.get(b), "forgiven");
check(bookOf(w).counts.broken === 1 && bookOf(w).counts.released === 1, "break and release are counted");
const d = promise(w, {...base, debtor: 5, creditor: 6}), e = promise(w, {...base, debtor: 6, creditor: 5});
check(closeFor(w, 5) === 2 && bookOf(w).open.size === 0, "a death closes what the dead owe and are owed");
check([c.state, bookOf(w).closed.find(x => x.id === d).reason, bookOf(w).closed.find(x => x.id === e).reason].join() === "done,debtor died,creditor died", "the reasons: debtor died, creditor died");
const tok = {}; promise(w, {...base, token: tok});
check(forToken(w, tok).state === "open", "a promise is found again by the sim's own object");

// ---- settle (hire contracts and terms end through it)
{
  const w2 = v9.create("t-settle").world; startLedger(w2); startBook(w2, {keepClosed: true});
  const work = n => ({kind: "work", task: "build house 4", amount: n});
  const hired = {}, a1 = promise(w2, {debtor: 1, creditor: 2, give: [work(7200)], ask: [coin(100)], due: 9, source: "hire", token: hired});
  settle(w2, hired, "done", "the work is done", [140]);
  const c1 = forToken(w2, hired);
  check(c1.state === "done" && c1.give[0].done === 7200 && c1.ask[0].done === 140 && c1.ask[0].amount === 140 && c1.ask[0].quoted === 100 && c1.askState === "done", "settle done pays what is owed, raises the ask to what was received and keeps the quote (100 quoted, 140 received); both sides done");
  settle(w2, hired, "broken", "late"); check(c1.state === "done", "settling a closed promise leaves it alone (a death closed it first)");
  const t1 = {}; promise(w2, {debtor: 1, creditor: 2, give: [work(10)], due: 9, source: "term", token: t1}); settle(w2, t1, "broken", "left the trade");
  check(forToken(w2, t1).state === "broken" && forToken(w2, t1).reason === "left the trade" && forToken(w2, t1).askState === "released", "settle broken closes with its reason; the creditor's side falls away");
  const t3 = {}; promise(w2, {debtor: 1, creditor: 2, give: [work(10)], ask: [coin(50)], due: 9, source: "hire", token: t3}); settle(w2, t3, "released", "the household ran out of coin", [20], "broken");
  const c3 = forToken(w2, t3);
  check(c3.state === "released" && c3.askState === "broken" && c3.ask[0].done === 20 && c3.ask[0].quoted === 50 && bookOf(w2).counts.askBroken === 1 && bookOf(w2).bySource.get("hire").askBroken === 1, "the creditor's side can break on its own: the worker's work is released, the household did not pay (20 of 50 quoted), counted as askBroken");
  const t4 = {}; promise(w2, {debtor: 1, creditor: 2, give: [work(10)], due: 9, source: "term", token: t4});
  check(throwsWith(() => settle(w2, t4, "done", "x", [], "broken"), "both sides") && throwsWith(() => settle(w2, t4, "broken", "x", [], "fine"), "bad ask outcome"), "done is done on both sides; a bad ask outcome throws");
  check(askStateOf("done") === "done" && askStateOf("broken") === "released" && askStateOf("released", "broken") === "broken", "askStateOf: kept with the give, else released, unless the sim says broken");
  const t2 = {}; promise(w2, {debtor: 1, creditor: 2, give: [work(10)], due: 9, source: "term", token: t2});
  check(throwsWith(() => settle(w2, t2, "fine", "x"), "bad outcome"), "an unknown outcome throws");
  check(throwsWith(() => settle(w2, t2, "released", ""), "needs a reason"), "a release needs a reason");
  check(throwsWith(() => settle(w2, {}, "done", "x"), "no commitment for"), "a token the book never saw throws");
  check(JSON.stringify(owedOf([{amount: 5, done: 5}, {amount: 4, done: 1}])) === "[[1,3]]", "owedOf lists what is still owed");
}

// ---- C2 and C3 on real runs
const SWITCH_SETS = ["", "adopt=1,feed=1,own=1,shop=1,order=1,diy=1,meals=1", "adopt=1,feed=1,own=1,shop=1,order=1,diy=1,meals=1,help=1,hire=1"];
const {applySwitches} = await import("../src/game/frontier/v9/data.js");
const SOURCES_SEEN = [];
for (const spec of SWITCH_SETS) {
  ID.v9.feed.on = ID.v9.ownFirst = ID.v9.adoptMonthly = ID.v9.diy = ID.v9.shop = ID.v9.order = ID.v9.meals.on = 0;
  applySwitches(spec);
  let made = 0, openIous = 0, wrong = 0, differ = 0;
  const sources = new Set();
  for (let s = 0; s < SEEDS; s++) {
    const seed = "t-commit" + s;
    ID.v9.ledger.on = 0; const off = v9.create(seed); off.step(YEARS * 12);
    ID.v9.ledger.on = 1; const on = v9.create(seed), world = on.world;
    on.step(YEARS * 12);
    if (off.hash() !== on.hash()) differ++;
    const book = bookOf(world);
    made += book.made; for (const k of book.bySource.keys()) sources.add(k);
    check(book.made === book.open.size + book.counts.done + book.counts.broken + book.counts.released, "[" + (spec || "v9 defaults") + "] " + seed + ": made = open + done + broken + released (" + book.made + ")");
    for (const n of world.npcs) {
      if (!n.alive) continue;
      for (const iou of n.iou) { const cm = forToken(world, iou); const lenderAlive = world.npcs[iou.to].alive; if (!cm || (cm.state === "open") !== lenderAlive) wrong++; else if (cm.state === "open") openIous++; }
      if (n.term) { const cm = forToken(world, n.term); const masterAlive = world.npcs[n.term.master].alive; if (!cm || (cm.state === "open") !== masterAlive) wrong++; }
      if (n.tOrder) { const cm = forToken(world, n.tOrder); const smithAlive = world.npcs[n.tOrder.smith].alive; if (!cm || (cm.state === "open") !== smithAlive) wrong++; }
    }
    for (const t of world.towns) for (const k of Object.values(t.hire?.contracts ?? {})) { const cm = forToken(world, k); const ok = world.npcs[k.worker].alive && world.npcs[k.head].alive; if (!cm || (cm.state === "open") !== ok) wrong++; }
    for (const cm of book.open.values()) if (!world.npcs[cm.debtor].alive || !world.npcs[cm.creditor].alive) wrong++;
  }
  const label = "[" + (spec || "v9 defaults") + "] " + SEEDS + " seeds x " + YEARS + " years: ";
  SOURCES_SEEN.push(...sources);
  check(made > 0 && sources.has("credit"), label + "the sim made commitments (" + made + " in all; sources " + [...sources].join(", ") + ")");
  check(wrong === 0, label + "every live IOU and tool order is an open commitment, and none is open for one the sim closed or for a dead person (" + wrong + " wrong, " + openIous + " IOUs open at the end)");
  check(differ === 0, label + "the world is the same with the book off and on (" + differ + " seeds differ)");
}
for (const s of ["credit", "tool_order", "term", "hire"]) check(SOURCES_SEEN.includes(s), "some run made commitments from the source " + s);
console.log(failed ? failed + " FAILED" : "all commitment checks passed");
process.exit(failed ? 1 : 0);
