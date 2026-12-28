/**
 * Where the vampire castle is and how big it is (no imports, so the universe atlas, the Places menu and the creatures can read it cheaply;
 * site.js builds it from these numbers). Owner msg 152: a giant vampire castle with people on pikes outside it, vampires that stay in their
 * castle because they die in the light, and a cheat: shadow them with light.
 *
 * Local frame of the castle: (dx, dz) from the middle, +dz is south, the gate is in the south wall, the great hall and its crypt lie north of the
 * courtyard. Heights are blocks above L, the level of the plateau the castle stands on (site.js `castleLevel`).
 */

/**
 * The castle. x, z: the middle, inside the disc of ring 1 slot 0 (universe/regions.js: `vampire_castle`, centre 8000, 0, radius 800). It is not at the centre: a natural
 * tower, a ruin and an army camp stand within 100 blocks of it, one beside where the gate would be. The spot is the nearest hill (found by scanning the disc) with no natural
 * surface structure and no mine shaft within 110 blocks. rise: how far the crag lifts the land
 * (blocks) over the typical ground there, so the keep stands on a hill. plateau: half sizes [x, z] of the level top. blend: blocks from the
 * plateau's edge to where the crag meets the natural land (the slope is at most 1 block up per block along, so a walker climbs it).
 * reach: half size of the plan: the crag, the road and the field of pikes round it.
 */
export const CASTLE = {x: 7840, z: 130, rise: 18, plateau: [40, 36], blend: 58, reach: 176};

/** Curtain wall: outer half sizes [x, z], thickness, height above L (the wall walk is the top row), and the half width of the gate passage. */
export const WALL = {half: [34, 30], thick: 3, height: 9, gate: 1};
/** Corner towers: distance from the middle along each axis, radius, wall height and cone levels. */
export const CORNER = {at: [34, 30], radius: 5, height: 20, cone: 6};
/** The great hall (keep): outer x range, outer z range (north of the courtyard), wall thickness, ceiling height above L. */
export const KEEP = {x: 18, z: [-27, -3], thick: 2, ceiling: 11};
/** The bell tower in the courtyard: its middle, radius, floor spacing, number of floors, height of the wall. */
export const TOWER = {at: [-21, 11], radius: 5, floor: 8, floors: 3, height: 32};
/** The crypt under the great hall: floor level below L, room height, nave (z range), vault and cells (z range). */
export const CRYPT = {depth: 9, height: 5, nave: [-15, -7], wing: [-24, -17]};
/** The stair from the hall down to the crypt: x range, first z, number of steps (one block down each). */
export const STAIR = {x: [-15, -13], z0: -24, steps: 8};

/** Pikes: spacing along the road, the road's half width, the field's grid cell, the share of cells that hold a pike, the field's inner and outer radius. */
export const PIKES = {along: 4, roadHalf: 5, cell: 11, chance: 0.5, inner: 62, outer: 168};
/** The road from the gate south: half width, and how far it runs from the middle. */
export const ROAD = {half: 2, length: 172};

/** The vampires stay within this many blocks of the middle (the crag and the pike field): beyond it they turn back. */
export const GROUNDS = 112;

/** Pure function. Whether a world point is on the castle's grounds. @example onGrounds(8010, 5) // true */
export const onGrounds = (x, z, margin = 0) => Math.hypot(x - CASTLE.x, z - CASTLE.z) <= GROUNDS + margin;
