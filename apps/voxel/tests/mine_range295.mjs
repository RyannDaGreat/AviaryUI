// Track height range (minetrack295): a mine on a mountain at ground 278 put its rail floor at y 265, above planProfile's old built-in ceiling of 250, and world
// generation threw "no legal track profile" (seed lagoon, vault cell -21,-27; seed harbor, vault cell -15,15). The ceiling had no technical reason and is gone:
// the default range is now the engine's (MIN_Y .. MAX_Y - 1).
//   1. planProfile: a fixed start above 250, below 1, and random profiles (the new default gives exactly the old answer wherever the old ceiling did not bind)
//   2. worlds: plans of every natural kind over sample boxes (round the two throwing sites and the middle of two other worlds) must not throw, and every plan that
//      did not throw before the change must be identical (hashes of the plan and of the mine's rail heights, recorded from master before the fix in data/mine_range295_baseline.json)
// Run: node tests/mine_range295.mjs   (exit code 1 on a failure)
//      RECORD=1 node tests/mine_range295.mjs > /dev/null  rewrites the baseline from the CURRENT code (only ever on code that still has the old ceiling)
import {createHash} from "node:crypto";
import {readFileSync, writeFileSync} from "node:fs";
import {planProfile} from "../src/game/rails/route.js";
import {NATURAL, planAt, cellsAround} from "../src/game/structures.js";
import {createTerrain} from "../src/game/terrain.js";
import {ERA_PADS} from "../src/game/world/era.js"; // pinned: the baseline holds the plans of the era 10 land (a newer era moves mountains, so plans move)
import {routesOf, floorOf} from "../src/game/structures/finds/vaults/mine.js";

let failures = 0;
const check = (ok, what, info = "") => { if (!ok) failures++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${info ? `  ${info}` : ""}`); };

/** The old built-in range, for comparison only. */
const OLD_RANGE = [1, 250];
const straight = n => Array.from({length: n}, (_, i) => [i, 0]);

// ---------- 1. planProfile ----------
if (!process.env.RECORD) {
  const high = planProfile(straight(36), {target: Array(36).fill(265), fixed: new Map([[0, 265]])});
  check(high.every(h => h === 265), "a flat line fixed at y 265 (above the old ceiling) is routed", high.slice(0, 3).join());
  const deep = planProfile(straight(36), {target: Array(36).fill(-40), fixed: new Map([[0, -40]])});
  check(deep.every(h => h === -40), "a flat line fixed at y -40 (below the old floor) is routed", deep.slice(0, 3).join());
  let threw = "";
  try { planProfile(straight(3), {target: [0, 5, 10], fixed: new Map([[0, 0], [2, 10]])}); } catch (e) { threw = e.message; }
  check(/no legal track profile/.test(threw), "truly illegal input (ends 10 apart over 3 cells) still throws", threw);

  let seed = 12345;
  const rand = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const SAFE_LOW = 40, SAFE_SPREAD = 150, CASES = 1500;
  let same = 0, differ = [];
  for (let c = 0; c < CASES; c++) {
    const n = 4 + rand(40), path = [[0, 0]];
    for (let i = 1; i < n; i++) { const [x, z] = path[i - 1], d = rand(3) === 0 && i > 1 ? [[0, 1], [1, 0]][rand(2)] : [1, 0]; path.push([x + d[0], z + d[1]]); }
    let h = SAFE_LOW + rand(SAFE_SPREAD);
    const target = path.map(() => h = Math.min(SAFE_LOW + SAFE_SPREAD, Math.max(SAFE_LOW, h + rand(5) - 2)));
    const o = {target, fixed: new Map([[0, target[0]]]), flat: new Set([0, n - 1, ...(rand(2) ? [rand(n)] : [])])};
    const run = range => { try { return planProfile(path, {...o, range}).join(); } catch (e) { return "throw"; } };
    const a = run(undefined), b = run(OLD_RANGE);
    a === b ? same++ : differ.push(c);
  }
  check(differ.length === 0, `${CASES} random profiles in the safe band: the new default equals the old range`, `same ${same}${differ.length ? `, differ at ${differ.slice(0, 5)}` : ""}`);
}

// ---------- 2. worlds ----------
/** [seed, [x0, z0, x1, z1]] boxes of world coordinates: round the lagoon and harbor throwing sites, and the middle of two worlds that never threw. */
const SAMPLES = [["lagoon", [-3300, -4200, -2400, -3400]], ["harbor", [-2500, 1900, -1600, 2700]], ["penguin", [-1500, -1500, 1500, 1500]], ["tide", [-1500, -1500, 1500, 1500]]];
const BASELINE = new URL("./data/mine_range295_baseline.json", import.meta.url), sha = s => createHash("sha1").update(s).digest("hex").slice(0, 16);

/** Query (the planners are memoized per generator). The hash of a plan: its fields, and for a mine the heights of all its routes. */
function hashOf(p) {
  const parts = [p.rect, p.type, p.name, p.centre, p.spec, p.parts.map(q => q.rect)];
  if (p.type === "mine") {
    const {x, z, L, seed} = p.spec, r = routesOf(x, z, seed & 3, floorOf(L) + 1);
    parts.push([r.main, r.loop, ...r.drifts].map(t => t.heights));
  }
  return sha(JSON.stringify(parts));
}

const recorded = {}, throws = [], now = {};
for (const [seed, box] of SAMPLES) {
  const gen = createTerrain(seed, ERA_PADS);
  for (const kind of NATURAL) for (const [ix, iz] of cellsAround(kind, box)) {
    const key = `${seed}/${kind.name}@${ix},${iz}`;
    try { const p = planAt(gen, kind.name, ix, iz); now[key] = p ? hashOf(p) : null; }
    catch (e) { throws.push(`${key}: ${e.message}`); recorded[key] = "throw"; now[key] = "throw"; }
  }
}
if (process.env.RECORD) {
  writeFileSync(BASELINE, JSON.stringify(now));
  console.log(`recorded ${Object.keys(now).length} cells, ${throws.length} throwing`);
} else {
  const base = JSON.parse(readFileSync(BASELINE, "utf8")), keys = Object.keys(base), wasThrow = keys.filter(k => base[k] === "throw"), kept = keys.filter(k => base[k] !== "throw");
  check(throws.length === 0, `${keys.length} cells of ${SAMPLES.length} worlds: no planner throws (before the fix ${wasThrow.length} did)`, throws.slice(0, 3).join("; "));
  check(wasThrow.length > 0, "the baseline contains the throwing cells (it was recorded before the fix)", String(wasThrow.length));
  const changed = kept.filter(k => now[k] !== base[k]);
  check(changed.length === 0, `${kept.length} cells that did not throw before: identical plans`, changed.slice(0, 5).join("; "));
  check(Object.keys(now).length === keys.length, "the sample covers the same cells as the baseline", `${Object.keys(now).length} vs ${keys.length}`);
}
process.exit(failures ? 1 : 0);
