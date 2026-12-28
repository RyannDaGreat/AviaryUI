/*
  Icons. iconUrl(name, size, skin) returns an image URL for an icon name on a skin:
    floe95, floe98  pixel art (floe.js 32 x 32, floe16.js 16 x 16), PNG data URLs; show with image-rendering: pixelated
    pebble          the same, with the classic-Mac-style variants of pebble.js where the style differs
    floexb          smooth vector art (xb.js), SVG data URLs at any size
  Pixel sizes are 16, 32 and 48 (48 shows the 32 art centred at whole pixels: the period had no 48 art). Unknown names
  and sizes throw, so a typo shows at once. logoSvg(name) gives the logos as SVG markup for boot screens.
*/
import {drawMap, mapToPng} from "./pixel.js";
import {FLOE_32} from "./floe.js";
import {FLOE_16} from "./floe16.js";
import {PEBBLE_32, PEBBLE_16} from "./pebble.js";
import {xbSvg} from "./xb.js";

export {logoSvg} from "./xb.js";

/** Every icon name, in contact-sheet order. */
export const ICON_NAMES = Object.keys(FLOE_32);

const PIXEL_SETS = {
  floe95: {32: FLOE_32, 16: FLOE_16},
  floe98: {32: FLOE_32, 16: FLOE_16},
  pebble: {32: {...FLOE_32, ...PEBBLE_32}, 16: {...FLOE_16, ...PEBBLE_16}},
};
const ART_SIZE = {16: 16, 32: 32, 48: 32};  // pixel icon box -> the art drawn in it
const cache = new Map();

/**
 * Near-pure function (memoized; draws on a canvas). URL of an icon image.
 *
 * Examples:
 *   iconUrl("folder", 32, "floe95").startsWith("data:image/png")    // true
 *   iconUrl("folder", 24, "floexb").startsWith("data:image/svg+xml") // true
 *   iconUrl("foldr")                                                 // throws Error: Unknown icon "foldr"
 */
export function iconUrl(name, size = 32, skin = "floe95") {
  const key = `${name}|${size}|${skin}`;
  if (!cache.has(key)) cache.set(key, makeIcon(name, size, skin));
  return cache.get(key);
}

/** Near-pure function (draws on a canvas). Builds one icon URL; throws on an unknown name, size or skin. */
function makeIcon(name, size, skin) {
  if (!FLOE_32[name]) throw new Error(`Unknown icon "${name}"`);
  if (skin === "floexb") return "data:image/svg+xml," + encodeURIComponent(xbSvg(name, size));
  const set = PIXEL_SETS[skin];
  if (!set) throw new Error(`Unknown skin "${skin}" for icons`);
  const art = ART_SIZE[size];
  if (!art) throw new Error(`Pixel icons come in 16, 32 and 48, not ${size}`);
  return mapToPng(drawMap(set[art][name], art), size);
}
