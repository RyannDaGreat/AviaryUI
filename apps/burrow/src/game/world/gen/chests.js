/**
 * Stage 12: chests and loot. Scatters free-standing chests on cave floors (wood-style in the caverns, frozen in the frost caverns, and so on),
 * then fills EVERY chest placed by any stage (cabins, vaults, mineshafts, shrines, aeries, ruins, hive) with `rollLoot(table, rng)`.
 * A chest is stored as `world.chests.set(idx of its top-left cell, {items: [40 slots of {id, n} or null]})`.
 */
import {T} from "../../data/tiles.js";
import {rollLoot} from "../../data/loot.js";
import {placeChest, floorBelow, EDGE_MARGIN} from "./grid.js";

const CHEST_SLOTS = 40;  // slots per chest (the chest UI shows 40)
const PLACE_TRIES = 400, BOG = 4;  // BOG = biome code in ctx.biomeIdx
const STYLE = {wood: 0, frozen: 1, vault: 2, cinder: 3};
// Free chests: how many per world column (or fixed count), band of rows, table and style. `zone` = take the region from that meta zone.
const SCATTER = [
  {per: 1 / 200, from: "surface+20", to: "cavern", table: "chest_cave", style: STYLE.wood},
  {per: 1 / 80, from: "cavern", to: "deep", table: "chest_cave", style: STYLE.wood},
  {per: 1 / 250, from: "deep", to: "cinder", table: "chest_cave", style: STYLE.wood},
  {count: 5, zone: "frost_caverns", table: "chest_frozen", style: STYLE.frozen},
  {count: 4, zone: "sand_caverns", table: "chest_sand", style: STYLE.wood},
  {count: 3, zone: "amberhive", table: "chest_hive", style: STYLE.wood},
  {per: 1 / 700, from: "cinder+10", to: "lava", table: "chest_cinder", style: STYLE.cinder},
];

/** Pure function. Row for a band name like "surface+20", "cavern", "lava" (the lava sea start). @example bandRow({surface: 324}, 1160, "surface+20") // 344 */
const bandRow = (layers, lavaY, name) => {
  const [key, plus = "0"] = name.split("+");
  return (key === "lava" ? lavaY : layers[key]) + Number(plus);
};

/** Command. Try to place one chest on a cave floor inside a rectangle; returns true on success. */
function scatterChest(ctx, rnd, rect, table, style) {
  const {W} = ctx;
  for (let t = 0; t < PLACE_TRIES; t++) {
    const x = rnd.int(Math.max(EDGE_MARGIN + 2, rect.x0), Math.min(W - EDGE_MARGIN - 3, rect.x1)), y = rnd.int(rect.y0, rect.y1);
    if (ctx.tile[y * W + x] !== 0 || ctx.liq[y * W + x] !== 0) continue;
    const f = floorBelow(ctx, x, y, 30);
    if (f < 0 || ctx.liq[(f - 1) * W + x] !== 0 || ctx.liq[(f - 1) * W + x + 1] !== 0) continue;
    const tableHere = table === "chest_cave" && ctx.biomeIdx[x] === BOG && f < ctx.layers.cavern ? "chest_bog" : table;  // dirt-layer chests under the bog use the bog table
    if (placeChest(ctx, x, f - 2, style, tableHere)) return true;
  }
  return false;
}

/** Command. Fill one chest from its loot table into 40 slots. */
function stock(ctx, rnd, spot) {
  if (ctx.tile[ctx.world.idx(spot.x, spot.y)] !== T.chest) return;  // a later stage built over this chest (it no longer exists), so there is nothing to stock
  const items = new Array(CHEST_SLOTS).fill(null), loot = rollLoot(spot.table, rnd);
  if (loot.length > CHEST_SLOTS) throw new Error("chests: loot table " + spot.table + " rolled " + loot.length + " stacks for a " + CHEST_SLOTS + "-slot chest");
  loot.forEach((stack, k) => { items[k] = {id: stack.id, n: stack.n}; });
  ctx.world.chests.set(ctx.world.idx(spot.x, spot.y), {items});
}

/** Command. Stage entry point. */
export function runChests(ctx) {
  const rnd = ctx.rngFor("chests"), {W, layers, lavaY} = ctx;
  for (const rule of SCATTER) {
    const zone = rule.zone ? ctx.meta.zones.find(z => z.key === rule.zone) : null;
    const rect = zone ?? {x0: 0, x1: W - 1, y0: bandRow(layers, lavaY, rule.from), y1: bandRow(layers, lavaY, rule.to) - 1};
    const count = rule.count ?? Math.round(W * rule.per);
    for (let n = 0; n < count; n++) scatterChest(ctx, rnd, rect, rule.table, rule.style);
  }
  ctx.progress(0.5);
  ctx.chestSpots.forEach((spot, k) => { stock(ctx, rnd, spot); if (k % 16 === 0) ctx.progress(0.5 + 0.5 * k / ctx.chestSpots.length); });
}
