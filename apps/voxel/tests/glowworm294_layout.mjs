// Checks of the river cave of the Glowworm Cave (deep/biomes/glowworm_layout.js, glowworm_cave.js, glow_watch.js, bestiary/underground/glowworm.js; owner msg 301, "make each one special"):
//  - the layout: one river through every zone, a cathedral dome high over a lake, a low narrow tangle, a grotto with an island, columns that never close the river;
//  - the new blocks (Flowstone, Snare Line), the queen's kind and numbers, the watch's brake;
//  - a real lens of the sample world: the hall whole, thousands of threads, flowstone, snare lines, the hoard chest on the island, the queen's spawn point;
//  - the examples (@example expr // result) of the pure helpers of the files run and give their results.
// Run: node apps/voxel/tests/glowworm294_layout.mjs     Exit code 1 when a check fails.
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {BIOMES, biomeAt, blobsOfBiome} from "../src/game/deep/biomes/index.js";
import * as layout from "../src/game/deep/biomes/glowworm_layout.js";
import * as cave from "../src/game/deep/biomes/glowworm_cave.js";
import * as watch from "../src/game/deep/biomes/glow_watch.js";
import * as queen from "../src/game/bestiary/underground/glowworm.js";
import {findBiomeSpot} from "../src/game/deep/places.js";
import {warpFor} from "../src/game/deep/biomes/field.js";
import {ID, blocks} from "../src/game/blocks.js";
import {ITEM} from "../src/game/items.js";
import {KINDS} from "../src/game/mobs.js";
import {createTerrain} from "../src/game/terrain.js";
import {GenWorld} from "../src/game/genworld.js";
import {CS} from "../src/game/constants.js";
import {hallAt, columnAt, riverV, ZONE, CATHEDRAL, CATHEDRAL_AT, GROTTO, GROTTO_AT, MOUTH, islandAt} from "../src/game/deep/biomes/glowworm_layout.js";

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

/* ---------- layout ---------- */
const at = (u, rf = 0, rr = 0) => hallAt(u, riverV(u), rf, rr);
check("the river runs through every zone: water (floor under the line) at the middle of the river from just in the mouth to the island of the grotto", (() => { for (let u = MOUTH + 12; u <= GROTTO.u - GROTTO.island - 1; u++) { const h = at(u); if (!h || h.floor >= 0) return false; } return true; })());
check("zones along the river: reach, then the cathedral, then the tangle, then the grotto", at(-80).zone === ZONE.reach && at(CATHEDRAL.u).zone === ZONE.cathedral && at(55).zone === ZONE.tangle && at(GROTTO.u + 12).zone === ZONE.grotto);
check("the cathedral is a dome: over 40 blocks high at its middle, far above the reach and the tangle", at(CATHEDRAL.u).roof > 40 && at(CATHEDRAL.u).roof > 3 * at(-80).roof && at(CATHEDRAL.u).roof > 4 * at(55).roof, `${at(CATHEDRAL.u).roof.toFixed(1)} vs ${at(-80).roof} and ${at(55).roof}`);
check("the lake is deep at its middle (8 blocks) and the tunnel's bed is 5", at(CATHEDRAL.u).floor < -7 && at(-80).floor === -5, `${at(CATHEDRAL.u).floor.toFixed(1)}`);
check("the tangle is low and narrow: its roof under 7 over the water, no wider than the boat's three lengths", at(55).roof < 7 && layout.riverHalf(55) * 2 < 7);
check("the reach is a tunnel you can row through: the river 9 wide, the roof high enough to stand a head up in the boat", layout.riverHalf(-80) * 2 > 8 && at(-80).roof >= 8);
{
  const isle = islandAt(...GROTTO_AT), water = hallAt(GROTTO_AT[0] + GROTTO.island + 3, GROTTO_AT[1], 0, 0);
  check("the grotto has an island that stands over the water, in a ring of water you can row round", isle > 0 && hallAt(...GROTTO_AT, 0, 0).floor === isle && water.floor < 0 && Math.min(...[0, 1, 2, 3].map(q => hallAt(GROTTO_AT[0] + 8 * Math.cos(q * 1.57), GROTTO_AT[1] + 8 * Math.sin(q * 1.57), 0, 0).floor)) < 0);
}
{
  const roll = (slot, k) => ((slot * 7919 + k * 104729) % 1000) / 1000;
  let blocked = 0, columns = 0;
  for (let u = MOUTH; u <= GROTTO.u + GROTTO.radius; u++) for (let t = -3; t <= 3; t += 1) if (columnAt(u, riverV(u) + t, roll)) blocked++;
  for (let du = -CATHEDRAL.radius; du <= CATHEDRAL.radius; du++) for (let dv = -CATHEDRAL.radius; dv <= CATHEDRAL.radius; dv++) if (columnAt(CATHEDRAL_AT[0] + du, CATHEDRAL_AT[1] + dv, roll)) columns++;
  check("flowstone columns stand round the lake, and none of them stands in the river", columns > 30 && blocked === 0, `${columns} column cells, ${blocked} in the river`);
}
check("the hall is closed outside the mouth and a long way from the river", at(MOUTH - 30) === null && hallAt(0, 200, 0, 0) === null);

/* ---------- blocks, creature, watch ---------- */
check("Flowstone is a solid pale stone cut with a pick; the Snare Line hangs from a ceiling, is not solid, slows (under 1) and gives only a little light", blocks[ID.flowstone].solid && blocks[ID.flowstone].tool === "pick" && blocks[ID.glow_snare].attached === "ceiling" && !blocks[ID.glow_snare].solid && blocks[ID.glow_snare].slow < 1 && blocks[ID.glow_snare].light <= 3);
check("both have an item", ITEM.flowstone !== undefined && ITEM.glow_snare !== undefined);
check("the queen is a hostile creature, one at a time, with a defeated drop of resin, thread and coins", KINDS.glowworm_queen?.hostile && KINDS.glowworm_queen.cap === 1 && KINDS.glowworm_queen.drops.some(d => d[0] === "lumen_resin") && KINDS.glowworm_queen.drops.every(d => ITEM[d[0]] !== undefined));
check("the queen's bites add up to her damage and the last comes at the end of the hold", queen.biteDue(queen.QUEEN.hold) === queen.QUEEN.ticks && queen.biteDue(0) === 0 && queen.biteDue(queen.QUEEN.hold / queen.QUEEN.ticks) === 1);
check("the queen's alarm reaches farther than her sense, so the tangle rings the grotto", queen.QUEEN.alarm > queen.QUEEN.sense * 2);
check("the watch's brake stops a boat in under a second and costs nothing at no time", watch.boatKeep(1 / watch.SNARE_DRAG) === 0 && watch.boatKeep(0) === 1);
{
  const mobs = {glowAlarm: null, time: 5}, said = [], sounds = [], g = {world: {getBlock: () => ID.glow_snare}, mobs, boats: {riding: {state: {vx: 2, vz: 0}}}, sound: n => sounds.push(n), say: t => said.push(t), shakeView() {}};
  const w = new watch.GlowWatch(g);
  w.update(0.1, {x: 1.5, y: 10, z: 1.5, h: 1.8});
  check("a body in a line: the boat slows, the queen's alarm is set, the lines twang and the first catch says so", g.boats.riding.state.vx < 2 && mobs.glowAlarm?.until > mobs.time && sounds.length === 1 && said.length === 1);
  w.update(0.1, {x: 1.5, y: 10, z: 1.5, h: 1.8});
  check("the twang does not repeat every frame", sounds.length === 1);
}

/* ---------- a real lens ---------- */
const gen = createTerrain("penguin"), world = new GenWorld(gen), biome = BIOMES.find(b => b.id === "glowworm_cave"), code = BIOMES.indexOf(biome) + 1, spot = findBiomeSpot(gen, 0, 0, biome);
check("the Places spot is on the bank at the mouth of a whole cave", !!spot && biomeAt(gen.seed, Math.floor(spot.x), spot.y, Math.floor(spot.z))?.biome === biome, JSON.stringify(spot));
if (spot) {
  const lens = blobsOfBiome(gen.seed, code, spot.x, spot.z, 2).find(b => Math.hypot(b.x - spot.x, b.z - spot.z) < b.r), warp = warpFor(gen.seed);
  check("the lens is whole (caveWhole: the chest on the island, water at the middle of the lake)", !!lens && cave.caveWhole(world, lens, warp));
  const nest = cave.nestCell(lens, warp), mid = nest.mid, n = new Map(), size = 2;
  for (let x = Math.round(lens.x) - 125; x <= Math.round(lens.x) + 135; x += size) for (let z = Math.round(lens.z) - 60; z <= Math.round(lens.z) + 60; z += size) for (let y = mid - 10; y <= mid + 46; y++) { const k = blocks[Math.max(0, world.getBlock(x, y, z))]?.key; n.set(k, (n.get(k) ?? 0) + 1); }
  const have = k => (n.get(k) ?? 0) * size * size;
  check("thousands of threads hang from the roof", have("glow_thread") > 3000, `${have("glow_thread")} (counted at a step of ${size})`);
  check("the tangle is hung with snare lines", have("glow_snare") > 200, `${have("glow_snare")}`);
  check("flowstone in the cathedral, the columns and the walls", have("flowstone") > 3000, `${have("flowstone")}`);
  check("the river and the lakes: water", have("water_8") > 8000, `${have("water_8")}`);
  check("the hoard chest stands on the island", world.getBlock(nest.cx, mid + GROTTO.islandTop, nest.cz) === ID.hoard_chest && world.getBlock(nest.cx, mid + GROTTO.islandTop - 1, nest.cz) > 0);
  const cx = Math.floor(nest.cx / CS), cz = Math.floor(nest.cz / CS), found = gen.generateDeep(cx, cz, Math.floor((mid - 64) / CS) * CS, Math.ceil((mid + 64) / CS) * CS).spawns.filter(r => r.kind === "glowworm_queen");
  check("the queen's spawn point hangs over the chest, under the roof", found.length === 1 && Math.floor(found[0].x) === nest.cx && Math.floor(found[0].z) === nest.cz && found[0].y > mid + 6 && world.getBlock(nest.cx, Math.ceil(found[0].y) + 4, nest.cz) > 0, JSON.stringify(found));
}

/* ---------- examples ---------- */
{
  const root = fileURLToPath(new URL("../src/game/deep/biomes/", import.meta.url));
  const globals = {ID, ...layout, ...cave, ...watch, ...queen}, names = Object.keys(globals), values = Object.values(globals), runCode = c => new Function(...names, `return (${c});`)(...values);
  const same = (a, b) => a === b || (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : JSON.stringify(a) === JSON.stringify(b));
  for (const file of ["glowworm_layout.js", "glowworm_cave.js", "glow_watch.js", "../../bestiary/underground/glowworm.js"]) {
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
console.log("all Glowworm Cave river cave checks passed");
