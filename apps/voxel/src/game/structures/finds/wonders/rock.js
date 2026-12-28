/**
 * Stone wonders: the falling arch (a natural arch with a pond on top and a waterfall through the opening), the colossus hand (a giant
 * stone hand rising from the ground) and the salt spiral (a twisting tower of salt with lamps on its fins).
 */
import {ID, BIOME, columnPlan, localFrame, toLocal, turnsOf, unit, valueNoise, rockPalette, rockAt, biomeOf, footing, settle, clearSoft, poolPart, stampTube, stampEllipsoid, mix} from "./shared.js";

/* ---------------- falling arch ---------------- */

const ARCH = {
  reach: 30, half: 17, hole: 9, crown: 26, holeHeight: 17, plateau: 4, thick: 4, thickGrow: 2.5, thickNoise: 1.5, roundDrop: 4, undersideDrop: 2,
  pond: 2, shaft: [0, 1], poolRadius: 3.5, poolBlend: 3, poolDepth: 2, vineShare: 0.18, vineMax: 4,
};

/**
 * Pure function. Height of the arch's outer top (above the ground) at a distance from the middle of its span: flat on the crown, then an ellipse.
 *
 * @param {number} au - |u|
 * @example archTop(0, ARCH) // 26
 * @example archTop(17, ARCH) // 0
 */
export function archTop(au, A = ARCH) {
  const t = Math.max(0, au - A.plateau) / (A.half - A.plateau);
  return A.crown * Math.sqrt(Math.max(0, 1 - t * t));
}

/**
 * Pure function. Height of the underside of the opening at a distance from the middle, or null outside the opening.
 *
 * @example archOpening(0, ARCH) // 17
 * @example archOpening(9, ARCH) // null
 */
export const archOpening = (au, A = ARCH) => au >= A.hole ? null : A.holeHeight * Math.sqrt(1 - (au / A.hole) ** 2);

/** Query. Plans the falling arch. */
function planArch(gen, spec) {
  const A = ARCH, L = spec.L, rot = turnsOf(spec), frame = localFrame(spec, rot), palette = rockPalette(biomeOf(gen, spec));
  const shaftCells = A.shaft.flatMap(u => A.shaft.map(v => [frame.wx(u, v), frame.wz(u, v)]));
  /** Pure function. Whether a world cell is one of the four cells of the waterfall shaft. */
  const isShaft = (x, z) => shaftCells.some(c => c[0] === x && c[1] === z);
  const pool = [shaftCells.reduce((s, c) => s + c[0], 0) / shaftCells.length, shaftCells.reduce((s, c) => s + c[1], 0) / shaftCells.length];
  const crownY = L + A.crown;
  /** Command. Draws the cell (x, z) of the wonder. */
  const drawCell = (b, x, z) => {
    const [u, v] = toLocal(x - spec.x, z - spec.z, rot), au = Math.abs(u);
    if (au > A.half) return;
    const thick = A.thick + A.thickGrow * au / A.half + A.thickNoise * valueNoise(spec, 40, x, z, 6), av = Math.abs(v);
    if (av > thick) return;
    const round = (av / thick) ** 2, top = L + Math.floor(archTop(au) - A.roundDrop * round);
    const opening = archOpening(au), bottom = opening === null ? L - 1 : L + Math.ceil(opening + A.undersideDrop * round);
    if (top < bottom) return;
    if (opening === null) footing(b, x, bottom, z, ID.stone);
    for (let y = bottom; y <= top; y++) b.set(x, y, z, y === top ? ID.grass : y >= top - 2 ? ID.dirt : rockAt(palette, spec, x, y, z));
    if (opening !== null && unit(spec, 41, x, 0, z) < A.vineShare) b.fill(x, bottom - 1 - Math.floor(unit(spec, 42, x, 0, z) * A.vineMax), z, x, bottom - 1, z, ID.hangvine);
    if (au <= A.pond + 1 && av <= A.pond + 1) {
      const rim = au > A.pond || av > A.pond;
      if (rim) b.fill(x, top + 1, z, x, crownY + 1, z, ID.stone);
      else b.fill(x, crownY - 2, z, x, crownY, z, rockAt(palette, spec, x, crownY, z), id => id === ID.grass || id === ID.dirt);
      if (!rim) b.fill(x, crownY - 1, z, x, crownY, z, ID.water_8);
    }
    if (isShaft(x, z)) b.fill(x, L + 1, z, x, crownY, z, ID.water_8);
  };
  return columnPlan(spec, A.reach, drawCell, [], [poolPart(pool[0], pool[1], L, A.poolRadius, A.poolDepth, A.poolBlend)]);
}

/* ---------------- colossus hand ---------------- */

const HAND = {
  reach: 24, palmY: 14, palm: [9.5, 5, 3.5], forearm: {from: [0, -8, -4], to: [0, 9, -1.5], r0: 6.5, r1: 5.2}, knuckleY: 17,
  fingers: [{u: -7.5, len: 0.85}, {u: -2.5, len: 1}, {u: 2.5, len: 0.95}, {u: 7.5, len: 0.7}], segments: [7, 6.5, 5.5], curl: [0.1, 0.38, 0.75], radius: [1.9, 1.2],
  thumb: [[-9, 11, 0], [-14, 15, 1], [-16, 21, 3]], rubble: [10, 3],
};

/**
 * Pure function. Joints of one finger as [u, y, v] points above the knuckle: each segment bends forward (toward +v) a bit more than the one before.
 *
 * @param {number} u - sideways position of the finger
 * @param {number} len - length scale
 * @example fingerJoints(0, 1, 10, [5, 5], [0, Math.PI / 2]) // [[0, 10, 0], [0, 15, 0], [0, 15, 5]]
 */
export function fingerJoints(u, len, baseY, segments, curl) {
  const joints = [[u, baseY, 0]];
  for (let i = 0; i < segments.length; i++) {
    const [pu, py, pv] = joints[i], l = segments[i] * len;
    joints.push([pu, Math.round(py + l * Math.cos(curl[i])), Math.round(pv + l * Math.sin(curl[i]))]);
  }
  return joints;
}

/** Query. Plans the colossus hand: a buried forearm, a palm, four curled fingers and a thumb, stamped as tapered tubes. */
function planHand(gen, spec) {
  const Hd = HAND, L = spec.L, rot = turnsOf(spec), frame = localFrame(spec, rot), palette = rockPalette(BIOME.WOODS);
  /** Pure function. The rock block at a cell. */
  const stone = (x, y, z) => rockAt(palette, spec, x, y, z);
  const rect = frame.rect(-Hd.reach, -Hd.reach, Hd.reach, Hd.reach);
  /** Pure function. World point of a local point [u, y, v]. */
  const world = ([u, y, v]) => frame.pt(u, y, v);
  /** Command. Stamps the whole hand into the column. */
  const draw = b => {
    /** Command. Stamps a stone tube between two local points. */
    const stamp = (p, q, r0, r1) => stampTube(b, world(p), world(q), r0, r1, stone);
    const {from, to, r0, r1} = Hd.forearm;
    stamp([from[0], L + from[1], from[2]], [to[0], L + to[1], to[2]], r0, r1);
    const [pu, py, pv] = [0, L + Hd.palmY, 0];
    frame.ellipsoid(b, pu, py, pv, Hd.palm[0], Hd.palm[1], Hd.palm[2], stone);
    for (const f of Hd.fingers) {
      const joints = fingerJoints(f.u, f.len, L + Hd.knuckleY, Hd.segments, Hd.curl);
      joints.slice(1).forEach((q, i) => stamp(joints[i], q, mix(Hd.radius[0], Hd.radius[1], i / Hd.segments.length), mix(Hd.radius[0], Hd.radius[1], (i + 1) / Hd.segments.length)));
    }
    const thumb = Hd.thumb.map(([u, y, v]) => [u, L + y, v]);
    thumb.slice(1).forEach((q, i) => stamp(thumb[i], q, Hd.radius[0] + 0.3 - i * 0.6, Hd.radius[0] - 0.3 - i * 0.7));
    const [, rubbleHeight] = Hd.rubble;
    stampEllipsoid(b, spec.x, L, spec.z, Hd.rubble[0], rubbleHeight, Hd.rubble[0], (x, y, z) => unit(spec, 50, x, y, z) < 0.5 ? ID.rubble : ID.gravel, id => id === 0 || id === ID.tallgrass);
  };
  return {rect, parts: [{rect, draw}]};
}

/* ---------------- salt spiral ---------------- */

const SALT = {
  reach: 14, height: 46, coreBase: 5, coreTip: 0.8, finReach: 7.5, fins: 3, twist: 0.2, finWidth: 1.3, lampEvery: 7, plinth: 8,
};

/**
 * Pure function. Radius of the spiral's core and the reach of its fins at a height fraction t (0 at the foot, 1 at the tip): both taper to a point.
 *
 * @example saltRadii(0, SALT) // {core: 5, fin: 12.5}
 * @example saltRadii(1, SALT).fin // 0.8
 */
export function saltRadii(t, S = SALT) {
  const core = mix(S.coreTip, S.coreBase, (1 - t) ** 0.9), fin = core + (1 - t) ** 0.75 * S.finReach * (t < 1 ? 1 : 0);
  return {core, fin};
}

/** Query. Plans the salt spiral: a tapering core with spiral fins, lit with salt lamps at the fin tips. */
function planSalt(gen, spec) {
  const S = SALT, L = spec.L, phase = unit(spec, 60, 0) * Math.PI * 2;
  /** Command. Draws the cell (x, z) of the wonder. */
  const drawCell = (b, x, z) => {
    const dx = x - spec.x, dz = z - spec.z, d = Math.hypot(dx, dz);
    if (d > S.reach) return;
    const angle = Math.atan2(dz, dx);
    if (d <= S.plinth) {
      settle(b, x, L, z, ID.salt_brick);
      if (d > S.plinth - 1.5) b.set(x, L + 1, z, ID.salt_brick);
    }
    clearSoft(b, x, z, L + 1, L + 1 + S.height);
    for (let k = 1; k <= S.height; k++) {
      const t = k / S.height, {core, fin} = saltRadii(t);
      if (d <= core) { b.set(x, L + k, z, k % 9 === 0 ? ID.salt_brick : ID.salt); continue; }
      if (d > fin) continue;
      for (let f = 0; f < S.fins; f++) {
        let da = Math.abs(angle - (phase + k * S.twist + (f * Math.PI * 2) / S.fins)) % (Math.PI * 2);
        da = Math.min(da, Math.PI * 2 - da);
        if (da * d > S.finWidth * (1 - 0.6 * t)) continue;
        const tip = d > fin - 1.2 && k % S.lampEvery === f;
        b.set(x, L + k, z, tip ? ID.salt_lamp : ID.salt);
      }
    }
    if (d <= S.coreTip + 0.5) b.set(x, L + S.height + 1, z, ID.salt_lamp);
  };
  return columnPlan(spec, S.reach, drawCell);
}

/** The stone wonders. */
export const ROCK_WONDERS = [
  {key: "falling_arch", name: "Falling Arch", weight: 2.5, reach: ARCH.reach, pure: true, biomes: [BIOME.MESA, BIOME.DUNES, BIOME.PEAKS, BIOME.NEEDLE, BIOME.SAVANNA, BIOME.FROST, BIOME.TAIGA, BIOME.FLATS, BIOME.CRATER], plan: planArch},
  {key: "colossus_hand", name: "Buried Hand", weight: 1, reach: HAND.reach, odd: true, pure: true, plan: planHand},
  {key: "salt_spiral", name: "Salt Spiral", weight: 2, reach: SALT.reach, pure: true, biomes: [BIOME.DUNES, BIOME.MESA, BIOME.SAVANNA, BIOME.FLATS, BIOME.FROST, BIOME.OASIS], plan: planSalt},
];
