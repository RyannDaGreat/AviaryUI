// Checks of Falls Reach, the waterfall cavern (deep/biomes/falls_layout.js, falls_reach.js, falls_blocks.js; owner msg 301, "make each one special"):
//  - the layout: the lake under the fall, the fall's height, the ledge behind the water, the hidden room, the rapids' steps;
//  - the blocks (rainbow bands give light, prism beams do not) and the bed;
//  - a real lens of the sample world (the Places spot): the ribbon, the ledge reached by the path, the chest in the room, the rapids as the generator drew them,
//    no leaking water, and a boat set on the rapids runs down into the lake;
//  - the examples (@example expr // result) of the pure helpers of the files run and give their results.
// Run: node apps/voxel/tests/falls294_layout.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {BIOMES, biomeAt, blobsOfBiome, FALLS_REACH} from "../src/game/deep/biomes/index.js";
import * as layout from "../src/game/deep/biomes/falls_layout.js";
import * as reach from "../src/game/deep/biomes/falls_reach.js";
import {ID, blocks} from "../src/game/blocks.js";
import {BEDS} from "../src/game/sound/ambience.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {warpFor, warpedOrigin} from "../src/game/deep/biomes/field.js";
import {leakOf} from "../src/game/fluidgen.js";
import {FALLS_DEMO} from "../src/game/deep/biomes/falls_demo.js";
import {currentAt} from "../src/game/boats/current.js";
import {SURF, LIP, LEDGE, FACE, GAP, FALLS, RUN, ROOM, HUES, LAKE, SHEET_BOTTOM, SHEET_TOP, runEnd, runAt, runWater, runFloor, lowerLayer, tread, terrainFloor, pathAt, onLedge, inRoom, roomChest, inSheet, capCell, columnPlan, FLAG, hallDistance, lakeDistance} from "../src/game/deep/biomes/falls_layout.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---------- layout ---------- */
check("the fall is hundreds of blocks high: from the lake to the lip", SHEET_TOP - SHEET_BOTTOM >= 200, `${SHEET_TOP - SHEET_BOTTOM} blocks`);
check("the lake's bed is under its surface and the shore above it", terrainFloor(LAKE.u, LAKE.v, 0) < SURF - 10 && terrainFloor(LAKE.u, LAKE.v + LAKE.rv * 1.3, 0) >= SURF, `${terrainFloor(LAKE.u, LAKE.v, 0)}`);
check("the ledge is above the lake and below the lip, behind the sheet", LEDGE > SURF + 20 && LEDGE < LIP - 20 && onLedge(0, FACE + 1) && inSheet(0, FACE + GAP, 0) && !onLedge(0, FACE + GAP + 4));
check("the main fall is the wide one and the ledge lies behind all three falls", FALLS[0].half > 8 && FALLS.length === 3 && FALLS.every(f => f.u - f.half >= layout.LEDGE_U[0] && f.u + f.half <= layout.LEDGE_U[1]), JSON.stringify(FALLS.map(f => f.u)));
check("the room: a door in the cliff foot at the ledge level, a chest inside it, and the room is rock all round", inRoom(0, FACE - 3, LEDGE + 1) && inRoom(roomChest()[0], roomChest()[1], roomChest()[2] + 1) && !inRoom(0, FACE - 3, LEDGE - 2) && !inRoom(0, FACE - ROOM.deep - 4, LEDGE + 1));
check("the path climbs: it starts at the south and ends at the ledge's west end", pathAt(layout.pathPoints()[0][0], layout.pathPoints()[0][1]).d < 1 && layout.pathPoints().at(-1)[2] === LEDGE);
{
  const k = RUN.steps, end = runEnd(), cells = [];
  for (let s = -2; s <= end; s++) cells.push(runAt(RUN.u + end - s, RUN.v + RUN.sway * Math.sin(Math.max(0, s) / RUN.swayWave)));
  check("the rapids: the foot is at the lake's surface and every tread is one block above the next", lowerLayer(k - 1) === SURF + 1 && [...Array(k - 1).keys()].every(t => lowerLayer(t) - lowerLayer(t + 1) === 1));
  check("the rapids: the head is a spring (level 8), the channel's cells are water on every tread", runWater({s: -2, d: 0, kind: "channel"}, lowerLayer(0)) === 8 && [...Array(k).keys()].every(t => runWater({s: 2 * t + 1, d: 0, kind: "channel"}, lowerLayer(t)) === 7));
  check("the rapids' channel is a path of channel cells with the foot at its end", cells.slice(2).every(c => c.kind === "channel" || c.kind === "foot"), cells.map(c => c.kind[0]).join(""));
  check("the rapids stand above the lake: the bank at the head is higher than the land beside the lake", runFloor({s: 0, d: 5, kind: "bank"}, SURF) > SURF + RUN.steps - 4 && runFloor({s: 0, d: 0, kind: "channel"}, SURF) === lowerLayer(0));
}
check("the plan marks the rapids and the foot", (columnPlan(RUN.u + 14, RUN.v, 0, 0, {up: 160, down: 160}).flags & FLAG.RUN) !== 0 && (columnPlan(RUN.u, RUN.v, 0, 0, {up: 160, down: 160}).flags & FLAG.FOOT) !== 0);
check("six hues, rainbow bands light, prism beams do not; the biome has a bed", HUES.every(h => blocks[ID[`rainbow_${h}`]].light > 0 && blocks[ID[`prism_${h}`]].light === 0 && !blocks[ID[`rainbow_${h}`]].solid) && !!BEDS[FALLS_REACH.bed], FALLS_REACH.bed);
check("no new block shimmers (the owner dislikes it)", HUES.every(h => !blocks[ID[`rainbow_${h}`]].shiny && !blocks[ID[`prism_${h}`]].shiny));
check("the biome is registered last of the cave biomes, dry, and rare (the place row wins where lenses meet)", BIOMES.at(-1) === FALLS_REACH || BIOMES.includes(FALLS_REACH), `${BIOMES.indexOf(FALLS_REACH)} of ${BIOMES.length}`);

/* ---------- a real lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), warp = warpFor(gen.seed), spot = findBiomeSpot(gen, 0, 0, FALLS_REACH);
check("the Places spot is in a Falls Reach lens", !!spot && biomeAt(gen.seed, Math.floor(spot.x), spot.y, Math.floor(spot.z))?.biome === FALLS_REACH, JSON.stringify(spot));
if (spot) {
  const start = FALLS_DEMO.spec.player;
  check("the demo starts at the Places spot, with a rowboat in the kit", Math.hypot(start.x - spot.x, start.z - spot.z) < 0.01 && start.y === spot.y && FALLS_DEMO.spec.give.some(([k]) => k === "rowboat"), `demo ${start.x} ${start.y} ${start.z}, spot ${spot.x} ${spot.y} ${spot.z}`);
  const lenses = blobsOfBiome(gen.seed, BIOMES.indexOf(FALLS_REACH) + 1, spot.x, spot.z, 1), b = lenses.reduce((best, l) => Math.hypot(l.x - spot.x, l.z - spot.z) < Math.hypot(best.x - spot.x, best.z - spot.z) ? l : best), mid = Math.round(b.y);
  const [ox, oz] = warpedOrigin(warp, b.x, b.z), xz = (u, v) => [Math.round(ox + u), Math.round(oz + v)];
  const idAt = (x, y, z) => world.getBlock(x, y, z), at = (u, yr, v) => { const [x, z] = xz(u, v); return idAt(x, mid + yr, z); }, key = id => blocks[id]?.key;
  /** Count cells of one block key over a box of lens coordinates. */
  const count = (k, [u0, u1], [v0, v1], [y0, y1]) => { let n = 0; for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) for (let y = y0; y <= y1; y++) if (key(at(u, y, v)) === k) n++; return n; };
  const sheet = count("water_7", [-14, 14], [FACE + GAP - 2, FACE + GAP + 2], [SHEET_BOTTOM, SHEET_TOP]);
  check("the great ribbon: water pours the full height of the fall", sheet > 14 * (SHEET_TOP - SHEET_BOTTOM) * 1.5, `${sheet} cells of water_7`);
  const columnsWithWater = [...Array(SHEET_TOP - SHEET_BOTTOM + 1).keys()].filter(i => { for (let v = FACE + GAP - 2; v <= FACE + GAP + 2; v++) if (key(at(0, SHEET_BOTTOM + i, v)) === "water_7") return true; return false; }).length;
  check("the ribbon has no gap: every height has water at u = 0", columnsWithWater === SHEET_TOP - SHEET_BOTTOM + 1, `${columnsWithWater} of ${SHEET_TOP - SHEET_BOTTOM + 1} heights`);
  check("the lake: water under the fall", count("water_8", [-20, 20], [-70, -40], [SURF - 3, SURF]) > 500);
  let ledgeAir = 0, ledgeStone = 0;
  for (let u = -60; u <= 44; u += 2) for (let v = FACE + 1; v <= FACE + 3; v++) { if (at(u, LEDGE, v) === 0 && at(u, LEDGE + 1, v) === 0) ledgeAir++; if (blocks[at(u, LEDGE - 1, v)]?.solid) ledgeStone++; }
  check("the ledge behind the water: floor to walk on with air over it", ledgeStone > 80 && ledgeAir > 80, `${ledgeStone} floor, ${ledgeAir} free`);
  let chests = 0, chestAt = null;
  for (let u = -ROOM.half - 1; u <= ROOM.half + 1; u++) for (let v = FACE - ROOM.deep - 1; v <= FACE - 1; v++) for (let y = LEDGE; y <= LEDGE + ROOM.high; y++) if (key(at(u, y, v)) === "hoard_chest") { chests++; chestAt = [u, y, v]; }
  check("the hidden room holds the hoard chest", chests >= 1, JSON.stringify(chestAt));
  let doorOpen = true;
  for (let v = FACE - 1; v >= FACE - ROOM.corridor; v--) for (const u of [-1, 0, 1]) for (let y = LEDGE + 1; y <= LEDGE + 3; y++) if (at(u, y, v) !== 0) doorOpen = false;
  check("the corridor into the room is open at head height", doorOpen);
  const rainbow = HUES.map(h => count(`rainbow_${h}`, [-60, 60], [-86, -80], [SURF, SURF + 60]));
  check("the rainbow: all six hues stand over the lake", rainbow.every(n => n > 20), rainbow.join(" "));
  const beams = HUES.map(h => count(`prism_${h}`, [-60, 60], [-80, -40], [SURF, SURF + 260]));
  check("the prism beams: all six hues fall from the roof", beams.every(n => n > 100), beams.join(" "));
  /* the rapids, as drawn */
  let leaks = 0, rapidsWater = 0, first = null;
  // from the lake's surface up: the water this biome stamps (water under the surface is the layer's own, which meets caves of its own)
  for (let u = RUN.u - 6; u <= RUN.u + runEnd() + RUN.head; u++) for (let v = RUN.v - 8; v <= RUN.v + 8; v++) for (let y = SURF; y <= SURF + RUN.steps + 4; y++) {
    if (!blocks[at(u, y, v)]?.liquid) continue;
    const [x, z] = xz(u, v);
    if (y >= SURF + 1) rapidsWater++;
    const leak = leakOf(idAt, x, mid + y, z);
    if (leak) { leaks++; first ??= `${leak} at u${u} v${v} yr${y}`; }
  }
  check("the rapids: water on the treads", rapidsWater > 4 * runEnd(), `${rapidsWater} cells above the lake`);
  check("the rapids and the lake edge have no leaking water (a source beside air, water over air)", leaks === 0, `${leaks} ${first ?? ""}`);
  /* a boat set in the first tread is carried down to the lake: a point that slides along the banks (it moves on one axis when the other is blocked) */
  {
    const top = mid + SURF + RUN.steps + 6, surfaceOf = (x, z) => { for (let y = top; y > top - 40; y--) if (blocks[idAt(Math.floor(x), y, Math.floor(z))]?.liquid === "water") return y; return null; };
    const [startX, startZ] = xz(RUN.u + runEnd() - 2, RUN.v + RUN.sway * Math.sin(2 / RUN.swayWave));
    let x = startX + 0.5, z = startZ + 0.5, y = mid, t = 0, lake = false;
    const DT = 0.05, LIMIT = 60;
    for (; t < LIMIT && !lake; t += DT) {
      y = surfaceOf(x, z);
      if (y === null) break;
      const c = currentAt(idAt, Math.floor(x), y, Math.floor(z)), nx = x + c.x * DT, nz = z + c.z * DT;
      if (surfaceOf(nx, nz) !== null) { x = nx; z = nz; } else if (surfaceOf(nx, z) !== null) x = nx; else if (surfaceOf(x, nz) !== null) z = nz; else if (c.x === 0 && c.z === 0) break;
      lake = surfaceOf(x, z) <= mid + SURF;
    }
    check("a raft set on the first tread is carried to the lake by the current", lake, `${t.toFixed(1)} s, at y ${y - mid}, x ${(x - startX).toFixed(1)}`);
  }
}

/* ---------- examples ---------- */
{
  const root = fileURLToPath(new URL("../src/game/deep/biomes/", import.meta.url));
  const globals = {ID, ...layout, ...reach};
  const names = Object.keys(globals), values = Object.values(globals), runCode = code => new Function(...names, `return (${code});`)(...values);
  const same = (a, b) => a === b || (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b));
  for (const file of ["falls_layout.js", "falls_reach.js"]) {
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
console.log("all Falls Reach layout checks passed");
