// Checks of the Rib Halls (deep/biomes/rib_halls.js, rib_geom.js, rib_blocks.js, heartbeat.js, bestiary/underground/ribwarden.js):
//  - the geometry of the Great Beast (road, ribs, heart, skull, organs), as pure functions;
//  - the blocks, items and recipes, the warden's beat factor, the heartbeat's shake, the sound bed;
//  - a census of the generated lens nearest the origin of the sample world: the heart, the whole road walkable from tail to skull, ribs over it, the lungs, the skull's eyes, the chest.
// Run: node tests/ember294_ribs.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM, items, recipes} from "../src/game/items.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {warpFor, warpedOrigin} from "../src/game/deep/biomes/field.js";
import {SEA_Y} from "../src/game/deep/underworld.js";
import {RIB_HALLS, heartCell, beastToWorld} from "../src/game/deep/biomes/rib_halls.js";
import {BEAT, ROAD, RIBS, HEART, SKULL, beastBlock, beastHeading, beastFrame, ribAt, ribSolid, roadHalf, exposed, sinceThump, organShell, ORGANS} from "../src/game/deep/biomes/rib_geom.js";
import {beatFactor, BEAT_FACTOR} from "../src/game/bestiary/underground/ribwarden.js";
import {shakeAt} from "../src/game/deep/biomes/heartbeat.js";
import {UNDERGROUND_KINDS} from "../src/game/bestiary/underground/index.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {findBiomeSpot} from "../src/game/deep/places.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---------- pure helpers ---------- */
check("road: bone under the walking height from the tail to the skull, the heart's dais is wider", [-90, -60, -20, 0, 20, 60, 70].every(u => beastBlock(u, 0, ROAD.low) === "bone_block") && roadHalf(-92) === 1 && roadHalf(0) === ROAD.half);
check("road: nothing on it at head height except the heart's pedestal", [-80, -30, 20, 40, 60].every(u => beastBlock(u, 0, ROAD.high + 2) === null));
check("pillars: a vertebra column goes down from the road to the bed", beastBlock(8, 0, -20) === "bone_block" && beastBlock(4, 0, -20) === null);
check("ribs: the crown, the widest point and the foot are bone, the nave is open", ribSolid(0, 30) && ribSolid(17, 14) && ribSolid(5, 6) && !ribSolid(0, 20) && !ribSolid(10, 14));
check("ribs: pairs every RIBS.gap blocks, none at the heart", ribAt(3.5) && ribAt(-3.5) && ribAt(10.5) && !ribAt(0) && !ribAt(60));
check("heart: tissue at its middle, sinew aorta above it", beastBlock(0, 0, HEART.y) === "heart_tissue" && beastBlock(0, 0, HEART.y + 8) === "sinew");
check("skull: floor, hollow, glowing eyes, teeth in the mouth", beastBlock(SKULL.u, 0, ROAD.low) === "bone_block" && beastBlock(SKULL.u, 0, 12) === null && beastBlock(SKULL.eye.u + 1, SKULL.eye.v, SKULL.eye.y) === "heart_tissue");
check("organs: a lung shell has a floor and an open inside, and a door", organShell(-26, 10.5, 4, ORGANS.lung, 1) && !organShell(-26, 10.5, 12, ORGANS.lung, 1) && !organShell(-26, 6, 7, ORGANS.lung, 1));
check("beat: the first part of each beat is open", exposed(BEAT.period * 5 + 0.1) && !exposed(BEAT.period * 5 + BEAT.period * 0.9) && Math.abs(sinceThump(BEAT.period * 7 + 0.5) - 0.5) < 1e-9);
check("warden: double damage when open, half when closed", beatFactor(BEAT.period * 3 + 0.1) === BEAT_FACTOR.open && beatFactor(BEAT.period * 3 + 2) === BEAT_FACTOR.closed);
check("frame: a heading turns the world offsets into the beast's own", Math.abs(beastFrame(0, 5, Math.PI / 2).u - 5) < 1e-9 && beastHeading(12345) >= 0 && beastHeading(12345) < 2 * Math.PI);
check("heartbeat: the shake is strongest at the heart and gone far off", shakeAt(0) > shakeAt(20) && shakeAt(20) > 0 && shakeAt(80) === 0);

/* ---------- registry ---------- */
check("blocks: sinew and heart tissue (a lamp)", blocks[ID.sinew]?.name === "Sinew" && blocks[ID.heart_tissue]?.light > 8);
check("items: the Warden Rib, and the Rib Cuirass made of ribs and sinew at a bench", ITEM.warden_rib !== undefined && items[ITEM.rib_cuirass]?.slot === "chest" && recipes.some(r => r.out === "rib_cuirass" && r.station === "bench" && r.in.some(i => i[0] === "warden_rib")));
check("creature: the Rib Warden is a boss kind that drops its ribs", UNDERGROUND_KINDS.rib_warden?.def.drops.some(d => d[0] === "warden_rib") === true);
check("bed: rib_heart exists", !!BEDS[RIB_HALLS.bed]);
check("region: it is in the biome table with a wall rule for bone", BIOMES.includes(RIB_HALLS) && RIB_HALLS.wall({r: 0.5, y: 0}, 5) === ID.bone_block && RIB_HALLS.wall({r: 0.5, y: 0}, 4) === 0);

/* ---------- census of a generated lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const code = BIOMES.indexOf(RIB_HALLS) + 1, blob = blobsOfBiome(gen.seed, code, 0, 0, 1)[0];
const [lx, lz] = warpedOrigin(warpFor(gen.seed), blob.x, blob.z), heart = heartCell({x: lx, z: lz}), heading = beastHeading(blob.h);
console.log("lens", blob.x | 0, blob.z | 0, "heart cell", heart.x, heart.z, "heading", heading.toFixed(2));
/** The block at a beast-frame cell: the most solid of the cell and its eight neighbours in the plan (the frame is rotated, a cell centre falls off by up to a block). */
const near = (u, v, y, id) => { const p = beastToWorld(heart, heading, u, v); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (world.getBlock(Math.floor(p.x) + dx, SEA_Y + y, Math.floor(p.z) + dz) === id) return true; return false; };
check("census: heart tissue at the heart cell", world.getBlock(heart.x, SEA_Y + HEART.y, heart.z) === ID.heart_tissue);
check("census: the whole road from the tail to the skull is bone", Array.from({length: 18}, (_, k) => -88 + k * 9).every(u => near(u, 0, ROAD.high, ID.bone_block)), "tail to skull in steps of 9");
check("census: ribs arch over the road (bone at the widest point and the crown)", near(RIBS.gap / 2, RIBS.arch[0], RIBS.mid, ID.bone_block) && near(RIBS.gap / 2, 0, RIBS.mid + RIBS.arch[1], ID.bone_block));
check("census: the lung is sinew", near(ORGANS.lung.u, ORGANS.lung.v, 4, ID.sinew));
check("census: the skull has glowing eyes and a hoard chest", near(SKULL.eye.u + 1, SKULL.eye.v, SKULL.eye.y, ID.heart_tissue) && near(SKULL.u, 0, ROAD.high + 1, ID.hoard_chest));
check("census: there is lava under the road (the beast stands over the sea)", near(4.5 + 3, 0, -5, ID.lava_8) || near(-30, 12, -5, ID.lava_8) || near(30, -12, -5, ID.lava_8));

const spot = findBiomeSpot(gen, 0, 0, RIB_HALLS);
console.log("places spot", JSON.stringify(spot));
check("places: a spot on the road of the beast, facing the heart", !!spot && world.getBlock(Math.floor(spot.x), Math.floor(spot.y) - 1, Math.floor(spot.z)) === ID.bone_block);
console.log(failed ? `${failed} rib checks FAILED` : "all rib checks passed");
process.exit(failed ? 1 : 0);
