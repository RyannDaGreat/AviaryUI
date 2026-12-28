/**
 * Terrain of a cube world. `ages/terrainAge.js` hands every seed "age:<cube world id>:<base seed>" here. It runs in the world workers and on the
 * main thread (no DOM, no three.js) and offers the small API the game uses for Ages (columns, surface height, biome and region lookups).
 *
 * Every chart cell is mapped to its place on the cube (cube.js `locate`) and generated from there, so the land is a function of the cube,
 * not of the chart: heights come from 3D noise at the cell's point on the cube surface, so they run on smoothly over an edge; trees,
 * plants, craters and finds are hashed from the face cell. The chart rides in each job's `extras` ({kind: "cube_chart"}); without one
 * the world's default chart is used (the arrival face centred on chart 0, 0).
 *
 * Glossary: face row = the catalog row of one face (worlds.js); plaza = the level ground round a pillar; pad = the landing pad.
 */
import {CS, NO_GROUND, colIndex, SEA} from "../constants.js";
import {ID} from "../blocks.js";
import {seedToInt, hash3, rand01, makeNoise, fbm3, smoothstep, lerp} from "../noise.js";
import {makeChart, develop, surfacePoint, faceCell, chartFromExtras, cornerDistance, neighbours} from "./cube.js";
import {cubeWorld, cubeIndex, faceBiome} from "./worlds.js";
import {pillarCell, halfWidth, PLAZA, PLAZA_BLEND, WALL, TRIM, GLOW} from "./pillars.js";
import {padCell, PAD_HALF, PAD_CLEAR} from "./station.js";
import {pillarKey} from "./blocks.js";
import {pedestalCell, siteAnchors, SITE_FLAT, SITE_BLEND, SITES_PER_FACE, WORSHIP_OFFSETS} from "./pedestals.js";
import {siteKindAt, siteAnchorsOf, siteLook, siteReach, siteBlocks, siteHeight, siteVehicles, chartOffset, HARDWARE_KINDS} from "./moonsites.js";
import {GATE_KIND, rollsGate} from "./gatesite.js";
import {allows} from "../universe/profiles.js";
import {WORLDS} from "../vignettes/rules.js";
import {detailCell, planeOf} from "../vignettes/worlds.js";
import {WATER_TOP} from "../lod/mesh.js";
import {makeLavaTubes, writeTubeCell} from "./lavatubes.js";

/** Blocks from each canonical edge over which a face's height settings blend into its neighbour's (so an edge shows no step). */
const EDGE_BLEND = 96;
/** Octaves of the height noise. */
const OCTAVES = 5;
/** Feet of every pillar: the plaza height round it (the same at all corners, so a pillar stands level in every chart). */
export const PILLAR_FOOT = SEA + 8;
/** Extra cells read round a column for things that reach over its edge (tree crowns). */
const MARGIN = 3;
/** Soil depth under the top block. */
const SOIL = 3;
/** Half width of the First Lantern's tower (blocks): a 5 by 5 shaft of star marble. */
const TOWER_HALF = 2;
/** Least column height (blocks): room over the sea for a flight down from orbit to meet loaded ground. */
const MIN_COLUMN = 128;
/** Far view: the step (blocks) of the scan down a pillar's column for its highest block (a pillar's skin is 2 blocks thick and its glow band 3, so 3 never steps over the top), cells of a tree's crown seen from above (the 5 by 5 round crown of drawTree), and its height over the ground. */
const LOD_PILLAR_STEP = 3, LOD_CROWN_CELLS = 25, LOD_CROWN_HEIGHT = 4;
/** Salts of the hashes. */
const SALT_TREE = 401, SALT_PLANT = 402, SALT_CRATER = 403, SALT_FIND = 404, SALT_ICE = 405, SALT_PATCH = 406;
/** Chance per suitable cell of the world's unique find (worlds.js `find`), and in the floor of the great crater (where the First Lantern stands). */
const FIND_CHANCE = 0.002, GREAT_FIND_CHANCE = 0.03;
/**
 * Pedestal sites (pedestals.js): a plaza stands this far over the sea (a site in the shallows raises its plaza to it: a small island), no probe of the 13 by 13
 * land may lie more than SITE_SHALLOW under the sea, and the land may differ by SITE_RANGE in height (the steps are one block each; more and the flattening
 * would cut a cliff). Trees keep SITE_TREE_KEEP beyond the flat plaza. Folk's tunic and hat colours.
 */
const SITE_DRY = 3, SITE_SHALLOW = 4, SITE_RANGE = 5, SITE_TREE_KEEP = 3;
const FOLK_TUNICS = ["#58783a", "#8a6a3a", "#4a6a8a", "#9a5a3a"], FOLK_HATS = ["#e0c060", "#c8803a", "#d8d0b0"];
/** Blocks of clear ground kept round the places a lava tube must avoid (the pad, the great crater, Shackleton, pillar and pedestal plazas). */
const TUBE_KEEP = 40;
/** Reefs: how deep under the sea they grow (blocks), and the chances per sea-floor cell of a pearl and of coral (the coral share includes the pearl's). */
const REEF_DEPTH = 8, REEF_FIND = 0.008, REEF_CORAL = 0.08;

/** Query. Block id by key, failing loudly on a typo. */
function B(key) {
  const id = ID[key];
  if (id === undefined) throw new Error(`space: unknown block "${key}"`);
  return id;
}

/**
 * Pure function. Weights of a face and its neighbours at a face point: near an edge the neighbour shares in, 0.5 each at the edge itself.
 *
 * @param {number} u @param {number} v - canonical face point
 * @param {number} N - face size
 * @returns {Array<[number, number]>} [[which (-1 own, 0..3 edge index), weight], ...] summing to 1
 * @example edgeWeights(500, 500, 1024) // [[-1, 1]]
 * @example edgeWeights(0, 500, 1024) // [[-1, 0.5], [0, 0.5]]
 */
export function edgeWeights(u, v, N) {
  const out = [];
  let own = 1;
  [u, N - u, v, N - v].forEach((d, i) => { if (d < EDGE_BLEND) { const w = 0.5 * (1 - d / EDGE_BLEND); out.push([i, w]); own -= w; } });
  return [[-1, Math.max(0, own)], ...out].map(([i, w], _, all) => [i, w / all.reduce((s, x) => s + Math.max(0, x[1]), 0)]);
}

/** A crater's rim and ejecta: how much its height varies round the rim (share of the rim height; the lobes are the ejecta rays), the number of lobes, and the size of the central peak (share of r) with how wide it is (share of r). */
const RIM_RAGGED = 0.45, RIM_LOBES = 5, PEAK_HEIGHT = 0.07, PEAK_WIDTH = 0.2;
/** Craters at least this wide (radius, blocks) have a central peak: small bowls are plain. */
const PEAK_FROM_R = 24;

/**
 * Pure function. Height offset of a round crater at distance d from its middle, radius r: a parabolic bowl (a central peak in the big ones), a raised rim
 * whose height varies round the circle, and an ejecta blanket falling away to 1.3 r. Whole-block heights give round terraces.
 *
 * @param {number} d - distance from the middle (blocks, Euclidean)
 * @param {number} r - rim radius (blocks)
 * @param {number} [rim] - rim height factor 0.55..1.45 at this bearing (see `rimFactor`); 1 is the mean rim
 * @returns {number} height offset in blocks (negative in the bowl)
 * @example craterDepth(0, 20) // -7
 * @example craterDepth(40, 20) // 0
 * @example craterDepth(20, 20) // 2 (the rim)
 * @example craterDepth(20, 20, 1.4) // 3 (a higher rim lobe)
 * @example craterDepth(0, 40) // -11 (a 14 deep bowl less the central peak)
 */
export function craterDepth(d, r, rim = 1) {
  if (d < r) {
    const peak = r >= PEAK_FROM_R ? r * PEAK_HEIGHT * Math.max(0, 1 - d / (r * PEAK_WIDTH)) ** 2 : 0;
    return -Math.round(r * 0.35 * (1 - (d / r) ** 2) - peak);
  }
  if (d < r * 1.3) return Math.round(r * 0.12 * rim * (1 - (d - r) / (r * 0.3)));
  return 0;
}

/**
 * Pure function. The rim height factor at a bearing round a crater: lobes of ejecta, so no two bearings have the same rim and no crater is a clean ring.
 *
 * @param {number} angle - bearing from the middle (radians)
 * @param {number} phase - per crater, 0..2*PI
 * @returns {number} 1 - RIM_RAGGED .. 1 + RIM_RAGGED
 * @example rimFactor(0, 0) // 1
 * @example rimFactor(Math.PI / 10, 0) // 1.45 (a lobe)
 */
export function rimFactor(angle, phase) {
  return 1 + RIM_RAGGED * Math.sin(RIM_LOBES * angle + phase);
}

/** Shackleton Crater: how far past its rim (share of the rim's half width) the outer slope reaches, the step (blocks) of its stepped walls, how much of the noise its floor and walls lose (0..1), and where its shadow ends (shares of the rim's half width: full inside the first, none from the second). */
const SHACK_REACH = 1.35, SHACK_STEP = 3, SHACK_CALM = 0.8, SHADE_FROM = 0.92, SHADE_TO = 1.02;
/** Shackleton's ice: the scale of its patches (1 / blocks), the noise level above which the floor is ice (the lower, the more ice), how many blocks down the ice goes. */
const ICE_SCALE = 0.09, ICE_LEVEL = 0.12, ICE_DEPTH = 3;
/** Share of permanent shadow (0..1) from which a place counts as dark for spawning. */
const SHADOW_DARK = 0.5;
/** The one moon cheese: its cell on Shackleton's face, as offsets (blocks) from the crater's middle in the face's canonical u and v (on the round floor, which is 0.45 of the rim's radius wide: this one is 100 blocks out). */
const CHEESE_AT = [70, -72];
/** The great crater's bowl reaches this many radii from its middle (terrain `craterDepth`: the rim ends at 1.3 r). */
const CRATER_REACH = 1.3;

/**
 * Pure function. Shackleton Crater's ground at a distance d (blocks) from its middle: a flat floor, stepped walls rising to a raised rim, and an outer slope.
 *
 * @param {number} d - distance from the middle (Euclidean, blocks)
 * @param {{r: number, depth: number, rim: number, floor: number}} S - the world's `shackleton` row
 * @returns {{dh: number, calm: number, shadow: number}|null} height offset from the plain, how much of the plain's noise is lost, how deep in permanent shadow (1 floor and walls, 0 from the rim out); null beyond the crater's reach
 * @example shackletonAt(0, {r: 260, depth: 34, rim: 18, floor: 0.45}) // {dh: -34, calm: 0.8, shadow: 1}
 * @example shackletonAt(260, {r: 260, depth: 34, rim: 18, floor: 0.45}).dh // 18 (the rim)
 * @example shackletonAt(400, {r: 260, depth: 34, rim: 18, floor: 0.45}) // null
 */
export function shackletonAt(d, S) {
  const flat = S.r * S.floor, reach = S.r * SHACK_REACH;
  if (d >= reach) return null;
  const wall = d > flat && d < S.r;
  const raw = d <= flat ? -S.depth : wall ? -S.depth + (S.depth + S.rim) * smoothstep(flat, S.r, d) : S.rim * (1 - smoothstep(S.r, reach, d));
  return {dh: wall ? Math.round(raw / SHACK_STEP) * SHACK_STEP : Math.round(raw), calm: wall ? SHACK_CALM * (1 - smoothstep(flat, S.r, d)) : d <= flat ? SHACK_CALM : 0, shadow: 1 - smoothstep(S.r * SHADE_FROM, S.r * SHADE_TO, d)};
}

/**
 * Query. Terrain generator for a cube world seed.
 *
 * @param {string} seedString - "age:<id>:<base seed>"
 * @param {string} id - cube world id
 * @param {string} base - base seed
 * @returns {object} terrain API (see ages/terrainAge.js), plus `cube` (the catalog row), `gravityScale`, `chart` (main-thread chart, set by the runtime) and `heightAt`
 */
export function createCubeTerrain(seedString, id, base) {
  const W = cubeWorld(id), wi = cubeIndex(id);
  if (!W) throw new Error(`space: unknown cube world ${id}`);
  const N = W.N, seed = seedToInt(`${base}:${id}`), noise = makeNoise(seed, "cube").n3;
  const defaultChart = makeChart(N, W.arrival.face);
  const faceRows = W.faces.map(f => ({...f, patchId: f.patches ? B(f.patches.block) : 0, topId: B(f.top), soilId: B(f.soil), stoneId: B(f.stone), shoreId: B(f.shore), seaId: f.sea ? B(f.sea) : 0,
    cover: f.cover.map(([k, c]) => [B(k), c]), trees: f.trees && {...f.trees, logId: B(f.trees.log), leafId: B(f.trees.leaves), fruitId: f.trees.fruit ? B(f.trees.fruit) : 0}}));
  const nbTable = [0, 1, 2, 3, 4, 5].map(neighbours);
  const P = {half: W.pillar.half, height: W.pillar.height, style: W.pillar.style, ids: [0, B(pillarKey(W.pillar.wall)), B(pillarKey(W.pillar.trim)), B(pillarKey(W.pillar.glow))]};
  const findId = B(W.find);
  const water = B("water_8"), bedrock = B("bedrock"), ice = B("ice"), coral = ["coral_pink", "coral_blue", "coral_orange"].map(B);
  const marble = B("star_marble"), lumen = B("lumen"), lantern = B("shrine_lit"), polishedSlab = B("polished_slab");
  const lunarIce = B("lunar_ice"), cheese = B("moon_cheese");
  const siteIds = {wall: B(W.pillar.wall), trim: B(W.pillar.trim), glow: B(W.pillar.glow)}, faceCharts = [0, 1, 2, 3, 4, 5].map(f => makeChart(N, f));
  /** Pedestal sites per face, found on first use (see `pedestalSites`); hardware sites (moonsites.js) and both together likewise. */
  const siteMemo = new Map(), hardwareMemo = new Map(), allMemo = new Map(), gates = allows(W.id, "structure:gate_site");

  /** Query (pure). The blended height settings at a face point. */
  function heightSettings(face, u, v) {
    let base = 0, amp = 0, scale = 0;
    for (const [i, w] of edgeWeights(u, v, N)) {
      const h = faceRows[i < 0 ? face : nbTable[face][i]].height;
      base += h.base * w; amp += h.amp * w; scale += h.scale * w;
    }
    return {base, amp, scale};
  }

  /** Query (pure). Crater height offset at a face point (faces with craters), the world's great crater and Shackleton Crater included; `calm` and `shadow` are Shackleton's (shackletonAt), 0 elsewhere. */
  function craterAt(face, u, v) {
    const S = W.shackleton, onShack = S && face === S.face;
    if (onShack) { const sh = shackletonAt(Math.hypot(u - N / 2, v - N / 2), S); if (sh) return {...sh, floor: false}; }
    const c = faceRows[face].craters;
    if (!c) return {dh: 0, floor: false, calm: 0, shadow: 0};
    const gx = Math.floor(u / c.cell), gz = Math.floor(v / c.cell);
    let dh = 0, floor = false;
    const L = W.landmark;
    if (L && face === W.arrival.face) { const du = u - N / 2 - L.du, dv = v - N / 2 - L.dv, d = Math.hypot(du, dv); dh = craterDepth(d, L.r, rimFactor(Math.atan2(dv, du), 0)); floor = d < L.r * 0.6; }
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const h = hash3(seed, (gx + dx) * 8 + face, gz + dz, SALT_CRATER);
      if (rand01(h) > c.chance) continue;
      const r = c.rMin + (c.rMax - c.rMin) * rand01(hash3(h, 1, 2, 3)) ** 2;
      const mu = (gx + dx + 0.5) * c.cell + (rand01(hash3(h, 4, 5, 6)) - 0.5) * c.cell * 0.5, mv = (gz + dz + 0.5) * c.cell + (rand01(hash3(h, 7, 8, 9)) - 0.5) * c.cell * 0.5;
      if (Math.min(mu, mv, N - mu, N - mv) < r * 1.4 + EDGE_BLEND / 4) continue; // whole craters only: none over an edge
      if (onShack && Math.hypot(mu - N / 2, mv - N / 2) < S.r * SHACK_REACH + r * 1.3) continue; // none on Shackleton's slopes
      const du = u - mu, dv = v - mv, d = Math.hypot(du, dv), k = craterDepth(d, r, rimFactor(Math.atan2(dv, du), rand01(hash3(h, 10, 11, 12)) * 2 * Math.PI));
      if (k !== 0 && Math.abs(k) > Math.abs(dh)) { dh = k; floor = d < r * 0.6; }
    }
    return {dh, floor, calm: 0, shadow: 0};
  }

  /**
   * Query (pure). Everything about the ground at a chart cell: face cell, height, materials, corner distance.
   * @returns {{face: number, u: number, v: number, rot: number, h: number, row: object, corner: object, crater: boolean, pad: number}}
   */
  function ground(chart, x, z, bare = false) {
    const s = develop(chart, x + 0.5, z + 0.5), c = faceCell(s, N), p = surfacePoint(s, N);
    const hs = heightSettings(c.face, c.u, c.v), row = faceRows[c.face];
    let n = fbm3(noise, p[0] / hs.scale, p[1] / hs.scale, p[2] / hs.scale, row.height.octaves ?? OCTAVES);
    if (row.height.islands) n = n * 1.2 - 0.1;
    const cr = craterAt(c.face, c.u, c.v);
    let h = hs.base + hs.amp * n * (1 - cr.calm); // Shackleton's floor and walls are smoother than the plain
    if (row.height.terrace) h = Math.floor(h / row.height.terrace) * row.height.terrace; // flat steps (badlands)
    h += cr.dh;
    const site = bare ? null : siteNear(c.face, c.u, c.v), siteD = site ? Math.max(Math.abs(c.u - site.u - 0.5), Math.abs(c.v - site.v - 0.5)) : Infinity;
    const flat = site?.flat ?? SITE_FLAT, blend = site?.blend ?? SITE_BLEND; // a hardware site (moonsites.js) carries its own radii
    if (site) h = lerp(site.h, h, smoothstep(flat, flat + blend, siteD)); // a pedestal's plaza, a hardware site's apron: level
    if (site?.kind && siteD <= flat) h += siteHeight(site, Math.floor(c.u) - site.u, Math.floor(c.v) - site.v); // a scorch dent, drifted dust
    const corner = cornerDistance(c.face, c.u, c.v, N);
    // round a pillar the land settles to its plaza
    const fromPillar = corner.r - P.half;
    if (fromPillar < PLAZA + PLAZA_BLEND) h = lerp(PILLAR_FOOT, h, smoothstep(PLAZA, PLAZA + PLAZA_BLEND, fromPillar));
    // the landing pad in the middle of the arrival face: a level square
    const pad = c.face === W.arrival.face ? Math.max(Math.abs(c.u - N / 2), Math.abs(c.v - N / 2)) : Infinity;
    const padY = padHeight();
    if (pad < PAD_HALF + PAD_CLEAR + PLAZA_BLEND) h = lerp(padY, h, smoothstep(PAD_HALF + PAD_CLEAR, PAD_HALF + PAD_CLEAR + PLAZA_BLEND, pad));
    const patch = !!row.patches && noise(c.u / row.patches.scale, c.v / row.patches.scale, SALT_PATCH) > row.patches.level; // broad patches of another top block (the Moon's dark dust)
    const onIce = cr.calm > 0 && noise(c.u * ICE_SCALE, c.v * ICE_SCALE, SALT_ICE) > ICE_LEVEL; // Shackleton's ice: patches in the dark floor and the low walls
    return {face: c.face, u: c.u, v: c.v, rot: c.rot, h: Math.round(h), row, corner, crater: cr.floor, dh: cr.dh, patch, pad, shadow: cr.shadow, onIce, site: site && siteD <= flat ? site : null, siteD, siteFlat: flat, siteReach: site ? flat + blend : 0};
  }

  /**
   * Query (cached per face). The pedestal sites of a face: in each quarter the first hashed anchor (pedestals.js siteAnchors) whose 13 by 13 land is dry or shallow, flat enough
   * and clear of the pillars, the landing pad and Shackleton Crater.
   * @returns {Array<{u: number, v: number, h: number}>} the middle cell (canonical face cells) and the level of the flattened ground
   */
  function pedestalSites(face) {
    if (!siteMemo.has(face)) {
      const sites = [];
      for (let q = 0; q < SITES_PER_FACE; q++) {
        const at = siteAnchors(seed, face, q, N).find(([u, v]) => siteFits(face, u, v));
        if (at) sites.push({u: at[0], v: at[1], h: Math.max(SEA + SITE_DRY, ground(faceCharts[face], at[0] - N / 2, at[1] - N / 2, true).h)});
      }
      siteMemo.set(face, sites);
    }
    return siteMemo.get(face);
  }

  /** Query. Whether a pedestal may stand with its middle at face cell (u, v): above the shallows, nearly flat, clear of pillar plazas, the pad and the dark crater. */
  function siteFits(face, u, v) {
    const heights = [];
    for (const dz of [-SITE_FLAT, 0, SITE_FLAT]) for (const dx of [-SITE_FLAT, 0, SITE_FLAT]) {
      const g = ground(faceCharts[face], u + dx - N / 2, v + dz - N / 2, true);
      if (g.h < SEA - SITE_SHALLOW || g.shadow > 0 || g.onIce) return false;
      heights.push(g.h);
    }
    const mid = ground(faceCharts[face], u - N / 2, v - N / 2, true), reach = SITE_FLAT + SITE_BLEND;
    return Math.max(...heights) - Math.min(...heights) <= SITE_RANGE && mid.corner.r > P.half + PLAZA + PLAZA_BLEND + reach && mid.pad > PAD_HALF + PAD_CLEAR + PLAZA_BLEND + reach;
  }

  /**
   * Query (cached per face). The hardware sites of a face (moonsites.js; the Moon's hardware, and the ring gate ruins of the worlds whose profile has `structure:gate_site`,
   * gatesite.js): in each quarter the first hashed anchor whose land is flat enough over the site's flat part, dry, and clear of the pillars, the landing pad, the great
   * crater, Shackleton Crater and the pedestals.
   * @returns {Array<{kind: string, u: number, v: number, h: number, f: number, variant: number, flat: number, blend: number}>}
   */
  function hardwareSites(face) {
    if (!hardwareMemo.has(face)) {
      const sites = [];
      for (let q = 0; q < SITES_PER_FACE; q++) {
        const kind = (W.id === "moon" ? siteKindAt(seed, face, q) : null) ?? (gates && rollsGate(seed, face, q) ? GATE_KIND : null); // a gate takes only a quarter the Moon's plan leaves empty
        for (const [u, v] of kind ? siteAnchorsOf(seed, face, q, N) : []) {
          const spec = HARDWARE_KINDS[kind], h = hardwareLevel(face, u, v, spec);
          if (h !== null) { sites.push({kind, u, v, h, ...siteLook(seed, face, u, v), flat: spec.flat, blend: spec.blend}); break; }
        }
      }
      hardwareMemo.set(face, sites);
    }
    return hardwareMemo.get(face);
  }

  /** Query. The level to flatten a hardware site to (the median of a 5 by 5 grid of probes over its flat part), or null when the place does not suit it. */
  function hardwareLevel(face, u, v, spec) {
    const heights = [], reach = spec.flat + spec.blend, S = W.shackleton, L = W.landmark;
    for (const dz of [-1, -0.5, 0, 0.5, 1]) for (const dx of [-1, -0.5, 0, 0.5, 1]) {
      const g = ground(faceCharts[face], u + dx * spec.flat - N / 2, v + dz * spec.flat - N / 2, true);
      if (g.h < SEA + SITE_DRY || g.shadow > 0 || g.onIce) return null;
      heights.push(g.h);
    }
    const mid = ground(faceCharts[face], u - N / 2, v - N / 2, true), at = (x, y) => Math.max(Math.abs(u - x), Math.abs(v - y));
    heights.sort((a, b) => a - b);
    if (heights[heights.length - 1] - heights[0] > spec.range) return null;
    if (mid.corner.r <= P.half + PLAZA + PLAZA_BLEND + reach || mid.pad <= PAD_HALF + PAD_CLEAR + PLAZA_BLEND + reach) return null;
    if (S && face === S.face && at(N / 2, N / 2) < S.r * SHACK_REACH + reach) return null;
    if (L && face === W.arrival.face && at(N / 2 + L.du, N / 2 + L.dv) < L.r * CRATER_REACH + reach) return null;
    if (pedestalSites(face).some(p => at(p.u, p.v) < SITE_FLAT + SITE_BLEND + reach)) return null;
    return heights[heights.length >> 1];
  }

  /** Query (cached per face). Every site of a face: the portal pedestals, then the hardware sites. */
  function allSites(face) {
    if (!allMemo.has(face)) allMemo.set(face, [...pedestalSites(face), ...hardwareSites(face)]);
    return allMemo.get(face);
  }

  /** Query. The site whose plaza and blend reach a face point, or null. */
  function siteNear(face, u, v) {
    for (const s of allSites(face)) if (Math.max(Math.abs(u - s.u - 0.5), Math.abs(v - s.v - 0.5)) < (s.kind ? siteReach(s) : SITE_FLAT + SITE_BLEND)) return s;
    return null;
  }

  /**
   * Query. Whether a face point lies in or near a place a lava tube must keep clear of, with TUBE_KEEP blocks to spare: the landing pad, the great crater and its tower,
   * Shackleton Crater, a pillar's plaza, a pedestal's plaza, a hardware site (moonsites.js).
   */
  function tubeReserved(face, u, v) {
    const arrival = face === W.arrival.face, S = W.shackleton, L = W.landmark, mid = Math.max(Math.abs(u - N / 2), Math.abs(v - N / 2));
    return (arrival && mid < PAD_HALF + PAD_CLEAR + PLAZA_BLEND + TUBE_KEEP)
      || (arrival && L && Math.max(Math.abs(u - N / 2 - L.du), Math.abs(v - N / 2 - L.dv)) < L.r * 1.3 + TUBE_KEEP)
      || (S && face === S.face && mid < S.r * SHACK_REACH + TUBE_KEEP)
      || cornerDistance(face, u, v, N).r < P.half + PLAZA + PLAZA_BLEND + TUBE_KEEP
      || allSites(face).some(p => Math.max(Math.abs(u - p.u), Math.abs(v - p.v)) < (p.kind ? siteReach(p) : SITE_FLAT + SITE_BLEND) + TUBE_KEEP);
  }
  /** The Moon's lava tubes (lavatubes.js); other worlds have none. Heights are the bare ground of the face cell. */
  const tubes = W.id === "moon" ? makeLavaTubes({seed, N, heightOf: (face, iu, iv) => ground(faceCharts[face], iu - N / 2, iv - N / 2, true).h, reserved: tubeReserved}) : null;

  /** Pure function. Floor height of the landing pad (fixed in the catalog, so the arrival spot is known without a terrain query). */
  const padHeight = () => W.arrival.y;

  /** Query (pure). A tree rooted at a face cell, or null: kind settings, trunk height. */
  function treeAt(g) {
    const t = g.row.trees;
    if (!t || g.h <= SEA || g.corner.r < P.half + PLAZA || g.pad < PAD_HALF + PAD_CLEAR + 4 || g.siteD < g.siteFlat + SITE_TREE_KEEP) return null; // no tree roots within the site's flat part and a margin (a crown reaches that far over it)
    const hh = hash3(seed, Math.floor(g.u) * 8 + g.face, Math.floor(g.v), SALT_TREE);
    if (rand01(hh) >= t.chance) return null;
    return {t, trunk: 4 + (hh % 4) + (t.shape === "cone" ? 2 : 0) + (t.shape === "palm" ? 2 : 0), hh};
  }

  /** Command. Draws a tree into the column array (cells outside the column are skipped). */
  function drawTree(put, x, z, y0, tree) {
    const {t, trunk, hh} = tree, top = y0 + trunk;
    for (let y = y0 + 1; y <= top; y++) put(x, y, z, t.logId);
    const leaf = (dx, dy, dz) => put(x + dx, top + dy, z + dz, t.leafId, true);
    if (t.shape === "cone") { for (let dy = -3; dy <= 2; dy++) { const r = dy < 1 ? Math.floor((2 - dy) / 2) : 0; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) leaf(dx, dy, dz); } leaf(0, 3, 0); }
    else if (t.shape === "palm") { for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) leaf(dx, Math.abs(dx) + Math.abs(dz) > 1 ? -1 : 0, dz); leaf(0, 1, 0); }
    else if (t.shape === "flat") { for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dz) < 4) leaf(dx, 0, dz); for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) leaf(dx, 1, dz); }
    else {
      for (let dy = -2; dy <= 1; dy++) { const r = dy === 1 ? 1 : 2; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (!(Math.abs(dx) === 2 && Math.abs(dz) === 2)) leaf(dx, dy, dz); }
      if (t.fruitId) for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) if ((hh >> (dx + 3 + dz * 2 + 6)) & 1) put(x + dx, top - 3, z + dz, t.fruitId, true);
    }
  }

  /**
   * Query (pure function of the arguments; allocates). One column of blocks.
   *
   * @param {number} cx @param {number} cz - column coordinates
   * @param {object[]} [extras] - world extras (the chart)
   * @returns {{blocks: Uint16Array, surf: Int32Array, biomes: Uint8Array, spawns: object[]}}
   */
  function generateColumn(cx, cz, extras) {
    const chart = chartFromExtras(extras) ?? defaultChart;
    const x0 = cx * CS, z0 = cz * CS, span = CS + 2 * MARGIN;
    const cells = new Array(span * span);
    let top = SEA + 16;
    for (let j = 0; j < span; j++) for (let i = 0; i < span; i++) {
      const g = ground(chart, x0 - MARGIN + i, z0 - MARGIN + j);
      cells[j * span + i] = g;
      const inside = i >= MARGIN && i < MARGIN + CS && j >= MARGIN && j < MARGIN + CS;
      if (inside) top = Math.max(top, g.h + 12, g.corner.r < P.half ? PILLAR_FOOT + P.height + 2 : 0);
    }
    const H = Math.max(MIN_COLUMN, Math.ceil((top + 1) / CS) * CS);
    const out = new Uint16Array(CS * H * CS), surf = new Int32Array(CS * CS).fill(NO_GROUND), biomes = new Uint8Array(CS * CS), spawns = [];
    const put = (x, y, z, id, onlyAir = false) => {
      const lx = x - x0, lz = z - z0;
      if (lx < 0 || lx >= CS || lz < 0 || lz >= CS || y < 1 || y >= H) return;
      const k = colIndex(lx, y, lz);
      if (!onlyAir || out[k] === 0) out[k] = id;
    };
    // ground, sea, pillars, pad
    for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const g = cells[(lz + MARGIN) * span + lx + MARGIN], row = g.row, x = x0 + lx, z = z0 + lz;
      biomes[lz * CS + lx] = faceBiome(wi, g.face);
      out[colIndex(lx, 0, lz)] = bedrock;
      const h = g.h;
      for (let y = 1; y <= h; y++) out[colIndex(lx, y, lz)] = g.onIce && y > h - ICE_DEPTH ? lunarIce : y === h ? (h <= SEA + 1 && row.seaId ? row.shoreId : g.crater && row.craters?.floor ? B(row.craters.floor) : g.patch ? row.patchId : row.topId) : y > h - SOIL ? row.soilId : row.stoneId;
      if (row.seaId) for (let y = h + 1; y <= SEA; y++) out[colIndex(lx, y, lz)] = row.seaId === ice ? (y === SEA ? ice : water) : row.seaId;
      surf[lz * CS + lx] = h;
      if (W.shackleton && g.face === W.shackleton.face && Math.floor(g.u) === N / 2 + CHEESE_AT[0] && Math.floor(g.v) === N / 2 + CHEESE_AT[1]) out[colIndex(lx, h, lz)] = cheese; // the one moon cheese: a single block of the crater floor
      const tube = tubes?.cellAt(g.face, Math.floor(g.u), Math.floor(g.v), h); // a lava tube under (or open in) this column
      if (tube) { writeTubeCell(out, lx, lz, tube, B); surf[lz * CS + lx] = tube.top; if (tube.open) continue; }
      if (g.corner.r < P.half + 1) {
        for (let y = PILLAR_FOOT; y <= PILLAR_FOOT + P.height + 1; y++) {
          const m = pillarCell(P.style, g.corner.r + 0.5, g.corner.s + 0.5, y - PILLAR_FOOT, P.half, P.height);
          if (m) out[colIndex(lx, y, lz)] = P.ids[m];
        }
        for (let y = h + 1; y < PILLAR_FOOT; y++) out[colIndex(lx, y, lz)] = P.ids[WALL]; // the foot reaches down to the land
        continue;
      }
      if (g.pad < PAD_HALF + PAD_CLEAR) {
        const pu = g.u - N / 2, pv = g.v - N / 2, cell = padCell(Math.floor(pu), Math.floor(pv), id);
        for (const [dy, key] of cell) put(x, h + dy, z, B(key));
        continue;
      }
      if (g.site?.kind) { // a piece of space hardware (moonsites.js): its blocks, its vehicles by the middle cell, and nothing else on the apron
        const du = Math.floor(g.u) - g.site.u, dv = Math.floor(g.v) - g.site.v;
        for (const [dy, key] of siteBlocks(g.site, du, dv, g.rot)) put(x, h + dy, z, B(key));
        if (du === 0 && dv === 0) for (const v of siteVehicles(g.site)) {
          const [dx, dz] = chartOffset(v.du, v.dv, g.rot);
          spawns.push({kind: "@prop", prop: "vehicle", vehicle: v.vehicle, x: x + 0.5 + dx, y: h + 1, z: z + 0.5 + dz, yaw: -((v.turns - g.rot) & 3) * Math.PI / 2, key: `${g.face}:${g.site.u},${g.site.v}`});
        }
        continue;
      }
      if (g.site) { // a portal pedestal: its blocks, and nothing else on the plaza (no plants, no finds); its worshippers are recorded by the middle cell
        const du = Math.floor(g.u) - g.site.u, dv = Math.floor(g.v) - g.site.v;
        for (const [dy, role] of pedestalCell(du, dv)) put(x, h + dy, z, siteIds[role]);
        if (du === 0 && dv === 0) WORSHIP_OFFSETS.forEach(([ox, oz], k) => spawns.push({kind: "@prop", prop: "worshipper", x: x + 0.5 + ox, y: h + 1, z: z + 0.5 + oz, focus: [x + 0.5, z + 0.5], tunic: FOLK_TUNICS[(g.site.u + k) % FOLK_TUNICS.length], hat: FOLK_HATS[(g.site.v + k) % FOLK_HATS.length], phase: k}));
        continue;
      }
      // plants and finds on dry ground
      if (h > SEA || !row.seaId) {
        const ph = hash3(seed, Math.floor(g.u) * 8 + g.face, Math.floor(g.v), SALT_PLANT), r = rand01(ph);
        let acc = 0;
        for (const [pid, chance] of row.cover) { acc += chance; if (r < acc) { put(x, h + 1, z, pid); break; } }
        const fh = rand01(hash3(seed, Math.floor(g.u) * 8 + g.face, Math.floor(g.v), SALT_FIND));
        if (fh < (g.crater && W.landmark && g.face === W.arrival.face ? GREAT_FIND_CHANCE : FIND_CHANCE) && findSpot(id, g, row)) put(x, h, z, findId); // the find takes the place of the ground block
      } else if (row.reef && h > SEA - REEF_DEPTH) { // reefs in the shallows: coral, and now and then the world's pearl
        const fh = rand01(hash3(seed, Math.floor(g.u) * 8 + g.face, Math.floor(g.v), SALT_FIND));
        if (fh < REEF_FIND) put(x, h + 1, z, findId);
        else if (fh < REEF_CORAL) put(x, h + 1, z, coral[Math.floor(fh * 1000) % coral.length]);
      }
    }
    // the First Lantern: a tower of star marble in the middle of the great crater, a lit lantern on top
    const L = W.landmark;
    if (L) for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
      const g = cells[(lz + MARGIN) * span + lx + MARGIN];
      if (g.face !== W.arrival.face) continue;
      const du = Math.floor(g.u - N / 2 - L.du), dv = Math.floor(g.v - N / 2 - L.dv), r = Math.max(Math.abs(du), Math.abs(dv));
      if (r > TOWER_HALF) continue;
      const x = x0 + lx, z = z0 + lz;
      for (let y = g.h + 1; y <= g.h + L.tower; y++) put(x, y, z, r === TOWER_HALF ? ((y - g.h) % 6 === 0 ? lumen : marble) : marble);
      if (r <= 1) put(x, g.h + L.tower + 1, z, r === 0 ? lantern : polishedSlab);
    }
    // trees (rooted anywhere in the column plus the margin, so crowns reach over column edges the same from both sides)
    for (let j = 0; j < span; j++) for (let i = 0; i < span; i++) {
      const g = cells[j * span + i], tree = treeAt(g);
      if (tree) drawTree(put, x0 - MARGIN + i, z0 - MARGIN + j, g.h, tree);
    }
    if (W.id === "moon") { // a deck chair left out somewhere, now and then (vignettes/worlds.js; its lattice lives in face coordinates, not in the chart's)
      for (let lz = 0; lz < CS; lz++) for (let lx = 0; lx < CS; lx++) {
        const g = cells[(lz + MARGIN) * span + lx + MARGIN];
        if (g.corner.r < P.half + PLAZA || g.pad < PAD_HALF + PAD_CLEAR + PLAZA_BLEND || g.siteD < g.siteReach) continue; // not on a pillar's plaza, the landing pad or a site's apron (pedestal or hardware)
        const [pu, pv] = planeOf(g.face, Math.floor(g.u), Math.floor(g.v), WORLDS.moon.cell, N), stamp = detailCell("moon", seed, pu, pv, () => true);
        if (stamp) for (const [dy, id] of stamp) put(x0 + lx, g.h + dy, z0 + lz, id);
      }
    }
    return {blocks: out, surf, biomes, spawns};
  }

  /** Query (pure). Whether a cell may hold the world's unique find. */
  function findSpot(worldId, g, row) {
    if (worldId === "moon") return g.crater;
    if (worldId === "ember") return g.h <= SEA + 3 && row.seaId;
    if (worldId === "frost") return row.crystals || g.h > SEA + 20;
    if (worldId === "dust") return g.h > SEA + 20 && row.height.terrace; // sunstone on the high mesa steps (the face with flat steps)
    if (worldId === "glow") return true; // glowcap in the marsh and the hollows (the chance per cell is FIND_CHANCE)
    if (worldId === "titan") return g.h > SEA + 30; // frostgem in the high crags
    return false; // starfruit grows on trees (worlds.js), pearls on reefs
  }

  /** Pure function. The block id at the top of a cell's column (what a player sees from above), the same choice generateColumn makes for the ground. */
  const topBlockId = g => g.onIce ? lunarIce : g.h <= SEA + 1 && g.row.seaId ? g.row.shoreId : g.crater && g.row.craters?.floor ? B(g.row.craters.floor) : g.patch ? g.row.patchId : g.row.topId;
  /** The far land's own answer (lod/sample.js `lodPoint`), written into one shared object: what the cell at (x, z) looks like from above under the main-thread chart. */
  const lodOut = {top: 0, ground: 0, rgb: [0, 0, 0], side: [0, 0, 0], water: false, frozen: false, cover: 0};
  /**
   * Query (shared result object). What the land at a chart cell looks like from above, for the far view: the ground block's colour (pits, ice patches,
   * crater floors), the sea as water or ice, a pillar's top, the landing pad's floor, and trees as a share of crown colour. Same ground() as the chunks.
   *
   * @param {number} x @param {number} z - chart cell
   * @param {{top: Float32Array, side: Float32Array, water: number[], ice: number[]}} palette - lod/palette.js (linear colours per block id)
   * @returns {{top: number, ground: number, rgb: number[], side: number[], water: boolean, frozen: boolean, cover: number}}
   */
  function lodPoint(x, z, palette) {
    const g = ground(api.chart, x, z), out = lodOut;
    let id = topBlockId(g), top = g.h + 1;
    out.water = false; out.frozen = false; out.cover = 0;
    if (g.row.seaId && g.h <= SEA) { // the sea (or sea ice) over a sunken cell
      const frozen = g.row.seaId === ice, c = frozen ? palette.ice : palette.water;
      out.water = true; out.frozen = frozen; out.top = out.ground = frozen ? SEA + 1 : SEA + WATER_TOP;
      for (let k = 0; k < 3; k++) out.rgb[k] = out.side[k] = c[k];
      return out;
    }
    if (g.corner.r < P.half + 1) { // a world pillar: the highest block of its column
      for (let y = P.height + 1; y >= 0; y -= LOD_PILLAR_STEP) {
        const m = pillarCell(P.style, g.corner.r + 0.5, g.corner.s + 0.5, y, P.half, P.height);
        if (m) { id = P.ids[m]; top = PILLAR_FOOT + y + 1; break; }
      }
    } else if (g.pad < PAD_HALF + PAD_CLEAR) id = B(padCell(Math.floor(g.u - N / 2), Math.floor(g.v - N / 2), W.id)[0][1]); // the pad's floor block
    for (let k = 0; k < 3; k++) { out.rgb[k] = palette.top[id * 3 + k]; out.side[k] = palette.side[id * 3 + k]; }
    const t = g.row.trees;
    if (t && g.h > SEA && g.corner.r >= P.half + PLAZA && g.pad >= PAD_HALF + PAD_CLEAR + 4) { // trees as expected cover: attempts per cell times a crown's area from above, as a share
      out.cover = Math.min(1, t.chance * LOD_CROWN_CELLS);
      for (let k = 0; k < 3; k++) { const leaf = palette.top[B(t.leaves) * 3 + k]; out.rgb[k] = out.rgb[k] * (1 - out.cover) + leaf * out.cover; out.side[k] = out.rgb[k]; }
      top += out.cover * LOD_CROWN_HEIGHT;
    }
    out.top = top; out.ground = g.h + 1;
    return out;
  }

  const region = {id: 2000 + wi, biome: faceBiome(wi, W.arrival.face), size: N, tier: 0};
  const api = {
    seed: seedString, cube: W, age: null, gravityScale: W.gravity,
    /** The main thread's chart (the runtime sets it when it re-centres); surface queries on the main thread use it. */
    chart: defaultChart,
    defaultChart,
    generateColumn,
    /** Query. Ground height at a chart cell under the main-thread chart. */
    surfaceY: (x, z) => ground(api.chart, Math.floor(x), Math.floor(z)).h,
    /** Query. Everything about the ground at a chart cell under a chart (tests and the runtime). */
    heightAt: (chart, x, z) => ground(chart, Math.floor(x), Math.floor(z)),
    padHeight,
    lodPoint,
    /** Query (cached). The Moon's lava tubes (lavatubes.js `makeLavaTubes`), or null on other worlds. */
    lavaTubes: tubes,
    /** Command. Sets the chart from a world's extras (the far land's worker has no runtime to set it; the main thread's runtime sets `chart` itself). */
    setExtras: extras => { api.chart = chartFromExtras(extras) ?? defaultChart; },
    /** Query (cached). The portal pedestal sites of a face (pedestals.js): [{u, v, h}], at most one per quarter of the face. */
    pedestalSites,
    /** Query (cached). The hardware sites of a face (moonsites.js): [{kind, u, v, h, f, variant, flat, blend}], none outside the Moon. */
    hardwareSites,
    /** Query. How deep in permanent shadow a chart cell is, 0..1 (Shackleton Crater's floor and walls: 1; the rim and the open plain: 0). Under the main-thread chart. */
    shadowShare: (x, z) => ground(api.chart, Math.floor(x), Math.floor(z)).shadow,
    /** Query. Whether a chart cell lies in permanent shadow: the sun never reaches it, so it is dark at any hour (mobs.js spawns hostiles there by day too). */
    shadowAt: (x, z) => api.shadowShare(x, z) > SHADOW_DARK,
    biomeAt: (x, z) => faceBiome(wi, ground(api.chart, Math.floor(x), Math.floor(z)).face),
    regionAt: () => ({region}),
    /** Query. The world name alone with no argument; the face name under a chart cell (x, z numbers); with a region record (what atlas.js, towns and zones pass: it has no position) the face under the chart origin. A record used to reach `Math.floor` as NaN and only worked because a walk of NaN stayed on the chart's own face; the finite guard (finite.js) made it throw on every Moon and space world. */
    regionName: (x, z) => x === undefined ? W.name : `${W.name}: ${W.faces[ground(api.chart, ...(typeof x === "number" ? [Math.floor(x), Math.floor(z)] : [0, 0])).face].name}`,
    /** Query. The height a crater adds to the plain at a chart cell, blocks (negative in a bowl, positive on a rim), 0 off every crater. */
    craterOffset: (x, z) => ground(api.chart, Math.floor(x), Math.floor(z), true).dh,
    profile: (x, z) => { const g = ground(api.chart, Math.floor(x), Math.floor(z)); return {h: g.h, biome: faceBiome(wi, g.face)}; },
    region: () => 0,
    islandAt: () => null,
    regions: {regionsIn: () => [], shapeAt: () => null},
  };
  return api;
}

export {halfWidth};
