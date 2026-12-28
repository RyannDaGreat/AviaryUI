// Checks of the Flooded Caves (deep/biomes/drowned*.js, bestiary/underground/flooded.js):
//  - the pure helpers (the examples of their docs, run) and the palette (every block the props can place is in DROWNED_KEYS);
//  - the layout: the rooms and tubes are one open system, the camp is on a dry shore, air domes stand over the water;
//  - the generated lens: the set pieces (ship, bell, camp, cache, vault) stand where the layout says, rope line cells exist, the creature cells are water;
//  - the creatures (kinds, profiles, damage factors, lure light), the Places spot, the demo start and the Warp keyword.
// Run: node tests/drowned294.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {KINDS} from "../src/game/mobs.js";
import {ITEM} from "../src/game/items.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {LENSES} from "../src/game/deep/biomes/kit.js";
import {lensMiddle} from "../src/game/deep/biomes/silk_geom.js";
import {layoutOf, columnShape, holesOf, pathLegs, pathDirection, streamOf, ZONE, WATER_REL} from "../src/game/deep/biomes/drowned_layout.js";
import {KEYS, blockFor, creatureCells, isNode} from "../src/game/deep/biomes/drowned_props.js";
import {DROWNED_KEYS} from "../src/game/deep/biomes/drowned_keys.js";
import {UNDERGROUND_DEMOS} from "../src/game/deep/biomes/demos.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {MORAY, ANGLER, outFactor, restFactor, lureLevel, unit} from "../src/game/bestiary/underground/flooded.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {tagsOf} from "../src/game/warp/tags.js";
import {surroundings} from "../src/game/physics.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- pure helpers and the palette ---------- */
check("outFactor: more while a moray is out of its hole", outFactor("strike") === MORAY.outHit && outFactor("back") === MORAY.outHit && outFactor("hide") === 1 && outFactor("tell") === 1);
check("restFactor: double while an angler rests", restFactor("rest") === ANGLER.restHit && restFactor("hunt") === 1 && restFactor("gape") === 1);
check("lureLevel: bright, a flare through the gape, dark in the bite, back through the rest", lureLevel("hunt", 0) === 1 && lureLevel("gape", 1) > 1 && lureLevel("bite", 0.5) === ANGLER.lureDark && lureLevel("rest", 1) === 1);
check("unit: a unit vector, and zero for one point", same(unit([0, 0, 0], [0, 0, -4]), [0, 0, -1]) && same(unit([1, 1, 1], [1, 1, 1]), [0, 0, 0]));
const palette = new Set(DROWNED_KEYS), missing = [];
for (const key of Object.keys(KEYS)) for (const wet of [false, true]) { const name = blocks[blockFor(key, wet)].key; if (name !== "air" && !palette.has(name)) missing.push(`${key}${wet ? "~wet" : ""}=${name}`); }
check("palette: every block the props can place is in DROWNED_KEYS", missing.length === 0, missing.join(" "));
check("palette: the bed and wall blocks of drowned.js wall() are listed (clay and gravel are in every layer's own palette)", [ID.sand, ID.slate, ID.stone_brick, ID.mossy_brick, ID.deep_brick, ID.chalk_brick].every(id => palette.has(blocks[id].key)));

/* ---------- the layout ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), code = BIOMES.findIndex(b => b.id === "drowned_galleries") + 1;
check("registered: id, layer, place first, a blurb, probes and lookAt, no stalactite signature", code > 0 && BIOMES[code - 1].layer === "flooded" && BIOMES[code - 1].place.first === true && !!BIOMES[code - 1].blurb && !!BIOMES[code - 1].probes && !!BIOMES[code - 1].lookAt && !BIOMES[code - 1].signature);
const free = blobsOfBiome(gen.seed, code, 0, 0, 6).map(blob => ({blob, m: lensMiddle(LENSES.warp(gen.seed), blob.x, blob.z)})).map(({blob, m}) => ({mid: Math.round(blob.y), L: layoutOf(gen.seed, {cx: Math.floor(m.x), cz: Math.floor(m.z)})}));
const {mid, L} = free[1];
check("layoutOf: the same twice, seven rooms or more, tubes, three rope lines, the sets", layoutOf(gen.seed, {cx: L.frame.cx, cz: L.frame.cz}) === L && L.rooms.length >= 7 && L.tubes.length >= 6 && L.ropes.length === 3 && ["ship", "bell", "camp", "cache", "cutEnd"].every(k => !!L.sets[k]), `${L.rooms.length} rooms ${L.tubes.length} tubes`);
const at = (s, lump = 0) => columnShape(L, s.x, s.z, lump);
check("columnShape: every set piece stands in open water-or-air, the bell room has an air dome over the water", [L.sets.ship, L.sets.bell, L.sets.camp, L.sets.cache].every(s => !!at(s)) && at(L.sets.bell).roof > WATER_REL + 2, `bell roof ${at(L.sets.bell)?.roof}`);
check("the camp stands on a dry shore: its floor is over the water level", at(L.sets.camp).floor >= WATER_REL, `camp floor ${at(L.sets.camp).floor} water ${WATER_REL}`);
const holes = holesOf({x: 0, z: 0, R: 20, floor: -30, edge: -24, roof: -4, flat: 0.5, dome: 0.4}, 3, 1);
check("holesOf: n holes, each running out through the wall", holes.length === 3 && holes.every(h => Math.hypot(h.x1, h.z1) > 20));
check("creatureCells: a moray per hole (11) and the anglers in the abyss and the wreck cavern", creatureCells(L, mid).filter(c => c.kind === "moray").length === L.holes.length && L.holes.length === 11 && creatureCells(L, mid).filter(c => c.kind === "cave_angler").length === 2, JSON.stringify(creatureCells(L, mid).filter(c => c.kind === "cave_angler")));

/* ---------- the generated lens ---------- */
const keyAt = (x, y, z) => blocks[world.getBlock(x, y, z)].key;
const count = (p, half, test) => { let n = 0; for (let x = p.x - half; x <= p.x + half; x++) for (let z = p.z - half; z <= p.z + half; z++) for (let y = mid - 70; y <= mid + 20; y++) if (test(keyAt(x, y, z))) n++; return n; };
const ship = count(L.sets.ship, 22, k => /planks|oak_log|bog_planks/.test(k)), bell = count(L.sets.bell, 6, k => k === "copper_verdigris"), vault = count(L.rooms.find(r => r.zone === ZONE.vault), 14, k => /chest|brick/.test(k));
check("ship: hull planks and logs", ship >= 400, `${ship} cells`);
check("bell: a verdigris dome", bell >= 60, `${bell} cells`);
check("vault: chests and bricks", vault >= 40, `${vault} cells`);
check("camp: crates, a barrel and a fire on dry ground", count(L.sets.camp, 5, k => k === "crate" || k === "barrel" || k === "campfire") >= 3);
check("rope: the first rope line has corners, and each is a node", L.ropes[0].pts.every(p => isNode(L, p.x, p.z)) && L.ropes[0].pts.length >= 3);
let ropeCells = 0;
for (const p of L.ropes[0].pts) for (let y = mid - 70; y <= mid + 20; y++) if (/^rope_rail/.test(keyAt(p.x, y, p.z))) ropeCells++;
check("rope: a rail lies on the floor under every corner", ropeCells >= L.ropes[0].pts.length, `${ropeCells} rail cells at ${L.ropes[0].pts.length} corners`);
let wetEel = 0;
for (const c of creatureCells(L, mid)) if (blocks[world.getBlock(c.x, c.y, c.z)].liquid === "water") wetEel++;
check("creature cells are water cells", wetEel === creatureCells(L, mid).length, `${wetEel} of ${creatureCells(L, mid).length}: ${JSON.stringify(creatureCells(L, mid).filter(c => blocks[world.getBlock(c.x, c.y, c.z)].liquid !== "water").map(c => [c.kind, c.x, c.y, c.z, keyAt(c.x, c.y, c.z)]))}`);

/* ---------- creatures, Places, demo, keyword ---------- */
check("kinds: moray and cave_angler exist, hostile swimmers, declared in the world profile", ["moray", "cave_angler"].every(k => !!KINDS[k] && KINDS[k].hostile && KINDS[k].water && isDeclared(`creature:${k}`)));
check("drops are items that exist", ["moray", "cave_angler"].every(k => KINDS[k].drops.every(([item]) => ITEM[item] !== undefined)));
const spot = findBiomeSpot(gen, 0, 0, BIOMES[code - 1]);
check("Places: a spot in the biome", !!spot && Number.isFinite(spot.x), JSON.stringify(spot));
const demo = UNDERGROUND_DEMOS.find(d => d.id === "drowned_galleries");
check("demo: the text names the bell, the ship and the vault", !!demo && ["bell", "ship", "vault"].every(w => demo.blurb.includes(w)));
check("Warp keywords: cave diving, shipwreck, moray and anglerfish find the Flooded Caves", ["cave diving", "shipwreck", "moray", "anglerfish"].every(w => tagsOf({id: "deep_drowned_galleries", label: "Flooded Caves"}).includes(w)), tagsOf({id: "deep_drowned_galleries", label: "Flooded Caves"}));

/* ---------- currents ---------- */
check("pathDirection: along each leg", same(pathDirection(pathLegs([{x: 0, z: 0}, {x: 10, z: 0}, {x: 10, z: 5}]), 12), [0, 1]) && same(pathDirection(pathLegs([{x: 0, z: 0}, {x: 10, z: 0}]), 3), [1, 0]));
const flowTube = {a: 4, ch: [-12, -12], flow: 2, path: pathLegs([{x: 0, z: 0}, {x: 20, z: 0}])};
check("streamOf: along the path inside the tube, null outside it or off its height", same(streamOf({tubes: [flowTube]}, 0, 5, -12, 1), [2, 0]) && streamOf({tubes: [flowTube]}, 0, 5, -12, 9) === null && streamOf({tubes: [flowTube]}, 0, 5, 3, 1) === null && same(streamOf({tubes: [{...flowTube, flow: -2}]}, 0, 5, -12, 1), [-2, 0]));
const p2 = L.tubes.find(tb => tb.id === "p2"), p2mid = p2.path.legs[1], mx = Math.round((p2mid.seg[0] + p2mid.seg[2]) / 2), mz = Math.round((p2mid.seg[1] + p2mid.seg[3]) / 2), p2y = mid + Math.round(p2.ch[0] + (p2.ch[1] - p2.ch[0]) * 0.5);
const flow = streamOf(L, mid, mx, p2y, mz);
check("p2 runs toward the wreck cavern: a current of 1.8 blocks per second along its leg", !!flow && Math.abs(Math.hypot(...flow) - 1.8) < 1e-9, JSON.stringify(flow));
check("biome.stream gives the same current from a lens hit, null in the camp room", same(BIOMES[code - 1].stream(gen.seed, {code, mid}, mx, p2y, mz), flow) && BIOMES[code - 1].stream(gen.seed, {code, mid}, L.sets.camp.x, mid + 10, L.sets.camp.z) === null);
const fakeWorld = {getBlock: () => ID.water_8, streamAt: (x, y, z) => [x, z]}, body = {x: 3.5, y: 10, z: 4.5, w: 0.6, h: 1.8, onGround: false};
check("physics surroundings: world.streamAt gives the stream of a swimmer, and none without the hook", same(surroundings(fakeWorld, body).stream, [3, 4]) && surroundings({getBlock: () => ID.water_8}, body).stream === null);

console.log(failed ? `${failed} check(s) FAILED` : "all Flooded Caves checks passed");
process.exit(failed ? 1 : 0);
