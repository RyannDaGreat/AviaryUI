// Las Vegas placement (compressed footprint, natural plans): footprint size, the lots inside it, the desert rule, the claim rank, spacing and the kinds that keep clear.
// Run: node tests/lasvegas295.mjs     Exit code 1 on failure.
import {createTerrain} from "../src/game/terrain.js";
import {ERA_LUCKY_MILE} from "../src/game/world/era.js";
import {BIOME} from "../src/game/biomes.js";
import {planAt, plansOverlapping} from "../src/game/structures.js";
import {priorityOf, CLAIM_RANK_AFTER} from "../src/game/structures/claims.js";
import {touchesParts} from "../src/game/structures/finds/common.js";
import {PLATEAU, BLEND, LOTS, STRIP_HALF, lotFrame} from "../src/game/luckymile/layout.js";
import {LUCKY_GRID, LUCKY_BIOMES, fitsDesert, surveySite} from "../src/game/luckymile/site.js";
import {planLuckyMile} from "../src/game/luckymile/plan.js";

let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };

// Footprint: the compressed district (it was a 433 x 289 plateau, 481 x 337 with its blend).
const MAX_WIDTH = 330, MAX_DEPTH = 250;
const gen0 = createTerrain("penguin", ERA_LUCKY_MILE), plan0 = planLuckyMile(gen0, {x: 3000, z: 3000, L: gen0.surfaceY(3000, 3000)});
const [a0, b0, c0, d0] = plan0.rect;
check(c0 - a0 + 1 <= MAX_WIDTH && d0 - b0 + 1 <= MAX_DEPTH, `footprint ${c0 - a0 + 1} x ${d0 - b0 + 1} blocks (plateau ${PLATEAU[2] - PLATEAU[0] + 1} x ${PLATEAU[3] - PLATEAU[1] + 1}, blend ${BLEND})`);
check(LOTS.every(lot => { const r = lotFrame(0, 0, lot).rect; return r[0] >= PLATEAU[0] && r[2] <= PLATEAU[2] && r[1] >= PLATEAU[1] && r[3] <= PLATEAU[3]; }), "every lot lies inside the plateau");
check(LOTS.every(lot => Math.abs(lot.u) + lot.half <= STRIP_HALF), "every lot lies along the Strip");
check(plan0.parts.every(p => p.rect[0] >= a0 && p.rect[1] >= b0 && p.rect[2] <= c0 && p.rect[3] <= d0), "every part is inside the plan rectangle");

// The desert rule (pure).
check(fitsDesert([BIOME.DUNES, BIOME.MESA, BIOME.SAVANNA, BIOME.SAVANNA]) && !fitsDesert([BIOME.DUNES, BIOME.SAVANNA, BIOME.SAVANNA]), "fitsDesert: at least half dunes or mesa");

// The rank: right after the towns, like the Land of Giants, so every later kind yields.
const index = new Map([["village", 0], ["town", 6], ["luckymile", 30], ["ruin", 2]]);
check(CLAIM_RANK_AFTER.luckymile === "town" && priorityOf("luckymile", index) < priorityOf("ruin", new Map([["ruin", 31]])), "luckymile ranks right after the towns");

// Natural plans in one sample world (three in a desert band, measured by agents/.scratchpad/lasvegas295/rate.mjs).
const SEED = "lv4", CELLS = [[-2, 2], [-1, 2], [0, 2]];
const gen = createTerrain(SEED, ERA_LUCKY_MILE), prev = createTerrain(SEED, ERA_LUCKY_MILE - 1);
const plans = CELLS.map(([ix, iz]) => planAt(gen, "luckymile", ix, iz)).filter(Boolean);
check(plans.length >= 1, `${SEED}: ${plans.length} natural districts in the band`);
for (const plan of plans) {
  const [x, z] = plan.centre, tag = `${SEED} ${x},${z}`, g = LUCKY_GRID;
  check(LUCKY_BIOMES.includes(gen.profile(x, z).biome), `${tag}: the middle is in dunes or mesa`);
  check(surveySite(gen, x, z) !== null, `${tag}: the whole plateau is dry, flat enough and mostly desert`);
  check(JSON.stringify(planAt(gen, "luckymile", Math.floor(x / g.cell), Math.floor(z / g.cell)).centre) === JSON.stringify(plan.centre), `${tag}: the plan repeats`);
  const rect = plan.rect;
  const clear = ["village", "town", "city", "giantland", "tower", "ruin", "bridge", "shrine", "farm", "camp", "wonder", "vault", "works", "lshrine", "airport", "kyoto"].filter(kind => plansOverlapping(gen, kind, rect).some(other => other.parts?.some(part => plan.parts.some(own => part.rect[0] <= own.rect[2] && own.rect[0] <= part.rect[2] && part.rect[1] <= own.rect[3] && own.rect[1] <= part.rect[3]))));
  check(clear.length === 0, `${tag}: no other structure overlaps its parts (${clear.join(", ") || "none"})`);
}
for (let i = 0; i < plans.length; i++) for (let j = i + 1; j < plans.length; j++) check(Math.hypot(plans[i].centre[0] - plans[j].centre[0], plans[i].centre[1] - plans[j].centre[1]) >= 2 * LUCKY_GRID.margin, "two districts are at least 2 x margin blocks apart");
check(CELLS.every(([ix, iz]) => !planAt(prev, "luckymile", ix, iz)), "no Las Vegas in the era before");
process.exit(failed ? 1 : 0);
