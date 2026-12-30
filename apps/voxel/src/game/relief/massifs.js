/**
 * Massifs: the mountains of the world from era 5 on. Era 3 raised every mountain from one ridged noise through a narrow window, which made
 * a winding fin 15 blocks wide and 58 blocks tall along every zero line of the noise (agents/reports/terrain295.md). Here a mountain is a place
 * with a shape: a massif has a centre, a radius, a height, a kind (the profile it is built from), a rock and a set of beds (strata.js).
 *
 * Placement. The world is cut into square cells and every cell holds at most one massif that lies wholly inside it, so the ground at a point
 * asks ONE cell, and a point outside the massif costs a hash lookup and a distance test (most of the world). Three grids: ordinary massifs
 * (CELL), rare volcanoes (VOLCANO_CELL) and rare giants (GIANT_CELL). Where the grids overlap the highest wins.
 *
 * Kinds (the real places they come from are in agents/reports/terrain295.md):
 *   hills      old rounded hills, a low smooth bump (Appalachians, Scottish Highlands)
 *   shoulders  a broad high massif with foothills and a concave profile (the Alps, Kilimanjaro)
 *   ridges     long arched ridges with saddles between (ridge and valley country)
 *   horn       a pyramid peak with arete ridges and cirque bowls (the Matterhorn, glacial country)
 *   mesa       a flat top on a cliff ring on a scree skirt (Monument Valley, buttes), common in dry land
 *   dome       a bare rock dome with steep sides (Uluru, Sugarloaf), dry land
 *   spires     a field of rock pillars with sheer sides (the Dolomites, Zhangjiajie), rare
 *   volcano    a symmetrical cone, concave, with a crater, side cones and a lava flow (Mount Fuji), rare
 *   giant      a huge pyramidal massif with three ridge arms (Mount Everest), rare
 * Era 11 (geology295, `geo` true) adds kinds and re-weights the pick (KINDS_GEO below):
 *   rounded    old worn mountains: tall, long, rounded, forested to the top (the Appalachians, the Urals)
 *   range      a long chain of summits with passes between and foothills; some ranges are alpine and carry jagged teeth on the crest (the Pyrenees, the Tetons)
 *   plateau    a tableland with a flat top, a caprock cliff, a talus apron and, in some, a winding gorge (Colorado Plateau, Table Mountain)
 *   buttes     a field of flat-topped buttes with caprock and talus on a low apron (Monument Valley)
 *   terraced   a hill cut into broad steps with gentle risers (rice terraces, the Loess Plateau)
 */
import {makeNoise, hash3, rand01, rng, smoothstep, clamp} from "../noise.js";
import {ledge} from "./strata.js";

/** Ordinary massif cell, blocks. Every massif radius plus its margin fits its cell, so a massif never leaves its cell. */
export const CELL = 1100;
/**
 * Distance kept between a massif and its cell's edge, per grid. At least the massif's warp (the outline is bent by noise up to `warp` blocks), so a
 * warped massif still lies wholly inside its cell and the neighbour cell never needs to be asked.
 */
const MARGIN = {normal: 64, volcano: 130, giant: 260};
/** How far the noise bends the outline of a massif of each kind, blocks (a volcano is nearly symmetrical, a giant is not). Scale in blocks of the bend. */
const WARP = {rounded: 56, range: 40, plateau: 30, buttes: 24, terraced: 40, hills: 56, shoulders: 48, ridges: 40, horn: 20, mesa: 24, dome: 20, spires: 40, volcano: 10, giant: 120};
const WARP_SCALE = 200;
/** Volcano cell and giant cell, blocks, and the chance that a cell holds one. One volcano per about 18 km2, one giant per about 82 km2. */
export const VOLCANO_CELL = 3200, VOLCANO_CHANCE = 0.55;
export const GIANT_CELL = 6400, GIANT_CHANCE = 0.5;
/** Chance that an ordinary cell holds a massif: FLOOR everywhere, plus GAIN where the mountain mask (the old mmask field, 900 blocks) is on. */
const CHANCE_FLOOR = 0.25, CHANCE_GAIN = 0.7;
/** Scale in blocks of the mountain mask. */
const MASK_SCALE = 900;
/** Cell caches are cleared at this many cells (memory only: every cell is rebuilt from its hash on demand). */
const CELL_CACHE_MAX = 4000;
/** Ledges show only on real relief: the stair weight rises from 0 at LEDGE_FROM blocks of uplift to its full value at LEDGE_FULL. */
const LEDGE_FROM = 6, LEDGE_FULL = 28;
/** Steepest wall an ordinary dome may have (degrees): a dome is a rounded bare rock, and its profile would turn vertical at the foot without this cap (a design limit of the shape, not of the world). */
const DOME_MAX_ANGLE = 70;

/** Kind table: radius (the long semi-axis), height, aspect ratio (long / short axis), the share of the stair that shows (`rocky`), and where the tree line lies as a share of the height above the base (above 1: no tree line, green to the top). */
export const KINDS = {
  hills: {R: [260, 440], H: [24, 60], aspect: [1, 1.6], rocky: 0.35, treeShare: 2.5},
  shoulders: {R: [360, 440], H: [70, 130], aspect: [1, 1.3], rocky: 0.8, treeShare: 0.5},
  ridges: {R: [400, 440], H: [70, 120], aspect: [1.7, 2.4], rocky: 0.9, treeShare: 0.55},
  horn: {R: [260, 340], H: [130, 210], aspect: [1, 1], rocky: 1, treeShare: 0.35},
  mesa: {R: [110, 420], H: [50, 110], aspect: [1, 1.5], rocky: 1, treeShare: 1.4},
  dome: {R: [130, 260], H: [50, 100], aspect: [1, 1.7], rocky: 0.3, treeShare: 0.15},
  spires: {R: [300, 430], H: [45, 90], aspect: [1, 1.3], rocky: 0.8, treeShare: 1.4},
  volcano: {R: [520, 760], H: null, aspect: [1, 1], rocky: 0.1, treeShare: 0.28},
  giant: {R: [1000, 1500], H: [420, 580], aspect: [1, 1], rocky: 1, treeShare: 0.2},
};
/**
 * Era 11 kinds. Same fields as KINDS. R of an ordinary massif is at most (CELL - 2 * MARGIN.normal) / 2 = 486.
 * Slope budget (blocks per block): rounded, range and terraced are walkable by construction (mean under 0.6); plateau rims, gorges, buttes and the teeth of alpine ranges are the minority of steep ground.
 */
export const KINDS_GEO = {
  rounded: {R: [380, 440], H: [60, 100], aspect: [1.3, 2.2], rocky: 0.1, treeShare: 3},
  range: {R: [430, 480], H: [60, 95], aspect: [1.5, 2], rocky: 0.08, treeShare: 0.55},
  plateau: {R: [300, 450], H: [60, 110], aspect: [1, 1.5], rocky: 0.2, treeShare: 1.5},
  buttes: {R: [300, 440], H: [40, 90], aspect: [1, 1.3], rocky: 0.6, treeShare: 1.5},
  terraced: {R: [300, 420], H: [40, 70], aspect: [1, 1.4], rocky: 0, treeShare: 3},
};
/**
 * Kinds a calm field leaves out (the varied Frontier, frontier/world/land/): the ones that measure steep or narrow or hard to cross on foot in the current era (agents/reports or the terrain2 report):
 * horn (pyramid peak with aretes), plateau and buttes (cliff rims), mesa, dome and spires (walls and pillars). What stays: hills, rounded, shoulders, range, terraced, and the volcano cones.
 */
export const CALM_KINDS_OFF = new Set(["horn", "plateau", "buttes", "mesa", "dome", "spires"]);
/** Alpine ranges: share of ranges that are alpine, their height, and how much of a pillar's height the crest teeth keep. */
const ALPINE_CHANCE = 0.2, ALPINE_H = [110, 170], TEETH_SHARE = 0.3;
/** Plateau: share that holds a gorge; the gorge's floor half width and rim half width as a share of its noise (scale GORGE_SCALE blocks), and the floor's height as a share of H. */
const GORGE_CHANCE = 0.25, GORGE_FLOOR = 0.02, GORGE_RIM = 0.22, GORGE_SCALE = 260, GORGE_BED = 0.06;
/** Butte field: cell width, chance per cell, radius range and height share range. */
const BUTTE_CELL = 120, BUTTE_CHANCE = 0.55, BUTTE_R = [30, 60], BUTTE_H = [0.5, 1];
/** Volcano height as a share of its radius: with the profile exponent below it gives about 33 degrees at the summit and about 10 degrees at the foot. */
/** The crater's rim lies at this multiple of the crater radius. */
const CRATER_RIM_SHARE = 1.1;
/** The U-shaped glacier valley of a horn: half width as a share of the radius, the floor's share of it, where the wall ends (share), and how deep the floor lies under the unworn ground (share of the height there). */
const U_HALF_WIDTH = 0.16, U_FLOOR = 0.6, U_WALL = 1.3, U_DEPTH = 0.42;
const VOLCANO_H_PER_R = 0.42, VOLCANO_PROFILE = 1.8;

/** Pure function. A float in [a, b) from a random generator. @example between(() => 0.5, 10, 20) // 15 */
const between = (r, a, b) => a + (b - a) * r();
/** Pure function. Picks a key by weight. @example pick({a: 1, b: 3}, 0.9) // "b" */
function pick(weights, u) {
  let sum = 0; for (const k in weights) sum += weights[k];
  let t = u * sum;
  for (const k in weights) { t -= weights[k]; if (t < 0) return k; }
  return Object.keys(weights).pop();
}

/** Rock families (rock.js has the blocks). */
const ROCKS_BY_KIND = {
  hills: ["sediment", "granite", "metamorphic"], shoulders: ["sediment", "metamorphic", "granite"], ridges: ["sediment", "metamorphic"],
  horn: ["metamorphic", "granite", "sediment"], mesa: ["redrock", "redrock", "sediment"], dome: ["granite"], spires: ["sediment", "quartzite"],
  rounded: ["granite", "metamorphic", "sediment"], range: ["metamorphic", "granite", "sediment"], plateau: ["sediment", "redrock", "quartzite"], buttes: ["redrock", "sediment"], terraced: ["sediment"],
  volcano: ["volcanic"], giant: ["metamorphic", "granite", "sediment"],
};

/**
 * Query. Creates the massif field of a seed.
 *
 * @param {number} seed - uint32
 * @param {(x: number, z: number) => {temp: number, humid: number}} climateAt - the terrain's climate (about -0.7 .. 0.7 each)
 * @param {(x: number, z: number) => number} maskNoise - the 2D noise whose smoothstep is the mountain mask (the terrain's mmask field)
 * @param {boolean} [geo] - era 11: the geology kinds (KINDS_GEO) and their pick weights; false gives exactly the era 5 field
 * @param {boolean} [calm] - only with geo: leave out the steep and narrow kinds (CALM_KINDS_OFF), no giants and no alpine teeth: broad massifs, ridges and valleys, walkable slopes. False gives exactly the era 11 field
 * @returns {{at: (x: number, z: number, base: number) => object|null, massifsIn: (box: number[]) => object[]}}
 */
export function createMassifs(seed, climateAt, maskNoise, geo = false, calm = false) {
  const SPEC = geo ? {...KINDS, ...KINDS_GEO} : KINDS;
  /** Pure function. The pick weights without the kinds a calm field leaves out (the weights unchanged when the field is not calm). */
  const calmed = weights => (calm ? Object.fromEntries(Object.entries(weights).filter(([k]) => !CALM_KINDS_OFF.has(k))) : weights);
  const NA = makeNoise(seed, "relA"), NB = makeNoise(seed, "relB");
  /** The three grids: cell size, how a cell's massif is made, a cache of cells and the last cell asked (consecutive points are nearly always in the same cell, so most calls skip the Map). */
  const grids = [{size: CELL, build: buildNormal}, {size: VOLCANO_CELL, build: buildVolcano}, {size: GIANT_CELL, build: buildGiant}].map(g => ({...g, map: new Map(), lastKey: NaN, last: null}));

  /** Query (cached). The massif of a cell of a grid, or null. */
  function cellOf(grid, ix, iz) {
    const key = ix * 100003 + iz;
    if (key === grid.lastKey) return grid.last;
    let m = grid.map.get(key);
    if (m === undefined) {
      m = grid.build(ix, iz, rng(hash3(seed, ix, iz, 4100 + grid.size)));
      if (grid.map.size > CELL_CACHE_MAX) grid.map.clear();
      grid.map.set(key, m);
    }
    grid.lastKey = key; grid.last = m;
    return m;
  }

  /** Pure function of the arguments. The part of a massif every kind shares: where it stands, which way it points, and its beds. */
  function base(kind, ix, iz, size, r, grid) {
    const spec = SPEC[kind], R = between(r, ...spec.R), aspect = between(r, ...spec.aspect), margin = MARGIN[grid];
    const room = size - 2 * R - 2 * margin;
    const cx = ix * size + R + margin + r() * room, cz = iz * size + R + margin + r() * room;
    const theta = r() * Math.PI, rocks = ROCKS_BY_KIND[kind];
    const dip = between(r, 0, 0.3), dipDir = r() * Math.PI * 2, foldA = between(r, 0, 14), foldK = between(r, 90, 260), foldDir = r() * Math.PI;
    const dikeDir = r() * Math.PI;
    return {
      kind, cx, cz, R, aspect, id: hash3(seed, ix, iz, 4102 + size), cos: Math.cos(theta), sin: Math.sin(theta), theta,
      rock: rocks[Math.floor(r() * rocks.length)], P: between(r, 9, 20),
      dipX: Math.cos(dipDir) * dip, dipZ: Math.sin(dipDir) * dip, foldA, foldKx: Math.cos(foldDir) / foldK, foldKz: Math.sin(foldDir) / foldK,
      dikeX: Math.cos(dikeDir), dikeZ: Math.sin(dikeDir), dikeGap: between(r, 55, 95), H: 0, rocky: spec.rocky, treeShare: spec.treeShare, warp: WARP[kind],
    };
  }

  function buildNormal(ix, iz, r) {
    const mx = (ix + 0.5) * CELL, mz = (iz + 0.5) * CELL;
    const mask = smoothstep(-0.3, 0.25, maskNoise(mx / MASK_SCALE, mz / MASK_SCALE));
    if (r() >= CHANCE_FLOOR + CHANCE_GAIN * mask) return null;
    const {temp, humid} = climateAt(mx, mz);
    const cold = smoothstep(-0.1, -0.4, temp), arid = smoothstep(0, -0.35, humid);
    const warm = smoothstep(0, 0.4, temp) * smoothstep(-0.1, 0.3, humid);
    const kind = geo ? pick(calmed({hills: 0.14, rounded: 0.2, shoulders: 0.1, range: 0.2, horn: 0.02 + 0.2 * cold, plateau: 0.06 + 0.1 * arid, buttes: 0.02 + 0.22 * arid, terraced: 0.03 + 0.14 * warm, mesa: 0.02 + 0.15 * arid, dome: 0.02 + 0.05 * arid, spires: 0.01}), r())
      : pick({hills: 0.3, shoulders: 0.22, ridges: 0.24, horn: 0.05 + 0.25 * cold, mesa: 0.02 + 0.3 * arid, dome: 0.03 + 0.07 * arid, spires: 0.03}, r());
    const m = base(kind, ix, iz, CELL, r, "normal");
    m.H = between(r, ...SPEC[kind].H);
    if (kind === "range") { m.alpine = r() < ALPINE_CHANCE && !calm; if (m.alpine) m.H = between(r, ...ALPINE_H); m.peaks = 3 + Math.floor(r() * 3); m.phase = r() * 2 * Math.PI; m.pillarSalt = hash3(seed, ix, iz, 4103); }
    if (kind === "plateau") { m.gorge = r() < GORGE_CHANCE; m.gorgeSalt = r() * 100; }
    if (kind === "buttes") m.pillarSalt = hash3(seed, ix, iz, 4105);
    if (kind === "terraced") m.steps = 5 + Math.floor(r() * 4);
    if (kind === "spires") m.pillarSalt = hash3(seed, ix, iz, 4103);
    if (kind === "horn") m.valleyTh = r() * Math.PI * 2;
    return m;
  }

  function buildVolcano(ix, iz, r) {
    if (r() >= VOLCANO_CHANCE) return null;
    const m = base("volcano", ix, iz, VOLCANO_CELL, r, "volcano");
    m.H = m.R * VOLCANO_H_PER_R * between(r, 0.9, 1.1);
    m.craterR = m.R * between(r, 0.05, 0.07); m.craterDepth = m.H * between(r, 0.07, 0.1);
    m.flowTh = r() * Math.PI * 2;
    m.cones = Array.from({length: 2 + Math.floor(r() * 3)}, () => {
      const th = r() * Math.PI * 2, t = between(r, 0.35, 0.75), rc = between(r, 26, 48);
      return {x: m.cx + Math.cos(th) * t * m.R, z: m.cz + Math.sin(th) * t * m.R, R: rc, H: between(r, 14, 30)};
    });
    return m;
  }

  function buildGiant(ix, iz, r) {
    if (r() >= GIANT_CHANCE || calm) return null;
    const m = base("giant", ix, iz, GIANT_CELL, r, "giant");
    m.H = between(r, ...KINDS.giant.H);
    return m;
  }

  /** Pure function of its inputs. Ridged multifractal detail 0..1 at a point: three octaves of rounded ridges, the later ones strong only on the ridges of the earlier ones (valleys stay smooth), with the point warped first.
   * Example: ridged(10, 20, 150) is a number in [0, 1], the same every time.
   * Slope rule for callers: every octave of a detail of wavelength L adds the slope amplitude * 2 PI / L, so a detail keeps its amplitude to about 0.07 L blocks (14 degrees an octave). The first version of the kinds broke this (a 38 block detail 110 blocks wide) and gave the giant 75 degree faces. */
  function ridged(x, z, scale) {
    const wx = x + scale * 0.35 * NB.n2(x / (scale * 1.3), z / (scale * 1.3)), wz = z + scale * 0.35 * NB.n2(z / (scale * 1.3) + 17.3, x / (scale * 1.3));
    let sum = 0, amp = 0.55, weight = 1, norm = 0;
    for (let i = 0; i < 3; i++) {
      const f = 1 << i, n = NA.n2(wx * f / scale + i * 13.7, wz * f / scale);
      const rr = clamp(1 - Math.sqrt(n * n + 0.03) * 1.2, 0, 1) / 0.8; // rounded crest: a smooth |n|, no sharp crease
      sum += amp * rr * weight; norm += amp; weight = clamp(rr * 2, 0.15, 1); amp *= 0.5;
    }
    return sum / norm;
  }

  /** Pillars of a spire field stand on a grid of cells this wide (blocks), at most one in each, wholly inside it. */
  const PILLAR_CELL = 36;
  /** Pure function of its inputs. The height of the pillars of a spire field at a point, blocks (0 between pillars). Example: pillars(m, x, z, 1) is 0 between pillars and up to m.H on one. */
  function pillars(m, x, z, env) {
    const px = Math.floor(x / PILLAR_CELL), pz = Math.floor(z / PILLAR_CELL);
    let best = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const h = hash3(m.pillarSalt, px + i, pz + j, 4104);
      if (rand01(h) >= 0.85 * env) continue;
      const r2 = rng(h), cx = (px + i + 0.2 + 0.6 * r2()) * PILLAR_CELL, cz = (pz + j + 0.2 + 0.6 * r2()) * PILLAR_CELL, Rp = 5 + 4 * r2(), Hp = m.H * (0.45 + 0.55 * r2());
      const rr = Math.hypot(x - cx, z - cz) / Rp;
      if (rr >= 1) continue;
      best = Math.max(best, Hp * (1 - smoothstep(0.72, 1, rr)) * (1 - 0.1 * rr * rr));
    }
    return best;
  }

  /**
   * Pure function of its inputs. Uplift in blocks of one massif at a world point: its profile times its height. The smooth ground before
   * weathering; strata.js adds the stair on top. 0 outside the massif.
   */
  function uplift(m, x0, z0) {
    const x = x0 + m.warp * NB.n2(x0 / WARP_SCALE, z0 / WARP_SCALE), z = z0 + m.warp * NB.n2(z0 / WARP_SCALE + 9.1, x0 / WARP_SCALE);
    const dx = x - m.cx, dz = z - m.cz, a = (dx * m.cos + dz * m.sin) / m.R, c = (-dx * m.sin + dz * m.cos) / (m.R / m.aspect);
    const t = Math.hypot(a, c);
    if (t >= 1) return 0;
    const H = m.H, th = Math.atan2(c, a);
    switch (m.kind) {
      case "hills": { const f = 1 - t * t; return H * f * f * (0.8 + 0.4 * ridged(x, z, 160)); }
      case "shoulders": {
        const cone = t < 0.62 ? Math.pow(1 - t / 0.62, 1.6) : 0, skirt = Math.pow(1 - t * t, 1.5);
        return H * (0.35 * skirt + 0.65 * cone) * (0.94 + 0.1 * ridged(x, z, 180)) + 0.05 * H * (ridged(x, z, 90) - 0.35) * smoothstep(1, 0.5, t) * smoothstep(0, 0.3, t);
      }
      case "ridges": {
        const spine = 0.55 + 0.45 * NB.n2(a * 1.6 + m.id % 97, 0.5), cross = Math.pow(1 - c * c, 1.4), env = smoothstep(1, 0.82, Math.abs(a));
        return Math.max(0, H * env * spine * cross * smoothstep(1, 0.8, t) * (0.86 + 0.14 * ridged(x, z, 260))); // the footprint is the ellipse, so the profile must reach 0 there
      }
      case "horn": {
        const arms = 1 + 0.22 * Math.cos(3 * (th - m.theta)) * smoothstep(0.8, 0.2, t);
        const bowl = 0.22 * smoothstep(0.25, 0.4, t) * smoothstep(0.75, 0.55, t) * (0.5 - 0.5 * Math.cos(3 * (th - m.theta)));
        const q = t * m.R * Math.sin(th - m.valleyTh), uValley = 1 - smoothstep(U_FLOOR * U_HALF_WIDTH * m.R, U_WALL * U_HALF_WIDTH * m.R, Math.abs(q)); // a glacier's trough: flat floor, steep walls, down one side only
        const trough = 1 - U_DEPTH * uValley * smoothstep(0, 0.5, Math.cos(th - m.valleyTh)) * smoothstep(0.08, 0.3, t);
        return Math.max(0, H * (Math.pow(1 - t, 1.1) * arms - bowl) * trough * (0.94 + 0.12 * ridged(x, z, 200)));
      }
      case "mesa": {
        const tw = t * (1 + 0.14 * NA.n2(x / 70, z / 70)), skirt = 0.34 * (1 - tw) * (1 - tw), cap = smoothstep(0.6, 0.53, tw);
        return tw >= 1 ? 0 : H * (skirt + 0.66 * cap) * (1 - 0.06 * t * t) * (1 + 0.03 * NA.n2(x / 25, z / 25)) * smoothstep(1, 0.9, t);
      }
      case "dome": {
        const f = Math.min(Math.pow(1 - Math.pow(t, 2.4), 0.5), (1 - t) * m.R * Math.tan(DOME_MAX_ANGLE * Math.PI / 180) / H);
        return H * f * (0.97 + 0.03 * ridged(x, z, 40));
      }
      case "spires": {
        const env = smoothstep(1, 0.55, t), baseBump = 0.25 * H * Math.pow(1 - t * t, 1.5);
        return baseBump + pillars(m, x, z, env);
      }
      case "rounded": {
        const lumps = 0.72 + 0.28 * (0.5 + 0.5 * NB.n2(a * 2.2 + m.id % 97, c * 2.2));
        return H * Math.pow(1 - t * t, 1.5) * lumps * (0.88 + 0.24 * ridged(x, z, 240));
      }
      case "range": {
        const pk = Math.pow(0.5 + 0.5 * Math.cos(Math.PI * m.peaks * a + m.phase), 0.7) * 0.55 + 0.45; // summits and the passes between (a pass keeps 45% of the crest height)
        const jitter = 0.8 + 0.4 * NB.n2(a * 2 + m.id % 97, 3.3), cross = Math.pow(Math.max(0, 1 - c * c), 1.2), env = smoothstep(1, 0.75, Math.abs(a));
        const apron = 0.12 * Math.pow(1 - t * t, 1.5); // foothills ramping up to the chain
        const teeth = m.alpine ? TEETH_SHARE * pillars(m, x, z, env * smoothstep(0.55, 0.85, cross) * smoothstep(0.55, 0.9, pk)) : 0;
        return Math.max(0, H * (env * pk * jitter * cross * (0.85 + 0.2 * ridged(x, z, 200)) + apron) + teeth);
      }
      case "plateau": return plateauUplift(m, x, z, t);
      case "buttes": {
        const env = smoothstep(1, 0.5, t);
        return H * 0.18 * Math.pow(1 - t * t, 1.5) + butteField(m, x, z, env);
      }
      case "terraced": {
        const s = Math.pow(1 - t * t, 1.2) * (0.92 + 0.16 * ridged(x, z, 200)) * m.steps, k = Math.floor(s);
        return H * (k + smoothstep(0.7, 1, s - k)) / m.steps;
      }
      case "volcano": return volcanoUplift(m, x, z, dx, dz, t);
      case "giant": {
        const arms = 1 + 0.28 * Math.cos(3 * (th - m.theta)) * smoothstep(0.9, 0.25, t), tt = t / arms;
        return tt >= 1 ? 0 : H * Math.pow(1 - tt, 1.25) * (0.94 + 0.09 * ridged(x, z, 700)) + 0.04 * H * (ridged(x, z, 320) - 0.35) * smoothstep(1, 0.4, t) * smoothstep(0, 0.2, t);
      }
    }
    return 0;
  }

  /**
   * Pure function of its inputs. A plateau's uplift: a flat top (1), a caprock cliff band, and a talus apron down to 0; where the massif has a gorge, a winding cut through the top that ends in the apron.
   * Example: plateauUplift(m, x, z, 0.2) is about m.H on the top, plateauUplift(m, x, z, 1) is 0.
   */
  function plateauUplift(m, x, z, t0) {
    const t = t0 * (1 + 0.08 * NA.n2(x / 200, z / 200)), plat = smoothstep(0.72, 0.5, t);
    const talus = 0.42 * Math.pow(clamp((1 - Math.max(t, 0.5)) / 0.5, 0, 1), 1.5);
    let u = m.H * (talus + (1 - talus) * plat) * (1 + 0.02 * NA.n2(x / 40, z / 40)) * smoothstep(1, 0.9, t0);
    if (m.gorge) {
      const wx = x + 40 * NB.n2(x / 120, z / 120), wz = z + 40 * NB.n2(z / 120 + 99, x / 120);
      const v = Math.abs(NA.n2(wx / GORGE_SCALE + m.gorgeSalt, wz / GORGE_SCALE)), cut = 1 - smoothstep(GORGE_FLOOR, GORGE_RIM, v);
      const bed = GORGE_BED * m.H;
      u -= Math.max(0, u - bed) * cut * smoothstep(0.85, 0.55, t0);
    }
    return Math.max(0, u);
  }

  /** Pure function of its inputs. Height of a butte field at a point, blocks: flat-topped buttes (cap, then a talus skirt) on a grid of cells, at most one in each. Example: butteField(m, x, z, 1) is 0 between buttes. */
  function butteField(m, x, z, env) {
    const px = Math.floor(x / BUTTE_CELL), pz = Math.floor(z / BUTTE_CELL);
    let best = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const h = hash3(m.pillarSalt, px + i, pz + j, 4106);
      if (rand01(h) >= BUTTE_CHANCE * env) continue;
      const r2 = rng(h), cx = (px + i + 0.25 + 0.5 * r2()) * BUTTE_CELL, cz = (pz + j + 0.25 + 0.5 * r2()) * BUTTE_CELL, Rb = between(r2, ...BUTTE_R), Hb = m.H * between(r2, ...BUTTE_H);
      const rr = Math.hypot(x - cx, z - cz) / Rb;
      if (rr >= 1) continue;
      best = Math.max(best, Hb * (0.55 * smoothstep(1, 0.5, rr) + 0.45 * Math.pow(1 - rr, 1.6)));
    }
    return best;
  }

  /** Pure function of its inputs. A volcano's uplift: a concave cone with radial gullies, a crater with a raised rim, and side cones. */
  function volcanoUplift(m, x, z, dx, dz, t) {
    const th = Math.atan2(dz, dx), gully = 1 - 0.045 * smoothstep(0.1, 0.6, t) * (0.5 + 0.5 * Math.sin(th * 23 + 3 * NA.n2(x / 120, z / 120)));
    const rim = m.craterR * CRATER_RIM_SHARE / m.R; // the cone is cut flat at the crater's rim, so a bowl sunk in it has a rim higher than its floor
    let u = m.H * Math.pow(1 - Math.max(t, rim), VOLCANO_PROFILE) * gully;
    const dc = Math.hypot(dx, dz) / m.craterR;
    if (dc < 1.6) u += 0.02 * m.H * Math.exp(-(((dc - CRATER_RIM_SHARE) / 0.35) ** 2)) - m.craterDepth * smoothstep(CRATER_RIM_SHARE, 0.35, dc);
    for (const k of m.cones) {
      const d = Math.hypot(x - k.x, z - k.z) / k.R;
      if (d < 1) u += k.H * Math.pow(1 - d, 1.5) - 0.2 * k.H * smoothstep(0.25, 0.05, d);
    }
    return Math.max(0, u);
  }

  /**
   * Query. The massif a point belongs to, with its numbers there, or null on open land.
   *
   * @param {number} x @param {number} z - world position
   * @param {number} ground - the ground height here before mountains, blocks (the tree line is measured from it)
   * @returns {{m: object, up: number, w: number, o: number, tree: number}|null} m: the massif; up: uplift in blocks; w: stair weight 0..1;
   *   o: bed offset in blocks (the dip and folds of the beds); tree: height of the tree line in blocks
   */
  function at(x, z, ground) {
    let best = null, up = 0;
    for (const grid of grids) {
      const m = cellOf(grid, Math.floor(x / grid.size), Math.floor(z / grid.size));
      if (!m) continue;
      const dx = x - m.cx, dz = z - m.cz, reach = m.R + m.warp;
      if (dx * dx + dz * dz >= reach * reach) continue;
      const u = uplift(m, x, z);
      if (u > up) { up = u; best = m; }
    }
    if (!best) return null;
    const m = best, dx = x - m.cx, dz = z - m.cz;
    const w = m.rocky * smoothstep(LEDGE_FROM, LEDGE_FULL, up);
    const o = m.dipX * dx + m.dipZ * dz + m.foldA * Math.sin(2 * Math.PI * (dx * m.foldKx + dz * m.foldKz));
    return {m, up, w, o, tree: ground + m.treeShare * m.H};
  }

  /** Query. Every massif whose centre lies in a box [x0, z0, x1, z1] (for tests, maps and the field guide). */
  function massifsIn([x0, z0, x1, z1]) {
    const found = [];
    for (const grid of grids)
      for (let iz = Math.floor(z0 / grid.size) - 1; iz <= Math.floor(z1 / grid.size) + 1; iz++) for (let ix = Math.floor(x0 / grid.size) - 1; ix <= Math.floor(x1 / grid.size) + 1; ix++) {
        const m = cellOf(grid, ix, iz);
        if (m && m.cx >= x0 && m.cx <= x1 && m.cz >= z0 && m.cz <= z1) found.push(m);
      }
    return found;
  }

  return {at, massifsIn};
}

/** Pure function. The height of the ground with weathering: the smooth ground plus the stair of its beds. @example weathered(60, {w: 0, o: 0, m: {P: 12, id: 1}}) // 60 */
export const weathered = (smooth, rel) => smooth + ledge(smooth - rel.o, rel.m.P, rel.w, rel.m.id);
