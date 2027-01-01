// econ9 GS1 (gossip.js, switch gossipDefault; not approved by the owner): trustIn and heardAmount are pure; then in a far world a default is told along ties: the lender tells a friend (tie .5), who tells his friend
// (tie .4); a stranger with no tie hears nothing; a hearer's belief that the household repays (tabrule.js askTab) falls by what he heard, and does not change with the switch off.
import {iterations} from "../src/game/frontier/index.js";
import {ID} from "../src/game/frontier/v9/data.js";
import {trustIn, heardAmount, spreadDefault} from "../src/game/frontier/v9/gossip.js";
import {askTab, tabAsk} from "../src/game/frontier/v9/tabrule.js";
import {settleCredit} from "../src/game/frontier/v9/credit.js";
import {tellAlong} from "../src/game/frontier/v9/gossip.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
check(trustIn(0.5, false, 0.3) === 0.5 && trustIn(0.1, true, 0.3) === 0.3 && trustIn(-0.4, false, 0.3) === 0, "trustIn: the tie, the kin floor, never below 0");
check(heardAmount(1, 0.5) === 0.5 && Math.abs(heardAmount(0.5, 0.4) - 0.2) < 1e-12, "heardAmount: told times trust");

const FRIEND_TIE = 0.5, FRIEND_OF_FRIEND_TIE = 0.4;
ID.v9.tabCredit = 1;
const sim = iterations.v9.create("t-gs"), w = sim.world, people = w.living.filter(p => p.town === 0 && p.alive).slice(0, 6), [lender, friend, far, stranger, debtor] = people;
for (const p of people) { p.ties = {}; p.mother = p.father = p.spouse = -1; p.head = -1; p.cr = {}; p.told = undefined; }
friend.ties[lender.id] = FRIEND_TIE; lender.ties[friend.id] = FRIEND_TIE; far.ties[friend.id] = FRIEND_OF_FRIEND_TIE; friend.ties[far.id] = FRIEND_OF_FRIEND_TIE;
const before = askTab(friend, debtor, 0, 1000, 0).p;
ID.v9.gossipDefault = 0;
check(askTab(friend, debtor, 0, 1000, 0).p === before, "off: nobody has heard anything, p is unchanged");
ID.v9.gossipDefault = 1;
const out = spreadDefault(w, lender, debtor);
check(out.heard === 2 && Math.abs(out.weight - (FRIEND_TIE + FRIEND_TIE * FRIEND_OF_FRIEND_TIE)) < 1e-9, "the lender tells the friend, the friend tells his friend: 2 hear, weight .5 + .2");
check(Math.abs(friend.told[debtor.id].broken - 0.5) < 1e-9 && Math.abs(far.told[debtor.id].broken - 0.2) < 1e-9 && !stranger.told, "the friend heard .5, his friend .2, the stranger nothing");
check(askTab(friend, debtor, 0, 1000, 0).p < before && askTab(far, debtor, 0, 1000, 0).p < before && askTab(stranger, debtor, 0, 1000, 0).p === before, "hearers believe less that the household repays; the stranger's belief is unchanged");
check(askTab(friend, debtor, 0, 1000, 0).p < askTab(far, debtor, 0, 1000, 0).p, "the one who heard more believes less");
const ev = w.events.filter(e => e.kind === "default_told");
check(ev.length === 1 && ev[0].data.heard === 2, "one event \"default_told\" names the lender, the debtor and how many heard");
// tab_ask with `pending` (market11: the player's unbooked purchases at an open stall count as what he owes): a stranger is asked for 1000 centi, then again with 1500 pending
ID.v9.tabs = 1; ID.v9.gossipDefault = 0;
const ask = pending => tabAsk(w, {kind: "tab_ask", town: 0, debtor: -1, creditor: stranger.id, centi: 1000, floorCenti: 0, ...(pending === undefined ? {} : {pending})}).ok;
check(ask() && ask(0) && !ask(1500), "tab_ask: a stranger gets 1000 centi on the tab, and is refused once 1500 centi of unbooked purchases are pending");
// GS2 (b) gossipAge: an unpaid IOU ages 1/creditDays a month, the lender and his friend believe less each month, and at 24 months he writes it off (broken 1, aged back to 0). (c) gossipOwes: tellAlong "owes" and its retraction.
ID.v9.gossipDefault = 1; ID.v9.gossipAge = 1; ID.v9.credit.on = 1; friend.told = undefined; lender.cr = {};
const MONTHS = ID.v9.credit.creditDays, IOU_COIN = 5;
debtor.coin = 0; debtor.iou = [{to: lender.id, coin: IOU_COIN, day: w.day, by: w.day + MONTHS, what: "grain"}]; w.credit.out[lender.id] = IOU_COIN;
settleCredit(w, w.towns[0], [debtor]);
check(Math.abs(lender.cr[debtor.id].aged - 1 / MONTHS) < 1e-12 && Math.abs(friend.told[debtor.id].broken - FRIEND_TIE / MONTHS) < 1e-12, "gossipAge: after one month the lender's suspicion is 1/24 and his friend heard half of that");
const pAged = askTab(lender, debtor, 0, 1000, 0).p;
check(pAged < askTab(stranger, debtor, 0, 1000, 0).p, "gossipAge: the lender already believes less than a stranger does, with no due day passed");
for (let m = 1; m < MONTHS; m++) settleCredit(w, w.towns[0], [debtor]);
check(debtor.iou.length === 0 && lender.cr[debtor.id].broken === 1 && lender.cr[debtor.id].aged < 1e-9 && w.events.some(e => e.kind === "iou_default"), "gossipAge: at 24 months the lender writes it off himself (broken 1, aged back to 0, event iou_default)");
ID.v9.gossipOwes = 1; friend.told = undefined;
tellAlong(w, lender, debtor, 10, "owes");
check(Math.abs(friend.told[debtor.id].owes - 10 * FRIEND_TIE) < 1e-9, "gossipOwes: the friend heard 5 of the 10 coin out");
tellAlong(w, lender, debtor, -10, "owes");
check(friend.told[debtor.id].owes === 0, "gossipOwes: repaid, the word is taken back (never below 0)");
console.log(failed ? "FAILED " + failed : "all ok");
process.exit(failed ? 1 : 0);
