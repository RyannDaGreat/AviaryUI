/**
 * The flooded vault: four tall glowing pillars around a stone mouth in the ground. A ladder leads down a dry shaft to black water; the hall below
 * is flooded, lit by moon lamps. Two chests sit on the hall floor, a third waits in an air pocket under the ceiling in one corner.
 */
import {ID} from "../../../blocks.js";
import {ladderId, slabId} from "../../kit.js";
import {planFixed, room, roll, inDisc, WATER} from "./shared.js";

/** The hall: half size, height of its water, floor depth below the ground. */
const HALL_HALF = 6, HALL_HEIGHT = 6, DEPTH = 13;
/** The shaft: half size. The pillars stand this far from the middle and this tall. */
const SHAFT_HALF = 1, PILLAR_AT = 5, PILLAR_HEIGHT = 11;
/** The air pocket: its corner start (both axes) and its layers high. */
const POCKET_FROM = 4, POCKET_LAYERS = 2;
const REACH = 13, LEVEL = [-PILLAR_AT - 2, -PILLAR_AT - 2, PILLAR_AT + 2, PILLAR_AT + 2];

/** Command. The flooded vault's drawing in a frame `f` at ground level L. */
function drawFlooded(f, b, {L, seed}) {
  const F = L - DEPTH, top = F + HALL_HEIGHT;
  room(f, [-HALL_HALF, F + 1, -HALL_HALF, HALL_HALF, top, HALL_HALF], ID.stone_brick);
  f.fill(-HALL_HALF, F, -HALL_HALF, HALL_HALF, F, HALL_HALF, ID.polished);
  f.fill(-SHAFT_HALF - 1, top + 1, -SHAFT_HALF - 1, SHAFT_HALF + 1, L, SHAFT_HALF + 1, ID.stone_brick);
  f.fill(-SHAFT_HALF, top, -SHAFT_HALF, SHAFT_HALF, L + 3, SHAFT_HALF, 0);
  f.fill(-HALL_HALF, F + 1, -HALL_HALF, HALL_HALF, top, HALL_HALF, WATER);
  // the way down: a ladder on the shaft's north wall from above the mouth into the water
  f.fill(0, F + 2, -SHAFT_HALF, 0, L + 3, -SHAFT_HALF, ladderId(f.face(2)));
  f.fill(0, F + 2, -SHAFT_HALF - 1, 0, L + 3, -SHAFT_HALF - 1, ID.stone_brick);
  // columns in the hall with moon lamps on top; chests in two corners; an air pocket in a third
  for (const u of [-3, 3]) for (const v of [-3, 3]) { f.fill(u, F + 1, v, u, top - 1, v, ID.pillar); f.set(u, top, v, ID.moonlamp); }
  f.set(-HALL_HALF + 1, F + 1, -HALL_HALF + 1, ID.vault_chest); f.set(HALL_HALF - 1, F + 1, -HALL_HALF + 1, ID.vault_chest);
  f.fill(POCKET_FROM, top - POCKET_LAYERS + 1, POCKET_FROM, HALL_HALF, top, HALL_HALF, 0); // open below: swim up into it
  f.set(HALL_HALF - 1, top - POCKET_LAYERS, HALL_HALF - 1, ID.stone_brick); // the ledge the chest stands on
  f.set(HALL_HALF - 1, top - POCKET_LAYERS + 1, HALL_HALF - 1, ID.vault_chest);
  f.set(POCKET_FROM, top - POCKET_LAYERS + 1, POCKET_FROM, ID.moon_glass);
  for (const v of [-HALL_HALF + 2, 0, HALL_HALF - 2]) for (const side of [-1, 1]) if (roll(seed, side, v, F, 11) < 0.7) f.set(side * (HALL_HALF - 1), F + 1, v, ID.old_urn);
  drawMouth(f, L);
}

/** Command. The mouth in the ground: a stone rim around the shaft, four tall pillars with glowing tops, and a few fallen blocks. */
function drawMouth(f, L) {
  for (let u = -3; u <= 3; u++) for (let v = -3; v <= 3; v++) {
    if (Math.abs(u) <= SHAFT_HALF && Math.abs(v) <= SHAFT_HALF) continue;
    f.set(u, L, v, (u + v) % 2 ? ID.polished : ID.stone_brick);
    if (Math.max(Math.abs(u), Math.abs(v)) === 3 && !(u === 0 || v === 0)) f.set(u, L + 1, v, slabId("stone_brick"));
  }
  f.set(0, L + 1, -SHAFT_HALF - 1, ID.stone_brick); f.set(0, L + 2, -SHAFT_HALF - 1, ID.stone_brick);
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    const u = su * PILLAR_AT, v = sv * PILLAR_AT;
    f.fill(u, L + 1, v, u, L + PILLAR_HEIGHT, v, ID.pillar);
    f.fill(u, L + PILLAR_HEIGHT + 1, v, u, L + PILLAR_HEIGHT + 2, v, ID.moonlamp);
    f.fill(u, L, v, u, L, v, ID.polished);
  }
  for (let u = -PILLAR_AT; u <= PILLAR_AT; u++) for (let v = -PILLAR_AT; v <= PILLAR_AT; v++) {
    if (inDisc(u, v, SHAFT_HALF + 2)) continue;
    if (Math.abs(u) + Math.abs(v) > PILLAR_AT) f.set(u, L, v, ID.gravel);
  }
}

/** The flooded vault type. */
export const FLOODED = {
  key: "flooded", name: "Flooded Vault", weight: 2, reach: REACH, poi: "flooded",
  plan: (gen, spec) => planFixed(spec, REACH, LEVEL, drawFlooded),
};
