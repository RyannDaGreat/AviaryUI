/**
 * Tile art of the keeps (16 x 16 each), plugged into textures/recipes.js by `keepTileRecipes()`. A box of a block model shows the part of the tile
 * that lies under it (a box from x 3 to 13 shows columns 3 to 12), and row 0 is the top of the block, so each tile is painted as a whole face of
 * the cell. Colours start from families the world already has: iron grey, oak brown, stone grey, brass, hay.
 */
import {N, noise, tones} from "../../textures/core.js";
import {hex} from "../../textures/color.js";
import {DISCS} from "./rules.js";

/** Tone ramp: darkest, shadow, base, light, highlight. */
const FIVE = [-0.5, -0.22, 0, 0.22, 0.45];
const BIN = [88, 108, 100], CABINET = [132, 80, 56], BRASS = [201, 162, 74], BLUE_STEEL = [62, 100, 156], MAIL_RED = [196, 58, 48];
const BURLAP = [196, 166, 112], SHIRT = [160, 66, 58], FELT = [78, 62, 96], STITCH = [64, 48, 36];
const STONE = [150, 148, 144], PLINTH = [128, 126, 122], BEAK = [214, 140, 54];
const PIG = [238, 158, 170], PIG_DARK = [214, 120, 138], PIG_EYE = [48, 36, 40], SLOT = [70, 34, 44];
const VINYL = [24, 24, 28], GROOVE = [44, 44, 50], HOLE = [200, 196, 188];

const shades = c => tones(c, FIVE);

/** Command. A plate of one colour with fine grain (a lighter top row), the base of every painted face here. */
function plate(t, r, c, amp = 0.3) {
  const sh = tones(c, FIVE, amp), g = noise(r, 8);
  t.each((x, y) => sh[Math.min(4, 1 + Math.floor(g[y * N + x] * 2.4) + (y === 0 ? 1 : 0))]);
}

/** Command. Fills columns x0 to x1 and rows y0 to y1 (both included) with colour c. */
const area = (t, x0, y0, x1, y1, c) => t.rect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, c);

/** Command. Trash can wall: ribbed steel under a lighter lid band (rows 3 and 4) and the handle's dark row (row 2). */
function binSide(t, c, r) {
  plate(t, r, BIN, 0.25);
  const sh = shades(BIN);
  for (let x = 1; x < N; x += 3) for (let y = 5; y < N; y++) t.set(x, y, sh[1]);
  for (let x = 0; x < N; x++) { t.set(x, 2, sh[0]); t.set(x, 3, sh[4]); t.set(x, 4, sh[1]); t.set(x, N - 1, sh[0]); }
}
/** Command. Trash can lid, seen from above: a dome with a round handle in the middle. */
function binTop(t, c, r) {
  plate(t, r, BIN, 0.2);
  const sh = shades(BIN);
  t.ellipse(8, 8, 5.5, 5.5, nd => nd > 0.7 ? sh[3] : sh[2]);
  t.ellipse(8, 8, 1.6, 1.6, nd => nd > 0.5 ? sh[0] : sh[1]);
}

/** Command. Jukebox cabinet wall: dark red wood, brass trim top and bottom, a lit window over a speaker grille. */
function jukeSide(t, c, r) {
  plate(t, r, CABINET, 0.3);
  const wood = shades(CABINET), brass = shades(BRASS);
  for (let x = 0; x < N; x++) { t.set(x, 0, brass[3]); t.set(x, 1, brass[1]); t.set(x, N - 1, brass[1]); t.set(x, N - 2, brass[3]); }
  area(t, 3, 3, 12, 8, wood[0]);
  area(t, 4, 4, 11, 7, [232, 176, 72]);
  t.ellipse(8, 5.5, 3, 2, nd => nd > 0.55 ? [150, 100, 40] : [20, 20, 24]);
  for (let y = 10; y < 14; y += 2) area(t, 3, y, 12, y, wood[0]);
}
/** Command. Jukebox top with no disc: a dark dish. */
function jukeTop(t, c, r) {
  plate(t, r, CABINET, 0.3);
  const wood = shades(CABINET), brass = shades(BRASS);
  for (let i = 0; i < N; i++) for (const [x, y] of [[i, 0], [i, N - 1], [0, i], [N - 1, i]]) t.set(x, y, brass[2]);
  t.ellipse(8, 8, 6, 6, nd => nd > 0.8 ? wood[0] : [30, 24, 26]);
}
/** Command. Jukebox top with a disc in the dish: black vinyl with a label of the disc's colour. */
const jukeTopDisc = label => (t, c, r) => {
  jukeTop(t, c, r);
  const col = hex(label);
  t.ellipse(8, 8, 5.6, 5.6, nd => nd > 0.85 ? GROOVE : nd > 0.5 ? VINYL : nd > 0.12 ? col : HOLE);
  t.set(5, 5, [90, 90, 100]); t.set(6, 4, [90, 90, 100]); // a glint on the vinyl
};

/** Command. Mailbox body: blue steel with a seam and rivets. */
function mailSide(t, c, r) {
  plate(t, r, BLUE_STEEL, 0.25);
  const sh = shades(BLUE_STEEL);
  for (let x = 0; x < N; x++) { t.set(x, 8, sh[1]); t.set(x, 15, sh[0]); }
  for (let x = 4; x < N - 2; x += 5) t.set(x, 10, sh[4]);
}
/** Command. Mailbox door (the front): the flap with a letter slot and a latch. */
function mailFront(t, c, r) {
  plate(t, r, BLUE_STEEL, 0.25);
  const sh = shades(BLUE_STEEL);
  t.each((x, y) => x >= 3 && x <= 12 && y >= 7 && y <= 14 && (x === 3 || x === 12 || y === 7 || y === 14) ? sh[0] : null);
  area(t, 5, 9, 10, 9, [20, 20, 26]);
  area(t, 7, 12, 8, 12, shades(BRASS)[3]);
}
/** Command. The raised flag of the mailbox: red. */
function mailFlag(t, c, r) { plate(t, r, MAIL_RED, 0.25); }

/** Command. A scarecrow's shirt: red check over straw. */
function scarecrowShirt(t, c, r) {
  plate(t, r, SHIRT, 0.25);
  const sh = shades(SHIRT);
  t.each((x, y) => (x + y) % 4 === 0 || (x - y + N) % 4 === 0 ? sh[1] : null);
  for (let x = 0; x < N; x++) t.set(x, N - 1, shades(BURLAP)[3]);
}
/** Command. Burlap sack, the scarecrow's head on the sides and top. */
function scarecrowSack(t, c, r) { plate(t, r, BURLAP, 0.3); }
/** Command. The scarecrow's face (front of the head, columns 5 to 10, rows 3 to 7): stitched cross eyes and a stitched mouth. */
function scarecrowFace(t, c, r) {
  plate(t, r, BURLAP, 0.3);
  for (const x of [6, 9]) { t.set(x, 4, STITCH); t.set(x + 1, 5, STITCH); t.set(x + 1, 4, STITCH); t.set(x, 5, STITCH); }
  for (let x = 6; x <= 9; x++) t.set(x, 7, STITCH);
  t.set(5, 6, STITCH); t.set(10, 6, STITCH);
}
/** Command. A scarecrow's felt hat: dark purple with a lighter band. */
function scarecrowHat(t, c, r) {
  plate(t, r, FELT, 0.25);
  const band = [196, 150, 64];
  for (let x = 0; x < N; x++) t.set(x, 1, band);
}

/** Command. Statue stone: a calm grey with a few lighter flecks. */
function statueStone(t, c, r) {
  plate(t, r, STONE, 0.25);
  const g = noise(r, 16);
  t.each((x, y) => g[y * N + x] > 0.9 ? shades(STONE)[4] : null);
}
/** Command. Statue plinth: darker stone with a lighter top row. */
function statuePlinth(t, c, r) { plate(t, r, PLINTH, 0.2); }
/**
 * Command. The front of the stone penguin (the -z face): a pale belly on the body (columns 6 to 9, rows 6 to 12) and two dark eyes in the
 * head (row 3), in the 16 x 16 face of the cell.
 */
function statueFront(t, c, r) {
  statueStone(t, c, r);
  const sh = shades(STONE), belly = shades([208, 206, 200]);
  area(t, 6, 6, 9, 12, belly[3]);
  area(t, 7, 5, 8, 5, belly[2]);
  t.set(6, 3, sh[0]); t.set(9, 3, sh[0]);
}
/** Command. The penguin's beak: orange. */
function statueBeak(t, c, r) { plate(t, r, BEAK, 0.2); }

/** Command. Sundial dial plate, seen from above: a ring with twelve hour ticks and a centre dot. */
function dialTop(t, c, r) {
  plate(t, r, STONE, 0.2);
  const sh = shades(STONE);
  t.ellipse(8, 8, 7, 7, nd => nd > 0.82 ? sh[0] : null);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    t.set(8 + Math.round(Math.sin(a) * 5.4), 8 - Math.round(Math.cos(a) * 5.4), sh[0]);
  }
  t.set(8, 8, shades(BRASS)[3]);
}
/** Command. Sundial pedestal: stone with a darker base row. */
function dialSide(t, c, r) {
  plate(t, r, STONE, 0.25);
  const sh = shades(STONE);
  for (let x = 0; x < N; x++) { t.set(x, N - 1, sh[0]); t.set(x, 10, sh[1]); t.set(x, 11, sh[3]); }
}

/** Command. Pig skin (piggy bank): pink with fine grain. */
function pigSkin(t, c, r) { plate(t, r, PIG, 0.2); }
/** Command. Pig face (the front of the body, rows 6 to 13): two dark eyes. */
function pigFront(t, c, r) { plate(t, r, PIG, 0.2); t.set(5, 7, PIG_EYE); t.set(10, 7, PIG_EYE); }
/** Command. Pig snout and ears: darker pink; the snout (columns 6 to 9, rows 9 to 12) has two nostrils. */
function pigSnout(t, c, r) { plate(t, r, PIG_DARK, 0.2); t.set(7, 11, PIG_EYE); t.set(8, 11, PIG_EYE); }
/** Command. The back of the piggy bank, seen from above: pink with the coin slot lengthwise in the middle. */
function pigTop(t, c, r) { plate(t, r, PIG, 0.2); area(t, 7, 6, 8, 11, SLOT); }

/** Pure function. Tile painters by tile name (see the file comment). */
export function keepTileRecipes() {
  const R = {
    keep_bin_side: binSide, keep_bin_top: binTop, keep_juke_side: jukeSide, keep_juke_top: jukeTop,
    keep_mail_side: mailSide, keep_mail_front: mailFront, keep_mail_flag: mailFlag,
    keep_shirt: scarecrowShirt, keep_sack: scarecrowSack, keep_face: scarecrowFace, keep_hat: scarecrowHat,
    keep_statue: statueStone, keep_plinth: statuePlinth, keep_statue_front: statueFront, keep_beak: statueBeak, keep_dial_top: dialTop, keep_dial_side: dialSide,
    keep_pig: pigSkin, keep_pig_front: pigFront, keep_pig_snout: pigSnout, keep_pig_top: pigTop,
  };
  for (const d of DISCS) R[`keep_juke_top_${d.key}`] = jukeTopDisc(d.label);
  return R;
}
