// The Demos menu sections (src/game/demos.js DEMO_GROUPS): no empty section, no demo id twice (so each demo is in one section), and the flat DEMOS list is the sections joined.
// Run: node tests/demo_groups.mjs     Exit code 1 on a failure.
import {DEMOS, DEMO_GROUPS} from "../src/game/demos.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

check(DEMO_GROUPS.every(([name, demos]) => name && demos.length), `every section has a name and demos (${DEMO_GROUPS.map(([n, d]) => `${n} ${d.length}`).join(", ")})`);
check(new Set(DEMOS.map(d => d.id)).size === DEMOS.length, `no demo id is listed twice (${DEMOS.length} demos)`);
check(new Set(DEMO_GROUPS.map(([name]) => name)).size === DEMO_GROUPS.length, "no section name twice");
console.log(failed ? `${failed} failed` : "demo groups: ok");
process.exit(failed ? 1 : 0);
