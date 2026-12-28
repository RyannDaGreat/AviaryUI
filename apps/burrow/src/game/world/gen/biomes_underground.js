/**
 * Stage 6: underground biomes. Zone rectangles are planned (frost caverns under the frostfield, sand caverns under the dunes, the Amberhive
 * under the bog, glowcap hollows anywhere in the caverns) and each zone is rebuilt with its own blocks, walls, lakes, ores and traps.
 * Zone rectangles go to `meta.zones`; mushrooms and other decor are added by the flora stage.
 */
import {T, W as WALL} from "../../data/tiles.js";
import {LIQ} from "../../consts.js";
import {hash2} from "../../rng.js";
import {hostSet, makeField, floorBelow, reserve, isFree, placeChest, NATURAL} from "./grid.js";
import {makeZoneShape, eachInZone, borderTakes, carveCavity, touchesAir, floorCells, zoneRect, toBox} from "./zones.js";
import {connectToCaves} from "./tunnels.js";
import {collectBasin, fillBasinSolid, tryLake} from "./basin.js";
import {scatterVeins} from "./ores.js";
import {buildAmberhive} from "./amberhive.js";
import {boxRoom, paint, putObject} from "./rooms.js";

const MILLION = 1e6;
const ZONE_INSET = 30, ZONE_MAX_WIDTH = 640;  // zones keep this far inside their surface biome and are at most this wide
const FROST_TOP = 16, FROST_HEIGHT = 0.19, SAND_TOP = 8, SAND_HEIGHT = 0.17, HIVE_TOP = 0.07, HIVE_HEIGHT = 0.18, HIVE_MAX_WIDTH = 440;  // y offsets and heights (fractions of world height)
const GLOW_PER_COLUMN = 1 / 2000, GLOW_W = [220, 300], GLOW_H = [110, 150], GLOW_TOP_BACK = 90, GLOW_BAND = 0.5, GLOW_TRIES = 80, ZONE_GAP = 20;
const CONVERTIBLE = hostSet(["stone", "dirt", "clay", "deepstone", "mud", "snow", "ice", "sandstone", "hardsand", "sand", "frozen_stone"]);  // natural blocks a zone may re-skin (ores are kept)
const CONNECT_COUNT = 3, CONNECT_R = 2.2;

const GLOW_CAVITY = {wavelength: 26, threshold: 0.66}, FROST_CAVITY = {wavelength: 28, threshold: 0.62}, SAND_CAVITY = {wavelength: 30, threshold: 0.64};
const GLOW_MUD_CHANCE = 0.9, GLOW_MOSS_CHANCE = 0.6, SMALL_LAKES = 2;
const ICE_FIELD_FREQ = 1 / 14, ICE_BLOB_MIN = 0.4, SNOW_WALL_BLOB = 0.2, SNOW_FLOOR_CHANCE = 0.6, FROST_WATER_LAKES = 5, FROST_SLUSH_LAKES = 4;
const LAKE_TRIES = 30, LAKE_DEPTH = [2, 7], SLUSH_DEPTH = [2, 5], SLUSH_CAP = 3000, WATER_MIN_CELLS = 30;
const RIMESTEEL_DENSITY = 700, RIMESTEEL_SIZE = [5, 10];  // veins per million cells of the zone rectangle
const HARDSAND_CHANCE = 0.3, SAND_PILES = 40, PILE_HEIGHT = [2, 5], PILE_SEARCH = 6;
const SPIKE_PITS = 14, SPIKE_PIT_LEN = [3, 6], DART_TRAPS = 10, DART_REACH = 8;
const RUINS = 4, RUIN_W = 13, RUIN_H = 8, RUIN_GAP_H = 3;

/** Command. Pour a lake at a random open cell inside the zone; returns true on success. */
function lakeInZone(ctx, rnd, rect, shape, type, depthRange, minCells) {
  for (let t = 0; t < LAKE_TRIES; t++) {
    const x = rnd.int(rect.x0, rect.x1), y = rnd.int(rect.y0, rect.y1);
    if (shape(x, y) > 0 && ctx.tile[y * ctx.W + x] === 0 && tryLake(ctx, x, y, rnd.int(...depthRange), type, minCells)) return true;
  }
  return false;
}

/** Command. Fill a basin with slush (a solid) starting at a random open cell. Returns true on success. */
function slushLake(ctx, rnd, rect, shape) {
  for (let t = 0; t < LAKE_TRIES; t++) {
    const x = rnd.int(rect.x0, rect.x1), y0 = rnd.int(rect.y0, rect.y1);
    if (shape(x, y0) <= 0 || ctx.tile[y0 * ctx.W + x] !== 0) continue;
    const f = floorBelow(ctx, x, y0, 60);
    if (f < 0) continue;
    const cells = collectBasin(ctx, x, f - 1, f - rnd.int(...SLUSH_DEPTH), SLUSH_CAP);
    if (cells) { fillBasinSolid(ctx, cells, T.slush); return true; }
  }
  return false;
}

/** Command. Glowcap Hollow: a large cavern complex of glowing moss and glowcap soil with glowcap walls. */
function buildGlowcap(ctx, rnd, rect, noise) {
  const shape = makeZoneShape(ctx, rect, "glow");
  carveCavity(ctx, rect, shape, "glowcav", GLOW_CAVITY.wavelength, GLOW_CAVITY.threshold);
  const {W, tile} = ctx;
  eachInZone(ctx, rect, shape, (i, x, y, s) => {
    if (s > 0.06 && ctx.wall[i] !== 0) ctx.wall[i] = WALL.glowcap_wall;
    if (!CONVERTIBLE[tile[i]] || !touchesAir(ctx, i) || !borderTakes(s, hash2(x, y, 3) / 4294967296)) return;
    const u = hash2(x, y, 5) / 4294967296;
    if (tile[i - W] === 0) tile[i] = u < GLOW_MUD_CHANCE ? T.glowcap_mud : T.glowmoss;
    else tile[i] = u < GLOW_MOSS_CHANCE ? T.glowmoss : T.moss_stone;
  });
  for (let n = 0; n < SMALL_LAKES; n++) lakeInZone(ctx, rnd, rect, shape, LIQ.WATER, LAKE_DEPTH, WATER_MIN_CELLS);
  const cx = (rect.x0 + rect.x1) >> 1, cy = (rect.y0 + rect.y1) >> 1;
  connectToCaves(ctx, noise, cx, cy, rect, CONNECT_COUNT, CONNECT_R);
}

/** Command. Frost caverns: frozen stone, ice veins, snow floors, ice walls, slush and water lakes, rimesteel ore. */
function buildFrost(ctx, rnd, rect, noise) {
  const shape = makeZoneShape(ctx, rect, "frost");
  carveCavity(ctx, rect, shape, "frostcav", FROST_CAVITY.wavelength, FROST_CAVITY.threshold);
  const w = rect.x1 - rect.x0 + 1, h = rect.y1 - rect.y0 + 1;
  const iceField = makeField(ctx.fractalFor("zones", 2, "frostice"), w, h, 4, ICE_FIELD_FREQ, ICE_FIELD_FREQ);
  const {W, tile} = ctx;
  eachInZone(ctx, rect, shape, (i, x, y, s) => {
    const blob = iceField.sample(x - rect.x0, y - rect.y0);
    if (s > 0.06 && ctx.wall[i] !== 0) ctx.wall[i] = blob > SNOW_WALL_BLOB ? WALL.snow_wall : WALL.ice_wall;
    if (!CONVERTIBLE[tile[i]] || !borderTakes(s, hash2(x, y, 3) / 4294967296)) return;
    const onFloor = tile[i - W] === 0 && tile[i + W] !== 0;
    tile[i] = onFloor && hash2(x, y, 9) / 4294967296 < SNOW_FLOOR_CHANCE ? T.snow : blob > ICE_BLOB_MIN ? T.ice : T.frozen_stone;
  });
  for (let n = 0; n < FROST_WATER_LAKES; n++) lakeInZone(ctx, rnd, rect, shape, LIQ.WATER, LAKE_DEPTH, WATER_MIN_CELLS);
  for (let n = 0; n < FROST_SLUSH_LAKES; n++) slushLake(ctx, rnd, rect, shape);
  const veins = Math.round((w * h / MILLION) * RIMESTEEL_DENSITY);
  scatterVeins(ctx, rnd, "rimesteel_ore", hostSet(["frozen_stone"]), veins, rect, RIMESTEEL_SIZE);
  const cx = (rect.x0 + rect.x1) >> 1, cy = (rect.y0 + rect.y1) >> 1;
  connectToCaves(ctx, noise, cx, cy, rect, CONNECT_COUNT, CONNECT_R);
}

/** Command. Pile sand on cave floors: a heap `height` tall centred on column x, each column resting on the first floor found near `floorY`. */
function sandPile(ctx, x, floorY, height) {
  const {W, tile} = ctx;
  for (let dx = -2 * height; dx <= 2 * height; dx++) {
    const hgt = height - Math.floor(Math.abs(dx) / 2);
    if (hgt <= 0) continue;
    let fy = -1;
    for (let y = floorY - PILE_SEARCH; y <= floorY + PILE_SEARCH; y++) if (NATURAL[tile[y * W + x + dx]] && tile[(y - 1) * W + x + dx] === 0) { fy = y; break; }
    for (let k = 1; fy > 0 && k <= hgt && tile[(fy - k) * W + x + dx] === 0; k++) tile[(fy - k) * W + x + dx] = T.sand;
  }
}

/** Command. A buried sandstone-brick ruin room across a floor at (x, floorY): open on both sides (so tunnels stay passable), chest and torch inside. */
function buildRuin(ctx, x, floorY) {
  const x0 = x - (RUIN_W >> 1), y0 = floorY - RUIN_H + 1;
  boxRoom(ctx, x0, y0, RUIN_W, RUIN_H + 1, T.sandstone_brick, WALL.sandstone_wall);
  paint(ctx, x0, floorY - RUIN_GAP_H + 1, 1, RUIN_GAP_H, 0);  // doorway gaps in both side walls
  paint(ctx, x0 + RUIN_W - 1, floorY - RUIN_GAP_H + 1, 1, RUIN_GAP_H, 0);
  paint(ctx, x0 - 3, floorY - RUIN_GAP_H + 1, 3, RUIN_GAP_H, 0);
  paint(ctx, x0 + RUIN_W, floorY - RUIN_GAP_H + 1, 3, RUIN_GAP_H, 0);
  placeChest(ctx, x - 1, floorY - 1, 0, "chest_sand");
  putObject(ctx, x0 + 2, floorY - RUIN_GAP_H - 1, "torch");
  putObject(ctx, x0 + RUIN_W - 3, floorY - RUIN_GAP_H - 1, "torch");
}

/** Command. Sandstone vaults under the dunes: sandstone and hardsand caverns, drifts, spike pits, dart-trap corridors and buried ruins. */
function buildSand(ctx, rnd, rect, noise) {
  const shape = makeZoneShape(ctx, rect, "sand");
  carveCavity(ctx, rect, shape, "sandcav", SAND_CAVITY.wavelength, SAND_CAVITY.threshold);
  const {W, tile} = ctx;
  eachInZone(ctx, rect, shape, (i, x, y, s) => {
    if (s > 0.06 && ctx.wall[i] !== 0) ctx.wall[i] = WALL.sandstone_wall;
    if (CONVERTIBLE[tile[i]] && borderTakes(s, hash2(x, y, 3) / 4294967296)) tile[i] = hash2(x, y, 13) / 4294967296 < HARDSAND_CHANCE ? T.hardsand : T.sandstone;
  });
  const floors = floorCells(ctx, rect, shape);
  if (floors.length) {
    const pick = () => floors[rnd.int(0, floors.length - 1)];
    for (let n = 0; n < SAND_PILES; n++) { const i = pick(); sandPile(ctx, i % W, (i - (i % W)) / W, rnd.int(...PILE_HEIGHT)); }
    for (let n = 0; n < SPIKE_PITS; n++) {  // a row of spikes replaces floor blocks
      const i = pick(), len = rnd.int(...SPIKE_PIT_LEN);
      for (let k = 0; k < len; k++) if (NATURAL[tile[i + k]] && tile[i + k - W] === 0) tile[i + k] = T.spikes;
    }
    for (let n = 0; n < DART_TRAPS; n++) {  // pressure plate on the floor, a dart trap built into the wall across the corridor
      const i = pick(), x = i % W, y = (i - x) / W, dir = rnd.sign();
      let tx = x + dir;
      for (let k = 0; k < DART_REACH && tile[(y - 1) * W + tx] === 0; k++) tx += dir;
      if (tile[(y - 1) * W + tx] !== 0 && Math.abs(tx - x) > 2 && ctx.world.canPlaceObject(x, y - 1, "pressure_plate")) {
        tile[(y - 1) * W + tx] = T.dart_trap;
        putObject(ctx, x, y - 1, "pressure_plate");
      }
    }
    for (let n = 0, placed = 0; n < RUINS * 6 && placed < RUINS; n++) {
      const i = pick(), x = i % W, y = (i - x) / W;
      if (tile[i + 1] !== 0 && tile[i - 1] !== 0 && shape(x, y) > 0.2) { buildRuin(ctx, x, y); placed++; }
    }
  }
  const cx = (rect.x0 + rect.x1) >> 1, cy = (rect.y0 + rect.y1) >> 1;
  connectToCaves(ctx, noise, cx, cy, rect, CONNECT_COUNT, CONNECT_R);
}

/** Query. Planned zone rectangles in build order: the three biome-bound zones first, then glowcap hollows placed in free space. */
function planZones(ctx, rnd) {
  const {W, H, layers, meta} = ctx, zones = [];
  const span = key => meta.surfaceBiomes.find(s => s.key === key);
  const under = (key, zoneKey, top, height, maxWidth) => {
    const s = span(key), width = Math.min(s.x1 - s.x0 + 1 - 2 * ZONE_INSET, maxWidth), mid = (s.x0 + s.x1) >> 1;
    const y0 = layers.cavern + top;
    return zoneRect(zoneKey, mid - (width >> 1), y0, mid - (width >> 1) + width - 1, y0 + Math.round(height * H));
  };
  const frost = under("frost", "frost_caverns", FROST_TOP, FROST_HEIGHT, ZONE_MAX_WIDTH);
  const sand = under("dunes", "sand_caverns", SAND_TOP, SAND_HEIGHT, ZONE_MAX_WIDTH);
  const hive = under("bog", "amberhive", Math.round(HIVE_TOP * H), HIVE_HEIGHT, HIVE_MAX_WIDTH);
  zones.push(frost, sand, hive);
  for (const z of zones) reserve(ctx, toBox(z));
  const glowCount = Math.max(1, Math.round(W * GLOW_PER_COLUMN)), shoreW = span("meadow").x0;
  for (let n = 0; n < glowCount; n++) for (let t = 0; t < GLOW_TRIES; t++) {
    const w = rnd.int(...GLOW_W), h = rnd.int(...GLOW_H), x0 = rnd.int(shoreW + ZONE_GAP, W - shoreW - w - ZONE_GAP);
    const y0 = rnd.int(layers.cavern + GLOW_TOP_BACK, layers.cavern + Math.round((layers.deep - layers.cavern) * GLOW_BAND));
    const z = zoneRect("glowcap", x0, y0, x0 + w - 1, y0 + h - 1);
    if (isFree(ctx, toBox(z), ZONE_GAP)) { zones.push(z); reserve(ctx, toBox(z)); break; }
  }
  return zones;
}

/** Command. Stage entry point. */
export function runUndergroundBiomes(ctx) {
  const rnd = ctx.rngFor("underground"), noise = ctx.noiseFor("underground", "tunnels");
  const builders = {glowcap: buildGlowcap, frost_caverns: buildFrost, sand_caverns: buildSand};
  const zones = planZones(ctx, rnd);
  zones.forEach((z, k) => {
    ctx.progress(k / zones.length);
    ctx.meta.zones.push({key: z.key, x0: z.x0, y0: z.y0, x1: z.x1, y1: z.y1});
    if (z.key === "amberhive") buildAmberhive(ctx, rnd, z, noise);
    else builders[z.key](ctx, rnd, z, noise);
  });
}

