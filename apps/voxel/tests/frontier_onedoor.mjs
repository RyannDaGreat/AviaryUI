// room7 ONEDOOR: a person's goods (n.hold) change in ONE place, v9/hold.js (giveGoods / takeGoods / initHold). This is a source scan: it fails if any other file in
// v9/ writes `.hold` (element write, +=, -=, ++, --, delete, whole-list assignment, fill/splice/push ..., Object.assign onto it). Comments are ignored.
// Save/load needs no allowance: a saved world is restored by JSON, which writes no `.hold` in source. If a file ever must write it, add it to ALLOWED with the reason.
// Run: node tests/frontier_onedoor.mjs
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const V9 = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/game/frontier/v9");
const ALLOWED = ["hold.js"]; // the door itself
const OP = String.raw`(\+\+|--|\s*([-+*/|&^]|\*\*|\?\?|\|\|)?=(?!=))`;
const WRITES = [
  new RegExp(String.raw`\.hold\[[^\]]*\]${OP}`), new RegExp(String.raw`(\+\+|--)\s*[\w.$\]\[]*\.hold\[`), /delete\s+[\w.$]*\.hold\b/, /\.hold\s*=(?!=)/,
  /\.hold\.(fill|splice|push|pop|set|copyWithin|sort|reverse|shift|unshift)\(/, /Object\.assign\([^)]*\.hold\b/,
];

let failed = 0;
const check = (ok, label) => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", label); };

/** Pure function. Source text without block comments and without // comments to the end of the line. @example stripComments("a; // b.hold[0] = 1") // "a; " */
const stripComments = src => src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, "")).replace(/\/\/.*$/gm, "");
/** Pure function. Line numbers (1-based) of the goods writes in source text. @example writeLines("n.hold[g] += q;") // [1] */
const writeLines = src => stripComments(src).split("\n").flatMap((line, i) => (WRITES.some(re => re.test(line)) ? [i + 1] : []));

check(writeLines("n.hold[g] += q;").length === 1 && writeLines("n.hold[g]--;").length === 1 && writeLines("delete n.hold;").length === 1 && writeLines("n.hold = [];").length === 1, "the scan sees +=, --, delete and whole-list writes");
check(writeLines("const a = n.hold[g] === 3; // n.hold[g] = 0").length === 0 && writeLines("/* n.hold[g] -= 1 */").length === 0, "the scan ignores reads and comments");

const files = fs.readdirSync(V9).filter(f => f.endsWith(".js"));
const offenders = files.filter(f => !ALLOWED.includes(f)).flatMap(f => writeLines(fs.readFileSync(path.join(V9, f), "utf8")).map(l => f + ":" + l));
check(offenders.length === 0, "no file in v9/ writes .hold outside " + ALLOWED.join(", ") + (offenders.length ? ": " + offenders.join(" ") : " (" + files.length + " files scanned)"));

const {giveGoods, takeGoods, initHold} = await import("../src/game/frontier/v9/hold.js"); // after the scan, so on a tree with no door the scan result still prints
const n = {};
initHold(n, 3);
check(JSON.stringify(n.hold) === "[0,0,0]", "initHold: [0, 0, 0]");
giveGoods({}, {}, n, 1, 250, "harvest");
takeGoods({}, {}, n, 1, 100, "eat");
check(n.hold[1] === 150, "giveGoods then takeGoods: 250 - 100 = 150");
let threw = false;
try { takeGoods({}, {}, n, 1, 151, "eat"); } catch (e) { threw = true; }
check(threw && n.hold[1] === 150, "takeGoods throws on a negative hold and leaves the hold alone");
takeGoods({}, {}, n, 1, 151, "pack"); // a kind whose old write could go negative keeps that
check(Math.abs(n.hold[1] + 1) < 1e-9, "a MAY_GO_NEGATIVE kind still goes negative (old behaviour kept)");

console.log(failed ? failed + " FAILED" : "all ONEDOOR checks passed");
process.exit(failed ? 1 : 0);
