// econ14 (theory19's GF1 information arm, not approved by the owner; far only): switch lrDealsOnly. A seller's long-run price belief n.lr (the floor of keepValue) learns from deals only when it is on, and not from his own unsold ask.
// Run: node apps/voxel/tests/frontier_lrdealsonly.mjs   (fails on the code before the switch: no learnFromUnsold export)
import {ID} from "../src/game/frontier/v9/data.js";
import {learnFromUnsold} from "../src/game/frontier/v9/economy.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const BELIEF = 10, UNSOLD_ASK = 0, LONG_RUN_RATE = 0.02, GOOD_ID = 0; // belief 10 coin; an unsold pile's ask has fallen to 0; the rate learnLongRun uses (economy.js)
const seller = () => ({lr: [BELIEF]});
check(ID.v9.lrDealsOnly === 0, "lrDealsOnly is off by default");
ID.v9.keepValue = 1; ID.v9.lrDealsOnly = 0;
let n = seller(); learnFromUnsold(n, GOOD_ID, UNSOLD_ASK);
check(Math.abs(n.lr[GOOD_ID] - BELIEF * (1 - LONG_RUN_RATE)) < 1e-9, "off: the belief follows the unsold ask (" + n.lr[GOOD_ID] + ")");
ID.v9.lrDealsOnly = 1; n = seller(); for (let step = 0; step < 100; step++) learnFromUnsold(n, GOOD_ID, UNSOLD_ASK);
check(n.lr[GOOD_ID] === BELIEF, "on: 100 unsold steps leave the belief where the deals put it (" + n.lr[GOOD_ID] + ")");
ID.v9.keepValue = 0; ID.v9.lrDealsOnly = 0; n = seller(); learnFromUnsold(n, GOOD_ID, UNSOLD_ASK);
check(n.lr[GOOD_ID] === BELIEF, "keepValue off: no learning from the unsold ask either way");
ID.v9.lrDealsOnly = 0;
if (failed) { console.log(failed, "FAILED"); process.exit(1); }
console.log("all ok");
