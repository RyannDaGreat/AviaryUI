/**
 * The rewards of a Light Garden: what stands on the plaza before the garden is solved, and what happens when it is. Each reward is one function of a
 * context `c` (see site.js `rewardContext`): it draws the unsolved state with `c.put` and queues the solved state with `c.later`. The same code runs in
 * the world workers (the drawing) and gives the main thread the list of steps (blocks to place, sounds, effects) to run when the lamps burn, so the
 * two can never disagree.
 *
 * Local frame: (u, v) like the plan, y absolute; `c.L` is the plaza level (top ground block), `c.FC` the feature's middle [u, v] at the back of the plaza.
 * A step is {t: seconds after the solve, blocks?: [[u, y, v, id]], sound?, say?, fx?: {name, at: [u, y, v]}, force?: true}. `force` lets a step replace
 * blocks that are not air (the stone figure that turns to gold); other steps only fill air and plants.
 */
import {ID} from "../blocks.js";
import {stairId, turnFacing} from "../structures/kit.js";

/** Kinds a lone garden may have, with weights. A garden that belongs to a constellation has the kind "star". */
export const SINGLE_KINDS = [["vault", 3], ["stair", 2], ["tree", 2], ["fountain", 2], ["statue", 2], ["garden", 2]];
export const ALL_KINDS = [...SINGLE_KINDS.map(k => k[0]), "star"];
/** Seconds between the parts of a reward that builds itself one piece after another. */
const BUILD_BEAT = 0.25;
/** A tall stair or tower: its height above the plaza (the platform is the last block), as the garden towers. */
const STAIR_TOWER_HEIGHT = 12;

/** Pure function. The 16 cells of the ring of radius 2 round a tower's middle, clockwise from the north west corner: [[u, v], ...]. @example RING[0] // [-2, -2] */
export const RING = (() => {
  const ring = [];
  for (let u = -2; u <= 2; u++) ring.push([u, -2]);
  for (let v = -1; v <= 2; v++) ring.push([2, v]);
  for (let u = 1; u >= -2; u--) ring.push([u, 2]);
  for (let v = 1; v >= -1; v--) ring.push([-2, v]);
  return ring;
})();
/** Indices of the four corners of the ring (no step ends on a corner, because the platform is not adjacent to it). */
const RING_CORNERS = new Set([0, 4, 8, 12]);

/**
 * Pure function. The spiral stair round a tower: one step per ring cell, a block higher each, ending beside the platform. The first step is the
 * one nearest the south middle of the ring that leaves both ends off the corners.
 *
 * @param {number} height - blocks from the ground level to the platform's top surface (steps run up to height - 1 above the ground block)
 * @returns {{steps: Array<{cell: number[], rise: number, facing: number}>, crank: number[]}} rise: blocks above the ground level (1 = first step); facing: local facing the step climbs toward (0 N, 1 E, 2 S, 3 W); crank: the free ring cell before the first step
 *
 * @example spiralStair(10).steps.length // 9
 * @example spiralStair(10).steps.at(-1).rise // 9
 * @example RING.some(([u, v]) => u === spiralStair(10).crank[0] && v === spiralStair(10).crank[1]) // true
 */
export function spiralStair(height) {
  const count = height - 1, south = 10;
  const order = Array.from({length: 16}, (_, k) => k).sort((a, b) => Math.abs(a - south) - Math.abs(b - south));
  const start = order.find(s => !RING_CORNERS.has(s) && !RING_CORNERS.has((s + count - 1) % 16)) ?? 0;
  const toward = ([u0, v0], [u1, v1]) => (u1 > u0 ? 1 : u1 < u0 ? 3 : v1 > v0 ? 2 : 0);
  const steps = Array.from({length: count}, (_, i) => {
    const cell = RING[(start + i) % 16], next = RING[(start + i + 1) % 16];
    const last = i === count - 1, inward = Math.abs(cell[0]) === 2 ? (cell[0] > 0 ? 3 : 1) : cell[1] > 0 ? 0 : 2;
    return {cell, rise: i + 1, facing: last ? inward : toward(cell, next)};
  });
  return {steps, crank: RING[(start + 15) % 16]};
}

/** Pure function. The cells of a block ring or square: [[u, v], ...] at radius r round (cu, cv). @example squareRing(0, 0, 1).length // 8 */
export const squareRing = (cu, cv, r) => {
  const out = [];
  for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) if (Math.max(Math.abs(u), Math.abs(v)) === r) out.push([cu + u, cv + v]);
  return out;
};

/** Command. The pedestal and platform of a tall stone with a stair that is not there yet, at (cu, cv): shaft, 3 x 3 top. */
function stairTower(c, cu, cv) {
  const {L} = c, top = L + STAIR_TOWER_HEIGHT;
  for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) c.put(cu + u, L, cv + v, ID.stone_brick);
  for (let y = L + 1; y < top - 1; y++) c.put(cu, y, cv, ID.pillar);
  for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) c.put(cu + u, top - 1, cv + v, ID.polished);
  c.put(cu, top, cv, ID.lantern);
  const {steps} = spiralStair(STAIR_TOWER_HEIGHT);
  steps.forEach((s, i) => {
    const [u, v] = [cu + s.cell[0], cv + s.cell[1]], y = L + s.rise, blocks = [];
    for (let yy = L + 1; yy < y; yy++) blocks.push([u, yy, v, ID.stone_brick]);
    blocks.push([u, y, v, stairId("stone_brick", turnFacing(s.facing, c.rot))]);
    c.later(i * BUILD_BEAT, {blocks, sound: "stone_scrape"});
  });
  return (steps.length) * BUILD_BEAT;
}

/** @type {Record<string, (c: object) => void>} The reward kinds. */
export const REWARDS = {
  /** A hall in the hill behind the plaza with a sealed door of dark brick: it opens on two vault chests and a pedestal of rare things. */
  vault(c) {
    const {L} = c, [, v0] = c.FC, front = v0 - 2, back = v0 + 3;
    for (let y = L; y <= L + 5; y++) for (let v = front; v <= back; v++) for (let u = -5; u <= 5; u++) c.put(u, y, v, ID.stone_brick);
    for (let y = L + 1; y <= L + 4; y++) for (let v = front + 1; v <= back - 1; v++) for (let u = -4; u <= 4; u++) c.put(u, y, v, 0);
    for (let v = front + 1; v <= back - 1; v++) for (let u = -4; u <= 4; u++) c.put(u, L, v, ID.polished);
    for (let u = -5; u <= 5; u += 2) for (let y = L + 1; y <= L + 5; y++) c.put(u, y, front, ID.pillar);
    c.put(0, L + 4, front, ID.star_marble);
    const door = [];
    for (let u = -1; u <= 1; u++) for (let y = L + 1; y <= L + 3; y++) { c.put(u, y, front, u === 0 && y === L + 2 ? ID.lumen : ID.basalt_brick); door.push([u, y, front, 0]); }
    c.later(0, {blocks: door.filter(b => b[0] === 0), sound: "stone_scrape", say: "A slab of dark stone slides back. Behind it, a hall."});
    c.later(0.7, {blocks: door.filter(b => b[0] !== 0), sound: "stone_scrape", force: true});
    c.later(1.4, {blocks: [[-3, L + 1, back - 1, ID.vault_chest], [3, L + 1, back - 1, ID.vault_chest], [0, L + 1, back - 1, ID.pillar], [0, L + 4, v0, ID.lantern_hanging]], sound: "chest_open"});
    c.later(1.6, {fx: {name: "pedestal", at: [0, L + 2, back - 1]}});
  },
  /** A tall plain stone with no way up: when the garden burns a stair winds up round it, and a vault chest waits on top. */
  stair(c) {
    const end = stairTower(c, 0, c.FC[1] + 1), top = c.L + STAIR_TOWER_HEIGHT;
    c.later(end + 0.3, {blocks: [[0, top, c.FC[1] + 1, ID.vault_chest]], sound: "chest_open", say: "At the top of the stair, a chest."});
  },
  /** A dead tree in a bed of dry earth: it grows leaves from the bottom up and hangs fruit, and flowers come up round its foot. */
  tree(c) {
    const {L} = c, [, v0] = c.FC, trunkTop = L + 6, crown = [0, trunkTop, v0];
    for (const [u, v] of squareRing(0, v0, 3)) c.put(u, L, v, ID.stone_brick);
    for (let y = L + 1; y <= trunkTop; y++) c.put(0, y, v0, ID.oak_log);
    for (const [du, dv, y] of [[1, 0, L + 4], [-1, 0, L + 5], [0, 1, L + 5], [0, -1, L + 4]]) c.put(du, y, v0 + dv, ID.oak_log);
    for (const [du, dv] of [[2, 1], [-2, -1], [1, -2], [-1, 2]]) c.put(du, L + 1, v0 + dv, ID.dry_brush);
    const leaves = [];
    for (let dy = -2; dy <= 3; dy++) {
      const r = [1.6, 2.6, 3.1, 3.1, 2.4, 1.2][dy + 2], layer = [];
      for (let dv = -3; dv <= 3; dv++) for (let du = -3; du <= 3; du++) {
        if (Math.hypot(du, dv) > r || (du === 0 && dv === 0 && dy <= 0)) continue;
        const hangs = (du * 7 + dv * 13 + dy * 5 + 99) % 6 === 0 && dy <= -1; // fruit hangs on the underside of the crown, under leaves
        layer.push([crown[0] + du, crown[1] + dy, crown[2] + dv, hangs ? ID.fruit_apple : dy >= 2 || (du + dv + dy + 9) % 5 === 0 ? ID.blossom_leaves : ID.oak_leaves_lime]);
      }
      c.later(0.4 + (dy + 2) * 0.6, {blocks: layer, sound: "crystal_grow"});
    }
    c.later(4.4, {blocks: squareRing(0, v0, 2).map(([u, v], k) => [u, L + 1, v, [ID.flower_daisy, ID.flower_marigold, ID.flower_poppy][k % 3]]), say: "The dead tree is full of leaves."});
    c.later(0.2, {fx: {name: "bloom", at: crown}});
  },
  /** A dry basin round a stone spout: water comes back from the middle outward. */
  fountain(c) {
    const {L} = c, [, v0] = c.FC;
    for (const [u, v] of squareRing(0, v0, 3)) { c.put(u, L, v, ID.stone_brick); c.put(u, L + 1, v, ID.stone_brick); }
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) c.put(u, L, v0 + v, ID.gravel);
    for (let y = L + 1; y <= L + 3; y++) c.put(0, y, v0, ID.pillar);
    c.put(0, L + 4, v0, ID.lumen);
    for (const [r, t] of [[1, 0.2], [2, 1.2]]) c.later(t, {blocks: squareRing(0, v0, r).map(([u, v]) => [u, L + 1, v, ID.water_8]), sound: "water_rush"});
    c.later(2.2, {fx: {name: "splash", at: [0, L + 2, v0]}, say: "Water runs back into the fountain."});
  },
  /** A stone figure on a plinth: it turns to gold, and a deer and three glowmoths are let go. */
  statue(c) {
    const {L} = c, [, v0] = c.FC;
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) c.put(u, L, v0 + v, ID.polished);
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) c.put(u, L + 1, v0 + v, ID.stone_brick);
    c.put(0, L + 2, v0, ID.stone_brick);
    c.put(0, L + 3, v0, ID.statue);
    c.later(0, {blocks: [[0, L + 3, v0, ID.gold_plate], [0, L + 4, v0, ID.gold_plate], [0, L + 2, v0, ID.gold_plate]], force: true, sound: "crystal_grow", fx: {name: "gold", at: [0, L + 3, v0]}});
    c.later(1.2, {fx: {name: "release", at: [0, L + 1, v0 + 2]}, say: "The figure turns to gold, and what it held steps out."});
  },
  /** A dry bed of dead brush: it blooms from the middle outward. */
  garden(c) {
    const {L} = c, [, v0] = c.FC, flowers = [ID.flower_daisy, ID.flower_marigold, ID.flower_poppy, ID.flower_lavender, ID.flower_tulip, ID.flower_allium];
    for (const [u, v] of squareRing(0, v0, 4)) c.put(u, L, v, ID.stone_brick);
    for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) {
      c.put(u, L, v0 + v, ID.turf_dry);
      if ((u * 5 + v * 3 + 40) % 7 < 3) c.put(u, L + 1, v0 + v, ID.dry_brush);
    }
    for (let r = 0; r <= 3; r++) {
      const blocks = [];
      for (const [u, v] of r === 0 ? [[0, v0]] : squareRing(0, v0, r)) {
        blocks.push([u, L, v, ID.grass]);
        blocks.push([u, L + 1, v, (u * 3 + v * 7 + 70) % 4 === 0 ? ID.bush_bloom : flowers[Math.abs(u * 5 + v * 11) % flowers.length]]);
      }
      c.later(r * 0.5, {blocks, force: true, sound: r % 2 ? undefined : "crystal_grow", fx: r === 0 ? {name: "bloom", at: [0, L + 2, v0]} : undefined});
    }
    c.later(2.1, {say: "The dry bed is in flower."});
  },
  /** A short obelisk and a landing ring of star marble: a beam goes up from the obelisk when this garden is solved; the ring is where the sky answers. */
  star(c) {
    const {L} = c, [, v0] = c.FC;
    for (let y = L + 1; y <= L + 5; y++) c.put(0, y, v0 - 3, ID.pillar);
    c.put(0, L + 6, v0 - 3, ID.star_marble);
    for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) if (Math.hypot(u, v) <= 3.2) c.put(u, L, v0 + 1 + v, Math.hypot(u, v) > 2.2 ? ID.star_marble : ID.polished);
    c.later(0, {blocks: [[0, L + 6, v0 - 3, ID.lumen]], force: true, sound: "crystal_grow", fx: {name: "beam", at: [0, L + 7, v0 - 3]}, say: "A beam of light goes straight up into the sky."});
  },
};
