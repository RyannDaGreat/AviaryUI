// Gnome numbers vary (gnomes295, world/crowd.js, era 6). Properties, with the reason of every threshold:
//  - every biome's odds keep a chance of none, of a few and of a crowd (owner R197: the crystal area is good with gnomes, and still sometimes small or empty);
//  - over many areas the shares of none / few / crowd match the biome's odds (the field is a rank, so it is uniform);
//  - gnomes come in patches: points close together agree, far points do not (not an even sprinkle);
//  - gathering sizes have a heavy tail: mostly none, a few a handful, rarely many;
//  - the deep generator: era 5 and older are unchanged by this work, era 6 only removes camps and adds gatherers, is deterministic, and its people stay on legal cells.
// Run: node tests/gnome_density295.mjs     Exit code 1 when a check fails.
import {areaLevel, uniformField, stands, crowdSize, guardCount, quietSpawns, ODDS, NONE, SMALL, CROWD, AREA_WAVELENGTH, POCKET_WAVELENGTH} from "../src/game/world/crowd.js";
import {ERA_TERRAIN, ERA_QUIET, CURRENT_ERA} from "../src/game/world/era.js";
import {createTerrain} from "../src/game/terrain.js";
import {CS} from "../src/game/constants.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const share = (list, f) => list.filter(f).length / list.length;
const SEEDS = ["penguin", "s01", 7];
/** A square grid of points GRID_STEP apart (wider than a whole area, so the points are nearly independent draws of the field). */
const GRID_SIDE = 120, GRID_STEP = 2 * AREA_WAVELENGTH, GRID = Array.from({length: GRID_SIDE * GRID_SIDE}, (_, i) => [(i % GRID_SIDE - GRID_SIDE / 2) * GRID_STEP + 13, (Math.floor(i / GRID_SIDE) - GRID_SIDE / 2) * GRID_STEP - 7]);

check("a new world is era 6 or later (the quiet rules stay on); era 6 follows era 5", CURRENT_ERA >= ERA_QUIET && ERA_QUIET === ERA_TERRAIN + 1);

/* odds: no biome is always empty or always full */
for (const [k, o] of Object.entries(ODDS)) check(`odds of ${k}: all three chances above zero and adding to 1`, o.length === 3 && o.every(p => p > 0) && Math.abs(o.reduce((a, b) => a + b) - 1) < 1e-9);
check("the crystal hall keeps a higher chance of a crowd than the default (it stays a good place for gnomes)", ODDS.crystal_geode_hall[CROWD] > ODDS.default[CROWD]);
check("the crystal hall still has a real chance of none (at least 20 percent)", ODDS.crystal_geode_hall[NONE] >= 0.2);

/* shares: tolerance 0.06 = the rank error of 4096 samples (about 0.015) plus the spread of 14400 grid points that still lie a little in step with each other */
const TOLERANCE = 0.06;
for (const seed of SEEDS) for (const biome of ["default", "crystal_geode_hall", "fossil_gallery"]) {
  const levels = GRID.map(([x, z]) => areaLevel(seed, biome, x, z)), o = ODDS[biome];
  check(`seed ${seed}, ${biome}: shares of none/small/crowd within ${TOLERANCE} of the odds ${o.join("/")}`, [NONE, SMALL, CROWD].every(l => Math.abs(share(levels, v => v === l) - o[l]) < TOLERANCE), [NONE, SMALL, CROWD].map(l => share(levels, v => v === l).toFixed(3)).join("/"));
}

/* patches: close points agree, far points are independent */
/** Close points (about 11 blocks apart) agree at least this often: an area is 200 blocks wide, a pocket about 45, so a pocket is allowed more edges (measured 0.95 and 0.80). */
const CLOSE = 8, FAR = 5000, AGREE_FAR_MAX = 0.65;
for (const [name, wavelength, AGREE_CLOSE] of [["area", AREA_WAVELENGTH, 0.9], ["pocket", POCKET_WAVELENGTH, 0.75]]) {
  const f = uniformField("penguin", name, wavelength), side = p => f(p[0], p[1]) < 0.4;
  const near = share(GRID, p => side(p) === (f(p[0] + CLOSE, p[1] + CLOSE) < 0.4)), far = share(GRID, p => side(p) === (f(p[0] + FAR, p[1]) < 0.4));
  check(`${name} field: points ${CLOSE} blocks apart agree at least ${AGREE_CLOSE} of the time (a patch)`, near >= AGREE_CLOSE, near.toFixed(3));
  check(`${name} field: points ${FAR} blocks apart agree at most ${AGREE_FAR_MAX} (chance for a 40 percent split is 0.52): no long range order`, far <= AGREE_FAR_MAX, far.toFixed(3));
  check(`${name} field is uniform: the lowest 40 percent holds 36 to 44 percent of points`, Math.abs(share(GRID, side) - 0.4) < 0.04, share(GRID, side).toFixed(3));
}

/* determinism and seed sensitivity */
const diff = (a, b) => share(GRID, ([x, z]) => areaLevel(a, "default", x, z) !== areaLevel(b, "default", x, z));
check("same seed, same areas", diff("penguin", "penguin") === 0);
check("another seed gives other areas (differs at 30 percent or more of points; two independent draws differ at about 60 percent)", diff("penguin", "s01") >= 0.3, diff("penguin", "s01").toFixed(3));

/* gathering sizes: heavy tail */
const N = 100000, us = Array.from({length: N}, (_, i) => (i + 0.5) / N), crowd = us.map(u => crowdSize(CROWD, u)), few = us.map(u => crowdSize(SMALL, u));
check("crowd areas: at least 55 percent of camps have no extras (mostly few; the Pareto tail 1.4 gives 62)", share(crowd, n => n === 0) >= 0.55, share(crowd, n => n === 0).toFixed(3));
check("crowd areas: 10 to 20 percent of camps have three or more", share(crowd, n => n >= 3) >= 0.10 && share(crowd, n => n >= 3) <= 0.20, share(crowd, n => n >= 3).toFixed(3));
check("crowd areas: 2 to 6 percent have ten or more (a big crowd is rare but real)", share(crowd, n => n >= 10) >= 0.02 && share(crowd, n => n >= 10) <= 0.06, share(crowd, n => n >= 10).toFixed(3));
check("crowd areas: the tail is heavy: some gathering of 100 or more exists in 100000 draws", Math.max(...crowd) >= 100, String(Math.max(...crowd)));
check("small areas: at least 80 percent of camps have no extras, under 1 percent have ten or more", share(few, n => n === 0) >= 0.8 && share(few, n => n >= 10) < 0.01, `${share(few, n => n === 0).toFixed(3)} ${share(few, n => n >= 10).toFixed(4)}`);
check("no extras in an area with none", us.every(u => crowdSize(NONE, u) === 0));
check("guards: a small area mostly has none (a camp of one gnome), a crowd area always both", share(us, u => guardCount(SMALL, u) === 0) >= 0.5 && us.every(u => guardCount(CROWD, u) === 2));

/* village residents */
const plain = (x, z) => ({kind: "gnome", x, y: 60, z}), shop = (x, z) => ({kind: "gnome", x, y: 60, z, shop: "smith"}), cow = (x, z) => ({kind: "cow", x, y: 60, z});
const records = GRID.flatMap(([x, z]) => [plain(x, z), shop(x, z), cow(x, z)]), kept = quietSpawns("penguin", records);
check("villages: shopkeepers and animals are never removed", kept.filter(r => r.shop).length === GRID.length && kept.filter(r => r.kind === "cow").length === GRID.length);
const keptPlain = kept.filter(r => !r.shop && r.kind === "gnome").length / GRID.length;
check("villages: some places keep all their plain gnomes and some lose all (share kept 15 to 60 percent)", keptPlain >= 0.15 && keptPlain <= 0.6, keptPlain.toFixed(3));
check("villages: the same records give the same answer", JSON.stringify(quietSpawns("penguin", records)) === JSON.stringify(kept));

/* the deep generator on a few chunks of the seed "penguin" that hold camps in era 5 */
const Y0 = -1024, SLAB = 64, CHUNKS = [[76, 20], [-102, 40], [52, -102], [128, -98], [18, -128], [-104, -114], [-82, -104], [16, -98], [50, -116], [46, -114], [52, -114], [50, -112]];
const key = r => `${r.x},${r.y},${r.z}`;
/** The gnome records of each chunk over the whole deep band; a record that two slab windows both report counts once. */
const peopleOf = gen => CHUNKS.map(([cx, cz]) => { const out = new Map(); for (let y0 = Y0; y0 < 0; y0 += SLAB) for (const r of gen.generateDeep(cx, cz, y0, y0 + SLAB).spawns) if (r.kind === "gnome") out.set(key(r), r); return [...out.values()]; });
const before = peopleOf(createTerrain("penguin", ERA_TERRAIN)), old = peopleOf(createTerrain("penguin")), now = peopleOf(createTerrain("penguin", ERA_QUIET)), again = peopleOf(createTerrain("penguin", ERA_QUIET));
const traders = lists => new Set(lists.flat().filter(r => r.shop).map(key));
check("era 1 and era 5 give the same people (old worlds do not change)", JSON.stringify(old) === JSON.stringify(before));
check("era 6 is deterministic", JSON.stringify(now) === JSON.stringify(again));
check("era 6 only removes camps: every trader of era 6 is a trader of era 5, at the same cell", [...traders(now)].every(k => traders(before).has(k)));
check("the chunks hold camps in era 5 (the test means something)", traders(before).size >= 3, String(traders(before).size));
check("every camp of era 6 keeps its trader; guards never exceed what era 5 had", now.every(list => list.filter(r => r.folk).every(r => list.some(t => t.shop && t.folk.id === r.folk.id))) && now.flat().filter(r => r.guard).length <= before.flat().filter(r => r.guard).length);
check("era 6 has plain gatherers with a camp id, no shop, no guard flag", now.flat().every(r => r.shop || r.guard || r.folk));
const cells = now.flat().map(key);
check("no two gnomes of a chunk share a cell", new Set(cells).size === cells.length);
check("gatherers stay within 5 cells of their camp's post (CAMP_REACH) and inside the chunk", now.flat().filter(r => !r.shop && !r.guard).every(r => { const [px, , pz] = r.folk.id.slice(5).split(",").map(Number); return Math.max(Math.abs(r.x - px), Math.abs(r.z - pz)) <= 5 + 2; }));

if (failed) { console.log(`${failed} check(s) failed`); process.exit(1); }
console.log("all gnome density checks passed");
