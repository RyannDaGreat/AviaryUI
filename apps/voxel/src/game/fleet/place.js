/**
 * Where the Fleet Anchorage is (no imports, so the universe atlas and the menus read it cheaply; site.js and carrier.js shape the world from it).
 * The anchorage is a flooded berth cut into the lake country south-east of the spawn, with the aircraft carrier moored in it. It is a fixed site
 * of the universe seed: every world of that seed has it, and nothing of it is saved until someone digs into it.
 *
 * Local frame of the carrier: u runs east (the bow points to +u), v runs south (starboard, the island's side), h is the height in blocks over
 * the sea's top water cell (y = SEA + h; the water fills every cell with h <= 0).
 */

/**
 * The berth every anchorage shares: berthU, berthV: half length and half width of the flooded basin with its sloping banks (the carrier itself is SHIP,
 * below); bank: how far the land is graded down to the water outside the basin (site.js: a hill beside the lake must not stand as a wall at the water); reach: how far a plan
 * reaches from its middle along x or z (the berth's half length, its bank and 2 more), read by the generator.
 */
export const BERTH = {berthU: 140, berthV: 56, bank: 40, reach: 182};

/**
 * The anchorages: x, z: the carrier's middle. Each is a fixed site of the universe seed, found with agents/.scratchpad/fleet290/findbay.mjs: 280 x 110 blocks
 * of lake in the sample world where the least ground has to go. The first is south-east of the spawn, the second west of it.
 */
export const ANCHORAGES = [
  {id: "carrier", name: "Aircraft Carrier", x: 1640, z: 1320, ...BERTH},
  {id: "carrier_west", name: "Western Carrier", x: -1880, z: 80, ...BERTH},
  // The enemy carrier group: far out, found with fleet290/findsea.mjs (deep water for the berth). Its deck holds enemy planes, its berth enemy ships (runtime.js garrison).
  {id: "carrier_enemy", name: "Enemy Carrier Group", x: -3040, z: -3240, ...BERTH, enemy: true},
];
/** The first anchorage (the default of places that need one). */
export const ANCHORAGE = ANCHORAGES[0];

/**
 * Pure function. The anchorage nearest to a point.
 *
 * @example nearestAnchorage(1500, 1300).id // "carrier"
 * @example nearestAnchorage(-1800, 0).id // "carrier_west"
 */
export const nearestAnchorage = (x, z) => ANCHORAGES.reduce((a, b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a);

/**
 * The carrier. halfU: half the length; halfDeck: half the width of the flight deck; deckH: the deck block's h (you stand at deckH + 1); keelH: the lowest
 * hull h; hMax: the highest cell (the top of the radar mast).
 */
export const SHIP = {halfU: 100, halfV: 20, halfDeck: 19, deckH: 9, keelH: -8, hMax: 32};

/**
 * The hangar elevator's shaft (carrier.js cuts it, lift.js is the platform): u from u0 to u1 and v within `half` of the middle line, from the hangar floor (h bottomH, the
 * platform's plate) up to the deck. It lies at the bow end of the hangar, so planes ride between the hangar and the deck.
 */
export const LIFT = {u0: 57, u1: 72, half: 9, bottomH: 2};
/**
 * The plane slots of a deck (u, v of the plane's middle, and its type): the first waits at the head of the runway, the rest park on the port side
 * (v < 0; a fighter's wings span 15 blocks, a bomber's 17 and its length is 25, the deck is 38 wide). Planes face the bow, so a slot clear of the runway
 * and of the island (v from 10) is clear of the others. `onWater` slots lie on the water beside the ship (the berth is 56 blocks to each side): the seaplanes.
 */
export const DECK_SLOTS = [
  {u: -86, v: 3, type: "fighter"},
  {u: -80, v: -12, type: "fighter"}, {u: -60, v: -12, type: "fighter"},
  {u: -35, v: -10, type: "bomber"}, {u: -5, v: -10, type: "bomber"},
  {u: 25, v: -12, type: "attack_jet"}, {u: 48, v: -10, type: "stealth_jet"},
  {u: 68, v: 4, type: "helicopter"}, {u: 86, v: -2, type: "transport_heli"},
  {u: -60, v: 38, type: "seaplane", onWater: true}, {u: 20, v: 38, type: "seaplane", onWater: true},
];
/** Where the carrier's vehicles wait: u, v of the middle, the kind and the paint. On the clear strip starboard of the bow, beside the transport helicopter. */
export const VEHICLE_SLOTS = [{u: 70, v: 12, kind: "jeep", palette: "forest"}];
/**
 * Where the deck crew stands: {u, v, kind} in the ship's frame, on the clear strip starboard of the parked planes (v 6), between the runway end and the island.
 * Six posts per carrier: four marines and two pilots.
 */
export const CREW_POSTS = [
  {u: -45, v: 6, kind: "marine"}, {u: -38, v: 6, kind: "marine"}, {u: -30, v: 6, kind: "pilot"},
  {u: -20, v: 6, kind: "marine"}, {u: -12, v: 6, kind: "pilot"}, {u: 30, v: 6, kind: "marine"},
];
/**
 * Where the ships lie (u, v from the carrier's middle, the ship's middle and its type): on the open water of the berth opposite the seaplanes' side (v < 0; the berth is
 * 56 blocks to each side, the ships are 7 wide and the destroyer 29 long).
 */
export const NAVAL_SLOTS = [
  {u: -20, v: -44, type: "destroyer"}, {u: 45, v: -30, type: "gunboat"}, {u: 70, v: -30, type: "gunboat"}, {u: -75, v: -44, type: "landing_craft"},
];
/**
 * Pure function. The deck slots an anchorage fills: all of them for a friendly carrier; for the enemy group only the planes that fly off a deck (no seaplanes on the
 * water, no transport helicopter).
 * @example slotsFor({}).length // 11
 * @example slotsFor({enemy: true}).every(s => !s.onWater && s.type !== "transport_heli") // true
 */
export const slotsFor = a => a.enemy ? DECK_SLOTS.filter(s => !s.onWater && s.type !== "transport_heli") : DECK_SLOTS;
/**
 * Pure function. The berth slots an anchorage fills: all for a friendly carrier; the enemy group has no landing craft.
 * @example shipSlotsFor({}).length // 4
 * @example shipSlotsFor({enemy: true}).map(s => s.type).includes("landing_craft") // false
 */
export const shipSlotsFor = a => a.enemy ? NAVAL_SLOTS.filter(s => s.type !== "landing_craft") : NAVAL_SLOTS;
/**
 * Pure function. The post a crew member walks to on its beat: the next in the list, the last to the first (deck traffic, marines.js).
 *
 * @param {{u: number, v: number}[]} posts @param {number} i - index of the member's own post
 * @returns {{u: number, v: number}}
 * @example nextPost([{u: 0, v: 0}, {u: 5, v: 0}, {u: 9, v: 1}], 2) // {u: 0, v: 0}
 * @example nextPost([{u: 0, v: 0}, {u: 5, v: 0}], 0) // {u: 5, v: 0}
 */
export const nextPost = (posts, i) => posts[(i + 1) % posts.length];
/** The carrier faces east: yaw 0 faces -z, so -PI/2 faces +x. */
export const CARRIER_YAW = -Math.PI / 2;
