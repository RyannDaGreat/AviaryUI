// The camps of the cave folk as the deep generator builds them (deep/folk/site.js, deep/decorate.js, deep/index.js). Without a browser.
//  - a camp of the seed's Fossil Gallery stands where the census found it: post with its lamp, stall, trader and guards on open floor;
//  - its people come out of deep.generate as gnome spawn records (trader with a folk shop, guards flagged), the same from any slab range;
//  - the blocks of a column do not depend on the range asked for (slab independence);
//  - startsCamp is rare and a pure function.
// Run: node tests/folk_site.mjs     Exit code 1 when a check fails.
import {ID} from "../src/game/blocks.js";
import {CS, colIndex} from "../src/game/constants.js";
import {createTerrain} from "../src/game/terrain.js";
import {CAMPS} from "../src/game/deep/folk/camps.js";
import {startsCamp, CAMP_REACH, planRoad, buildRoad} from "../src/game/deep/folk/site.js";
import {AIR, ROCK} from "../src/game/deep/biomes/kit.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

check("the shape codes the camp code uses (air 0, rock 3) are the deep generator's", AIR === 0 && ROCK === 3);
check("startsCamp: pure, and one in `oneIn`", startsCamp(5, 10, -200, 3, 1) && startsCamp(5, 10, -200, 3, 400) === startsCamp(5, 10, -200, 3, 400) && Array.from({length: 40000}, (_, i) => startsCamp(9, i, -250, 17, 400)).filter(Boolean).length < 200);

const gen = createTerrain("penguin"), Y0 = -320, Y1 = -192, at = (blocks, y0, x, y, z) => blocks[((y - y0) * CS + z) * CS + x];
const records = [];
for (let cz = 0; cz <= 2; cz++) for (let cx = 6; cx <= 9; cx++) for (const r of gen.generateDeep(cx, cz, Y0, Y1).spawns) if (r.folk?.nook === "fossil_gallery") records.push({...r, cx, cz});
const traders = records.filter(r => r.shop), guards = records.filter(r => r.guard);
check("the seed's Fossil Gallery has camps in this corner, each with one trader and one or two guards", traders.length >= 1 && guards.length >= traders.length && guards.length <= 2 * traders.length, `${traders.length} traders, ${guards.length} guards`);
check("every record is a gnome with the camp's id; traders keep the role's shop", records.every(r => r.kind === "gnome" && /^folk:-?\d+,-?\d+,-?\d+$/.test(r.folk.id)) && traders.every(r => r.shop === `folk_${CAMPS.fossil_gallery.role}`));

for (const t of traders.slice(0, 3)) {
  const {blocks} = gen.generateDeep(t.cx, t.cz, Y0, Y1), lx = t.x - t.cx * CS, lz = t.z - t.cz * CS, here = (dx, dy, dz) => at(blocks, Y0, lx + dx, t.y + dy, lz + dz);
  check(`camp ${t.folk.id}: the trader stands in open air on rock`, here(0, 0, 0) === 0 && here(0, 1, 0) === 0 && here(0, -1, 0) > 0 && here(0, -1, 0) !== ID.water);
  const [px, py, pz] = t.folk.id.slice(5).split(",").map(Number), post = dy => at(blocks, Y0, px - t.cx * CS, py + dy, pz - t.cz * CS);
  check(`camp ${t.folk.id}: the post (two fences and the lamp) stands at the id's cell, two cells west of the trader`, t.x - px === 2 && t.z === pz && post(0) === ID.fence && post(1) === ID.fence && post(2) === ID[CAMPS.fossil_gallery.lamp]);
  check(`camp ${t.folk.id}: the stall is a crate and a barrel beside the trader`, [here(0, 0, -1), here(1, 0, -1)].includes(ID.crate) && [here(0, 0, -1), here(1, 0, -1)].includes(ID.barrel));
  const mine = guards.filter(g => g.folk.id === t.folk.id);
  check(`camp ${t.folk.id}: guards stand in open air on rock`, mine.length > 0 && mine.every(g => { const gx = g.x - g.cx * CS, gz = g.z - g.cz * CS, b = (dy) => at(blocks, Y0, gx, g.y + dy, gz); return b(0) === 0 && b(1) === 0 && b(-1) > 0; }));
}

/* slab independence: the same column asked in two halves holds the same blocks and the same people */
const [t] = traders;
if (t) {
  const whole = gen.generateDeep(t.cx, t.cz, Y0, Y1), lo = gen.generateDeep(t.cx, t.cz, Y0, -256), hi = gen.generateDeep(t.cx, t.cz, -256, Y1), half = CS * CS * (-256 - Y0);
  check("the blocks of a column do not depend on the range asked for", whole.blocks.slice(0, half).every((b, i) => b === lo.blocks[i]) && whole.blocks.slice(half).every((b, i) => b === hi.blocks[i]));
  const key = r => `${r.kind}:${r.x},${r.y},${r.z}`, inRange = (spawns, a, b) => spawns.filter(r => r.folk && r.y >= a && r.y < b).map(key).sort().join();
  check("the people of a camp come out the same from the whole range and from its half", inRange(whole.spawns, Y0, -256) === inRange(lo.spawns, Y0, -256) && inRange(whole.spawns, -256, Y1) === inRange(hi.spawns, -256, Y1));
}
check("no camp keeps closer to the column edge than its reach", records.every(r => { const lx = r.x - r.cx * CS, lz = r.z - r.cz * CS; return lx >= CAMP_REACH - 2 && lz >= CAMP_REACH - 2 && lx < CS - CAMP_REACH + 4 && lz < CS - CAMP_REACH + 4; }));

/* the road: a window made by hand, a flat floor at FLOOR with a chasm cut in it */
const FLOOR = -300, HEIGHT = 40, WY0 = FLOOR - 20, POST = 8;
const window = gapCols => {
  const w = new Uint16Array(CS * CS * HEIGHT), code = (x, y, z) => (y < FLOOR && !gapCols.includes(x) ? 3 : 0);
  return {w, wy0: WY0, seed: 1, x0: 0, z0: 0, code};
};
const cell = (env, x, y, z) => env.w[colIndex(x, y - env.wy0, z)];
let env = window([]);
const flat = planRoad(env, POST, FLOOR, POST, [1, 0, "mine_rail_x"]);
check("planRoad on a flat floor runs from four cells beyond the post to the column's edge", flat.length === CS - (POST + 4) && flat[0].cx === POST + 4 && flat.at(-1).cx === CS - 1 && flat.every(c => c.y === FLOOR && !c.deck), String(flat.length));
env = window([13, 14]);
const bridged = planRoad(env, POST, FLOOR, POST, [1, 0, "mine_rail_x"]);
check("a gap of two cells is spanned by two deck cells and the road goes on", bridged.length === 4 && bridged.filter(c => c.deck).map(c => c.cx).join() === "13,14" && bridged.at(-1).cx === 15, JSON.stringify(bridged.map(c => c.cx + (c.deck ? "d" : ""))));
env = window([12, 13, 14, 15]);
check("a gap of four cells is not spanned: the road ends before it", planRoad(env, POST, FLOOR, POST, [1, 0, "mine_rail_x"]).length === 0);
env = window([10, 11, 12, 13]);
check("a gap of four cells in the middle ends the road at the gap, and the other side is whole", planRoad(env, 5, FLOOR, POST, [1, 0, "mine_rail_x"]).length === 1 && planRoad(env, 5, FLOOR, POST, [-1, 0, "mine_rail_x"]).length === 2, String(planRoad(env, 5, FLOOR, POST, [-1, 0, "mine_rail_x"]).length));
env = window([13, 14]);
const laid = buildRoad(env, POST, FLOOR, POST, ID.lantern);
check("buildRoad lays rails both ways, planks under the deck cells, and a crate at each end", laid >= 8 && cell(env, 12, FLOOR, POST) === ID.mine_rail_x && cell(env, 13, FLOOR - 1, POST) === ID.bridge_plank && cell(env, 14, FLOOR - 1, POST) === ID.bridge_plank && cell(env, 13, FLOOR, POST) === ID.mine_rail_x && cell(env, 15, FLOOR, POST) === ID.crate && cell(env, 0, FLOOR, POST) === ID.crate && cell(env, 4, FLOOR, POST) === ID.mine_rail_x, String(laid));
check("a lamp post stands beside the road, three blocks tall with the lamp on top", [-1, 1].some(side => cell(env, 1, FLOOR, POST + side) === ID.fence && cell(env, 1, FLOOR + 2, POST + side) === ID.lantern));
env = window([]);
for (let x = 0; x < CS; x++) env.w[colIndex(x, FLOOR - env.wy0, POST)] = 0;
env.w[colIndex(12, FLOOR - env.wy0, POST)] = ID.crate;
check("a cell another decoration has taken stops the road", planRoad(env, POST, FLOOR, POST, [1, 0, "mine_rail_x"]).length === 0);

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all folk site checks passed");
