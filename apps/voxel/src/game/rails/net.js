/**
 * RailNet: the track graph a cart moves on. Two sources of Tracks:
 *  - cell rails, read from the blocks of the world on demand (a Track per piece and port pair, cached);
 *  - registered spline tracks (coasters), added by the theme park code with their links.
 * The network only answers "what comes after this end of this track" and "which track is under this point"; the cart physics is in cart.js.
 *
 * `world.getBlock(x, y, z)` returns the block id (0 air, -1 unloaded). `railOf(id)` returns the piece descriptor of a rail block or undefined.
 */
import {Track} from "./track.js";
import {DX, DZ, PIECES, opposite, portHeight, neighbourOffsets, cellPath, chooseExit} from "./pieces.js";

/** Speed limit (blocks per second) on the curved path of a cell piece. Above it the cart scrubs speed, far above it the cart leaves the track. See research.md section 6. */
export const CURVE_LIMIT = 12;
/** Cached cell tracks before the cache is dropped and rebuilt on demand. */
const CACHE_MAX = 6000;

export class RailNet {
  /**
   * @param {{getBlock: (x: number, y: number, z: number) => number}} world
   * @param {(id: number) => (object|undefined)} railOf
   */
  constructor(world, railOf) {
    this.world = world; this.railOf = railOf;
    /** @type {Map<string, Track>} */
    this.cache = new Map();
    /** Registered spline tracks by id. */
    this.splines = new Map();
  }

  /** Query. The piece at a cell: {id, piece} or null. */
  pieceAt(x, y, z) {
    const id = this.world.getBlock(x, y, z), found = id > 0 ? this.railOf(id) : undefined;
    return found ? {id, piece: found.virtual ? this.cartPiece(x, y, z) : found, x, y, z} : null;
  }

  /** Query. The straight under an ore cart block: along x when a rail east or west of it points at it, else along z. */
  cartPiece(x, y, z) {
    const faces = (dx, port) => { const id = this.world.getBlock(x + dx, y, z), p = id > 0 ? this.railOf(id) : undefined; return !!p && p.ports.includes(port); };
    return faces(1, 3) || faces(-1, 1) ? PIECES.mine_rail_x : PIECES.mine_rail_z;
  }

  /**
   * Query. The rail a port of a cell piece connects to: the neighbouring cell whose piece has the opposite port at the matching
   * height, or null. `cell` is {x, y, z, piece}.
   */
  link(cell, port) {
    const h = portHeight(cell.piece, port);
    for (const o of neighbourOffsets(port, h)) {
      const n = this.pieceAt(cell.x + o.dx, cell.y + o.dy, cell.z + o.dz);
      if (n && n.piece.ports.includes(opposite(port)) && portHeight(n.piece, opposite(port)) === o.height) return n;
    }
    return null;
  }

  /**
   * Query (cached). The Track of a piece between two ports; end 0 is port `a`, end 1 port `b` (a < b).
   *
   * @param {{x: number, y: number, z: number, id: number, piece: object}} cell
   * @param {number} a @param {number} b - port directions, a < b
   * @returns {Track}
   */
  cellTrack(cell, a, b) {
    const key = `${cell.x},${cell.y},${cell.z}:${cell.id}:${a}:${b}`;
    let t = this.cache.get(key);
    if (t) return t;
    if (this.cache.size > CACHE_MAX) this.cache.clear();
    const {piece} = cell, ha = portHeight(piece, a), hb = portHeight(piece, b);
    const pts = cellPath(a, b, ha, hb).map(p => [cell.x + p[0], cell.y + p[1], cell.z + p[2]]);
    const curved = opposite(a) !== b, zones = [], len = 1.2;
    if (piece.kind === "boost") zones.push({kind: "boost", from: 0, to: len, sign: piece.arrow === b ? 1 : -1});
    else if (["brake", "station", "detect"].includes(piece.kind)) zones.push({kind: piece.kind, from: 0, to: len, stop: 0.5, on: piece.on, hard: true}); // a cell brake or station stops the cart at once
    else if (piece.kind === "cage") zones.push({kind: "station", from: 0, to: len, stop: 0.5, hard: true, cage: true, dwell: Infinity}); // the floor of a mine cage: holds the cart until the lift has taken it where it goes (rails/runtime.js)
    else if (piece.kind === "haul") zones.push({kind: "haul", from: 0, to: Infinity, sign: piece.hi === b ? 1 : -1}); // a rope-hauled slope: pulled up, lowered at a set speed (rails/cart.js)
    t = new Track({pts, id: key, zones, flags: {cell: [cell.x, cell.y, cell.z], a, b, kind: piece.kind, limit: curved ? CURVE_LIMIT : undefined, derail: curved, blockId: cell.id}});
    this.cache.set(key, t);
    return t;
  }

  /** Query. Whether a cell track still matches the world (its block is unchanged). Spline tracks are always valid. */
  valid(track) {
    const c = track.flags.cell;
    return !c || this.world.getBlock(c[0], c[1], c[2]) === track.flags.blockId;
  }

  /**
   * Query. Enters a cell piece by a port and chooses the way out.
   *
   * @param {object} cell - {x, y, z, id, piece}
   * @param {number} entry - port the cart comes in by
   * @param {-1|0|1} wish - rider's choice at a junction
   * @returns {{track: Track, end: number, exit: number, junction: boolean}}
   */
  enter(cell, entry, wish) {
    const exit = chooseExit(cell.piece.ports, entry, wish, cell.piece), a = Math.min(entry, exit), b = Math.max(entry, exit);
    return {track: this.cellTrack(cell, a, b), end: entry === a ? 0 : 1, exit, junction: cell.piece.ports.length > 2};
  }

  /**
   * Query. What follows the end `end` of `track` for a cart that wants `wish` at junctions: {track, end, junction, exit} for the
   * track the cart continues on and the end it enters at, or null at a dead end.
   */
  exits(track, end, wish = 0) {
    const f = track.flags;
    if (f.cell) {
      const cell = this.pieceAt(...f.cell);
      if (!cell) return null;
      const port = end === 0 ? f.a : f.b, next = this.link(cell, port);
      return next ? this.enter(next, opposite(port), wish) : null;
    }
    const list = track.links[end];
    if (!list.length) return null;
    const pick = list.length > 1 ? list[(wish > 0 ? 1 : 0) % list.length] : list[0];
    return {track: pick.track, end: pick.end, exit: -1, junction: list.length > 1};
  }

  /**
   * Query. What the next piece ahead is, for the junction indicator: the exit a cart would take at the end of `track` for `wish`, with
   * the options, or null when the next piece is not a junction.
   *
   * @returns {{x: number, y: number, z: number, entry: number, exit: number, options: number[]}|null}
   */
  junctionAhead(track, end, wish) {
    const f = track.flags;
    if (!f.cell) return null;
    const cell = this.pieceAt(...f.cell);
    if (!cell) return null;
    const port = end === 0 ? f.a : f.b, next = this.link(cell, port);
    if (!next || next.piece.ports.length < 3) return null;
    const entry = opposite(port);
    return {x: next.x, y: next.y, z: next.z, entry, exit: chooseExit(next.piece.ports, entry, wish, next.piece), options: next.piece.ports.filter(p => p !== entry)};
  }

  /** Command. Adds a spline track (a coaster) so it can be found by id and ridden. */
  addSpline(track) { this.splines.set(track.id, track); return track; }

  /** Command. Removes a spline track. */
  removeSpline(id) { this.splines.delete(id); }

  /** Command. Joins the end of one track to the start of another (both directions): the cart leaving `a` at `endA` enters `b` at `endB`. */
  connect(a, endA, b, endB) {
    a.links[endA].push({track: b, end: endB});
    b.links[endB].push({track: a, end: endA});
  }

  /**
   * Query. The track and distance to board at a block cell: the path through the cell nearest to a point.
   *
   * @param {number[]} cell - [x, y, z]
   * @param {number[]} point - world point (the spot aimed at)
   * @returns {{track: Track, s: number}|null}
   */
  boardAt(cell, point) {
    const c = this.pieceAt(...cell);
    if (!c) return null;
    const ports = c.piece.ports, tracks = [];
    for (let i = 0; i < ports.length; i++) for (let j = i + 1; j < ports.length; j++) tracks.push(this.cellTrack(c, Math.min(ports[i], ports[j]), Math.max(ports[i], ports[j])));
    let best = null;
    for (const t of tracks) { const n = t.nearest(point); if (!best || n.dist < best.dist) best = {track: t, s: n.s, dist: n.dist}; }
    return best;
  }

  /**
   * Query. The spline track nearest to a ray, within `reach` blocks along it and `radius` blocks off it.
   *
   * @param {number[]} origin @param {number[]} dir - unit
   * @returns {{track: Track, s: number, t: number}|null}
   */
  rayTrack(origin, dir, reach, radius = 0.9) {
    let best = null;
    for (const tr of this.splines.values()) {
      const {lo, hi} = tr.box;
      const near = [0, 1, 2].map(a => Math.max(lo[a], Math.min(hi[a], origin[a])));
      if (Math.hypot(near[0] - origin[0], near[1] - origin[1], near[2] - origin[2]) > reach + radius) continue; // the track's box is out of reach
      for (let i = 0; i < tr.n; i++) {
        const p = tr.P[i], d = [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]], t = d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2];
        if (t < 0 || t > reach) continue;
        const off = Math.hypot(d[0] - dir[0] * t, d[1] - dir[1] * t, d[2] - dir[2] * t);
        if (off < radius && (!best || t < best.t)) best = {track: tr, s: i * tr.h, t};
      }
    }
    return best;
  }
}
