/**
 * Icons of placeable items: the real block, wall or object art, shrunk to fit a 16 x 16 icon with a dark outline.
 * `{tile, state}` icons use art/tiles.js (blocks, platforms) or art/objects.js (objects, in the state the item places); `{wall}` icons use the darkened wall texture.
 */
import {PixelArt, shade} from "./pixel.js";
import {TILES, WALLS} from "../data/tiles.js";
import {drawBlockVariant, drawWallVariant} from "./tiles.js";
import {drawObjectCells} from "./objects.js";
import {finishIcon, iconPalette, ICON} from "./icon_kit.js";

const INNER = ICON - 2;  // content size: the outline takes one pixel on every side
const MIN_COVER = 0.5;  // a shrunk pixel is solid when at least this share of its source pixels is
const LEDGE_ROWS = 5;  // platform icons show the top rows of the texture
const DART_HOLE = "#14141a", FLAME_GLOW = ["#ff7a3a", "#ffd070"], LAMP_GLOW = "#fff08a";
const WALL_RECESS = 0.18;  // how much the top and left edge of a wall icon darken (a recess), and the bottom and right lighten

const TILE_BY_KEY = Object.fromEntries(TILES.map(t => [t.key, t]));
const WALL_BY_KEY = Object.fromEntries(WALLS.map(w => [w.key, w]));

/** Pure function. The tight bounding box [x, y, w, h] of the non-transparent pixels of an image. @example opaqueBox(new PixelArt(4, 4).px(1, 2, "#ffffff")) // [1, 2, 1, 1] */
export function opaqueBox(art) {
  let x0 = art.w, y0 = art.h, x1 = -1, y1 = -1;
  for (let y = 0; y < art.h; y++) for (let x = 0; x < art.w; x++) if (art.solid(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) throw new Error("opaqueBox: image is empty");
  return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

/**
 * Pure function (returns a new image). Shrink an image by box averaging so its longer side is at most `max` pixels; smaller images are returned as they are.
 * Colours average over the solid source pixels; a result pixel is solid when enough of its source pixels are.
 *
 * @param {PixelArt} art any size
 * @param {number} max longest allowed side in pixels
 * @returns {PixelArt} e.g. 48 x 32 shrunk to max 14 gives 14 x 9
 * @example fitDown(new PixelArt(32, 32).fill("#ff0000"), 14).w // 14
 */
export function fitDown(art, max) {
  const k = Math.max(art.w, art.h) / max;
  if (k <= 1) return art;
  const w = Math.max(1, Math.round(art.w / k)), h = Math.max(1, Math.round(art.h / k)), out = new PixelArt(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx0 = Math.floor(x * art.w / w), sx1 = Math.max(sx0 + 1, Math.floor((x + 1) * art.w / w)), sy0 = Math.floor(y * art.h / h), sy1 = Math.max(sy0 + 1, Math.floor((y + 1) * art.h / h));
    const sum = [0, 0, 0];
    let solid = 0, total = 0;
    for (let sy = sy0; sy < sy1; sy++) for (let sx = sx0; sx < sx1; sx++) {
      total++;
      const p = art.get(sx, sy);
      if (p[3] < 128) continue;
      solid++;
      for (let c = 0; c < 3; c++) sum[c] += p[c];
    }
    if (solid / total >= MIN_COVER) out.px(x, y, [sum[0] / solid, sum[1] / solid, sum[2] / solid, 255]);
  }
  return out;
}

/** Pure function. A copy of `src` placed centred on a new 16 x 16 icon. @example centred(new PixelArt(4, 4).fill("#ffffff")).get(8, 8)[3] // 255 */
export function centred(src) {
  const icon = new PixelArt(ICON, ICON);
  return icon.blit(src, Math.floor((ICON - src.w) / 2), Math.floor((ICON - src.h) / 2));
}

/** Command. Marks that tell trap and lamp blocks apart from plain bricks and glass. */
function blockMarks(a, def) {
  if (def.tags?.includes("dart")) { a.rect(5, 6, 4, 3, DART_HOLE); a.px(9, 7, "#c4c9d4").px(10, 7, "#c4c9d4"); }
  if (def.tags?.includes("flame")) for (let x = 4; x < 12; x += 2) a.rect(x, 5, 1, 5, FLAME_GLOW[0]).px(x, 5, FLAME_GLOW[1]);
  if (def.key === "lamp_block") a.circle(7.5, 7.5, 3, LAMP_GLOW).circle(7.5, 7.5, 1.6, "#ffffff");
}

/** Query (draws). The icon of a solid block: the texture without its outer rows, with a dark outline. */
function blockIcon(def) {
  const body = drawBlockVariant(def, 0).crop(1, 1, INNER, INNER);
  blockMarks(body, def);
  return centred(body);
}

/** Query (draws). The icon of a platform: a thin ledge cut from the top rows of the texture. */
function platformIcon(def) {
  const ledge = drawBlockVariant(def, 0).crop(1, 0, INNER, LEDGE_ROWS);
  const icon = new PixelArt(ICON, ICON);
  return icon.blit(ledge, 1, Math.floor((ICON - LEDGE_ROWS) / 2));
}

/** Query (draws). The icon of an object: its art in the item's state, cropped to its pixels and shrunk to fit. */
function objectIcon(def, state) {
  const art = drawObjectCells(def, state), [x, y, w, h] = opaqueBox(art);
  return centred(fitDown(art.crop(x, y, w, h), INNER));
}

/** Query (draws). The icon of a wall: the darkened wall texture with a recess shading on its edges. */
function wallIcon(def) {
  const body = drawWallVariant(def, 0).crop(1, 1, INNER, INNER);
  for (let y = 0; y < INNER; y++) for (let x = 0; x < INNER; x++) {
    const p = body.get(x, y), edge = x === 0 || y === 0 ? -WALL_RECESS : x === INNER - 1 || y === INNER - 1 ? WALL_RECESS : 0;
    if (edge && p[3]) body.px(x, y, shade(p, edge));
  }
  return centred(body);
}

/**
 * Query (draws). The finished 16 x 16 icon of a placeable item.
 *
 * @param {{key: string, icon: {tile?: string, wall?: string, state?: number}}} item
 * @returns {PixelArt} 16 x 16 with outline
 */
export function tileIcon(item) {
  const {icon} = item;
  const def = icon.wall ? WALL_BY_KEY[icon.wall] : TILE_BY_KEY[icon.tile];
  if (!def) throw new Error(`tileIcon: unknown ${icon.wall ? "wall" : "tile"} "${icon.wall ?? icon.tile}" (item ${item.key})`);
  const art = icon.wall ? wallIcon(def) : def.kind === "block" ? blockIcon(def) : def.kind === "platform" ? platformIcon(def) : objectIcon(def, icon.state ?? 0);
  return finishIcon(art, iconPalette([def.c[0], def.c[1], def.c[2] ?? def.c[0]]));
}

