/**
 * Festive towns: some towns string fairy lights between their lamp posts and across their streets, wind a garland round the plaza roof,
 * raise a lit tree in the plaza and hang wreaths on the gates. A string is a `garland` prop (finds/garland.js): a cord on a catenary between two
 * hooks on lamp posts or pavilion pillars, with bulbs, pennants or paper lanterns hanging from it. The bulbs of the tree are teardrop blocks that
 * give block light.
 *
 * Palette discipline: a town uses one palette of lights, chosen by its biome (`paletteOf`), never a mix of palettes.
 * Tidy strings (era ERA_FESTIVE_TIDY, agents/reports/lanternfix295.md): a town also uses ONE kind of hanging (bulbs or paper lanterns, never bunting), and
 * its only strings run straight across a street from one lamp post to the post opposite, at every pair of lamp posts, all at the same hook height, each with
 * one hanging in the middle. The posts of a pair are mid-block, so no string meets another, and the cord crosses only the street (the eaves of the houses
 * reach over the kerb, so a string along a kerb would cut into them). Older worlds keep the strings that run every way and cross in an X.
 * `festiveParts` returns parts for planTown (structures/town.js); they draw last, so a bulb only takes a cell that is still air.
 */
import {ID} from "../../blocks.js";
import {BIOME} from "../../biomes.js";
import {hash3} from "../../noise.js";
import {makeFrame} from "../kit.js";
import {atLeast, ERA_FESTIVE_TIDY} from "../../world/era.js";

/** Share of the towns (percent) that are decorated. */
const FESTIVE_PERCENT = 45;
/** Salts of the hashes. */
const SALT_FESTIVE = 9201, SALT_TREE = 9202, SALT_WREATH = 9203, SALT_STYLE = 9204;
/** Bulb blocks by colour name (blocks.js). */
const BULB = {warm: ID.fairy_warm, red: ID.fairy_red, green: ID.fairy_green, blue: ID.fairy_blue, white: ID.fairy_warm};
/** The light palettes, in the order a string cycles through them. */
export const PALETTES = {warm: ["warm", "red"], multi: ["red", "warm", "green", "blue"], frost: ["blue", "white", "blue", "warm"]};
/** Biomes of cold lands (white and ice-blue lights) and of dry or hot lands (only warm lights); every other town gets the multicolour set. */
const COLD = new Set([BIOME.FROST, BIOME.NEEDLE, BIOME.TAIGA, BIOME.PEAKS]), HOT = new Set([BIOME.MESA, BIOME.DUNES, BIOME.SAVANNA, BIOME.OASIS, BIOME.BOG, BIOME.HOLLOW]);
/**
 * Festive lamp posts are two blocks taller than the plain ones (the strings must clear a walker's head even where they sag): the fence goes up
 * to this many blocks above the paving, the lantern sits on top, and the hook is on the post (heights above the paving block, which is L).
 * A pavilion pillar's hook is near its top.
 */
const POST_TOP = 5, POST_HOOK = 5.5, PILLAR_HOOK = 5.4;
/** The hangings of a string by style, in percent of the strings (the rest are paper lanterns): bulbs, then bunting. */
const BULB_PERCENT = 55, PENNANT_PERCENT = 25;
/**
 * Tidy strings: the share (percent) of festive towns that hang bulbs (the rest hang paper lanterns), and the blocks between hangings by style. A string across a
 * street is about 1.6 blocks of cord (the posts are 2 apart, the hook arms take 0.2 at each end), so a spacing above that gives exactly one hanging, in the middle.
 */
const TIDY_BULB_PERCENT = 60;
export const TIDY_SPACING = {bulbs: 2, paper: 3.5};
/** Colours of the lights and bunting by name (the fairy light blocks match them). */
export const GLOW_HEX = {warm: "#ffd78a", red: "#ff6a5a", green: "#6aff8a", blue: "#7aa0ff", white: "#fff4e0"};
/** The lit tree of the plaza: local (u, v) of its trunk, trunk height, and the height of the star above the paving. */
const TREE_AT = [-4, -2], TREE_TRUNK = 4, TREE_STAR = 6;

/**
 * Pure function. The palette name of a town by its biome.
 *
 * @example paletteOf(4) // "frost" (BIOME.FROST)
 * @example paletteOf(5) // "warm" (BIOME.MESA)
 * @example paletteOf(1) // "multi" (BIOME.FLATS)
 */
export const paletteOf = biome => COLD.has(biome) ? "frost" : HOT.has(biome) ? "warm" : "multi";

/**
 * Query. What a town's decoration is, or null for a plain town.
 *
 * @param {object} gen - terrain generator (seed, profile)
 * @param {number} cx @param {number} cz - the town's middle
 * @returns {null|{palette: string, tree: boolean, wreaths: boolean, tidy: boolean, style: string|null}} `style`: the one kind of hanging of a tidy town (null in an older world, whose strings mix kinds)
 */
export function festiveOf(gen, cx, cz) {
  if (hash3(gen.seed, cx, cz, SALT_FESTIVE) % 100 >= FESTIVE_PERCENT) return null;
  const tidy = atLeast(gen, ERA_FESTIVE_TIDY);
  return {palette: paletteOf(gen.profile(cx, cz).biome), tree: hash3(gen.seed, cx, cz, SALT_TREE) % 4 !== 0, wreaths: hash3(gen.seed, cx, cz, SALT_WREATH) % 2 === 0, tidy, style: tidy ? tidyStyleOf(hash3(gen.seed, cx, cz, SALT_STYLE)) : null};
}

/**
 * Pure function. The style of a string by a hash number (percent buckets): bulbs, pennants (bunting) or paper lanterns.
 *
 * @example styleOf(10) // "bulbs"
 * @example styleOf(70) // "pennants"
 * @example styleOf(95) // "paper"
 */
export const styleOf = h => { const k = ((h % 100) + 100) % 100; return k < BULB_PERCENT ? "bulbs" : k < BULB_PERCENT + PENNANT_PERCENT ? "pennants" : "paper"; };

/**
 * Pure function. The one kind of hanging of a tidy town by a hash number: bulbs or paper lanterns (percent buckets).
 *
 * @example tidyStyleOf(10) // "bulbs"
 * @example tidyStyleOf(80) // "paper"
 */
export const tidyStyleOf = h => (((h % 100) + 100) % 100 < TIDY_BULB_PERCENT ? "bulbs" : "paper");

/**
 * Pure function. The hex colours a string cycles through, from a palette name.
 *
 * @example colourList("frost") // ["#7aa0ff", "#fff4e0", "#7aa0ff", "#ffd78a"]
 */
export const colourList = palette => PALETTES[palette].map(n => GLOW_HEX[n]);

/**
 * Command. Hangs a string between two hook points: emits the `garland` prop from the column that holds the middle. The posts hold the hooks, so
 * nothing is drawn here but the prop.
 *
 * @param {object} b - column builder
 * @param {number[]} a @param {number[]} z - hook points [x, y, z] in world coordinates (the middle of a post, at the hook's height)
 * @param {string} palette - key of PALETTES
 * @param {number} seed - picks the style and the twinkle phase
 * @param {string|null} [tidyStyle] - the town's one kind of hanging (tidy towns): the string hangs that, with the tidy spacing
 */
function drawStrand(b, a, z, palette, seed, tidyStyle = null) {
  const mx = (a[0] + z[0]) / 2, mz = (a[2] + z[2]) / 2, cx = Math.floor(mx), cz = Math.floor(mz);
  if (!b.inside(cx, cz)) return;
  const spec = {a, b: z, style: tidyStyle ?? styleOf(hash3(seed, cx, cz, SALT_STYLE)), colours: colourList(palette), phase: seed % 1000};
  if (tidyStyle) spec.spacing = TIDY_SPACING[tidyStyle];
  b.prop("garland", cx, Math.floor((a[1] + z[1]) / 2), cz, spec);
}

/**
 * Query. The strings along the streets: between lamp posts that stand on the same kerb, one block apart, and across each street from a post
 * to the post a block further on the other kerb (so the strings cross in an X over the street).
 *
 * @param {number} cx @param {number} cz - town middle
 * @param {number} L - paving height
 * @param {number} reach - streets end this far from the middle
 * @param {{STREET_GAP: number, BLOCK_HALF: number, STREET_HALF: number, isStreet: Function, isLampSpot: Function, lineDistance: Function}} geo - the town layout's own geometry (passed in: town.js imports this file)
 * @returns {Array<{from: number[], to: number[]}>} hook points [x, y, z] of the two posts
 */
export function streetStrands(cx, cz, L, reach, geo) {
  const {STREET_GAP, STREET_HALF, isStreet, isLampSpot, lineDistance} = geo, out = [], y = L + POST_HOOK;
  const streetLine = t => Math.round((t - STREET_GAP / 2) / STREET_GAP) * STREET_GAP + STREET_GAP / 2;
  const hook = (dx, dz) => [cx + dx + 0.5, y, cz + dz + 0.5];
  const lamp = (dx, dz) => isStreet(dx, dz, reach) && isLampSpot(dx, dz);
  for (let dx = -reach; dx <= reach; dx++) for (let dz = -reach; dz <= reach; dz++) {
    if (!lamp(dx, dz)) continue;
    // a lamp on the kerb of a street that runs along x (its z is one off the street line) links to the next lamp along x; likewise along z
    const alongX = lineDistance(dz) === STREET_HALF, [nx, nz] = alongX ? [dx + STREET_GAP, dz] : [dx, dz + STREET_GAP];
    if (lamp(nx, nz)) out.push({from: hook(dx, dz), to: hook(nx, nz)});
    // across: to the lamp on the far kerb, one gap along the street
    const across = alongX ? dz : dx, far = 2 * streetLine(across) - across, [fx, fz] = alongX ? [dx + STREET_GAP, far] : [far, dz + STREET_GAP];
    if (lamp(fx, fz)) out.push({from: hook(dx, dz), to: hook(fx, fz)});
  }
  return out;
}

/**
 * Query. The strings of a tidy town: at every pair of lamp posts (one on each kerb of a street, mid-block), one string straight across the street between
 * them. All hooks are at the same height. A pair is as far apart as the street is wide, so the cord crosses only the street cells.
 *
 * @param {number} cx @param {number} cz - town middle
 * @param {number} L - paving height
 * @param {number} reach - streets end this far from the middle
 * @param {object} geo - the town layout's own geometry (see streetStrands)
 * @returns {Array<{from: number[], to: number[]}>} hook points [x, y, z] of the two posts
 */
export function tidyStrands(cx, cz, L, reach, geo) {
  const {STREET_GAP, STREET_HALF, isStreet, isLampSpot, lineDistance} = geo, out = [], y = L + POST_HOOK;
  const streetLine = t => Math.round((t - STREET_GAP / 2) / STREET_GAP) * STREET_GAP + STREET_GAP / 2;
  const hook = (dx, dz) => [cx + dx + 0.5, y, cz + dz + 0.5];
  const lamp = (dx, dz) => isStreet(dx, dz, reach) && isLampSpot(dx, dz);
  const width = 2 * STREET_HALF;
  for (let dx = -reach; dx <= reach; dx++) for (let dz = -reach; dz <= reach; dz++) {
    if (!lamp(dx, dz)) continue;
    const alongX = lineDistance(dz) === STREET_HALF, [fx, fz] = alongX ? [dx, dz + width] : [dx + width, dz];
    // the first post of a pair is the one on the lower kerb (the street line is above it), the other lies one street width further
    if ((alongX ? dz < streetLine(dz) : dx < streetLine(dx)) && lamp(fx, fz)) out.push({from: hook(dx, dz), to: hook(fx, fz)});
  }
  return out;
}

/** Command. Raises a lamp post of the street (fence up to POST_TOP, lantern on top) where the cell is inside the column. */
function raiseLamp(b, x, z, L) {
  if (!b.inside(x, z)) return;
  b.fill(x, L + 4, z, x, L + POST_TOP, z, ID.fence);
  b.set(x, L + POST_TOP + 1, z, ID.lantern);
}

/**
 * Command. The plaza's decoration in a frame centred on the plaza: strings between the four corner lamps (raised) and from them to the pillars,
 * a loop round the pavilion, and the lit tree.
 */
function drawPlazaLights(b, f, L, fest, seed) {
  const colours = PALETTES[fest.palette], corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]], style = fest.tidy ? fest.style : null;
  const hookAt = (u, v, h) => [f.wx(u, v) + 0.5, L + h, f.wz(u, v) + 0.5];
  corners.forEach(([su, sv]) => raiseLamp(b, f.wx(su * 5, sv * 5), f.wz(su * 5, sv * 5), L));
  corners.forEach(([su, sv], i) => {
    const [nu, nv] = corners[(i + 1) % 4];
    if (!fest.tidy) { // the old plaza: lamp to lamp across it and lamp to pillar (slanting strings that cross the street strings)
      drawStrand(b, hookAt(su * 5, sv * 5, POST_HOOK), hookAt(nu * 5, nv * 5, POST_HOOK), fest.palette, seed + i);
      drawStrand(b, hookAt(su * 5, sv * 5, POST_HOOK), hookAt(su * 2, sv * 2, PILLAR_HOOK), fest.palette, seed + 10 + i);
    }
    drawStrand(b, hookAt(su * 2, sv * 2, PILLAR_HOOK), hookAt(nu * 2, nv * 2, PILLAR_HOOK), fest.palette, seed + 20 + i, style); // round the pavilion
  });
  if (!fest.tree) return;
  const [tu, tv] = TREE_AT;
  for (let y = 1; y <= TREE_TRUNK; y++) f.set(tu, L + y, tv, ID.pine_log);
  const cone = [[2, 1], [3, 1], [4, 1], [5, 0]];
  for (const [y, r] of cone) for (let du = -r; du <= r; du++) for (let dv = -r; dv <= r; dv++) {
    if (du === 0 && dv === 0 && y <= TREE_TRUNK) continue;
    const corner = Math.abs(du) === r && Math.abs(dv) === r && r > 0, bulb = corner || (r === 1 && (du + dv + y) % 3 === 0);
    if (f.get(tu + du, L + y, tv + dv) === 0) f.set(tu + du, L + y, tv + dv, bulb ? BULB[colours[(du + dv + y + 8) % colours.length]] : ID.pine_leaves);
  }
  f.set(tu, L + TREE_STAR, tv, ID.fairy_warm);
}

/** Command. Wreaths on a gate: three leaf blocks on the lintel with a red berry in front and behind. */
function drawWreaths(f, L) {
  for (const u of [-2, 0, 2]) {
    f.set(u, L + 6, 0, ID.pine_leaves);
    f.set(u, L + 6, -1, ID.fairy_red); f.set(u, L + 6, 1, ID.fairy_red);
  }
}

/**
 * Query. The parts a festive town adds to its plan (empty for a plain town).
 *
 * @param {{cx: number, cz: number, L: number, K: number (unused: kept for the call), reach: number, gates: Array<{x: number, z: number, dx: number, dz: number}>, fest: object|null, seed: number, geo: object}} town (geo: see streetStrands)
 * @returns {Array<{rect: number[], draw: (b: object) => void}>}
 */
export function festiveParts({cx, cz, L, K, reach, gates, fest, seed, geo}) {
  if (!fest) return [];
  const strands = fest.tidy ? tidyStrands(cx, cz, L, reach, geo) : streetStrands(cx, cz, L, reach, geo), style = fest.tidy ? fest.style : null;
  const parts = strands.map((s, i) => ({rect: [Math.floor(Math.min(s.from[0], s.to[0])) - 1, Math.floor(Math.min(s.from[2], s.to[2])) - 1, Math.floor(Math.max(s.from[0], s.to[0])) + 1, Math.floor(Math.max(s.from[2], s.to[2])) + 1], draw: b => drawStrand(b, s.from, s.to, fest.palette, seed + i, style)}));
  // every post that holds a string is raised (once: a post is in many strings); a tidy town raises every lamp post of its streets, so the heights agree
  const posts = new Map();
  for (const s of strands) for (const h of [s.from, s.to]) posts.set(`${Math.floor(h[0])},${Math.floor(h[2])}`, [Math.floor(h[0]), Math.floor(h[2])]);
  if (fest.tidy) for (let dx = -reach; dx <= reach; dx++) for (let dz = -reach; dz <= reach; dz++) if (geo.isStreet(dx, dz, reach) && geo.isLampSpot(dx, dz)) posts.set(`${cx + dx},${cz + dz}`, [cx + dx, cz + dz]);
  for (const [x, z] of posts.values()) parts.push({rect: [x, z, x, z], draw: b => raiseLamp(b, x, z, L)});
  parts.push({rect: [cx - 8, cz - 8, cx + 8, cz + 8], draw: b => drawPlazaLights(b, makeFrame(b, cx, cz, 0), L, fest, seed)});
  if (fest.wreaths) for (const g of gates) parts.push({rect: [g.x - 4, g.z - 4, g.x + 4, g.z + 4], draw: b => drawWreaths(makeFrame(b, g.x, g.z, g.dx !== 0 ? 1 : 0), L)});
  return parts;
}
