/**
 * Buff and debuff icons (16 x 16): a rounded badge in the buff's colours with a 5 x 5 emblem drawn at double size. Buffs get a bright badge, debuffs a notched dark frame.
 * `buffArt(key)` is pure drawing (no DOM); art/icons.js turns it into canvases and data URLs.
 */
import {BUFFS} from "../data/buffs.js";
import {newIcon, finishIcon, iconPalette, WHITE} from "./icon_kit.js";
import {parseColor} from "./pixel.js";
import {drawSymbol} from "./icon_symbols.js";

const SYMBOL_SCALE = 2, SYMBOL_AT = 3;  // the emblem is 5 x 5 at double size: 10 x 10 in the badge
const BADGE = {x: 1, y: 1, size: 14};
const BUFF_SYMBOLS = {
  regeneration: "heart", swiftness: "wing", ironskin: "shield", mining: "pick", spelunker: "gem", night_vision: "eye", archery: "arrow", magic_power: "bolt", battle: "sword",
  featherfall: "feather", gills: "wave", heartreach: "ring", lifeforce: "plus", shine: "sun", hunter: "fang", endurance: "anvil", thornskin: "leaf", clarity: "drop", builder: "gear",
  leaping: "up", frostward: "snow", purity: "plus", lavaproof: "flame", rage: "fang", wrath: "flame", tidewalk: "wave", skyfuel: "wing", well_fed: "drumstick", plenty_satisfied: "drumstick",
  burning: "flame", poisoned: "skull", chilled: "snow", frostbite: "fang", bleeding: "drop", weakened: "down", slowed: "down", stunned: "star", confused: "spiral", honey_stuck: "hex",
  cursed: "eye", darkness: "moon", potion_sickness: "drop",
};
const BRIGHT_BADGE = 0.62;  // badges brighter than this get a dark emblem, the others a white one
const MARKED = new Set(["plenty_satisfied", "frostbite", "weakened", "slowed", "lifeforce", "purity", "rage", "wrath"]);  // buffs that share an emblem get a corner mark

/** Command. The badge: a rounded square with a lit top-left and shaded bottom-right; debuffs get notches cut in the corners of the frame. */
function drawBadge(a, P, debuff) {
  const {x, y, size} = BADGE;
  a.rect(x, y, size, size, P.d).rect(x + 1, y + 1, size - 2, size - 2, P.m);
  a.rect(x + 1, y + 1, size - 2, 1, P.l).rect(x + 1, y + 1, 1, size - 2, P.l);
  a.rect(x + 1, y + size - 2, size - 2, 1, P.d).rect(x + size - 2, y + 1, 1, size - 2, P.d);
  for (const [cx, cy] of [[x, y], [x + size - 1, y], [x, y + size - 1], [x + size - 1, y + size - 1]]) a.data[(cy * a.w + cx) * 4 + 3] = 0;
  if (debuff) for (const i of [4, 9]) { a.px(x + i, y, P.x).px(x + i, y + size - 1, P.x).px(x, y + i, P.x).px(x + size - 1, y + i, P.x); }
}

/** Pure function. Perceived brightness 0..1 of a colour. @example brightness("#ffffff") // 1 */
const brightness = c => { const [r, g, b] = parseColor(c); return (0.3 * r + 0.59 * g + 0.11 * b) / 255; };

/**
 * Query (draws, not cached). The 16 x 16 icon of a buff; throws for an unknown key.
 *
 * @param {string} key buff key in data/buffs.js
 * @returns {PixelArt} 16 x 16
 */
export function buffArt(key) {
  const buff = BUFFS[key];
  if (!buff) throw new Error(`buffArt: unknown buff "${key}"`);
  const symbol = BUFF_SYMBOLS[key];
  if (!symbol) throw new Error(`buffArt: no emblem for buff "${key}"`);
  const P = iconPalette(buff.icon.c), a = newIcon();
  drawBadge(a, P, buff.debuff);
  const dark = brightness(P.m) > BRIGHT_BADGE;
  drawSymbol(a, symbol, SYMBOL_AT + 1, SYMBOL_AT + 1, dark ? P.l : P.x, SYMBOL_SCALE);
  drawSymbol(a, symbol, SYMBOL_AT, SYMBOL_AT, dark ? P.x : WHITE, SYMBOL_SCALE);
  if (MARKED.has(key)) a.px(BADGE.x + 2, BADGE.y + 2, buff.debuff ? P.x : P.h).px(BADGE.x + 3, BADGE.y + 2, buff.debuff ? P.x : P.h);
  return finishIcon(a, P);
}
