/**
 * Tall tower wonders: the lone lighthouse (a striped tower with a ladder inside, a lamp room and a chest at the top) and the smoke stack
 * (a brick chimney with a ladder inside and smoke rising, next to a broken furnace hall with a chest).
 */
import {ID, columnPlan, unit, mix, turnsOf, blocksPart, clearSoft, footing, settle} from "./shared.js";
import {ladderId, STEP} from "../../kit.js";
import {kindOf, partsOf} from "../../../multiblock/define.js";

/* ---------------- lighthouse ---------------- */

const LIGHT = {
  reach: 10, height: 34, base: 5, top: 3.6, wall: 1.3, stripe: 4, floorEvery: 8, plinth: 7, ladder: [0, -2], pillar: [0, -3], windowEvery: 8, windowFirst: 5,
  gallery: 1.8, lampRoom: {inner: 2.1, outer: 3.1, height: 4}, roof: {height: 4, flare: 0.8},
};

/** Pure function. Radius of the lighthouse at height k above its foot: a slow taper. @example lightRadius(0, LIGHT) // 5 */
export const lightRadius = (k, T = LIGHT) => mix(T.base, T.top, k / T.height);

/** Query. Plans the lighthouse. */
function planLighthouse(gen, spec) {
  const T = LIGHT, L = spec.L, cx = spec.x, cz = spec.z, facing = turnsOf(spec), [sx, sz] = STEP[facing], topY = L + T.height;
  const ladder = [cx + T.ladder[0], cz + T.ladder[1]], pillar = [cx + T.pillar[0], cz + T.pillar[1]], room = T.lampRoom;
  /** Command. Draws the cell (x, z) of the wonder. */
  const drawCell = (b, x, z) => {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d > T.plinth) return;
    clearSoft(b, x, z, L + 2, topY + room.height + T.roof.height + 2);
    settle(b, x, L, z, ID.stone_brick);
    if (d <= T.base + 1.5) b.set(x, L + 1, z, ID.polished);
    const isLadder = x === ladder[0] && z === ladder[1];
    for (let k = 1; k <= T.height; k++) {
      const r = lightRadius(k, T);
      if (d > r) break;
      if (d > r - T.wall) { b.set(x, L + k, z, Math.floor((k - 1) / T.stripe) % 2 ? ID.plaster_red : ID.plaster_white); continue; }
      const floor = k % T.floorEvery === 0 && k < T.height - T.floorEvery / 2;
      b.set(x, L + k, z, x === pillar[0] && z === pillar[1] ? ID.stone_brick : floor && !isLadder ? ID.oak_planks : ID.air);
    }
    if (d <= lightRadius(T.height, T) + T.gallery) {
      b.set(x, topY, z, isLadder ? ID.air : ID.polished);
      if (d > lightRadius(T.height, T) + T.gallery - 1 && d > lightRadius(T.height, T)) b.set(x, topY + 1, z, ID.stone_wall);
    }
    if (isLadder) b.fill(x, L + 1, z, x, topY + 1, z, ladderId(2));
    if (d <= room.outer) {
      for (let k = 1; k <= room.height; k++) b.set(x, topY + k, z, d > room.inner ? ID.glass : ID.air);
    }
    for (let k = 0; k < T.roof.height; k++) {
      const r = room.outer + T.roof.flare - k * ((room.outer + T.roof.flare) / T.roof.height);
      if (d <= r) b.set(x, topY + room.height + 1 + k, z, ID.shingle_red);
    }
    if (x === cx && z === cz) b.fill(x, topY + 1, z, x, topY + 2, z, ID.lumen);
  };
  /** Pure function. Distance from the middle to the outermost wall cell at height k. */
  const outerWall = k => Math.floor(lightRadius(k, T));
  /** Pure function. The world cell t blocks from the middle in direction (ax, az). */
  const along = (ax, az, t) => [cx + ax * t, cz + az * t];
  const doorCells = [outerWall(1) - 1, outerWall(1)].map(t => along(sx, sz, t));
  const windowLevels = Array.from({length: Math.floor((T.height - T.windowFirst) / T.windowEvery) + 1}, (_, i) => T.windowFirst + i * T.windowEvery);
  const windows = windowLevels.flatMap((k, i) => STEP.filter(([ax, az]) => i > 0 || ax !== sx || az !== sz)
    .flatMap(([ax, az]) => [outerWall(k) - 1, outerWall(k)].map(t => [...along(ax, az, t), k])).map(([x, z, y]) => [x, L + y, z, ID.glass]));
  const lampGap = along(sx, sz, Math.floor(room.outer));
  const chestAt = along(-sx, -sz, 2);
  const openings = blocksPart([
    ...doorCells.flatMap(([x, z]) => [[x, L + 1, z, ID.air], [x, L + 2, z, ID.air]]),
    ...partsOf(kindOf("door_iron"), doorCells[1][0], L + 1, doorCells[1][1], facing, 0, 0),
    ...windows,
    [lampGap[0], topY + 1, lampGap[1], ID.air], [lampGap[0], topY + 2, lampGap[1], ID.air],
    [chestAt[0], topY + 1, chestAt[1], ID.vault_chest],
  ]);
  return columnPlan(spec, T.reach, drawCell, [openings]);
}

/* ---------------- smoke stack ---------------- */

const STACK = {
  reach: 16, height: 34, base: 3.4, top: 2.4, wall: 1.4, band: 6, hall: {x0: 6, x1: 15, z0: -4, z1: 4}, hallWall: [2, 5], floorBreak: 0.25, clear: 7,
};

/** Pure function. Radius of the smoke stack at height k. @example stackRadius(34, STACK) // 2.4 */
export const stackRadius = (k, S = STACK) => mix(S.base, S.top, k / S.height);

/** Query. Plans the smoke stack: a chimney with a ladder, a doorway at its foot and smoke on top, and a broken furnace hall with a chest. */
function planStack(gen, spec) {
  const S = STACK, L = spec.L, cx = spec.x, cz = spec.z, h = S.hall, hx0 = cx + h.x0, hx1 = cx + h.x1, hz0 = cz + h.z0, hz1 = cz + h.z1;
  /** Pure function. A hash float for a cell. */
  const hash = (x, y, z, salt) => unit(spec, 180 + salt, x, y, z);
  /** Command. Draws the chimney cell (x, z). */
  const chimney = (b, x, z) => {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d > S.base) return;
    footing(b, x, L, z, ID.red_brick);
    b.set(x, L, z, ID.red_brick);
    for (let k = 1; k <= S.height; k++) {
      const r = stackRadius(k, S);
      if (d > r) break;
      const solid = d > r - S.wall || (dx === 0 && dz === -2);
      b.set(x, L + k, z, solid ? (k % S.band === 0 || hash(x, k, z, 1) < 0.08 ? ID.rubble_brick : ID.red_brick) : ID.air);
    }
    if (dx === 0 && dz === -1) b.fill(x, L + 1, z, x, L + S.height, z, ladderId(2));
  };
  /** Command. Draws the furnace hall cell (x, z): a broken wall or a worn floor. */
  const hall = (b, x, z) => {
    if (x < hx0 || x > hx1 || z < hz0 || z > hz1) return;
    const wall = x === hx0 || x === hx1 || z === hz0 || z === hz1;
    clearSoft(b, x, z, L + 1, L + S.clear);
    if (wall) {
      const standing = Math.floor(mix(S.hallWall[0], S.hallWall[1] + 1, hash(Math.floor(x / 3), 0, Math.floor(z / 3), 2) * 0.7 + hash(x, 0, z, 3) * 0.3));
      footing(b, x, L, z, ID.red_brick);
      b.fill(x, L, z, x, L + standing, z, ID.red_brick);
      return;
    }
    b.fill(x, L + 1, z, x, L + S.clear, z, ID.air, id => id !== ID.air);
    footing(b, x, L, z, ID.oak_planks);
    if (hash(x, 0, z, 4) >= S.floorBreak) b.set(x, L, z, ID.oak_planks);
  };
  /** Command. Draws the cell (x, z) of the wonder. */
  const drawCell = (b, x, z) => { chimney(b, x, z); hall(b, x, z); };
  const furniture = blocksPart([
    [hx0 + 2, L + 1, hz0 + 2, ID.kiln], [hx0 + 3, L + 1, hz0 + 2, ID.forge], [hx1 - 2, L + 1, hz0 + 2, ID.workbench], [hx0 + 2, L + 1, hz1 - 1, ID.crate],
    [hx1 - 1, L + 1, hz1 - 1, ID.vault_chest], [hx1 - 2, L + 1, hz1 - 1, ID.barrel], [hx0 + 4, L + 1, hz1 - 2, ID.coal_ore],
  ]);
  const doorway = blocksPart([[cx + 2, L + 1, cz, ID.air], [cx + 3, L + 1, cz, ID.air], [cx + 2, L + 2, cz, ID.air], [cx + 3, L + 2, cz, ID.air]]);
  const cap = blocksPart([[cx, L + 1, cz, ID.campfire], [cx, L + S.height, cz, ID.smokestack]]); // a fire at the foot of the shaft, a Smokestack on top: the smoke is the player's
  return columnPlan(spec, S.reach, drawCell, [doorway, furniture, cap]);
}

/** The tower wonders. */
export const TOWER_WONDERS = [
  {key: "lighthouse", name: "Lone Lighthouse", weight: 1.2, reach: LIGHT.reach, plan: planLighthouse},
  {key: "smoke_stack", name: "Smoke Stack", weight: 1.1, reach: STACK.reach, plan: planStack},
];
