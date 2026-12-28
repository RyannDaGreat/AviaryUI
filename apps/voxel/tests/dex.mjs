// Buddy Dex checks that need no browser (game/buddies/dex.js): the kind list, the three states, the completion count, the save upgrade,
// and that every kind of the real table has a page (element, rarity, catch rate).
// Usage: node apps/voxel/tests/dex.mjs   (exit code 1 when a check fails)
import {KINDS} from "../src/game/mobs.js";
import {dexKinds, stateOf, progress, noteCaught, dexFromRecords, dexFacts} from "../src/game/buddies/dex.js";
import {ELEMENTS} from "../src/game/bestiary/schema.js";

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const entries = dexKinds(KINDS);
check("trainers and dummies are not in the book", entries.every(e => !KINDS[e.kind].trainer && !KINDS[e.kind].dummy) && entries.length < Object.keys(KINDS).length);
check("every other kind is", entries.length === Object.values(KINDS).filter(d => !d.trainer && !d.dummy && d.guide !== false).length, `${entries.length} kinds`);
check("a hidden kind stays out", same(dexKinds({a: {name: "A"}, b: {name: "B", guide: false}}), [{kind: "a", name: "A"}]));

check("states: caught beats seen beats unknown", stateOf({a: {n: 1, best: 1}}, new Set(["a"]), "a") === "caught" && stateOf({}, new Set(["a"]), "a") === "seen" && stateOf({}, new Set(), "a") === "unknown");
check("progress counts caught and met", same(progress([{kind: "a"}, {kind: "b"}, {kind: "c"}, {kind: "d"}], {a: {n: 1, best: 1}}, new Set(["b"])), {total: 4, caught: 1, seen: 2, pct: 25}));
check("progress of an empty book is 0%", progress([], {}, new Set()).pct === 0);

const once = noteCaught({}, "frog", 2), twice = noteCaught(once, "frog", 1);
check("a second catch adds one and keeps the best level", twice.frog.n === 2 && twice.frog.best === 2 && once.frog.n === 1, JSON.stringify(twice));
check("an old save gets one entry per kind with its best level", same(dexFromRecords({1: {kind: "frog", level: 3}, 2: {kind: "frog", level: 5}, 3: {kind: "owl", level: 1}}), {frog: {n: 1, best: 5}, owl: {n: 1, best: 1}}));
check("a dex that exists is kept", same(dexFromRecords({1: {kind: "frog", level: 3}}, {frog: {n: 4, best: 6}}), {frog: {n: 4, best: 6}}));

const bad = entries.filter(e => { const f = dexFacts(e.kind, KINDS[e.kind]); return !ELEMENTS.includes(f.element) || !(f.rarity >= 1 && f.rarity <= 5) || !(f.catchPct >= 0 && f.catchPct <= 100); });
check("every kind has a page: element, rarity and catch rate", bad.length === 0, bad.map(b => b.kind).join(" "));

process.exit(failed ? 1 : 0);
