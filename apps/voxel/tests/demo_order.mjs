// The start screen lists the demos with The Frontier second and The Frontier: Varied Land third; the first demo stays first.
// Run: node tests/demo_order.mjs     Exit code 1 on a failure.
import {DEMOS} from "../src/game/demos.js";
import {secondAndThird, menuRows} from "../src/game/demomenu.js";
import {DEMO_GROUPS} from "../src/game/demos.js";

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };
const ids = secondAndThird(DEMOS).map(d => d.id);
check(ids[0] === DEMOS[0].id, `the first demo stays first (${ids[0]})`);
check(ids[1] === "frontier" && ids[2] === "frontier-land", `second and third are the Frontier demos (${ids.slice(1, 3)})`);
check(ids.length === DEMOS.length && new Set(ids).size === DEMOS.length, "every demo once");
// the top-bar Demos menu: after Warp, Play online, the order switch and the Featured label, the first demo is followed by the two Frontier demos, in the featured part and in the full list
const rows = menuRows(DEMO_GROUPS, "date", []), demoRows = rows.filter(r => !r.disabled && !["places", "online", "demo-order"].includes(r.value)).map(r => r.value);
check(demoRows[1] === "frontier" && demoRows[2] === "frontier-land", `Demos menu, featured part: second and third (${demoRows.slice(0, 4)})`);
const secondList = rows.slice(rows.findLastIndex(r => r.kind === "featured") + 1).map(r => r.value);
check(secondList[1] === "frontier" && secondList[2] === "frontier-land", `Demos menu, full list: second and third (${secondList.slice(0, 4)})`);
console.log(failed ? `${failed} failed` : "demo order: ok");
process.exit(failed ? 1 : 0);
