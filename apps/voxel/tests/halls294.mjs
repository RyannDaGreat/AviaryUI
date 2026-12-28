// Checks of the Buried Halls, the lost city (deep/biomes/halls.js, halls_layout.js, halls_kit.js; the Hollow King, enemies/halls.js):
//  A. the layout as a pure function: every column is well formed, the city has its landmarks, the rotation maps are inverse;
//  B. the real generator: the city stands at the Places spot (gate, colossi, hall, throne seal, ward fires, forge lava, vault traps) and its traps answer
//     the dungeon trap rules (a plate fires the dart walls of its row, the idol plinth sets off both boulder gates);
//  C. the Hollow King: the ward cuts his damage while a brazier burns, and he spawns only on his seal.
// Run: node tests/halls294.mjs     Exit code 1 when a check fails.
import {BIOMES, biomeAt} from "../src/game/deep/biomes/index.js";
import {NOOKS} from "../src/game/deep/biomes/nooks.js";
import {BURIED_HALLS, cityHash, cityTurn, designPoint} from "../src/game/deep/biomes/halls.js";
import {FULL, cityColumn, cityOf, newColumn, lanesOf, daisAt} from "../src/game/deep/biomes/halls_layout.js";
import {S, P, SP, PROPS, SPAWN_KINDS, toFrame, fromFrame, specialKey, blockOf, matBlock, M, CITY_KEYS} from "../src/game/deep/biomes/halls_kit.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {triggered} from "../src/game/dungeons/traps/table.js";
import {wardDamage, wardFires} from "../src/game/enemies/halls.js";
import {ENEMIES, spawnGate} from "../src/game/enemies/index.js";
import {KINDS} from "../src/game/mobs.js";
import {ID, blocks} from "../src/game/blocks.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {CS} from "../src/game/constants.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---- A. the layout ---- */
const code = BIOMES.indexOf(BURIED_HALLS);
check("registered as the fourth nook, group and row weight unchanged (no other nook moves)", NOOKS.indexOf(BURIED_HALLS) === 3 && BURIED_HALLS.place.group === "mo_nook" && BURIED_HALLS.place.weight === 1 && code > 0);
check("every rotation maps back", [0, 1, 2, 3].every(r => { const [dx, dz] = fromFrame(r, 7, -3); const [u, v] = toFrame(r, dx, dz); return u === 7 && v === -3; }));
check("a dart facing -u fires west in an unturned city and north in a city turned a quarter", specialKey(S.DART + 3, 3, 0) === "dg_anvil_dart_w" && specialKey(S.DART + 3, 3, 1) === "dg_anvil_dart_n");
check("every special, prop and material names a block that exists", [...CITY_KEYS].every(k => ID[k] !== undefined) && Object.values(M).every(m => matBlock(m, 0.5, 3, 4, 4) > 0), CITY_KEYS.filter(k => ID[k] === undefined).join());
check("every spawn kind is a creature of the game", SPAWN_KINDS.slice(1).every(k => ENEMIES[k] || KINDS[k]), SPAWN_KINDS.join());
check("a hash gives the same turn", cityTurn(cityHash(1, 100, 200)) === cityTurn(cityHash(1, 100, 200)) && [0, 1, 2, 3].includes(cityTurn(cityHash(1, 100, 200))));
const lanes = lanesOf(99, 8);
check("the plate room's lane wanders at most a cell a row, inside the room", lanes.every((u, i) => u >= 31 && u <= 40 && (!i || Math.abs(u - lanes[i - 1]) <= 1)), lanes.join());

const L = cityOf(777), o = newColumn(), stats = {on: 0, bad: [], spawns: {}, props: {}, seals: 0, keydoors: 0, plates: 0, darts: 0, boulders: 0, blades: 0, lava: 0, lid: 0, fires: 0, chests: 0};
for (let v = -130; v <= 76; v++) for (let u = -58; u <= 58; u++) {
  cityColumn(u, v, L, o);
  if (!o.on) continue;
  stats.on++;
  if (o.air > o.top && o.top !== FULL) stats.bad.push(`air over top at ${u},${v}`);
  if (o.rise > o.air && o.air > 0) stats.bad.push(`rise over air at ${u},${v}`);
  if (o.sn && o.sb === S.NONE) stats.bad.push(`special without a block at ${u},${v}`);
  if (o.prop && !PROPS[o.prop]) stats.bad.push(`unknown prop at ${u},${v}`);
  if (o.sp) stats.spawns[o.sp] = (stats.spawns[o.sp] ?? 0) + 1;
  if (o.sb === S.SEAL) { stats.seals++; if (!(o.sp === SP.KING && o.ph === o.sq + 1)) stats.bad.push(`the seal is not under the king at ${u},${v}`); }
  if (o.sb === S.KEYDOOR) stats.keydoors++;
  if (o.sb === S.PLATE) stats.plates++;
  if (o.sb >= S.DART && o.sb < S.DART + 4) stats.darts++;
  if (o.sb >= S.BOULDER && o.sb < S.BOULDER + 4) stats.boulders++;
  if (o.sb === S.BLADE) stats.blades++;
  if (o.lava) stats.lava++;
  if (o.lid) stats.lid++;
  if (o.prop === P.FIRE) stats.fires++;
  if ([P.CHEST, P.GILDED, P.RELIC, P.KEY].includes(o.prop)) stats.chests++;
}
check("every column of the design is well formed", stats.bad.length === 0, stats.bad.slice(0, 3).join("; "));
check("the city has its landmarks: one throne seal under the king, one keyhole door of 6 columns (3 wide, 2 thick), plates, darts, two boulder gates, six blades, a lava trough, a bridge",
  stats.seals === 1 && stats.keydoors === 6 && stats.plates > 40 && stats.darts >= 8 && stats.boulders === 2 && stats.blades === 6 && stats.lava >= 40 && stats.lid === 24, JSON.stringify({...stats, bad: undefined, spawns: undefined}));
check("its inhabitants: one king, shield knights, imps, mimics", stats.spawns[SP.KING] === 1 && stats.spawns[SP.ARMOUR] >= 6 && stats.spawns[SP.IMP] >= 3 && stats.spawns[SP.MIMIC] >= 3, JSON.stringify(stats.spawns));
check("the dais rises in three steps", [57, 58, 60, 62, 67].map(daisAt).join() === "0,1,2,3,3");
cityColumn(0, -66, L, o);
check("the great gate: an arch 16 high at the middle", o.on === 1 && o.top === FULL && o.air === 16, `air ${o.air}`);
cityColumn(-22, -79, L, o);
const shoulder = o.top, shoulderAir = o.air;
cityColumn(-18, -80, L, o);
check("a colossus stands in the forecourt, with a gap between its legs only at its middle", shoulder === 25 && shoulderAir === 0 && o.air === 12 && o.top === 31, `${shoulder} ${o.air} ${o.top}`);

/* ---- B. the real generator ---- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), spot = findBiomeSpot(gen, 0, 0, BURIED_HALLS);
check("a Places spot inside the city, on the avenue", !!spot && biomeAt(gen.seed, Math.floor(spot.x), spot.y, Math.floor(spot.z))?.biome === BURIED_HALLS && world.getBlock(Math.floor(spot.x), spot.y - 1, Math.floor(spot.z)) === ID.keep_tile, JSON.stringify(spot));
const cx = Math.floor(spot.x), cz = Math.floor(spot.z), rot = cityTurn(cityHash(gen.seed, cx, cz)), floorY = spot.y;
/** The world cell of a design point (u, v) and a height q over the floor. */
const cell = (u, v, q = 0) => { const [x, z] = designPoint(cx, cz, rot, u, v); return [x, floorY + q, z]; };
const blockAt = (u, v, q) => world.getBlock(...cell(u, v, q));
const keyAt = (u, v, q) => blocks[blockAt(u, v, q)].key;
check("the gate passage is air up to its arch and stone over it", [0, 5, 15].every(q => blockAt(0, -66, q) === 0) && blockAt(0, -66, 17) > 0 && blockAt(0, -66, 18) > 0 && blockAt(7, -66, 3) > 0);
check("a lamp post: stone, with a lantern on top", blockAt(8, -97, 3) > 0 && keyAt(8, -97, 4) === "lantern");
check("the avenue is keep tile, and the forecourt a chequer of slate and polished stone", keyAt(0, -90, -1) === "keep_tile" && [keyAt(20, -90, -1), keyAt(22, -90, -1)].sort().join() === "polished,slate_tile");
check("a colossus: a gold belt, and a fire on its head", keyAt(14, -83, 14) === "gold_plate" && keyAt(18, -80, 31) === "campfire", `${keyAt(14, -83, 14)} ${keyAt(18, -80, 31)}`);
check("the Great Hall: pillars hold the roof, the carpet runs up the nave, the portico beam is trimmed", keyAt(8, 32, 10) === "keep_brick" && keyAt(0, 35, 0) === "carpet_red" && blockAt(0, 35, 22) > 0 && blockAt(0, 35, 21) === 0);
check("the throne hall: a gold dais, a seal under the king's spawn", keyAt(0, 63, 2) === "seal_vault" && keyAt(3, 63, 2) === "gold_plate" && keyAt(0, 66, 3) === "gold_plate");
check("the ward: four fires round the dais, no other fire within reach of it", [[6, 63], [-6, 63], [6, 56], [-6, 56]].every(([u, v]) => keyAt(u, v, 3) === "campfire") && wardFires(world, ...cell(0, 63, 3)) === 4, `${wardFires(world, ...cell(0, 63, 3))} fires`);
check("a key chest on the dais; a keyhole door in the vault wall", keyAt(-9, 66, 3) === "dg_chest_key" && [35, 36, 37].every(u => [24, 25].every(v => [0, 3].every(q => keyAt(u, v, q) === "dg_anvil_keydoor"))));
check("the forge: a trough of lava, an iron floor, a bridge", keyAt(-37, 40, -2) === "lava_8" && keyAt(-37, 40, -4) === "iron_plate" && keyAt(-37, 44, -1) === "iron_plate" && blockAt(-37, 44, 0) === 0);

/* the vault, by the dungeon's own trap rules */
let plate = null;
for (let u = 31; u <= 41 && !plate; u++) if (keyAt(u, 28, -1) === "dg_anvil_plate") plate = [u, 28];
check("the plates room has plates, and a lane without one", !!plate && [31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41].some(u => keyAt(u, 28, -1) !== "dg_anvil_plate"));
const fired = plate ? triggered(world, ...cell(plate[0], plate[1], -1)) : [];
check("a plate sets off the dart walls of its row (both sides, head and chest height)", fired.filter(f => f[3].type === "dart").length === 4, `${fired.length}`);
const [px, py, pz] = cell(36, 62, 0);
check("the idol plinth stands between the gates and sets off both boulder gates (two rows each)", keyAt(36, 62, 0) === "dg_anvil_plinth_idol" && triggered(world, px, py, pz).filter(f => f[3].type === "boulder").length === 4);
check("the pit: crumbling tiles on a bridge, spikes below", keyAt(36, 40, -1) === "dg_anvil_crumble" && blockAt(36, 40, -2) === 0 && keyAt(36, 40, -3) === "dg_spikes_old" && blockAt(33, 40, -1) === 0);
check("the blades hang from the roof of their gallery", ["dg_anvil_blade_x", "dg_anvil_blade_z"].includes(keyAt(36, 51, 6)) && blockAt(36, 51, 5) === 0);

/* the spawn points the generator reports */
const [kx, , kz] = cell(0, 63, 3), colX = Math.floor(kx / CS), colZ = Math.floor(kz / CS), y0 = Math.floor((floorY - 16) / CS) * CS, y1 = y0 + 3 * CS;
const spawns = gen.generateDeep(colX, colZ, y0, y1).spawns, king = spawns.find(s => s.kind === "hollow_king");
check("the generator reports the Hollow King on his seal, and the spawn gate lets him come", !!king && king.x === kx && king.y === floorY + 3 && king.z === kz && spawnGate(world, king), JSON.stringify(king));

/* ---- C. the Hollow King ---- */
check("the ward cuts a blow to a twelfth while a fire burns, and not at all without", wardDamage(10, 0) === 10 && wardDamage(10, 1) < 1);
check("the king is a boss on a vault seal, with a Field Guide line of at most twelve words", ENEMIES.hollow_king.def.boss === true && ENEMIES.hollow_king.def.seal === "seal_vault" && ENEMIES.hollow_king.def.note.split(/\s+/).length <= 12);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Buried Halls checks passed");
