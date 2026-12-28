// Checks of the Dripstone Grove show cave (deep/biomes/drip_layout.js, dripstone_hall.js; owner msg 301, "make each one special"; demos293: "checker floor in Dripstone Grove"):
//  - the layout: the lake is lower than its beach, the stair of pools steps down one block a pool into the lake, the giants are tall and keep clear of the lake, the stair and the spot;
//  - the walls: patches, not a roll per cell (no chequer board), and the rock of a giant is banded flowstone;
//  - the new blocks (Travertine, Cave Pearl; the Flowstone is the Glowworm Cave's) and that nothing in the grove shimmers (the owner dislikes it); the new ambience bed;
//  - a real lens of the sample world (the Places spot): the lake, the pools, the fall, giants, the pearls, and no chequer in the walls;
//  - the examples (@example expr // result) of the pure helpers of the two files run and give their results.
// Run: node apps/voxel/tests/drip294_layout.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {BIOMES, biomeAt} from "../src/game/deep/biomes/index.js";
import * as layout from "../src/game/deep/biomes/drip_layout.js";
import * as hall from "../src/game/deep/biomes/dripstone_hall.js";
import {ID, blocks} from "../src/game/blocks.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {CASCADE, LAKE, SPOT, NO_WATER, ZONE, groundAt, cascadeGround, giantsAt, giantAllowed, annexAt, nestAt, curtainHem, inFall, wallV, FALL} from "../src/game/deep/biomes/drip_layout.js";
import {DRIPSTONE_GROVE, dripWall} from "../src/game/deep/biomes/dripstone_hall.js";
import {makeNoise} from "../src/game/noise.js";
import {underworldColumn} from "../src/game/deep/underworld.js";
import {STILL_CENOTE} from "../src/game/deep/biomes/still_cenote.js";
import {LONG_DRIPS} from "../src/game/deep/biomes/uwregions.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };
const seedRoll = (ix, iz, slot) => ((ix * 73856093) ^ (iz * 19349663) ^ (slot * 83492791)) % 1000 / 1000 + 0.0005;

/* ---------- layout ---------- */
check("you arrive on a beach: dry floor at the lens middle, well south of the water line", groundAt(SPOT.u, SPOT.v, 0, 0).floor >= 3 && groundAt(SPOT.u, SPOT.v, 0, 0).water === NO_WATER);
check("the lake bed is deeper than the beach by the lake's depth, and the water stands at the lens middle", groundAt(LAKE.u, LAKE.v, 0, 0).floor === -LAKE.depth && groundAt(LAKE.u, LAKE.v, 0, 0).water === 0);
{
  const levels = [];
  for (let i = 0; i < CASCADE.count; i++) levels.push(cascadeGround(CASCADE.u, CASCADE.v0 + i * CASCADE.step + 1 + CASCADE.bow, 0));
  check("the stair has one pool a terrace and each is one lower than the one above", levels.every((l, i) => l && l.water === CASCADE.water - i), levels.map(l => l?.water).join(" "));
  check("a pool is two cells deep: its bed is two under the water level's cell top", levels.every(l => l.floor === l.water - 1));
  const dam = i => cascadeGround(CASCADE.u, CASCADE.v0 + (i + 1) * CASCADE.step - 0.5 + CASCADE.bow, 0);
  check("each dam stands at its pool's water level plus one, and holds the pool (it is over the pool's surface cell)", [0, 1, 2, 3].every(i => dam(i).floor === levels[i].water + 1 && dam(i).water === NO_WATER));
  check("the last pool is one above the lake's surface and the stair ends before the lake's north shore", levels.at(-1).water === 1 && CASCADE.v0 + CASCADE.count * CASCADE.step <= LAKE.v - LAKE.rv + 3);
}
check("the shelf over the first pool is above every pool, and the fall stands on it", cascadeGround(CASCADE.u, CASCADE.v0 - 6, 0).floor === CASCADE.shelf && inFall(FALL.u, wallV(FALL.u) + 1, CASCADE.shelf + 5));
{
  let tall = 0, near = 0, hits = 0;
  for (let u = -60; u <= 60; u += 2) for (let v = -80; v <= 30; v += 2) {
    const g = giantsAt(u, v, 44, seedRoll);
    if (g.rise + g.hang > 0) { hits++; if (!giantAllowed(u, v) && !giantAllowed(u - 2, v) && !giantAllowed(u + 2, v) && !giantAllowed(u, v - 2) && !giantAllowed(u, v + 2)) near++; }
    tall = Math.max(tall, g.rise, g.hang);
  }
  check("giants are tall (a column joins floor and roof, a spire is over 20 blocks) and there are plenty", tall >= 22 && hits > 50, `tallest ${tall}, ${hits} columns of the grid`);
  check("no giant stands on the lake, the stair, the spot or the annex", giantsAt(LAKE.u, LAKE.v, 44, () => 0.01).rise >= 0 && !giantAllowed(LAKE.u, LAKE.v) && !giantAllowed(CASCADE.u, CASCADE.v0 + 10) && !giantAllowed(SPOT.u, SPOT.v) && !giantAllowed(layout.CHAMBER.u, layout.CHAMBER.v));
}
check("curtains hang from the roof: a hem of several blocks on the line, none far off", curtainHem(-32, -55) >= 3 && curtainHem(0, 0) === 0);
check("the annex: a passage and a round chamber with room, nothing beside them", annexAt(layout.CHAMBER.u, layout.CHAMBER.v)?.room >= 10 && annexAt(33, 18)?.room >= 4 && annexAt(60, 60) === null);
{
  let pools = 0, rims = 0, deep = 0;
  for (let u = layout.CHAMBER.u - 10; u <= layout.CHAMBER.u + 10; u++) for (let v = layout.CHAMBER.v - 10; v <= layout.CHAMBER.v + 10; v++) { const n = nestAt(u, v, seedRoll); if (n) { n.pool ? pools++ : rims++; } }
  check("the pearl chamber has pools with a rim round each", pools > 20 && rims > 20, `${pools} pool columns, ${rims} rim columns`);
}

/* ---------- walls: patches, not a roll per cell ---------- */
{
  const cell = (n, over = {}) => ({r: 0.5, floor: true, ceiling: false, wet: false, ...over});
  check("the same blotch gives the same block whatever the roll (no roll per cell: no chequer board)", [0.1, 0.4, 0.7, 0.99].every(r => dripWall(cell(0.5, {r}), 0.5, 0, false, false) === ID.travertine));
  check("the hall's walls are limestone all over: never the layer's dark rock", [-1, -0.5, 0, 0.5, 1].every(n => [{floor: true}, {ceiling: true}, {}, {wet: true}].every(o => dripWall(cell(n, o), n, 0, false, false) !== 0)));
  check("a giant is flowstone with pale bands, never chalk or the layer's rock", [0, 1].every(b => [ID.flowstone, ID.travertine].includes(dripWall(cell(0, {r: 0.01}), -1, 0, true, !!b))));
}

/* ---------- the Still Cenote floor was a chequer board too ---------- */
{
  /** A roll per cell gives two blocks side by side on 4 to 5 pairs in 10; patches give under this share of neighbouring pairs a different block. */
  const CHEQUER_BELOW = 0.25, SEEDS = [1, 77], SIZE = 120, Y = -500;
  const differ = (wall, floor, wet) => {
    let pairs = 0, diff = 0;
    for (const seed of SEEDS) for (let x = 0; x < SIZE; x++) for (let z = 0; z < SIZE; z++) {
      const at = (a, b) => wall({r: ((a * 7919 + b * 104729) % 997) / 997, y: Y, floor, ceiling: !floor && !wet, wet, lavaNear: false}, 1, a, b, seed, null, 0) || 0;
      pairs += 2; diff += (at(x, z) !== at(x + 1, z)) + (at(x, z) !== at(x, z + 1));
    }
    return diff / pairs;
  };
  const cenote = ["floor", "wet"].map(k => differ(STILL_CENOTE.wall, k === "floor", k === "wet")), grove = differ((c, code, wx, wz, seed) => DRIPSTONE_GROVE.wall(c, code, wx, wz, seed, {roof: new Int16Array(1), floor: new Int16Array(1), mid: new Int16Array(1), rise: new Int8Array(1), hang: new Int8Array(1), zone: new Uint8Array(1)}, 0), true, false);
  check("Still Cenote: neighbouring cells of the shore and the lake bed seldom differ (patches; a roll per cell was about one in two)", cenote.every(d => d < CHEQUER_BELOW), cenote.map(d => d.toFixed(3)).join(" "));
  check("Dripstone Grove: neighbouring cells of the floor seldom differ either", grove < CHEQUER_BELOW, grove.toFixed(3));
}

/* ---------- blocks and sound ---------- */
check("blocks: flowstone (the Glowworm Cave's) and travertine are plain rock a pick cuts; the cave pearl drops a tide pearl and has no item of its own", blocks[ID.flowstone].tool === "pick" && blocks[ID.travertine].tool === "pick" && blocks[ID.cave_pearl].drop === "tide_pearl" && blocks[ID.cave_pearl].hideItem === true);
check("blocks: nothing new shimmers (the owner dislikes it)", ![ID.flowstone, ID.travertine, ID.cave_pearl].some(id => blocks[id].shiny) && !blocks[ID.chalk].shiny);
check("blocks: the new blocks come after every older one (the Glowworm Cave's flowstone, then ours)", ID.flowstone > ID.glacier_ice && ID.travertine > ID.flowstone && ID.cave_pearl === ID.travertine + 1, `${ID.flowstone} ${ID.travertine} ${ID.cave_pearl}`);
check("the record: dry, has a pool hook, a plan, a shaper, a wall, probes and a lookAt; its bed exists", DRIPSTONE_GROVE.dry && typeof DRIPSTONE_GROVE.pool.top === "function" && !!DRIPSTONE_GROVE.plan && !!DRIPSTONE_GROVE.shaper && !!DRIPSTONE_GROVE.wall && !!DRIPSTONE_GROVE.probes && !!DRIPSTONE_GROVE.lookAt && !!BEDS[DRIPSTONE_GROVE.bed], DRIPSTONE_GROVE.bed);
check("the record's spawns name the lake's kinds as water kinds", DRIPSTONE_GROVE.spawns.filter(r => r[2]?.water).map(r => r[0]).sort().join() === "glass_shrimp,pearl_clam");

/* ---------- a real lens ---------- */
/** The middle of the hall (hall distance under this): mine galleries may still run in the rock at the hall's low edge, but not through its middle. */
const HALL_MIDDLE = 0.55;
const gen = createTerrain("penguin"), world = new GenWorld(gen), spot = findBiomeSpot(gen, 0, 0, DRIPSTONE_GROVE);
check("the Places spot is in a lens whose show cave is whole", !!spot && biomeAt(gen.seed, Math.floor(spot.x), spot.y, Math.floor(spot.z))?.biome === DRIPSTONE_GROVE, JSON.stringify(spot));
if (spot) {
  const n = new Map(), reach = 90, mid = Math.round(spot.y) - 3;
  for (let x = Math.floor(spot.x) - reach; x <= spot.x + reach; x += 2) for (let z = Math.floor(spot.z) - reach; z <= spot.z + reach; z += 2) for (let y = mid - 12; y <= mid + 62; y += 1) { const k = blocks[world.getBlock(x, y, z)]?.key; n.set(k, (n.get(k) ?? 0) + 1); }
  const have = k => n.get(k) ?? 0;
  check("round the spot: a lake of water and pools", have("water_8") > 1500, `${have("water_8")}`);
  check("round the spot: flowstone in giants, curtains and the fall", have("flowstone") > 3000, `${have("flowstone")}`);
  check("round the spot: travertine dams and beds", have("travertine") > 800, `${have("travertine")}`);
  check("round the spot: stone drips (stalactite and stalagmite pieces)", [...n.keys()].filter(k => /^stalac_|^stalag_/.test(k)).length > 3);
  const hallBox = new Map();
  for (let u = -40; u <= 40; u++) for (let v = -70; v <= 0; v++) if (layout.hallDistance(u, v) < HALL_MIDDLE) for (let y = mid - 12; y <= mid + 50; y++) { const k = blocks[world.getBlock(Math.floor(spot.x) + u, y, Math.floor(spot.z) + v)]?.key; hallBox.set(k, (hallBox.get(k) ?? 0) + 1); }
  const mineBits = ["campfire", "ladder_w", "mine_rail_x", "mine_rail_z", "crate", "oak_log", "oak_planks", "hang_lantern", "lantern"].filter(k => hallBox.get(k));
  check("the hall has no mine in it (no galleries, rails, crates, timber, lanterns of a mine)", mineBits.length === 0, mineBits.join(" "));
  check("round the spot: beams of daylight (light shafts) over the lake", (hallBox.get("light_shaft") ?? 0) > 40, `${hallBox.get("light_shaft") ?? 0}`);
  check("round the spot: lanternweed on the lake bed, and cave pearls in the chamber", have("lanternweed") > 20 && have("cave_pearl") > 8, `weed ${have("lanternweed")}, pearls ${have("cave_pearl")}`);
}

/* ---------- Long Drips: drips that reach the islands ---------- */
{
  const SEED = 12345, TOP = -864, SIDE = 400, STEP = 2, N = Object.fromEntries(["uw_roof", "uw_drip", "uw_isl", "uw_bed", "uw_hole"].map(k => [k, makeNoise(SEED, `deep_${k}`)]));
  const columns = u => { const out = []; for (let x = 0; x < SIDE; x += STEP) for (let z = 0; z < SIDE; z += STEP) out.push(underworldColumn(SEED, N, x, z, TOP, {land: 0.16, drip: 0.95, dripLength: 2.2, ...u}, false)); return out; };
  const numbers = LONG_DRIPS.uw({}, 1), plain = columns({...numbers, dripJoin: 0}), joined = columns(numbers);
  const columnsOf = cols => cols.filter(c => c.land > -Infinity && c.roof === c.land + 1).length;
  check("Long Drips: its drips grow down to the island under them (a column) in about one column in a hundred, and the layer's own numbers never do", columnsOf(joined) > joined.length * 0.003 && columnsOf(joined) < joined.length * 0.05 && columnsOf(columns({})) === 0, `${columnsOf(plain)} -> ${columnsOf(joined)} of ${joined.length}`);
  check("Long Drips: the region record asks for it, its bed exists and its blurb names the echo", LONG_DRIPS.uw({}, 1).dripJoin > 0 && !!BEDS[LONG_DRIPS.bed] && /echo/.test(LONG_DRIPS.blurb), LONG_DRIPS.bed);
}

/* ---------- examples ---------- */
{
  const root = fileURLToPath(new URL("../src/game/deep/biomes/", import.meta.url));
  const globals = {ID, ...layout, ...hall};
  const names = Object.keys(globals), values = Object.values(globals), runCode = code => new Function(...names, `return (${code});`)(...values);
  const same = (a, b) => a === b || (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b));
  for (const file of ["drip_layout.js", "dripstone_hall.js"]) {
    const src = fs.readFileSync(root + file, "utf8"), examples = [...src.matchAll(/@example (.+?) \/\/ (.+?)(?= @example| \*\/|$)/gm)].map(([, expr, want]) => ({expr, want}));
    let bad = 0;
    for (const {expr, want} of examples) {
      let got;
      try { got = runCode(expr); } catch (e) { got = `threw ${e.message}`; }
      if (!same(got, runCode(want.replace(/ \(.*\)$/, "").replace(/;.*$/, "")))) { bad++; console.log("   example", expr, "gave", JSON.stringify(got), "wanted", want); }
    }
    check(`${file}: ${examples.length} examples give their results`, bad === 0 && examples.length >= 3);
  }
}

if (failed) { console.log(`${failed} checks FAILED`); process.exit(1); }
console.log("all Dripstone Grove layout checks passed");
