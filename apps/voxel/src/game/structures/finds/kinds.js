/**
 * The natural kinds of the world finds, registered in ../kinds.js: `wonder` (tells and oddities: tall silhouettes worth walking to),
 * `vault` (crypts, flooded vaults, sky ruins, mines, and inert ruins) and `works` (working places: windmill farms, watermills, workshops,
 * harbours with boats). Each lives on its own grid of cells and is planned once per cell from the seed.
 *
 * A type in a registry (wonders.js, vaults.js, works.js) is
 *   {key, name, weight, reach, biomes?, odd?, pure?, site?(gen, x, z, rnd) -> spec|null, plan(gen, spec) -> {rect, parts}}
 *   key     short id, also used by forced requests ({kind: "wonder", type: key, x, z});
 *   name    display name (map, rumours, discovery toast);
 *   weight  relative chance among the types allowed at a place;
 *   reach   half size of the plan's rectangle in blocks (at most MAX_REACH);
 *   biomes  list of BIOME ids the type may stand in, or omitted for anywhere;
 *   odd     an oddity: may be picked as one of the world's signature wonders;
 *   pure    nothing to solve and nothing owed: no loot (about one in three finds);
 *   site    optional custom ground check; the default needs dry, fairly flat land (see dryFlatSite in common.js; `range` on the type relaxes its height range). Returns the spec's extras or null;
 *   plan    draws: returns {rect, parts: [{rect, draw(b)}]} where `b` is the column builder (../kit.js). Pure function of (seed, spec).
 * A spec is {x, z, L (ground level at the middle), seed (uint32 for variation), name, signature}.
 */
import {hash3} from "../../noise.js";
import {BIOME} from "../../biomes.js";
import {blocked, boxAround, dryFlatSite, insideCell, pickWeighted, poiPart, siteRng} from "./common.js";
import {WONDERS} from "./wonders.js";
import {VAULTS} from "./vaults.js";
import {WORKS} from "./works.js";

/** The biggest half size of any plan: the cell margin keeps a plan inside its cell. */
export const MAX_REACH = 42;
/** Signature wonders per world: this many oddity types are favoured, and this many times more likely. */
const SIGNATURE_COUNT = 3, SIGNATURE_BOOST = 3;
/** Biomes where a find does not stand: the tiny sunken or raised micro regions whose shape it would flatten, and open sea. */
const AVOID = [BIOME.BAY];

/** Cell grids and chances: cell size, chance per cell, anchor tries, salt, and the finds (earlier in the list) a kind keeps clear of. A wanderer finds something about every 150 blocks. */
export const WONDER_GRID = {cell: 128, chance: 0.9, tries: 8, salt: 7600};
export const VAULT_GRID = {cell: 144, chance: 0.75, tries: 8, salt: 7610, avoid: ["wonder"]};
export const WORKS_GRID = {cell: 192, chance: 0.65, tries: 8, salt: 7620, avoid: ["wonder", "vault"]};

/**
 * Pure function. The signature oddity keys of a seed: a few odd types that this world favours (so two worlds differ in which wonders are common).
 *
 * @param {number} seed - the world's integer seed
 * @param {Array<{key: string, odd?: boolean}>} registry
 * @returns {Set<string>}
 *
 * @example signatureOf(1, [{key: "a", odd: true}, {key: "b", odd: true}, {key: "c", odd: true}, {key: "d"}]).size // 3
 */
export function signatureOf(seed, registry) {
  const odd = registry.filter(t => t.odd).map(t => t.key), out = new Set();
  for (let i = 0; out.size < Math.min(SIGNATURE_COUNT, odd.length); i++) out.add(odd[hash3(seed, i, 0, 7699) % odd.length]);
  return out;
}

/** Query (cached per generator). The signature set of a generator's seed for a registry. */
const signatures = new WeakMap();
function signatureFor(gen, registry) {
  if (!signatures.has(gen)) signatures.set(gen, new Map());
  const memo = signatures.get(gen);
  if (!memo.has(registry)) memo.set(registry, signatureOf(gen.seed, registry));
  return memo.get(registry);
}

/** Query. A display name of a find: the type's name, with the region for a signature oddity ("Fossil Giant of Tolmaist"). */
function nameOf(gen, type, x, z, signature) {
  if (!signature) return type.name;
  const region = gen.regionName(gen.regionAt(x, z).region);
  return `${type.name} of ${region.split(" ")[0]}`;
}

/**
 * Query. Builds the plan of one type at one site: the type's own parts plus a point-of-interest record for the map, and the type's entities (people and seats, see wild/camp.js) when it has any.
 *
 * @param {object} gen
 * @param {object} type - registry entry
 * @param {{x: number, z: number, L: number}} site
 * @param {string} kind - "wonder", "vault" or "works"
 * @param {boolean} signature
 */
export function makePlan(gen, type, site, kind, signature) {
  const spec = {...site, seed: hash3(gen.seed, site.x, site.z, 7650), signature, name: nameOf(gen, type, site.x, site.z, signature), type: type.key};
  const made = type.plan(gen, spec), poiType = type.poi ?? (kind === "wonder" ? "wonder" : type.key);
  return {kind, type: type.key, name: spec.name, pure: !!type.pure, rect: made.rect, centre: [site.x, site.z], radius: type.reach, spec,
    parts: [...made.parts, poiPart(site.x, site.L + 1, site.z, poiType, spec.name)], ...made.entities && {entities: made.entities}, ...type.coastal && {coastal: true}};
}

/**
 * Query. The natural plan of one cell of a registry's grid, or null.
 *
 * @param {object} gen
 * @param {number} ix @param {number} iz - cell
 * @param {Function} near - plans of earlier kinds touching a rectangle
 * @param {Array<object>} registry
 * @param {{cell: number, chance: number, tries: number, salt: number, avoid?: string[]}} grid
 * @param {string} kind
 */
function planCell(gen, ix, iz, near, registry, grid, kind) {
  const rnd = siteRng(gen.seed, ix, iz, grid.salt);
  if (rnd() >= grid.chance) return null;
  const sig = signatureFor(gen, registry), span = grid.cell - 2 * (MAX_REACH + 2);
  for (let t = 0; t < grid.tries; t++) {
    const x = ix * grid.cell + MAX_REACH + 2 + Math.floor(rnd() * (span + 1)), z = iz * grid.cell + MAX_REACH + 2 + Math.floor(rnd() * (span + 1));
    const biome = gen.profile(x, z).biome;
    if (AVOID.includes(biome)) continue;
    const allowed = registry.filter(ty => !ty.biomes || ty.biomes.includes(biome));
    if (!allowed.length) continue;
    const key = pickWeighted(allowed.map(ty => [ty.key, ty.weight * (sig.has(ty.key) ? SIGNATURE_BOOST : 1)]), rnd()), type = allowed.find(ty => ty.key === key);
    const rect = boxAround(x, z, type.reach);
    if (!insideCell(rect, ix, iz, grid.cell) || blocked(near, rect, type.reach, x, z, grid.avoid, gen.seed)) continue;
    const site = type.site ? type.site(gen, x, z, rnd) : dryFlatSite(gen, x, z, type.reach, type.range);
    if (!site) continue;
    return makePlan(gen, type, {x, z, ...site}, kind, sig.has(type.key));
  }
  return null;
}

/** The natural kinds to add to the list in ../kinds.js (after farms and camps, so they can keep clear of everything earlier). */
export const FIND_KINDS = [
  {name: "wonder", cell: WONDER_GRID.cell, plan: (gen, ix, iz, near) => planCell(gen, ix, iz, near, WONDERS, WONDER_GRID, "wonder")},
  {name: "vault", cell: VAULT_GRID.cell, plan: (gen, ix, iz, near) => planCell(gen, ix, iz, near, VAULTS, VAULT_GRID, "vault")},
  {name: "works", cell: WORKS_GRID.cell, plan: (gen, ix, iz, near) => planCell(gen, ix, iz, near, WORKS, WORKS_GRID, "works")},
];

/** Registries by request kind, for forced requests and for the rumour board. */
export const REGISTRIES = {wonder: WONDERS, vault: VAULTS, works: WORKS};

/**
 * Query. The plan of a forced request {kind: "wonder"|"vault"|"works", type, x, z}: no site checks, ground level read at the spot.
 *
 * @param {object} gen
 * @param {{kind: string, type: string, x: number, z: number}} req
 * @param {number} L - ground level at the spot
 * @throws {Error} for an unknown type
 */
export function forcedFind(gen, req, L) {
  const type = REGISTRIES[req.kind].find(t => t.key === req.type);
  if (!type) throw new Error(`unknown ${req.kind} type "${req.type}"`);
  const site = type.site?.(gen, req.x, req.z, siteRng(gen.seed, req.x, req.z, 7651)) ?? {};
  return makePlan(gen, type, {x: req.x, z: req.z, L, ...site, ...(req.spec ?? {})}, req.kind, false);
}
