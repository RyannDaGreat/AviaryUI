// Checks of the Ember Spires (deep/biomes/ember_spires.js, spire_geom.js, spire_blocks.js, updraft.js, bestiary/underground/cinderbat.js, the spire smith of deep/folk):
//  - the geometry of the Spire City (Great Spire, foot island, deck, huts, satellites, bridges, causeway), as pure functions;
//  - the blocks, the folk, the bat, the updraft column and the sound bed;
//  - a census of the generated lens nearest the origin of the sample world: the vents, the spire, the deck with its rail and landings, the smithy, a bridge, the people, the Places spot.
// Run: node tests/ember294_spires.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {BIOMES, GROUPS, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {OBSIDIAN_SPIRES} from "../src/game/deep/biomes/uwregions.js";
import {UW_CITY_GROUP} from "../src/game/deep/biomes/uwkit.js";
import {warpFor, warpedOrigin} from "../src/game/deep/biomes/field.js";
import {SEA_Y} from "../src/game/deep/underworld.js";
import {EMBER_SPIRES, cityCell, cityPeople} from "../src/game/deep/biomes/ember_spires.js";
import {GREAT, greatBlock, FOOT, DECK, UPDRAFT, HUTS, SATELLITES, CITY_REACH, cityOf, cityBlock, greatRadius, hutsOf, updraftCells, inUpdraft, polarCell, bridgeBlock, causewayBlock} from "../src/game/deep/biomes/spire_geom.js";
import {inColumn} from "../src/game/deep/biomes/updraft.js";
import {UNDERGROUND_KINDS} from "../src/game/bestiary/underground/index.js";
import {CAMPS} from "../src/game/deep/folk/camps.js";
import {ROLES as ROLE_TABLE} from "../src/game/deep/folk/roles.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {findBiomeSpot} from "../src/game/deep/places.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---------- pure helpers ---------- */
const city = cityOf(1);
check("great spire: obsidian in the shaft, magma rock in a seam and at the foot, nothing outside", greatBlock(0, 0, 10) === "obsidian" && greatBlock(0, 0, 0) === "magmarock" && greatBlock(0, 0, -20) === "magmarock" && greatBlock(20, 0, 10) === null);
check("great spire: it narrows with height and has a crown of lamps over its top", greatRadius(0) > greatRadius(40) && greatRadius(40) > greatRadius(68) && greatBlock(0, 0, GREAT.top + 3) === "emberlamp");
check("foot island: brick under the walking height, a spire vent on each updraft cell", cityBlock(city, 15, 5, 1) === "basalt_brick" && updraftCells().length === 3 && updraftCells().every(c => cityBlock(city, c.x, c.z, FOOT.top) === "spire_vent"));
check("updraft: a column is inside the island and clear of the deck's edge, and the deck's rail has a gap at each", updraftCells().every(c => Math.hypot(c.x, c.z) < FOOT.radius - UPDRAFT.radius && Math.hypot(c.x, c.z) - UPDRAFT.radius <= DECK.radius + 1) && UPDRAFT.angles.every(a => { const p = polarCell(a, DECK.rail + 0.3); return cityBlock(city, p.x, p.z, DECK.high + 1) === null; }));
check("updraft: the runtime column is across and between the vent and the deck", inColumn({x: 0.5, z: 0.5}, [0.8, SEA_Y + 10, 0.9]) && !inColumn({x: 0.5, z: 0.5}, [4, SEA_Y + 10, 0.9]) && !inColumn({x: 0.5, z: 0.5}, [0.8, SEA_Y + 60, 0.9]) && inUpdraft(updraftCells()[0].x, updraftCells()[0].z) && !inUpdraft(0, 0));
check("deck: brick at both layers round the spire, rope rail on the edge between landings", cityBlock(city, 10, 0, DECK.high) === "basalt_brick" && cityBlock(city, 10, 0, DECK.low) === "basalt_brick" && cityBlock(city, 0, DECK.radius, DECK.high + 1) === "rope_rail");
check("huts: three, one a smithy with a forge and an anvil in it", hutsOf().length === 3 && hutsOf().filter(h => h.smithy).length === 1 && (() => { const s = hutsOf().find(h => h.smithy), f = DECK.high + 1; const keys = []; for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) keys.push(cityBlock(city, s.x + dx, s.z + dz, f)); return keys.includes("forge") && keys.includes("anvil"); })());
check("huts: the smithy's door is open and its chimney carries a lamp", (() => { const s = hutsOf().find(h => h.smithy); return cityBlock(city, s.x + s.door[0] * HUTS.half, s.z + s.door[1] * HUTS.half, DECK.high + 2) === null && cityBlock(city, s.x - 1, s.z - 1, DECK.high + 2 + HUTS.chimney) === "emberlamp"; })());
check("satellites: six, each with a platform of brick and a spire under it", city.satellites.length === SATELLITES.count && city.satellites.every(s => cityBlock(city, Math.round(s.x), Math.round(s.z), s.top) === "basalt_brick" && cityBlock(city, Math.round(s.x), Math.round(s.z), s.top - 10) !== null));
check("bridges: plank at the deck's height next to the deck, rail beside it", bridgeBlock(DECK.radius + 1, 0, DECK.high, 30) === "bridge_plank" && bridgeBlock(DECK.radius + 1, 2, DECK.high + 1, 30) !== null && bridgeBlock(5, 0, DECK.high, 30) === null);
check("causeway: brick over the lava, pillars under it, nothing past its end", causewayBlock(40, 0, 2) === "basalt_brick" && causewayBlock(40, 0, 2) !== null && causewayBlock(FOOT.radius + 200, 0, 2) === null);
check("city: the same lens always gives the same city", JSON.stringify(cityOf(77)) === JSON.stringify(cityOf(77)) && cityOf(77).causeway !== cityOf(78).causeway);
const people = cityPeople(city);
check("people: a smith, two guards, two bats, all in the city's reach", people.filter(p => p.role === "smith").length === 1 && people.filter(p => p.role === "guard").length === 2 && people.filter(p => p.kind === "cinder_bat").length === 2 && people.every(p => Math.hypot(p.dx, p.dz) < CITY_REACH));

/* ---------- registry ---------- */
check("blocks: the spire vent, a lit grate", blocks[ID.spire_vent]?.light > 5);
check("creature: the Cinder Bat drops slag or coal", UNDERGROUND_KINDS.cinder_bat?.def.drops.some(d => d[0] === "slag_chunk" || d[0] === "coal") === true);
check("folk: a spire smith role, with a camp in the Ember Spires that is fixed", !!ROLE_TABLE.spire_smith && CAMPS.ember_spires?.role === "spire_smith" && CAMPS.ember_spires.fixed === true && CAMPS.ember_spires.lines.length === 8);
check("bed: spire_forge exists", !!BEDS[EMBER_SPIRES.bed]);
check("region: it is in the biome table with a wall rule for obsidian and magma rock", BIOMES.includes(EMBER_SPIRES) && EMBER_SPIRES.wall({r: 0.5, y: 5}, 5) === ID.obsidian && EMBER_SPIRES.wall({r: 0.5, y: 9}, 5) === ID.magmarock && EMBER_SPIRES.wall({r: 0.5, y: 5}, 4) === 0);
check("placement: the city has its own group, the last one, and the old region kept its place in the wide group as the Obsidian Spires", GROUPS[GROUPS.length - 1] === UW_CITY_GROUP && EMBER_SPIRES.place.group === UW_CITY_GROUP.id && BIOMES.includes(OBSIDIAN_SPIRES) && OBSIDIAN_SPIRES.place.group === "uw_wide" && BIOMES.indexOf(OBSIDIAN_SPIRES) === 24 && BIOMES.indexOf(EMBER_SPIRES) === BIOMES.length - 1);

/* ---------- census of a generated lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const code = BIOMES.indexOf(EMBER_SPIRES) + 1, warp = warpFor(gen.seed), spot = findBiomeSpot(gen, 0, 0, EMBER_SPIRES);
// the lens of the census is the one Places chose: the nearest to its spot (a lens next to another that wins over it is only partly a city)
const blobs = blobsOfBiome(gen.seed, code, spot.x, spot.z, 1), middleOf = b => warpedOrigin(warp, b.x, b.z), distToSpot = b => Math.hypot(middleOf(b)[0] - spot.x, middleOf(b)[1] - spot.z);
const blob = blobs.reduce((a, b) => distToSpot(b) < distToSpot(a) ? b : a);
const [lx, lz] = middleOf(blob), mid = cityCell({x: lx, z: lz}), real = cityOf(blob.h);
console.log("lens", blob.x | 0, blob.z | 0, "middle cell", mid.x, mid.z, "causeway", real.causeway.toFixed(2));
const at = (dx, dz, y) => world.getBlock(mid.x + dx, SEA_Y + y, mid.z + dz);
check("census: a spire vent on each updraft cell", updraftCells().every(c => at(c.x, c.z, FOOT.top) === ID.spire_vent));
check("census: the Great Spire stands (obsidian at 10, 40 and 60 blocks over the sea)", [10, 40, 60].every(y => at(0, 0, y) === ID.obsidian || at(0, 0, y) === ID.magmarock) && at(0, 0, GREAT.top + 3) === ID.emberlamp);
check("census: the deck is brick and has its rail", at(10, 0, DECK.high) === ID.basalt_brick && at(0, DECK.radius, DECK.high + 1) === ID.rope_rail);
check("census: the smithy has its forge and anvil", (() => { const s = hutsOf().find(h => h.smithy); return at(s.x - 1, s.z - 1, DECK.high + 1) === ID.forge && at(s.x + 1, s.z - 1, DECK.high + 1) === ID.anvil; })());
check("census: a satellite's platform", real.satellites.every(s => at(Math.round(s.x), Math.round(s.z), s.top) === ID.basalt_brick));
check("census: the causeway runs out over the lava", at(Math.round(40 * Math.cos(real.causeway)), Math.round(40 * Math.sin(real.causeway)), 2) === ID.basalt_brick);
check("census: the sea is lava round the island", [[FOOT.radius + 6, 0], [-(FOOT.radius + 6), 0], [0, FOOT.radius + 6], [0, -(FOOT.radius + 6)]].some(([dx, dz]) => at(dx, dz, -1) === ID.lava_8));

console.log("places spot", JSON.stringify(spot));
check("places: a spot on the causeway, in sight of the spire", !!spot && Math.hypot(spot.x - mid.x, spot.z - mid.z) <= CITY_REACH && spot.y === SEA_Y + FOOT.top + 1 && world.getBlock(Math.floor(spot.x), Math.floor(spot.y) - 1, Math.floor(spot.z)) === ID.basalt_brick);
console.log(failed ? `${failed} spire checks FAILED` : "all spire checks passed");
process.exit(failed ? 1 : 0);
