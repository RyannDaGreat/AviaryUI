/**
 * The shape of the Crystal Geode Hall (geode_hall.js): a hollow crystal sphere. One huge dome (a hall 200 to 260 blocks across and 120 high) with a bowl floor, a raised dais in the
 * middle and a crystal tree on it, enormous crystal spears standing on the floor and hanging from the roof, three tunnels in through the rock, and a sealed vault on the dais.
 *
 * Everything here is a pure function of a lens (the biome's blob: where it is, how big, its hash) and a world cell, so any slab of the world draws the same hall. Heights are RELATIVE to
 * the lens middle (`mid`), except where a name says "abs".
 *
 * Section of the hall through its middle (not to scale):
 *
 *            _.-'' beams  `'-._                 H = the heart (octahedron prism) on the tree, the apex shaft above it
 *         ,'      \  |  /      `.                T = the tree: trunk, six branches, roots
 *        /    |     \ H /    |    \              | = giant spears, from the floor and hanging from the roof
 *       |     |     /\T/\    |     |             V = the vault on the dais, sealed with Resonant Seal
 *   ====+===== \___/  | |  \___/ =====+====     = = the gates (tunnels) through the rock to the rim of the lens
 *        `.__       ._|V|_.       __.'
 *             `-.._________..-'
 */
import {clamp, hash3, lerp, rand01, smoothstep} from "../../noise.js";

/** The six crystal hues of the game, in the order a hue index counts them (amber 0 .. jade 5). */
export const HUES = ["amber", "teal", "rose", "violet", "azure", "jade"];

/** Numbers of the hall, in blocks unless said. */
export const D = {
  domeShare: 0.7, // dome radius as a share of the lens radius: the rest of the lens is the rock round it, with the gates (the warp bends the rim by up to 36 blocks)
  roofHeight: 96, floorDepth: 26, // height of the roof over the lens middle at the centre, and depth of the bowl under it
  floorNoise: 2.2, roofNoise: 3, noiseScale: 24, // roughness of the floor and the roof (blocks) and the scale of that noise
  daisR: 26, daisEase: 12, daisTop: -17, // the dais: radius of the flat top, the width it eases over, its height (the bowl is -26 in the middle)
  gates: 3, gateHalf: 3.5, gateFloor: -1, gateRoof: 6, gateFrom: 0.92, gateTo: 0.965, // tunnels in: count, half width, floor and roof, where they run (share of dome radius, share of lens radius)
  trunkHeight: 62, crownHeight: 68, crownR: 9.5, crownStretch: 1.6, // the tree: height of the trunk top and of the crown's middle over the dais, the crown's radius and how much taller than wide it is
  vaultR: 16, // the vault stands this far from the heart
  songLength: 5, // notes of the heart's song
};

const TAU = 2 * Math.PI;
/** Salts of the hall's own hash rolls. */
const SALT = {angles: 30, spear: 31, hue: 32, song: 33};

/**
 * Pure function. The angles of a lens's set pieces from its hash: three gates a third of a turn apart, the vault halfway between two of them, the tree's first branch.
 *
 * @param {number} h - the lens hash
 * @returns {{gates: number[], vault: number, branch: number}} radians
 * @example anglesOf(7).gates.length // 3
 * @example Math.abs(anglesOf(7).vault - anglesOf(7).gates[0] - Math.PI / 3) < 1e-9 // true
 */
export function anglesOf(h) {
  const roll = k => rand01(hash3(h, SALT.angles, k, 7)), g0 = roll(0) * TAU;
  return {gates: Array.from({length: D.gates}, (_, k) => g0 + k * TAU / D.gates), vault: g0 + TAU / D.gates / 2, branch: roll(1) * TAU};
}

/**
 * Pure function. A lens of the hall from its blob: the middle of the hall (a cell and the centre of that cell), its radius and the dome's, its middle height.
 *
 * @param {{x: number, z: number, r: number, y: number, h: number}} blob - x, z: the real (unwarped) middle
 * @returns {{x: number, z: number, cx: number, cz: number, r: number, domeR: number, mid: number, h: number, A: object}}
 * @example makeLens({x: 10.3, z: -4.6, r: 160, y: -250, h: 7}).domeR // 112
 * @example makeLens({x: 10.3, z: -4.6, r: 160, y: -250, h: 7}).x // 10.5
 */
export const makeLens = ({x, z, r, y, h}) => ({x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5, cx: Math.floor(x), cz: Math.floor(z), r, domeR: r * D.domeShare, mid: Math.round(y), h, A: anglesOf(h)});

/** Pure function. The horizontal distance from the middle of the hall to the centre of a cell. @example distance({x: 0.5, z: 0.5}, 3, 4) // 5 */
export const distance = (lens, x, z) => Math.hypot(x + 0.5 - lens.x, z + 0.5 - lens.z);

/** Pure function. How round the dome is at a distance: 1 in the middle, 0 at the wall, null outside. @example roundness({domeR: 100}, 0) // 1 @example roundness({domeR: 100}, 60) // 0.8 @example roundness({domeR: 100}, 100) // null */
export const roundness = (lens, d) => d >= lens.domeR ? null : Math.sqrt(1 - (d / lens.domeR) ** 2);

/**
 * Pure function of the noise. The first air cell of the bowl floor at a cell (relative to the lens middle), or null outside the dome. The bowl is deepest in the middle, rises to the wall,
 * and the dais lies flat in the middle of it.
 *
 * @param {object} lens @param {number} x @param {number} z - world cell @param {(x: number, z: number) => number} n2 - 2D noise in [-1, 1]
 * @returns {number|null}
 * @example floorRel({x: 0.5, z: 0.5, domeR: 100}, 0, 0, () => 0) // -17 (the dais)
 * @example floorRel({x: 0.5, z: 0.5, domeR: 100}, 60, 0, () => 0) // -21
 * @example floorRel({x: 0.5, z: 0.5, domeR: 100}, 150, 0, () => 0) // null
 */
export function floorRel(lens, x, z, n2) {
  const d = distance(lens, x, z), q = roundness(lens, d);
  if (q === null) return null;
  const dais = 1 - smoothstep(D.daisR, D.daisR + D.daisEase, d);
  const wild = -D.floorDepth * q + D.floorNoise * n2(x / D.noiseScale, z / D.noiseScale) * (1 - dais);
  return Math.round(lerp(wild, D.daisTop, dais));
}

/**
 * Pure function of the noise. The last air cell of the dome roof at a cell (relative to the lens middle), or null outside the dome. Round on top, steep at the wall.
 *
 * @param {object} lens @param {number} x @param {number} z @param {(x: number, z: number) => number} n2
 * @returns {number|null}
 * @example roofRel({x: 0.5, z: 0.5, domeR: 100}, 0, 0, () => 0) // 96
 * @example roofRel({x: 0.5, z: 0.5, domeR: 100}, 60, 0, () => 0) // 77
 */
export function roofRel(lens, x, z, n2) {
  const q = roundness(lens, distance(lens, x, z));
  return q === null ? null : Math.round((D.roofHeight + D.roofNoise * n2(x / D.noiseScale + 50, z / D.noiseScale)) * q);
}

/**
 * Pure function. The gate tunnel a cell lies in, or null: a straight box tunnel from the dome wall out to the rim of the lens along each gate angle.
 *
 * @param {object} lens @param {number} x @param {number} z
 * @returns {{floor: number, roof: number}|null}
 * @example gateAt({x: 0.5, z: 0.5, domeR: 100, r: 150, A: {gates: [0]}}, 120, 0) // {floor: -1, roof: 6}
 * @example gateAt({x: 0.5, z: 0.5, domeR: 100, r: 150, A: {gates: [0]}}, 120, 20) // null
 */
export function gateAt(lens, x, z) {
  const dx = x + 0.5 - lens.x, dz = z + 0.5 - lens.z, d = Math.hypot(dx, dz);
  if (d < lens.domeR * D.gateFrom || d > lens.r * D.gateTo) return null;
  for (const a of lens.A.gates) if (dx * Math.cos(a) + dz * Math.sin(a) > 0 && Math.abs(-dx * Math.sin(a) + dz * Math.cos(a)) < D.gateHalf) return {floor: D.gateFloor, roof: D.gateRoof};
  return null;
}

/**
 * Pure function of the noise. The air of a column: [floor, roof] relative to the lens middle (floor = first air cell, roof = last), the dome and the gate tunnels joined, or null for rock.
 *
 * @param {object} lens @param {number} x @param {number} z @param {(x: number, z: number) => number} n2
 * @returns {{floor: number, roof: number}|null}
 * @example columnAir({x: 0.5, z: 0.5, domeR: 100, r: 150, A: {gates: []}}, 0, 0, () => 0) // {floor: -17, roof: 96}
 * @example columnAir({x: 0.5, z: 0.5, domeR: 100, r: 150, A: {gates: []}}, 140, 0, () => 0) // null
 */
export function columnAir(lens, x, z, n2) {
  const f = floorRel(lens, x, z, n2), g = gateAt(lens, x, z);
  if (f === null) return g;
  const roof = roofRel(lens, x, z, n2);
  return g ? {floor: Math.min(f, g.floor), roof: Math.max(roof, g.roof)} : {floor: f, roof};
}

/* ---------- the spears ---------- */

/** The spear classes: grid cell (blocks), the share of cells that hold one, radius and height ranges (blocks), the share that hang from the roof, and the clear radius round the heart. */
export const SPEARS = [
  {cell: 19, share: 0.5, radius: [3, 6], height: [28, 74], hang: 0.2, keep: D.daisR + 9},
  {cell: 7, share: 0.35, radius: [1.3, 2.4], height: [6, 17], hang: 0.25, keep: D.daisR + 2},
];
/** A spear leans at most this share of its height, its section narrows by TAPER over TIP_FROM of its length and then runs to a point, and floor spears only stand inside this share of the dome radius (hanging ones inside the second). */
const LEAN = 0.25, TAPER = 0.35, TIP_FROM = 0.75, FLOOR_REACH = 0.86, ROOF_REACH = 0.8;
/** A spear starts this many cells inside the rock so its foot is buried. */
const BURY = 2;
/** Spears keep this many blocks clear of the vault's middle. */
const VAULT_CLEAR = 8;

/**
 * Pure function. The hue index of a zone from a noise value in [-1, 1]: the hall is zoned in six colours as a geode is.
 *
 * @param {number} n - noise in [-1, 1] @returns {number} 0..5
 * @example hueZone(-1) // 0
 * @example hueZone(0) // 3
 * @example hueZone(1) // 5
 */
export const hueZone = n => clamp(Math.floor((n + 1) / 2 * HUES.length), 0, HUES.length - 1);

/**
 * Pure function of the noise. The spears whose base lies in the rectangle grown by their reach: standing on the floor or hanging from the roof of the dome, in the zone colour (one in five wears the next colour).
 *
 * @param {number} seed @param {object} lens @param {{x0: number, z0: number, x1: number, z1: number}} rect - world cells
 * @param {(x: number, z: number) => number} n2 - 2D noise in [-1, 1] @param {(x: number, z: number) => number} zone - hue noise in [-1, 1]
 * @returns {{x: number, z: number, y0: number, dir: number, r: number, h: number, lx: number, lz: number, hue: number}[]} `dir` 1 stands (grows up from y0), -1 hangs
 */
export function spearsNear(seed, lens, rect, n2, zone) {
  const out = [], vault = vaultAt(lens);
  SPEARS.forEach((cls, ci) => {
    const reach = cls.radius[1] + LEAN * cls.height[1] + 1;
    for (let iz = Math.floor((rect.z0 - reach) / cls.cell); iz <= Math.floor((rect.z1 + reach) / cls.cell); iz++) for (let ix = Math.floor((rect.x0 - reach) / cls.cell); ix <= Math.floor((rect.x1 + reach) / cls.cell); ix++) {
      const h = hash3(seed + SALT.spear, ix, ci, iz), roll = k => rand01(hash3(h, k, 0, 1));
      if (roll(0) >= cls.share) continue;
      const x = Math.floor((ix + roll(1)) * cls.cell), z = Math.floor((iz + roll(2)) * cls.cell), d = distance(lens, x, z), dir = roll(3) < cls.hang ? -1 : 1;
      if (d < cls.keep || d > lens.domeR * (dir > 0 ? FLOOR_REACH : ROOF_REACH) || Math.hypot(x + 0.5 - vault.x, z + 0.5 - vault.z) < VAULT_CLEAR) continue;
      const edge = dir > 0 ? floorRel(lens, x, z, n2) : roofRel(lens, x, z, n2);
      const height = lerp(cls.height[0], cls.height[1], roll(4)) * (dir > 0 ? 1 : 0.7), tilt = roll(5) * TAU, lean = LEAN * height * roll(6);
      const hue = rand01(hash3(h, SALT.hue, 0, 1)) < 0.2 ? (hueZone(zone(x, z)) + 1) % HUES.length : hueZone(zone(x, z));
      out.push({x: x + 0.5, z: z + 0.5, y0: lens.mid + edge - dir * BURY, dir, r: lerp(cls.radius[0], cls.radius[1], roll(7)), h: height + BURY, lx: Math.cos(tilt) * lean, lz: Math.sin(tilt) * lean, hue});
    }
  });
  return out;
}

/**
 * Pure function. Whether a cell centre lies inside a spear: a hexagonal prism that narrows a little along its length (TAPER), then runs to a point over its last quarter, leaning.
 *
 * @param {{x: number, z: number, y0: number, dir: number, r: number, h: number, lx: number, lz: number}} s @param {number} cx @param {number} cy @param {number} cz - the cell's centre
 * @returns {boolean}
 * @example spearHas({x: 0.5, z: 0.5, y0: 0, dir: 1, r: 4, h: 40, lx: 0, lz: 0}, 0.5, 20.5, 0.5) // true
 * @example spearHas({x: 0.5, z: 0.5, y0: 0, dir: 1, r: 4, h: 40, lx: 0, lz: 0}, 5.5, 20.5, 0.5) // false
 * @example spearHas({x: 0.5, z: 0.5, y0: 0, dir: 1, r: 4, h: 40, lx: 0, lz: 0}, 0.5, 45.5, 0.5) // false (over the tip)
 */
export function spearHas(s, cx, cy, cz) {
  const u = s.dir * (cy - s.y0) / s.h;
  if (u < 0 || u >= 1) return false;
  const a = cx - s.x - s.lx * u, b = cz - s.z - s.lz * u, hex = Math.max(Math.abs(b), 0.866 * Math.abs(a) + 0.5 * Math.abs(b));
  const radius = u < TIP_FROM ? s.r * (1 - TAPER * u) : s.r * (1 - TAPER * TIP_FROM) * (1 - u) / (1 - TIP_FROM);
  return hex <= radius;
}

/**
 * Pure function. The box of cells a spear can touch: [x0, y0, z0, x1, y1, z1], inclusive.
 *
 * @example spearBox({x: 0.5, z: 0.5, y0: 0, dir: 1, r: 4, h: 40, lx: 3, lz: 0}) // [-4, 0, -4, 7, 39, 4]
 */
export function spearBox(s) {
  const reach = Math.ceil(s.r), ya = s.y0, yb = s.y0 + s.dir * (s.h - 1);
  return [Math.floor(s.x - reach + Math.min(0, s.lx)), Math.min(ya, yb), Math.floor(s.z - reach + Math.min(0, s.lz)), Math.floor(s.x + reach + Math.max(0, s.lx)), Math.max(ya, yb), Math.floor(s.z + reach + Math.max(0, s.lz))];
}

/* ---------- the tree ---------- */

/** Radii (blocks, base then end) of the trunk, a branch, a twig and a root; the fruit at a branch tip (radius, how much taller than wide, height over the tip); how far a twig climbs. */
const TRUNK_R = [8, 4], BRANCH_R = [3.6, 2.2], TWIG_R = [2, 0.8], ROOT_R = [3.4, 1.6], FRUIT_R = 4.6, FRUIT_STRETCH = 1.5, FRUIT_LIFT = 3, TWIG_RISE = 14;

/** Height of the top of the dais (first air cell) over the world: the tree and the vault stand on it. @example daisAbs({mid: -250}) // -267 */
export const daisAbs = lens => lens.mid + D.daisTop;

/**
 * Pure function. The parts of the crystal tree of a lens, as capsules (a segment with a radius at each end) and the crown (an octahedron stretched tall). Blocks: "heart" (the glassy heart crystal) or a hue index.
 * The trunk and the roots are heart crystal; the six branches are one hue each, with a lump of the same hue at the tip; the crown is heart crystal.
 *
 * @param {object} lens @returns {({kind: "cap", a: number[], b: number[], ra: number, rb: number, block: string|number}|{kind: "oct", c: number[], R: number, stretch: number, block: string})[]} points are [x, y, z] in world cells (abs)
 * @example treeParts({x: 0.5, z: 0.5, mid: -250, A: {branch: 0}}).filter(p => p.kind === "oct").length // 7
 * @example treeParts({x: 0.5, z: 0.5, mid: -250, A: {branch: 0}}).filter(p => p.kind === "cap").length // 19
 */
export function treeParts(lens) {
  const y = daisAbs(lens), P = (dx, dy, dz) => [lens.x + dx, y + dy, lens.z + dz], parts = [];
  parts.push({kind: "cap", a: P(0, -3, 0), b: P(0, D.trunkHeight, 0), ra: TRUNK_R[0], rb: TRUNK_R[1], block: "heart"});
  for (let k = 0; k < HUES.length; k++) {
    const th = lens.A.branch + k * TAU / HUES.length, up = 14 + (k % 3) * 9, el = 0.5 + 0.1 * (k % 2), len = 26 + 4 * (k % 2);
    const dx = Math.cos(th) * len * Math.cos(el), dz = Math.sin(th) * len * Math.cos(el), dy = len * Math.sin(el), tip = P(dx, up + dy, dz);
    parts.push({kind: "cap", a: P(0, up, 0), b: tip, ra: BRANCH_R[0], rb: BRANCH_R[1], block: k});
    parts.push({kind: "oct", c: P(dx * 1.1, up + dy + FRUIT_LIFT, dz * 1.1), R: FRUIT_R, stretch: FRUIT_STRETCH, block: k}); // the fruit: a faceted crystal of the branch's hue at its tip
    parts.push({kind: "cap", a: P(dx * 0.5, up + dy * 0.5, dz * 0.5), b: P(dx * 0.75, up + dy * 0.5 + TWIG_RISE, dz * 0.75), ra: TWIG_R[0], rb: TWIG_R[1], block: k}); // a twig that climbs from the branch's middle
    const rt = th + TAU / HUES.length / 2;
    parts.push({kind: "cap", a: P(0, 9, 0), b: P(Math.cos(rt) * 15, -1, Math.sin(rt) * 15), ra: ROOT_R[0], rb: ROOT_R[1], block: "heart"}); // a root
  }
  parts.push({kind: "oct", c: P(0, D.crownHeight, 0), R: D.crownR, stretch: D.crownStretch, block: "heart"});
  return parts;
}

/**
 * Pure function. Whether a cell centre lies in a tree part.
 *
 * @param {object} p - a treeParts entry @param {number} px @param {number} py @param {number} pz
 * @returns {boolean}
 * @example partHas({kind: "cap", a: [0, 0, 0], b: [0, 10, 0], ra: 3, rb: 3, block: "heart"}, 2, 5, 0) // true
 * @example partHas({kind: "cap", a: [0, 0, 0], b: [0, 10, 0], ra: 3, rb: 3, block: "heart"}, 4, 5, 0) // false
 * @example partHas({kind: "oct", c: [0, 0, 0], R: 8, stretch: 2, block: "heart"}, 0, 12, 0) // true
 */
export function partHas(p, px, py, pz) {
  if (p.kind === "oct") return Math.abs(px - p.c[0]) + Math.abs(pz - p.c[2]) + Math.abs(py - p.c[1]) / p.stretch <= p.R;
  const ab = [p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]], ap = [px - p.a[0], py - p.a[1], pz - p.a[2]];
  const t = clamp((ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2), 0, 1), r = lerp(p.ra, p.rb, t);
  return (ap[0] - ab[0] * t) ** 2 + (ap[1] - ab[1] * t) ** 2 + (ap[2] - ab[2] * t) ** 2 <= r * r;
}

/**
 * Pure function. The box of cells a tree part can touch: [x0, y0, z0, x1, y1, z1], inclusive.
 *
 * @example partBox({kind: "cap", a: [0, 0, 0], b: [0, 10, 0], ra: 3, rb: 2, block: "heart"}) // [-3, -3, -3, 3, 13, 3]
 */
export function partBox(p) {
  if (p.kind === "oct") return [Math.floor(p.c[0] - p.R), Math.floor(p.c[1] - p.R * p.stretch), Math.floor(p.c[2] - p.R), Math.ceil(p.c[0] + p.R), Math.ceil(p.c[1] + p.R * p.stretch), Math.ceil(p.c[2] + p.R)];
  const m = Math.ceil(Math.max(p.ra, p.rb)), axes = [0, 1, 2];
  return [...axes.map(i => Math.floor(Math.min(p.a[i], p.b[i]) - m)), ...axes.map(i => Math.ceil(Math.max(p.a[i], p.b[i]) + m))];
}

/* ---------- the beams ---------- */

/** The beams: elevation under the horizon of each (radians, hue 0 to 5), the step along a ray (blocks), and where a ray starts (blocks from the crown's middle, outside the crown). */
const BEAM_DIP = [0.42, 0.3, 0.5, 0.36, 0.26, 0.46], BEAM_PLUS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], BEAM_STEP = 0.45, BEAM_START = D.crownR + 2;

/**
 * Pure function of the noise. The cells of the six colour beams that leave the crown, and of the white shaft that falls into it from the roof: `[x, y, z, hue]` (abs cells), hue -1 for the shaft.
 * Each beam runs from the crown until it meets the floor or leaves the dome, and is a plus of seven cells across (only air cells are drawn, so it is cut by the rock).
 *
 * @param {object} lens @param {(x: number, z: number) => number} n2
 * @returns {number[][]}
 */
export function beamCells(lens, n2) {
  const seen = new Set(), out = [], crown = [lens.x, daisAbs(lens) + D.crownHeight, lens.z];
  const add = (x, y, z, hue) => { const key = `${x},${y},${z}`; if (!seen.has(key)) { seen.add(key); out.push([x, y, z, hue]); } };
  HUES.forEach((_, hue) => {
    const th = lens.A.branch + hue * TAU / HUES.length + TAU / HUES.length / 2, dip = BEAM_DIP[hue], dx = Math.cos(th) * Math.cos(dip), dz = Math.sin(th) * Math.cos(dip), dy = -Math.sin(dip);
    for (let t = BEAM_START; ; t += BEAM_STEP) {
      const x = Math.floor(crown[0] + dx * t), y = Math.floor(crown[1] + dy * t), z = Math.floor(crown[2] + dz * t), air = columnAir(lens, x, z, n2);
      if (!air || y < lens.mid + air.floor || y > lens.mid + air.roof) break;
      add(x, y, z, hue);
      for (const [ax, ay, az] of BEAM_PLUS) add(x + ax, y + ay, z + az, hue); // the ray is a plus, not a thread: it reads from across the hall
    }
  });
  const roof = lens.mid + roofRel(lens, lens.cx, lens.cz, n2);
  for (let y = Math.ceil(crown[1] + D.crownR * D.crownStretch); y <= roof; y++) add(lens.cx, y, lens.cz, -1);
  return out;
}

/* ---------- the vault ---------- */

/** Pure function. The middle of the vault (world x, z centre of its cell): on the dais, VAULT_R from the heart toward the vault angle. @example vaultAt({x: 0.5, z: 0.5, A: {vault: 0}}) // {x: 16.5, z: 0.5, cx: 16, cz: 0} */
export function vaultAt(lens) {
  const cx = Math.round(lens.x - 0.5 + Math.cos(lens.A.vault) * D.vaultR), cz = Math.round(lens.z - 0.5 + Math.sin(lens.A.vault) * D.vaultR);
  return {x: cx + 0.5, z: cz + 0.5, cx, cz};
}

/**
 * Pure function. The cells of the vault: a hoard chest on the dais floor inside a cage of Resonant Seal (every other cell of a 3 x 3 x 3 box), with a post of violet crystal at each corner of a 7 x 7 square.
 *
 * @returns {[number, number, number, string][]} [dx, dy, dz, block key], relative to the chest cell (dy 0 is the first air cell over the dais)
 * @example vaultCells().filter(c => c[3] === "hoard_chest").length // 1
 * @example vaultCells().filter(c => c[3] === "resonant_seal").length // 26
 */
export function vaultCells() {
  const POST_HEIGHT = 9; // taller than the cage (3), so the vault shows from across the dais
  const cells = [];
  for (let dy = 0; dy < 3; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) cells.push([dx, dy, dz, dx || dy || dz ? "resonant_seal" : "hoard_chest"]);
  for (const sx of [-3, 3]) for (const sz of [-3, 3]) for (let dy = 0; dy < POST_HEIGHT; dy++) cells.push([sx, dy, sz, "giant_crystal_violet"]);
  return cells;
}

/* ---------- the song ---------- */

/**
 * Pure function. The heart's song: `length` hue indexes, always at least three different hues, a pure function of the lens hash.
 *
 * @param {number} h - the lens hash @param {number} [length]
 * @returns {number[]}
 * @example songOf(7).length // 5
 * @example new Set(songOf(7)).size >= 3 // true
 * @example songOf(7).join() === songOf(7).join() // true
 */
export function songOf(h, length = D.songLength) {
  const song = Array.from({length}, (_, k) => Math.floor(rand01(hash3(h, SALT.song, k, 3)) * HUES.length));
  if (new Set(song).size < 3) { song[1] = (song[0] + 2) % HUES.length; song[3] = (song[0] + 4) % HUES.length; }
  return song;
}

/** The pitch of each hue: a major pentatonic scale over one octave (a share of the base note), so any strike makes music and no two hues clash. */
export const PITCH = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2];
