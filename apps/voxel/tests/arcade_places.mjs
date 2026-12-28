// Where the arcade cabinets stand, without a browser: the mall's arcade (four cabinets on the first floor, any way the mall is turned) and the theme park's arcade stall.
// Run: node apps/voxel/tests/arcade_places.mjs     Exit code 1 when a check fails.
import {blocks, ID, FACING_STEP} from "../src/game/blocks.js";
import {makeFrame} from "../src/game/structures/kit.js";
import {drawMall, STOREY, mallArcadeView} from "../src/game/structures/citybuildings.js";
import {SHOP_KEYS} from "../src/game/trades.js";
import {createTerrain} from "../src/game/terrain.js";
import {HALF, ARCADE} from "../src/game/themepark/layout.js";
import {rowCells} from "../src/game/arcade/place.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- where they stand ---------- */
check("a row of four cells with a cell between each", same(rowCells([7, -3], [0, 1], 4, 2), [[7, -3], [7, -1], [7, 1], [7, 3]]));

/** A column builder that records every block, enough for drawMall. */
function recorder() {
  const cells = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  return {cells, get: (x, y, z) => cells.get(key(x, y, z)) ?? 0, set(x, y, z, id) { cells.set(key(x, y, z), id); }, inside: () => true, hits: () => true, mb() {}, spawn() {}, prop() {},
    fill(x0, y0, z0, x1, y1, z1, id, only) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) if (!only || only(this.get(x, y, z))) cells.set(key(x, y, z), id);
    }};
}
const GROUND = 60, MALL_AT = [100, 200];
for (const rot of [0, 1, 2, 3]) {
  const b = recorder(), f = makeFrame(b, MALL_AT[0], MALL_AT[1], rot);
  drawMall(b, f, {L: GROUND, pier: "chalk_brick", themes: SHOP_KEYS});
  const found = [...b.cells].filter(([, id]) => blocks[id].cabinet).map(([k, id]) => ({at: k.split(",").map(Number), def: blocks[id]}));
  check(`mall, turned ${rot}: four cabinets, four different games`, found.length === 4 && new Set(found.map(c => c.def.cabinet)).size === 4, found.map(c => c.def.key).join());
  check(`mall, turned ${rot}: all on the first floor plate, on solid floor, with air above`, found.every(({at: [x, y, z]}) => y === GROUND + STOREY + 1 && b.get(x, y - 1, z) === ID.terrazzo && b.get(x, y + 1, z) === 0));
  check(`mall, turned ${rot}: each front looks into the hall and the cell in front is free`, found.every(({at: [x, y, z], def}) => {
    const [dx, dz] = FACING_STEP[def.facing], inFront = [x + dx, z + dz];
    return Math.hypot(inFront[0] - MALL_AT[0], inFront[1] - MALL_AT[1]) < Math.hypot(x - MALL_AT[0], z - MALL_AT[1]) && b.get(inFront[0], y, inFront[1]) === 0;
  }));
  check(`mall, turned ${rot}: spaced, no two cabinets side by side`, found.every(a => found.every(c => a === c || Math.hypot(a.at[0] - c.at[0], a.at[2] - c.at[2]) >= 2)));
}

/* the Places / Demos arrival: the city draws its mall unturned, and the view stands on the first floor plate, in air, in front of the row, looking at it */
{
  const b = recorder(), f = makeFrame(b, MALL_AT[0], MALL_AT[1], 0);
  drawMall(b, f, {L: GROUND, pier: "chalk_brick", themes: SHOP_KEYS});
  const view = mallArcadeView(MALL_AT[0], MALL_AT[1], GROUND), [x, y, z] = [view.x, view.y, view.z].map(Math.floor);
  const cabinets = [...b.cells].filter(([, id]) => blocks[id].cabinet).map(([k]) => k.split(",").map(Number));
  check("arcade view: stands on the terrazzo of the first floor, with two free cells of air above", b.get(x, y - 1, z) === ID.terrazzo && b.get(x, y, z) === 0 && b.get(x, y + 1, z) === 0, `${x},${y},${z}`);
  check("arcade view: the cabinets are within a few blocks, and the first is ahead (south, a yaw of pi) of the view", cabinets.every(([cx, , cz]) => Math.hypot(cx - x, cz - z) < 12) && cabinets.some(([, , cz]) => cz > z));
  check("arcade view: the focus (the far cabinet) is a cabinet cell", cabinets.some(([cx, cy, cz]) => cx === Math.floor(view.focus.at[0]) && cz === Math.floor(view.focus.at[2]) && cy + 1 === Math.floor(view.focus.at[1])));
}

/* the theme park: a forced park draws the arcade stall; every front looks west to the walk, the cabinets stand on the floor, distinct games */
{
  const terrain = createTerrain("penguin"), extras = [{kind: "themepark", x: 0, z: 0}], L = Math.max(0, terrain.surfaceY(0, 0)), CS = 16;
  const cols = new Map(), col = (cx, cz) => { const k = `${cx},${cz}`; if (!cols.has(k)) cols.set(k, terrain.generateColumn(cx, cz, extras)); return cols.get(k); };
  const at = (x, y, z) => { const c = col(Math.floor(x / CS), Math.floor(z / CS)), blk = c.blocks ?? c; return blk[(y * CS + (((z % CS) + CS) % CS)) * CS + (((x % CS) + CS) % CS)]; };
  const stand = [-2, 0, 2].map(dz => at(ARCADE.back - 1, L + 1, ARCADE.z + dz));
  check("park: three cabinets stand in the arcade stall against its back wall", stand.every(id => blocks[id].cabinet), stand.map(id => blocks[id].key).join());
  check("park: their fronts look west, to the walk, and they are different games", stand.every(id => blocks[id].facing === 3) && new Set(stand.map(id => blocks[id].cabinet)).size === 3);
  check("park: oak floor under them, a cell between them, the back wall behind", stand.length === 3 && [-2, 0, 2].every(dz => at(ARCADE.back - 1, L, ARCADE.z + dz) === ID.oak_planks && at(ARCADE.back, L + 1, ARCADE.z + dz) === ID.plaster_blue) && at(ARCADE.back - 1, L + 1, ARCADE.z - 1) === 0);
  check("park: the stall's open front faces the walk, clear of it", at(ARCADE.x - 1, L + 1, ARCADE.z) === 0 && ARCADE.x - 1 > 1 && ARCADE.back < HALF);
}


console.log(failed ? `${failed} checks FAILED` : "all arcade placement checks passed");
process.exit(failed ? 1 : 0);
