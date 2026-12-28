// Field Guide v2 (src/game/guide/): every item, creature, vehicle, place and shop has an entry; every entry has a "Get it" line or says "creative only"; search finds common names.
// Run: node tests/guide.mjs     Exit code 1 when a check fails.
import "../src/game/summon/register.js";
import "../src/game/universe/index.js";
import {items} from "../src/game/items.js";
import {ENTRIES} from "../src/game/summon/entries.js";
import {guide, TABS} from "../src/game/guide/entries.js";
import {rankTargets} from "../src/game/warp/rank.js";
import {readFileSync} from "node:fs";
import * as marks from "../src/game/guide/marks.js";
import * as virtual from "../src/game/guide/virtual.js";
import * as entries from "../src/game/guide/entries.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; if (!ok || process.env.VERBOSE) console.log(ok ? "ok  " : "FAIL", name, info); };

const t0 = performance.now();
const g = guide();
console.log(`built ${g.entries.length} entries in ${Math.round(performance.now() - t0)} ms`);

for (const it of items) if (it) check(`item ${it.key} has an entry`, g.byId.has(`item:${it.key}`));
for (const e of ENTRIES) check(`${e.category} ${e.id} has an entry`, g.byId.has(e.category === "creature" ? `creature:${e.kind}` : `vehicle:${e.id}`));
for (const e of g.entries) {
  check(`${e.id}: has a name and a tab`, !!e.name && TABS.some(t => t.id === e.tab));
  check(`${e.id}: Get it is not empty`, e.get.length > 0);
  check(`${e.id}: creativeOnly says so`, !e.creativeOnly || e.get.some(c => c.kind === "creative" || c.kind === "egg"));
  for (const c of [...e.used, ...e.get]) for (const p of c.pics) if (p.to) check(`${e.id}: link ${p.to} exists`, g.byId.has(p.to));
}
const count = tab => g.byTab[tab].length;
console.log(Object.fromEntries(TABS.map(t => [t.id, count(t.id)])), "creative only:", g.entries.filter(e => e.creativeOnly).length);

const search = (tab, q) => rankTargets(g.byTab[tab].map(e => ({id: e.id, label: e.name, tags: e.tags, group: e.group, blurb: e.desc})), q).map(t => t.id);
check("search: money finds the brass coin", search("items", "money").includes("item:gnome_coin"));
check("search: bread finds the trail loaf", search("items", "bread").includes("item:trail_loaf"));
check("search: bucket finds the pail", search("items", "bucket").includes("item:pail"));
check("search: wolf finds the wolf first", search("creatures", "wolf")[0] === "creature:wolf");
check("search: penguin finds the waddler", search("creatures", "penguin").includes("creature:waddler"));
check("search: tank finds the tank", search("vehicles", "tank")[0] === "vehicle:tank");
check("search: bakery finds the bakery", search("shops", "bakery")[0] === "shop:bakery");
check("usage graph: stick is used in recipes", g.byId.get("item:stick").used.some(c => c.kind === "recipe"));
check("usage graph: torch has a way to get it", g.byId.get("item:torch").get.some(c => c.kind === "recipe" || c.kind === "shop"));

/* docstring examples of the pure functions, run for real */
const scope = {...marks, ...virtual, ...entries};
for (const file of ["marks.js", "virtual.js", "entries.js"]) {
  const source = readFileSync(new URL(`../src/game/guide/${file}`, import.meta.url), "utf8");
  for (const [, expr, expected] of source.matchAll(/@example (.+?) \/\/ (\S[^\n]*?)(?:\s{2,}\(.*)?$/gm)) {
    let want; try { want = JSON.parse(expected.replace(/;$/, "")); } catch { continue; }
    const got = new Function(...Object.keys(scope), `return (${expr});`)(...Object.values(scope));
    check(`${file} example ${expr.slice(0, 60)}`, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  }
}
const m = new marks.Marks([["creature:wolf", 1]]);
check("marks: add gives true once", m.add("creature:wolf", 2) && !m.add("creature:wolf", 2) && m.get("creature:wolf") === 3 && JSON.stringify(new marks.Marks(m.toJSON()).toJSON()) === JSON.stringify(m.toJSON()));

console.log(failed ? `${failed} FAILED` : "all ok");
process.exit(failed ? 1 : 0);
