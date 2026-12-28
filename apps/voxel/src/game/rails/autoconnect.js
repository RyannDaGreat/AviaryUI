/**
 * Auto-connection: what a rail becomes when you place it next to other rails, and what the neighbours become. Pure: it reads the
 * network and returns the block edits; the caller (rails/runtime.js) applies them.
 *
 * Rules (the way Minecraft rails behave, plus slopes): a new normal rail joins up to two neighbours, a switch up to four. A
 * neighbour joins if it already has a port toward the new cell at the right height, or if it can be bent to have one (a straight,
 * curve or slope with a free end). A rail one block higher (next to this one) makes this cell a slope that climbs toward it; a rail
 * one block lower that is a slope facing this cell joins flat. Boosters, brakes, stations and detectors stay straight.
 */
import {PIECES, DX, DZ, opposite, portHeight, bendable, shapeFor, shapeForSwitch} from "./pieces.js";

/** The three places a neighbour in direction d can be: level, one up (this cell climbs), one down (its slope faces us). */
const TRIES = [{dy: 0, kind: "flat", hn: 0}, {dy: 1, kind: "up", hn: 0}, {dy: -1, kind: "down", hn: 1}];

/**
 * Query. The piece key a neighbour must become to gain a port `dir` of height `hn`, or null when it cannot.
 * A bendable neighbour with both ports in use, or any special piece, cannot.
 *
 * @param {import("./net.js").RailNet} net
 * @param {{x: number, y: number, z: number, piece: object}} n
 * @param {number} dir - the new port (pointing at the cell being placed)
 * @param {number} hn - its height
 * @returns {string|null}
 */
export function fitNeighbour(net, n, dir, hn) {
  if (!bendable(n.piece)) return null;
  const links = n.piece.ports.filter(p => p !== dir && net.link(n, p));
  if (links.length > 1) return null;
  const other = links.length ? links[0] : opposite(dir), ho = links.length ? portHeight(n.piece, other) : 0;
  if (hn && ho) return null;
  if (!hn && !ho) return shapeFor([dir, other]);
  if (opposite(dir) !== other) return null; // a slope is a straight climb: no bend while it climbs
  return shapeFor([dir, other], hn ? dir : other);
}

/**
 * Query. Candidate neighbours of a cell: for each direction the first rail found level, above or below, with the key it must have to join.
 * @returns {Array<{d: number, kind: string, n: object, has: boolean, fit: string}>}
 */
export function candidates(net, x, y, z) {
  const out = [];
  for (let d = 0; d < 4; d++) {
    const o = opposite(d);
    for (const t of TRIES) {
      const n = net.pieceAt(x + DX[d], y + t.dy, z + DZ[d]);
      if (!n) continue;
      const has = n.piece.ports.includes(o) && portHeight(n.piece, o) === t.hn;
      const fit = has ? n.piece.key : fitNeighbour(net, n, o, t.hn);
      if (fit) { out.push({d, kind: t.kind, n, has, fit}); break; }
    }
  }
  return out;
}

/** Pure function. Chooses up to two candidates for a normal rail: an opposite pair first, then a corner, then one. A climbing neighbour only pairs with the opposite side. */
function choosePair(list) {
  const score = (a, b) => (opposite(a.d) === b.d ? 4 : 0) + (a.has ? 1 : 0) + (b.has ? 1 : 0);
  const ok = (a, b) => !(a.kind === "up" || b.kind === "up") || opposite(a.d) === b.d;
  let best = null;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (ok(list[i], list[j]) && (!best || score(list[i], list[j]) > best.score)) best = {pair: [list[i], list[j]], score: score(list[i], list[j])};
  if (best) return best.pair;
  return list.length ? [[...list].sort((a, b) => (b.has ? 1 : 0) - (a.has ? 1 : 0))[0]] : [];
}

/**
 * Query. The result of placing a rail piece at a cell: the key of the new piece and the edits of neighbours that bend to join it.
 *
 * @param {import("./net.js").RailNet} net
 * @param {number} x @param {number} y @param {number} z - the cell
 * @param {string} baseKey - the piece being placed (an item's first piece, e.g. "track_x" or "track_cross")
 * @param {number} facing - the player's facing (0 north .. 3 west): the direction of a lone rail, and of a switch's side branch
 * @returns {{key: string, edits: Array<{x: number, y: number, z: number, key: string}>}}
 */
export function planPlace(net, x, y, z, baseKey, facing) {
  const kind = PIECES[baseKey].kind, list = candidates(net, x, y, z);
  const edit = c => ({x: c.n.x, y: c.n.y, z: c.n.z, key: c.fit});
  if (kind === "tee" || kind === "cross") {
    const flat = list.filter(c => c.kind !== "up"), dirs = flat.map(c => c.d);
    for (const d of [(facing + 1) % 4, ...[0, 1, 2, 3]]) { if (dirs.length >= 3) break; if (!dirs.includes(d)) dirs.push(d); }
    const key = shapeForSwitch([...dirs].sort(), 0);
    return {key, edits: flat.filter(c => !c.has).map(edit)};
  }
  const special = kind !== "straight" && kind !== "curve" && kind !== "slope";
  let chosen = choosePair(special ? list.filter(c => c.kind !== "up" && c.kind !== "down") : list);
  if (special && chosen.length === 2 && opposite(chosen[0].d) !== chosen[1].d) chosen = chosen.slice(0, 1); // specials are straight: keep one side
  const dirs = chosen.map(c => c.d), up = chosen.find(c => c.kind === "up");
  let key;
  if (special) {
    const axisDir = dirs.length ? dirs[0] : facing, base = baseKey.replace(/_[a-z]$/, "").replace(/_on$/, "");
    key = kind === "boost" ? `track_boost_${"nesw"[dirs.length && axisDir % 2 === facing % 2 ? facing : axisDir]}` : `${base}_${axisDir % 2 === 0 ? "z" : "x"}`;
    if (kind === "detect") key = `track_detect_${axisDir % 2 === 0 ? "z" : "x"}`;
  } else if (up) key = shapeFor([up.d, opposite(up.d)], up.d);
  else key = shapeFor(dirs.length ? dirs : [facing]);
  return {key, edits: chosen.filter(c => !c.has).map(edit)};
}
