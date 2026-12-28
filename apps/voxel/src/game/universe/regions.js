/**
 * The space budget of the universe (agents/plans/world_atlas.md, section 7; owner 183: "our worlds are already starting to feel too crowded"):
 * the discs that big regions own, so each has room and none lands on another. A region row:
 *
 *   {id, kind, body, face, at: [x, z], radius, band, owner, danger, within?}
 *
 * - kind: a key of BUDGET (its radius comes from there unless the row gives one).   - body, face: as in universe/index.js ("home", "top").
 * - band: "surface" or "deep" (a deep disc, like Undermere's cavern, does not collide with surface regions over it).
 * - owner: the agent that builds it; "open" for a slot nobody has claimed.   - danger: 0 safe .. 5 deadly (shown on entry by the bestiary agent).
 * - within: the id of the region it sits inside on purpose (a gym in a creature region, the facility in the Old Lands); nested discs may overlap.
 *
 * Slots: ring 1 has RING_1.count slots on a circle of RING_1.radius round the spawn, ring 2 likewise. Slot centres are far enough apart that two
 * discs of SLOT_RADIUS never touch (`slotGap` says by how much). Everything here lies inside +-HALF_FACE, so the home cube (plan C5) keeps it.
 */

/** Half the home cube's face (plan C5: N = 131072, the largest a chart allows): everything on the top face lies within +-this of the spawn. */
export const HALF_FACE = 65536;
/** Radius (blocks) a region of each kind owns. Reasons: the size of what it holds plus a margin of open land, so neighbours do not crowd it. */
export const BUDGET = {
  old_lands: 2500,       // the classic demos, all within 2.5 km of the spawn
  creatures: 2000,       // a biome-confined creature region: about 8 minutes on foot across
  gym: 150,              // a Buddy gym building and its yard
  bandits: 600,          // a bandit camp with its lookouts and loot
  pirates: 800,          // a pirate cove with its bay
  dungeon: 400,          // a dungeon entrance and the rooms under it (300 deep)
  metropolis: 6000,      // the big city district (B3): a grid of blocks with towers to a few hundred metres
  vampire_castle: 800,   // the castle on its crag with the warning ground round it (B6)
  realm_portal: 100,     // the ready-made portal to the Nether-like realm (B5)
  liminal_mall: 400,     // the field staircase and the mall under it (B10)
  undermere: 1500,       // the buried city's cavern (deep band)
  facility: 1000,        // the test facility with its overworld entrances
  mountain: 12000,       // the real-size mountain's foot (summit 8848 over the sea)
  tank_arena: 260,       // the Tank Arena valley and its two mountains (tankarena/place.js reach 104) with open land round them
  airbase: 160,          // the airbase's pad (fleet/base_place.js reach 114) and its anti-air guns' field of fire
  fleet_anchorage: 200,  // the flooded berth (fleet/place.js reach 182) and the aircraft carrier in it, with water round them
  slot: 2000,            // an unclaimed ring slot
};
/** The slot rings round the spawn: circle radius (blocks) and slot count (slot 0 due east, then counter-clockwise seen from above). */
export const RING_1 = {radius: 8000, count: 12}, RING_2 = {radius: 20000, count: 18};
/** Ring 3: the mountain alone, this far out (its 12 km disc stays clear of ring 2's discs, which end at RING_2.radius + BUDGET.slot). */
export const MOUNTAIN_DISTANCE = 40000;

/**
 * Pure function. The centre [x, z] of slot `i` of a ring (rounded to whole blocks).
 *
 * @param {{radius: number, count: number}} ring @param {number} i
 * @returns {number[]}
 * @example slotCentre(RING_1, 0) // [8000, 0]
 * @example slotCentre(RING_1, 3) // [0, -8000]  (z grows to the south, so counter-clockwise from east is north)
 */
export function slotCentre(ring, i) {
  const a = 2 * Math.PI * i / ring.count;
  return [Math.round(Math.cos(a) * ring.radius) + 0, Math.round(-Math.sin(a) * ring.radius) + 0];
}

/**
 * Pure function. The open land between two neighbouring slot discs of a ring (negative: they overlap).
 *
 * @example slotGap(RING_1, BUDGET.slot) // 141   (8000 * 2 sin(15 deg) = 4141 between centres, minus two radii of 2000)
 * @example slotGap(RING_2, BUDGET.slot) > 2000 // true
 */
export const slotGap = (ring, radius) => Math.round(2 * ring.radius * Math.sin(Math.PI / ring.count) - 2 * radius);

/**
 * The Buddy gyms (buddies/gyms/): the creature slot of ring 1 each stands in, its gym (the row's `gym`, read by buddies/gyms/sites.js) and its shift.
 * The shift [dx, dz] (blocks) moves a gym from the inset spot to the flattest dry ground nearby (found with agents/.scratchpad/arena253/findsites.mjs:
 * the natural ground under a gym and its apron varies by at most 10 blocks there, against 36 to 80 at the inset spot), so the gym sits in the
 * land instead of on a slope. tests/grounding.mjs keeps it so.
 */
const GYM_SLOTS = [[3, "gym_glasshouse", [160, 220]], [4, "gym_frost", [40, 520]], [5, "gym_forge", [440, -140]], [6, "gym_lantern", [180, 280]]];
/** A gym stands this far (blocks) in from its slot's centre toward the spawn: on the near side of its creature region, the first part a traveller from the Old Lands reaches. */
const GYM_INSET = 900;

/** Pure function. A gym's door in a ring slot: GYM_INSET in from the slot's centre toward the spawn, then its shift. @example gymAt(RING_1, 3, [160, 220]) // [160, -6880] */
const gymAt = (ring, i, shift) => slotCentre(ring, i).map((v, k) => Math.round(v * (1 - GYM_INSET / ring.radius)) + shift[k]);

/** Pure function. A region row of a ring slot. */
const slot = (ring, i, kind, owner, danger, extra = {}) => ({id: `${ring === RING_1 ? "r1" : "r2"}_${i}`, kind, body: "home", face: "top", at: slotCentre(ring, i), band: "surface", owner, danger, ...extra});

/** Every region of the home world's top face: the claimed slots and the fixed big places. */
export const REGIONS = [
  {id: "old_lands", kind: "old_lands", body: "home", face: "top", at: [0, 0], band: "surface", owner: "atlas", danger: 0},
  {id: "facility", kind: "facility", body: "home", face: "top", at: [300, 200], band: "surface", owner: "facility agent", danger: 1, within: "old_lands"},
  {id: "undermere", kind: "undermere", body: "home", face: "top", at: [1267, -454], band: "deep", owner: "Undermere 2 agent", danger: 2},
  slot(RING_1, 0, "vampire_castle", "vampire castle agent (B6)", 4),
  slot(RING_1, 1, "liminal_mall", "liminal agent", 2),
  slot(RING_1, 2, "realm_portal", "Nether-like realm agents (B5)", 3),
  ...[3, 4, 5, 6, 7, 8].map(i => slot(RING_1, i, "creatures", "bestiary agent", 2)),
  ...GYM_SLOTS.map(([i, gym, shift]) => ({id: gym, kind: "gym", body: "home", face: "top", at: gymAt(RING_1, i, shift), band: "surface", owner: "Buddyball agent", danger: 1, within: `r1_${i}`, gym})),
  ...[9, 10, 11].map(i => slot(RING_1, i, "slot", "open", 0)),
  slot(RING_2, 4, "metropolis", "city agents (B3)", 1),
  ...[0, 2, 7, 10, 13, 16].map(i => slot(RING_2, i, "creatures", "bestiary agent", 3)),
  ...[1, 6, 8, 9, 11, 12, 14, 15, 17].map(i => slot(RING_2, i, "slot", "open", 0)), // slots 3 and 5 lie under the metropolis
  {id: "tank_arena", kind: "tank_arena", body: "home", face: "top", at: [8356, 9959], band: "surface", owner: "tank arena agent (B11)", danger: 0}, // tankarena/place.js ARENA
  {id: "carrier", kind: "fleet_anchorage", body: "home", face: "top", at: [1640, 1320], band: "surface", owner: "fleet agent (msg 290)", danger: 0, within: "old_lands"}, // fleet/place.js ANCHORAGES
  {id: "airbase", kind: "airbase", body: "home", face: "top", at: [-1440, -620], band: "surface", owner: "fleet agent (msg 290)", danger: 2, within: "old_lands"}, // fleet/base_place.js BASES
  {id: "carrier_west", kind: "fleet_anchorage", body: "home", face: "top", at: [-1880, 80], band: "surface", owner: "fleet agent (msg 290)", danger: 0, within: "old_lands"},
  {id: "carrier_enemy", kind: "fleet_anchorage", body: "home", face: "top", at: [-3040, -3240], band: "surface", owner: "fleet agent (msg 290)", danger: 3},
  {id: "mountain", kind: "mountain", body: "home", face: "top", at: [Math.round(MOUNTAIN_DISTANCE * Math.SQRT1_2), Math.round(MOUNTAIN_DISTANCE * Math.SQRT1_2)], band: "surface", owner: "atlas (with C5)", danger: 2},
];

/** Pure function. A region's radius: its own, else its kind's budget. @example radiusOf({kind: "gym"}) // 150 */
export const radiusOf = r => r.radius ?? BUDGET[r.kind];

/**
 * Pure function. The problems of a layout: unknown kinds, regions off the face, and overlapping discs of one body, face and band (a region
 * may overlap the one it is declared `within`, which must contain it whole).
 *
 * @param {object[]} regions
 * @returns {string[]} empty when the layout is sound
 * @example layoutProblems([{id: "a", kind: "gym", body: "home", face: "top", at: [0, 0], band: "surface"}, {id: "b", kind: "gym", body: "home", face: "top", at: [100, 0], band: "surface"}]) // ["a and b overlap by 200 blocks"]
 * @example layoutProblems([{id: "a", kind: "creatures", body: "home", face: "top", at: [0, 0], band: "surface"}, {id: "g", kind: "gym", body: "home", face: "top", at: [500, 0], band: "surface", within: "a"}]) // []
 */
export function layoutProblems(regions) {
  const out = [], byId = new Map(regions.map(r => [r.id, r]));
  for (const r of regions) {
    if (BUDGET[r.kind] === undefined && r.radius === undefined) out.push(`${r.id}: unknown kind ${r.kind}`);
    if (Math.max(Math.abs(r.at[0]), Math.abs(r.at[1])) + radiusOf(r) > HALF_FACE) out.push(`${r.id}: reaches past the face (+-${HALF_FACE})`);
    const parent = r.within && byId.get(r.within);
    if (r.within && !parent) out.push(`${r.id}: within unknown region ${r.within}`);
    if (parent && Math.hypot(r.at[0] - parent.at[0], r.at[1] - parent.at[1]) + radiusOf(r) > radiusOf(parent)) out.push(`${r.id}: not wholly inside ${parent.id}`);
  }
  for (let i = 0; i < regions.length; i++) for (let j = i + 1; j < regions.length; j++) {
    const a = regions[i], b = regions[j];
    if (a.body !== b.body || a.face !== b.face || a.band !== b.band || a.within === b.id || b.within === a.id) continue;
    const overlap = radiusOf(a) + radiusOf(b) - Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);
    if (overlap > 0) out.push(`${a.id} and ${b.id} overlap by ${Math.round(overlap)} blocks`);
  }
  return out;
}

/**
 * Pure function. The regions whose disc holds a point of a body's face, innermost last (a gym after its creature region).
 *
 * @example regionsAt(REGIONS, "home", "top", -1500, 1000).map(r => r.id) // ["old_lands"]  (both bands: a deep disc counts too)
 */
export function regionsAt(regions, body, face, x, z) {
  return regions.filter(r => r.body === body && r.face === face && Math.hypot(x - r.at[0], z - r.at[1]) <= radiusOf(r)).sort((a, b) => radiusOf(b) - radiusOf(a));
}
