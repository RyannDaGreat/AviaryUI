// Checks of the Still Cenote set piece (deep/biomes/still_cenote.js, cenote_geom.js; bestiary/underground/guardian.js):
//  - the pure helpers of the geometry (the examples of their docs, run);
//  - the generated lens: the sunlit temple platform with altar, chest and pillars, the beam, the offerings under the water, the ladder down the pit wall, hanging strands,
//    the hidden chamber (a dry room with a cache, reached by a water-filled shaft), the shelf tunnels, a clean shore without a chequer floor;
//  - the Places spot and the demo start.
// Run: node tests/cenote294.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {KINDS} from "../src/game/mobs.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {lensMiddle} from "../src/game/deep/biomes/silk_geom.js";
import {warpFor} from "../src/game/deep/biomes/field.js";
import {STILL_CENOTE, pyramidBlock} from "../src/game/deep/biomes/still_cenote.js";
import {CHAMBER, CHIMNEY_TOP, CUPOLA, HALL, PIT, SHELF, TIERS, beamRadius, extrasAt, floorRel, fromLocal, layoutOf, localCell, nearMouth, radiiAt, roofRel, strandLength, tierAt} from "../src/game/deep/biomes/cenote_geom.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {UNDERGROUND_DEMOS} from "../src/game/deep/biomes/demos.js";
import {ITEM} from "../src/game/items.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {SUN, GUARDIAN_KINDS, sunFactor, inBeam} from "../src/game/bestiary/underground/guardian.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- pure helpers ---------- */
check("layoutOf: a ladder 0..3, three tunnels, the same twice", layoutOf(1, 10, 20).ladder >= 0 && layoutOf(1, 10, 20).ladder <= 3 && layoutOf(1, 10, 20).tunnels.length === 3 && same(layoutOf(1, 10, 20), layoutOf(1, 10, 20)));
check("localCell and fromLocal turn the same way and undo each other", [0, 1, 2, 3].every(k => same(fromLocal(...localCell(2, 5, k), k), [2, 5])) && same(localCell(3, 0, 1), [0, -3]) && same(fromLocal(3, 0, 1), [0, 3]));
check("tierAt: the platform in the middle, three steps out, none beyond", tierAt(0, 0) === 4 && tierAt(6, -5) === 3 && tierAt(13, 0) === 1 && tierAt(14, 0) === 0);
check("radiiAt: a wide ledge from noise, none from low noise, the full ledge at the landing", radiiAt(0, 1, 2, 0).pool === 21 && radiiAt(0, -1, 2, 0).pool === 27 && radiiAt(0, -1, 0.1, 0).pool === 21);
check("floorRel: platform, bowl, ledge, shelf", floorRel(0, {pit: 27, pool: 21}, 4, 0) === 1 && floorRel(15, {pit: 27, pool: 21}, 0, 0) === -12 && floorRel(25, {pit: 27, pool: 21}, 0, 0) === 1 && floorRel(40, {pit: 27, pool: 21}, 0, 0) === SHELF);
check("roofRel: chimney, cupola, shelf roof, shut at the hall's edge", roofRel(1, 27, 0) === CHIMNEY_TOP && roofRel(8, 27, 0) === CUPOLA && roofRel(60, 27, 0) === SHELF + 9 && roofRel(HALL, 27, 0) === SHELF);
check("extrasAt: nothing far off, the shaft, the tunnel", extrasAt(layoutOf(1, 0, 0), 500, 500).carve.length === 0 && same(extrasAt({ladder: 0, tunnels: []}, -CHAMBER.at, 0).carve, [[-14, 8]]) && same(extrasAt({ladder: 0, tunnels: []}, -CHAMBER.at + 4, 0).carve[0], [-13, -11]));
check("nearMouth: on the chamber's side only", nearMouth({ladder: 0}, -15, 1) && !nearMouth({ladder: 0}, 15, 1));
check("strandLength: none for a high roll, short and long for the pit, short on the shelf", strandLength(0.9, 0.5, 10, 44) === 0 && strandLength(0.01, 0, 10, 44) === 6 && strandLength(0.01, 0.99, 10, 44) === 43 && strandLength(0.01, 0.5, 60, 25) === 5);
check("beamRadius: thin low, wider at the mouth", beamRadius(4) === 1 && beamRadius(62) === 2);
check("pyramidBlock: brick, a carved band, the gold plates in the platform", pyramidBlock(-4, false, 3, -5, 2, 2) === ID.dg_sand_brick && pyramidBlock(-6, false, 3, -7, 2, 2) === ID.dg_sand_carved && pyramidBlock(1, true, 4, 1, 0, 2) === ID.gold_plate && pyramidBlock(1, true, 4, 1, 1, 1) === ID.dg_sand_brick);

/* ---------- the generated lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), cenote = BIOMES.find(b => b.id === "still_cenote"), code = BIOMES.indexOf(cenote) + 1;
check("registered", cenote === STILL_CENOTE && cenote.layer === "flooded" && !!cenote.blurb && cenote.probes && cenote.lookAt && cenote.spot);
const blob = blobsOfBiome(gen.seed, code, 0, 0, 2)[0], heart = lensMiddle(warpFor(gen.seed), blob.x, blob.z), cx = Math.floor(heart.x), cz = Math.floor(heart.z), mid = Math.round(blob.y);
const layout = layoutOf(gen.seed, cx, cz), at = (u, v, rel) => { const [dx, dz] = fromLocal(u, v, layout.ladder); return world.getBlock(cx + dx, mid + rel, cz + dz); };
const key = id => blocks[id]?.key;
const isWater = id => blocks[id]?.liquid === "water";

check("platform: paved top one block over the water, water round it", at(2, 1, 1) !== 0 && !blocks[at(2, 1, 1)].liquid && at(2, 1, 2) === 0 && isWater(at(6, 6, 0)) && at(1, 1, 1) === ID.dg_sand_brick, [key(at(2, 1, 1)), key(at(6, 6, 0))].join());
check("platform: pedestal, idol, hoard chest, gold plate", at(0, 0, 2) === ID.dg_sand_carved && at(0, 0, 3) === ID.dg_sand_plinth_idol && at(-2, 0, 2) === ID.hoard_chest && at(0, 2, 1) === ID.gold_plate);
check("platform: four corner pillars", [[3, 3], [3, -3], [-3, 3], [-3, -3]].every(([u, v]) => at(u, v, 2) === ID.dg_sand_pillar && at(u, v, 6) === ID.dg_sand_pillar));
let beam = 0;
for (let rel = 4; rel <= CHIMNEY_TOP; rel++) if (at(0, 0, rel) === ID.light_shaft) beam++;
check("beam: a column of light from the idol up the chimney", beam >= 40, `${beam} cells`);
check("tiers: stepped, each one higher and narrower, carved band in the faces", TIERS.every((t, i) => at(t.hw, 0, t.top) !== 0 && !isWater(at(t.hw, 0, t.top)) && (i === TIERS.length - 1 || at(t.hw + 1, 0, t.top) === 0 || isWater(at(t.hw + 1, 0, t.top)))));
let urns = 0, plates = 0;
for (let u = -13; u <= 13; u++) for (let v = -13; v <= 13; v++) for (let rel = -12; rel <= -3; rel++) { const id = at(u, v, rel); if (id === ID.old_urn) urns++; if (id === ID.gold_plate) plates++; }
check("offerings: urns and gold plates on the tiers under the water", urns >= 8 && plates >= 1, `${urns} urns ${plates} plates`);
let ladder = 0, ladderTop = -99;
for (let u = 20; u <= 34; u++) for (let rel = 2; rel <= SHELF; rel++) if (key(at(u, 0, rel))?.startsWith("ladder_")) { ladder++; ladderTop = Math.max(ladderTop, rel); }
check("ladder: a run of ladder up the pit wall to the shelf", ladder >= 14 && ladderTop >= SHELF - 1, `${ladder} cells, top ${ladderTop}`);
let strands = 0;
for (let u = -30; u <= 30; u++) for (let v = -30; v <= 30; v++) for (let rel = 6; rel <= 60; rel += 4) if (["hangvine", "hanging_roots"].includes(key(at(u, v, rel)))) strands++;
check("strands: vines and roots hang from the roof of the pit", strands >= 20, `${strands} samples`);
const [ccx, ccz] = [cx + fromLocal(-CHAMBER.at, 0, layout.ladder)[0], cz + fromLocal(-CHAMBER.at, 0, layout.ladder)[1]];
const chamberAt = (dx, dz, rel) => world.getBlock(ccx + dx, mid + rel, ccz + dz);
check("chamber: dry air over a sand ring, a water-filled shaft in the floor", chamberAt(3, 0, 4) === 0 && !isWater(chamberAt(3, 0, 4)) && chamberAt(0, 0, 4) === 0 && isWater(chamberAt(0, 0, -5)) && isWater(chamberAt(0, 0, 0)) && chamberAt(3, 0, 1) !== 0 && !blocks[chamberAt(3, 0, 1)].liquid);
let caches = 0;
for (let dx = -5; dx <= 5; dx++) for (let dz = -5; dz <= 5; dz++) if (chamberAt(dx, dz, 2) === ID.smuggler_cache) caches++;
check("chamber: one cache in it", caches === 1, `${caches}`);
const [tdx, tdz] = fromLocal(-30, 0, layout.ladder), tunnel = rel => world.getBlock(cx + tdx, mid + rel, cz + tdz);
check("tunnel: water-filled under the shelf, rock over and under it", isWater(tunnel(-12)) && !isWater(tunnel(-8)) && tunnel(-8) !== 0 && tunnel(-15) !== 0 && !isWater(tunnel(-15)));
/** The bed block under a column of water: [block id, y], scanning down from the surface; null when the surface is not water. */
const bedAt = (x, z) => { if (!isWater(world.getBlock(x, mid, z))) return null; let y = mid; while (y > mid - 40 && isWater(world.getBlock(x, y, z))) y--; return [world.getBlock(x, y, z), y]; };
/* the bowl's bed in patches: no chequer (neighbouring bed cells are mostly the same block) */
{
  let pairs = 0, equal = 0, deep = 0, beds = new Set();
  for (let x = cx - 24; x <= cx + 24; x++) for (let z = cz - 24; z <= cz + 24; z++) {
    const d = Math.hypot(x - cx, z - cz), plain = id => !key(id).endsWith("_ore"), a = d < 20 && !tierAt(x - cx, z - cz) && !tierAt(x + 1 - cx, z - cz) ? bedAt(x, z) : null, b = a && bedAt(x + 1, z); // ores are the layer's own rolls, not the patches
    if (!a || !b || !plain(a[0]) || !plain(b[0])) continue;
    pairs++; beds.add(a[0]); if (a[0] === b[0]) equal++; if (a[1] < mid - 8) deep++;
  }
  check("pool: deep clear water over a bed of sand, clay or pearl bed", pairs > 50 && deep / pairs > 0.5 && [...beds].every(id => [ID.sand, ID.clay, ID.pearl_bed, ID.lanternweed, ID.chalk, ID.gravel, ID.mossstone].includes(id)), `${deep}/${pairs} deep, ${[...beds].map(key)}`);
  check("bed: neighbouring bed cells are mostly the same block (patches, not a chequer)", pairs > 50 && equal / pairs > 0.7, `${equal}/${pairs}`);
}

/* ---------- the Stone Guardian ---------- */
check("guardian: a kind, declared, the boss of the cenote, drops that exist", !!KINDS.stone_guardian && isDeclared("creature:stone_guardian") && cenote.boss === "stone_guardian" && KINDS.stone_guardian.drops.every(([k]) => ITEM[k] !== undefined));
check("guardian: double damage while frozen, a beam cell found at its middle", sunFactor("stone") === SUN.damageFactor && sunFactor("rest") === 1 && GUARDIAN_KINDS.stone_guardian.hurt({state: "stone"}, 10) === 20
  && inBeam({getBlock: (x, y, z) => x === 0 && y === 4 && z === 0 ? ID.light_shaft : 0}, {x: 0.5, y: 3.2, z: 0.5, h: 2}) && !inBeam({getBlock: () => 0}, {x: 0.5, y: 3.2, z: 0.5, h: 2}));
{
  const column = gen.generateDeep(Math.floor(cx / 16), Math.floor(cz / 16), Math.floor(mid / 16) * 16, Math.floor(mid / 16) * 16 + 32), found = column.spawns.filter(s => s.kind === "stone_guardian"), [gdx, gdz] = fromLocal(3, 1, layout.ladder);
  check("guardian: one spawn point, on the platform's floor", found.length === 1 && Math.floor(found[0].x) === cx + gdx && Math.floor(found[0].z) === cz + gdz && found[0].y === mid + 2, JSON.stringify(found));
}

/* ---------- the Places spot and the demo ---------- */
const spot = findBiomeSpot(gen, 0, 0, cenote), demo = UNDERGROUND_DEMOS.find(d => d.id === "still_cenote");
check("places: a spot on the shelf, over the water, looking at the heart", !!spot && Math.hypot(spot.x - heart.x, spot.z - heart.z) >= PIT + 5 && spot.y - mid > SHELF - 1, JSON.stringify(spot));
check("demo: starts at the Places spot", !!spot && demo.spec.player.x === spot.x && demo.spec.player.y === spot.y && demo.spec.player.z === spot.z, JSON.stringify(demo.spec.player));

console.log(failed ? `${failed} checks FAILED` : "all Still Cenote checks passed");
process.exit(failed ? 1 : 0);
