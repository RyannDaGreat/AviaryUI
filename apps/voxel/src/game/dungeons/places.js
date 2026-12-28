/**
 * Places rows of the dungeons (places.js registers them in the group "Dungeons"): for each kind that is built, its nearest entrance shrine,
 * and inside its nearest dungeon the set piece and the treasure chamber. Each looks the site up through the big-structure grid.
 */
import {KINDS} from "./kinds.js";
import {kindIsBuilt} from "./rooms/index.js";
import {CELL, KIND_NAME} from "./constants.js";
import {doorBetween} from "./layout.js";
import {SHRINE_HALF, SHRINE_STAND, clearSteps} from "./plan.js";
import {FACINGS} from "./geometry.js";
import {TIERS, TIER_STEP} from "./tier.js";

/** Group in the Places menu, and the time of day of a visit (the shrines stand in daylight; inside it is dark anyway). */
export const GROUP = "Dungeons", TIME = 0.35;
/** Pure function. The yaw that looks along a facing (yaw 0 looks toward -z, facing 0). @example yawOf(1) // -Math.PI / 2 */
export const yawOf = f => -f * Math.PI / 2;

/**
 * Pure function. The spot in front of a site's shrine door, on the cut path (surface.js drawApproach), looking at the door.
 *
 * @example // shrineSpot({x: -250, z: -853, yg: 83, layout: {entryFacing: 0}}) // {x: -249.5, y: 84, z: -863.5, yaw: -Math.PI, ...}
 */
export function shrineSpot(site) {
  const f = site.layout.entryFacing, [dx, dz] = FACINGS[f], d = SHRINE_HALF + SHRINE_STAND;
  return {x: site.x + dx * d + 0.5, y: site.yg + 1, z: site.z + dz * d + 0.5, yaw: yawOf((f + 2) & 3), pitch: 0, exact: true};
}

/**
 * Pure function. The spot just inside a challenge room's back door, looking along the room.
 */
export function roomSpot(site, room) {
  const d = doorBetween(site.layout.gx0, site.layout.gz0, room.enter[0], room.enter[1], room.facing), [dx, dz] = FACINGS[room.facing];
  return {x: d.x + dx * 1.5 + 0.5, y: room.y + 1, z: d.z + dz * 1.5 + 0.5, yaw: yawOf(room.facing), pitch: 0, exact: true};
}

/** Rings of site cells a search walks out (CELL blocks each): far enough to find every built kind somewhere. */
const SEARCH_RINGS = 12;

/**
 * Query. The nearest dungeon of a kind (or any) to a point, searching the site grid ring by ring outward (a generator: places.js runs it a
 * step per frame; each step asks one cell). Not places.js nearestInGrid: places.js imports this file, and the cycle would break a direct import.
 * The site found is checked against the surface structures last (plan.js clearSteps: slow, so once per search and spread over steps, not per cell); one
 * that fails is not built, and the search runs again without it.
 */
export function* nearestDungeon(gen, kindId, from) {
  if (!gen.vast) return null;
  const cx = Math.floor(from.x / CELL), cz = Math.floor(from.z / CELL), unbuilt = new Set();
  for (;;) {
    let best = null, bestD = Infinity;
    for (let r = 0; r <= SEARCH_RINGS; r++) {
      if (best && bestD < (r - 1) * CELL) break;
      for (let iz = cz - r; iz <= cz + r; iz++) for (let ix = cx - r; ix <= cx + r; ix++) {
        if (Math.max(Math.abs(ix - cx), Math.abs(iz - cz)) !== r) continue;
        const s = gen.vast.site(KIND_NAME, ix, iz);
        if (s && !unbuilt.has(s) && (!kindId || s.kind === kindId)) { const d = Math.hypot(s.x - from.x, s.z - from.z); if (d < bestD) { best = s; bestD = d; } }
        yield;
      }
    }
    if (!best || (yield* clearSteps(gen, best))) return best;
    unbuilt.add(best);
    yield;
  }
}

/** Pure function. The Places rows of one kind. */
function rowsOf(kind) {
  const near = (gen, from) => nearestDungeon(gen, kind.id, from);
  const inRoom = role => function* (gen, from) { const s = yield* near(gen, from); const room = s?.layout.rooms.find(r => r.role === role); return room ? roomSpot(s, room) : null; };
  return [
    {id: `dungeon:${kind.id}`, label: `${kind.name}: the entrance`, group: GROUP, time: TIME,
      blurb: `The shrine over the stair into the nearest ${kind.name.toLowerCase()}. Danger rises with every level down, and with every ${TIER_STEP} blocks from the start (tiers 1 to ${TIERS}). A Delve Key raises it more.`,
      locate: function* (gen, from) { const s = yield* near(gen, from); return s && shrineSpot(s); }},
    {id: `dungeon:${kind.id}:setpiece`, label: `${kind.name}: the ${kind.setPiece}`, group: GROUP, time: TIME,
      blurb: `The deepest trial of the nearest ${kind.name.toLowerCase()}.`, locate: inRoom("setpiece")},
    {id: `dungeon:${kind.id}:treasure`, label: `${kind.name}: the treasure chamber`, group: GROUP, time: TIME,
      blurb: `The vault at the bottom of the nearest ${kind.name.toLowerCase()}: a boss sleeps on the seal, and the relic waits beyond. Mind what lifting it does.`, locate: inRoom("treasure")},
  ];
}

export const DUNGEON_PLACES = KINDS.filter(kindIsBuilt).flatMap(rowsOf);
