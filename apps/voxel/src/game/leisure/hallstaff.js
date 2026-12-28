/**
 * The people of the Rec Hall: who they are, where they stand and what they do all day. A real bowling centre has someone behind every counter: the clerk hands out shoes, the bartender
 * pours drinks and wipes glasses, the cook works the grill and puts a tray on the pass, the mechanic fixes a jammed pinsetter in the machine room, the cleaner mops the floors, the
 * manager does the books, a host looks after the VIP room; and patrons watch the lanes, eat, play the arcade and the tables.
 *
 * Each person is one row: an id, a role (staff.js ROLES: clothes, tool, title, what they say) and `rounds`, the loop they walk. A round is {at: [x, z], face, act, dur} (hall coordinates:
 * the cell to stand in, the compass letter to face, the act (occupations/poses.js) and its seconds), with `take` (a good the person carries from the end of the act), `drop` (it is put down
 * at the end) or `with` (a good held during the act only: a snack being eaten). Staff.js turns a round into a walk and an act. Gnomes do not find paths, so every leg between two rounds is a straight line across open floor (checked by tests/alley.mjs).
 */

/** Pure function. A round. @example round([14, -20], "S", "tidy", 7) // {at: [14, -20], face: "S", act: "tidy", dur: 7} */
const round = (at, face, act, dur, extra = {}) => ({at, face, act, dur, ...extra});

/**
 * The people of the hall. `route` (the cleaner's walk) is a list of waypoints, each [x, z, act|null, seconds]: it is walked there and, with the same legs back, home again.
 * The mechanic's repair of a jammed lane is not a round: staff.js sends him there when the Halls registry jams a lane (halls.js).
 */
export const STAFF = [
  {id: "clerk", role: "clerk", rounds: [round([14, -20], "S", "tidy", 7), round([12, -20], "N", "pick", 2, {take: "shoes"}), round([15, -20], "S", "hand", 2, {drop: true}), round([17, -20], "S", "idle", 6)]},
  {id: "bartender", role: "bartender", rounds: [round([38, -20], "S", "polish", 9), round([35, -20], "S", "pick", 1.6, {take: "drink"}), round([40, -20], "S", "hand", 1.8, {drop: true}), round([38, -20], "S", "tidy", 6)]},
  {id: "cook", role: "cook", rounds: [round([36, -21], "N", "bake", 16), round([38, -21], "N", "bake", 12, {take: "snack"}), round([41, -20], "S", "put", 1.6, {drop: true})]},
  {id: "manager", role: "manager", rounds: [round([3, -21], "N", "write", 20), round([6, -20], "S", "idle", 8)]},
  {id: "mechanic", role: "mechanic", rounds: [round([3, 22], "S", "repair", 10), round([6, 22], "S", "repair", 8), round([8, 22], "N", "idle", 12)]},
  {id: "cleaner", role: "cleaner", route: [[38, 22, null, 0], [33, 21, null, 0], [33, 18, null, 0], [35, 15, "mop", 8], [40, 12, "mop", 8], [38, 4, "mop", 8], [38, -6, "mop", 8], [39, -11, null, 0], [39, -14, null, 0], [39, -16, "mop", 8], [22, -16, "mop", 10]]},
  {id: "host", role: "host", rounds: [round([48, 7], "E", "polish", 9, {take: "drink"}), round([48, -8], "E", "hand", 2, {drop: true}), round([48, 7], "E", "tidy", 6)]},
  {id: "watcher_cosmic", role: "bowler", rounds: [round([11, -5], "S", "idle", 14), round([12, -11], "S", "eat", 6, {with: "snack"})]},
  {id: "watcher_kids", role: "bowler", rounds: [round([23, -5], "S", "idle", 12), round([21, -11], "S", "eat", 6, {with: "snack"})]},
  {id: "gamer", role: "gamer", rounds: [round([45, -4], "E", "idle", 22), round([43, -6], "E", "idle", 16)]},
  {id: "pool_player", role: "gamer", rounds: [round([31, 8], "E", "idle", 14), round([31, 2], "E", "idle", 14)]},
  {id: "diner", role: "diner", rounds: [round([35, -16], "W", "eat", 7, {with: "snack"}), round([39, -16], "W", "eat", 7, {with: "snack"}), round([37, -17], "S", "idle", 8)]},
  {id: "vip_guest", role: "vip_guest", rounds: [round([53, -5], "S", "idle", 14), round([55, -10], "S", "eat", 5, {with: "drink"})]},
];

/**
 * Pure function. The person of an id, or throws (a spawn record that names nobody is a bug, not an empty hall).
 *
 * @example staffById("clerk").role // "clerk"
 * @example staffById("nobody") // throws: rec hall: no person "nobody"
 */
export function staffById(id) {
  const p = STAFF.find(s => s.id === id);
  if (!p) throw new Error(`rec hall: no person "${id}"`);
  return p;
}

/** Pure function. The cell [x, z] a person starts in (their first round, or the first waypoint of a route). @example startOf(staffById("clerk")) // [14, -20] */
export const startOf = p => p.rounds ? p.rounds[0].at : [p.route[0][0], p.route[0][1]];

/**
 * Pure function. Where everyone of a hall at origin `o` stands to begin: [{id, x, y, z}] with x and z the middle of the cell (world coordinates).
 *
 * @example staffSpots({x: 100, y: 40, z: -300}).find(s => s.id === "clerk") // {id: "clerk", x: 114.5, y: 40, z: -279.5}
 */
export const staffSpots = o => STAFF.map(p => { const [x, z] = startOf(p); return {id: p.id, x: o.x + x + 0.5, y: o.y, z: o.z + z + 0.5}; });

/**
 * Pure function. The yaw of a compass letter, in the engine's convention (yaw 0 faces north, -z; a quarter turn counts toward west).
 *
 * @example faceYaw("N") // 0
 * @example faceYaw("W") // 1.5707963267948966
 * @example faceYaw("S") // 3.141592653589793
 * @example faceYaw("E") // -1.5707963267948966
 */
export const faceYaw = letter => ({N: 0, W: Math.PI / 2, S: Math.PI, E: -Math.PI / 2})[letter] ?? (() => { throw new Error(`rec hall: no compass letter "${letter}"`); })();
