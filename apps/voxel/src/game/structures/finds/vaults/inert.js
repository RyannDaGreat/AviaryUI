/**
 * Inert ruins: places with nothing in them to find and nothing to solve, only the sight of them. About one structure in three of the world's
 * vaults and dungeons is one of these. A fallen colonnade, a mossy court with a dry basin, a lone gatehouse.
 */
import {ID} from "../../../blocks.js";
import {slabId, stairId} from "../../kit.js";
import {planFixed, roll, inDisc} from "./shared.js";

/** Which brick a ruin cell uses: mostly stone, some mossy, a few cracked (rubble). */
const mossOr = (seed, u, v, y) => { const r = roll(seed, u, v, y, 1); return r < 0.35 ? ID.mossy_brick : r < 0.45 ? ID.rubble_brick : ID.stone_brick; };

/** Command. A fallen colonnade: two rows of pillars, most broken at different heights, a few toppled across the floor, a lintel remnant. */
function drawColonnade(f, b, {L, seed}) {
  const half = 4, length = 12, step = 4;
  for (let v = -length; v <= length; v += step) for (const side of [-1, 1]) {
    const u = side * half, standing = Math.floor(roll(seed, u, v, L, 2) * 8) + 1;
    f.fill(u, L, v, u, L, v, ID.polished);
    f.fill(u, L + 1, v, u, L + standing, v, ID.pillar);
    if (standing < 4) {
      const fall = Math.floor(roll(seed, u, v, L, 3) * 3) + 2; // a fallen piece lying toward the middle
      for (let k = 1; k <= fall; k++) f.set(u - side * k, L + 1, v + (k > 2 ? 1 : 0), ID.pillar);
    } else if (standing >= 6 && roll(seed, u, v, L, 4) < 0.6) f.fill(-half, L + standing + 1, v, half, L + standing + 1, v, slabId("stone_brick"), id => id === 0);
  }
  for (let v = -length; v <= length; v++) for (let u = -half + 1; u <= half - 1; u++) if (roll(seed, u, v, L, 5) < 0.3) f.set(u, L, v, mossOr(seed, u, v, L));
  for (let k = 0; k < 6; k++) { const u = Math.floor(roll(seed, k, 0, L, 6) * 9) - 4, v = Math.floor(roll(seed, k, 1, L, 6) * 25) - 12; f.set(u, L + 1, v, ID.fern); }
}

/** Command. A court: a ring wall with four gaps, broken to different heights, a dry basin in the middle with a stub of a column. */
function drawCourt(f, b, {L, seed}) {
  const radius = 9;
  for (let u = -radius; u <= radius; u++) for (let v = -radius; v <= radius; v++) {
    if (!inDisc(u, v, radius) || inDisc(u, v, radius - 1)) continue;
    const gap = (Math.abs(u) <= 1 || Math.abs(v) <= 1);
    if (gap) continue;
    const h = Math.floor(roll(seed, Math.floor(u / 2), Math.floor(v / 2), L, 2) * 5) + (roll(seed, u, v, L, 3) < 0.5 ? 0 : 1);
    f.set(u, L, v, ID.polished);
    for (let y = L + 1; y <= L + h; y++) f.set(u, y, v, mossOr(seed, u, v, y));
  }
  for (let u = -radius + 2; u <= radius - 2; u++) for (let v = -radius + 2; v <= radius - 2; v++) if (inDisc(u, v, 3) && !inDisc(u, v, 2)) f.set(u, L, v, ID.stone_brick);
  f.fill(-1, L, -1, 1, L, 1, ID.gravel);
  f.fill(0, L + 1, 0, 0, L + 1 + Math.floor(roll(seed, 0, 0, L, 7) * 3), 0, ID.pillar);
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4 + 0.4, u = Math.round(Math.cos(a) * 6), v = Math.round(Math.sin(a) * 6);
    if (roll(seed, u, v, L, 8) < 0.7) f.set(u, L + 1, v, ID[["fern", "tallgrass", "flower_bluebell"][k % 3]]);
  }
}

/** Command. A gatehouse: a tall archway with two stub towers and short runs of wall, one tower half gone. */
function drawGatehouse(f, b, {L, seed}) {
  const towerHalf = 2, gap = 2, towerAt = gap + towerHalf + 1;
  for (const side of [-1, 1]) {
    const cu = side * towerAt, h = side === (roll(seed, 0, 0, L, 2) < 0.5 ? -1 : 1) ? 9 : 5 + Math.floor(roll(seed, side, 1, L, 3) * 3);
    for (let u = cu - towerHalf; u <= cu + towerHalf; u++) for (let v = -towerHalf; v <= towerHalf; v++) {
      const edge = Math.abs(u - cu) === towerHalf || Math.abs(v) === towerHalf;
      f.set(u, L, v, ID.polished);
      if (!edge) continue;
      const cut = Math.floor(roll(seed, u, v, L, 4) * 3);
      for (let y = L + 1; y <= L + h - cut; y++) f.set(u, y, v, mossOr(seed, u, v, y));
    }
    for (let u = cu + side * (towerHalf + 1); Math.abs(u) <= towerAt + 9; u += side) {
      const h2 = Math.max(0, 3 - Math.floor((Math.abs(u) - towerAt) / 3) + Math.floor(roll(seed, u, 0, L, 5) * 2) - 1);
      f.set(u, L, 0, ID.polished);
      for (let y = L + 1; y <= L + h2; y++) f.set(u, y, 0, mossOr(seed, u, 0, y));
    }
  }
  const archTop = L + 6;
  for (let u = -gap; u <= gap; u++) for (let v = -1; v <= 1; v++) {
    f.set(u, L, v, ID.polished);
    if (Math.abs(u) === gap) f.fill(u, L + 1, v, u, archTop, v, ID.pillar);
  }
  for (const u of [-gap, gap]) f.set(u, archTop + 1, 0, stairId("stone_brick", u < 0 ? f.face(1) : f.face(3)));
  f.fill(-gap + 1, archTop + 1, 0, gap - 1, archTop + 1, 0, ID.stone_brick); f.set(0, archTop + 2, 0, slabId("stone_brick"));
  for (let k = 0; k < 4; k++) f.set(Math.floor(roll(seed, k, 2, L, 6) * 3) - 1, L + 1, 1 + (k % 2) * -2, ID.fern);
}

/** Level of a small rectangle (local [u0, v0, u1, v1]) for each type: enough to stand the ruin on flat ground. */
const FLAT = {colonnade: [-6, -14, 6, 14], court: [-11, -11, 11, 11], gatehouse: [-14, -4, 14, 4]};

/** An inert type: name, weight and its drawing. */
const inert = (key, name, weight, reach, draw) => ({key, name, weight, reach, pure: true, poi: "ruin", plan: (gen, spec) => planFixed(spec, reach, FLAT[key], draw)});

/** The inert ruins. */
export const INERT = [
  inert("colonnade", "Fallen Colonnade", 1.5, 19, drawColonnade),
  inert("court", "Mossy Court", 1.5, 16, drawCourt),
  inert("gatehouse", "Lone Gatehouse", 1.5, 19, drawGatehouse),
];
