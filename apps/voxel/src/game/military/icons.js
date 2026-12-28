/**
 * Item icons of the military module (16 x 16 pixel art): ten guns, ammo boxes and shells, a key, a fuel can, a bandage and a medkit.
 * Guns face right (barrel at the right edge); the hand model is extruded from these pixels (hand.js), so the silhouette is what you hold.
 * Plugs into icons.js as painters by icon kind (`mil_gun`, `mil_ammo`, `mil_key`, `mil_can`, `mil_med`); icons.js adds the outline.
 */
import {hex, lighten, darken} from "../textures/color.js";

/** Spark and dark colours shared by the drawings. */
const SPARK = [255, 226, 122], BLACK = [28, 28, 34], BRASS = [224, 180, 80], BRASS_DARK = [160, 120, 48], PAPER = [214, 196, 160], RED = [214, 72, 58], WHITE = [240, 240, 236];

/**
 * Command. Paints rows of characters into a pixmap; '.' and ' ' are empty, the legend maps a character to an [r, g, b] colour.
 *
 * @param {object} p - 16 x 16 pixmap
 * @param {string[]} rows
 * @param {Record<string, number[]>} legend
 */
function art(p, rows, legend) {
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const c = legend[row[x]]; if (c) p.set(x, y, c); } });
}

/** Gun drawings by key. w, W, x: body (light, mid, dark; stock and grip). m, M, n: metal (light, mid, dark). K: dark steel. O: accent. y: spark. */
export const GUN_ART = {
  pocket_pistol: [
    "", "", "",
    "...mmmmmmmmmm...",
    "...MMMMMMMMMMn..",
    "...MMMMMMMMMMn..",
    "...nnnnnnnnnn...",
    "...wWWnn........",
    "...wWW..........",
    "...wWWx.........",
    "...wWWx.........",
    "....xx..........",
  ],
  marshal_revolver: [
    "",
    "",
    "........mmmmmmm.",
    ".mm.....MMMMMMM.",
    ".nMMMMMMMMMMMMn.",
    ".nMMOMMnnnnnnn..",
    "..nMMMn.........",
    "..wWWn..........",
    "..wWWx..........",
    ".wWWWx..........",
    ".wWWx...........",
    ".xxx............",
  ],
  scatter_gun: [
    "",
    "",
    "",
    "",
    "...........mmmm.",
    ".wwwwwMMMMMMMMn.",
    ".WWWWWMMMMMMMMn.",
    ".xWWWWnnnnnnnnn.",
    "..xWWW.WWWWn....",
    "...xWW.WWWWx....",
    "...xW...........",
  ],
  ranger_rifle: [
    "",
    "",
    "",
    ".......KKKK.....",
    ".......KOOK.....",
    ".wwwwwMMMMMMMMm.",
    ".WWWWWMMMMMMMMn.",
    ".xWWWWnnnMMnnnn.",
    "..xWWW.wWWn.....",
    "..xWW..wWWx.....",
    "...x...xxxx.....",
  ],
  buzz_smg: [
    "", "", "", "",
    "...mmmmmmmmmm...",
    ".wwMMMMMMMMMMmm.",
    ".WWMMMMMMMMMMMn.",
    ".xWnnnnnnnnnn...",
    "..xwWn..KKK.....",
    "..xWWn..KKK.....",
    "...xx...KKK.....",
    "........nnn.....",
  ],
  longeye_sniper: [
    "",
    "",
    "...........KKK..",
    "..........KOOOK.",
    "...........KKK..",
    ".wwwwMMMMMMMMMm.",
    ".WWWWMMMMMMMMMn.",
    ".xWWWnnnnnnnnnn.",
    "..xWW....n..n...",
    "...xx....n..n...",
  ],
  flare_pistol: [
    "", "", "",
    "..mmmmmmmmmmm...",
    ".mMMMMMMMMMMMO..",
    ".nMMMMMMMMMMMO..",
    "..nnnnnnnnnn....",
    "..wWWx....y.....",
    "..wWWx..........",
    ".wWWWx..........",
    ".xxxxx..........",
  ],
  thump_launcher: [
    "",
    "",
    "..........mmm...",
    ".wwwwMMMMMMMMmm.",
    ".WWWWMMMMMMMMMO.",
    ".xWWWnMMMMMMMMO.",
    "..xWW.nKKKKnnn..",
    "..xW..KKKKKK....",
    "......KKKKKK....",
    "......nKKKKn....",
    "......wWWx......",
    "......wWWx......",
  ],
  rocket_tube: [
    "",
    "",
    "",
    "..mmmmmmmmmmmm..",
    ".mMMMMMMMMMMMMn.",
    ".MMMMMMMMMMMMMn.",
    ".nMMMMMMMMMMMnn.",
    "..nnnnnnnnnnnn..",
    "....wWWn..OO....",
    "....wWWx........",
    "....xxx.........",
  ],
  hornet_gun: [
    "",
    "",
    "",
    "......mmmmmmmmm.",
    ".nnnnMMMMMMMMMm.",
    ".nKKKMMmMmMmMMn.",
    ".nKKKMMMMMMMMMn.",
    ".nnnnn.nnnnnnnn.",
    "..wWWn.OOOOOO...",
    "..wWWx.OOOOOO...",
    "..xxxx.OOOOOO...",
  ],
};

/** Command. A gun: body colour `ic.c1`, metal accent `ic.c2`. */
function gun(p, ic) {
  const rows = GUN_ART[ic.style];
  if (!rows) throw new Error(`military/icons.js: unknown gun style "${ic.style}"`);
  const body = hex(ic.c1), metal = hex(ic.c2);
  art(p, rows, {
    w: lighten(body, 0.35), W: body, x: darken(body, 0.4), m: lighten(metal, 0.4), M: metal, n: darken(metal, 0.4), K: [58, 62, 72], O: [218, 150, 50], y: SPARK,
  });
}

/** Command. A cartridge standing up at column x from row top to bottom: a brass body with a tip in colour `tip`. */
function cartridge(p, x, top, bottom, tip) {
  p.rect(x, top + 2, 2, bottom - top - 1, BRASS); p.set(x, top + 2, lighten(BRASS, 0.4)); p.rect(x + 1, top + 3, 1, bottom - top - 2, BRASS_DARK);
  p.rect(x, top, 2, 2, tip);
}

/** Command. Ammo: a paper box with a label stripe in `ic.c1` and rounds poking out; big shells (rockets, grenades, tank shells) are drawn alone. */
function ammo(p, ic) {
  const c = hex(ic.c1);
  if (ic.style === "rnd_rocket") { p.rect(6, 1, 4, 3, c); p.rect(5, 4, 6, 8, WHITE); p.rect(5, 4, 1, 8, darken(WHITE, 0.2)); p.rect(4, 11, 3, 3, RED); p.rect(9, 11, 3, 3, RED); p.rect(7, 12, 2, 3, [255, 150, 50]); return; }
  if (ic.style === "rnd_grenade") { p.rect(5, 4, 6, 9, c); p.rect(5, 4, 6, 1, lighten(c, 0.4)); p.rect(5, 7, 6, 1, darken(c, 0.4)); p.rect(5, 10, 6, 1, darken(c, 0.4)); p.rect(7, 1, 2, 3, [170, 170, 176]); p.rect(9, 2, 2, 1, [170, 170, 176]); return; }
  if (ic.style === "tank_shell") { p.rect(5, 6, 6, 8, BRASS); p.rect(5, 6, 1, 8, lighten(BRASS, 0.4)); p.rect(10, 6, 1, 8, BRASS_DARK); p.rect(6, 2, 4, 4, c); p.rect(7, 1, 2, 1, c); p.rect(5, 12, 6, 1, BRASS_DARK); return; }
  if (ic.style === "rnd_flare") { cartridge(p, 4, 3, 12, RED); cartridge(p, 7, 2, 12, RED); cartridge(p, 10, 3, 12, RED); p.rect(3, 12, 10, 3, PAPER); p.rect(3, 13, 10, 1, c); return; }
  if (ic.style === "rnd_shell" || ic.style === "rnd_slug") {
    for (const x of [3, 7, 11]) { p.rect(x, 3, 3, 9, c); p.rect(x, 3, 1, 9, lighten(c, 0.3)); p.rect(x + 2, 3, 1, 9, darken(c, 0.3)); p.rect(x, 10, 3, 2, BRASS); }
    p.rect(2, 12, 12, 2, PAPER); return;
  }
  const tips = {rnd_fire: [255, 130, 40], rnd_pierce: [150, 190, 230], rnd_heavy: [200, 130, 70], rnd_long: [180, 200, 220], rnd_rifle: [210, 190, 120]};
  const tip = tips[ic.style] ?? [180, 180, 186];
  cartridge(p, 4, 2, 10, tip); cartridge(p, 7, 1, 10, tip); cartridge(p, 10, 2, 10, tip);
  p.rect(2, 10, 12, 5, PAPER); p.rect(2, 10, 12, 1, lighten(PAPER, 0.3)); p.rect(2, 14, 12, 1, darken(PAPER, 0.3)); p.rect(3, 12, 10, 2, c);
}

/** Command. A brass key with a square bow. */
function key(p, ic) {
  const c = hex(ic.c1);
  p.rect(2, 4, 5, 5, c); p.set(3, 5, BLACK); p.set(4, 5, BLACK); p.set(5, 5, BLACK); p.set(3, 6, BLACK); p.set(5, 6, BLACK); p.set(3, 7, BLACK); p.set(4, 7, BLACK); p.set(5, 7, BLACK);
  p.rect(7, 6, 7, 2, c); p.rect(7, 6, 7, 1, lighten(c, 0.4)); p.rect(11, 8, 2, 2, c); p.rect(13, 8, 1, 3, c);
}

/** Command. A fuel can: a squat red can with a spout and a handle. */
function can(p, ic) {
  const c = hex(ic.c1);
  p.rect(3, 4, 9, 10, c); p.rect(3, 4, 9, 1, lighten(c, 0.4)); p.rect(3, 13, 9, 1, darken(c, 0.4)); p.rect(11, 4, 1, 10, darken(c, 0.25));
  p.rect(4, 2, 4, 2, darken(c, 0.3)); p.rect(9, 1, 3, 3, [170, 170, 176]); p.rect(5, 7, 5, 1, darken(c, 0.35)); p.rect(5, 10, 5, 1, darken(c, 0.35)); p.rect(5, 8, 5, 2, [250, 220, 90]);
}

/** Command. A bandage roll (white with a red stripe) or a medkit (a box with a cross). */
function med(p, ic) {
  if (ic.style === "medkit") {
    p.rect(2, 4, 12, 9, hex(ic.c1)); p.rect(2, 4, 12, 1, lighten(hex(ic.c1), 0.35)); p.rect(2, 12, 12, 1, darken(hex(ic.c1), 0.35)); p.rect(6, 2, 4, 2, [60, 60, 66]);
    p.rect(7, 6, 2, 5, WHITE); p.rect(5, 8, 6, 1, WHITE); p.rect(5, 7, 6, 2, WHITE); p.rect(7, 6, 2, 5, WHITE);
    return;
  }
  p.rect(3, 5, 10, 7, WHITE); p.rect(3, 5, 10, 1, darken(WHITE, 0.15)); p.rect(3, 11, 10, 1, darken(WHITE, 0.25)); p.rect(3, 7, 10, 1, RED); p.rect(3, 9, 10, 1, RED); p.rect(11, 3, 4, 3, WHITE); p.rect(12, 2, 3, 1, WHITE);
}

/** Icon kinds to painters for icons.js. */
export const MILITARY_ICON_PAINTERS = {mil_gun: gun, mil_ammo: ammo, mil_key: key, mil_can: can, mil_med: med};
