/**
 * Kyoto: the trees of the district, drawn into a frame: autumn maples (red and amber leaves), cherries (pink and white blossom), pines and bamboo. Each is a few blocks of
 * trunk and a blob of leaves put into air only, so a tree never cuts a wall or a gate. All are Commands.
 */
import {P, roll} from "./palette.js";

/** Kinds of tree and their weights for a hillside: maples most, then cherries, then pines. */
const HILL_KINDS = [["maple", 5], ["cherry", 3], ["pine", 2]];

/**
 * Pure function. The kind of tree a roll in [0, 1) picks on a hillside.
 *
 * @param {number} r
 * @returns {"maple"|"cherry"|"pine"}
 * @example hillKind(0.1) // "maple"
 * @example hillKind(0.6) // "cherry"
 * @example hillKind(0.95) // "pine"
 */
export function hillKind(r) {
  let at = r * HILL_KINDS.reduce((s, [, w]) => s + w, 0);
  for (const [kind, w] of HILL_KINDS) { at -= w; if (at < 0) return kind; }
  return HILL_KINDS.at(-1)[0];
}

/** Command. A blob of leaves: a flattened ball of radius r (blocks) around (u, y, v), into air only. @param {object} f @param {number} u @param {number} y @param {number} v @param {number} r @param {number} id */
function ball(f, u, y, v, r, id) {
  for (let dy = -1; dy <= r; dy++) for (let du = -r; du <= r; du++) for (let dv = -r; dv <= r; dv++) {
    if (du * du + dv * dv + dy * dy * 1.6 <= r * r + 0.5) f.fill(u + du, y + dy, v + dv, u + du, y + dy, v + dv, id, old => old === 0);
  }
}

/**
 * Command. One tree standing on the ground block at (u, ground, v).
 *
 * @param {object} f - frame @param {number} u @param {number} ground - y of the top ground block @param {number} v
 * @param {number} r - a roll in [0, 1) for the size and the colour @param {string} [kind] - "maple", "cherry" or "pine" (by `r` when omitted)
 */
export function drawTree(f, u, ground, v, r, kind = hillKind(r)) {
  const tall = 3 + Math.floor(r * 3);
  if (kind === "pine") {
    f.fill(u, ground + 1, v, u, ground + tall + 3, v, P.pineLog);
    for (let i = 0; i < 4; i++) ball(f, u, ground + tall + i - 1, v, 3 - Math.floor(i / 2), P.pineLeaves);
    return;
  }
  const log = kind === "cherry" ? P.cherryLog : P.oakLog;
  const leaves = kind === "cherry" ? (r > 0.5 ? P.cherry : P.cherry2) : (r > 0.5 ? P.maple : P.maple2);
  f.fill(u, ground + 1, v, u, ground + tall, v, log);
  ball(f, u, ground + tall, v, 3, leaves);
  ball(f, u + 1, ground + tall + 1, v, 2, leaves);
}

/**
 * Command. A bamboo stalk: a column of bamboo blocks with a few leaf blocks at the top, `h` tall.
 *
 * @param {object} f @param {number} u @param {number} ground @param {number} v @param {number} h
 */
export function drawBamboo(f, u, ground, v, h) {
  f.fill(u, ground + 1, v, u, ground + h, v, P.bamboo);
  f.fill(u, ground + h + 1, v, u, ground + h + 1, v, P.bambooLeaf, old => old === 0);
  for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) f.fill(u + du, ground + h, v + dv, u + du, ground + h, v + dv, P.bambooLeaf, old => old === 0);
}

/**
 * Pure function. The stalks of a bamboo grove: cells on a jittered grid of pitch 2, with a straight lane (width `lane`) along u kept open, each with a height.
 *
 * @param {number} seed @param {number[]} box - [u0, v0, u1, v1] @param {number} laneV - v of the open lane's middle @param {number} lane - its half width
 * @returns {{u: number, v: number, h: number}[]}
 * @example groveStalks(1, [0, 0, 9, 9], 4, 1).every(s => Math.abs(s.v - 4) > 1) // true
 */
export function groveStalks(seed, [u0, v0, u1, v1], laneV, lane) {
  const out = [];
  for (let u = u0; u <= u1; u += 2) for (let v = v0; v <= v1; v += 2) {
    const ju = u + Math.floor(roll(seed, u, v, 1) * 2), jv = v + Math.floor(roll(seed, u, v, 2) * 2);
    if (Math.abs(jv - laneV) <= lane || jv > v1 || ju > u1) continue;
    out.push({u: ju, v: jv, h: 7 + Math.floor(roll(seed, u, v, 3) * 8)});
  }
  return out;
}
