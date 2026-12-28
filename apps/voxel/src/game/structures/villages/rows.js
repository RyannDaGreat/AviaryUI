/**
 * Rows of attached houses (a terrace): the rules that make a house share a long wall with its neighbour, and when a row goes on.
 *
 * Real old towns: along the main street and round the market square the houses stand shoulder to shoulder on narrow plots (burgage plots,
 * a continuous street frontage, gable ends to the street, jetties that touch across the party wall), with a few carriage arches through
 * the row to the yards behind; in the back lanes the row is looser, and out at the edge the farmsteads and cottages stand free.
 * The village planner (organic.js) turns that into one number per kind of street: the chance that a row goes on past a house.
 */
/** Chance that a row of houses goes on past a house, by kind of street: the square, the inner road, a side lane, the outer road. The mean row is 1 / (1 - chance) houses. */
export const ROW_CHANCE = {rim: 0.92, inner: 0.85, side: 0.65, outer: 0.3};
/** A neighbour that would have as many storeys as the house before it is re-rolled once with this chance: a row with a stepped roofline, not a flat one. */
export const STEP_ROOFLINE = 0.65;
/** Share of the pitched roofs of terrace houses that keep a ridge along the street (a gable side to the neighbours); the rest turn gable end to the street. */
export const RIDGE_ALONG_STREET = 0.2;
/** Resolution of the seed bits that decide a roof turn (percent). */
const PERCENT = 100;

/**
 * Command. Marks the long walls a house shares with its neighbours and takes away what needs free ground beside the house: a lean-to or a stair on the
 * right wall, the free margins, a hipped roof (a terrace roof is a gable end to the street). Returns the same object.
 *
 * @param {object} h - house spec (hw, roof, leanTo, stairs, margins)
 * @param {{l: boolean, r: boolean}} party - walls shared with the neighbour on the left and right
 * @returns {object} h
 *
 * @example joinParty({hw: 2, seed: 0, roof: {kind: "hip"}, leanTo: true, margins: {l: 0, r: 3, f: 0, b: 0}}, {l: false, r: true}).roof.kind // "gable"
 * @example joinParty({hw: 2, seed: 0, roof: {kind: "flat"}, margins: {l: 1, r: 0, f: 0, b: 0}}, {l: true, r: false}).margins.l // 0
 */
export function joinParty(h, party) {
  h.party = party;
  if (party.r) { h.leanTo = false; if (h.stairs === "side") h.stairs = null; }
  h.margins = {...h.margins, l: party.l ? 0 : h.margins.l, r: party.r ? 0 : h.margins.r};
  const along = ((h.seed >>> 3) % PERCENT) < RIDGE_ALONG_STREET * PERCENT;
  if (h.roof.kind === "hip" || (h.roof.kind === "gableX" && !along)) h.roof = {...h.roof, kind: "gable"};
  return h;
}
