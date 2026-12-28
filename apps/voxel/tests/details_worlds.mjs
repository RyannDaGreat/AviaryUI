// Checks of the small details of the other worlds (src/game/vignettes/worlds.js) without a browser: for every world, a kept anchor is found, the column
// that holds it is generated, and the detail's blocks are there; a column asked twice is the same; the Moon, the Ages and Low Tide keep their numbers
// in a band. Run: node tests/details_worlds.mjs     Exit code 1 when a check fails.
import {createTerrain} from "../src/game/terrain.js";
import {ID} from "../src/game/blocks.js";
import {CS, colIndex} from "../src/game/constants.js";
import {WORLDS} from "../src/game/vignettes/rules.js";
import {fieldOf, lunchSpot, deepLunch, planeOf} from "../src/game/vignettes/worlds.js";
import {seedToInt} from "../src/game/noise.js";
import {cubeWorld} from "../src/game/space/worlds.js";
import {GenWorld} from "../src/game/genworld.js";

/** Kettle Isles is open sea with a few isles near its start: no anchor of the rack lands on dry ground in 147 tried, so it is left out. */
const SEED = "penguin", AGE_IDS = ["bough", "noonwatch", "gloam", "moor", "kilnglass", "hushbell", "ropeway", "mirrormere", "saltcellar"];
/** How far (in lattice cells each way) an anchor is searched for. */
const SEARCH_CELLS = 30;
let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, detail); };

/** Query. The ids of a block column cell. */
const at = (col, x, y, z) => col.blocks[colIndex(((x % CS) + CS) % CS, y, ((z % CS) + CS) % CS)];

/** Query. The y of the first cell of a column cell (a world x, z) that holds a block id, or -1. */
const findY = (col, x, z, id) => { for (let y = 0; y < col.blocks.length / (CS * CS); y++) if (at(col, x, y, z) === id) return y; return -1; };

/** Query. The first kept anchors of a world's field in a search square, up to `count`. */
function anchorsOf(kind, seed, count, viable = () => true) {
  const field = fieldOf(kind), out = [];
  for (let iz = -SEARCH_CELLS; iz < SEARCH_CELLS && out.length < count; iz++) for (let ix = -SEARCH_CELLS; ix < SEARCH_CELLS && out.length < count; ix++) if (field.kept(seed, ix, iz, viable)) out.push(field.anchor(seed, ix, iz));
  return out;
}

// ---------- the Ages: a bookcase with a poster on it, on flat ground
for (const id of AGE_IDS) {
  const terrain = createTerrain(`age:${id}:${SEED}`), seed = seedToInt(SEED), field = fieldOf("age");
  let found = null, tried = 0;
  for (let iz = -SEARCH_CELLS; iz < SEARCH_CELLS && !found; iz++) for (let ix = -SEARCH_CELLS; ix < SEARCH_CELLS && !found; ix++) {
    const a = field.anchor(seed, ix, iz);
    if (!a.pass) continue;
    tried++;
    const col = terrain.generateColumn(Math.floor(a.x / CS), Math.floor(a.z / CS)), f = a.score & 3, y = findY(col, a.x, a.z, ID[f ? `bookcase_oak@${f}` : "bookcase_oak"]);
    if (y >= 0) found = {a, col, h: y - 1};
  }
  check(`${id}: a postcard rack stands in the first ${tried} anchors tried`, !!found, found ? `at ${found.a.x},${found.a.z}` : "none");
  if (found) {
    const again = terrain.generateColumn(Math.floor(found.a.x / CS), Math.floor(found.a.z / CS));
    check(`${id}: the same column asked twice is the same`, again.blocks.every((v, i) => v === found.col.blocks[i]));
    check(`${id}: the poster sits on the bookcase`, at(found.col, found.a.x, found.h + 2, found.a.z) !== 0);
  }
}

// ---------- Low Tide: a sandcastle with a sign, on the Shelf
{
  const terrain = createTerrain(`age:lowtide:${SEED}`), seed = seedToInt(SEED), field = fieldOf("lowtide");
  let found = null;
  for (let iz = -SEARCH_CELLS; iz < SEARCH_CELLS && !found; iz++) for (let ix = -SEARCH_CELLS; ix < SEARCH_CELLS && !found; ix++) {
    const a = field.anchor(seed, ix, iz);
    if (!a.pass) continue;
    const col = terrain.generateColumn(Math.floor(a.x / CS), Math.floor(a.z / CS)), y = findY(col, a.x, a.z, ID.sandstone_brick);
    if (y >= 0) found = {a, col, h: y - 2}; // the keep: brick at dy 2 and 3
  }
  check("lowtide: a sandcastle stands", !!found, found ? `at ${found.a.x},${found.a.z}` : "none");
  if (found) check("lowtide: its flag flies over the keep", at(found.col, found.a.x, found.h + 5, found.a.z) === ID.fence, `ground ${found.h}`);
}

// ---------- the Moon: a deck chair, in the arrival face's own plane; the chart of the arrival face is its face's coordinates minus the middle
{
  const terrain = createTerrain(`age:moon:${SEED}`), seed = seedToInt(`${SEED}:moon`), W = cubeWorld("moon"), field = fieldOf("moon"), cell = WORLDS.moon.cell, face = W.arrival.face;
  const cellsAcross = Math.ceil(W.N / cell), faceX = planeOf(face, 0, 0, cell, W.N)[0] / cell, anchors = [];
  for (let iz = 0; iz < cellsAcross; iz++) for (let ix = Math.floor(faceX); ix < Math.floor(faceX) + cellsAcross + 1; ix++) {
    const a = field.anchor(seed, ix, iz), u = a.x - planeOf(face, 0, 0, cell, W.N)[0];
    if (a.pass && u >= 0 && u < W.N && a.z < W.N && field.kept(seed, ix, iz)) anchors.push({a, u, v: a.z});
  }
  check("moon: at most 4 deck chairs on the arrival face", anchors.length <= 4, `${anchors.length}`);
  for (const {a, u, v} of anchors) {
    const x = u - W.N / 2, z = v - W.N / 2, g = terrain.heightAt(terrain.defaultChart, x, z);
    if (g.face !== face || Math.floor(g.u) !== u || Math.floor(g.v) !== v) { check("moon: the arrival chart reads face cells as expected", false, `chart ${x},${z} -> face ${g.face} ${g.u},${g.v} wanted ${u},${v}`); continue; }
    const col = terrain.generateColumn(Math.floor(x / CS), Math.floor(z / CS)), f = a.score & 3, y = findY(col, x, z, ID[f ? `chair_white@${f}` : "chair_white"]);
    check("moon: the deck chair stands on its ground", y === g.h + 1, `ground ${g.h}, chair at ${y}`);
  }
}

// ---------- the deep: the lunch's spot is a gallery cell
{
  const seed = seedToInt(SEED), spots = anchorsOf("deep", seed, 12).map(a => lunchSpot(seed, a)).filter(Boolean);
  check("deep: lunch spots lie beside a rail in a standing gallery", spots.length > 0, `${spots.length} of 12 anchors have a gallery segment`);
  const [a] = anchorsOf("deep", seed, 12).filter(x => lunchSpot(seed, x)), spot = lunchSpot(seed, a), alongX = ((a.score >>> 3) & 1) === 0, [dx, dz] = alongX ? [1, 0] : [0, 1];
  check("deep: a crate, a thermos over it and a lantern beside it, and nothing 5 cells on",
    deepLunch(seed, spot.x, spot.y, spot.z) === "crate" && deepLunch(seed, spot.x, spot.y + 1, spot.z) === "mug" && deepLunch(seed, spot.x + dx, spot.y, spot.z + dz) === "lantern" && deepLunch(seed, spot.x + 5 * dx, spot.y, spot.z + 5 * dz) === null);
}

// ---------- the deep: the old mines draw only in the mine provinces, so scan kept anchors until one lunch is drawn, and check the whole of it in generated slabs
{
  const seed = seedToInt(SEED), world = new GenWorld(createTerrain(SEED)), field = fieldOf("deep");
  let drawn = null, tried = 0;
  for (let iz = -SEARCH_CELLS; iz < SEARCH_CELLS && !drawn; iz++) for (let ix = -SEARCH_CELLS; ix < SEARCH_CELLS && !drawn; ix++) {
    const a = field.anchor(seed, ix, iz);
    if (!a.pass || !field.kept(seed, ix, iz)) continue;
    const spot = lunchSpot(seed, a);
    if (!spot) continue;
    tried++;
    if (world.getBlock(spot.x, spot.y, spot.z) === ID.crate && world.getBlock(spot.x, spot.y + 1, spot.z) === ID.goods_mugs) drawn = {a, spot};
  }
  check("deep: a miner's lunch is drawn in the generated mines", !!drawn, drawn ? `crate and thermos at ${drawn.spot.x},${drawn.spot.y},${drawn.spot.z} (the ${tried}th gallery tried)` : `none in ${tried} galleries`);
  if (drawn) {
    const [dx, dz] = ((drawn.a.score >>> 3) & 1) === 0 ? [1, 0] : [0, 1], {x, y, z} = drawn.spot;
    check("deep: the lantern stands beside the crate, on the floor", world.getBlock(x + dx, y, z + dz) === ID.lantern && world.getBlock(x, y - 1, z) > 0);
  }
}

// ---------- every world's numbers: kept anchors per km2 in a band
for (const kind of ["moon", "age", "lowtide", "deep"]) {
  const seed = seedToInt(SEED), cell = WORLDS[kind].cell, n = Math.floor(4000 / cell), area = (2 * n * cell / 1000) ** 2, field = fieldOf(kind);
  let kept = 0;
  for (let iz = -n; iz < n; iz++) for (let ix = -n; ix < n; ix++) if (field.kept(seed, ix, iz)) kept++;
  const perKm2 = kept / area;
  check(`${kind}: ${perKm2.toFixed(2)} details per km2 is between 0.05 and 3`, perKm2 >= 0.05 && perKm2 <= 3, `${kept} in ${area.toFixed(0)} km2`);
}
console.log(failed ? `${failed} checks FAILED` : "all world detail checks pass");
process.exit(failed ? 1 : 0);
