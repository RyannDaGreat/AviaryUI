/**
 * Monument wonders: the giant's chair (a throne for someone forty times taller, with a ladder up one leg and a chest on the cushion), the
 * orrery (rings, a sun and planets that really orbit) and the standing stones (a ring of tall stones with a hidden stair down to a crypt).
 */
import {levelTerrain, discTarget, ladderId, stairId, turnFacing} from "../../kit.js";
import {ERA_SEATS} from "../../../world/era.js";
import {
  ID, columnPlan, localFrame, toLocal, turnsOf, unit, mix, blocksPart, blockPart, propPart, footing, settle, clearSoft, stampSphere, boxAround,
} from "./shared.js";

/* ---------------- giant's chair ---------------- */

const CHAIR = {
  reach: 18, half: 8, front: -6, back: 7, legHeight: 9, seat: 3, armFront: -3, armHeight: 5, backTop: 32, backCurve: 4, finial: 5, window: {y: 24, ru: 3.5, ry: 5},
  cushion: {halfU: 5, front: -4, back: 4}, legWidth: 2, ladderAt: [7, -7],
  /** On the cushion (ERA_SEATS, giantseats/): local (u, v) of the bean bag you sit on and of the note (read it with the use button); the chest stays at (0, 3). */
  sit: [0, -1], note: [-2, 2],
};

/** Pure function. A brick of the chair: mostly stone brick, some moss, a little slate. @example [ID.stone_brick, ID.mossy_brick, ID.slate_tile].includes(chairBrick(0.5)) // true */
export const chairBrick = r => r < 0.7 ? ID.stone_brick : r < 0.9 ? ID.mossy_brick : ID.slate_tile;

/**
 * Pure function. Top of the chair's back above the ground at a sideways offset: a gentle arch with a finial at each end.
 *
 * @example chairBackTop(0, CHAIR) // 32
 * @example chairBackTop(8, CHAIR) // 33
 */
export const chairBackTop = (au, C = CHAIR) => C.backTop - Math.floor(C.backCurve * (au / C.half) ** 2) + (au >= C.half - 1 ? C.finial : 0);

/** Query. Plans the giant's chair. */
function planChair(gen, spec) {
  const C = CHAIR, L = spec.L, rot = turnsOf(spec), frame = localFrame(spec, rot), brick = (x, y, z) => chairBrick(unit(spec, 190, x, y, z));
  /** Command. Draws the cell (x, z) of the wonder. */
  const drawCell = (b, x, z) => {
    const [u, v] = toLocal(x - spec.x, z - spec.z, rot), au = Math.abs(u);
    if (au > C.half || v < C.front || v > C.back) return;
    clearSoft(b, x, z, L + 1, L + C.backTop + C.finial + 1);
    const seatTop = L + C.legHeight + C.seat, put = (y0, y1, id) => { for (let y = y0; y <= y1; y++) b.set(x, y, z, id ?? brick(x, y, z)); };
    if (au >= C.half - C.legWidth && (v <= C.front + C.legWidth || v >= C.back - C.legWidth)) {
      footing(b, x, L, z, ID.stone_brick);
      for (let y = L; y < seatTop - C.seat + 1; y++) b.set(x, y, z, y % 2 ? ID.pillar : brick(x, y, z));
    }
    put(seatTop - C.seat + 1, seatTop);
    if (au <= C.cushion.halfU && v >= C.cushion.front && v <= C.cushion.back) {
      b.set(x, seatTop + 1, z, ID.fluff_red);
      if (au === C.cushion.halfU && (v === C.cushion.front || v === C.cushion.back)) b.set(x, seatTop + 2, z, ID.fluff_yellow);
    }
    if (au >= C.half - C.legWidth && v >= C.armFront && v <= C.back - C.legWidth) put(seatTop + 1, seatTop + C.armHeight);
    if (v >= C.back - C.legWidth) {
      for (let y = seatTop + 1; y <= L + chairBackTop(au, C); y++) {
        const hole = (u / C.window.ru) ** 2 + ((y - L - C.window.y) / C.window.ry) ** 2 <= 1;
        if (!hole) b.set(x, y, z, brick(x, y, z));
      }
    }
  };
  const [lx, lz] = [frame.wx(C.ladderAt[0], C.ladderAt[1]), frame.wz(C.ladderAt[0], C.ladderAt[1])];
  const ladder = {rect: [lx, lz, lx, lz], draw: b => b.fill(lx, L + 1, lz, lx, L + C.legHeight + C.seat + 1, lz, ladderId(rot))};
  const jewel = blocksPart([[frame.wx(0, C.back - C.legWidth), L + C.backTop - 2, frame.wz(0, C.back - C.legWidth), ID.star_marble]]);
  const chest = blockPart(frame.wx(0, 3), L + C.legHeight + C.seat + 2, frame.wz(0, 3), ID.vault_chest);
  const onCushion = [[...C.sit, ID.beanbag_red], [...C.note, ID.story_note]].map(([u, v, id]) => [frame.wx(u, v), L + C.legHeight + C.seat + 2, frame.wz(u, v), id]);
  const seatThings = {...blocksPart(onCushion), draw: b => { if (b.era >= ERA_SEATS) for (const [x, y, z, id] of onCushion) b.set(x, y, z, id); }};
  return columnPlan(spec, C.reach, drawCell, [ladder, jewel, chest, seatThings]);
}

/* ---------------- orrery ---------------- */

const ORRERY = {
  reach: 20, plinth: 9, steps: 11, pole: 1.2, sunY: 26, sunRadius: 3, flatRing: {r: 14, y: 13}, ringHalf: 0.75,
  ringsUp: [{r: 11, y: 15, plane: "x"}, {r: 8, y: 15, plane: "z"}],
  planets: [
    {r: 5.5, y: 19, period: 14, size: 1.4, colour: "#d9744a", moon: 0}, {r: 8, y: 22, period: 22, size: 1.8, colour: "#5aa0d8", moon: 1}, {r: 10.5, y: 17, period: 33, size: 1.6, colour: "#e8d29a", moon: 0},
    {r: 12.5, y: 24, period: 47, size: 2.2, colour: "#8a7ad0", moon: 2}, {r: 9.5, y: 28, period: 64, size: 1.2, colour: "#7ccf8a", moon: 1},
  ],
  /** Moons ride on the planet's own spin: size, gap from the planet and between moons, climb per moon, colour. Planets spin and bob at these rates (rad/s; amplitude and seconds). */
  moon: {size: 0.6, gap: 0.9, climb: 0.4, colour: "#efe6d0"}, spin: {base: 0.6, step: 0.2}, bob: {amplitude: 0.5, period: 6},
};

/**
 * Pure function. The y offsets above and below a ring's middle at a horizontal offset: the span of a vertical ring of radius r and half thickness `half`.
 *
 * @returns {number[]|null} [low, high] (both >= 0; the ring occupies +-[low, high]) or null outside the ring
 * @example ringSpan(11, 0.75, 0) // [10, 11]
 * @example ringSpan(11, 0.75, 20) // null
 */
export function ringSpan(r, half, dx) {
  const outer = r + half, inner = r - half;
  if (Math.abs(dx) > outer) return null;
  return [Math.ceil(Math.sqrt(Math.max(0, inner * inner - dx * dx))), Math.floor(Math.sqrt(outer * outer - dx * dx))];
}

/** Query. Plans the orrery: a plinth, a pole with a lit sun, a flat ring and two upright rings, with planets that orbit as moving props. */
function planOrrery(gen, spec) {
  const O = ORRERY, L = spec.L, cx = spec.x, cz = spec.z;
  /** Command. Draws the cell (x, z) of the wonder. */
  const drawCell = (b, x, z) => {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d > O.reach) return;
    if (d <= O.steps) { clearSoft(b, x, z, L + 1, L + O.sunY + O.sunRadius); settle(b, x, L, z, ID.stone_brick); }
    if (d <= O.plinth) b.set(x, L + 1, z, ID.polished);
    if (d <= O.pole) b.fill(x, L + 2, z, x, L + O.sunY - O.sunRadius, z, ID.pillar);
    const ring = O.flatRing;
    if (Math.abs(d - ring.r) <= O.ringHalf) b.set(x, L + ring.y, z, ID.star_marble);
    if ((dx === 0 || dz === 0) && d > O.pole && d <= ring.r) b.set(x, L + ring.y, z, ID.polished);
    for (const up of O.ringsUp) {
      const across = up.plane === "x" ? dz : dx, along = up.plane === "x" ? dx : dz, span = across === 0 ? ringSpan(up.r, O.ringHalf, along) : null;
      if (!span) continue;
      b.fill(x, L + up.y + span[0], z, x, L + up.y + span[1], z, ID.moon_glass);
      b.fill(x, L + up.y - span[1], z, x, L + up.y - span[0], z, ID.moon_glass);
    }
  };
  const sun = {rect: boxAround(cx, cz, O.sunRadius + 1), draw: b => stampSphere(b, cx, L + O.sunY, cz, O.sunRadius, ID.emberlamp)};
  const planets = O.planets.map((p, i) => {
    const moon = O.moon, glowing = i % 2 === 0;
    const boxes = [[0, 0, 0, p.size, p.size, p.size, p.colour, glowing], ...Array.from({length: p.moon}, (_, m) => [p.size + moon.gap * (1 + m), moon.climb * m, 0, moon.size, moon.size, moon.size, moon.colour, false])];
    return propPart("kinetic", cx, L + p.y, cz, {boxes, orbit: {r: p.r, period: p.period}, spin: O.spin.base + O.spin.step * i, bob: [O.bob.amplitude, O.bob.period + i]});
  });
  return columnPlan(spec, O.reach, drawCell, [sun, ...planets]);
}

/* ---------------- standing stones ---------------- */

const STONES = {
  reach: 22, count: 10, radius: 14, size: 2, height: [8, 12], brokenShare: 0.2, plateau: 17, blend: 5, clearAbove: 16, obelisk: {top: 14, glassFrom: 13, base: 1.5},
  /** The hidden way down: the plug sits `plug` blocks from the middle along local u, over a shaft, then stairs run toward the crypt. Crypt: room cells (u and v ranges), floor depth below the ground, headroom. */
  plug: 11, shaftDepth: 3, headroom: 3, plugRing: 1, room: {u: [-4, 6], v: [-3, 3]}, depth: 9, roomHeight: 4, urnsAt: 2, lampsAt: [3, 3],
  rocks: [ID.stone, ID.mossstone, ID.slate, ID.stone],
};

/**
 * Pure function. The cells of a straight line between two integer points, 1 cell wide.
 *
 * @example lineCells([0, 0], [4, 0]).length // 5
 */
export function lineCells(a, c) {
  const steps = Math.max(Math.abs(c[0] - a[0]), Math.abs(c[1] - a[1]));
  return Array.from({length: steps + 1}, (_, i) => [Math.round(mix(a[0], c[0], steps ? i / steps : 0)), Math.round(mix(a[1], c[1], steps ? i / steps : 0))]);
}

/** Query. Plans the standing stones: ten tall stones (some capped by lintels) round an obelisk, and a plug in the ground that hides a stair to a crypt with a chest. */
function planStones(gen, spec) {
  const S = STONES, L = spec.L, rot = turnsOf(spec), frame = localFrame(spec, rot), cx = spec.x, cz = spec.z;
  const spans = new Map();
  /** Command. Records a vertical span of block `id` at local cell (u, v), to be drawn by whichever column holds it. */
  const add = (u, v, y0, y1, id) => { const k = `${frame.wx(u, v)},${frame.wz(u, v)}`; spans.set(k, [...(spans.get(k) ?? []), [y0, y1, id]]); };
  const centres = Array.from({length: S.count}, (_, k) => [Math.round(Math.cos((k * Math.PI * 2) / S.count) * S.radius), Math.round(Math.sin((k * Math.PI * 2) / S.count) * S.radius)]);
  for (let k = 0; k < S.count; k++) {
    const pair = k >> 1, height = Math.round(mix(S.height[0], S.height[1], unit(spec, 200, pair))), [u0, v0] = centres[k];
    for (let du = 0; du < S.size; du++) for (let dv = 0; dv < S.size; dv++) add(u0 + du, v0 + dv, L + 1, L + height - ((du + dv) === 2 ? 1 : 0), S.rocks[(k + du) % S.rocks.length]);
    if (k % 2 === 0 && unit(spec, 201, pair) >= S.brokenShare) for (const [u, v] of lineCells(centres[k], centres[k + 1])) add(u, v, L + height + 1, L + height + 2, ID.stone);
  }
  const room = S.room, wall = {u: [room.u[0] - 1, room.u[1] + 1], v: [room.v[0] - 1, room.v[1] + 1]}, floorY = L - S.depth, stairFacing = turnFacing(1, rot);
  /** Pure function. y of stair number i of the hidden stair, counting down from the shaft. */
  const stairY = i => L - S.shaftDepth - 2 - i;
  /** Command. Draws the cell (x, z) of the wonder. */
  const drawCell = (b, x, z) => {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d > S.reach) return;
    const [u, v] = toLocal(dx, dz, rot);
    for (const [y0, y1, id] of spans.get(`${x},${z}`) ?? []) { if (y0 === L + 1) footing(b, x, y0, z, id); b.fill(x, y0, z, x, y1, z, id); }
    if (d <= S.obelisk.base) b.set(x, L + 1, z, ID.star_marble);
    if (x === cx && z === cz) {
      b.fill(x, L + 2, z, x, L + S.obelisk.glassFrom - 1, z, ID.polished);
      b.fill(x, L + S.obelisk.glassFrom, z, x, L + S.obelisk.top, z, ID.moon_glass);
    }
    if (u >= wall.u[0] && u <= wall.u[1] && v >= wall.v[0] && v <= wall.v[1]) {
      b.fill(x, floorY, z, x, floorY + S.roomHeight + 1, z, ID.stone_brick);
      if (u >= room.u[0] && u <= room.u[1] && v >= room.v[0] && v <= room.v[1]) b.fill(x, floorY + 1, z, x, floorY + S.roomHeight, z, ID.air);
    }
    if (v === 0 && u > room.u[1] && u < S.plug) {
      const y = stairY(S.plug - 1 - u);
      b.fill(x, y + 1, z, x, Math.min(y + S.headroom, L - 1), z, ID.air);
      b.set(x, y, z, stairId("stone_brick", stairFacing));
    }
    if (v === 0 && u === S.plug) {
      b.fill(x, L - S.shaftDepth, z, x, L - 1, z, ID.air);
      b.set(x, L - S.shaftDepth - 1, z, ID.stone_brick);
      b.set(x, L, z, ID.mossy_brick);
    } else if (Math.abs(v) <= S.plugRing && Math.abs(u - S.plug) <= S.plugRing) b.set(x, L, z, ID.mossstone);
  };
  /** Pure function. World [x, z] of local cell (u, v). */
  const inside = (u, v) => [frame.wx(u, v), frame.wz(u, v)];
  const [chestX, chestZ] = inside(room.u[0], 0), crypt = blockPart(chestX, floorY + 1, chestZ, ID.vault_chest);
  const decor = blocksPart([
    [...inside(room.u[0], -S.urnsAt), ID.old_urn], [...inside(room.u[0], S.urnsAt), ID.old_urn], [...inside(S.lampsAt[0], -S.lampsAt[1]), ID.salt_lamp], [...inside(S.lampsAt[0], S.lampsAt[1]), ID.salt_lamp],
  ].map(([x, z, id]) => [x, floorY + 1, z, id]));
  const level = {rect: boxAround(cx, cz, S.reach), draw: b => levelTerrain(b, discTarget(cx, cz, L, S.plateau, S.blend), S.clearAbove)};
  return columnPlan(spec, S.reach, drawCell, [crypt, decor], [level]);
}

/** The monument wonders. */
export const MONUMENT_WONDERS = [
  {key: "giants_chair", name: "Giant's Chair", weight: 1, reach: CHAIR.reach, odd: true, plan: planChair},
  {key: "orrery", name: "Old Orrery", weight: 1, reach: ORRERY.reach, odd: true, pure: true, plan: planOrrery},
  {key: "standing_stones", name: "Standing Stones", weight: 1.3, reach: STONES.reach, plan: planStones},
];
