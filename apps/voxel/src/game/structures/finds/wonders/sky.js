/**
 * Wonders that climb or float: the floating lake (a pond held in the air on a rock underside, with a waterfall and a vine to climb),
 * the stairs to nowhere (stepping stones spiralling up to a floating island with a chest) and the hanging pillar (a tall rock pillar with a
 * spiral ledge, a ladder through its overhang and a garden on top).
 */
import {
  ID, columnPlan, unit, valueNoise, rockPalette, rockAt, biomeOf, groundOf, treeKit, blockPart, propPart, poolPart, treePart,
  drawIslandCell, islandDistance, clearSoft, footing,
} from "./shared.js";
import {ladderId} from "../../kit.js";

/** Plants sprinkled on grass: the share of grass cells that get one, and which. */
const GRASS_PLANTS = [ID.tallgrass, ID.flower_sunpoppy, ID.flower_bluebell, ID.flower_pinkwhorl, ID.tallgrass, ID.fern];
const PLANT_SHARE = 0.3;

/** Command. Sprinkles a plant on top of a grass block at (x, y, z) from a hash. */
function sprinkle(b, spec, x, y, z, share = PLANT_SHARE) {
  if (unit(spec, 70, x, y, z) < share) b.set(x, y + 1, z, GRASS_PLANTS[Math.floor(unit(spec, 71, x, y, z) * GRASS_PLANTS.length)]);
}

/**
 * Pure function. The first radius along a direction at which a floating island's outline ends (scanning outward from the middle).
 *
 * @param {object} spec
 * @param {number} cx @param {number} cz - island middle
 * @param {number} angle - direction, radians
 * @param {number} radius - the island's nominal radius
 * @example islandEdge({seed: 1}, 0, 0, 0, 10) > 8 // true
 */
export function islandEdge(spec, cx, cz, angle, radius) {
  let r = 0;
  while (islandDistance(spec, Math.round(cx + Math.cos(angle) * (r + 1)), Math.round(cz + Math.sin(angle) * (r + 1)), cx, cz) <= radius) r++;
  return r;
}

/* ---------------- floating lake ---------------- */

const LAKE = {reach: 28, lift: 30, radius: 17, thick: 5, depth: 13, pond: 12, waterDepth: 3, fallHalf: 1, vineShare: 0.12, vineMax: 6};

/** Query. Plans the floating lake: an island on a bowl of rock holding a pond, a waterfall over a notch in the rim, a chest on the pond bed and a vine up the side. */
function planLake(gen, spec) {
  const K = LAKE, top = spec.L + K.lift, cx = spec.x, cz = spec.z, rock = rockPalette(biomeOf(gen, spec)), kit = treeKit(biomeOf(gen, spec));
  const isl = {cx, cz, top, radius: K.radius, depth: K.depth, thick: K.thick, rock};
  const fallAngle = unit(spec, 80, 0) * Math.PI * 2, vineAngle = fallAngle + Math.PI + (unit(spec, 81, 0) - 0.5);
  const fallEdge = islandEdge(spec, cx, cz, fallAngle, K.radius), vineEdge = islandEdge(spec, cx, cz, vineAngle, K.radius);
  /** Pure function. Unit vector [x, z] of an angle. */
  const unitAt = a => [Math.cos(a), Math.sin(a)];
  const [fx, fz] = unitAt(fallAngle), [vx, vz] = unitAt(vineAngle);
  const fallBase = [Math.round(cx + fx * (fallEdge - 1)), Math.round(cz + fz * (fallEdge - 1))];
  const poolY = groundOf(gen, fallBase[0], fallBase[1]);
  const vineCell = [Math.round(cx + vx * (vineEdge + 1.5)), Math.round(cz + vz * (vineEdge + 1.5))];
  const waterTop = top - 1, bedY = top - K.waterDepth - 1;
  /** Pure function. Along and across distances of a cell from the middle, in the direction of the waterfall. */
  const alongFall = (x, z) => [(x - cx) * fx + (z - cz) * fz, (x - cx) * -fz + (z - cz) * fx];
  /** Command. Draws the cell (x, z) of the wonder. */
  const drawCell = (b, x, z) => {
    const y = drawIslandCell(b, spec, x, z, isl), [along, across] = alongFall(x, z);
    if (Math.abs(across) <= K.fallHalf && along >= K.pond - 1 && along <= fallEdge) {
      b.fill(x, bedY + 1, z, x, top, z, ID.air);
      b.fill(x, bedY + 1, z, x, waterTop, z, ID.water_8);
      if (along >= fallEdge - 2) b.fill(x, poolY, z, x, waterTop, z, ID.water_8);
      return;
    }
    if (y === null) return;
    if (Math.hypot(x - cx, z - cz) <= K.pond) {
      b.fill(x, bedY, z, x, top, z, ID.air);
      b.set(x, bedY, z, ID.clay);
      b.fill(x, bedY + 1, z, x, waterTop, z, ID.water_8);
    } else {
      sprinkle(b, spec, x, top, z);
      if (unit(spec, 82, x, 0, z) < K.vineShare) {
        const bottom = top - K.thick - Math.round((1 - (islandDistance(spec, x, z, cx, cz) / K.radius) ** 2) * K.depth);
        b.fill(x, bottom - 1 - Math.floor(unit(spec, 83, x, 0, z) * K.vineMax), z, x, bottom - 1, z, ID.hangvine);
      }
    }
  };
  const vine = {rect: [vineCell[0], vineCell[1], vineCell[0], vineCell[1]], draw: b => {
    b.fill(vineCell[0], b.groundAt(vineCell[0], vineCell[1]) + 1, vineCell[1], vineCell[0], top, vineCell[1], ID.hangvine);
  }};
  const trees = [0, 1, 2].map(i => {
    const a = vineAngle + 0.8 + i * 1.9, r = K.pond + 2.5;
    return treePart(spec, Math.round(cx + Math.cos(a) * r), top, Math.round(cz + Math.sin(a) * r), kit, 5 + i, 3);
  });
  const parts = [blockPart(cx, bedY + 1, cz, ID.vault_chest), vine, ...trees];
  return columnPlan(spec, K.reach, drawCell, parts, [poolPart(fallBase[0], fallBase[1], poolY)]);
}

/* ---------------- stairs to nowhere ---------------- */

const STAIRS = {
  reach: 14, stones: 34, arc: 3, orbit: 9, rise: 1, startLift: 2, stoneSize: 2, glowEvery: 5, wisps: 4,
  island: {radius: 8, depth: 8, thick: 3}, wispColor: "#9fe8ff",
};

/**
 * Pure function. The stepping stones as [x, y, z] of each stone's low corner: they wind around a circle, rising a little each step.
 *
 * @param {{x: number, z: number, L: number}} spec
 * @param {number} phase - angle of the first stone
 * @example stairStones({x: 0, z: 0, L: 50}, 0, STAIRS)[0] // [9, 52, 0]
 */
export function stairStones(spec, phase, S = STAIRS) {
  return Array.from({length: S.stones}, (_, i) => {
    const a = phase + (i * S.arc) / S.orbit;
    return [spec.x + Math.round(Math.cos(a) * S.orbit), spec.L + S.startLift + i * S.rise, spec.z + Math.round(Math.sin(a) * S.orbit)];
  });
}

/** Query. Plans the stairs to nowhere: a spiral of 2x2 stones up to a floating island holding a tree and a chest. */
function planStairs(gen, spec) {
  const S = STAIRS, phase = unit(spec, 90, 0) * Math.PI * 2, stones = stairStones(spec, phase, S), biome = biomeOf(gen, spec);
  const rock = rockPalette(biome), kit = treeKit(biome), last = stones[stones.length - 1];
  const topY = last[1] + 1, cx = spec.x, cz = spec.z;
  const isl = {cx, cz, top: topY, radius: S.island.radius, depth: S.island.depth, thick: S.island.thick, rock};
  const byCell = new Map();
  stones.forEach(([x, y, z], i) => {
    for (let dz = 0; dz < S.stoneSize; dz++) for (let dx = 0; dx < S.stoneSize; dx++) {
      const key = `${x + dx},${z + dz}`;
      byCell.set(key, [...(byCell.get(key) ?? []), [y, i]]);
    }
  });
  /** Command. Draws the cell (x, z) of the wonder. */
  const drawCell = (b, x, z) => {
    if (drawIslandCell(b, spec, x, z, isl) !== null) sprinkle(b, spec, x, topY, z);
    for (const [y, i] of byCell.get(`${x},${z}`) ?? []) {
      b.fill(x, y - 1, z, x, y, z, ID.stone);
      b.set(x, y, z, unit(spec, 91, x, y, z) < 0.5 ? ID.mossstone : ID.mossy_brick);
      if (i % S.glowEvery === 0 && x === stones[i][0] && z === stones[i][2]) b.set(x, y + 1, z, ID.glowcap);
      if (unit(spec, 92, x, 0, z) < 0.4) b.set(x, y - 2, z, ID.hangvine);
    }
  };
  const wisps = Array.from({length: S.wisps}, (_, k) => {
    const [x, y, z] = stones[Math.floor(((k + 0.5) * S.stones) / S.wisps)];
    const boxes = Array.from({length: 5}, (__, i) => [(unit(spec, 93, k, i) - 0.5) * 5, (unit(spec, 94, k, i) - 0.5) * 3, (unit(spec, 95, k, i) - 0.5) * 5, 0.4, 0.4, 0.4, S.wispColor, true]);
    return propPart("kinetic", x, y + 3, z, {boxes, bob: [0.6, 5 + k], spin: 0.15});
  });
  return columnPlan(spec, S.reach, drawCell, [blockPart(cx, topY + 1, cz, ID.vault_chest), treePart(spec, cx + 4, topY, cz - 3, kit, 5, 3), ...wisps]);
}

/* ---------------- hanging pillar ---------------- */

const PILLAR = {
  reach: 18, radius: 7, wobble: 1.5, height: 42, capStart: 29, capMargin: 2, capSpread: 4, turnRise: 16, ledgeWidth: 2.2, ledgeStart: 1, ledgeGap: 2,
  notch: 1.5, curtainShare: 0.5, curtainMax: 9, ladderOffset: 1,
};

/**
 * Pure function. The top y (above the ground) of the pillar's cap at distance d from the middle: flat on the top plate, then rounding off down to the cap's rim.
 *
 * @example capTop(0, PILLAR) // 42
 * @example capTop(PILLAR.radius + PILLAR.capMargin + PILLAR.capSpread, PILLAR) // 29
 */
export function capTop(d, P = PILLAR) {
  const plate = P.radius + P.capMargin, t = Math.max(0, d - plate) / P.capSpread;
  if (t > 1) return -1;
  return P.capStart + (P.height - P.capStart) * Math.sqrt(1 - t * t);
}

/**
 * Pure function. The y (above the ground) of the spiral ledge at an angle on its k-th turn.
 *
 * @example ledgeY(0, 0, PILLAR) // 1
 * @example ledgeY(Math.PI, 0, PILLAR) // 9
 */
export const ledgeY = (angle, turn, P = PILLAR) => P.ledgeStart + Math.floor(((angle + Math.PI * 2 * turn) / (Math.PI * 2)) * P.turnRise);

/** Query. Plans the hanging pillar. */
function planPillar(gen, spec) {
  const P = PILLAR, L = spec.L, cx = spec.x, cz = spec.z, biome = biomeOf(gen, spec), rock = rockPalette(biome), kit = treeKit(biome);
  const phase = unit(spec, 100, 0) * Math.PI * 2, wrap = a => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const ledgeTop = L + P.capStart - P.ledgeGap, ledgeTurns = Math.ceil(P.capStart / P.turnRise) + 1;
  const endAngle = phase + Math.PI * 2 * (((ledgeTop - L - P.ledgeStart) / P.turnRise) % 1);
  const ladderX = Math.round(cx + Math.cos(endAngle) * (P.radius + P.ladderOffset)), ladderZ = Math.round(cz + Math.sin(endAngle) * (P.radius + P.ladderOffset));
  const ladderFacing = Math.abs(ladderX - cx) > Math.abs(ladderZ - cz) ? (ladderX > cx ? 1 : 3) : (ladderZ > cz ? 2 : 0);
  const [stepX, stepZ] = [[0, -1], [1, 0], [0, 1], [-1, 0]][ladderFacing], wallX = ladderX - stepX, wallZ = ladderZ - stepZ; // the ladder's wall is the cell behind it
  /** Command. Draws the cell (x, z) of the wonder. */
  const drawCell = (b, x, z) => {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d > P.radius + P.capMargin + P.capSpread + P.wobble) return;
    const rp = P.radius + P.wobble * 2 * (valueNoise(spec, 101, x, z, 5) - 0.5), cap = capTop(d), nearLadder = Math.hypot(x - ladderX, z - ladderZ) <= P.notch;
    clearSoft(b, x, z, L + 1, L + 4);
    if (d <= rp || cap >= 0) {
      const y1 = L + Math.floor(Math.max(cap, P.capStart)), y0 = d <= rp ? L : L + P.capStart;
      if (d <= rp) footing(b, x, L, z, ID.stone);
      for (let y = y0; y <= y1; y++) b.set(x, y, z, y === y1 ? ID.grass : y >= y1 - 2 ? ID.dirt : rockAt(rock, spec, x, y, z));
      sprinkle(b, spec, x, y1, z);
      if (d > rp && unit(spec, 102, x, 0, z) < P.curtainShare) b.fill(x, y0 - 1 - Math.floor(unit(spec, 103, x, 0, z) * P.curtainMax), z, x, y0 - 1, z, ID.hangvine);
      if (nearLadder && d > rp) b.fill(x, ledgeTop - 1, z, x, y1 + 1, z, ID.air);
    }
    if (d > rp && d <= rp + P.ledgeWidth) {
      const angle = wrap(Math.atan2(dz, dx) - phase);
      for (let k = 0; k < ledgeTurns; k++) {
        const y = L + ledgeY(angle, k);
        if (y > ledgeTop) break;
        b.fill(x, y - 1, z, x, y, z, ID.dirt);
        b.set(x, y, z, ID.grass);
        sprinkle(b, spec, x, y, z, PLANT_SHARE / 2);
      }
    }
    if (x === wallX && z === wallZ) { b.fill(x, ledgeTop - 1, z, x, L + P.height - 1, z, ID.stone); b.set(x, L + P.height, z, ID.grass); } // the pillar's rim can be narrower than the ladder's wall needs
    if (x === ladderX && z === ladderZ) b.fill(x, ledgeTop - 1, z, x, L + P.height, z, ladderId(ladderFacing));
  };
  const top = L + P.height + 1;
  return columnPlan(spec, P.reach, drawCell, [blockPart(cx, top, cz, ID.vault_chest), treePart(spec, cx - 3, L + P.height, cz + 2, kit, 6, 3)]);
}

/** The climbing and floating wonders. */
export const SKY_WONDERS = [
  {key: "floating_lake", name: "Floating Lake", weight: 1, reach: LAKE.reach, odd: true, plan: planLake},
  {key: "stairs_to_nowhere", name: "Stairs to Nowhere", weight: 1, reach: STAIRS.reach, odd: true, plan: planStairs},
  {key: "hanging_pillar", name: "Hanging Garden Pillar", weight: 1.3, reach: PILLAR.reach, plan: planPillar},
];
