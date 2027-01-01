/**
 * Item icons for Penguin Voxel, drawn in code. buildIconSheet() paints one square icon per item (ids 1..items.length-1)
 * into a canvas; drawItemIcon() copies one out of it. Block items are little isometric boxes built from the block's own
 * tile pixels (so the icon always matches what you place); everything else is pixel art from the `icon` hint in items.js
 * ({kind, c1, c2, style}). Sprites are painted on a 16 x 16 grid, outlined, and scaled up with nearest-neighbour.
 */
import {BUDDY_ICON_PAINTERS} from "./buddies/icons.js";
import {blocks} from "./blocks.js";
import {items} from "./items.js";
import {FIND_PAINTERS} from "./finds/icons.js";
import {LIGHT_ICON_PAINTERS} from "./light/tiles.js";
import {NATURE_ICON_PAINTERS} from "./nature/icons.js";
import {BIOMES2_ICON_PAINTERS} from "./biomes2/icons.js";
import {AGE_ICON_PAINTERS} from "./ages/icons.js";
import {MILITARY_ICON_PAINTERS} from "./military/icons.js";
import {WEAPON_ICON_PAINTERS} from "./weapons/icons.js";
import {ARMOR_ICON_PAINTERS} from "./armor/icons.js";
import {ARSENAL_ICON_PAINTERS} from "./arsenal/icons.js";
import {PRODUCE_FOOD} from "./produce/icons.js";
import {SHOP_FOOD} from "./shops/foodicons.js";
import {SHOP_ICON_PAINTERS} from "./shops/bookicon.js";
import {LOWTIDE_FOOD} from "./worlds/lowtide/icons.js";
import {ORCHARD_FOOD} from "./deep/biomes/orchard_icons.js";
import {LAB_ICON_PAINTERS} from "./testlab/tiles.js";
import {PORTALGUN_ICON_PAINTERS} from "./portalgun/icon.js";
import {DUNGEON_ICON_PAINTERS} from "./dungeons/icons.js";
import {GAP_ICON_PAINTERS} from "./gaps/index.js";
import {THROWABLE_ICON_PAINTERS} from "./throwables/icons.js";
import {ALLEY_ICON_PAINTERS} from "./leisure/alleyitems.js";
import {BOAT_ICON_PAINTERS} from "./boats/icons.js";
import {BALLOON_ICON_PAINTERS, SUBMARINE_ICON_PAINTERS} from "./assembly/items.js";
import {SLED_ICON_PAINTERS} from "./sleds/icons.js";
import {FARM_ICON_PAINTERS} from "./farm/icons.js";
import {GUIDE_ICON_PAINTERS} from "./liminal/guide/icons.js";
import {GIANT_ICON_PAINTERS} from "./giants/icons.js";
import {SPAWN_ICON_PAINTERS} from "./summon/icons.js";
import {Pixmap, paintTiles, TILE_SIZE, hex, mix, lighten, darken, ramp, makeRng, hashString} from "./textures.js";
import {flagIcon} from "./flags/icon.js";
import {UNDERGROUND_ICON_PAINTERS} from "./deep/biomes/icons.js";
import {FLASHLIGHT_ICON_PAINTERS} from "./flashlights/icons.js";

const SPRITE = 16;
const ICON_COLUMNS = 16;
const TILE_BYTES = TILE_SIZE * TILE_SIZE * 4;
const ISO_FIT = 0.47; // half-width of the isometric cube as a share of the cell (2 * 0.47 = 94 % of the width)
const SHADE_TOP = 0.0;
const SHADE_LEFT = 0.1;
const SHADE_RIGHT = 0.22;
const SILHOUETTE_RIM = 0.3;
const GLASS_MIN_ALPHA = 120; // see-through blocks stay readable in a slot
const INK = [24, 20, 34];
const OUTLINE_ALPHA = 215;
/** Pure function. Whether an icon pixel is part of the one pixel outline drawn around every sprite. @example isOutlinePixel(24, 20, 34, 215) // true */
export const isOutlinePixel = (r, g, b, a) => a === OUTLINE_ALPHA && r === INK[0] && g === INK[1] && b === INK[2];

const WOOD = {hi: [206, 160, 100], mid: [158, 112, 66], lo: [108, 74, 44]};
const STEEL = {hi: [232, 236, 244], mid: [170, 176, 190], lo: [104, 110, 126], dk: [58, 62, 76]};
const ROPE = [196, 160, 100];
const SPARK = [255, 226, 120];

let tileCache = null;
/** Query (paints once, then caches). All tile pixels, as paintTiles() returns them. */
const tileData = () => tileCache ??= paintTiles();

/**
 * Command (sets the module's tile cache). Hands the icons the base tile pixels somebody painted already, so they do not paint every tile a second time (about 1.5 s).
 *
 * @param {Uint8Array} pixels - exactly what paintTiles() returns: TILES.length layers of 16 x 16 RGBA, as painted (the renderer keeps them as `paintedTiles`)
 */
export function useBaseTiles(pixels) { tileCache = pixels; }

/* ------------------------------------------------------------------------------------------------------- pixel tools */

/** Command. Draws ASCII art: rows of up to 16 characters, "." is clear, other characters look up pal. */
function art(p, rows, pal) {
  rows.forEach((row, y) => {
    if (row.length > SPRITE) throw new Error(`icons.js: art row ${y} has ${row.length} characters`);
    [...row].forEach((ch, x) => {
      if (ch === "." || ch === " ") return;
      if (!pal[ch]) throw new Error(`icons.js: art has no colour for "${ch}"`);
      p.set(x, y, pal[ch]);
    });
  });
}

/** Pure function. Whether a point is inside a polygon. @example inPoly(1, 1, [[0, 0], [4, 0], [4, 4], [0, 4]]) // true */
function inPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Command. Fills a polygon (pixel centres); fn(x, y) returns the colour of each pixel inside. */
function poly(p, pts, fn) {
  for (let y = 0; y < SPRITE; y++) for (let x = 0; x < SPRITE; x++) if (inPoly(x + 0.5, y + 0.5, pts)) { const c = fn(x, y); if (c) p.set(x, y, c, c[3] ?? 255); }
}

/**
 * Command. Lumpy shaded blob lit from the upper left (stones, lumps, jelly, pods).
 *
 * @param {number[]} c - base colour
 * @param {Function} r - rng
 * @param {object} o - jag (outline roughness), specks (count of light pixels), hi / lo (extra light, dark)
 */
function blob(p, cx, cy, rx, ry, c, r, {jag = 0.16, specks = 2, flat = 0} = {}) {
  const ph = [r() * 6.28, r() * 6.28], sh = ramp(c, 5, 1);
  p.ellipse(cx, cy, rx * 1.25, ry * 1.25, (nd, dx, dy) => {
    const ang = Math.atan2(dy / ry, dx / rx), lim = (1 + jag * Math.sin(3 * ang + ph[0]) + jag * 0.7 * Math.sin(5 * ang + ph[1])) ** 2 / 1.5625;
    if (nd > lim || (flat && dy > ry * (1 - flat))) return null;
    const lit = -(dx / rx) * 0.6 - (dy / ry) * 0.8;
    return sh[Math.max(0, Math.min(4, Math.round(2 + lit * 1.6 - (nd / lim > 0.7 ? 0.8 : 0))))];
  });
  for (let i = 0; i < specks; i++) { const x = Math.round(cx - rx * 0.5 + r() * rx), y = Math.round(cy - ry * 0.5 + r() * ry * 0.8); if (p.get(x, y)[3]) p.set(x, y, sh[4]); }
}

/** Command. Adds a one pixel outline around every opaque pixel (never wraps). */
function outline(p, col = INK, a = OUTLINE_ALPHA) {
  const marks = [];
  for (let y = 0; y < SPRITE; y++) for (let x = 0; x < SPRITE; x++) {
    if (p.get(x, y)[3]) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => p.get(x + dx, y + dy)?.[3] > 0)) marks.push([x, y]);
  }
  for (const [x, y] of marks) p.set(x, y, col, a);
}

/**
 * Command. Paints a diagonal tool: fn(a, b) -> colour or null for every pixel. a runs along the handle from the lower-left
 * end (0) toward the upper-right (about 14); b runs across it, positive toward the upper-left. Units are diagonal pixel steps.
 */
function tool(p, fn) { p.each((x, y) => fn((x - y + 14) / 2, (15 - x - y) / 2)); }

/** Pure function. Handle colour at (a, b), a two pixel wide diagonal from a0 to a1; null elsewhere. @example handleAt(5, 0, 0.5, 10) // WOOD.hi */
const handleAt = (a, b, a0 = 0.5, a1 = 10.5) => a >= a0 && a <= a1 && b >= -0.5 && b <= 0 ? (b === 0 ? WOOD.hi : WOOD.mid) : null;

/** Pure function. The shades an icon uses for its two colours: [highlight, light, dark, deep]. */
const duo = (c1, c2) => {
  const a = hex(c1), b = c2 ? hex(c2) : darken(a, 0.35);
  return [lighten(a, 0.5), a, b, darken(b, 0.4)];
};

/* ------------------------------------------------------------------------------------------------------------- tools */

/** Command. Pickaxe: curved head bent over the handle end. */
function pickaxe(p, ic) {
  const [hi, c1, c2] = duo(ic.c1, ic.c2);
  tool(p, (a, b) => {
    const a0 = 11.2 - 0.27 * b * b, ab = Math.abs(b), side = a - a0;
    if (ab <= 4.9 && Math.abs(side) <= (ab > 3.9 ? 0.6 : 1.15)) return side > 0.3 ? (b > 0.5 ? hi : c1) : c2;
    return handleAt(a, b, 0.5, 11.5);
  });
}

/** Command. Hatchet: a fanned blade on one side of the handle top, a butt on the other. */
function hatchet(p, ic) {
  const [hi, c1, c2, deep] = duo(ic.c1, ic.c2);
  tool(p, (a, b) => {
    const blade = b >= 0.5 && b <= 4.1 - 0.1 * (a - 7) ** 2 && Math.abs(a - 7) <= 1.2 + (b - 0.5) * 0.8;
    if (blade) return b > 3.1 ? hi : b > 1.8 ? c1 : c2;
    if (b >= -1.3 && b <= -0.5 && Math.abs(a - 7) <= 1.1) return deep;
    return handleAt(a, b, 0.5, 10.5);
  });
}

/** Command. Spade: a pointed blade (broad shoulders, straight edges to the tip) on the end of a handle with a short grip. */
function spade(p, ic) {
  const [hi, c1, c2] = duo(ic.c1, ic.c2);
  tool(p, (a, b) => {
    const hw = Math.min(2.4, (14.4 - a) * 0.9 + 0.2);
    if (a >= 8 && a <= 14.4 && Math.abs(b) <= hw) return b > 0.8 ? hi : b > -0.7 ? c1 : c2;
    if (a >= 0.4 && a <= 1.6 && Math.abs(b) <= 1.6) return b > 0 ? WOOD.hi : WOOD.mid;
    return handleAt(a, b, 0.5, 9);
  });
}

/** Command. Sword: grip, guard and a long thin blade. */
function sword(p, ic) {
  const [hi, c1, c2, deep] = duo(ic.c1, ic.c2);
  tool(p, (a, b) => {
    const hw = Math.min(0.75, (14.6 - a) * 0.7);
    if (a >= 4.4 && a <= 14.6 && Math.abs(b) <= hw) return b > 0.1 ? hi : b < -0.1 ? c1 : lighten(c1, 0.15);
    if (a >= 3.4 && a < 4.4 && Math.abs(b) <= 3) return b > 0 ? c2 : deep;
    if (a >= 0.4 && a <= 1.4 && Math.abs(b) <= 1) return deep;
    return handleAt(a, b, 1.4, 3.4);
  });
}

/** Command. Mallet: a fat banded head on a handle. */
function mallet(p, ic) {
  const [hi, c1, c2, deep] = duo(ic.c1, ic.c2);
  tool(p, (a, b) => {
    if (a >= 7.8 && a <= 12.6 && Math.abs(b) <= 3.4) return a > 11.9 || a < 8.5 ? deep : b > 1.6 ? hi : b < -1.8 ? c2 : c1;
    return handleAt(a, b, 0.5, 9);
  });
}

/* ----------------------------------------------------------------------------------------------------------- guns */

const GUN_ART = {
  pebble_pistol: [
    "",
    "",
    "",
    "..mmmmmmmmmmmm..",
    ".mMMMMMMMMMMMMo.",
    ".nMMMMMMMMMMMMo.",
    "..nnnnnnnnnnnn..",
    "...wWWnnnn......",
    "...wWWx..n......",
    "...wWWx.nn......",
    "...wWWx.........",
    "..wWWWx.........",
    "..wWWWx.........",
    "..xxxxx.........",
  ],
  spore_popper: [
    "",
    "...........mmmm.",
    "....mmmmmmmMMMn.",
    "...mMMMMMMMMMMo.",
    "...nMMMMMMMMMMo.",
    "...nnnnnnnnMMMn.",
    "..wWWWWWWWx.nnn.",
    ".wWWWWWWWx..nyn.",
    ".wWWWWWWx...nn..",
    ".xWWWWx.........",
    "..xWWx..........",
    "...xx...........",
  ],
  cinder_cannon: [
    "",
    "......y.........",
    "......f.........",
    "..xxxxxxxxxxx...",
    ".xwwwwwwwwxMMx..",
    ".xWWWWWWWWxMoMx.",
    ".xWWWWWWWWxMoMx.",
    ".xxxxxxxxxxMMx..",
    "..xxxxxxxxxxx...",
    "...bBBb..bBBb...",
    "...bBBb..bBBb...",
    "...BBBB..BBBB...",
  ],
  frost_spitter: [
    "",
    "..mmmm..........",
    ".mMMMMm.........",
    ".mMwMMMm........",
    ".mMMMMMm.nnnn...",
    ".mMMMMMmnMMMMn..",
    "..mMMMm.nMMMMMo.",
    "...nnn.nnnnnnn..",
    "....nWWWWWn.....",
    "....wWWx........",
    "....wWWx........",
    "....wWWx........",
    "....xxxx........",
  ],
  zap_coil: [
    "",
    "..............y.",
    ".............yy.",
    ".nWnWnWnWn.yyyy.",
    ".WWWWWWWWWWyyy..",
    ".MwMwMwMwMn.yy..",
    ".nMnMnMnMnMy.y..",
    "..nnnnnnnn......",
    "...wWWx.........",
    "...wWWx.........",
    "...wWWx.........",
    "...xxxx.........",
  ],
};

/** Command. One of six guns, each with its own silhouette. c1 is the stock and body, c2 the metal or accent. */
function gun(p, ic) {
  const c1 = hex(ic.c1), c2 = hex(ic.c2);
  if (ic.style === "bolt_slinger") return slinger(p, c1, c2);
  const rows = GUN_ART[ic.style];
  if (!rows) throw new Error(`icons.js: unknown gun style "${ic.style}"`);
  const body = [lighten(c1, 0.35), c1, darken(c1, 0.4)];
  const metal = [lighten(c2, 0.4), c2, darken(c2, 0.4)];
  const frost = ic.style === "frost_spitter";
  art(p, rows, {
    w: body[0], W: body[1], x: body[2], m: metal[0], M: metal[1], n: metal[2], o: [20, 18, 28], y: SPARK, f: [255, 120, 44], b: WOOD.mid, B: WOOD.lo,
    ...(frost ? {w: [224, 246, 255], W: c1} : {}),
  });
}

/** Command. Crossbow-like slinger seen from above: wooden stock, curved steel bow at the front, drawn string, a bolt on top. */
function slinger(p, wood, steel) {
  const w = [lighten(wood, 0.3), wood, darken(wood, 0.4)], bow = [lighten(steel, 0.35), steel, darken(steel, 0.35)];
  // everything inside columns and rows 1..14, so icons.js has room for the outline on every side
  p.rect(1, 6, 2, 5, w[1]); p.rect(1, 6, 2, 1, w[0]); p.rect(2, 7, 9, 3, w[1]); p.rect(2, 7, 9, 1, w[0]); p.rect(2, 9, 9, 1, w[2]);
  p.rect(4, 10, 3, 4, w[1]); p.rect(4, 10, 1, 4, w[0]); p.rect(6, 10, 1, 4, w[2]);
  p.line(6, 7, 10, 2, STEEL.hi); p.line(6, 9, 10, 13, STEEL.hi);
  for (const [x0, y0, x1, y1] of [[9, 1, 12, 4], [12, 4, 12, 11], [12, 11, 9, 14]]) { p.line(x0, y0, x1, y1, bow[1]); p.line(x0 + 1, y0, x1 + 1, y1, bow[2]); }
  p.rect(12, 5, 1, 5, bow[0]);
  p.line(4, 6, 14, 6, bow[0]); p.set(14, 6, STEEL.hi); p.set(13, 5, STEEL.hi); p.set(13, 7, STEEL.hi);
}

/* ------------------------------------------------------------------------------------------------------- materials */

/** Command. Diagonal two pixel stick with a knot and a broken end. */
function stick(p, ic) {
  tool(p, (a, b) => handleAt(a, b, 1, 13) ? (Math.abs(a - 6) < 0.6 && b === 0 ? WOOD.lo : handleAt(a, b, 1, 13)) : null);
  p.set(9, 8, WOOD.lo); p.set(10, 8, WOOD.mid); p.set(11, 7, WOOD.hi);
}

/** Command. Coal: dark lump with glints. */
function coal(p, ic, r) { blob(p, 8, 9, 5.4, 4.6, hex("#34343a"), r, {specks: 0}); for (const [x, y] of [[6, 6], [10, 8], [7, 10]]) p.set(x, y, [150, 156, 176]); p.set(6, 7, [92, 96, 112]); }

/** Command. Pebble: small smooth stone. */
function pebble(p, ic, r) { blob(p, 8, 9, 5.4, 4.3, hex(ic.c1), r, {jag: 0.1, specks: 1}); }

/** Glint colours of the lumps that have their own (the rest glint rusty brown). */
const LUMP_GLINT = {copper_lump: [112, 214, 176], gold_nugget: [255, 244, 190], silver_lump: [250, 252, 255]};

/** Command. Ore lump with glints of its metal. */
function lump(p, ic, r) {
  const c = hex(ic.c1);
  blob(p, 8, 9, 5.6, 4.8, c, r, {jag: 0.22, specks: 3});
  for (let i = 0; i < 3; i++) p.set(5 + Math.floor(r() * 6), 7 + Math.floor(r() * 5), LUMP_GLINT[ic.kind] ?? [118, 78, 56]);
}

/** Command. Ingot: bevelled bar with a bright top. */
function ingot(p, ic, r) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  poly(p, [[4, 3.5], [11.5, 3.5], [15, 8], [1, 8]], (x, y) => y === 4 ? sh[4] : sh[3]);
  for (let y = 8; y < 13; y++) for (let x = 1; x < 15; x++) p.set(x, y, x > 12 ? sh[1] : y === 8 ? sh[3] : y === 12 ? sh[1] : sh[2]);
  p.set(5, 5, [255, 255, 255]); p.set(4, 9, sh[4]); p.set(3, 10, sh[3]);
  if (ic.kind === "slag_steel") for (const [x, y] of [[6, 10], [7, 10], [9, 9], [10, 9], [5, 11], [11, 11]]) p.set(x, y, [255, 150, 60]);
}

/** Command. Slag chunk: dark glassy rock with glowing cracks. */
function slagChunk(p, ic, r) {
  blob(p, 8, 9, 5.6, 4.8, hex("#4a2a26"), r, {jag: 0.22, specks: 0});
  for (const [x, y, c] of [[6, 7, [255, 138, 40]], [7, 8, [255, 190, 70]], [8, 9, [255, 138, 40]], [9, 10, [220, 80, 30]], [10, 8, [255, 138, 40]], [11, 7, [220, 80, 30]]]) p.set(x, y, c);
}

/** Command. Sunstone: orange cut stone with sparks. */
function sunstone(p, ic) {
  const c = hex(ic.c1), pts = [[5, 2], [11, 2], [14.5, 6], [8, 14.5], [1.5, 6]];
  poly(p, pts, (x, y) => {
    const dx = x - 8, dy = y - 6;
    if (y < 4.5) return dx < 0 ? lighten(c, 0.5) : lighten(c, 0.3);
    return dy > 2.2 + Math.abs(dx) * -0.6 + 1 ? (dx < 0 ? c : darken(c, 0.25)) : dx < -1 ? lighten(c, 0.25) : dx < 3 ? c : darken(c, 0.2);
  });
  for (const [x, y] of [[5, 4], [6, 4], [7, 5]]) p.set(x, y, [255, 252, 220]);
  p.set(13, 2, SPARK); p.set(12, 1, SPARK); p.set(13, 1, [255, 255, 255]);
}

/** Command. Frostgem: pale blue pointed crystal. */
function frostgem(p, ic) {
  const c = hex(ic.c1);
  poly(p, [[8, 1], [12, 5], [12, 10], [8, 15], [4, 10], [4, 5]], (x, y) => {
    if (y < 5.5) return x < 8 ? lighten(c, 0.6) : lighten(c, 0.3);
    return x < 6 ? lighten(c, 0.35) : x < 8 ? c : x < 10 ? darken(c, 0.2) : darken(c, 0.4);
  });
  p.set(6, 4, [255, 255, 255]); p.set(5, 6, [255, 255, 255]); p.set(6, 6, lighten(c, 0.8));
}

/** Command. Fiber: a twisted bundle of strands tied in the middle. */
function fiber(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  for (let k = 0; k < 4; k++) {
    let px = 2 + k, py = 14 - k * 0.6;
    for (let t = 1; t <= 8; t++) {
      const nx = 2 + k + t * 1.2 + Math.sin(t * 0.9 + k * 1.7) * 1.3, ny = 14 - k * 0.6 - t * 1.4;
      p.line(px, py, nx, ny, sh[1 + (k % 3)]); p.set(nx + 1, ny, sh[k % 2 ? 0 : 3]);
      px = nx; py = ny;
    }
  }
  p.rect(6, 8, 3, 3, WOOD.mid); p.rect(6, 8, 3, 1, WOOD.hi); p.rect(6, 10, 3, 1, WOOD.lo);
}

/** Command. Tuft: a puff of white fluff. */
function tuft(p, ic) {
  const c = hex(ic.c1);
  for (const [x, y, rad] of [[5.5, 9.5, 3.4], [10.5, 9.5, 3.4], [8, 6.5, 3.8], [8, 10.5, 3.6]])
    p.ellipse(x, y, rad, rad, (nd, dx, dy) => dy > 1.4 ? darken(c, 0.18) : dy > 0 ? mix(c, [150, 170, 210], 0.2) : dx < 0 ? [255, 255, 255] : c);
}

/** Command. Feather: a quill with a swept vane. */
function feather(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 0.8);
  tool(p, (a, b) => {
    const hw = a < 3 ? 0 : Math.min(2.8, (a - 3) * 0.7, (14.3 - a) * 0.8);
    if (Math.abs(b + 0.2) <= hw) return Math.abs(b + 0.2) < 0.3 ? sh[1] : b > 0 ? sh[4] : sh[3 - (Math.floor(a) % 2)];
    return a >= 0.5 && a <= 5 && b >= -0.5 && b <= 0 ? sh[2] : null;
  });
}

/** Command. Spore pod: a purple seed pod with pale spots and a spark of spores. */
function spore(p, ic, r) {
  const c = hex(ic.c1);
  blob(p, 8, 9, 5, 4.6, c, r, {jag: 0.08, specks: 0});
  p.rect(7, 3, 2, 3, darken(c, 0.4));
  for (const [x, y] of [[6, 8], [9, 7], [8, 11], [11, 10]]) { p.set(x, y, lighten(c, 0.7)); p.set(x + 1, y, lighten(c, 0.45)); }
  p.set(3, 4, lighten(c, 0.6)); p.set(13, 5, lighten(c, 0.6)); p.set(12, 2, lighten(c, 0.8));
}

/** Command. Glow dust: a small mound with bright sparkles. */
function glowDust(p, ic) {
  const c = hex(ic.c1);
  p.ellipse(8, 12, 6, 3, (nd, dx, dy) => dy > 0.7 ? darken(c, 0.5) : nd > 0.6 ? darken(c, 0.2) : c);
  p.ellipse(8, 11, 3.5, 1.6, (nd, dx) => dx < 0 ? lighten(c, 0.6) : lighten(c, 0.3));
  for (const [x, y, s] of [[5, 5, 1], [10, 3, 1], [8, 8, 0], [12, 7, 0], [3, 9, 0]]) {
    p.set(x, y, [255, 255, 255]);
    if (s) { p.set(x - 1, y, lighten(c, 0.5)); p.set(x + 1, y, lighten(c, 0.5)); p.set(x, y - 1, lighten(c, 0.5)); p.set(x, y + 1, lighten(c, 0.5)); }
  }
}

/** Command. Jelly: a wobbly glossy dome. */
function jelly(p, ic, r) {
  const c = hex(ic.c1);
  p.ellipse(8, 9.5, 6, 5, (nd, dx, dy) => dy > 3 ? darken(c, 0.35) : nd > 0.7 ? darken(c, 0.18) : dx < -1.5 && dy < -1 ? lighten(c, 0.35) : c);
  p.rect(4, 12, 8, 1, darken(c, 0.4));
  p.set(5, 6, [255, 255, 255]); p.set(6, 6, [255, 255, 255]); p.set(5, 7, lighten(c, 0.7));
  p.set(10, 12, lighten(c, 0.5));
}

/** Command. Hide: a folded pelt with stitches. */
function hide(p, ic, r) {
  const c = hex(ic.c1), sh = ramp(c, 5, 0.9);
  poly(p, [[3, 3], [13, 2], [14, 7], [12, 8], [14, 13], [4, 14], [2, 9], [4, 7]], (x, y) => sh[(x + y) % 5 === 0 ? 3 : x < 7 && y < 8 ? 3 : y > 11 ? 1 : 2]);
  for (let i = 0; i < 4; i++) p.set(6 + i * 2, 8, sh[4]);
  for (const [x, y] of [[4, 4], [11, 4], [5, 12], [12, 12]]) p.set(x, y, sh[0]);
}

/** Command. Bone: a diagonal bone with a knob pair at each end. */
function bone(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 0.8);
  tool(p, (a, b) => {
    if (a >= 2.5 && a <= 12.5 && b >= -0.5 && b <= 0) return b === 0 ? sh[4] : sh[3];
    for (const [ea, eb] of [[2, 0.8], [2, -1.2], [13, 0.8], [13, -1.2]]) if (Math.hypot(a - ea, b - eb) < 1.05) return b > 0 ? sh[4] : sh[3];
    return null;
  });
}

/** Command. A cut of meat on a bone; raw is pink with white marbling, cooked is brown with grill marks. */
function chop(p, ic, r, cooked = false) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  p.rect(11, 9, 3, 2, [230, 224, 206]); p.set(13, 8, [230, 224, 206]); p.set(14, 8, [210, 204, 186]); p.set(13, 11, [210, 204, 186]); p.set(14, 11, [210, 204, 186]);
  p.ellipse(7, 8.5, 6, 5, (nd, dx, dy) => nd > 0.72 ? darken(c, 0.3) : dy < -1 && dx < 0 ? sh[3] : sh[2]);
  if (cooked) for (let k = 0; k < 3; k++) p.line(4 + k * 2, 5 + k, 6 + k * 2, 8 + k, darken(c, 0.55));
  else for (const [x, y] of [[5, 7], [6, 6], [8, 9], [9, 10], [5, 9]]) p.set(x, y, [255, 214, 214]);
}

/** Command. Seedling: a sprout in a little heap of soil. */
function seedling(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  p.ellipse(8, 13, 5, 2.4, (nd, dx, dy) => dy < -0.5 ? [138, 98, 62] : [96, 64, 42]);
  for (let y = 7; y < 13; y++) p.set(8, y, sh[1]);
  p.ellipse(5, 6, 3, 1.8, (nd, dx) => dx < 0 ? sh[4] : sh[3]); p.ellipse(11, 5, 3, 1.8, (nd, dx) => dx < 0 ? sh[4] : sh[3]);
  p.set(8, 5, sh[4]); p.set(8, 6, sh[2]);
}

/** Command. Coin: brass disc with a raised rim and a little hat embossed in the middle. */
function gnomeCoin(p, ic) {
  const c = hex(ic.c1);
  p.ellipse(8, 8, 6, 6, (nd, dx, dy) => nd > 0.78 ? (dx + dy < 0 ? lighten(c, 0.45) : darken(c, 0.35)) : mix(c, darken(c, 0.12), nd));
  poly(p, [[8, 4], [10.5, 10.5], [5.5, 10.5]], (x, y) => y > 9 ? lighten(c, 0.5) : darken(c, 0.3));
  p.set(7, 6, lighten(c, 0.7));
}

/** Command. Lens: round glass in a thin ring, with a glint. */
function lens(p, ic) {
  const c = hex(ic.c1);
  p.ellipse(8, 8, 6, 6, (nd, dx, dy) => nd > 0.72 ? [...mix(c, [80, 130, 170], 0.5), 255] : [...c, dx + dy < -2 ? 210 : 150]);
  for (const [x, y] of [[5, 5], [6, 5], [5, 6]]) p.set(x, y, [255, 255, 255]);
  p.set(10, 11, [255, 255, 255], 190);
}

/** Command. Dye: a small corked vial of colour. */
function dye(p, ic) {
  const c = hex(ic.c1), glass = [206, 224, 238];
  p.rect(6, 2, 4, 2, WOOD.mid); p.set(6, 2, WOOD.hi);
  p.rect(6, 4, 4, 3, glass); p.rect(3, 7, 10, 7, glass);
  p.rect(4, 8, 8, 5, c); p.rect(4, 8, 8, 1, lighten(c, 0.3)); p.rect(11, 8, 1, 5, darken(c, 0.3));
  p.rect(4, 9, 1, 3, lighten(c, 0.6)); p.rect(7, 5, 2, 2, c);
  p.set(4, 7, [255, 255, 255]); p.set(3, 8, [255, 255, 255]);
}

/* --------------------------------------------------------------------------------------------------------- food */

/** Command. Berries: three round berries on a leafy stem. */
function berries(p, ic) {
  const c = hex(ic.c1);
  for (const [x, y] of [[5.5, 10.5], [10.5, 10], [8, 6.5]]) p.ellipse(x, y, 3, 3, (nd, dx, dy) => nd > 0.7 ? darken(c, 0.4) : dx < 0 && dy < 0 ? lighten(c, 0.55) : c);
  p.line(8, 4, 9, 2, [70, 130, 60]); p.set(10, 2, [96, 170, 80]); p.set(11, 3, [96, 170, 80]); p.set(7, 2, [96, 170, 80]);
  for (const [x, y] of [[5, 9], [10, 8], [8, 5]]) p.set(x, y, [255, 230, 230]);
}

/** Command. Roasted mushroom cap on a short stem. */
function roastedCap(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  p.rect(6, 9, 4, 5, [226, 206, 168]); p.rect(9, 9, 1, 5, [186, 164, 128]); p.rect(6, 9, 4, 1, [150, 120, 84]);
  p.ellipse(8, 9.5, 6.5, 6, (nd, dx, dy) => dy > 0.4 ? null : nd > 0.7 ? sh[1] : dx < -1.5 && dy < -1.5 ? sh[4] : sh[3]);
  for (const [x, y] of [[5, 7], [9, 5], [11, 8], [7, 7]]) p.set(x, y, [88, 48, 30]);
}

/** Command. Glow stew: a wooden bowl of glowing broth with steam. */
function glowStew(p, ic) {
  const c = hex(ic.c1);
  p.ellipse(8, 8, 6.5, 2.6, (nd, dx, dy) => nd > 0.7 ? lighten(c, 0.2) : dy < 0 ? lighten(c, 0.55) : c);
  poly(p, [[1.5, 8], [14.5, 8], [12.5, 14], [3.5, 14]], (x, y) => y > 12 ? WOOD.lo : x < 5 ? WOOD.hi : x > 11 ? WOOD.lo : WOOD.mid);
  p.ellipse(8, 8, 6.5, 2.6, (nd, dx, dy) => nd < 0.6 ? (dy < 0 ? lighten(c, 0.55) : c) : null);
  for (const [x, y] of [[5, 4], [8, 2], [11, 4]]) { p.set(x, y, lighten(c, 0.7)); p.set(x, y + 1, c); }
}

/** Command. Moon tea: a pale clay cup of silver-blue tea with a handle and a curl of steam. */
function moonTea(p, ic) {
  const c = hex(ic.c1), clay = [196, 158, 122];
  poly(p, [[3, 7], [12, 7], [11, 14], [4, 14]], (x, y) => y > 12 ? darken(clay, 0.3) : x < 6 ? lighten(clay, 0.3) : x > 10 ? darken(clay, 0.2) : clay);
  p.ellipse(7.5, 7, 4.5, 1.6, (nd, dx, dy) => nd > 0.8 ? lighten(clay, 0.4) : dy < 0 ? lighten(c, 0.5) : c);
  p.line(12, 8, 14, 9, clay); p.line(14, 9, 13, 12, clay); p.line(12, 12, 11, 12, darken(clay, 0.2));
  for (const [x, y] of [[6, 3], [8, 1], [9, 4]]) { p.set(x, y, lighten(c, 0.7)); p.set(x, y + 1, c); }
}

/** Command. Jelly pop: a green blob on a stick. */
function jellyPop(p, ic) {
  const c = hex(ic.c1);
  p.rect(7, 10, 2, 5, WOOD.mid); p.rect(7, 10, 1, 5, WOOD.hi);
  p.ellipse(8, 6, 5.4, 4.8, (nd, dx, dy) => nd > 0.7 ? darken(c, 0.25) : dy > 2 ? darken(c, 0.2) : dx < -1 && dy < -1 ? lighten(c, 0.4) : c);
  p.set(5, 4, [255, 255, 255]); p.set(6, 4, [255, 255, 255]);
}

/** Command. Trail loaf: a golden loaf with slashes. */
function trailLoaf(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  p.ellipse(8, 9, 7, 4.6, (nd, dx, dy) => nd > 0.75 ? sh[1] : dy > 2 ? sh[1] : dy < -1.5 ? sh[4] : sh[3]);
  for (const x of [4, 7, 10]) { p.line(x, 6, x + 2, 9, sh[0]); p.set(x + 1, 6, lighten(sh[4], 0.3)); }
}

/** Command. Moon cheese: a pale wedge with holes. */
function moonCheese(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  poly(p, [[1.5, 12], [14.5, 12], [14.5, 7], [4, 3]], (x, y) => y > 10 ? sh[1] : x < 4 ? sh[2] : sh[3]);
  poly(p, [[1.5, 12], [14.5, 12], [14.5, 14], [1.5, 14]], (x, y) => x < 6 ? sh[1] : sh[0]);
  for (const [x, y, r] of [[6, 8, 1], [10, 6, 1], [12, 10, 1], [4, 10, 0]]) { p.set(x, y, sh[0]); if (r) { p.set(x + 1, y, sh[0]); p.set(x, y + 1, sh[0]); } }
}

/** Command. Root fruit: a round amber fruit with a bright core and a woody stalk with two leaves. */
function rootFruit(p, ic) {
  const c = hex(ic.c1);
  p.line(8, 5, 9, 2, [96, 66, 40]); p.line(9, 3, 12, 2, [90, 150, 70]); p.line(8, 4, 5, 3, [90, 150, 70]);
  p.ellipse(8, 10, 5.5, 5, (nd, dx, dy) => nd > 0.75 ? darken(c, 0.4) : nd < 0.35 ? [255, 238, 170] : dx < 0 && dy < 0 ? lighten(c, 0.45) : c);
}

/** Command. Food icons differ by item: the registry gives one kind, so the item key picks the picture. */
function food(p, ic, r, it) {
  const table = {berries, grilled_chop: (q, i, rr) => chop(q, i, rr, true), roasted_cap: roastedCap, cn_glowcap: roastedCap, glow_stew: glowStew, moon_stew: glowStew, jelly_pop: jellyPop, trail_loaf: trailLoaf, moon_cheese: moonCheese, moon_tea: moonTea, root_fruit: rootFruit, ...PRODUCE_FOOD, ...LOWTIDE_FOOD, ...ORCHARD_FOOD, ...SHOP_FOOD};
  const fn = table[it.key];
  if (!fn) throw new Error(`icons.js: no food picture for "${it.key}"`);
  fn(p, ic, r);
}

/* --------------------------------------------------------------------------------------------- ammo and gadgets */

/** Command. Bolt: a short arrow with a steel head and feather fletching. */
function bolt(p, ic) {
  const c = hex(ic.c1);
  tool(p, (a, b) => {
    if (a >= 10.6 && a <= 14.4 && Math.abs(b) <= Math.min(1.1, (14.6 - a) * 0.9)) return b > 0 ? lighten(c, 0.5) : c;
    if (a >= 1 && a < 10.6 && b >= -0.5 && b <= 0) return b === 0 ? WOOD.hi : WOOD.mid;
    if (a >= 1 && a <= 3.6 && Math.abs(b + 0.2) <= 1.6) return Math.abs(b + 0.2) < 0.5 ? [226, 222, 210] : [196, 70, 60];
    return null;
  });
}

/** Command. Powder shell: a round-nosed brass shell with an orange tip. */
function powderShell(p, ic) {
  const c = hex(ic.c1), brass = [214, 160, 70];
  p.rect(5, 6, 6, 8, brass); p.rect(5, 6, 2, 8, lighten(brass, 0.35)); p.rect(10, 6, 1, 8, darken(brass, 0.35)); p.rect(5, 12, 6, 1, darken(brass, 0.5));
  p.rect(5, 9, 6, 1, [58, 52, 60]);
  p.ellipse(8, 5.5, 3, 3.5, (nd, dx, dy) => dy > 1.8 ? null : dx < 0 ? lighten(c, 0.35) : c);
  p.set(7, 3, [255, 240, 190]);
}

/** Command. A cell: capped cylinder holding a glowing core; the icon colour is the glow. */
function cellBody(p, c, glyph) {
  const body = [78, 82, 98];
  p.rect(4, 4, 8, 10, body); p.rect(4, 4, 2, 10, lighten(body, 0.3)); p.rect(10, 4, 2, 10, darken(body, 0.35));
  p.rect(5, 2, 6, 2, STEEL.mid); p.rect(5, 2, 6, 1, STEEL.hi); p.rect(4, 13, 8, 1, darken(body, 0.5));
  p.rect(6, 5, 4, 8, darken(c, 0.35));
  glyph(p, c);
}

/** Command. Frost cell: a cell with a snowflake. */
function frostCell(p, ic) {
  const c = hex(ic.c1);
  cellBody(p, c, (q, col) => { q.rect(6, 6, 4, 6, col); q.rect(7, 5, 2, 8, lighten(col, 0.5)); q.rect(6, 8, 4, 2, lighten(col, 0.5)); q.set(7, 8, [255, 255, 255]); });
}

/** Command. Spark cell: a cell with a lightning bolt. */
function sparkCell(p, ic) {
  const c = hex(ic.c1);
  cellBody(p, c, (q, col) => { q.rect(6, 5, 4, 8, darken(col, 0.45)); for (const [x, y] of [[9, 5], [8, 6], [7, 7], [8, 8], [9, 8], [8, 9], [7, 10], [7, 11], [6, 12]]) q.set(x, y, lighten(col, 0.2)); q.set(8, 8, [255, 255, 255]); });
}

/** Command. Reel hook: a three-pronged grapnel on a loop of rope. */
function reelHook(p, ic) {
  const [hi, c1, c2] = duo(ic.c1);
  p.line(8, 2, 8, 9, c1); p.line(9, 2, 9, 9, c2); p.rect(7, 1, 3, 2, hi);
  p.line(8, 9, 4, 12, c1); p.line(4, 12, 3, 9, c1); p.line(9, 9, 13, 12, c2); p.line(13, 12, 14, 9, c2); p.line(8, 9, 8, 14, c1); p.set(8, 14, hi);
  p.set(3, 8, hi); p.set(14, 8, hi);
  const rope = hex(ic.c2);
  p.ellipse(12.5, 4, 2.8, 2.8, (nd, dx, dy) => nd > 0.38 ? (dx + dy < 0 ? lighten(rope, 0.2) : darken(rope, 0.25)) : null);
  p.set(14, 6, rope); p.set(15, 7, rope);
}

/** Command. Leaf glider: a big leaf wing with veins above a wooden grip. */
function leafGlider(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  tool(p, (a, b) => {
    const hw = 4.2 * Math.sin(Math.PI * Math.max(0, Math.min(1, (a - 3.5) / 9.6))) ** 0.8;
    if (a >= 3.5 && a <= 13.1 && Math.abs(b) <= hw) return Math.abs(b) < 0.3 ? sh[1] : b > 0 ? (Math.floor(a * 1.3) % 3 === 0 ? sh[2] : sh[4]) : (Math.floor(a * 1.3) % 3 === 0 ? sh[1] : sh[3]);
    return handleAt(a, b, 0.5, 4.5);
  });
}

/** Command. Hang glider: a triangular sail (nose up) on a wooden keel and cross bar, with the control frame below. */
function hangGlider(p, ic) {
  const sail = hex(ic.c1), wood = hex(ic.c2), apex = 1, base = 11, spread = 0.7;
  for (let y = apex; y <= base; y++) {
    const half = Math.round((y - apex) * spread), x0 = 7 - half, x1 = 8 + half;
    p.rect(x0, y, 8 - x0, 1, y % 3 === 0 ? lighten(sail, 0.18) : sail); // the left half is lit
    p.rect(8, y, x1 - 7, 1, y % 3 === 0 ? sail : darken(sail, 0.2));
  }
  p.line(7, apex, 7, 14, wood); p.line(8, apex, 8, 14, darken(wood, 0.25)); // keel
  p.line(3, 8, 12, 8, darken(wood, 0.25)); // cross bar
  p.line(7, 14, 4, 11, wood); p.line(8, 14, 11, 11, darken(wood, 0.25)); // control frame
}

/** Command. Zip handle: a pulley wheel over a rope-wrapped grip bar. */
function zipHandle(p, ic) {
  const steel = hex(ic.c1), rope = hex(ic.c2);
  p.ellipse(8, 4.5, 4, 3.4, (nd, dx, dy) => nd > 0.6 ? (dx + dy < 0 ? STEEL.hi : STEEL.mid) : nd > 0.18 ? STEEL.dk : STEEL.lo);
  p.set(8, 4, STEEL.hi);
  p.line(5, 7, 4, 13, rope); p.line(11, 7, 12, 13, rope); p.line(6, 7, 5, 13, darken(rope, 0.3)); p.line(10, 7, 11, 13, darken(rope, 0.3));
  p.rect(3, 13, 10, 2, steel); p.rect(3, 13, 10, 1, STEEL.hi); p.rect(3, 14, 10, 1, STEEL.lo);
}

/** Command. Bridge roll: a rolled bridge of planks tied with rope. */
function bridgeRoll(p, ic) {
  const wood = hex(ic.c1), rope = hex(ic.c2);
  p.ellipse(8, 8, 6.6, 6.6, (nd, dx, dy) => nd > 0.85 ? darken(wood, 0.5) : (Math.floor(Math.hypot(dx, dy) * 0.95) % 2 ? darken(wood, 0.15) : lighten(wood, 0.1)));
  p.ellipse(8, 8, 2, 2, (nd) => nd > 0.5 ? darken(wood, 0.45) : [40, 28, 22]);
  p.ellipse(8, 8, 6.6, 6.6, (nd, dx, dy) => nd > 0.55 && Math.abs(dx - dy * 0.1 + 0.5) < 1 ? (dy > 0 ? rope : darken(rope, 0.3)) : null);
  for (const [x, y] of [[4, 5], [11, 4], [11, 11], [4, 11]]) p.set(x, y, lighten(wood, 0.4));
}

/** Command. Glimmer wand: a stick topped with a glowing star. */
function glimmerWand(p, ic) {
  const glow = hex(ic.c1), band = hex(ic.c2);
  tool(p, (a, b) => handleAt(a, b, 0.5, 11.4) ?? (a >= 5.2 && a <= 6.4 && b >= -0.5 && b <= 0 ? band : null));
  const sx = 11, sy = 4;
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) p.set(sx + dx, sy + dy, dx === 0 && dy === 0 ? [255, 255, 255] : Math.abs(dx) + Math.abs(dy) === 1 ? lighten(glow, 0.5) : glow);
  for (const [dx, dy] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) p.set(sx + dx, sy + dy, darken(glow, 0.15));
  for (const [x, y] of [[14, 1], [3, 3], [14, 8]]) p.set(x, y, lighten(glow, 0.7));
}

/** Command. Hand lantern: a lantern with a carrying ring, flame inside glowing glass. */
function handLantern(p, ic) {
  const glow = hex(ic.c1), iron = hex(ic.c2);
  p.ellipse(8, 3, 3, 2.5, (nd) => nd > 0.45 ? STEEL.mid : null);
  p.rect(4, 5, 8, 2, lighten(iron, 0.15)); p.rect(4, 5, 8, 1, lighten(iron, 0.4)); p.rect(5, 4, 6, 1, iron);
  p.rect(4, 7, 8, 6, glow); p.rect(4, 7, 8, 1, lighten(glow, 0.3)); p.rect(10, 7, 2, 6, darken(glow, 0.25));
  for (const x of [4, 11]) p.rect(x, 7, 1, 6, iron);
  p.ellipse(8, 10, 1.8, 2.8, (nd) => nd > 0.5 ? [255, 214, 120] : [255, 250, 220]);
  p.rect(3, 13, 10, 2, darken(iron, 0.1)); p.rect(3, 13, 10, 1, lighten(iron, 0.15));
}

/** Command. Pointer: a round compass with a red needle. */
function pointer(p, ic) {
  const needle = hex(ic.c1), ring = hex(ic.c2);
  p.ellipse(8, 8, 7, 7, (nd, dx, dy) => nd > 0.78 ? (dx + dy < 0 ? lighten(ring, 0.4) : darken(ring, 0.35)) : nd > 0.7 ? darken(ring, 0.5) : [236, 232, 214]);
  poly(p, [[8, 2.5], [10, 8], [6, 8]], (x, y) => x < 8 ? lighten(needle, 0.25) : needle);
  poly(p, [[8, 13.5], [10, 8], [6, 8]], (x, y) => x < 8 ? [196, 198, 210] : [140, 144, 160]);
  p.set(8, 8, [40, 36, 48]); p.set(8, 2, [60, 56, 70]); p.set(2, 8, [60, 56, 70]); p.set(13, 8, [60, 56, 70]); p.set(8, 13, [60, 56, 70]);
}

/** Command. Fuse lighter: a small steel box with a striker wheel and a flame. */
function fuseLighter(p, ic) {
  const steel = hex(ic.c1), flame = hex(ic.c2);
  p.rect(4, 7, 8, 8, steel); p.rect(4, 7, 8, 1, lighten(steel, 0.4)); p.rect(4, 7, 2, 8, lighten(steel, 0.2)); p.rect(10, 7, 2, 8, darken(steel, 0.3)); p.rect(4, 14, 8, 1, darken(steel, 0.45));
  p.rect(5, 4, 6, 3, darken(steel, 0.2)); p.rect(5, 4, 6, 1, lighten(steel, 0.3));
  p.rect(6, 9, 4, 3, [60, 62, 74]); for (const x of [6, 8]) p.set(x, 10, [150, 154, 168]);
  p.ellipse(8, 2.5, 2, 2.6, (nd, dx, dy) => nd < 0.2 ? [255, 250, 210] : dy > 0 ? flame : lighten(flame, 0.35));
}

/** Command. Glow stick: a glowing tube with dark end caps. */
function glowStick(p, ic) {
  const core = hex(ic.c1), edge = hex(ic.c2);
  tool(p, (a, b) => {
    if (a >= 3.2 && a <= 12.2 && b >= -0.6 && b <= 0.6) return Math.abs(b) < 0.3 ? [244, 255, 250] : b > 0 ? core : edge;
    if ((a >= 2.2 && a < 3.2 || a > 12.2 && a <= 13.2) && Math.abs(b) <= 0.8) return STEEL.dk;
    return null;
  });
  for (const [x, y] of [[3, 3], [13, 12], [2, 11], [14, 3]]) p.set(x, y, lighten(core, 0.5));
}

/** Command. Pail: a tapered bucket with a bail; c2 is the liquid showing in the top (dark when empty). */
function pail(p, ic) {
  const steel = hex(ic.c1), liquid = ic.c2 ? hex(ic.c2) : null;
  for (const [x0, y0, x1, y1] of [[3, 5, 4, 2], [4, 2, 11, 2], [11, 2, 12, 5]]) p.line(x0, y0, x1, y1, STEEL.mid);
  p.set(4, 2, STEEL.hi); p.set(8, 2, STEEL.hi);
  poly(p, [[2.5, 6], [13.5, 6], [11.5, 15], [4.5, 15]], (x, y) => y === 14 ? darken(steel, 0.5) : x < 6 ? lighten(steel, 0.3) : x > 10 ? darken(steel, 0.3) : steel);
  p.rect(2, 5, 12, 2, lighten(steel, 0.15)); p.rect(2, 5, 12, 1, lighten(steel, 0.5));
  p.rect(3, 6, 10, 1, liquid ?? [34, 32, 44]);
  if (liquid) { p.rect(3, 6, 10, 1, lighten(liquid, 0.3)); p.rect(3, 7, 10, 1, liquid); } else p.rect(3, 7, 10, 1, [58, 56, 70]);
  for (const y of [9, 12]) p.rect(3, y, 10, 1, darken(steel, 0.25));
}

/* ----------------------------------------------------------------------------------------------------------- armour */

/** Command. Gnome hat: a tall floppy cone over a pale brim. */
function hat(p, ic) {
  const c = hex(ic.c1), brim = hex(ic.c2);
  poly(p, [[10, 1], [12.5, 2], [11.5, 4.5], [13, 11], [3, 11], [6, 5], [8, 3]], (x, y) => x < 6 ? lighten(c, 0.3) : x > 10 ? darken(c, 0.3) : c);
  p.rect(8, 1, 3, 1, darken(c, 0.3)); p.set(11, 2, lighten(c, 0.3));
  p.ellipse(8, 12, 7.2, 2.4, (nd, dx, dy) => dy < 0 ? lighten(brim, 0.1) : darken(brim, 0.22));
}

/** Command. Cap helmet: a dome with a brim; a second colour makes it a lamp cap with a glowing lamp. */
function helmet(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  p.ellipse(8, 10, 6.5, 6.4, (nd, dx, dy) => dy > 0.8 ? null : nd > 0.72 ? sh[1] : dx < -1.5 && dy < -2 ? sh[4] : dx < 1 ? sh[3] : sh[2]);
  p.rect(1, 10, 14, 2, sh[2]); p.rect(1, 10, 14, 1, sh[3]); p.rect(1, 11, 14, 1, sh[0]);
  p.rect(7, 3, 2, 7, sh[1]); p.rect(7, 3, 1, 7, sh[3]);
  if (ic.c2) { const lamp = hex(ic.c2); p.rect(5, 6, 6, 3, STEEL.dk); p.rect(6, 7, 4, 2, lamp); p.set(7, 7, [255, 255, 255]); }
}

/** Command. Vest: a chest piece with shoulder straps, a neck opening and stitching. */
function vest(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  poly(p, [[3, 2], [6, 2], [8, 5], [10, 2], [13, 2], [14, 6], [12, 7], [12, 14], [4, 14], [4, 7], [2, 6]], (x, y) => x < 5 ? sh[3] : x > 10 ? sh[1] : y > 12 ? sh[1] : sh[2]);
  p.line(8, 5, 8, 14, sh[0]);
  for (let y = 6; y < 14; y += 2) { p.set(7, y, sh[4]); p.set(9, y, sh[4]); }
  p.set(4, 2, sh[4]); p.set(3, 3, sh[4]); p.set(13, 3, sh[3]);
}

/** Command. Boots: a pair, toes to the right, with a cuff and a heavier sole. */
function boots(p, ic) {
  const c = hex(ic.c1), sh = ramp(c, 5, 1);
  for (const x0 of [1, 8]) {
    poly(p, [[x0 + 1, 3], [x0 + 5, 3], [x0 + 5, 9], [x0 + 7, 11], [x0 + 7, 13], [x0 + 1, 13]], (x, y) => y < 5 ? sh[4] : x < x0 + 3 ? sh[3] : sh[2]);
    p.rect(x0 + 1, 12, 7, 2, darken(c, 0.55)); p.rect(x0 + 1, 12, 7, 1, darken(c, 0.35));
    p.rect(x0 + 1, 3, 4, 1, sh[0]);
  }
}

/* ------------------------------------------------------------------------------------------------------------ blocks */

/** Command. Hand-drawn torch: stick below, flame on top. */
function torchIcon(p, flame) {
  p.rect(7, 7, 2, 8, WOOD.mid); p.rect(7, 7, 1, 8, WOOD.hi); p.rect(7, 7, 2, 1, WOOD.lo);
  p.ellipse(8, 4.5, 2.6, 3.6, (nd, dx, dy) => nd < 0.2 ? [255, 252, 224] : nd < 0.55 ? lighten(flame, 0.5) : dy > 0 ? flame : darken(flame, 0.18));
  p.set(8, 0, darken(flame, 0.1));
}

/** Command. Hand-drawn lantern with ring handle. */
function lanternIcon(p, glow) { handLantern(p, {c1: "#" + glow.map(v => Math.round(v).toString(16).padStart(2, "0")).join(""), c2: "#46464e"}); }

/** Command. Coil of rope with a loose end. */
function ropeIcon(p) {
  p.ellipse(8, 8.5, 7, 6.2, (nd, dx, dy) => {
    if (nd < 0.07) return [38, 28, 22];
    const k = ((Math.floor(Math.atan2(dy, dx) * 4.2 + nd * 5) % 3) + 3) % 3;
    return [ROPE, darken(ROPE, 0.3), lighten(ROPE, 0.22)][k];
  });
  p.line(11, 12, 14, 14, ROPE); p.line(12, 12, 15, 14, darken(ROPE, 0.3));
}

/** Command. A fence seen from the front: two posts and two rails; a rope rail has thin posts and a sagging rope. */
function fenceIcon(p, c, isRope) {
  const sh = ramp(c, 5, 0.9);
  const post = (x0, w, top) => { p.rect(x0, top, w, 15 - top, sh[2]); p.rect(x0, top, 1, 15 - top, sh[3]); p.rect(x0 + w - 1, top, 1, 15 - top, sh[1]); p.rect(x0, top, w, 1, sh[4]); };
  if (isRope) {
    post(1, 3, 2); post(12, 3, 2);
    for (let x = 4; x < 12; x++) { const sag = Math.round(2.2 * Math.sin((x - 3.5) / 8.5 * Math.PI)); p.set(x, 4 + sag, x % 2 ? sh[3] : sh[1]); p.set(x, 5 + sag, sh[2]); }
    return;
  }
  post(1, 4, 2); post(11, 4, 2);
  for (const y0 of [4, 9]) { p.rect(5, y0, 6, 3, sh[2]); p.rect(5, y0, 6, 1, sh[3]); p.rect(5, y0 + 2, 6, 1, sh[1]); }
}

/** Rows of the joints (nodes) of the bamboo icon's cane. */
const BAMBOO_NODES = [4, 9, 14];

/** Command. Bamboo: a tall cane with lit and shaded edges, pale joints and one leaf off a joint (the world block is a thin cane). */
function bambooIcon(p, c) {
  const sh = ramp(c, 5, 0.9);
  p.rect(6, 0, 4, 16, sh[2]); p.rect(6, 0, 1, 16, sh[3]); p.rect(9, 0, 1, 16, sh[1]);
  for (const y of BAMBOO_NODES) { p.rect(5, y, 6, 1, sh[4]); p.rect(6, y + 1, 4, 1, sh[1]); }
  p.line(10, 8, 14, 5, sh[3]); p.line(10, 9, 15, 6, sh[2]);
}

/** Command. Writes a 16 x 16 slice of the tile array into a pixmap, cut by an optional mask(x, y). */
function tileSprite(p, layer, blend, mask = () => true) {
  const src = tileData();
  for (let y = 0; y < SPRITE; y++) for (let x = 0; x < SPRITE; x++) {
    if (!mask(x, y)) continue;
    const i = layer * TILE_BYTES + (y * TILE_SIZE + x) * 4, a = src[i + 3];
    if (a) p.set(x, y, [src[i], src[i + 1], src[i + 2]], blend ? Math.max(a, GLASS_MIN_ALPHA) : a);
  }
}

/**
 * Pure function. Isometric rendering of boxes with textured faces, nearest-texel sampling at the final resolution.
 * Top face lit, left face (+z) mid, right face (+x) dark. Boxes are [x0, y0, z0, x1, y1, z1] in 0..1.
 *
 * @param {number[][]} boxes
 * @param {{top: number, left: number, right: number}} defaultFaces - tile layers of the boxes that carry none of their own (index 6 of a box)
 * @param {Uint8Array} tiles - all tile pixels
 * @param {number} cell - output size in px
 * @param {boolean} blend - raise very clear texels to a readable alpha
 * @returns {Uint8ClampedArray} cell * cell * 4 RGBA, top row first
 */
export function isoBoxes(boxes, defaultFaces, tiles, cell, blend = false) {
  const out = new Uint8ClampedArray(cell * cell * 4), depth = new Float32Array(cell * cell).fill(-Infinity);
  const s = cell * ISO_FIT, h = s, ox = cell / 2, oy = (cell - (s + h)) / 2, eps = 1e-6;
  const plot = (px, py, layer, u, v, dep, shade) => {
    const i = py * cell + px;
    if (dep <= depth[i]) return;
    const tx = Math.max(0, Math.min(TILE_SIZE - 1, Math.floor(u * TILE_SIZE))), ty = Math.max(0, Math.min(TILE_SIZE - 1, Math.floor(v * TILE_SIZE)));
    const t = layer * TILE_BYTES + (ty * TILE_SIZE + tx) * 4;
    if (!tiles[t + 3]) return;
    depth[i] = dep;
    const c = darken([tiles[t], tiles[t + 1], tiles[t + 2]], shade), o = i * 4;
    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = blend ? Math.max(tiles[t + 3], GLASS_MIN_ALPHA) : tiles[t + 3];
  };
  for (const [x0, y0, z0, x1, y1, z1, layers] of boxes) {
    const faces = layers ? {top: layers[2], left: layers[4], right: layers[0]} : defaultFaces; // layers (furniture): this box's own tiles
    for (let py = 0; py < cell; py++) for (let px = 0; px < cell; px++) {
      const X = px + 0.5 - ox, Y = py + 0.5 - oy;
      const sum = 2 * (Y - h * (1 - y1)) / s, dif = X / s, tx = (sum + dif) / 2, tz = (sum - dif) / 2;
      if (tx >= x0 - eps && tx <= x1 + eps && tz >= z0 - eps && tz <= z1 + eps) plot(px, py, faces.top, tx, tz, tx + y1 + tz, SHADE_TOP);
      const lx = X / s + z1, ly = 1 - (Y - (s / 2) * (lx + z1)) / h;
      if (lx >= x0 - eps && lx <= x1 + eps && ly >= y0 - eps && ly <= y1 + eps) plot(px, py, faces.left, lx, 1 - ly, lx + ly + z1, SHADE_LEFT);
      const rz = x1 - X / s, ry = 1 - (Y - (s / 2) * (x1 + rz)) / h;
      // u = z, as the mesher maps the +x face (texture u runs along +z there), so the icon shows the face the way the world does
      if (rz >= z0 - eps && rz <= z1 + eps && ry >= y0 - eps && ry <= y1 + eps) plot(px, py, faces.right, rz, 1 - ry, x1 + ry + rz, SHADE_RIGHT);
    }
  }
  return out;
}

/** Command. Darkens the opaque pixels that touch a clear pixel or the cell border, so a cube reads on any background. */
function rimPass(buf, cell) {
  const marks = [];
  for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
    if (!buf[(y * cell + x) * 4 + 3]) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx < 0 || ny < 0 || nx >= cell || ny >= cell || !buf[(ny * cell + nx) * 4 + 3]; })) marks.push((y * cell + x) * 4);
  }
  for (const i of marks) { const c = darken([buf[i], buf[i + 1], buf[i + 2]], SILHOUETTE_RIM); buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = Math.max(buf[i + 3], 235); }
}

const FULL_CUBE = [[0, 0, 0, 16, 16, 16]];
export const WALL_BOXES = [[0, 0, 4, 16, 12, 12], [0, 12, 3, 16, 16, 13]];

/** Pure function. Boxes in 16ths to unit cube fractions. @example unitBoxes([[0, 0, 0, 16, 8, 16]]) // [[0, 0, 0, 1, 0.5, 1]] */
const unitBoxes = list => list.map(b => b.map((v, i) => i < 6 ? v / 16 : v)); // index 6 (furniture tile layers) stays

/**
 * Pure function. Icon mask of a piece that hangs and narrows to a point (stalactite, icicle): wide at the top row, a pixel or two at the bottom.
 *
 * @example taperDown(7, 0) // true
 * @example taperDown(1, 14) // false (the bottom is narrow)
 */
const taperDown = (x, y) => Math.abs(x - 7.5) <= 6.4 * (1 - y / 17) + 0.6;

/** Command (allocates). Pixels of one block item's icon at `cell` px. */
function blockIcon(def, cell) {
  const tiles = tileData(), blend = def.alpha === "blend", faces = {top: def.faceTiles[2], left: def.faceTiles[4], right: def.faceTiles[0]};
  const sprite = fn => { const p = new Pixmap(new Uint8ClampedArray(SPRITE * SPRITE * 4), false); fn(p); outline(p); return upscale(p.d, cell); };
  const iso = boxes => { const px = isoBoxes(unitBoxes(boxes), faces, tiles, cell, blend); rimPass(px, cell); return px; };
  const flat = (mask) => sprite(p => tileSprite(p, def.faceTiles[0], blend, mask));
  switch (def.item) {
    case "torch": return sprite(p => torchIcon(p, hex(def.color)));
    case "frost_torch": return sprite(p => torchIcon(p, hex(def.color)));
    case "lantern": return sprite(p => lanternIcon(p, hex(def.color)));
    case "rope": return sprite(ropeIcon);
    case "door": return flat((x) => x >= 3 && x <= 12);
    case "fence": return sprite(p => fenceIcon(p, hex(def.color), false));
    case "rope_rail": return sprite(p => fenceIcon(p, hex(def.color), true));
    case "bamboo": return sprite(p => bambooIcon(p, hex(def.color)));
    case "stone_wall": return iso(WALL_BOXES);
    case "stalactite": return flat(taperDown);
    case "stalagmite": return flat((x, y) => Math.abs(x - 7.5) <= 6.4 * (y / 17) + 0.6);
    default:
  }
  if (def.flag) return sprite(p => flagIcon(p, def.flag)); // flags: the design on a pole (flags/icon.js)
  if (def.shape === "taper_down") return flat(taperDown); // icicles: the tile cut to a point, like the world model
  if (def.shape === "fence" && def.connect?.style === "fence") return sprite(p => fenceIcon(p, hex(def.color), false)); // the wood fences of shapes/ look like the oak fence
  if (def.shape === "cross" || def.shape === "ladder" || def.shape === "rope" || def.item === "cage_bars") return flat();
  if (def.shape === "cube") return iso(FULL_CUBE);
  if (def.shape === "fence" && def.shaped) return iso(def.boxes); // connectors of shapes/: drawn as a short run
  if (["slab", "stair", "box", "plate", "layer"].includes(def.shape)) return iso(def.boxes);
  if (def.shape === "carpet" || def.shape === "rail") return flat();
  throw new Error(`icons.js: no icon drawing for block "${def.key}" (shape ${def.shape})`);
}

/* ------------------------------------------------------------------------------------------------------------ sheet */

const PAINTERS = {
  ...UNDERGROUND_ICON_PAINTERS,
  pickaxe, hatchet, spade, sword, mallet, gun,
  stick, coal, pebble, copper_lump: lump, iron_lump: lump, gold_nugget: lump, silver_lump: lump, copper_ingot: ingot, iron_ingot: ingot, slag_steel: ingot, slag_chunk: slagChunk,
  sunstone, frostgem, fiber, tuft, feather, spore, glow_dust: glowDust, jelly, hide, bone, chop: (p, ic, r) => chop(p, ic, r, false), roast_chop: (p, ic, r) => chop(p, ic, r, true), seedling,
  gnome_coin: gnomeCoin, lens, dye, food,
  bolt, powder_shell: powderShell, frost_cell: frostCell, spark_cell: sparkCell, reel_hook: reelHook, leaf_glider: leafGlider, hang_glider: hangGlider, zip_handle: zipHandle,
  bridge_roll: bridgeRoll, glimmer_wand: glimmerWand, hand_lantern: handLantern, pointer, fuse_lighter: fuseLighter, glow_stick: glowStick, pail,
  hat, helmet, vest, boots,
  ...FIND_PAINTERS,
  ...LIGHT_ICON_PAINTERS,
  ...NATURE_ICON_PAINTERS,
  ...BIOMES2_ICON_PAINTERS,
  ...AGE_ICON_PAINTERS,
  ...BUDDY_ICON_PAINTERS,
  ...MILITARY_ICON_PAINTERS, ...WEAPON_ICON_PAINTERS,
  ...ARMOR_ICON_PAINTERS,
  ...ARSENAL_ICON_PAINTERS,
  ...LAB_ICON_PAINTERS,
  ...PORTALGUN_ICON_PAINTERS,
  ...DUNGEON_ICON_PAINTERS,
  ...GAP_ICON_PAINTERS,
  ...THROWABLE_ICON_PAINTERS,
  ...ALLEY_ICON_PAINTERS,
  ...BOAT_ICON_PAINTERS,
  ...BALLOON_ICON_PAINTERS,
  ...SUBMARINE_ICON_PAINTERS,
  ...SLED_ICON_PAINTERS,
  ...FARM_ICON_PAINTERS,
  ...GUIDE_ICON_PAINTERS,
  ...GIANT_ICON_PAINTERS,
  ...SHOP_ICON_PAINTERS,
  ...SPAWN_ICON_PAINTERS,
  ...FLASHLIGHT_ICON_PAINTERS,
};

/** Pure function. Nearest-neighbour upscale of a 16 x 16 RGBA buffer to size x size. */
function upscale(data, size) {
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const s = (Math.floor(y * SPRITE / size) * SPRITE + Math.floor(x * SPRITE / size)) * 4, o = (y * size + x) * 4;
    out[o] = data[s]; out[o + 1] = data[s + 1]; out[o + 2] = data[s + 2]; out[o + 3] = data[s + 3];
  }
  return out;
}

/**
 * Command (allocates). Pixels of one item's icon.
 *
 * @param {object} it - item definition from items.js
 * @param {number} cell - icon size in px
 * @returns {Uint8ClampedArray} cell * cell * 4 RGBA
 * @throws {Error} for an icon kind without a painter
 */
export function iconPixels(it, cell) {
  if (it.kind === "block") return blockIcon(blocks[it.block], cell);
  const paint = PAINTERS[it.icon.kind];
  if (!paint) throw new Error(`icons.js: no painter for icon kind "${it.icon.kind}" (item ${it.key})`);
  const p = new Pixmap(new Uint8ClampedArray(SPRITE * SPRITE * 4), false);
  paint(p, it.icon, makeRng(hashString(it.key)), it);
  outline(p);
  return upscale(p.d, cell);
}

/**
 * Command (allocates a canvas). One icon per item, id 1 first, in a grid of ICON_COLUMNS columns.
 *
 * @param {number} cell - icon size in px
 * @returns {{canvas: HTMLCanvasElement, cols: number, cell: number, pos: (itemId: number) => {x: number, y: number}}}
 */
export function buildIconSheet(cell = 32) {
  const count = items.length - 1, cols = ICON_COLUMNS, rows = Math.ceil(count / cols);
  const canvas = document.createElement("canvas");
  canvas.width = cols * cell; canvas.height = rows * cell;
  const ctx = canvas.getContext("2d"), pos = id => ({x: ((id - 1) % cols) * cell, y: Math.floor((id - 1) / cols) * cell});
  for (let id = 1; id <= count; id++) { const {x, y} = pos(id); ctx.putImageData(new ImageData(iconPixels(items[id], cell), cell, cell), x, y); }
  return {canvas, cols, cell, pos};
}

/**
 * Command. Draws one item icon onto a 2d context, crisp.
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {{canvas: HTMLCanvasElement, cell: number, pos: Function}} sheet - from buildIconSheet
 * @param {number} itemId
 * @param {number} dx - destination x
 * @param {number} dy - destination y
 * @param {number} size - destination size (square)
 */
export function drawItemIcon(ctx, sheet, itemId, dx, dy, size) {
  const {x, y} = sheet.pos(itemId), smoothing = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sheet.canvas, x, y, sheet.cell, sheet.cell, dx, dy, size, size);
  ctx.imageSmoothingEnabled = smoothing;
}
