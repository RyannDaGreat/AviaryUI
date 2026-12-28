/**
 * World generator test: determinism, timing, validity, counts, structure sanity, walkable surface, and PNG snapshots.
 * Run from apps/burrow: `node tests/worldgen.mjs`. Exits 1 on any violation.
 * Also exports the PNG renderer (`renderRegion`, `renderOverview`, `writePng`) for the scratchpad viewers.
 */
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import {TILES, WALLS, LIQUIDS, T} from "../src/game/data/tiles.js";
import {nextStep, naturalGround} from "../src/game/world/gen/walk.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DUMP_ROOT = path.resolve(HERE, "../../..");
export const SNAPSHOT_DIR = path.join(DUMP_ROOT, "agents/.scratchpad/burrow/worldgen");

// ---------------------------------------------------------------- PNG encoding and tile colours

const CRC_TABLE = Uint32Array.from({length: 256}, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
/** Pure function. CRC-32 of bytes. @example crc32(Buffer.from("IEND")) // 2923585666 */
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** Pure function. One PNG chunk. */
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}
/** Command. Write an RGB buffer (w * h * 3 bytes) as a PNG file. */
export function writePng(file, w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);  // filter byte 0 per row
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const TILE_RGB = TILES.map(t => hex(t.gem ?? t.c[0]));  // ores show their gem colour so they are visible at small scale
const FRINGE_RGB = TILES.map(t => (t.fringe ? hex(t.fringe) : null));
const WALL_RGB =WALLS.map(w => hex(w.c[0]).map(v => v * 0.6));
const LIQ_RGB = LIQUIDS.map(l => (l ? l.color.map(v => v * 255) : null));
const LIQ_ALPHA = 0.7;
const SKY_TOP = [58, 110, 200], SKY_LOW = [176, 214, 242], CAVE_DARK = [14, 12, 18];

/** Query. RGB of a world cell: tile, else wall, else sky or cave dark; liquid blended over it. */
function cellRgb(world, x, y, groundY) {
  const i = y * world.width + x, id = world.tile[i];
  let c;
  if (id !== 0) c = TILES[id].fringe && y > 0 && world.tile[i - world.width] === 0 ? FRINGE_RGB[id] : TILE_RGB[id];  // grass, snow tops show their fringe colour
  else if (world.wall[i] !== 0) c = WALL_RGB[world.wall[i]];
  else if (y < groundY) { const t = Math.min(1, y / Math.max(1, groundY)); c = SKY_TOP.map((v, k) => v + (SKY_LOW[k] - v) * t); }
  else c = CAVE_DARK;
  const lt = world.liqType[i];
  if (lt !== 0) { const a = LIQ_ALPHA * (world.liq[i] / 255); const l = LIQ_RGB[lt]; c = c.map((v, k) => v + (l[k] - v) * a); }
  return c;
}

/** Query. RGB bytes of a window drawn at `zoom` pixels per tile (integer >= 1). */
export function renderRegion(world, x0, y0, w, h, zoom) {
  const out = Buffer.alloc(w * zoom * h * zoom * 3), rowBytes = w * zoom * 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const wx = x0 + x, wy = y0 + y;
    if (wx < 0 || wy < 0 || wx >= world.width || wy >= world.height) continue;
    const c = cellRgb(world, wx, wy, world.meta.surface[wx] ?? 0);
    for (let zy = 0; zy < zoom; zy++) for (let zx = 0; zx < zoom; zx++) {
      const o = (y * zoom + zy) * rowBytes + (x * zoom + zx) * 3;
      out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2];
    }
  }
  return {w: w * zoom, h: h * zoom, rgb: out};
}

const OVERLAY = {vault: [255, 0, 255], cabin: [255, 255, 0], mineshaft: [255, 128, 0], shrine: [0, 255, 255], aerie: [255, 255, 255], hall: [255, 40, 40], sovereign_altar: [255, 0, 255], pool: [0, 120, 255]};
/** Query. RGB bytes of the whole world at one pixel per `block` x `block` tiles (averaged), with structure outlines when `overlay` is set. */
export function renderOverview(world, block = 2, overlay = true) {
  const w = Math.ceil(world.width / block), h = Math.ceil(world.height / block), out = Buffer.alloc(w * h * 3);
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let dy = 0; dy < block; dy++) for (let dx = 0; dx < block; dx++) {
      const x = px * block + dx, y = py * block + dy;
      if (x >= world.width || y >= world.height) continue;
      const c = cellRgb(world, x, y, world.meta.surface[x] ?? 0); r += c[0]; g += c[1]; b += c[2]; n++;
    }
    const o = (py * w + px) * 3; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
  }
  if (overlay) for (const s of world.meta.structures) {
    const col = OVERLAY[s.kind] ?? [255, 255, 255];
    const x0 = Math.floor(s.x / block), x1 = Math.floor((s.x + s.w - 1) / block), y0 = Math.floor(s.y / block), y1 = Math.floor((s.y + s.h - 1) / block);
    for (let x = x0; x <= x1; x++) for (const y of [y0, y1]) if (x >= 0 && y >= 0 && x < w && y < h) out.set(col, (y * w + x) * 3);
    for (let y = y0; y <= y1; y++) for (const x of [x0, x1]) if (x >= 0 && y >= 0 && x < w && y < h) out.set(col, (y * w + x) * 3);
  }
  return {w, h, rgb: out};
}

/** Command. Write a zoomed window PNG. */
export function snapshot(world, name, cx, cy, tilesW = 200, tilesH = 120, zoom = 4) {
  const x0 = Math.max(0, Math.min(world.width - tilesW, Math.round(cx - tilesW / 2))), y0 = Math.max(0, Math.min(world.height - tilesH, Math.round(cy - tilesH / 2)));
  const img = renderRegion(world, x0, y0, tilesW, tilesH, zoom);
  const file = path.join(SNAPSHOT_DIR, name + ".png");
  writePng(file, img.w, img.h, img.rgb);
  return {file, x0, y0};
}

// ---------------------------------------------------------------- test main

const SEED = Number(process.argv[2] ?? 1), OTHER_SEED = SEED + 1;  // `node tests/worldgen.mjs [seed]`
const MAX_STANDARD_SECONDS = 15;  // task budget for Standard generation
const MIN_PROGRESS_CALLS = 60;  // the loading screen needs a smooth bar
const MIN_HEARTS = 12, MIN_STARS = 6;  // DESIGN.md minimums for Standard
const CAVE_FRACTION_RANGE = [0.06, 0.4];  // share of cavern-layer cells that are open air: below is solid, above is swiss cheese
const MIN_HEADROOM = 3;  // free air cells above spawn
const MIN_ORE = {copper_ore: 400, ferrite_ore: 400, silvane_ore: 300, aurel_ore: 250, coal: 400, amethyst_gem: 30, topaz_gem: 30, sapphire_gem: 30, emerald_gem: 30, ruby_gem: 20, diamond_gem: 15, hivesteel_ore: 80, rimesteel_ore: 80, emberite_ore: 100};
const FORBIDDEN_ORES = ["gloomite_ore", "cometite_ore", "cogmetal_ore", "nullstone_ore"];  // belong to content that does not exist yet
const ORE_ZONE = {hivesteel_ore: "amberhive", rimesteel_ore: "frost_caverns"};  // ores that may exist only inside one zone
const MIN_STRUCTURES = {vault: 3, cabin: 4, mineshaft: 2, shrine: 3, aerie: 3, pool: 3, hall: 1, sovereign_altar: 1};
const MIN_CHESTS = 80;
const CHEST_SLOTS = 40;
const SNAPSHOT_SIZE = {w: 200, h: 120, zoom: 4};
const OVERVIEW_BLOCK = 2;  // one pixel per 2 x 2 tiles
const LIQ_NAMES = ["none", "water", "lava", "sunsap"];
const BIOME_COUNT = 6;  // shore, meadow, three seeded biomes, shore

const failures = [];
/** Command. Record a failed check and print it. */
function check(ok, message) { if (!ok) { failures.push(message); console.log("FAIL", message); } return ok; }
/** Command. Print and record a count check. */
function atLeast(label, n, min) { console.log(`  ${label.padEnd(22)} ${String(n).padStart(8)}  (min ${min})`); check(n >= min, `${label}: ${n} < ${min}`); }
const secs = ms => (ms / 1000).toFixed(2);

/** Command. Generate with timing per stage; returns {world, seconds, stageMs, calls}. */
async function timedGenerate(generateWorld, opts) {
  const stageMs = new Map(), t0 = performance.now(); let calls = 0, last = -1, stageT = t0, lastLabel = "";
  const flush = () => { if (last >= 0) stageMs.set(`${last + 1}. ${lastLabel}`, performance.now() - stageT); };
  const world = generateWorld({...opts, onProgress: (i, n, label) => { calls++; if (i !== last) { flush(); last = i; lastLabel = label; stageT = performance.now(); } }});
  flush();
  return {world, seconds: (performance.now() - t0) / 1000, stageMs, calls};
}

/** Query. Counts of every tile id in the world (Float64 array indexed by tile id). */
function tileCounts(world) { const c = new Float64Array(TILES.length); for (const id of world.tile) c[id]++; return c; }

function checkArrays(world) {
  let badTile = 0, badWall = 0, liqNoType = 0, typeNoLiq = 0, liqInSolid = 0, badType = 0;
  const w = world.width, tileSolid = TILES.map(t => t.kind === "block" && t.solid);
  for (let i = 0; i < world.tile.length; i++) {
    if (world.tile[i] >= TILES.length) badTile++;
    if (world.wall[i] >= WALLS.length) badWall++;
    if (world.liqType[i] > 3) badType++;
    if (world.liq[i] > 0 && world.liqType[i] === 0) liqNoType++;
    if (world.liqType[i] !== 0 && world.liq[i] === 0) typeNoLiq++;
    if (world.liqType[i] !== 0 && tileSolid[world.tile[i]]) liqInSolid++;
  }
  check(badTile === 0, `${badTile} tile ids out of range`); check(badWall === 0, `${badWall} wall ids out of range`);
  check(badType === 0, `${badType} liquid types out of range`); check(liqNoType === 0, `${liqNoType} cells hold liquid without a liquid type`);
  check(typeNoLiq === 0, `${typeNoLiq} cells hold a liquid type with zero amount`); check(liqInSolid === 0, `${liqInSolid} liquid cells inside solid blocks`);
  void w;
}

/** Query. Counts of liquid cells per type, and cells where two different liquids touch (4-neighbourhood). */
function checkLiquids(world) {
  const w = world.width, h = world.height, n = [0, 0, 0, 0]; let touching = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = world.liqType[y * w + x]; n[t]++;
    if (t === 0) continue;
    if (x + 1 < w) { const r = world.liqType[y * w + x + 1]; if (r !== 0 && r !== t) touching++; }
    if (y + 1 < h) { const d = world.liqType[(y + 1) * w + x]; if (d !== 0 && d !== t) touching++; }
  }
  for (let t = 1; t <= 3; t++) atLeast(`liquid ${LIQ_NAMES[t]} cells`, n[t], 1);
  let unsettled = 0; const examples = [];
  const open = (x, y) => x >= 0 && x < w && y < h && world.liqType[y * w + x] === 0 && !world.isSolid(x, y) && !world.isPlatform(x, y);  // air a liquid could flow into (platforms hold liquid back, as in the liquids stage)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (world.liqType[y * w + x] === 0) continue;
    if (open(x, y + 1) || open(x - 1, y) || open(x + 1, y)) { unsettled++; if (examples.length < 6) examples.push(x + "," + y); }
  }
  check(unsettled === 0, `${unsettled} liquid cells could still flow (air below or beside), e.g. ${examples.join(" ")}`);
  check(touching === 0, `${touching} places where different liquids touch`);
}

/** Query. Every object cell has its origin, the same tile on all cells, and the support rule holds at the origin. */
function checkObjects(world, isMultiCell) {
  let bad = 0, objects = 0; const examples = [];
  const fail = (x, y, why) => { bad++; if (examples.length < 8) examples.push(`${TILES[world.tile[world.idx(x, y)]].key}@${x},${y} ${why}`); };
  for (let y = 0; y < world.height; y++) for (let x = 0; x < world.width; x++) {
    const id = world.tile[world.idx(x, y)]; if (id === 0) continue;
    const def = TILES[id];
    if (isMultiCell(def)) {
      const o = world.objectOrigin(x, y);
      if (o.x === x && o.y === y) {
        objects++;
        let whole = true;
        for (let dy = 0; dy < def.h; dy++) for (let dx = 0; dx < def.w; dx++) if (world.get(x + dx, y + dy) !== id) whole = false;
        if (!whole) { fail(x, y, "missing cells"); continue; }
        if (!world.supported(x, y, def)) fail(x, y, "unsupported");
      } else if (world.get(o.x, o.y) !== id) fail(x, y, "no origin");
    } else if (def.kind === "plant" && def.support === "floor") {
      const below = world.get(x, y + 1);
      if (!world.isSolid(x, y + 1) && !world.isPlatform(x, y + 1) && below !== id) fail(x, y, "floating plant");
    } else if (def.kind === "tree" && !def.styles && def.support === "any") {
      // canopies are checked through their multi-cell origin above
    }
  }
  console.log(`  objects checked        ${String(objects).padStart(8)}`);
  check(bad === 0, `${bad} floating or broken objects, e.g. ${examples.join("; ")}`);
}

/** Query. Does the chest map match the chest tiles one to one, with full slot arrays? */
function checkChests(world) {
  let chestTiles = 0, missing = 0;
  for (let y = 0; y < world.height - 1; y++) for (let x = 0; x < world.width - 1; x++) {
    if (world.tile[world.idx(x, y)] !== T.chest) continue;
    const o = world.objectOrigin(x, y); if (o.x !== x || o.y !== y) continue;
    chestTiles++; if (!world.chests.has(world.idx(x, y))) missing++;
  }
  atLeast("chests", chestTiles, MIN_CHESTS);
  check(missing === 0, `${missing} chest tiles without contents`);
  check(world.chests.size === chestTiles, `chest map has ${world.chests.size} entries, world has ${chestTiles} chests`);
  let badSlots = 0; for (const c of world.chests.values()) if (c.items.length !== CHEST_SLOTS) badSlots++;
  check(badSlots === 0, `${badSlots} chests without ${CHEST_SLOTS} slots`);
}

/** Query. Counts structures by kind and checks the meta shape. */
function checkMeta(world) {
  const m = world.meta, kinds = {};
  for (const s of m.structures) kinds[s.kind] = (kinds[s.kind] ?? 0) + 1;
  for (const [k, min] of Object.entries(MIN_STRUCTURES)) atLeast(`structures ${k}`, kinds[k] ?? 0, min);
  atLeast("surface biome spans", m.surfaceBiomes.length, BIOME_COUNT);
  check(m.surfaceBiomes[0].key === "shore" && m.surfaceBiomes[1].key === "meadow" && m.surfaceBiomes.at(-1).key === "shore", "surfaceBiomes must start shore, meadow and end shore");
  check(m.surface.length === world.width, "meta.surface length");
  for (const k of ["warden_hall", "sovereign_altar", "amberhive_queen"]) check(m.bossSites[k] && Number.isFinite(m.bossSites[k].x), `bossSites.${k} missing`);
  for (const k of ["glowcap", "frost_caverns", "sand_caverns", "amberhive", "vault"]) check(m.zones.some(z => z.key === k), `zone ${k} missing`);
  atLeast("sky islands", m.skyIslands.length, 4);
  for (const k of ["sky0", "sky1", "surface", "dirt", "cavern", "deep", "cinder"]) check(Number.isFinite(m.layers[k]), `layers.${k} missing`);
  console.log("  name:", m.name, " spawn:", JSON.stringify(m.spawn), " zones:", m.zones.map(z => z.key).join(","));
}

/** Query. Ore counts, forbidden ores, and zone-restricted ores. */
function checkOres(world, counts) {
  for (const [k, min] of Object.entries(MIN_ORE)) atLeast(k, counts[T[k]], min);
  for (const k of FORBIDDEN_ORES) check(counts[T[k]] === 0, `${k} must not generate (${counts[T[k]]})`);
  for (const [ore, zone] of Object.entries(ORE_ZONE)) {
    const rects = world.meta.zones.filter(z => z.key === zone); let outside = 0;
    for (let y = 0; y < world.height; y++) for (let x = 0; x < world.width; x++) {
      if (world.tile[world.idx(x, y)] === T[ore] && !rects.some(z => x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1)) outside++;
    }
    check(outside === 0, `${outside} ${ore} cells outside the ${zone} zone`);
  }
  let high = 0; for (let y = 0; y < world.meta.layers.cinder; y++) for (let x = 0; x < world.width; x++) if (world.tile[world.idx(x, y)] === T.emberite_ore) high++;
  check(high === 0, `${high} emberite cells above Cinderdeep`);
}

/** Query. Spawn stands on solid ground with headroom; walking natural ground outwards reaches both shores (water over the ground counts as walkable). */
function checkSurface(world) {
  const {spawn, surfaceBiomes} = world.meta, w = world.width, ground = naturalGround(world.tile, w, world.height, world.meta.layers.sky1);
  check(world.get(spawn.x, spawn.y) === 0, "spawn cell is not air");
  check(world.isSolid(spawn.x, spawn.y + 1), "spawn has no ground below");
  for (let k = 0; k < MIN_HEADROOM; k++) check(!world.isSolid(spawn.x, spawn.y - k), `spawn headroom blocked at ${k}`);
  check(Math.abs(spawn.x - w / 2) < w * 0.35, `spawn x ${spawn.x} far from the world centre`);
  const underwater = x => world.liqType[world.idx(x, ground[x] - 1)] !== 0;
  for (const [dir, span] of [[-1, surfaceBiomes[0]], [1, surfaceBiomes.at(-1)]]) {
    let x = spawn.x, ok = false;
    for (;;) {
      if (x >= span.x0 && x <= span.x1 && underwater(x)) { ok = true; break; }
      const nx = nextStep(ground, x, dir);
      if (nx < 0) break;
      x = nx;
    }
    check(ok, `walking ${dir < 0 ? "left" : "right"} from spawn stops at x=${x}, ground ${ground[x]}, next ground ${ground[x + dir]}`);
    console.log(`  walk ${dir < 0 ? "left" : "right"} reached x=${x}`);
  }
}

/** Query. Fraction of cavern-layer cells that are open (air, no solid). */
function caveFraction(world) {
  const {cavern, deep} = world.meta.layers; let open = 0, total = 0;
  for (let y = cavern; y < deep; y++) for (let x = 0; x < world.width; x++) { total++; if (!world.isSolid(x, y)) open++; }
  return open / total;
}

/** Command. Write the overview and the zoomed windows. */
function writeSnapshots(world, tag) {
  const ov = renderOverview(world, OVERVIEW_BLOCK); writePng(path.join(SNAPSHOT_DIR, `overview_${tag}.png`), ov.w, ov.h, ov.rgb);
  const m = world.meta, at = (list, i = 0) => list[i % list.length];
  const mid = r => [r.x + r.w / 2, r.y + r.h / 2];
  const spots = [["spawn", [m.spawn.x, m.spawn.y - 10]]];
  const vault = m.structures.find(s => s.kind === "vault"), shaft = m.structures.find(s => s.kind === "mineshaft"), hive = m.zones.find(z => z.key === "amberhive");
  if (vault) spots.push(["vault", mid(vault)]);
  if (hive) spots.push(["amberhive", [(hive.x0 + hive.x1) / 2, (hive.y0 + hive.y1) / 2]]);
  spots.push(["cinderdeep", [m.bossSites.warden_hall.x, m.bossSites.warden_hall.y]]);
  if (m.skyIslands.length) spots.push(["skyisland", mid(at(m.skyIslands, 1))]);
  if (shaft) spots.push(["mineshaft", mid(shaft)]);
  for (const [name, [cx, cy]] of spots) snapshot(world, `${name}_${tag}`, cx, cy, SNAPSHOT_SIZE.w, SNAPSHOT_SIZE.h, SNAPSHOT_SIZE.zoom);
  console.log("  PNGs written to", SNAPSHOT_DIR, ":", ["overview", ...spots.map(s => s[0])].join(", "));
}

/** Command. Print the colour legend of the overview. */
function printLegend() {
  console.log("legend: tile colours are the TILES palette (ores show their gem colour, grass and snow tops show their fringe); walls are the WALLS palette at 60%;");
  console.log("  liquids are blended at 70% (water blue, lava orange, sunsap amber); sky is a blue gradient above the surface; dark cells are open cave without a wall.");
  console.log("  overview outlines: vault magenta, cabin yellow, mineshaft orange, shrine cyan, aerie white, hall red, pool blue.");
}

async function main() {
  const {generateWorld} = await import("../src/game/world/gen/index.js");
  const {isMultiCell} = await import("../src/game/world/world.js");
  const {biomeAt, BIOME_TAGS} = await import("../src/game/world/biomes.js");
  console.log("== determinism (Tiny)");
  const a = (await timedGenerate(generateWorld, {seed: SEED, size: "tiny"})).world, b = (await timedGenerate(generateWorld, {seed: SEED, size: "tiny"})).world;
  const c = (await timedGenerate(generateWorld, {seed: OTHER_SEED, size: "tiny"})).world;
  console.log(`  seed ${SEED}: ${a.hash()} and ${b.hash()}; seed ${OTHER_SEED}: ${c.hash()}`);
  check(a.hash() === b.hash(), "same seed gave different worlds"); check(a.hash() !== c.hash(), "different seeds gave the same world");
  check(JSON.stringify(a.meta) === JSON.stringify(b.meta), "same seed gave different meta");
  check(a.width === 1400 && a.height === 700, `Tiny size ${a.width}x${a.height}`);

  console.log("== Standard 4200 x 1200");
  const {world, seconds, stageMs, calls} = await timedGenerate(generateWorld, {seed: SEED, size: "standard"});
  console.log(`  generated ${world.width} x ${world.height} in ${secs(seconds * 1000)} s, ${calls} progress calls, hash ${world.hash()}`);
  check(world.width === 4200 && world.height === 1200, "Standard size");
  const again = (await timedGenerate(generateWorld, {seed: SEED, size: "standard"})).world;
  console.log(`  second Standard run: hash ${again.hash()}`);
  check(again.hash() === world.hash(), "same seed gave different Standard worlds");
  check(JSON.stringify(again.meta) === JSON.stringify(world.meta), "same seed gave different Standard meta");
  check(seconds <= MAX_STANDARD_SECONDS, `Standard took ${seconds.toFixed(1)} s (max ${MAX_STANDARD_SECONDS})`);
  atLeast("progress calls", calls, MIN_PROGRESS_CALLS);
  console.log("  stage timings:"); for (const [k, ms] of stageMs) console.log(`    ${k.padEnd(44)} ${secs(ms)} s`);

  console.log("== validity"); checkArrays(world); checkLiquids(world);
  console.log("== objects, chests"); checkObjects(world, isMultiCell); checkChests(world);
  console.log("== meta, structures"); checkMeta(world);
  const counts = tileCounts(world);
  console.log("== ores, crystals"); checkOres(world, counts);
  atLeast("heart crystals", counts[T.heartcrystal] / 4, MIN_HEARTS); atLeast("star crystals", counts[T.starcrystal] / 4, MIN_STARS);
  console.log("== surface"); checkSurface(world);
  const cf = caveFraction(world); console.log(`  cave fraction of cavern layer: ${(cf * 100).toFixed(1)} %`);
  check(cf >= CAVE_FRACTION_RANGE[0] && cf <= CAVE_FRACTION_RANGE[1], `cave fraction ${cf.toFixed(3)} outside ${CAVE_FRACTION_RANGE}`);
  console.log("== biomes");
  const seen = new Set(); for (let y = 0; y < world.height; y += 8) for (let x = 0; x < world.width; x += 8) seen.add(biomeAt(world, x, y));
  console.log("  biomeAt seen:", [...seen].join(", "));
  for (const k of Object.keys(BIOME_TAGS)) check(seen.has(k), `biomeAt never returned ${k}`);
  console.log("== snapshots"); writeSnapshots(world, "standard"); printLegend();
  if (failures.length) { console.log(`\n${failures.length} FAILURES`); process.exit(1); }
  console.log("\nall worldgen checks passed");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
