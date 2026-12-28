/**
 * The wreck of the Flooded Caves (drowned.js): an old wooden ship lying on its side on the floor of the Shipwreck Cavern, as a pure function of a cell's place in the ship's own
 * frame (`shipCell`), so every window of the world draws the same hull (decorate.js slab independence).
 *
 * Frame: `s` along the keel (stern at -HALF_LENGTH, bow at +HALF_LENGTH), `t` across (positive is the side the ship heels to), `h` up from the keel. The hull is a shell of planks
 * one block thick on ribs, with a breach in the side and a hole in the deck; a stern cabin keeps its air (the hatch in its floor lets you surface into it); the main mast stands
 * broken, a fore mast stump beside it; a lantern hangs from the mast. Cargo sits in the hold, and the captain's chest is in the cabin.
 *
 * Keys, not ids, come back (the caller turns a key into a block id and the waterlogged twin where it stands in water): see SHIP_KEYS.
 */
import {hash3, rand01} from "../../noise.js";

/** Half the ship's length, the half beam at the widest, the depth of the hull to the deck (blocks). */
export const HALF_LENGTH = 18, BEAM = 5, DEPTH = 6;
/** The ship's heel (roll round the keel) and trim (pitch, bow up), radians. */
export const HEEL = 0.3, TRIM = 0.1;
/** The stern cabin: from the stern to this share of the length, its height over the deck, and the hatch's half size in its floor. */
const CABIN_LENGTH = 9, CABIN_HEIGHT = 3, HATCH = 1;
/** Breach in the heeled side: the stretch of the keel it spans [from, to], and the deck hole's stretch. */
const BREACH = [-4, 5], DECK_HOLE = [-7.5, -2];
/** Masts: [position along the keel, height over the deck]. The first is the main mast (its top is broken), the second a stump. */
const MASTS = [[3, 10], [11, 4]];
/** Chance per hull cell that a plank is missing (rot), per hold cell that it holds cargo. */
const ROT = 0.05, CARGO = 0.035;
/** The salt of the ship's rolls. */
const SALT = 9741;

/** Pure function. The ship-frame position of a world offset from the ship's origin, for a ship whose keel runs along the world direction (ex, ez) and across along (fx, fz). @example toShipFrame(1, 0, 0, 1, 0, 0, 1).s // 1 (no heel and trim give back the offset) */
export function toShipFrame(dx, dy, dz, ex, ez, fx, fz, heel = HEEL, trim = TRIM) {
  const s0 = dx * ex + dz * ez, t0 = dx * fx + dz * fz;
  const t1 = t0 * Math.cos(heel) - dy * Math.sin(heel), h1 = t0 * Math.sin(heel) + dy * Math.cos(heel);
  return {s: s0 * Math.cos(trim) + h1 * Math.sin(trim), t: t1, h: -s0 * Math.sin(trim) + h1 * Math.cos(trim)};
}

/**
 * Pure function. Half the hull's width at a place along the keel: a full stern, a pointed bow, 0 beyond the ends.
 *
 * @example halfBeam(0) // 5
 * @example halfBeam(HALF_LENGTH) // 0
 * @example halfBeam(14) < halfBeam(-14) // true (the bow is finer than the stern)
 */
export function halfBeam(s) {
  const u = s / HALF_LENGTH;
  if (Math.abs(u) >= 1) return 0;
  return BEAM * (u >= 0 ? Math.pow(1 - u * u, 0.75) : Math.pow(1 - Math.pow(-u, 3), 0.55));
}

/**
 * Pure function. Half the hull's width at height `h` over the keel: narrow at the keel, full at the deck.
 *
 * @example hullWidth(5, 0) // 2.25
 * @example hullWidth(5, DEPTH) // 5
 */
export const hullWidth = (beam, h) => beam * (0.45 + 0.55 * Math.pow(Math.min(1, Math.max(0, h) / DEPTH), 0.6));

/**
 * Pure function. What the ship has at a cell of its frame: a key from SHIP_KEYS, "air" (a cabin cell that keeps its air), or null (open water).
 *
 * @param {number} s @param {number} t @param {number} h - the cell's centre in the ship frame @param {number} seed
 * @param {string} axis - "x" or "z": the world axis the keel runs along (logs lie that way)
 * @returns {string|null}
 * @example shipCell(0, 0, 0.2, 1, "x") // "keel"
 * @example shipCell(0, 0, 3, 1, "x") // null (open hold)
 * @example shipCell(-13, 0, DEPTH + 1.5, 1, "x") // "air" (inside the cabin)
 */
export function shipCell(s, t, h, seed, axis) {
  if (Math.abs(s) > HALF_LENGTH || h < -0.5 || h > DEPTH + CABIN_HEIGHT + 2 + MASTS[0][1]) return null;
  const hb = halfBeam(s), at = Math.abs(t), roll = rand01(hash3(seed + SALT, Math.round(s), Math.round(h * 2), Math.round(t)));
  const mast = mastCell(s, t, h, roll);
  if (mast) return mast;
  if (hb < 0.8) return h < DEPTH + 1 && at < 0.8 && s > 0 ? "plank_old" : null; // the stem at the bow
  const w = hullWidth(hb, h), cabin = s <= -HALF_LENGTH + CABIN_LENGTH;
  if (h < DEPTH + 0.5) {
    if (h < 1 && at < 0.6) return "keel";
    if (h < 1 && at <= w) return roll < ROT ? null : "plank_old";
    const side = at > w - 1.1 && at <= w, breached = t > 0 && s >= BREACH[0] && s <= BREACH[1] && h > 1.5 || (h > DEPTH - 2 && roll > 0.8);
    if (side) return breached || roll < ROT ? ribCell(s, at, w, h, axis) : (roll < 0.35 ? "plank_dark" : "plank_old");
    if (h >= DEPTH - 0.5 && at < w - 1.1) return deckCell(s, t, cabin, roll);
    if (h >= 1 && h < 2 && at < w - 1.5 && !cabin && roll < CARGO) return roll < CARGO / 2 ? "barrel" : "crate";
    if (h >= 1 && h < 2 && Math.round(s) === 7 && Math.round(t) === -2) return "chest";
    return null;
  }
  return cabin ? cabinCell(s, t, h, w, roll) : railCell(s, at, h, w, roll);
}

/** Pure function. A rib where the side planks are gone: a log across every fourth cell of the keel, nothing between. @example ribCell(4, 3, 3.4, 3, "x") // "rib" */
const ribCell = (s, at, w, h, axis) => Math.round(s) % 4 === 0 && at > w - 1.1 ? "rib" : null;

/** Pure function. The deck: planks, with the hole and the cabin's hatch left open. @example deckCell(0, 0, false, 0.9) // "plank_dark" */
function deckCell(s, t, cabin, roll) {
  if (s >= DECK_HOLE[0] && s <= DECK_HOLE[1] && Math.abs(t) < 3) return null;
  if (cabin && Math.abs(s + HALF_LENGTH - 4.5) <= HATCH && Math.abs(t) <= HATCH) return null; // the hatch under the cabin
  return roll < ROT * 2 ? null : roll < 0.4 ? "plank_dark" : "plank_old";
}

/** Pure function. The cabin over the stern deck: walls, a roof, windows, and air inside. The lantern and the captain's chest stand on the deck. @example cabinCell(-13, 0, DEPTH + 1.5, 5, 0.5) // "air" */
function cabinCell(s, t, h, w, roll) {
  const up = h - DEPTH, wall = w - 1.1, at = Math.abs(t);
  if (at > w + 0.3) return null;
  const stern = s < -HALF_LENGTH + 1.5, front = s > -HALF_LENGTH + CABIN_LENGTH - 1.5;
  if (up >= CABIN_HEIGHT + 0.5) return up < CABIN_HEIGHT + 1.5 && at <= wall + 1 ? "plank_dark" : null; // the roof
  const onWall = at > wall - 0.9 || stern || front;
  if (!onWall) return up < 1.6 && Math.round(s) === -HALF_LENGTH + 2 && Math.round(t) === 1 ? "chest" : up < 1.5 && up > 0.5 && Math.round(s) === -11 && Math.round(t) === -2 ? "lantern" : "air";
  if (up > 1.2 && up < 2.6 && Math.round(s) === -13 && !stern && !front) return "glass";
  return roll < ROT ? null : "plank_old";
}

/** Pure function. The bulwark along the deck edge: a rail post here and there, a rope between. @example railCell(0, 5, DEPTH + 1, 5, 0.1) // "rail" */
function railCell(s, at, h, w, roll) {
  return h < DEPTH + 1.6 && at > w - 0.8 && at <= w + 0.2 && roll < 0.5 ? "rail" : null;
}

/** Pure function. A mast, its broken top, a spar across it and the lantern hung from it. @example mastCell(3, 0, DEPTH + 3, 0.1) // "mast" */
function mastCell(s, t, h, roll) {
  for (const [at, height] of MASTS) {
    if (Math.abs(t) < 0.6 && Math.abs(s - at) < 0.6 && h >= DEPTH && h < DEPTH + height - (roll < 0.3 ? 1 : 0)) return height === MASTS[0][1] && h > DEPTH + height - 4.4 && h < DEPTH + height - 3.2 ? "lantern_hang" : "mast";
    if (height === MASTS[0][1] && Math.abs(s - at) < 0.6 && h >= DEPTH + 6.5 && h < DEPTH + 7.5 && t > -3.5 && t < 1) return "spar";
  }
  return null;
}

/** The keys a ship cell may be, for the block table of drowned_props.js. */
export const SHIP_KEYS = ["keel", "plank_old", "plank_dark", "rib", "barrel", "crate", "chest", "lantern", "lantern_hang", "glass", "rail", "mast", "spar", "air"];
