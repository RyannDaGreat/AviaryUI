// Checks of the Lava Delta (deep/biomes/lava_delta.js): the Head, the braids, the cooling plain and its Lava Crust.
//  - shapeAt: core, braids and plain in order; headTop and inStream are pure functions;
//  - the real generated world round a lens: the Head with lava in its crater, a stream of lava down its flank, Lava Crust over lava on the plain and not near the Head, the same world twice;
//  - Lava Crust gives way at the first step (crust.js).
// Run: node tests/lava294_delta.mjs     Exit code 1 when a check fails.
import {LAVA_DELTA, HEAD, shapeAt, headTop, inStream} from "../src/game/deep/biomes/lava_delta.js";
import {BIOMES, blobsOfBiome, biomeAt} from "../src/game/deep/biomes/index.js";
import {warpFor, warpedOrigin} from "../src/game/deep/biomes/field.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {holdsOf, CrustWatch} from "../src/game/deep/biomes/crust.js";
import {SEA_Y} from "../src/game/deep/underworld.js";
import {ID} from "../src/game/blocks.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- pure functions ---- */
check("shape: land at the core, channels (ridge 1) in the braids, flat and thin on the plain", shapeAt(0).land > shapeAt(0.4).land && shapeAt(0.4).ridge === 1 && shapeAt(1).terrace === 0 && shapeAt(1).peak[1] < shapeAt(0.4).peak[1] && shapeAt(1).land < shapeAt(0.4).land);
check("shape: the same share gives the same numbers, and it moves smoothly", JSON.stringify(shapeAt(0.7)) === JSON.stringify(shapeAt(0.7)) && Math.abs(shapeAt(0.60).land - shapeAt(0.61).land) < 0.02);
check("uw: reads its place in the lens from the hit (rim and r)", Math.abs(LAVA_DELTA.uw({land: 0.2}, 1, 1, 0, 0, {rim: 100, r: 100}).land - shapeAt(0).land) < 1e-9 && LAVA_DELTA.uw({land: 0.2}, 1, 1, 0, 0, {rim: 1, r: 100}).terrace === 0);
check("head: the rim is HEAD.height over the sea, the crater floor DEPTH under it, nothing outside the foot", headTop(HEAD.crater) === SEA_Y + HEAD.height && headTop(0) === headTop(HEAD.crater) - HEAD.depth && headTop(HEAD.radius) === null);
check("head: the flank falls toward the foot", headTop(10) > headTop(18) && headTop(18) > headTop(25));
check("head: three streams leave the crater (three runs of stream cells round a ring)", (() => { let runs = 0, prev = false; for (let a = 0; a <= 360; a++) { const on = inStream(15 * Math.cos(a * Math.PI / 180), 15 * Math.sin(a * Math.PI / 180), 0); if (on && !prev) runs++; prev = on; } return runs === 3; })());
check("head: most of the flank is not stream", (() => { let n = 0, all = 0; for (let z = -25; z <= 25; z++) for (let x = -25; x <= 25; x++) { const r = Math.hypot(x, z); if (r >= HEAD.crater && r < HEAD.radius) { all++; if (inStream(x, z, 0.4)) n++; } } return n > 20 && n / all < 0.25; })());
check("crust: Lava Crust gives way at the first step", holdsOf(ID.lava_crust) === 0);

/* ---- the real world ---- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), code = BIOMES.indexOf(LAVA_DELTA) + 1;
const spot = findBiomeSpot(gen, 0, 0, LAVA_DELTA);
check("Places finds a standing spot in the Delta", !!spot, JSON.stringify(spot));
/** A lens whose middle is the Delta itself (another biome that outranks it may cover a middle: then no Head is built there). */
const ownMiddle = b => { const [x, z] = warpedOrigin(warpFor(gen.seed), b.x, b.z); return biomeAt(gen.seed, Math.round(x), Math.round(b.y), Math.round(z))?.code === code; };
const blob = blobsOfBiome(gen.seed, code, spot.x, spot.z, 2).find(ownMiddle), [lx, lz] = warpedOrigin(warpFor(gen.seed), blob.x, blob.z), ax = Math.floor(lx), az = Math.floor(lz);
const rim = headTop(HEAD.crater);
check("the Head's crater is full of lava", world.getBlock(ax, rim - 1, az) === ID.lava_8 && world.getBlock(ax, headTop(0) - 1, az) === ID.basalt, `${world.getBlock(ax, rim - 1, az)}`);
check("the Head's slope is slate", [ID.delta_slate, ID.magmarock].includes(world.getBlock(ax + 15, headTop(15), az)) || inStreamAny(15));
function inStreamAny(r) { for (let a = 0; a < 40; a++) { const x = ax + Math.round(r * Math.cos(a / 40 * 2 * Math.PI)), z = az + Math.round(r * Math.sin(a / 40 * 2 * Math.PI)); if (world.getBlock(x, headTop(r), z) === ID.lava_8) return true; } return false; }
check("a stream of lava runs down the flank (lava at flank height)", inStreamAny(14) && inStreamAny(20));
let crustPlain = 0, crustCore = 0, crustOnLava = 0, crustCells = 0;
for (let z = az - Math.floor(blob.r); z <= az + blob.r; z += 3) for (let x = ax - Math.floor(blob.r); x <= ax + blob.r; x += 3) {
  const d = Math.hypot(x - ax, z - az) / blob.r;
  if (d >= 1 || world.getBlock(x, SEA_Y, z) !== ID.lava_crust) continue;
  crustCells++; if (d > 0.5) crustPlain++; else crustCore++;
  if (world.getBlock(x, SEA_Y - 1, z) === ID.lava_8) crustOnLava++;
}
check("Lava Crust lies on the plain, over lava", crustPlain > 30 && crustOnLava === crustCells, `${crustPlain} plain, ${crustCore} nearer the Head, ${crustOnLava}/${crustCells} over lava`);
check("no crust near the Head (the braids are open lava)", crustCore === 0, `${crustCore}`);
check("the world is the same when generated again", (() => { const w2 = new GenWorld(createTerrain("penguin")); for (let i = 0; i < 400; i++) { const x = ax - 40 + (i * 7) % 80, y = SEA_Y - 3 + (i * 3) % 30, z = az - 40 + (i * 11) % 80; if (world.getBlock(x, y, z) !== w2.getBlock(x, y, z)) return false; } return true; })());

/* ---- a step on the crust ---- */
let cell = null;
for (let z = az - 200; z <= az + 200 && !cell; z++) for (let x = ax - 200; x <= ax + 200 && !cell; x += 1) if (world.getBlock(x, SEA_Y, z) === ID.lava_crust) cell = {x, z};
check("a crust cell is found to step on", !!cell);
if (cell) {
  const stand = {x: cell.x + 0.5, y: SEA_Y + 1, z: cell.z + 0.5, w: 0.6, h: 1.8, onGround: true}, burst = [];
  const edits = new Map(), live = {getBlock: (x, y, z) => edits.get(`${x},${y},${z}`) ?? world.getBlock(x, y, z), setBlock: (x, y, z, id) => edits.set(`${x},${y},${z}`, id)};
  const g = {world: live, particles: {burst: (...a) => burst.push(a)}, sound() {}}, watch = new CrustWatch(g);
  watch.update(0.05, stand);
  for (let t = 0; t < 1.2; t += 0.05) watch.update(0.05, stand);
  check("one step: the plate shakes, then gives way (the cell is air)", live.getBlock(cell.x, SEA_Y, cell.z) === 0 && burst.length > 3, `${live.getBlock(cell.x, SEA_Y, cell.z)}`);
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Lava Delta checks passed");
