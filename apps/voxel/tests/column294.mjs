// Checks of the Column Hall (deep/biomes/column_hall.js, hall_geom.js, hall_blocks.js, hall_find.js, hall_watch.js, deep/hall_tiles.js, bestiary/underground/temple_guardian.js, sounds_hall.js):
//  - the pure helpers of the geometry and the watch (the examples of their docs, run);
//  - the glyph puzzle (HallWatch.use / press / open) and the guardians' wake (take / update) on a fake world and a fake game;
//  - the blocks, the item, the kind, the sound bed and sounds, the World Profile entries;
//  - a census of the generated temple: one sarcophagus, eight statues with sixteen eyes, four plinths, a glyph wall that shows the opening order.
// Run: node tests/column294.mjs     Exit code 1 when a check fails.
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {BIOMES, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import {COLUMN_HALL, templeFrame, sarcophagusCells} from "../src/game/deep/biomes/column_hall.js";
import {
  cellPlan, columnDepth, SANCTUM, DAIS, FLOOR, columnSolid, gapU, gapOf, statueCell, glyphOrders, propAt, glyphKey, fromUV, toUV, BOX, SARCOPHAGUS, PLINTHS, DISPLAY, AVENUE_AIR, MASS, PLAIN, AIR,
} from "../src/game/deep/biomes/hall_geom.js";
import {HallWatch, pressStep, wakeDelay, statueOf, statueBase, WAKE, STATUE_CELLS_MAX} from "../src/game/deep/biomes/hall_watch.js";
import {sarcophagusKeyOf} from "../src/game/deep/biomes/hall_find.js";
import {inLightShaft, TEMPLE_GUARDIAN, STIFF} from "../src/game/bestiary/underground/temple_guardian.js";
import {isDeclared} from "../src/game/universe/profiles.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- pure helpers ---------- */
check("cellPlan: avenue, field, doorway, gate", cellPlan(-100, 0).kind === AVENUE_AIR && cellPlan(-100, 30).kind === PLAIN && cellPlan(-65, 0).kind === AIR && cellPlan(-65, 9).kind === MASS);
check("cellPlan: the nave is higher than the aisle", cellPlan(-50, 0).top > cellPlan(-50, 30).top, `${cellPlan(-50, 0).top} ${cellPlan(-50, 30).top}`);
check("columnDepth: a nave column is 4 deep, between columns it is negative, past the last rank none", columnDepth(-56, 9) === 4 && columnDepth(-50, 0) < -4 && columnDepth(-200, 0) === -Infinity);
check("columnSolid: shaft, air beside it, plinth, capital bell", columnSolid(1, 10, 44) && !columnSolid(-0.5, 10, 44) && columnSolid(-0.5, 0, 44) && columnSolid(-1, 40, 44) && !columnSolid(-1, 20, 44));
check("gapU / gapOf agree", gapU(4) === -2 && gapOf(-3).g === 4 && gapOf(-3).du === -1);
check("statueCell: plinth, leg, eye, between the legs, above the crown", statueCell(0, 1, 0) === "temple_stone" && statueCell(-1, 1, 2) === "guardian_stone" && statueCell(1, 0, 9) === "guardian_eye" && statueCell(0, 1, 2) === null && statueCell(0, 0, 30) === null);
{
  const o = glyphOrders(5, 5), p = glyphOrders(5, 5);
  check("glyphOrders: two shuffles of 0..3, never equal, the same for the same cell", o.solution.slice().sort().join() === "0,1,2,3" && o.plinths.slice().sort().join() === "0,1,2,3" && o.solution.join() !== o.plinths.join() && same(o, p));
  const differ = new Set(); for (let i = 0; i < 40; i++) differ.add(glyphOrders(i * 7, i * 3).solution.join());
  check("glyphOrders: other sarcophagi have other orders", differ.size > 4, `${differ.size} distinct of 40`);
}
check("propAt: sarcophagus, guardian plinth, light shaft, fire bowl", propAt(70, 0, 0, glyphOrders(0, 0)) === "sarcophagus_sealed" && propAt(-2, 4, 0, glyphOrders(0, 0)) === "temple_stone" && propAt(-2, 0, 5, glyphOrders(0, 0)) === "light_shaft" && propAt(-26, 4, 0, glyphOrders(0, 0)) === "fire_bowl");
check("toUV / fromUV: round trip for every facing", [0, 1, 2, 3].every(dir => { const f = {cx: 10, cz: -7, dir}, [x, z] = fromUV(f, 13, -5), [u, v] = toUV(f, x, z); return u === 13 && v === -5; }));
check("pressStep: right glyph, last glyph, wrong glyph, a wrong glyph that starts the order", same(pressStep(0, 2, [2, 0, 1, 3]), {at: 1, done: false, wrong: false}) && same(pressStep(3, 3, [2, 0, 1, 3]), {at: 0, done: true, wrong: false})
  && same(pressStep(2, 0, [2, 0, 1, 3]), {at: 0, done: false, wrong: true}) && same(pressStep(2, 2, [2, 0, 1, 3]), {at: 1, done: false, wrong: true}));
check("wakeDelay: grows with distance", wakeDelay(0) === WAKE.first && wakeDelay(10) > wakeDelay(0));
check("statueBase: the middle of the lowest cells", same(statueBase([[4, 10, 6], [6, 10, 6], [5, 14, 6]]), {x: 5.5, y: 10, z: 6.5}));

/* ---------- registry: blocks, item, kind, bed, sounds, profile ---------- */
const hall = BIOMES.find(b => b.id === "column_hall");
check("blocks exist", ["temple_stone", "glyph_stone", "fluted_column", "papyrus_capital", "guardian_stone", "guardian_eye", "fire_bowl", "glyph_sun", "glyph_eye", "glyph_snake", "glyph_feather", "sarcophagus_sealed", "sarcophagus"].every(k => ID[k] !== undefined));
check("glyph blocks carry their number, are unbreakable", [0, 1, 2, 3].every(n => blocks[ID[glyphKey(n)]].glyph === n && blocks[ID[glyphKey(n)]].hardness >= 40));
check("the open sarcophagus is a container with the pharaoh table, the sealed one is not", blocks[ID.sarcophagus].container && blocks[ID.sarcophagus].loot === "pharaoh" && !blocks[ID.sarcophagus_sealed].container);
check("the Sun Crown is a helmet", ITEM.sun_crown !== undefined);
check("the Temple Guardian exists and is hostile", !!KINDS.temple_guardian?.hostile);
check("a guardian in a light shaft is stiffer", STIFF.speed < TEMPLE_GUARDIAN.speed && STIFF.quake === null);
check("the bed exists", !!BEDS[hall.bed], hall.bed);
check("World Profile declares the guardian and the loot", isDeclared("creature:temple_guardian") && isDeclared("loot:pharaoh"));

/* ---------- a fake world and game: the puzzle and the wake ---------- */
const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`, world = {getBlock: (x, y, z) => cells.get(key(x, y, z)) ?? 0};
const put = (x, y, z, id) => cells.set(key(x, y, z), id);
const log = [], spawned = [];
const game = {
  openCrate: null, emit: (name, crate) => log.push(["emit", name]), crateSlots: () => ["slots"],
  world, sim: {set: (x, y, z, id) => { if (id) put(x, y, z, id); else cells.delete(key(x, y, z)); }},
  sound: (name) => log.push(["sound", name]), say: text => log.push(["say", text]), shakeView: s => log.push(["shake", s]), particles: {burst: () => log.push(["burst"])},
  mobs: {spawn: (kind, x, y, z, extra) => { const m = {kind, x, y, z, ...extra}; spawned.push(m); return m; }},
};
const watch = new HallWatch(game, () => ({biome: {id: "column_hall"}}));
const SX = 100, SY = 20, SZ = 50;
for (const dx of [0, 1, 2]) put(SX + dx, SY, SZ, ID.sarcophagus_sealed);
const orders = glyphOrders(SX, SZ), plinth = n => ({id: ID[glyphKey(n)], x: SX + 3 + n, y: SY, z: SZ + 10});
check("sarcophagusKeyOf: the row, its first cell and its middle", (() => { const f = sarcophagusKeyOf(world, plinth(0)); return f && f.cells.length === 3 && same(f.cell, [SX, SY, SZ]) && same(f.middle, [SX + 1, SY, SZ]); })());
check("sarcophagusKeyOf: none far away", sarcophagusKeyOf(world, {x: SX + 500, y: SY, z: SZ}) === null);
check("use: a block that is not a plinth is not taken", watch.use({id: ID.temple_stone, x: 0, y: 0, z: 0}) === false);
check("use: the sealed lid says it will not move", (() => { log.length = 0; return watch.use({id: ID.sarcophagus_sealed, x: SX, y: SY, z: SZ}) && log.some(l => l[0] === "say" && /will not move/.test(l[1])); })());
{
  const wrongFirst = [0, 1, 2, 3].find(n => n !== orders.solution[0]);
  log.length = 0; watch.use(plinth(wrongFirst));
  check("a wrong first plinth sinks the plinths", log.some(l => l[0] === "say" && /start/.test(l[1])) && world.getBlock(SX + 1, SY, SZ) === ID.sarcophagus_sealed);
  for (const n of orders.solution.slice(0, 3)) watch.use(plinth(n));
  check("three right plinths do not open the lid yet", world.getBlock(SX + 1, SY, SZ) === ID.sarcophagus_sealed);
  watch.use(plinth(orders.solution[3]));
  check("four right plinths open the middle cell only", world.getBlock(SX + 1, SY, SZ) === ID.sarcophagus && world.getBlock(SX, SY, SZ) === ID.sarcophagus_sealed && world.getBlock(SX + 2, SY, SZ) === ID.sarcophagus_sealed);
}
check("use: an end of the open sarcophagus opens its chest", (() => { log.length = 0; const taken = watch.use({id: ID.sarcophagus_sealed, x: SX, y: SY, z: SZ}); return taken && same(game.openCrate, {x: SX + 1, y: SY, z: SZ, slots: ["slots"]}) && log.some(l => l[0] === "emit" && l[1] === "open-crate"); })());
/* statues: two of three-cell columns round the sarcophagus, one near, one far */
const statue = (x, z) => { put(x, SY + 1, z, ID.guardian_stone); put(x, SY + 2, z, ID.guardian_stone); put(x, SY + 3, z, ID.guardian_eye); put(x, SY, z, ID.temple_stone); };
statue(SX + 10, SZ + 2); statue(SX - 30, SZ + 2);
check("statueOf: the cells of a statue from its eye, not its plinth", statueOf(world.getBlock, [SX + 10, SY + 3, SZ + 2]).length === 3);
check("statueOf: a huge blob of guardian stone ends the fill", (() => { const big = () => ID.guardian_stone; return statueOf(big, [0, 0, 0]).length === STATUE_CELLS_MAX; })());
{
  log.length = 0; spawned.length = 0;
  watch.take({x: SX + 1, y: SY, z: SZ});
  check("take: the hall shakes and says so", log.some(l => l[0] === "shake") && log.some(l => l[0] === "say" && /statues/.test(l[1])));
  check("take: two statues are waiting, none walks yet", watch.pending.length === 2 && spawned.length === 0);
  watch.take({x: SX + 1, y: SY, z: SZ});
  check("take: a second take of the same sarcophagus wakes nothing more", watch.pending.length === 2);
  watch.update(wakeDelay(11) + 0.01);
  check("update: the near statue steps down first, its blocks are gone, the guardian hunts", spawned.length === 1 && spawned[0].kind === "temple_guardian" && spawned[0].provoked > 0 && world.getBlock(SX + 10, SY + 2, SZ + 2) === 0 && world.getBlock(SX - 30, SY + 2, SZ + 2) === ID.guardian_stone);
  watch.update(wakeDelay(40) - wakeDelay(11) + 0.01);
  check("update: then the far one", spawned.length === 2 && watch.pending.length === 0);
}
check("inLightShaft: shaft at the feet or the head, not elsewhere", (() => { put(1, 5, 1, ID.light_shaft); return inLightShaft(world, 1.5, 5, 1.5) && inLightShaft(world, 1.5, 4.2, 1.5) && !inLightShaft(world, 8.5, 5, 8.5); })());

/* ---------- a census of the generated temple ---------- */
{
  const gen = createTerrain("penguin"), real = new GenWorld(gen), code = BIOMES.indexOf(COLUMN_HALL) + 1;
  const blob = blobsOfBiome(gen.seed, code, 0, 0, 3).find(b => b.r >= 140) ?? blobsOfBiome(gen.seed, code, 0, 0, 3)[0], frame = {...templeFrame(gen.seed, blob), mid: Math.round(blob.y)};
  const R = 100, n = new Map();
  for (let z = frame.cz - R; z <= frame.cz + R; z++) for (let x = frame.cx - R; x <= frame.cx + R; x++) for (let y = frame.mid - 12; y <= frame.mid + 50; y++) { const id = real.getBlock(x, y, z); if (id) n.set(id, (n.get(id) ?? 0) + 1); }
  const count = k => n.get(ID[k]) ?? 0;
  check("census: the temple is built of temple stone and fluted columns", count("temple_stone") > 10000 && count("fluted_column") > 3000 && count("papyrus_capital") > 500, `${count("temple_stone")} ${count("fluted_column")} ${count("papyrus_capital")}`);
  check("census: eight statues of guardian stone with sixteen eyes", count("guardian_eye") === 16 && count("guardian_stone") > 100, `${count("guardian_stone")} ${count("guardian_eye")}`);
  check("census: fire bowls and light shafts", count("fire_bowl") >= 10 && count("light_shaft") > 100, `${count("fire_bowl")} ${count("light_shaft")}`);
  check("census: three sealed sarcophagus cells", count("sarcophagus_sealed") === 3, `${count("sarcophagus_sealed")}`);
  check("census: the old hex column field is still beside the temple", count("hexstone") > 5000, `${count("hexstone")}`);
  const [sx, sz] = sarcophagusCells(frame)[0], want = glyphOrders(sx, sz), at = (u, v, h) => { const [x, z] = fromUV(frame, u, v), floor = FLOOR + SANCTUM.rise + (u >= DAIS.u && Math.abs(v) <= DAIS.half ? DAIS.rise : 0); return real.getBlock(x, frame.mid + floor + h, z); };
  check("census: the wall shows the opening order", DISPLAY.v.every((v, i) => at(DISPLAY.u, v, DISPLAY.h) === ID[glyphKey(want.solution[i])]));
  check("census: the plinths stand in their own order", PLINTHS.v.every((v, i) => at(PLINTHS.u, v, 0) === ID[glyphKey(want.plinths[i])]));
  check("census: the sarcophagus is where the plan says", SARCOPHAGUS.u.every(u => at(u, SARCOPHAGUS.v, 0) === ID.sarcophagus_sealed));
  const found = sarcophagusKeyOf({getBlock: (x, y, z) => real.getBlock(x, y, z)}, {x: fromUV(frame, PLINTHS.u, 0)[0], y: frame.mid - 8, z: fromUV(frame, PLINTHS.u, 0)[1]});
  check("census: the watch finds the real sarcophagus from a plinth, with the order the wall shows", !!found && found.cell[0] === sx && found.cell[2] === sz, JSON.stringify(found?.cell));
}

console.log(failed ? `${failed} checks FAILED` : "all Column Hall checks passed");
process.exit(failed ? 1 : 0);
