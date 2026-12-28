/**
 * Crafting: which stations are near the player, which recipes can be made, and the craft itself. DOM-free.
 * A recipe is LISTED once the player has found every ingredient (picked it up once), so the list grows as you explore.
 */
import {TILES} from "../data/tiles.js";
import {ITEM, ITEMS} from "../data/items.js";
import {RECIPES, STATIONS} from "../data/recipes.js";
import {TILE, LIQ} from "../consts.js";

export const STATION_REACH_X = 6, STATION_REACH_Y = 4;  // tiles from the player's centre in which a station counts as nearby
const TAG_PREFIX = "tag:";
const COVERS = Object.fromEntries(STATIONS.map(s => [s.key, s.covers]));
const SNOW_TILES_NEEDED = 30;  // snow or ice tiles near the player for the "snow" requirement

let tagMembers = null;
/** Query. The item keys that stand for a `tag:` ingredient (items whose placed tile has the tag). */
export function itemsWithTag(tag) {
  if (!tagMembers) {
    tagMembers = {};
    for (const it of ITEMS) {
      const tile = it.place && TILES.find(t => t.key === it.place);
      for (const tg of tile?.tags ?? []) (tagMembers[tg] ??= []).push(it.key);
    }
  }
  return tagMembers[tag] ?? [];
}

/**
 * Query. The stations and conditions around a point.
 *
 * @param {import("./game.js").Game} game
 * @returns {{stations: Set<string>, water: boolean, snow: boolean}} station keys (covered lower stations included), water nearby, snow biome nearby
 */
export function nearbyStations(game) {
  const p = game.player, w = game.world;
  const cx = Math.floor((p.x + p.w / 2) / TILE), cy = Math.floor((p.y + p.h / 2) / TILE);
  const stations = new Set(["hand"]);
  let water = false, snow = 0;
  for (let y = cy - STATION_REACH_Y; y <= cy + STATION_REACH_Y; y++) {
    for (let x = cx - STATION_REACH_X; x <= cx + STATION_REACH_X; x++) {
      if (!w.inBounds(x, y)) continue;
      const def = TILES[w.get(x, y)];
      if (def?.station) { stations.add(def.station); for (const c of COVERS[def.station] ?? []) stations.add(c); }
      if (def && (def.key === "snow" || def.key === "ice")) snow++;
      if (w.liquidAt(x, y).type === LIQ.WATER && w.liquidAt(x, y).amount > 0) water = true;
    }
  }
  return {stations, water, snow: snow >= SNOW_TILES_NEEDED};
}

/** Query. Ingredient key -> list of item keys that satisfy it ("tag:wood" -> all woods). */
export const satisfiers = key => (key.startsWith(TAG_PREFIX) ? itemsWithTag(key.slice(TAG_PREFIX.length)) : [key]);

/** Query. Does an inventory hold the amount for one ingredient (tags count every matching item together)? */
export const hasIngredient = (inv, key, n) => satisfiers(key).reduce((sum, k) => sum + inv.count(k), 0) >= n;

/** Query. Are the extra conditions of a recipe (tags like "needs: water") met? */
function conditionsMet(recipe, near) {
  for (const t of recipe.tags ?? []) {
    if (t === "needs: water" && !near.water) return false;
    if (t === "needs: snow" && !near.snow) return false;
  }
  return true;
}

/** Query. Can this recipe be made right now (station, conditions, ingredients, room for the result)? */
export function canCraft(recipe, inv, near) {
  const station = recipe.station ?? "hand";
  if (!near.stations.has(station)) return false;
  if (!conditionsMet(recipe, near)) return false;
  for (const [k, n] of Object.entries(recipe.in)) if (!hasIngredient(inv, k, n)) return false;
  return inv.canFit(recipe.out, recipe.n ?? 1);
}

/** Query. Has the player found every ingredient of the recipe (so it is listed)? */
export const isListed = (recipe, discovered) => Object.keys(recipe.in).every(k => satisfiers(k).some(s => discovered.has(s)));

/**
 * Query. Recipes to show: the ones the player knows. `craftableOnly` keeps those that can be made now. Creative mode lists everything.
 *
 * @returns {{recipe: object, craftable: boolean}[]} craftable first, then by output name
 */
export function listRecipes(game, {craftableOnly = false, search = ""} = {}) {
  const p = game.player, near = nearbyStations(game), q = search.trim().toLowerCase();
  const rows = [];
  for (const recipe of RECIPES) {
    if (!game.creative && !isListed(recipe, p.discovered)) continue;
    if (q && !ITEM[recipe.out]?.name.toLowerCase().includes(q)) continue;
    const craftable = canCraft(recipe, p.inv, near);
    if (craftableOnly && !craftable) continue;
    rows.push({recipe, craftable});
  }
  rows.sort((a, b) => b.craftable - a.craftable || (ITEM[a.recipe.out]?.name ?? "").localeCompare(ITEM[b.recipe.out]?.name ?? ""));
  return rows;
}

/** Command. Take the ingredients of a recipe out of the inventory (tags use whichever matching item the player holds most of first). */
function consume(inv, recipe) {
  for (const [k, need] of Object.entries(recipe.in)) {
    let left = need;
    const options = satisfiers(k).filter(s => inv.count(s) > 0).sort((a, b) => inv.count(b) - inv.count(a));
    for (const s of options) {
      const t = Math.min(left, inv.count(s));
      inv.remove(s, t); left -= t;
      if (left === 0) break;
    }
  }
}

/**
 * Command. Craft a recipe once. Returns true when it was made. Creative mode skips the ingredients.
 *
 * @param {import("./game.js").Game} game
 * @param {object} recipe
 */
export function craft(game, recipe) {
  const p = game.player;
  if (!game.creative && !canCraft(recipe, p.inv, nearbyStations(game))) return false;
  if (!game.creative) consume(p.inv, recipe);
  const left = p.inv.add(recipe.out, recipe.n ?? 1);
  if (left) game.dropItem(recipe.out, left, p.x + p.w / 2, p.y);
  p.discovered.add(recipe.out);
  game.emit("sfx", {key: "craft", x: p.x, y: p.y, vol: 0.6});
  game.emit("crafted", {recipe});
  return true;
}
