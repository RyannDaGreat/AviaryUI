// econ9: listHeld in a NEAR town (switches listHeld, packs, nearWork; not approved by the owner). A woodcutter whose body fells logs (near_work on) carries them to the house crate (pack_up from the ground, pack_down to the store):
// those logs never pass deposit(), so only listHeld can put them on the stall. Checks: the surplus beyond the household's year need is listed (ledger event list_held), the ledger stays clean, and a neighbour can buy a log.
// Run: node tests/frontier_econ9_near.mjs
import {iterations} from "../src/game/frontier/index.js";
import {ID, G, J, Q} from "../src/game/frontier/v9/data.js";
import {startLedger, ledgerOf, endOfDay} from "../src/game/frontier/v9/ledger.js";
import {reserveOf} from "../src/game/frontier/v9/heldlist.js";
import {ageOf} from "../src/game/frontier/v9/world.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const WOOD = G.wood, FELLED_LOGS = 60, WATCH_DAYS = 12;

ID.v9.ledger.on = 0; ID.v9.packs = 1; ID.v9.nearWork = 1; ID.v9.listHeld = 1;
const sim = iterations.v9.create("t-near-list"), w = sim.world, t = w.towns[0];
const [cutter, miner] = w.living.filter(p => p.town === t.id && p.alive && p.job >= 0 && ageOf(w, p) >= 16);
cutter.job = J.woodcutter; miner.job = J.miner;
t.stock[WOOD] += FELLED_LOGS * Q;
startLedger(w, {strict: true, keepEvents: true});
const cmd = c => sim.command(c);
cmd({kind: "near_work", person: cutter.id, on: true});
cmd({kind: "pack_up", person: cutter.id, good: "wood", qty: FELLED_LOGS, from: "ground"});
cmd({kind: "pack_down", person: cutter.id, good: "wood", qty: FELLED_LOGS, to: "store"});
const heldBefore = cutter.hold[WOOD], claimOf = () => t.claims[WOOD].find(c => c[0] === cutter.id)?.[1] ?? 0;
check(heldBefore >= FELLED_LOGS * Q && claimOf() === 0, "the felled logs lie in the woodcutter's house crate, nothing listed yet (held " + heldBefore / Q + " logs)");
sim.step(1);
const listed = ledgerOf(w).events.filter(e => e.kind === "list_held" && e.amount > 0);
check(listed.length > 0 && claimOf() > 0, "after a day the surplus is on the stall: listed " + claimOf() / Q + " logs, " + listed.length + " list_held events");
check(ledgerOf(w).mismatches.count === 0 && ledgerOf(w).violations.count === 0, "the ledger shows no mismatch and no violation after the listing day");
const coin0 = cutter.coin ?? null, minerWood0 = miner.hold[WOOD];
const woodMoves = () => ledgerOf(w).events.filter(e => e.qty === "g:wood" && e.from.startsWith("l" + t.id + ":" + cutter.id + "/")), kinds = () => [...new Set(woodMoves().map(e => e.kind + " " + e.from + " -> " + e.to))];
let sold = 0;
for (let d = 0; d < WATCH_DAYS && !sold; d++) { sim.step(1); sold = woodMoves().length; }
console.log("after " + WATCH_DAYS + " more days at most: wood on the stall " + claimOf() / Q + " logs, wood moves out of the cutter listing " + sold + ", kinds " + JSON.stringify(kinds()) + ", the miner's wood " + minerWood0 / Q + " -> " + miner.hold[WOOD] / Q + ", cutter coin " + coin0 + " -> " + cutter.coin);
check(ledgerOf(w).mismatches.count === 0 && ledgerOf(w).violations.count === 0 && endOfDay(w).length === 0, "the ledger is clean over the whole run");
check(sold > 0, "neighbours bought logs from the cutter listing (sales: " + woodMoves().filter(e => e.kind === "sale").length + "; the miner is p" + miner.id + ", the cutter p" + cutter.id + ")");
void reserveOf;
console.log(failed ? failed + " FAILED" : "all near listHeld checks passed");
process.exit(failed ? 1 : 0);
