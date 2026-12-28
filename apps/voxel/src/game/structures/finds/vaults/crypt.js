/**
 * The crypt: a stone mausoleum with a door and gravestones, a stair down into a long dark hall of pillars and niches (sarcophagi, urns, webs),
 * guarded by creatures, and behind it a treasure chamber whose floor is a spike pit covered by worn tiles that give way when stood on.
 * A one block ledge along each side wall is the safe way across. Layout in a frame with the entrance toward local -v.
 */
import {ID} from "../../../blocks.js";
import {stairId, torchId, slabId} from "../../kit.js";
import {planFixed, room, roll} from "./shared.js";

/** Local layout (v runs from the mausoleum front to the back wall of the treasure chamber). */
const FRONT_V = -19, MAUS_BACK_V = -9, STAIR_V0 = -13, STEPS = 7, HALL_V = [-6, 8], CHAMBER_V = [10, 17];
const HALL_HALF = 3, CHAMBER_HALF = 4, MAUS_HALF = 3, HALL_HEIGHT = 4, CHAMBER_HEIGHT = 5;
/** Pit under the worn tiles: the v range, and its depth in blocks below the chamber floor. */
const PIT_V = [12, 15], PIT_DEPTH = 3;
/** Chance that a hall wall cell is mossy brick, that a niche holds an urn, and that a niche cell has a cobweb. */
const MOSSY = 0.4, URN_CHANCE = 0.5, WEB_CHANCE = 0.25;
/** The levelled rectangle (local) and the plan's half size: the rectangle's farthest edge plus the blend of shared.js (BLEND). */
const LEVEL = [-MAUS_HALF - 2, FRONT_V - 1, CHAMBER_HALF + 2, CHAMBER_V[1] + 2], REACH = 25;

/** Command. The crypt's drawing in a frame `f` at ground level L. */
function drawCrypt(f, b, {L, seed}) {
  const F = L - STEPS, brick = (u, v, y) => roll(seed, u, v, y, 1) < MOSSY ? ID.mossy_brick : ID.stone_brick;
  drawMausoleum(f, L, brick);
  // the hall and chamber, lined with brick (a hash makes some of it mossy)
  const hallBox = [-HALL_HALF, F + 1, HALL_V[0], HALL_HALF, F + HALL_HEIGHT, HALL_V[1]];
  const chamberBox = [-CHAMBER_HALF, F + 1, CHAMBER_V[0], CHAMBER_HALF, F + CHAMBER_HEIGHT, CHAMBER_V[1]];
  room(f, hallBox, ID.stone_brick); room(f, chamberBox, ID.stone_brick);
  for (let v = HALL_V[0] - 1; v <= CHAMBER_V[1] + 1; v++) for (const u of [-CHAMBER_HALF - 1, -HALL_HALF - 1, HALL_HALF + 1, CHAMBER_HALF + 1]) for (let y = F; y <= F + CHAMBER_HEIGHT + 1; y++) {
    if (f.get(u, y, v) === ID.stone_brick && roll(seed, u, v, y, 2) < MOSSY) f.set(u, y, v, ID.mossy_brick);
  }
  f.fill(-HALL_HALF, F, HALL_V[0], HALL_HALF, F, HALL_V[1], ID.polished);
  f.fill(-CHAMBER_HALF, F, CHAMBER_V[0], CHAMBER_HALF, F, CHAMBER_V[1], ID.polished);
  f.fill(-1, F + 1, HALL_V[1] + 1, 1, F + 3, HALL_V[1] + 1, 0); // the doorway between hall and chamber

  // pillars and wall niches of the hall: sarcophagi, urns, cobwebs
  for (const v of [-3, 1, 5]) for (const u of [-2, 2]) f.fill(u, F + 1, v, u, F + HALL_HEIGHT, v, ID.pillar);
  for (const v of [-4, 0, 4, 7]) for (const side of [-1, 1]) {
    const u = side * (HALL_HALF + 1);
    f.fill(u, F + 1, v, u + side, F + 2, v, 0); // a niche two deep: an urn at the mouth, a sarcophagus behind
    f.set(u + side, F + 1, v, ID.bone_block); f.set(u + side, F + 2, v, slabId("stone_brick"));
    if (roll(seed, u, v, F, 3) < URN_CHANCE) f.set(u, F + 1, v, ID.old_urn);
    if (roll(seed, u, v, F, 4) < WEB_CHANCE) f.set(side * HALL_HALF, F + HALL_HEIGHT, v, ID.web);
  }
  for (const v of [-5, 3, 7]) for (const side of [-1, 1]) f.set(side * HALL_HALF, F + 3, v, torchId(f.face(side > 0 ? 3 : 1)));
  // the guards
  f.spawn("sporeling", 0, F + 1, 1); f.spawn("sporeling", -1, F + 1, 5);
  f.spawn("mite", 1, F + 1, -2);

  // the treasure chamber: a ledge along each side, a pit under worn tiles in between, chests on the far dais
  for (let v = PIT_V[0]; v <= PIT_V[1]; v++) {
    for (const u of [-CHAMBER_HALF, CHAMBER_HALF]) f.set(u, F, v, ID.stone_brick);
    f.fill(-CHAMBER_HALF + 1, F - PIT_DEPTH, v, CHAMBER_HALF - 1, F, v, 0);
    for (let u = -CHAMBER_HALF + 1; u <= CHAMBER_HALF - 1; u++) { f.set(u, F, v, ID.crumble_tile); f.set(u, F - PIT_DEPTH, v, ID.spikepost); }
  }
  f.fill(-CHAMBER_HALF + 1, F - PIT_DEPTH - 1, PIT_V[0], CHAMBER_HALF - 1, F - PIT_DEPTH - 1, PIT_V[1], ID.stone_brick);
  f.fill(-CHAMBER_HALF, F - PIT_DEPTH - 1, PIT_V[0], -CHAMBER_HALF, F - 1, PIT_V[1], ID.stone_brick);
  f.fill(CHAMBER_HALF, F - PIT_DEPTH - 1, PIT_V[0], CHAMBER_HALF, F - 1, PIT_V[1], ID.stone_brick);
  f.fill(-2, F + 1, CHAMBER_V[1], 2, F + 1, CHAMBER_V[1], ID.polished);
  f.set(-1, F + 2, CHAMBER_V[1], ID.vault_chest); f.set(1, F + 2, CHAMBER_V[1], ID.vault_chest);
  f.set(-CHAMBER_HALF, F + 1, CHAMBER_V[1], ID.old_urn); f.set(CHAMBER_HALF, F + 1, CHAMBER_V[1], ID.old_urn);
  f.set(0, F + 2, CHAMBER_V[1], ID.lantern);
  f.spawn("sporeling", 0, F + 1, CHAMBER_V[0] + 1);

  // the stair: three wide, seven steps, head room above each
  for (let k = 0; k < STEPS; k++) {
    const v = STAIR_V0 + k, y = L - k;
    f.fill(-1, y + 1, v, 1, y + 4, v, 0);
    f.fill(-2, y - 1, v, 2, y, v, ID.stone_brick); f.fill(-1, y, v, 1, y, v, stairId("stone_brick", f.face(0)));
    f.fill(-2, y + 1, v, -2, y + 5, v, ID.stone_brick); f.fill(2, y + 1, v, 2, y + 5, v, ID.stone_brick);
  }
}

/** Command. The mausoleum above the stair: walls, a pillared door, a stepped roof, an obelisk on each side, gravestones in front. */
function drawMausoleum(f, L, brick) {
  const front = FRONT_V, back = MAUS_BACK_V, h = 5;
  f.fill(-MAUS_HALF, L, front, MAUS_HALF, L, back, ID.polished);
  for (let y = L + 1; y <= L + h; y++) for (let v = front; v <= back; v++) for (const u of [-MAUS_HALF, MAUS_HALF]) f.set(u, y, v, brick(u, v, y));
  for (let y = L + 1; y <= L + h; y++) for (let u = -MAUS_HALF; u <= MAUS_HALF; u++) f.set(u, y, front, brick(u, front, y));
  f.fill(-1, L + 1, front, 1, L + 3, front, 0); // the door opening
  f.fill(-MAUS_HALF + 1, L + 1, front + 1, MAUS_HALF - 1, L + h, back - 1, 0);
  f.fill(-MAUS_HALF, L + 1, back, MAUS_HALF, L + h, back, brick(0, back, L)); f.fill(-1, L + 1, back, 1, L + 3, back, 0);
  for (const u of [-2, 2]) f.fill(u, L + 1, front, u, L + h - 1, front, ID.pillar);
  f.fill(-MAUS_HALF - 1, L + h + 1, front - 1, MAUS_HALF + 1, L + h + 1, back + 1, slabId("stone_brick"));
  f.fill(-MAUS_HALF, L + h + 2, front, MAUS_HALF, L + h + 2, back, ID.stone_brick);
  f.fill(-MAUS_HALF + 1, L + h + 3, front + 1, MAUS_HALF - 1, L + h + 3, back - 1, slabId("stone_brick"));
  f.set(0, L + 1, front + 1, ID.old_urn);
  f.fill(-1, L + 1, front + 2, 1, L + 1, front + 2, ID.bone_block);
  f.set(-2, L + h - 1, front + 2, ID.lantern); f.set(2, L + h - 1, front + 2, ID.lantern);
  for (const side of [-1, 1]) { f.fill(side * 6, L + 1, front + 1, side * 6, L + 11, front + 1, ID.pillar); f.set(side * 6, L + 12, front + 1, ID.lantern); }
  for (let v = front; v <= back; v += 3) for (const side of [-1, 1]) {
    if (roll(0, side, v, L, 9) < 0.6) { f.set(side * 5, L + 1, v, ID.stone_wall); f.set(side * 5, L + 2, v, slabId("stone_brick")); }
  }
}

/** The crypt type. */
export const CRYPT = {
  key: "crypt", name: "Old Crypt", weight: 3, reach: REACH, poi: "crypt",
  plan: (gen, spec) => planFixed(spec, REACH, LEVEL, drawCrypt),
};
