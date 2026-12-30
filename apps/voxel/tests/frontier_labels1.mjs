// Frontier town labels: a label hides behind opaque blocks and does not print over a nearer one. No browser.
// Run: node tests/frontier_labels1.mjs     Exit code 1 when a check fails.
import {lineBlocked, rectsOverlap} from "../src/game/frontier/world/labels.js";
import {ID} from "../src/game/blocks.js";

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

const wallAt5 = (x, y, z) => x === 5 ? ID.stone : 0;
check("a wall between eye and label blocks the line", lineBlocked(wallAt5, [0.5, 1, 0.5], [10.5, 1, 0.5]) === true);
check("open air does not", lineBlocked(() => 0, [0.5, 1, 0.5], [10.5, 1, 0.5]) === false);
check("the line passes over a low wall", lineBlocked((x, y) => x === 5 && y < 1 ? ID.stone : 0, [0.5, 3, 0.5], [10.5, 3, 0.5]) === false);
check("an unloaded cell ends the walk as clear", lineBlocked((x) => x >= 3 ? -1 : 0, [0.5, 1, 0.5], [10.5, 1, 0.5]) === false);
check("water does not hide a label", lineBlocked(() => ID.water_8, [0.5, 1, 0.5], [10.5, 1, 0.5]) === false);

const box = (left, top, right, bottom) => ({left, top, right, bottom});
check("overlapping rectangles", rectsOverlap(box(0, 0, 10, 10), box(5, 5, 15, 15)));
check("rectangles that only touch do not overlap", !rectsOverlap(box(0, 0, 10, 10), box(10, 0, 20, 10)));
check("separate rectangles", !rectsOverlap(box(0, 0, 10, 10), box(30, 30, 40, 40)));

if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("all checks passed");
