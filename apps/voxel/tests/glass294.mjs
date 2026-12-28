// Checks of the Glass Hollows (deep/biomes/glass_hollows.js, glass_geom.js, glass_blocks.js, glass_tiles.js, glass_harp.js, bestiary/underground/glass.js):
//  - the pure helpers of the geometry (the examples of their docs, run);
//  - the blocks, the items, the kinds, the sound bed and notes;
//  - the harp: a note shatters the glass creature that carries it and makes the others shiver;
//  - a census of the generated lens: the Bolt, prisms, beams, harp, one chest, bridges, spires, tendrils, moat.
// Run: node tests/glass294.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {lensMiddle} from "../src/game/deep/biomes/silk_geom.js";
import {warpFor} from "../src/game/deep/biomes/field.js";
import {GLASS_HOLLOWS, hallShares, hallFloorRoof, duneRidge, spireBlock} from "../src/game/deep/biomes/glass_hollows.js";
import {rainbowGlass} from "../src/game/deep/biomes/glass_blocks.js";
import {moatDepth, spireOf, spireSolid, boltCentre, boltRadius, prismAt, harpAngle, bridgeAngles, bridgeCoords, tendrilCells, setPiece, beamKey, ARENA, MOAT, ISLAND_R, PRISMS} from "../src/game/deep/biomes/glass_geom.js";
import {heardBy, playHarp} from "../src/game/deep/biomes/glass_harp.js";
import {pitchOf} from "../src/game/bestiary/underground/glass.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {paintTiles} from "../src/game/textures.js";
import {auditBlocks, tileStats} from "./transparency_audit.mjs";
import {expectedClass} from "./transparency_rules.mjs";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- pure helpers ---------- */
check("moatDepth: the middle is deepest, the stair climbs one a block, the edges and the island are level", moatDepth(MOAT.radius) === MOAT.depth && moatDepth(MOAT.radius + 9) === 2 && moatDepth(0) === 0 && moatDepth(MOAT.radius + MOAT.half) === 0);
check("hallShares: no hall at the rim, a whole one inside, a flat arena at the heart", hallShares(0, 100).cavern === 0 && hallShares(58, 100).cavern === 1 && hallShares(58, 5).arena === 1 && hallShares(58, 100).arena === 0);
check("hallFloorRoof: the arena is flat, the moat is cut into it, a lumpless hall has dunes", same(hallFloorRoof({cavern: 1, arena: 1}, 1, 1, 10), {floor: ARENA.floor, roof: ARENA.roof}) && hallFloorRoof({cavern: 1, arena: 1}, 1, 1, MOAT.radius).floor === ARENA.floor - MOAT.depth && hallFloorRoof({cavern: 1, arena: 0}, 1, 1, 100).floor === 1);
check("duneRidge: crest at zero noise, trough at one", duneRidge(0) === 1 && duneRidge(1) === -1 && duneRidge(0.5) === 0);
const SP = {x: 0, z: 0, r: 2, top: 20, lean: [0, 0]};
check("spireSolid: the shaft, past the radius, over the tip, a lean", spireSolid(SP, 0.5, 0.5, 0) && !spireSolid(SP, 2.5, 0.5, 0) && !spireSolid(SP, 0.5, 0.5, 21) && spireSolid({...SP, lean: [3, 0]}, 2.9, 0.5, 19));
check("spireOf: a pure function of the lattice point, tint -1 or 0..7", same(spireOf({h: 5, x: 1, z: 2, r: 2}), spireOf({h: 5, x: 1, z: 2, r: 2})) && [-1, 0, 1, 2, 3, 4, 5, 6, 7].includes(spireOf({h: 5, x: 1, z: 2, r: 2}).tint));
check("spireBlock: clear glass or a prism glass, and both exist", spireBlock({tint: -1}) === "desert_glass" && spireBlock({tint: 7}) === "prism_glass_rose" && ID.prism_glass_rose > 0);
const H = {x: 0.5, z: 0.5, cx: 0, cz: 0, a0: 0};
check("boltCentre: the same every time, strays at most the wander from the heart", same(boltCentre(1, H, 9), boltCentre(1, H, 9)) && Math.abs(boltCentre(1, H, 9)[0] - 0.5) <= 3.4);
check("boltRadius: shaft, flare at the floor, crown at the roof", boltRadius(15, -6, 40) === 2.6 && boltRadius(-6, -6, 40) === 5.6 && boltRadius(40, -6, 40) === 5.1);
check("prismAt: the ring", same(prismAt({x: 0, z: 0, a0: 0}, 0), [PRISMS.ring, 0]));
check("bridges: three, bridgeCoords along and across", bridgeAngles(H).length === 3 && same(bridgeCoords({x: 0, z: 0}, 0, 10, 2), {along: 10, across: 2}) && Math.abs(harpAngle({a0: 0}) - Math.PI / 2) < 1e-9);
check("tendrilCells: connected, down only, inside the stray", [1, 2, 3, 4, 5].every(h => {
  const c = tendrilCells(h);
  return same(c[0], [0, 0, 0]) && c.length >= 5 && c.every(([x, y, z], i) => y <= 0 && Math.abs(x) <= 4 && Math.abs(z) <= 4 && (i === 0 || c.slice(0, i).some(([a, b, d]) => Math.abs(a - x) + Math.abs(b - y) + Math.abs(d - z) === 1)));
}));
const piece = setPiece(1, H);
check("setPiece: memoized, one chest, the Bolt, eight harp rods, rainbow beams, bridges", piece === setPiece(1, H) && piece.cells.filter(c => c[3] === "hoard_chest").length === 1 && piece.cells.some(c => c[3] === "storm_glass")
  && [0, 1, 2, 3, 4, 5].every(h => piece.cells.some(c => c[3] === beamKey(h))) && piece.cells.filter(c => c[3] === "fulgurite").length > 20, `${piece.cells.length} cells`);
check("setPiece: the harp's rods are eight colours, tallest first", [0, 1, 2, 3, 4, 5, 6, 7].every(n => piece.cells.some(c => c[3] === `prism_glass_${["red", "orange", "yellow", "green", "teal", "blue", "violet", "rose"][n]}`)));
check("setPiece: two scorpion guards", piece.cells.filter(c => c[3] === "spawn:glass_scorpion").length === 2);

/* ---------- the registry ---------- */
const NEW_BLOCKS = ["fused_sand", "desert_glass", "fulgurite", "storm_glass", "prism_glass_red", "prism_glass_orange", "prism_glass_yellow", "prism_glass_green", "prism_glass_teal", "prism_glass_blue", "prism_glass_violet", "prism_glass_rose"];
check("the twelve blocks exist", NEW_BLOCKS.every(k => ID[k] > 0));
check("prism glass carries a note 0..7 in order, storm glass glows, glass lets light by", NEW_BLOCKS.slice(4).every((k, i) => blocks[ID[k]].harpNote === i) && blocks[ID.storm_glass].light >= 12 && blocks[ID.desert_glass].lightBlock === 0);
check("items: the first of each kind has one", ITEM.fused_sand > 0 && ITEM.desert_glass > 0 && ITEM.fulgurite > 0 && ITEM.storm_glass > 0 && ITEM.prism_glass_red > 0);
check("the new blocks are drawn in the class their key says (translucent glass, opaque sand and fulgurite)", (() => {
  const kinds = new Map(tileStats(paintTiles()).map(s => [s.name, s.kind])), rows = auditBlocks().filter(r => NEW_BLOCKS.includes(r.key));
  const bad = rows.filter(r => (expectedClass(r.key) === "translucent") !== (blocks[r.id].alpha === "blend") || r.flags.length).map(r => `${r.key}: ${r.flags}`);
  return rows.length === NEW_BLOCKS.length && !bad.length && kinds.get("desert_glass") === "blend" && kinds.get("fused_sand") === "opaque";
})());
check("kinds: glass skink and scorpion exist, are glass, are declared, drop items that exist", ["glass_skink", "glass_scorpion"].every(k => KINDS[k]?.glass && isDeclared(`creature:${k}`) && KINDS[k].drops.every(([i]) => ITEM[i] !== undefined)));
check("the biome is Glass Hollows with a bed that exists, spawns that exist, and first priority", GLASS_HOLLOWS.name === "Glass Hollows" && !!BEDS[GLASS_HOLLOWS.bed] && GLASS_HOLLOWS.spawns.every(([k]) => !!KINDS[k]) && GLASS_HOLLOWS.place.first === true);
check("pitchOf and heardBy: a note shatters its creature, shivers another glass one, ignores the rest", pitchOf({id: 11}) === 3 && heardBy({id: 11, def: {glass: true}}, 3) === "shatter" && heardBy({id: 11, def: {glass: true}}, 5) === "shiver" && heardBy({id: 11, def: {}}, 3) === null);

/* ---------- the harp, with a fake game ---------- */
{
  const log = [], skink = {id: 11, def: {glass: true}, stunned: 0}, other = {id: 12, def: {glass: true}, stunned: 0}, wolf = {id: 11, def: {}};
  const game = {sound: n => log.push(n), particles: {burst: () => log.push("burst")}, mobs: {near: () => [skink, other, wolf], hurt: (m, amount) => log.push(`hurt ${m.id} ${amount}`)}};
  playHarp(game, {x: 0, y: 0, z: 0}, 3);
  check("playHarp: the note rings, the matching creature is hurt to death, the other shivers, the wolf is left alone", log[0] === "ug_glass_3" && log.includes("hurt 11 999") && other.stunned > 0 && skink.stunned === 0 && wolf.stunned === undefined && log.filter(l => l.startsWith("hurt")).length === 1, log.join());
  let threw = false; try { playHarp(game, {x: 0, y: 0, z: 0}, 8); } catch { threw = true; }
  check("playHarp: a note that is not on the harp throws", threw);
}

/* ---------- the generated lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen);
const code = BIOMES.indexOf(GLASS_HOLLOWS) + 1, blob = blobsOfBiome(gen.seed, code, 0, 0, 4)[0];
const middle = lensMiddle(warpFor(gen.seed), blob.x, blob.z), mid = Math.round(blob.y), cx = Math.floor(middle.x), cz = Math.floor(middle.z);
const HALF = 70, BELOW = 20, ABOVE = 52, n = new Map(), chests = [];
for (let z = cz - HALF; z <= cz + HALF; z++) for (let x = cx - HALF; x <= cx + HALF; x++) for (let y = mid - BELOW; y <= mid + ABOVE; y++) {
  const id = world.getBlock(x, y, z);
  if (!id) continue;
  n.set(id, (n.get(id) ?? 0) + 1);
  if (id === ID.hoard_chest && Math.hypot(x - cx, z - cz) < ISLAND_R) chests.push([x, y, z]);
}
const count = k => n.get(ID[k]) ?? 0;
check("census: the Bolt (storm glass), the spires (desert glass), fulgurite", count("storm_glass") > 800 && count("desert_glass") > 3000 && count("fulgurite") > 1000, `storm ${count("storm_glass")} desert ${count("desert_glass")} fulgurite ${count("fulgurite")}`);
check("census: fused sand is the floor and wall", count("fused_sand") > 50000, String(count("fused_sand")));
check("census: tinted spires and the harp use all eight prism glasses", NEW_BLOCKS.slice(4).every(k => count(k) > 50), NEW_BLOCKS.slice(4).map(k => count(k)).join());
check("census: all six rainbow beams are there", [0, 1, 2, 3, 4, 5].every(h => count(beamKey(h)) > 50), [0, 1, 2, 3, 4, 5].map(h => count(beamKey(h))).join());
check("census: one hoard chest on the island, on its floor", chests.length === 1 && chests[0][1] - mid === ARENA.floor, JSON.stringify(chests));

/* ---------- the Glass Spires: needles of rainbow glass in the Underworld ---------- */
check("rainbowGlass: red at a band start, yellow two bands up, violet just under zero, and the bands repeat", rainbowGlass(0) === "prism_glass_red" && rainbowGlass(11) === "prism_glass_yellow" && rainbowGlass(-1) === "prism_glass_violet" && rainbowGlass(35) === "prism_glass_red");
{
  const SPIRES_START = [152, -961, 519], SPAN = 45, FLOOR = 15, CEILING = 70, tint = new Set();
  let needles = 0;
  for (let z = SPIRES_START[2] - SPAN; z <= SPIRES_START[2] + SPAN; z++) for (let x = SPIRES_START[0] - SPAN; x <= SPIRES_START[0] + SPAN; x++) for (let y = SPIRES_START[1] - FLOOR; y <= SPIRES_START[1] + CEILING; y++) {
    const id = world.getBlock(x, y, z);
    if (blocks[id]?.key.startsWith("prism_glass_")) { needles++; tint.add(blocks[id].key); }
  }
  check("census: the Glass Spires needles are rainbow glass in at least five colours", needles > 200 && tint.size >= 5, `${needles} cells, ${tint.size} colours`);
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all glass checks passed");
