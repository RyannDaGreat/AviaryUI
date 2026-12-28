/**
 * The starship Hesper as one model in ship cells (layout.js has the axes and every size), built once per thread and shared by every site:
 * sites differ only in where the ship hangs. Building order: solid forms (hull.js), the decks of rooms (decks.js), the special spaces
 * (spaces.js), the ladders between decks, the hull paint, the windows. The result also lists every room (name, box, a cell to stand in,
 * crew spots) and the beam pad, for the runtime, the Places rows, the narration and the tests.
 */
import {ID} from "../../blocks.js";
import {makeGrid, cutWindows, cellIndex, outsideAir} from "./shapes.js";
import {buildSolids, paintHull, lightTops, inTube} from "./hull.js";
import {saucerDecks, hullDecks, drawDeck} from "./decks.js";
import {drawBridge, drawLantern, drawEngineering, drawHangar, drawShuttle} from "./spaces.js";
import {STEP} from "./rooms.js";
import {U, V0, V1, NH, NU, NV, SAUCER, HULL, CROSS, HANGAR, LADDERS} from "./layout.js";

/** Hull blocks a window may replace (shapes.js cutWindows). */
const WALL_IDS = () => new Set([ID.hull_plate, ID.hull_panel, ID.hull_dark, ID.tile_white]);

/**
 * Command. Sets a ladder: its cells from h0 to h1 (holes through every floor and ceiling on the way), pointing away from its wall.
 *
 * @param {object} g - grid @param {{at: number[], h: number[], wall: number}} ladder - layout.js LADDERS row
 */
function setLadder(g, {at: [u, v], h: [h0, h1], wall}) {
  const id = ID[`ladder_${"nesw"[(wall + 2) % 4]}`], [wu, wv] = STEP[wall];
  for (let h = h0; h <= h1; h++) {
    g.set(u, h, v, id);
    if (g.get(u + wu, h, v + wv) === 0) throw new Error(`ship model: the ladder at ${u}, ${h}, ${v} has no wall behind it`);
  }
}

/**
 * Pure function. The lowest and highest filled row of every (u, v) column of the model, -1 where it is empty: draw and top read only these rows.
 *
 * @param {Uint16Array} cells
 * @returns {Int16Array} [lo, hi] pairs, index ((v - V0) * NU + u + U) * 2
 */
function columnSpans(cells) {
  const span = new Int16Array(NU * NV * 2).fill(-1);
  for (let h = 0; h < NH; h++) for (let v = V0; v <= V1; v++) for (let u = -U; u <= U; u++) {
    if (cells[cellIndex(u, h, v)] === 0) continue;
    const k = ((v - V0) * NU + u + U) * 2;
    if (span[k] < 0) span[k] = h;
    span[k + 1] = h;
  }
  return span;
}

/**
 * Command (builds a fresh grid). The whole model.
 *
 * @returns {{cells: Uint16Array, span: Int16Array, rooms: object[], beam: {land: number[], pads: number[][]}, windows: number}}
 */
export function buildShip() {
  const g = makeGrid(), decks = [];
  buildSolids(g);
  const R = SAUCER.decks[1].R;
  for (const deck of saucerDecks()) decks.push(...drawDeck(g, deck, () => true, [-R, R], [SAUCER.cv - R, SAUCER.cv + R]));
  for (const deck of hullDecks()) decks.push(...drawDeck(g, deck, (u, h) => inTube(u, h), [-HULL.r, HULL.r], [CROSS[0], HANGAR.v0 - 1]));
  const bridge = drawBridge(g), lantern = drawLantern(g), engineering = drawEngineering(g), hangar = drawHangar(g), shuttle = drawShuttle(g); // the shuttle after the hangar it stands in
  const rooms = [bridge, lantern, engineering, shuttle, hangar, ...decks]; // special spaces first: roomOfCell takes the first match
  for (const ladder of Object.values(LADDERS)) setLadder(g, ladder);
  paintHull(g);
  const sky = outsideAir(g.cells); // paint and light tops change no air, so one mask serves both
  lightTops(g, sky);
  const windows = cutWindows(g, WALL_IDS(), sky);
  const beamRoom = rooms.find(r => r.type === "beam"), land = beamRoom.spots.beam[0];
  const pads = [];
  for (let dv = -1; dv <= 1; dv++) for (let du = -1; du <= 1; du++) pads.push([land[0] + du, land[1] - 1, land[2] + dv]);
  if (!pads.every(([u, h, v]) => g.get(u, h, v) === ID.ship_beam_pad)) throw new Error("ship model: the beam room has no full pad");
  return {cells: g.cells, span: columnSpans(g.cells), rooms, beam: {land, pads}, windows};
}

/** Query (builds once per thread, then shares). The model every site draws. */
export const shipModel = (() => { let model = null; return () => (model ??= buildShip()); })();

/**
 * Pure function. The room of the model that holds a cell (its walls, floor and ceiling count), or null. Special spaces win over the
 * cabins round them.
 *
 * @param {object[]} rooms @param {number} u @param {number} h @param {number} v
 * @returns {object|null}
 */
export function roomOfCell(rooms, u, h, v) {
  for (const r of rooms) {
    const [u0, v0, u1, v1] = r.box;
    if (u >= u0 - 1 && u <= u1 + 1 && v >= v0 - 1 && v <= v1 + 1 && h >= r.hRange[0] - 1 && h <= r.hRange[1] + 1) return r;
  }
  return null;
}
