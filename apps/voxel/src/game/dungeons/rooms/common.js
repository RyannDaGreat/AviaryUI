/**
 * Rooms off the challenge path (agents/plans/dungeons.md section 7): junctions, the rooms round the stair shafts, the exit with its ladder,
 * loot rooms, the secret room behind a false wall and the key room. Each is a template {id, role, len, wide, h, draw(P, gen)}; P is the
 * painter of draw.js (local frame: a across, b along, dy over the floor).
 */
import {bid} from "../draw.js";
import {ROOM_H, TALL_H} from "../constants.js";
import {levelDanger, DANGER_WORDS} from "../kinds.js";
import {tierAt} from "../tier.js";
import {exitSpot} from "../surface.js";

/** The square stair tower takes the middle of its cell from a = TOWER_LO to TOWER_HI (both rooms it passes through keep that clear). */
const TOWER_LO = 2, TOWER_HI = 8;

/**
 * Query. The chest of a level's danger plus the site's tier above 1 (tier.js): old (1 to 2), gilded (3 to 4), relic (5).
 *
 * @example // chestFor(P) // id of dg_chest_gilded on a danger-3 level
 */
export function chestFor(P) {
  const d = Math.min(DANGER_WORDS.length - 1, levelDanger(P.kind, P.room.level) + tierAt(P.site.x, P.site.z) - 1); // a dungeon far from the spawn holds better chests
  return bid(d <= 2 ? "dg_chest_old" : d <= 4 ? "dg_chest_gilded" : "dg_chest_relic");
}

/** Command. A few bone piles and a skull on free floor cells (never in a doorway's lane). */
export function scatterBones(P, count) {
  for (let n = 0; n < count; n++) {
    const a = Math.floor(P.rnd() * P.A), b = Math.floor(P.rnd() * P.L);
    if (P.inLane(a, b, 3) || P.get(a, 1, b) !== 0 || P.get(a, 0, b) <= 0) continue;
    P.set(a, 1, b, bid(n % 3 === 0 ? "dg_skull" : "dg_bones"));
  }
}

/** Command. Pillars in the four corners of a room, a lamp in the ceiling's middle, and an inlaid cross in the floor. */
function hallDress(P) {
  const {A, L, h} = P, pillar = P.id("pillar"), trim = P.id("trim");
  for (const [a, b] of [[1, 1], [A - 2, 1], [A - 2, L - 2], [1, L - 2]]) P.fill(a, 1, b, a, h, b, pillar);
  const ma = Math.floor(A / 2), mb = Math.floor(L / 2);
  P.set(ma, h + 1, mb, P.id("lamp"));
  for (let k = -2; k <= 2; k++) { P.set(ma + k, 0, mb, trim); P.set(ma, 0, mb + k, trim); }
}

/** Command. A plain junction: pillars, an inlay, some bones and maybe vines on the walls. */
function junction(P) {
  hallDress(P);
  scatterBones(P, 2);
  if (P.kind.pal.green) for (let n = 0; n < 4; n++) {
    const a = 2 + Math.floor(P.rnd() * (P.A - 4));
    for (let dy = P.h; dy > P.h - 3; dy--) P.set(a, dy, 0, bid("hangvine"));
  }
}

/** Command. The room round a stair tower (entry, landing, stair): only its corners are free. */
function towerRoom(P) {
  const {A, L, h} = P;
  for (const [a, b] of [[0, 0], [A - 1, 0], [A - 1, L - 1], [0, L - 1]]) { P.fill(a, 1, b, a, h, b, P.id("pillar")); }
  for (let a = TOWER_LO; a <= TOWER_HI; a++) for (const b of [0, L - 1]) P.set(a, 0, b, P.id("trim"));
}

/** Command. A loot room: chests against the far wall, urns (pillar stubs), bones. */
function loot(P) {
  const {A, L} = P, chest = chestFor(P);
  for (const a of [Math.floor(A / 2) - 2, Math.floor(A / 2) + 2]) P.set(a, 1, L - 2, chest);
  for (const [a, b] of [[0, L - 1], [A - 1, L - 1], [0, L - 3], [A - 1, L - 3]]) P.set(a, 1, b, P.id("pillar"));
  P.set(Math.floor(A / 2), P.h + 1, Math.floor(L / 2), P.id("lamp"));
  scatterBones(P, 3);
}

/** Command. The secret room: carved walls all round, a dais with a relic on a plinth, a gilded chest, lamps. */
function secret(P) {
  const {A, L, h} = P, ma = Math.floor(A / 2), mb = Math.floor(L / 2) + 1;
  for (let dy = 1; dy <= h; dy += 2) { P.fill(-1, dy, -1, A, dy, -1, P.id("carved")); P.fill(-1, dy, L, A, dy, L, P.id("carved")); }
  P.fill(ma - 2, 1, mb - 2, ma + 2, 1, mb + 2, P.id("brick"));
  P.fill(ma - 1, 1, mb - 1, ma + 1, 1, mb + 1, P.id("trim"));
  P.set(ma, 2, mb, P.id("plinth_idol"));
  P.set(ma + 3, 1, L - 1, bid("dg_chest_gilded"));
  for (const a of [ma - 3, ma + 3]) P.set(a, 3, L, P.id("lamp"));
}

/** Command. The key room: a key chest on a low step, with a trap plate in front of it that two dart walls watch (a test of the darts). */
function keyRoom(P) {
  const {A, L} = P, ma = Math.floor(A / 2);
  P.fill(ma - 1, 1, L - 2, ma + 1, 1, L - 1, P.id("brick"));
  P.set(ma, 2, L - 1, bid("dg_chest_key"));
  for (let a = ma - 1; a <= ma + 1; a++) P.set(a, 0, L - 3, P.id("plate"));
  P.set(-1, 2, L - 3, P.faced("dart", 1));
  P.set(A, 2, L - 3, P.faced("dart", 3));
  P.set(ma - 3, 1, L - 3, bid("dg_skull"));
  P.set(ma, P.h + 1, 2, P.id("lamp"));
}

/** Command. The exit: a ladder in a walled shaft in the middle of the room, open toward the escape run, up to the hatch on the surface. */
function exit(P, gen) {
  const {x, z} = exitSpot(P.site), g = gen.surfaceY(x, z), [ma, mb] = [Math.floor(P.A / 2), Math.floor(P.L / 2)];
  const w = P.w, wall = P.id("wall"), ladder = bid(`ladder_${"nesw"[P.world(0)]}`);
  w.fill(x - 1, P.y + 1, z - 1, x + 1, g, z + 1, wall);
  w.fill(x, P.y + 1, z, x, g, z, ladder);
  P.fill(ma, 1, mb - 1, ma, 3, mb - 1, 0);
  P.set(ma, 0, mb - 1, P.id("trim"));
  for (const a of [ma - 2, ma + 2]) P.set(a, 1, mb - 1, P.id("lamp"));
}

/** Templates of the off-path rooms. */
export const COMMON = [
  {id: "junction", role: "junction", len: 1, wide: 1, h: ROOM_H, draw: junction},
  {id: "entry", role: "entry", len: 1, wide: 1, h: ROOM_H, draw: towerRoom},
  {id: "landing", role: "landing", len: 1, wide: 1, h: ROOM_H, draw: towerRoom},
  {id: "stair", role: "stair", len: 1, wide: 1, h: ROOM_H, draw: towerRoom},
  {id: "exit", role: "exit", len: 1, wide: 1, h: ROOM_H, draw: exit},
  {id: "loot", role: "loot", len: 1, wide: 1, h: ROOM_H, draw: loot},
  {id: "secret", role: "secret", len: 1, wide: 1, h: ROOM_H, draw: secret},
  {id: "key", role: "key", len: 1, wide: 1, h: ROOM_H, draw: keyRoom},
];

export {TALL_H};
