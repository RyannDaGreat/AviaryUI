/**
 * Item icons of the Magic Bean and the Golden Egg: 16 x 16 ASCII sprites, registered in icons.js as a painter by icon kind (like finds/icons.js).
 * icons.js adds the one pixel outline.
 */

/** Palette of the sprites: letter to [r, g, b]. */
const PAL = {
  P: [150, 98, 190], p: [112, 66, 150], d: [70, 40, 104], g: [120, 214, 120], G: [64, 160, 84], w: [255, 255, 255], L: [236, 214, 255],
  Y: [250, 214, 84], y: [226, 168, 40], o: [168, 112, 28], l: [255, 244, 170],
};

/** Sprites by item key. Rows of up to 16 characters; "." is clear. */
const ART = {
  magic_bean: [
    "................",
    "................",
    "................",
    ".........Gg.....",
    "........Gg......",
    "....PPPPPPPP....",
    "...PLLPPPPPPp...",
    "..PLwPPPPPPPpp..",
    "..PLPPPPPPPPpp..",
    "..PPPPPPPPPppd..",
    "...PPPPPPPppd...",
    "....pppppppd....",
    ".....dddddd.....",
    "................",
    "................",
    "................",
  ],
  golden_egg: [
    "................",
    "......YYYY......",
    ".....YllYYY.....",
    "....YlwYYYYy....",
    "....YlYYYYYy....",
    "...YlYYYYYYYy...",
    "...YYYYYYYYYy...",
    "...YYYYYYYYyy...",
    "...YYYYYYYYyy...",
    "...YYYYYYYyyo...",
    "....YYYYYyyo....",
    "....yYYYyyoo....",
    ".....yyyyoo.....",
    "......oooo......",
    "................",
    "................",
  ],
};

/** Command. Paints an item from its ASCII sprite (the sprite is chosen by the item key). */
function giantItemIcon(p, ic, r, it) {
  const rows = ART[it.key];
  if (!rows) throw new Error(`giants/icons.js: no sprite for "${it.key}"`);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === ".") return;
    if (!PAL[ch]) throw new Error(`giants/icons.js: no colour for "${ch}" in ${it.key}`);
    p.set(x, y, PAL[ch]);
  }));
}

/** Icon kinds to painters for icons.js. */
export const GIANT_ICON_PAINTERS = {giantitem: giantItemIcon};
