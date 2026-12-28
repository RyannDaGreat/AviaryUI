// The real-size mountain (tall world): site grid, plan time, a trail that reaches the summit with its markers, and the cost of
// generating columns at the base camp, half way up and at the summit.
// Run: node tests/mountain.mjs [seed]     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {nearestSites, siteAt, siteOfCell, MOUNTAIN_CELL, LM_CELL} from "../src/game/landmarks/sites.js";
import {MOUNTAIN_SUMMIT_Y, MOUNTAIN_RADIUS, MOUNTAIN_BASE_Y, REAL_SUMMIT_HEIGHT} from "../src/game/landmarks/params.js";
import {walkTrail, milestoneBetween} from "../src/game/landmarks/mountainplan.js";
import {shapeMountain} from "../src/game/landmarks/mountain.js";
import {landmarkView} from "../src/game/landmarks/plan.js";
import {planAt} from "../src/game/structures.js";
import {CS, SEA, flatHeight, colIndex} from "../src/game/constants.js";
import {blocks} from "../src/game/blocks.js";

const seed = process.argv[2] ?? "penguin";
let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };
const gen = createTerrain(seed);

check("the summit is the real height above the sea", MOUNTAIN_SUMMIT_Y - SEA === REAL_SUMMIT_HEIGHT, `${MOUNTAIN_SUMMIT_Y}`);
check("a mountain cell holds the whole footprint", MOUNTAIN_CELL > 2 * MOUNTAIN_RADIUS, `cell ${MOUNTAIN_CELL}, radius ${MOUNTAIN_RADIUS}`);
const [hit] = nearestSites(gen.seed, 0, 0, "mountain");
check("a mountain is found from the origin", !!hit, hit ? `${hit.site.name} at ${hit.site.x}, ${hit.site.z} (${(hit.dist / 1000).toFixed(1)} km)` : "");
if (!hit) process.exit(1);
const site = hit.site;
check("siteAt finds the mountain at its summit", siteAt(gen.seed, site.x, site.z) === site);
let others = 0;
for (let ix = Math.floor((site.x - site.radius) / LM_CELL); ix <= Math.floor((site.x + site.radius) / LM_CELL); ix++)
  for (let iz = Math.floor((site.z - site.radius) / LM_CELL); iz <= Math.floor((site.z + site.radius) / LM_CELL); iz++) {
    const s = siteOfCell(gen.seed, ix, iz);
    if (s && Math.hypot(s.x - site.x, s.z - site.z) < site.radius + s.radius) others++;
  }
check("no other landmark stands inside the mountain's footprint", others === 0, `${others}`);
check("the profile at the summit is the summit", Math.abs(gen.profile(site.x, site.z).h - MOUNTAIN_SUMMIT_Y) < 1, `${gen.profile(site.x, site.z).h.toFixed(1)}`);

let t0 = performance.now();
const plan = planAt(gen, "landmark_mountain", site.ix, site.iz);
const planMs = performance.now() - t0;
check("the plan is made", !!plan && plan.parts.length > 100, `${plan?.parts.length} parts in ${planMs.toFixed(0)} ms`);
const view = landmarkView(gen, site);
const walked = walkTrail(gen, site, [Math.round(view.x), Math.round(view.z)]);
const last = walked.pts[walked.pts.length - 1];
check("the trail reaches the summit", Math.hypot(last[0] - site.x, last[2] - site.z) < 8 && last[1] >= MOUNTAIN_SUMMIT_Y - 4, `${walked.pts.length} cells, ${walked.turns.length} turns, ends at ${last}`);
// the trail keeps to the smooth slope all the way (a slope that stops rising would leave it climbing into the sky)
let worstTrend = 0, nearGround = 0;
for (const [x, y, z] of walked.pts) {
  const s = shapeMountain(site, gen.seed, x, z, MOUNTAIN_BASE_Y);
  worstTrend = Math.max(worstTrend, Math.abs(y - s.trend));
  if (Math.abs(y - s.h) < 40) nearGround++;
}
check("the trail never leaves the slope", worstTrend < 48, `worst ${worstTrend.toFixed(0)} blocks from the smooth slope`);
console.log(`info: ${(100 * nearGround / walked.pts.length).toFixed(0)}% of the trail lies within 40 blocks of the rock surface (the rest cuts through spurs or bridges hollows)`);
let miles = 0;
for (let i = 1; i < walked.pts.length; i++) if (milestoneBetween(walked.pts[i - 1][1], walked.pts[i][1], SEA, 250) !== null) miles++;
const climb = MOUNTAIN_SUMMIT_Y - walked.pts[0][1];
check("a milestone every 250 blocks of the climb", miles >= Math.floor(climb / 250) - 1, `${miles} milestones over ${climb} blocks`);

// columns: base camp (the view), half way up the trail, the summit
const half = walked.pts[Math.floor(walked.pts.length / 2)];
for (const [label, x, z] of [["base camp", view.x, view.z], ["half way", half[0], half[2]], ["summit", site.x, site.z]]) {
  const cx = Math.floor(x / CS), cz = Math.floor(z / CS);
  gen.generateColumn(cx, cz, []); // warm the plan and profile caches
  t0 = performance.now();
  const col = gen.generateColumn(cx + 1, cz, []);
  const ms = performance.now() - t0, h = flatHeight(col.blocks), ground = Math.max(...col.surf);
  check(`${label}: column generated`, ground > MOUNTAIN_BASE_Y - 40 && h > ground, `ground ${ground}, column height ${h}, ${ms.toFixed(1)} ms`);
}
// the summit is drawn: structures write up to the column top (structures/kit.js), so the dais, the pole and its flag stand at the top
{
  const cx = Math.floor(site.x / CS), cz = Math.floor(site.z / CS), col = gen.generateColumn(cx, cz, []);
  const key = y => blocks[col.blocks[colIndex(site.x - cx * CS, y, site.z - cz * CS)]]?.key;
  let y = MOUNTAIN_SUMMIT_Y + 1;
  while (key(y) === "flagpole") y++;
  check("the summit has its dais, flagpole and flag", key(MOUNTAIN_SUMMIT_Y) === "polished" && y > MOUNTAIN_SUMMIT_Y + 1 && !!blocks.find(d => d?.key === key(y))?.flag,
    `${key(MOUNTAIN_SUMMIT_Y)}, ${y - MOUNTAIN_SUMMIT_Y - 1} pole cells, top ${key(y)}`);
}
console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
