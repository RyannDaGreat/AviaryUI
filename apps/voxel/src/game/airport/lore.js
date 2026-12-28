/**
 * The words of the airport: its name, the board, the signs, the tutorial and the texts of the Places row, the field guide and the inspect line. Pure data and helpers (no imports but the
 * noise hash), so the world workers, the menus and the node tests share them.
 *
 * The airport names are original, made up here and NOT approved by the owner. A sign says only what the build does not (the sign rule, signs/rule.js): a name, a direction, a warning, an instruction.
 */
import {hash3} from "../noise.js";

/** Airport names: a place word and a plain ending. Made up, kid-safe, not taken from any real airport. */
export const PLACES = ["Dapple Vale", "Linnet Down", "Sorrel Flats", "Thistle Lea", "Barley Mere", "Cobble Heath", "Tansy Green", "Pippin Fields", "Hollin Ridge", "Quill Moor", "Marrow Down", "Wren Meadow"];
export const ENDINGS = ["Airport", "Airfield", "Aerodrome"];
/** Salt of the name roll (unused elsewhere). */
const NAME_SALT = 7962;

/**
 * Pure function. The name of the airport whose runway middle is (x, z) in a world of this seed.
 *
 * @param {number} seed @param {number} x @param {number} z
 * @returns {string}
 * @example airportName(1, 0, 0) === airportName(1, 0, 0) // true
 * @example PLACES.some(p => airportName(7, 100, 200).startsWith(p)) // true
 */
export function airportName(seed, x, z) {
  const h = hash3(seed, x, z, NAME_SALT);
  return `${PLACES[h % PLACES.length]} ${ENDINGS[(h >>> 8) % ENDINGS.length]}`;
}

/** The flights on the board: where, and what it says. They are real places of the game; the planes in the hangars are the ones you can fly. */
export const DESTINATIONS = ["BIG CITY", "CASTLE", "THE MOON", "COAL MINE", "MINE SHAFT COLONY", "THE GREAT COASTER"];
/** What the status column says, in turn. */
export const STATUS = ["ON TIME", "BOARDING", "GATE OPEN", "ON TIME", "LAST CALL", "DELAYED"];

/**
 * Pure function. The pages of the Arrivals and Departures board: each page is one text for a screen (signs/layout.js), five flights.
 *
 * @param {number} seed - the airport's number (rotates the flights so two airports differ)
 * @returns {string[]}
 * @example departuresBoard(0)[0].split("\n")[0] // "DEPARTURES"
 * @example departuresBoard(3).length // 2
 */
export function departuresBoard(seed) {
  const flight = (i, kind) => `${DESTINATIONS[(i + seed) % DESTINATIONS.length]}  GATE ${(i % 4) + 1}  ${STATUS[(i * 2 + seed + (kind === "A" ? 1 : 0)) % STATUS.length]}`;
  const page = (title, kind) => [title, ...Array.from({length: 4}, (_, i) => flight(i, kind))].join("\n");
  return [page("DEPARTURES", "D"), page("ARRIVALS", "A")];
}

/** The flight school's tutorial: what to press, from the plane's own controls (fleet/plane.js pilotHint, PLANES.biplane) and the tow (TOW). */
export const SCHOOL_TEXT = "FLIGHT SCHOOL\nRight click a plane to sit in it.\nW more throttle, S less.\nThe mouse steers. Pull up at speed 14.\nRight click lets go.";
/** The scenic flight: the glider behind the tug (fleet/plane.js TOW: the tug takes it 140 blocks up and lets go). */
export const SCENIC_TEXT = "SCENIC FLIGHT\nSit in the glider behind the biplane.\nPress W: it tows you up.\nQ lets go. Land on the runway.";
/** Signs by place. `texts` are for a screen that cycles, `text` for a plain sign. */
export const SIGNS = {
  gates: n => `GATE ${n}\nBOARDING THIS WAY`,
  checkin: "CHECK-IN\nDESKS 1 TO 4\nBAGS HERE",
  fuel: "FUEL\nNO FLAMES\nNO TORCHES",
  hangar: n => `HANGAR ${n}\nPLANES INSIDE`,
  shuttle: "SHUTTLE STOP\nTO THE CITY",
  shuttleFar: "SHUTTLE STOP\nBACK TO THE TERMINAL",
  tower: "CONTROL TOWER\nSTAFF ONLY",
  runway: "RUNWAY\nPLANES TAKE OFF HERE\nLOOK BOTH WAYS",
  arrivals: "ARRIVALS\nBAGS AT THE BELT",
};

/** Places menu row: name, blurb. */
export const PLACE_NAME = "Airport";
export const PLACE_BLURB = "A civil airport on flat land: a long runway with numbers and lights, a terminal with check-in, gates, a cafe and a shop, a control tower, hangars with planes you can fly, a fuel depot and a flight school. Rare: look for it beside a big city.";
/** The field guide entry (guide/): what it is and how to use it. */
export const GUIDE_TEXT = "Airport: a runway, a terminal and hangars on flat land. The biplane, the helicopters and a glider with a biplane tug are parked and ready: sit in one and fly. Sit in the glider behind the biplane for a scenic flight.";

/**
 * Pure function. The inspect line for the airport: its name, which way the runway points and what the planes are.
 *
 * @param {string} name @param {string[]} numbers - the two runway numbers
 * @returns {string}
 * @example inspectLine("Dapple Vale Airport", ["09", "27"]) // "Dapple Vale Airport: runway 09 and 27. Planes in the hangars and at the gates can be flown."
 */
export const inspectLine = (name, numbers) => `${name}: runway ${numbers[0]} and ${numbers[1]}. Planes in the hangars and at the gates can be flown.`;
