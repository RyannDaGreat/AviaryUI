/**
 * Places rows of the liminal places (vast/places.js lists them; places.js registers them): one row per set piece of the Yellow Rooms, plus the
 * rows of the home world (the seams and the field stair, added by mall/places.js). A Yellow Rooms row works from anywhere: inside the level
 * it is an ordinary spot (the nearest piece of its kind); from another world it hands back a `travel` spot that links into the level and
 * puts the player at the piece nearest the arrival room.
 */
import {seedToInt} from "../noise.js";
import {PIECES, nearestPiece, pieceSpot} from "./gen.js";
import {YELLOW_ROOMS} from "./catalog.js";

/** Menu group of the rows. */
export const GROUP = "Liminal places";
/** Piece cells searched round the player for the nearest piece of a kind (64 blocks each, so about 2.5 km); rare pieces sit within it on any seed. */
const RINGS = 40;

/**
 * Query. The spot of the nearest piece of a kind in a Yellow Rooms generator, or null.
 *
 * @param {number} seed - integer seed of the level
 * @param {string} id - piece id
 * @param {{x: number, z: number}} from
 */
export function pieceSpotNear(seed, id, from) {
  const found = nearestPiece(seed, id, from.x, from.z, RINGS);
  return found && {...pieceSpot(found.plan), pitch: 0, exact: true};
}

/**
 * Query. A Places row for one set piece.
 *
 * @param {object} piece - a PIECES row
 * @returns {object} {id, label, group, blurb, locate}
 */
function pieceRow(piece) {
  return {
    id: `yellowrooms:${piece.id}`, label: `Backrooms: ${piece.label}`, group: GROUP, blurb: piece.blurb,
    locate(gen, from) {
      if (gen.liminal) return pieceSpotNear(gen.liminal.seed, piece.id, from);
      return {x: 0, y: 0, z: 0, yaw: 0, travel: async g => {
        const s = pieceSpotNear(seedToInt(g.ages.homeSeed ?? g.seed), piece.id, {x: 0, z: 0});
        if (!s) return `No ${piece.label} near the first room.`;
        await g.ages.link(YELLOW_ROOMS.id, {arrive: spec => ({...spec, player: {...spec.player, x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: 0}})});
        return `Backrooms: ${piece.label}`;
      }};
    },
  };
}

export const PLACES = PIECES.map(pieceRow);
