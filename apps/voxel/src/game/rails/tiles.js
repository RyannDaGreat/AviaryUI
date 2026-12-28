/**
 * Tile art of the rail pieces: 16 x 16 cutout tiles seen from above, north at the top. Palette: dark oak sleepers, bright blue-grey steel rails (they glint: SHINE),
 * brass for the powered and station pieces, one red or amber accent per piece. `railTileRecipes()` plugs into textures/recipes.js.
 * A piece's tile is turned in quarter turns by the mesher, so the drawings below are the unturned versions:
 * straight runs north-south, curve joins north and east, tee misses north, boost points north.
 */

const SLEEPER = [96, 66, 40], SLEEPER_LIGHT = [128, 92, 58], SLEEPER_DARK = [66, 44, 28];
const IRON = [136, 150, 176], IRON_LIGHT = [226, 234, 248];
const BRASS = [206, 164, 72], BRASS_DARK = [140, 104, 40], RED = [208, 66, 52], AMBER = [255, 190, 60], GREEN = [96, 214, 120];
/**
 * The shine of the metal texels (the per-texel material system, textures/materials.js): [colour, smoothness 0..1]. A texel painted one of these colours is steel (or brass), so the sun glints
 * on it and the sky shows in it; the sleepers, lamps and arrows are matt.
 */
const SHINE = [[IRON, 0.6], [IRON_LIGHT, 0.8], [BRASS, 0.55]];

/** Pure function. Whether two [r, g, b] colours are the same. @example sameColour([1, 2, 3, 255], [1, 2, 3]) // true */
const sameColour = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** Command-returning function. A painter that paints `paint` and then the metal mask of its metal texels (SHINE). @example shiny(t => straight(t)) // a painter */
const shiny = paint => t => { paint(t); t.materialWhere((x, y, c) => { const hit = SHINE.find(([k]) => sameColour(c, k)); return hit ? [1, hit[1]] : null; }); };

/** Tile edge, and the two rails' distance from the tile edge (pixels) on a straight tile. */
const N = 16, RAIL_LEFT = 4, RAIL_RIGHT = 10;

/** Command. One tie (sleeper) across x from `x0` to `x1` at row y, two pixels thick. */
function tie(t, x0, x1, y, c = SLEEPER) {
  t.rect(x0, y, x1 - x0 + 1, 2, c); t.rect(x0, y, x1 - x0 + 1, 1, SLEEPER_LIGHT); t.rect(x0, y + 1, 1, 1, SLEEPER_DARK);
}

/** Command. A rail line two pixels wide (vertical when `vertical`), from a to b. */
function rail(t, fixed, a, b, vertical) {
  for (let i = a; i <= b; i++) for (let k = 0; k < 2; k++) {
    const x = vertical ? fixed + k : i, y = vertical ? i : fixed + k;
    t.set(x, y, k === 0 ? IRON_LIGHT : IRON);
  }
}

/** Command. The straight north-south track: ties every four rows, two rails. */
function straight(t, from = 0, to = N - 1) {
  for (let y = 1; y < N; y += 4) if (y >= from && y <= to) tie(t, 2, 13, y);
  rail(t, RAIL_LEFT, from, to, true); rail(t, RAIL_RIGHT, from, to, true);
}

/** Command. The curve joining north and east: a quarter circle round the north-east corner, radius 8 to the middle of the track. */
function curve(t) {
  const cx = N, cy = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy), ang = Math.atan2(dy, -dx); // 0 along the north edge, pi/2 down the east edge
    const onTie = d > 3.2 && d < 12.8 && ((ang / (Math.PI / 2) * 5) % 1 + 1) % 1 < 0.28;
    if (onTie) t.set(x, y, ((ang / (Math.PI / 2) * 5) % 1 + 1) % 1 < 0.1 ? SLEEPER_LIGHT : SLEEPER);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (Math.abs(d - (8 - 3)) < 1.0 || Math.abs(d - (8 + 3)) < 1.0) t.set(x, y, d < 8 ? IRON_LIGHT : IRON);
  }
}

/** Command. A little lamp (3 x 3) with a bright middle. */
function lamp(t, x, y, c) { t.rect(x, y, 3, 3, [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6]); t.set(x + 1, y + 1, c); }

/** Command. The tee, missing its north side: east-west through track with a branch to the south, and a lamp showing the throw state. */
function tee(state) {
  return t => {
    for (let x = 1; x < N; x += 4) { t.rect(x, 2, 2, 12, SLEEPER); t.rect(x, 2, 1, 12, SLEEPER_LIGHT); }
    rail(t, 4, 0, N - 1, false); // north rail of the through track
    rail(t, 10, 0, 3, false); rail(t, 10, 12, N - 1, false); // south rail, broken where the branch leaves
    rail(t, 4, 10, N - 1, true); rail(t, 10, 10, N - 1, true); // the branch
    if (state === 0) lamp(t, 6, 6, GREEN); else lamp(t, 6, 12, AMBER);
  };
}

/** Command. The crossing: two straight tracks over each other. */
function cross(t) {
  for (let y = 1; y < N; y += 4) tie(t, 2, 13, y);
  for (let x = 1; x < N; x += 4) { t.rect(x, 2, 2, 12, SLEEPER); t.rect(x, 2, 1, 12, SLEEPER_LIGHT); }
  rail(t, 4, 0, N - 1, true); rail(t, 10, 0, N - 1, true); rail(t, 4, 0, N - 1, false); rail(t, 10, 0, N - 1, false);
}

/** Command. Arrow chevrons pointing north, in colour c, over the centre strip. */
function chevrons(t, c) {
  for (const y of [3, 8, 13]) { t.set(7, y - 2, c); t.set(8, y - 2, c); t.set(6, y - 1, c); t.set(9, y - 1, c); t.set(5, y, c); t.set(10, y, c); }
}

/**
 * Query. Tile name to painter for the rail tiles.
 * @returns {Record<string, Function>}
 */
export function railTileRecipes() {
  const recipes = {
    rail_t_straight: t => straight(t),
    rail_t_curve: curve,
    rail_t_tee0: tee(0), rail_t_tee1: tee(1),
    rail_t_cross: cross,
    rail_t_boost: t => { straight(t); t.rect(6, 0, 4, N, BRASS_DARK); t.rect(7, 0, 2, N, BRASS); chevrons(t, RED); rail(t, RAIL_LEFT, 0, N - 1, true); rail(t, RAIL_RIGHT, 0, N - 1, true); },
    rail_t_brake: t => { straight(t); for (const y of [2, 7, 12]) { t.rect(5, y, 6, 2, [52, 52, 58]); t.rect(5, y, 6, 1, RED); } rail(t, RAIL_LEFT, 0, N - 1, true); rail(t, RAIL_RIGHT, 0, N - 1, true); },
    rail_t_station: t => { for (let y = 0; y < N; y += 2) { t.rect(1, y, 14, 1, BRASS); t.rect(1, y + 1, 14, 1, BRASS_DARK); } rail(t, RAIL_LEFT, 0, N - 1, true); rail(t, RAIL_RIGHT, 0, N - 1, true); t.rect(7, 6, 2, 4, RED); },
    rail_t_detect: t => { straight(t); t.rect(5, 5, 6, 6, [112, 116, 126]); t.rect(5, 5, 6, 1, [170, 174, 184]); t.rect(6, 6, 4, 4, [84, 88, 98]); },
    rail_t_detect_on: t => { straight(t); t.rect(5, 5, 6, 6, [88, 150, 96]); t.rect(5, 5, 6, 1, [170, 230, 176]); t.rect(6, 6, 4, 4, GREEN); },
  };
  return Object.fromEntries(Object.entries(recipes).map(([name, paint]) => [name, shiny(paint)]));
}

/** Names of the rail tiles that have see-through pixels (every one of them). */
export const RAIL_CUTOUT = new Set(Object.keys(railTileRecipes()));
