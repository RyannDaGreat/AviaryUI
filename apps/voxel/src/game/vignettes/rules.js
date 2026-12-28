/**
 * How rare the small details are: data only. The engine that reads it is rarity.js; the test is tests/details.mjs. Owner (msg 211): "sprinkle it
 * around. We don't want to overwhelm the user. If you have too much of something, it stops being cute."
 *
 * A "detail" is a vignette, a secret or one stop of a story thread. A world places them on a lattice of cells; each cell may hold an ANCHOR (a
 * hashed point). An anchor becomes a detail only if it passes all of these rules, and the rules read only hashes of the seed and the cell
 * (never other plans), so every worker and the main thread reach the same answer in any order.
 *
 *   chance    share of lattice cells that hold an anchor at all.
 *   spacing   blocks. `any`: no two anchors closer than this (the one with the lower hash priority gives way). `vignette` / `secret`: no two
 *             details of the SAME TYPE closer than this. A type may carry its own `spacing` in its definition to override its class.
 *   region    `size` blocks on a side (a multiple of `cell`); at most `max` anchors per region.
 *   slack     a site is searched at most this far from its anchor, so two sites are at least spacing - 2 * slack apart (see `guaranteed`).
 *   silence   blocks of quiet kept around each kind of big structure (beyond its own rectangle): no detail inside.
 *
 * Numbers are blocks. A walker covers about 5 blocks a second, so 130 blocks is half a minute and 700 blocks is two to three minutes.
 */

/** Home world (the surface of the planet). */
export const HOME = {
  salt: 7900,
  cell: 128,
  chance: 0.8,
  inset: 20,
  slack: 24,
  secretShare: 0.4,
  spacing: {any: 120, vignette: 260, secret: 450},
  region: {size: 1024, max: 9},
  tries: 4,
};

/** Story threads: the least distance between two threads of one kind, in story cells (512 blocks). A thread needs particular ground (hill, shore, woods), so a larger distance would leave most cells without any thread. */
export const STORY = {cells: 1.25};

/** The room (blocks beyond its rectangle) a story stop or a wizard's home keeps from any vignette or secret. */
export const KEEP = 40;

/**
 * Silence around landmarks and big settlements, blocks beyond the structure's rectangle: no detail inside. A kind that is not listed keeps only to
 * its own rectangle (villages, towers, ruins, wonders, vaults and the rest are already clear by the BLOCKERS list in plan.js; wonders and vaults are
 * too many, 16 and 11 per km2 in the sample world, for a margin to leave any room). A landmark is the thing you came to
 * see; a small detail beside it would be noise.
 */
export const SILENCE = {landmark: 96, landmark_mountain: 96, city: 96, town: 48, keep: 48};

/**
 * Other worlds (Moon, Ages, Low Tide, the depths) place their own details with the same engine and the same kind of rules, each with its
 * own numbers: fewer and further apart, as these places are visited for shorter times.
 */
export const WORLDS = {
  moon: {salt: 7910, cell: 192, chance: 0.012, inset: 16, slack: 0, secretShare: 0, spacing: {any: 260, vignette: 1500, secret: 1500}, region: {size: 1536, max: 3}, tries: 1},
  age: {salt: 7920, cell: 160, chance: 0.04, inset: 16, slack: 0, secretShare: 0, spacing: {any: 240, vignette: 1200, secret: 1200}, region: {size: 1280, max: 3}, tries: 1},
  lowtide: {salt: 7930, cell: 192, chance: 0.02, inset: 16, slack: 0, secretShare: 0, spacing: {any: 260, vignette: 1400, secret: 1400}, region: {size: 1536, max: 3}, tries: 1},
  deep: {salt: 7940, cell: 128, chance: 0.04, inset: 12, slack: 0, secretShare: 0, spacing: {any: 200, vignette: 900, secret: 900}, region: {size: 1024, max: 3}, tries: 1},
};

/** Pure function. The least distance between two sites of one class that the rules guarantee. @example guaranteed(HOME, "any") // 82 */
export const guaranteed = (rules, which) => rules.spacing[which] - 2 * rules.slack;
