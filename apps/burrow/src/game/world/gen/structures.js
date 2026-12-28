/**
 * Stage 9: structures. Warden vaults (the biggest holds the Sovereign hall), abandoned cabins on flat ground in each surface biome,
 * mineshafts with a surface shed, and buried shrines. Every structure is recorded in `meta.structures` and reserves its space so later
 * stages (and other structures) keep away. Chests are placed here and filled with loot in the chests stage.
 */
import {NATURAL, reserve, isFree} from "./grid.js";
import {findFreeRect} from "./rooms.js";
import {buildVault, vaultSize} from "./vault.js";
import {buildCabin, CABIN_W, CABIN_H} from "./cabin.js";
import {buildMineshaft, SHED_W, SHED_H, GALLERY_H} from "./mineshaft.js";
import {buildShrine, SHRINE_W, SHRINE_H} from "./shrine.js";

const PLACE_TRIES = 80;
const VAULT_PER_COLUMN = 1 / 1000, VAULT_PAD = 10, VAULT_TOP_BACK = 30, VAULT_BOTTOM_BACK = 20;  // vault top starts this far below the cavern line; bottom stays this far above the Glimmerdeep
const BIG_VAULT_COLUMNS_PER_ROOM = 600, BIG_VAULT_ROWS_PER_ROOM = 200, MIN_VAULT_COLS = 3, MIN_VAULT_ROWS = 2;  // grid size scales with world size
const CABIN_PER_COLUMN = 1 / 480, MIN_CABINS = 4, CABIN_BIOMES = ["meadow", "frost", "dunes", "bog", "meadow"], CABIN_FLAT = 4, CABIN_SPAWN_CLEAR = 24, CABIN_EDGE = 20;
const SHAFT_PER_COLUMN = 1 / 800, MIN_SHAFTS = 2, SHAFT_BIOMES = ["meadow", "frost", "dunes", "bog"], SHED_FLAT = 2, GALLERY_LEN = [70, 140], GALLERY_DEPTH_BELOW_CAVERN = 0.12;
const SHRINE_PER_COLUMN = 1 / 520, MIN_SHRINES = 3, SHRINE_TOP_BACK = 20, SHRINE_BOTTOM_BACK = 60, SHRINE_SOLID_SHARE = 0.6, SHRINE_PAD = 6;

/** Pure function. Spread (max - min) of ground heights over columns [x0, x1]. @example spread(Int16Array.of(5, 7, 6), 0, 2) // 2 */
const spread = (ground, x0, x1) => { let lo = Infinity, hi = -Infinity; for (let x = x0; x <= x1; x++) { lo = Math.min(lo, ground[x]); hi = Math.max(hi, ground[x]); } return hi - lo; };

/** Command. Vaults: the first (biggest, with the Sovereign hall) sits low; the rest are smaller. */
function placeVaults(ctx, rnd, noise) {
  const {W, H, layers} = ctx, count = Math.max(2, Math.round(W * VAULT_PER_COLUMN)), shoreW = ctx.meta.surfaceBiomes[0].x1 + 1;
  const bigCols = Math.max(MIN_VAULT_COLS, Math.round(W / BIG_VAULT_COLUMNS_PER_ROOM)), bigRows = Math.max(MIN_VAULT_ROWS + 1, Math.round(H / BIG_VAULT_ROWS_PER_ROOM));
  const order = Array.from({length: count}, (_, i) => i);
  for (let i = count - 1; i > 0; i--) { const j = rnd.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
  for (let n = 0; n < count; n++) {
    ctx.progress(n / count);
    const big = n === 0, cols = big ? bigCols : Math.max(MIN_VAULT_COLS, bigCols - 2), rows = big ? bigRows : Math.max(MIN_VAULT_ROWS, bigRows - 2);
    const size = vaultSize(cols, rows), yMax = layers.deep - VAULT_BOTTOM_BACK - size.h, yMin = big ? Math.max(layers.cavern + VAULT_TOP_BACK, yMax - (layers.deep - layers.cavern) / 4) : layers.cavern + VAULT_TOP_BACK;
    const slot = (W - 2 * shoreW) / count, slotStart = shoreW + slot * order[n];  // one vault per horizontal slot, slots in seeded order, so vaults spread over the world
    const spot = findFreeRect(ctx, rnd, size.w, size.h, Math.round(slotStart + 10), Math.max(Math.round(slotStart + 10), Math.round(slotStart + slot - size.w - 10)), Math.round(yMin), yMax, PLACE_TRIES, VAULT_PAD);
    if (!spot) continue;
    const vault = buildVault(ctx, rnd, noise, {x: spot.x, y: spot.y, cols, rows, colorIndex: n, big});
    reserve(ctx, {x: vault.x - VAULT_PAD, y: vault.y - VAULT_PAD, w: vault.w + 2 * VAULT_PAD, h: vault.h + 2 * VAULT_PAD});
    ctx.meta.structures.push({kind: "vault", ...vault});
    ctx.meta.zones.push({key: "vault", x0: vault.x, y0: vault.y, x1: vault.x + vault.w - 1, y1: vault.y + vault.h - 1});
  }
}

/** Command. Cabins on flat surface ground, cycling through the surface biomes. */
function placeCabins(ctx, rnd) {
  const {W, ground} = ctx, count = Math.max(MIN_CABINS, Math.round(W * CABIN_PER_COLUMN));
  for (let n = 0; n < count; n++) {
    const span = ctx.meta.surfaceBiomes.find(s => s.key === CABIN_BIOMES[n % CABIN_BIOMES.length]);
    for (let t = 0; t < PLACE_TRIES; t++) {
      const x0 = rnd.int(span.x0 + CABIN_EDGE, span.x1 - CABIN_EDGE - CABIN_W), base = ground[x0 + (CABIN_W >> 1)];
      if (Math.abs(x0 - ctx.spawnX) < CABIN_SPAWN_CLEAR || spread(ground, x0 - 3, x0 + CABIN_W + 2) > CABIN_FLAT) continue;
      const box = {x: x0 - 4, y: base - CABIN_H - 4, w: CABIN_W + 8, h: CABIN_H + 8};
      if (!isFree(ctx, box)) continue;
      const cabin = buildCabin(ctx, rnd, span.key, x0, base);
      reserve(ctx, box);
      ctx.meta.structures.push({kind: "cabin", ...cabin});
      break;
    }
  }
}

/** Command. Mineshafts: surface shed, deep shaft, long gallery. */
function placeMineshafts(ctx, rnd) {
  const {W, H, layers, ground} = ctx, count = Math.max(MIN_SHAFTS, Math.round(W * SHAFT_PER_COLUMN));
  for (let n = 0; n < count; n++) {
    const span = ctx.meta.surfaceBiomes.find(s => s.key === SHAFT_BIOMES[n % SHAFT_BIOMES.length]);
    for (let t = 0; t < PLACE_TRIES; t++) {
      const sx = rnd.int(span.x0 + CABIN_EDGE, span.x1 - CABIN_EDGE - SHED_W), len = rnd.int(...GALLERY_LEN);
      const base = ground[sx + 2], galleryY = rnd.int(layers.cavern + 5, layers.cavern + Math.round(GALLERY_DEPTH_BELOW_CAVERN * H));
      const gx0 = sx - rnd.int(Math.round(len * 0.3), Math.round(len * 0.7)), gx1 = gx0 + len;
      if (gx0 < 10 || gx1 > W - 10 || Math.abs(sx - ctx.spawnX) < CABIN_SPAWN_CLEAR || spread(ground, sx - 4, sx + SHED_W + 2) > SHED_FLAT) continue;
      const strip = {x: sx - 4, y: base - SHED_H - 1, w: SHED_W + 8, h: galleryY + GALLERY_H + 2 - (base - SHED_H - 1)};
      const gallery = {x: gx0 - 2, y: galleryY - 2, w: len + 5, h: GALLERY_H + 5};
      if (!isFree(ctx, strip) || !isFree(ctx, gallery)) continue;
      const box = buildMineshaft(ctx, sx, base, galleryY, gx0, gx1);
      reserve(ctx, strip); reserve(ctx, gallery);
      ctx.meta.structures.push({kind: "mineshaft", ...box});
      break;
    }
  }
}

/** Command. Buried shrines inside solid rock. */
function placeShrines(ctx, rnd) {
  const {W, layers, tile} = ctx, count = Math.max(MIN_SHRINES, Math.round(W * SHRINE_PER_COLUMN)), shoreW = ctx.meta.surfaceBiomes[0].x1 + 1;
  for (let n = 0; n < count; n++) {
    for (let t = 0; t < PLACE_TRIES; t++) {
      const spot = findFreeRect(ctx, rnd, SHRINE_W, SHRINE_H, shoreW + 10, W - shoreW - SHRINE_W - 10, layers.cavern + SHRINE_TOP_BACK, layers.deep - SHRINE_BOTTOM_BACK, 1, SHRINE_PAD);
      if (!spot) continue;
      let solid = 0;
      for (let y = spot.y; y < spot.y + SHRINE_H; y++) for (let x = spot.x; x < spot.x + SHRINE_W; x++) solid += NATURAL[tile[y * W + x]];
      if (solid < SHRINE_SOLID_SHARE * SHRINE_W * SHRINE_H) continue;
      ctx.meta.structures.push({kind: "shrine", ...buildShrine(ctx, spot.x, spot.y)});
      reserve(ctx, {x: spot.x - SHRINE_PAD, y: spot.y - SHRINE_PAD, w: SHRINE_W + 2 * SHRINE_PAD, h: SHRINE_H + 2 * SHRINE_PAD});
      break;
    }
  }
}

/** Command. Stage entry point. */
export function runStructures(ctx) {
  const rnd = ctx.rngFor("structures"), noise = ctx.noiseFor("structures", "tunnels");
  placeVaults(ctx, rnd, noise);
  ctx.progress(0.5);
  placeCabins(ctx, rnd);
  ctx.progress(0.7);
  placeMineshafts(ctx, rnd);
  ctx.progress(0.85);
  placeShrines(ctx, rnd);
}
