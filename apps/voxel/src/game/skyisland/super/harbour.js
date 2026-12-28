/**
 * The edge works of the super island: the gatehouse where the climbable chain arrives, and the airship harbour (a quay, a timber pier out over the void, a crane, and two moored
 * airships built of blocks). Frames as frame.js. The harbour frame looks in, so v runs out over the void; the gatehouse frame looks out, so v runs inward.
 */
import {mix} from "./houses.js";

/** Pier: deck half width, length beyond the start of the pier (v from 0), under-deck beam spacing (cells), post spacing, and the post length (blocks). */
const PIER_HALF = 2, PIER_START = 4, PIER_LENGTH = 34, BEAM_STEP = 3, POST_STEP = 8, POST_LENGTH = 6;
/** Airship: length (cells), half width of the hull, the envelope's half sizes (along, across, up), the envelope's height over the deck, where the hull starts along the pier, and the gap between pier edge and hull. */
const SHIP_LENGTH = 20, SHIP_HALF = 2, ENVELOPE = [11, 5, 4.5], ENVELOPE_LIFT = 9, SHIP_START = 12, SHIP_GAP = 1;

/**
 * Command. The gatehouse: two stone towers with crenellations and banners, an arch with a portcullis between them, and lanterns. The road runs through it along v.
 * @param {import("./frame.js").Frame} fr @param {number} L - ground row
 */
export function gatehouse(fr, L) {
  for (const side of [-1, 1]) for (let du = 3; du <= 7; du++) for (let v = 0; v <= 4; v++) {
    const u = side * du, edge = du === 3 || du === 7 || v === 0 || v === 4;
    fr.put(u, L, v, "stone_brick");
    for (let y = 1; y <= 9; y++) fr.put(u, L + y, v, edge ? (mix(u * 3 + v, y) < 0.2 ? "mossy_brick" : "stone_brick") : 0);
    fr.put(u, L + 10, v, edge && (u + v) % 2 === 0 ? "stone_brick" : edge ? 0 : "slate_tile");
    if (du === 5 && v === 2) { fr.put(u, L + 11, v, "oak_log"); fr.put(u, L + 12, v, "oak_log"); fr.put(u, L + 13, v, "banner_post_" + "nesw"[fr.facing]); }
  }
  for (let u = -3; u <= 3; u++) for (let v = 0; v <= 4; v++) { fr.put(u, L, v, "cobble"); fr.put(u, L + 5, v, "stone_brick"); for (let y = 1; y <= 4; y++) fr.put(u, L + y, v, 0); }
  for (let u = -2; u <= 2; u++) { fr.put(u, L + 4, 0, "cage_bars"); fr.put(u, L + 6, 0, "stone_brick"); fr.put(u, L + 6, 4, "stone_brick"); }
  for (const u of [-2, 2]) { fr.put(u, L + 1, -1, "fence"); fr.put(u, L + 2, -1, "fence"); fr.put(u, L + 3, -1, "lantern"); }
  fr.put(0, L + 4, 2, "lantern_chained");
}

/**
 * Command. The pier and quay of the harbour: a plank deck out over the void with rails and lanterns, beams and posts underneath, a crane and cargo on the quay.
 * @param {import("./frame.js").Frame} fr - looks in: v runs outward @param {number} L - deck row (the quay's ground row)
 * @returns {{deckEnd: number}} the last v of the deck
 */
export function pier(fr, L) {
  const end = PIER_START + PIER_LENGTH;
  for (let v = -HARBOUR_BACK; v <= end; v++) for (let u = -PIER_HALF; u <= PIER_HALF; u++) {
    fr.put(u, L, v, v < PIER_START ? "gravel" : (u + v) % 2 ? "oak_planks" : "pine_planks");
  }
  for (let v = PIER_START; v <= end; v++) for (const u of [-PIER_HALF, PIER_HALF]) {
    const gangway = Math.abs(v - (SHIP_START + SHIP_LENGTH / 2)) <= 1;
    if (!gangway) fr.put(u, L + 1, v, "fence");
    if ((v - PIER_START) % 6 === 0) { fr.put(u, L + 1, v, "oak_log"); fr.put(u, L + 2, v, "oak_log"); fr.put(u, L + 3, v, "lantern"); }
  }
  // under the deck: edge beams, cross beams, and posts hanging down (the pier is carried by the island's rock at its root and braced below)
  for (let v = PIER_START; v <= end; v++) for (const u of [-PIER_HALF, PIER_HALF]) fr.put(u, L - 1, v, "oak_log");
  for (let v = PIER_START; v <= end; v += BEAM_STEP) for (let u = -PIER_HALF; u <= PIER_HALF; u++) fr.put(u, L - 1, v, "oak_log");
  for (let v = PIER_START + POST_STEP; v <= end; v += POST_STEP) for (const u of [-PIER_HALF, PIER_HALF]) for (let k = 2; k <= POST_LENGTH; k++) fr.put(u, L - k, v, "oak_log");
  for (let k = 0; k < PIER_START + 2; k++) for (const u of [-PIER_HALF, PIER_HALF]) fr.put(u, L - 2 - Math.floor(k / 2), PIER_START - 1 + k, "oak_log"); // braces
  // the quay: crates and barrels, a crane
  for (const [u, v, key] of [[-6, -3, "crate"], [-6, -2, "crate"], [-5, -3, "barrel"], [6, -4, "barrel"], [6, -3, "barrel"], [5, -4, "crate"], [-6, -3, "crate"]]) fr.put(u, L + 1, v, key);
  fr.put(-6, L + 2, -3, "crate");
  for (let y = 1; y <= 7; y++) fr.put(7, L + y, -8, "oak_log");
  for (let u = 3; u <= 7; u++) fr.put(u, L + 8, -8, "oak_log");
  for (let y = 4; y <= 7; y++) fr.put(3, L + y, -8, "chain");
  fr.put(3, L + 3, -8, "crate");
  for (const u of [-8, 8]) for (let y = 1; y <= 3; y++) fr.put(u, L + y, 2, "fence"), y === 3 && fr.put(u, L + 4, 2, "lantern");
  return {deckEnd: end};
}
const HARBOUR_BACK = 10;

/**
 * Command. An airship made of blocks, moored beside the pier: a planked hull with a keel, a gunwale and a stern lantern, rigging lines up to a striped cloth envelope, a helm and a rudder.
 * `side` is the pier side (-1 or 1); the hull stands out from the pier by SHIP_GAP.
 *
 * @param {import("./frame.js").Frame} fr - the harbour frame @param {number} L - deck row of the pier @param {number} side @param {string[]} colours - two envelope stripe colours
 * @returns {{crew: {u: number, v: number, y: number}}} where a deckhand stands
 */
export function airship(fr, L, side, colours) {
  const cu = side * (PIER_HALF + SHIP_GAP + SHIP_HALF + 1), deck = L - 1, v0 = SHIP_START, v1 = SHIP_START + SHIP_LENGTH - 1, mid = (v0 + v1) / 2;
  for (let v = v0; v <= v1; v++) {
    const toEnd = Math.min(v - v0, v1 - v), half = Math.min(SHIP_HALF, Math.floor((toEnd + 1) / 2));
    for (let du = -half; du <= half; du++) {
      const u = cu + du;
      fr.put(u, deck, v, du % 2 ? "oak_planks" : "pine_planks");
      if (half >= 1) fr.put(u, deck - 1, v, Math.abs(du) === half ? "bog_planks" : "oak_planks");
      if (Math.abs(du) <= half - 1 && half >= 2) fr.put(u, deck - 2, v, "bog_planks");
      if (Math.abs(du) === half) fr.put(u, deck + 1, v, "oak_planks");
    }
    if (half >= 1) for (let k = 2; k <= 3; k++) if (toEnd >= 3) fr.put(cu, deck - k, v, "bog_planks");
  }
  // the bow: a prow reaching up and forward
  fr.put(cu, deck + 1, v1 + 1, "oak_log"); fr.put(cu, deck + 2, v1 + 1, "oak_log"); fr.put(cu, deck + 3, v1 + 2, "oak_log");
  // the stern: a rudder and a lantern post
  for (let y = 1; y <= 3; y++) fr.put(cu, deck - y, v0 - 1, "bog_planks");
  fr.put(cu, deck + 1, v0 + 1, "ship_helm"); fr.put(cu, deck + 2, v0 + 1, 0);
  for (const du of [-SHIP_HALF, SHIP_HALF]) { fr.put(cu + du, deck + 2, v0, "oak_log"); fr.put(cu + du, deck + 3, v0, "lantern"); }
  // the envelope
  const [along, across, up] = ENVELOPE, top = deck + ENVELOPE_LIFT;
  for (let dv = -Math.ceil(along); dv <= Math.ceil(along); dv++) for (let du = -Math.ceil(across); du <= Math.ceil(across); du++) for (let dy = -Math.ceil(up); dy <= Math.ceil(up); dy++) {
    if ((dv / along) ** 2 + (du / across) ** 2 + (dy / up) ** 2 > 1) continue;
    fr.put(cu + du, top + dy, mid + dv, `fluff_${colours[Math.floor((dv + along + 100) / 3) % 2]}`);
  }
  // rigging: fence lines from the gunwale up to the envelope
  for (const dv of [-7, 0, 7]) for (const du of [-SHIP_HALF, SHIP_HALF]) for (let y = 2; y <= 4; y++) fr.put(cu + du, deck + y, mid + dv, "fence");
  return {crew: {u: cu, v: v0 + 4, y: deck + 1}};
}
