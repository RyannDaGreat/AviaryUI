/**
 * Item icons: `icon:<itemKey>` for every item, 16 x 16. `iconArt(key)` is the one function that draws an icon (art/icons.js reuses it for the DOM).
 * An item icon is `{art, c}` (a painter from the tables below) or `{tile, state}` / `{wall}` (the real block or object art scaled to fit, icon_tiles.js).
 * Painters live in icon_*.js, one table each; none uses Math.random, so an icon is the same every time.
 */
import {ITEM, ITEMS} from "../data/items.js";
import {makeCtx, newIcon, finishIcon} from "./icon_kit.js";
import {tileIcon} from "./icon_tiles.js";
import {TOOL_PAINTERS} from "./icon_tools.js";
import {MELEE_PAINTERS} from "./icon_melee.js";
import {AIMED_PAINTERS} from "./icon_aimed.js";
import {THROW_PAINTERS} from "./icon_throw.js";
import {CHARM_PAINTERS} from "./icon_charm.js";
import {GEAR_PAINTERS} from "./icon_gear.js";
import {GOODS_PAINTERS} from "./icon_goods.js";
import {STUFF_PAINTERS} from "./icon_stuff.js";

const PAINTERS = {...TOOL_PAINTERS, ...MELEE_PAINTERS, ...AIMED_PAINTERS, ...THROW_PAINTERS, ...CHARM_PAINTERS, ...GEAR_PAINTERS, ...GOODS_PAINTERS, ...STUFF_PAINTERS};
const cache = new Map();

/** Pure function. Does a painter exist for this icon art key? @example hasIconPainter("pickaxe") // true */
export const hasIconPainter = art => art in PAINTERS;

/** Query (draws, cached). The finished 16 x 16 icon of an item; throws for an unknown item or an art key with no painter. Do not modify the result. */
export function iconArt(key) {
  let art = cache.get(key);
  if (art) return art;
  const item = ITEM[key];
  if (!item) throw new Error(`iconArt: unknown item "${key}"`);
  const {icon} = item;
  if (icon.tile || icon.wall) { art = tileIcon(item); cache.set(key, art); return art; }
  const painter = PAINTERS[icon.art];
  if (!painter) throw new Error(`iconArt: no painter for art "${icon.art}" (item ${key})`);
  art = newIcon();
  const ctx = makeCtx(item);
  painter(art, ctx);
  finishIcon(art, ctx.P);
  cache.set(key, art);
  return art;
}

/** Command. Register an `icon:<key>` painter for every item on a sprite atlas. */
export function registerIconSprites(atlas) {
  for (const item of ITEMS) atlas.register(`icon:${item.key}`, () => iconArt(item.key));
}
