/**
 * Small drawing helpers of the Lucky Mile resorts, on a structure frame (structures/kit.js makeFrame: local a across, b into the building, y up).
 * Block ids come from `blockId` (furniture/place.js), which throws for a misspelt key, so a typo is an error and not an empty cell.
 */
import {blockId, put} from "../furniture/place.js";
import {casinoKey} from "../casino/blocks.js";

export {blockId, put};

/** The neon colourways of a sign: background, letters, border. Bright on near black, like a tube sign at night. */
export const NEON = {
  pink: {bg: "#14061e", fg: "#ff5ad8", edge: "#38e8ff"},
  gold: {bg: "#1c1204", fg: "#ffcc3a", edge: "#ff7a2a"},
  cyan: {bg: "#04141c", fg: "#5af0ff", edge: "#ff5ad8"},
  green: {bg: "#041c0c", fg: "#7aff8a", edge: "#ffe45a"},
};

/** Pure function. The id of a casino game block that looks toward a world facing (0 n, 1 e, 2 s, 3 w). @example casinoId("slots", 0) === ID.casino_slots */
export const casinoId = (game, face) => blockId(casinoKey(game, face));

/** Command. A casino game block at local (a, y, b), its front looking toward local facing `lf`. */
export const game = (f, a, y, b, kind, lf) => f.set(a, y, b, casinoId(kind, f.face(lf)));

/** Command. A solid box of one block id. */
export const box = (f, a0, y0, b0, a1, y1, b1, key) => f.fill(a0, y0, b0, a1, y1, b1, blockId(key));

/** Command. Clears a box to air (a doorway, a void). */
export const clear = (f, a0, y0, b0, a1, y1, b1) => f.fill(a0, y0, b0, a1, y1, b1, 0);

/**
 * Command. A room's shell: floor at y0, ceiling plate at y1, four walls between (a0, b0)-(a1, b1) inclusive, the inside cleared. Walls are the outline cells.
 *
 * @param {object} f - frame
 * @param {number[]} r - [a0, b0, a1, b1] the outside of the walls
 * @param {{floor: string, wall: string, ceil: string}} m - block keys
 */
export function shell(f, [a0, b0, a1, b1], y0, y1, m) {
  box(f, a0, y0, b0, a1, y0, b1, m.floor);
  box(f, a0, y1, b0, a1, y1, b1, m.ceil);
  for (let y = y0 + 1; y < y1; y++) box(f, a0, y, b0, a1, y, b1, m.wall);
  clear(f, a0 + 1, y0 + 1, b0 + 1, a1 - 1, y1 - 1, b1 - 1);
}

/**
 * Command. A floor pattern: `rows` is a list of block keys that alternate along a (a stripe) or, with `checker`, in both directions.
 *
 * @example // pattern(f, [0, 0, 7, 7], 0, ["tile_white", "marble_dark"], true): a chequerboard on the floor row
 */
export function pattern(f, [a0, b0, a1, b1], y, keys, checker = false, size = 1) {
  for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
    const i = checker ? Math.floor(a / size) + Math.floor(b / size) : Math.floor(a / size);
    f.set(a, y, b, blockId(keys[((i % keys.length) + keys.length) % keys.length]));
  }
}

/** Command. A pillar of a column block from y0 to y1 with a lit capital. */
export function pillar(f, a, b, y0, y1, key = "pillar_sandstone_brick") {
  f.fill(a, y0, b, a, y1, b, blockId(key));
}

/**
 * Command. A chandelier hung from a ceiling plate at y: a chain, a ring of pendant lamps and a crown of lumen blocks. Hangs `drop` blocks below the plate.
 */
export function chandelier(f, a, y, b, drop = 3) {
  f.fill(a, y - drop, b, a, y - 1, b, blockId("fence"));
  put(f, a, y - drop - 1, b, "lamp_pendant_brass");
  for (const [da, db] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) { f.set(a + da, y - 1, b + db, blockId("lantern_brass_chained")); }
  for (const [da, db] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) f.set(a + da, y - drop, b + db, blockId("lumen"));
}

/** Command. A palm: a trunk of palm logs and a crown of palm leaves. Height h trunk blocks. */
export function palm(f, a, y, b, h = 5) {
  f.fill(a, y, b, a, y + h - 1, b, blockId("palm_log"));
  const leaf = blockId("palm_leaves");
  for (const [da, db] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { f.set(a + da, y + h, b + db, leaf); f.set(a + 2 * da, y + h - 1, b + 2 * db, leaf); }
  f.set(a, y + h, b, leaf); f.set(a, y + h + 1, b, leaf);
}

/**
 * Command. A neon sign: a screen text plane (it cycles its lines, with a flicker between them) at local (a, y, b) facing local facing `lf`, w by h blocks.
 *
 * @param {string[]} texts - the lines it cycles
 * @param {string} colour - a key of NEON
 */
export function neon(f, a, y, b, lf, w, h, texts, colour = "pink") {
  f.prop("textplane", a, y, b, {texts, rot: f.face(lf), w, h, style: "screen", colors: NEON[colour]});
}

/** Command. A lamp post: a fence mast and a lantern on top (the same as the city's), h blocks tall. */
export function lamp(f, a, y, b, h = 5) {
  f.fill(a, y, b, a, y + h - 1, b, blockId("fence"));
  f.set(a, y + h, b, blockId("lantern"));
}

/** Pure function. A hash in 0..n-1 of local cell and a salt, for scatter that must not depend on the column. @example scatter(3, 4, 5, 10) === scatter(3, 4, 5, 10) // true */
export const scatter = (a, b, salt, n) => Math.abs(Math.imul(a * 73856093 ^ b * 19349663 ^ salt * 83492791, 2654435761) >>> 7) % n;
