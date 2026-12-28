// The Demos menu lists demos by the date they were added, newest first (owner msg 295); the categories are an option. Checks:
//   1. every demo has a date row in demodates.js and no row names a demo that is gone;
//   2. the "date" menu is one flat list, newest first, with no section header and every demo once;
//   3. the "group" menu keeps every demo once under its own section, newest first inside each section;
//   4. a demo with no date sorts first.
// Run: node tests/demo_dates.mjs     Exit code 1 on a failure.
import {DEMOS, DEMO_GROUPS} from "../src/game/demos.js";
import {DEMO_ADDED} from "../src/game/demodates.js";
import {demoRows, newestFirst, dayLabel, ORDER_ROW} from "../src/game/demomenu.js";

let failed = 0;
const check = (ok, label, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label, info); };

const ids = new Set(DEMOS.map(d => d.id)), WHEN = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
const undated = DEMOS.filter(d => !DEMO_ADDED[d.id]).map(d => d.id), stale = Object.keys(DEMO_ADDED).filter(id => !ids.has(id));
check(undated.length === 0, "every demo has a date row (tests/demo_dates.mjs; add it to src/game/demodates.js)", undated.join(" "));
check(stale.length === 0, "no date row names a demo that is gone", stale.join(" "));
check(Object.values(DEMO_ADDED).every(w => WHEN.test(w) && !Number.isNaN(Date.parse(w.replace(" ", "T")))), "every date reads as YYYY-MM-DD HH:MM");

const isDemo = r => ids.has(r.value);
const flat = demoRows(DEMO_GROUPS, "date").filter(isDemo);
check(flat.length === DEMOS.length && new Set(flat.map(r => r.value)).size === DEMOS.length, `date menu: every demo once (${flat.length})`);
check(demoRows(DEMO_GROUPS, "date").every(r => !r.section), "date menu: no section headers");
check(flat.every((r, i) => i === 0 || DEMO_ADDED[flat[i - 1].value] >= DEMO_ADDED[r.value]), "date menu: newest first", `${flat[0].value} (${flat[0].day}) ... ${flat.at(-1).value} (${flat.at(-1).day})`);
check(flat.every(r => r.day === dayLabel(DEMO_ADDED[r.value])), "date menu: each row shows its day");

const grouped = demoRows(DEMO_GROUPS, "group"), want = new Map(DEMO_GROUPS.flatMap(([name, demos]) => demos.map(d => [d.id, name])));
check(grouped.filter(isDemo).every(r => r.section === want.get(r.value)) && grouped.filter(isDemo).length === DEMOS.length, "group menu: every demo once, in its own section");
check(DEMO_GROUPS.every(([name]) => { const rows = grouped.filter(r => r.section === name); return rows.every((r, i) => i === 0 || DEMO_ADDED[rows[i - 1].value] >= DEMO_ADDED[r.value]); }), "group menu: newest first inside each section");

for (const order of ["date", "group"]) {
  const lead = demoRows(DEMO_GROUPS, order).slice(0, 3).map(r => r.value);
  check(lead.join() === ["places", "online", ORDER_ROW].join(), `${order} menu: Warp, Play online and the order switch come first`);
}
check(demoRows(DEMO_GROUPS, "date")[2].label === "Group by category" && demoRows(DEMO_GROUPS, "group")[2].label === "Sort by date added", "the switch names the other order");
check(newestFirst([{id: "old"}, {id: "fresh"}], {old: "2026-12-01 10:00"})[0].id === "fresh", "a demo with no date sorts first");
check(dayLabel("2026-12-25 08:14") === "Dec 25" && dayLabel(undefined) === "", "dayLabel");

console.log(failed ? `${failed} failed` : "demo dates: ok");
process.exit(failed ? 1 : 0);
