/**
 * Kyoto: where the people stand. The owner asked for a thousand gates and "1000 gays" in them (R265, R266, R268, R269): so a thousand ordinary gay people walk and stand among the
 * gates of the hill, in plain everyday dress, many of them in same-sex couples side by side (nothing is a parade, a festival or a costume). Most are in the gate path, the rest in the
 * streets, the temple court and the garden. A few dozen geisha, a separate small thing, stand in the tea-house streets. All are spawn points of the world generator (one cell each,
 * drawn by the part that owns the zone), so only the ones near the player ever become real people (mobs.js spawnPointsNear: SPAWN_POINT_RADIUS) and a thousand records cost no frame
 * time while the player is away. Everything here is pure.
 */
import {GATE_ROWS, GATE_U0, rowV, TERRACE_V0, TERRACE_V1, TERRACE_RISE} from "./layout.js";
import {roll} from "./palette.js";

/** The people of the district, by zone: the path of each row, the streets and plaza, the temple court and stage, the garden and grove paths. They add up to PEOPLE_TOTAL. */
export const PER_ROW = 30, IN_STREETS = 250, IN_TEMPLE = 100, IN_GARDENS = 50;
export const PEOPLE_TOTAL = GATE_ROWS * PER_ROW + IN_STREETS + IN_TEMPLE + IN_GARDENS;
/** The geisha of the tea-house streets: a few dozen, apart from the thousand. */
export const GEISHA_TOTAL = 36;
/** The share of the people who stand as a same-sex couple, two cells side by side (the rest stand or walk alone or in company by chance). */
export const COUPLE_SHARE = 0.6;
/** The share of couples who are discreet about it (their talk says they go up when the crowd thins); the rest are plain about it. People are open to different degrees (gaylife295 report). */
export const QUIET_SHARE = 0.25;

/** Pure function. All the cells of the rectangles [u0, v0, u1, v1]. @example cellsIn([[0, 0, 1, 1]]).length // 4 */
export const cellsIn = rects => rects.flatMap(([u0, v0, u1, v1]) => Array.from({length: (u1 - u0 + 1) * (v1 - v0 + 1)}, (_, i) => [u0 + i % (u1 - u0 + 1), v0 + Math.floor(i / (u1 - u0 + 1))]));

/**
 * Pure function. `n` distinct cells out of a list, chosen by a hash of the seed (the same cells every time).
 *
 * @param {number[][]} cells @param {number} n @param {number} seed
 * @returns {number[][]}
 * @example pickCells([[0, 0], [1, 0], [2, 0], [3, 0]], 2, 5).length // 2
 * @example pickCells([[0, 0], [1, 0]], 5, 1).length // 2
 */
export const pickCells = (cells, n, seed) => cells.map(c => ({c, r: roll(seed, c[0], c[1])})).sort((a, b) => a.r - b.r).slice(0, n).map(s => s.c);

/** Zones as local rectangles [u0, v0, u1, v1] of walkable cells with nothing built on them. */
const STREET_RECTS = [[-70, -3, 70, -1], [-70, 10, 70, 11], [-70, 16, 70, 17], [-62, 27, 62, 27], [-2, -26, 2, 62], [-19, -25, 19, -17]];
const TEMPLE_RECTS = [[-50, TERRACE_V0 - 11, -37, TERRACE_V0 - 1], [-35, TERRACE_V0 - 11, 50, TERRACE_V0 - 1], [30, TERRACE_V1 + 4, 51, TERRACE_V1 + 20], [TURN_STAGE_U0(), TERRACE_V1 + 9, TURN_STAGE_U0() + 12, TERRACE_V1 + 23]];
const GARDEN_RECTS = [[6, 51, 40, 53], [-54, -20, -28, -15], [4, -22, 18, -17]];
/** u where the stage deck begins (hill.js drawTerrace puts it one cell past the terrace wall). */
function TURN_STAGE_U0() { return 54; }

/**
 * Pure function. Everyone of a district: `{u, v, dy, zone, presentation, couple}` with the local cell, the standing height above the plateau ground L (a cell's top ground block + 1), the
 * zone ("row", "street", "temple", "garden" for the people; "geisha" for the geisha), `household` ("partner" or "quiet" for a couple, else null: the talk reads it), `presentation` ("feminine" or "masculine" for a person in a same-sex couple, whose partner stands in
 * the next cell with the same presentation; null for a person alone, who gets the seeded one) and `couple` (the same number for both of a couple, else null).
 * PEOPLE_TOTAL people and GEISHA_TOTAL geisha, all on distinct cells.
 *
 * @param {number} seed - the plan's seed
 * @returns {{u: number, v: number, dy: number, zone: string, presentation: string|null, couple: number|null}[]}
 *
 * @example crowdSpots(1).length // 1036
 * @example crowdSpots(1).filter(s => s.zone === "row").length // 600
 * @example new Set(crowdSpots(7).map(s => s.u + "," + s.v)).size // 1036
 * @example crowdSpots(3).filter(s => s.couple !== null).every((s, i, all) => all.filter(t => t.couple === s.couple && t.presentation === s.presentation).length === 2) // true
 */
export function crowdSpots(seed) {
  const out = [], taken = new Set(), key = (u, v) => `${u},${v}`;
  let coupleId = 0;
  /** Command (fills `out` and `taken`). Stands `n` people of a zone on the cells no other zone or overlapping rectangle holds: couples on two cells in a row, the rest alone. */
  const take = (cells, n, salt, dy, zone, coupleShare) => {
    const free = new Set(cells.filter(([u, v]) => !taken.has(key(u, v))).map(([u, v]) => key(u, v)));
    let placed = 0;
    for (const [u, v] of pickCells(cells.filter(([a, b]) => free.has(key(a, b))), cells.length, seed + salt)) {
      if (placed >= n) break;
      if (!free.has(key(u, v))) continue;
      free.delete(key(u, v)); taken.add(key(u, v));
      const pairs = n - placed >= 2 && roll(seed, u, v, salt) < coupleShare && free.has(key(u + 1, v));
      if (pairs) {
        free.delete(key(u + 1, v)); taken.add(key(u + 1, v));
        const presentation = roll(seed, v, u, salt + 1) < 0.5 ? "feminine" : "masculine", household = roll(seed, u, v, salt + 2) < QUIET_SHARE ? "quiet" : "partner";
        out.push({u, v, dy, zone, presentation, couple: coupleId, household}, {u: u + 1, v, dy, zone, presentation, couple: coupleId++, household});
        placed += 2;
      } else { out.push({u, v, dy, zone, presentation: null, couple: null, household: null}); placed++; }
    }
  };
  for (let k = 0; k < GATE_ROWS; k++) { const v = rowV(k); take(cellsIn([[GATE_U0 - 2, v - 1, -GATE_U0 + 2, v + 1]]), PER_ROW, k * 31, k + 2, "row", COUPLE_SHARE); }
  take(cellsIn(STREET_RECTS), IN_STREETS, 1, 1, "street", COUPLE_SHARE);
  take(cellsIn(TEMPLE_RECTS), IN_TEMPLE, 2, TERRACE_RISE + 1, "temple", COUPLE_SHARE);
  take(cellsIn(GARDEN_RECTS), IN_GARDENS, 3, 1, "garden", COUPLE_SHARE);
  take(cellsIn([[-70, -3, 70, -1], [-70, 10, 70, 11], [-70, 16, 70, 17]]), GEISHA_TOTAL, 4, 1, "geisha", 0); // the tea-house streets
  return out;
}
