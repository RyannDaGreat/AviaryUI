/**
 * The Yellow Rooms as a node of the level graph (registry.js). The level itself is gen.js / terrain.js / runtime.js; this file only says
 * how it joins the others: its link pieces (links.js) are the portals out, and a player arriving from another level is put in the
 * link piece nearest the arrival room.
 */
import {YELLOW_ROOMS} from "../catalog.js";
import {PIECES, nearestPiece, pieceSpot} from "../gen.js";
import {FLOOR} from "../layout.js";

/** Piece cells searched round the arrival room for a link piece (64 blocks each): far more than the share of link pieces (gen.js LINK_SHARE) needs. */
const RINGS = 40;
/** The link piece a player arrives in, by the level they come from. */
const ARRIVAL_PIECE = {chasm: "link_fire", hotel: "link_elevator", stacks: "link_ladder"};
const LINKS = PIECES.filter(p => p.portal);
/** Blocks below the carpet that count as falling out of the level. */
export const FALL_OUT = 14;
/** Where falling out of the bottom of the level leads: the household room under the chasm's gallery (levels/chasm). */
export const FALL_TO = {to: "chasm", arrive: "house", text: "You fall a long way, and land on a hard floor in a quiet, beige room."};

export const YELLOW = {
  id: YELLOW_ROOMS.id, age: YELLOW_ROOMS,
  /**
   * Query. The portals of the link pieces nearest the arrival room, and the fall out of the bottom of the level.
   * @param {number} seed - integer seed
   * @returns {{id: string, at: number[], to: string, arrive?: string, text?: string}[]}
   */
  portals(seed) {
    const links = LINKS.map(piece => {
      const found = nearestPiece(seed, piece.id, 0, 0, RINGS);
      if (!found) throw new Error(`liminal: no ${piece.id} piece within ${RINGS} rings of the arrival room (seed ${seed})`);
      const s = pieceSpot(found.plan);
      return {id: piece.id, at: [s.x, s.y, s.z], ...piece.portal};
    });
    return [...links, {id: "fall", at: [0, FLOOR - FALL_OUT - 1, 0], ...FALL_TO}];
  },
  /** Query. Where a player coming from another level arrives: in front of the piece that leads back. */
  entry(from, seed) {
    const id = ARRIVAL_PIECE[from];
    if (!id) return null;
    const found = nearestPiece(seed, id, 0, 0, RINGS);
    if (!found) throw new Error(`liminal: no ${id} piece within ${RINGS} rings of the arrival room (seed ${seed})`);
    const s = pieceSpot(found.plan);
    return {x: s.x, y: s.y, z: s.z, yaw: s.yaw};
  },
};
