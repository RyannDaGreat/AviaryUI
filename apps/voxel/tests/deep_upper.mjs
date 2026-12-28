// Checks of what the biomes of the cave layers share (deep/biomes/kit.js): its constants equal the ones of deep/shape.js and deep/column.js
// (a biome module may not import those files, so it copies them), the groups, and the placement rows of every biome built for the four upper layers.
// Run: node tests/deep_upper.mjs     Exit code 1 when a check fails.
import * as kit from "../src/game/deep/biomes/kit.js";
import {AIR, WATER, ROCK} from "../src/game/deep/shape.js";
import {SIDE, AREA, PAD} from "../src/game/deep/column.js";
import {GROUPS, BIOMES} from "../src/game/deep/biomes/index.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

check("kit: mask codes equal shape.js", kit.AIR === AIR && kit.WATER === WATER && kit.ROCK === ROCK);
check("kit: SIDE, AREA, PAD equal column.js", kit.SIDE === SIDE && kit.AREA === AREA && kit.PAD === PAD);
check("kit: forced air survives the closing and the top fade (needs at least 2)", kit.FORCE_AIR >= 2 && kit.FORCE_ROCK <= -2);
check("kit: columnPos of the first and the middle cell", kit.columnPos({x0: 32, z0: 0}, 0).join() === "31,-1" && kit.columnPos({x0: 32, z0: 0}, SIDE + 1).join() === "32,0");
check("kit: rimEase is 0 at the rim and 1 from the edge in", kit.rimEase(0, 24) === 0 && kit.rimEase(24, 24) === 1 && kit.rimEase(100, 24) === 1);
check("kit: bigPlace", kit.bigPlace("fl_big_a", [130, 230], 70, [-60, -80], [-6, -150]).half[1] === 70);

const ids = GROUPS.map(g => g.id);
check("groups: unique ids", new Set(ids).size === ids.length, ids.join());
for (const b of BIOMES) {
  const p = b.place;
  if (!p) continue;
  check(`${b.id}: its group is registered`, ids.includes(p.group), p.group);
  const group = GROUPS.find(g => g.id === p.group);
  // the reach rule of field.js: radius + 36 + 9 <= 1.2 x cell
  check(`${b.id}: radius obeys the reach rule`, !group?.cell || p.radius[1] + 45 <= 1.2 * group.cell, `${p.radius[1]} + 45 vs ${1.2 * (group?.cell ?? 0)}`);
}

console.log(failed ? `${failed} checks FAILED` : "all upper-layer checks passed");
process.exit(failed ? 1 : 0);
