/**
 * Item icons of the movement gear (16 x 16 pixel art), plugged into icons.js PAINTERS by icon kind. Lit from the top left and drawn inside columns
 * and rows 1 to 14, so icons.js has room for its outline. The icon is also the held model: the item model system pushes each opaque pixel out
 * into a voxel (itemmesh.js). The five boots share one boot shape and differ in what is added to it.
 */
import {hex, lighten, darken} from "../../textures/color.js";

const SIZE = 16;
/** Wood of a handle: highlight and body. */
const WOOD_HI = [206, 160, 100], WOOD_MID = [158, 112, 66];
/** Steel: highlight, body, shade. */
const STEEL_HI = [232, 236, 244], STEEL = [170, 176, 190], STEEL_LO = [104, 110, 126];
/** Rows of a boot above the foot: the cuff takes the first two, the shaft the rest. The foot (ankle, instep, sole) is always these rows. */
const CUFF_ROWS = 2;
const SHAFT_ROW = "..abbbbc........", ANKLE_ROW = "..abbbbcc.......";
const FOOT_ROWS = ["..abbbbbbbc.....", "..abbbbbbbbbc...", "..abbbbbbbbbbbc.", "..abbbbbbbbbbcc.", "..ttttttttttttt.", "..sssssssssssss."];

/** Command. Draws ASCII art with its top left pixel at (ox, oy): "." is clear, the other characters look up their colour in `pal`. */
function art(p, rows, pal, ox = 0, oy = 0) {
  rows.forEach((row, y) => {
    if (row.length > SIZE) throw new Error(`movegear/icons.js: art row ${y} has ${row.length} characters`);
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      if (!pal[ch]) throw new Error(`movegear/icons.js: art has no colour for "${ch}"`);
      p.set(ox + x, oy + y, pal[ch]);
    });
  });
}

/**
 * Pure function. The rows of a boot seen from the side, toe to the right: a cuff, a shaft of the given number of rows, the ankle and the foot.
 *
 * @param {number} shaftRows - rows of shaft between the cuff and the ankle
 * @returns {string[]} 16-character rows
 *
 * @example bootRows(2).length // 11
 * @example bootRows(4)[0] // "..dddddd........"
 */
export const bootRows = shaftRows => [
  ...Array(CUFF_ROWS).fill("..dddddd........"), ...Array(shaftRows).fill(SHAFT_ROW), ANKLE_ROW, ...FOOT_ROWS,
];

/**
 * Command. Draws a boot with its sole on row `bottom`. c is the leather, cuff the cuff colour.
 *
 * @param {object} p - 16 x 16 pixmap
 * @param {number[]} c - boot colour
 * @param {number[]} cuff - cuff colour
 * @param {number} shaftRows - see `bootRows`
 * @param {number} bottom - row of the lowest sole pixel
 * @param {number[][]} [sole] - colours of the sole's upper and lower row (default: dark shades of the boot)
 */
function boot(p, c, cuff, shaftRows, bottom, sole = [darken(c, 0.5), darken(c, 0.7)]) {
  const rows = bootRows(shaftRows);
  art(p, rows, {a: lighten(c, 0.35), b: c, c: darken(c, 0.3), d: cuff, t: sole[0], s: sole[1]}, 0, bottom - rows.length + 1);
}

/** Command. Speed Boots: red boots with a feathered wing on the ankle and a cream cuff. c1 is the boot, c2 the feathers. */
function speedBoots(p, ic) {
  const c = hex(ic.c1), feather = hex(ic.c2);
  boot(p, c, darken(c, 0.35), 4, 13);
  art(p, ["..aaa", ".abbb", ".abbc", "..bcc", "...c."], {a: [255, 255, 255], b: feather, c: darken(feather, 0.25)}, 2, 3);        // the wing on the shaft
  for (const [x, y] of [[8, 9], [9, 10]]) p.set(x, y, lighten(c, 0.5));                                                          // a stripe on the instep
}

/** Command. Jump Boots: green boots standing on a coiled spring under the heel. c1 is the boot, c2 the spring. */
function jumpBoots(p, ic) {
  const c = hex(ic.c1), metal = hex(ic.c2);
  boot(p, c, lighten(c, 0.4), 1, 10);
  p.rect(2, 11, 7, 1, lighten(metal, 0.4)); p.rect(2, 14, 7, 1, darken(metal, 0.3));                              // the top and bottom plates of the spring
  for (const x of [6, 7, 8]) p.set(x, 12, metal);                                                                 // the wire slants one way ...
  for (const x of [2, 3, 4]) p.set(x, 13, darken(metal, 0.15));                                                   // ... and back
  p.set(5, 12, lighten(metal, 0.2)); p.set(5, 13, metal);
}

/** Command. Water Walking Boots: blue boots over three rings of ripples, with a drop on the cuff. c1 is the boot, c2 the water. */
function waterBoots(p, ic) {
  const c = hex(ic.c1), water = hex(ic.c2);
  boot(p, c, water, 3, 11);
  for (let x = 2; x <= 14; x++) { p.set(x, x % 4 < 2 ? 12 : 13, water); if (x % 4 >= 2) p.set(x, 14, darken(water, 0.3)); }   // a wave under the soles, and the dark of the one behind it
  for (const [x, y] of [[4, 3], [4, 4]]) p.set(x, y, [255, 255, 255]);                                 // a glint on the shaft
}

/** Command. Ice Skates: pale boots with a steel blade under them, held on two posts, curling up at the toe. c1 is the boot, c2 the blade steel. */
function iceSkates(p, ic) {
  const c = hex(ic.c1), blade = hex(ic.c2);
  boot(p, c, lighten(c, 0.3), 3, 12);
  p.rect(2, 13, 13, 1, lighten(blade, 0.35)); p.rect(2, 14, 12, 1, darken(blade, 0.2));       // the blade, and its shadow
  p.set(14, 12, lighten(blade, 0.35)); p.set(14, 13, lighten(blade, 0.5));                      // the curl at the toe
  for (const x of [4, 11]) p.set(x, 12, darken(blade, 0.45));                                  // the posts
  for (const [x, y] of [[6, 5], [6, 7], [8, 6]]) p.set(x, y, [255, 255, 255]);                // laces, white on pale
}

/** Command. Rocket Boots: dark red boots with a nozzle at the heel and a flame under it. c1 is the boot, c2 the flame. */
function rocketBoots(p, ic) {
  const c = hex(ic.c1), flame = hex(ic.c2);
  boot(p, c, STEEL, 2, 11, [STEEL, STEEL_LO]);
  const jet = {a: darken(flame, 0.15), b: flame, c: [255, 232, 140], d: [255, 250, 220]};
  for (const x0 of [3, 9]) art(p, ["abbba", "abcba", ".bcb.", ".bdb.", "..b.."], jet, x0, 12);                   // a flame under the heel and under the ball of the foot
  for (const [x, y] of [[8, 7], [9, 8]]) p.set(x, y, lighten(c, 0.5));                                                    // a stripe on the instep
}

/** Command. Climbing Claws: a leather strap with a buckle and three curved steel claws hanging from it. c1 is the steel, c2 the leather. */
function climbingClaws(p, ic) {
  const steel = hex(ic.c1), leather = hex(ic.c2);
  p.rect(1, 2, 14, 3, leather); p.rect(1, 2, 14, 1, lighten(leather, 0.3)); p.rect(1, 4, 14, 1, darken(leather, 0.3));
  p.rect(7, 2, 3, 3, STEEL); p.rect(8, 3, 1, 1, STEEL_LO);                                       // the buckle
  const claw = ["aab..", "aab..", ".aab.", ".aab.", "..aab", "...ac", "....c"];                    // one claw, curving to the right: its tip is the last row
  for (const x0 of [1, 5, 9]) art(p, claw, {a: steel, b: darken(steel, 0.3), c: darken(steel, 0.5)}, x0, 5);
  for (const x0 of [1, 5, 9]) { p.set(x0, 5, lighten(steel, 0.5)); p.set(x0, 6, lighten(steel, 0.5)); }       // the lit edge of each claw
}

/** Command. Umbrella: a round red canopy with a scalloped edge and ribs, a wooden shaft and a hooked handle. c1 is the canopy, c2 the wood. */
function umbrella(p, ic) {
  const canopy = hex(ic.c1), wood = hex(ic.c2);
  p.ellipse(8, 7.4, 7, 5.6, (nd, dx, dy) => dy > 0.2 ? null : (Math.abs(dx) < 0.6 || Math.abs(Math.abs(dx) - 3.4) < 0.6 ? lighten(canopy, 0.45) : dx + dy < -3 ? lighten(canopy, 0.2) : nd > 0.7 ? darken(canopy, 0.25) : canopy));
  for (const x of [2, 5, 8, 11, 14]) p.set(x, 7, darken(canopy, 0.3));                          // the scallops
  for (const x of [3, 4, 6, 7, 9, 10, 12, 13]) p.set(x, 7, x % 3 === 0 ? canopy : lighten(canopy, 0.1));
  p.set(8, 1, STEEL_HI);                                                                       // the tip
  p.line(8, 8, 8, 13, wood); p.set(7, 14, darken(wood, 0.2)); p.set(6, 14, darken(wood, 0.2)); p.set(6, 13, wood); p.set(8, 14, WOOD_MID);
  for (let y = 8; y <= 13; y++) p.set(8, y, y % 2 ? WOOD_HI : WOOD_MID);
}

/** Command. Jump Bottle: a corked glass bottle with a small white cloud inside. c1 is the glass, c2 the cloud. */
function jumpBottle(p, ic) {
  const glass = hex(ic.c1), cloud = hex(ic.c2);
  p.rect(7, 1, 2, 2, WOOD_MID); p.set(7, 1, WOOD_HI);                                          // the cork
  p.rect(7, 3, 2, 2, darken(glass, 0.1)); p.set(7, 3, lighten(glass, 0.3));                    // the neck
  p.ellipse(8, 9.6, 5.4, 4.6, (nd, dx, dy) => {
    if (nd > 0.72) return nd > 0.9 ? darken(glass, 0.35) : darken(glass, 0.12);
    return dx + dy < -2.5 ? lighten(glass, 0.5) : glass;
  });
  p.ellipse(8, 11, 3.6, 2.2, (nd, dx, dy) => dy < -0.6 && Math.abs(dx) < 0.8 ? null : (dx + dy < -1.2 ? lighten(cloud, 0.3) : nd > 0.7 ? darken(cloud, 0.12) : cloud));  // the cloud
  p.set(6, 9, cloud); p.set(10, 9, cloud);                                                      // its two humps
  p.set(5, 7, [255, 255, 255]); p.set(5, 8, lighten(glass, 0.8));                               // a glint on the glass
}

/** Painters by icon kind. */
export const MOVEGEAR_ICON_PAINTERS = {
  speed_boots: speedBoots, jump_boots: jumpBoots, water_boots: waterBoots, ice_skates: iceSkates, rocket_boots: rocketBoots,
  climbing_claws: climbingClaws, umbrella, jump_bottle: jumpBottle,
};
