// The flat Frontier must stay exactly as it is drawn: every block every painter puts for every town of every plan (the flat plans of plan.js and the varied land's plans of land/plan.js, each on the ground it
// is drawn on) is hashed, one hash per town, and compared with tests/frontier_paint_golden.json. `node tests/frontier_paint_golden.mjs --write` records new hashes (only when a change of the look is meant).
import {createHash} from "node:crypto";
import {readFileSync, writeFileSync} from "node:fs";
import {ID} from "../src/game/blocks.js";
import {makeGround, paintTown} from "../src/game/frontier/world/paint.js";
import {PLANS} from "../src/game/frontier/world/plan.js";
import {LAND_PLANS} from "../src/game/frontier/world/land/plan.js";
import {LAND_DATA} from "../src/game/frontier/world/land/data.js";
import {createLand} from "../src/game/frontier/world/land/land.js";

void ID;
const GOLDEN = new URL("./frontier_paint_golden.json", import.meta.url), WRITE = process.argv.includes("--write");

/**
 * Query. SHA-1 of everything paintTown puts for a town: the final block of every cell it wrote (later writes win, as in the world), and the sign texts.
 * @param {object} town @param {object} ground @returns {string} hex digest
 */
function hashOfTown(town, ground) {
  const cells = new Map(), signs = [];
  paintTown((x, y, z, id) => { cells.set(`${x},${y},${z}`, id); }, (x, y, z, lines) => signs.push(`${x},${y},${z}:${lines.join("|")}`), town, ground, () => true);
  const h = createHash("sha1");
  for (const k of [...cells.keys()].sort()) h.update(`${k}=${cells.get(k)};`);
  for (const s of signs.sort()) h.update(s + ";");
  return `${cells.size}:${h.digest("hex")}`;
}

const got = {};
for (const [sim, plan] of Object.entries(PLANS)) {
  const ground = makeGround(plan);
  for (const t of plan.towns) got[`flat:${sim}:${t.id}`] = hashOfTown(t, ground);
}
for (const [sim, plan] of Object.entries(LAND_PLANS)) {
  const land = createLand({rivers: LAND_DATA.rivers, towns: plan.towns, pads: true}), ground = makeGround(plan, land);
  for (const t of plan.towns) got[`land:${sim}:${t.id}`] = hashOfTown(t, ground);
}

if (WRITE) { writeFileSync(GOLDEN, JSON.stringify(got, null, 1) + "\n"); console.log("wrote", Object.keys(got).length, "town hashes"); process.exit(0); }
const want = JSON.parse(readFileSync(GOLDEN, "utf8"));
const wrong = Object.keys({...want, ...got}).filter(k => want[k] !== got[k]);
for (const k of wrong) console.log("FAIL", k, "painted blocks differ from the golden:", want[k], "->", got[k]);
console.log(wrong.length ? `${wrong.length} of ${Object.keys(got).length} towns changed` : `all ${Object.keys(got).length} towns paint the same blocks as the golden`);
process.exit(wrong.length ? 1 : 0);
