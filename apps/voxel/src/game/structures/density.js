/**
 * Dense and quiet country (living-world plan C1, agents/plans/alive.md). Owner, msg 183: "Our worlds are already starting to feel too
 * crowded. We need more space." Every piece of land outside the Old Lands gets a density class, settled, country or wild, from a grid of
 * DENSITY_CELL cells (about two minutes of walking across), and each natural structure kind keeps only a share of its plans there:
 * busy land next to empty land, where the empty land keeps its towers, ruins and the odd scene to walk toward. Nothing is deleted from the
 * game: every kind still stands somewhere, only less often in country and wild land. The Old Lands and the cells of the demo starts are
 * settled, so the demos keep their neighbours. A pure function of the seed, so every online peer agrees; fewer structures are drawn where land is quiet.
 */
import {hash3, rng} from "../noise.js";
import {REGIONS, radiusOf} from "../universe/regions.js";
import {VIEWS} from "../demoviews.js";

/** Land is classed in cells of this many blocks: two 256-block windows, about two minutes of walking across. */
export const DENSITY_CELL = 512;
/** Share of cells that are settled hubs. Cells next to a hub (8 neighbours) are country, the rest wild: about 13% settled, 59% country, 28% wild. */
const HUB_SHARE = 0.13;
/** Salts of the hub roll and the keep roll (unused by other generators). */
const CLASS_SALT = 9183, KEEP_SALT = 9184;
/** The Old Lands region of the atlas (universe/regions.js): settled as a whole. */
const OLD_LANDS = REGIONS.find(r => r.id === "old_lands");
const OLD_LANDS_RADIUS = radiusOf(OLD_LANDS);
/** Density cells "ix,iz" that hold a demo's fixed start (demoviews.js): settled, so a demo keeps the land it was set up in. */
const DEMO_CELLS = new Set(Object.values(VIEWS).filter(v => v.start).map(v => `${Math.floor(v.start[0] / DENSITY_CELL)},${Math.floor(v.start[2] / DENSITY_CELL)}`));

/**
 * Share of plans each family of kinds keeps per class (1 = as many as before). Owner msg 183 is the reason for every value below 1.
 * Settlements thin hardest; the framing things a quiet stretch keeps to walk toward (towers, ruins, bridges, shrines) thin least.
 */
export const DENSITY = {
  settlement: {settled: 1, country: 0.45, wild: 0.03}, // villages, towns, cities, farms, camps, the military buildings of towns
  outpost: {settled: 1, country: 0.6, wild: 0.2}, // lone towers, ruins, rope bridges, sky shrines, Vesper Keep, fishing piers
  spectacle: {settled: 1, country: 0.3, wild: 0.05}, // wonders, vaults, works, Libraries of Ages, stories, wizards, theme parks
  scene: {settled: 1, country: 0.45, wild: 0.1}, // vignettes and secrets
  roamer: {settled: 1, country: 0.85, wild: 0.7}, // wild places (wild/): they are what the quiet land holds, so they thin least
};
/** The family of each thinned kind. Kinds not listed are never thinned (roads follow towns; region shrines, landmarks, mines, rails, dungeons and the bestiary sites keep their own rules). */
export const FAMILY = {
  village: "settlement", town: "settlement", city: "settlement", farm: "settlement", camp: "settlement",
  army_camp: "settlement", police_station: "settlement", gun_shop: "settlement", checkpoint: "settlement",
  tower: "outpost", ruin: "outpost", bridge: "outpost", shrine: "outpost", keep: "outpost", pier: "outpost",
  wonder: "spectacle", vault: "spectacle", works: "spectacle", stormwork: "spectacle", library: "spectacle", story: "spectacle", wizard: "spectacle", themepark: "spectacle", funfair: "spectacle",
  vignette: "scene", secret: "scene",
  wild: "roamer",
};

/**
 * Pure function. Whether density cell (ix, iz) is a settled hub: inside the Old Lands, holding a demo start, or a seeded roll.
 * @param {number} seed @param {number} ix @param {number} iz
 * @returns {boolean}
 * @example isHub(1234, 0, 0) // true (the Old Lands)
 */
const isHub = (seed, ix, iz) => Math.hypot((ix + 0.5) * DENSITY_CELL, (iz + 0.5) * DENSITY_CELL) < OLD_LANDS_RADIUS || DEMO_CELLS.has(`${ix},${iz}`) || rng(hash3(seed, ix, iz, CLASS_SALT))() < HUB_SHARE;

/**
 * Pure function. The density class of the land at (x, z): settled in a hub cell, country next to one, wild past that. Busy land is
 * always ringed by country, so a stretch of wild land has country and a town within a cell or two.
 * @param {number} seed - world seed (gen.seed)
 * @param {number} x @param {number} z - blocks
 * @returns {"settled"|"country"|"wild"}
 * @example densityClass(1234, 0, 0) // "settled" (the Old Lands)
 * @example [0, 1, 2, 3, 4, 5].map(i => densityClass(1234, 4096 + i * 512, 4096)) // ["wild", "country", "country", "settled", "country", "country"]
 */
export function densityClass(seed, x, z) {
  if (Math.hypot(x, z) < OLD_LANDS_RADIUS) return "settled";
  const ix = Math.floor(x / DENSITY_CELL), iz = Math.floor(z / DENSITY_CELL);
  if (isHub(seed, ix, iz)) return "settled";
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (isHub(seed, ix + dx, iz + dz)) return "country";
  return "wild";
}

/**
 * Pure function. A small stable number for a kind name (salts the keep roll, so kinds sharing a grid thin independently).
 * @param {string} name
 * @returns {number}
 * @example nameSalt("town") === nameSalt("town") // true
 */
const nameSalt = name => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, KEEP_SALT);

/**
 * Pure function. Whether a natural kind keeps a plan: always for kinds without a family and in settled land, else a seeded roll (per
 * grid cell of the kind) against the family's share for the class at the middle of the plan.
 * @param {number} seed @param {string} name - kind
 * @param {number[]} rect - the plan's [x0, z0, x1, z1]
 * @param {number} ix @param {number} iz - the plan's grid cell
 * @returns {boolean}
 * @example keepsPlan(1234, "road", [9000, 9000, 9100, 9100], 30, 30) // true (roads are never thinned)
 * @example keepsPlan(1234, "town", [0, 0, 40, 40], 0, 0) // true (the Old Lands)
 */
export function keepsPlan(seed, name, rect, ix, iz) {
  const family = FAMILY[name];
  if (!family) return true;
  const share = DENSITY[family][densityClass(seed, (rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2)];
  return share >= 1 || rng(hash3(seed, ix, iz, nameSalt(name)))() < share;
}

/**
 * Pure function. A natural kind row whose plans are thinned by the land's density class (the row is unchanged for unthinned kinds).
 * The plan is made first and judged by where it landed, so a town near a class edge is judged by its own ground.
 * @param {{name: string, cell: number, plan: Function}} kind
 * @returns {{name: string, cell: number, plan: Function}}
 * @example thinned({name: "road", cell: 300, plan}).plan === plan // true (roads have no family)
 * @example thinned({name: "town", cell: 300, plan}).plan(gen, 30, 30, near, at) // the town plan, or null for most cells in wild land
 */
export function thinned(kind) {
  if (!FAMILY[kind.name]) return kind;
  return {...kind, plan: (gen, ix, iz, ...rest) => {
    const plan = kind.plan(gen, ix, iz, ...rest);
    return plan && keepsPlan(gen.seed, kind.name, plan.rect, ix, iz) ? plan : null;
  }};
}
