/**
 * The shape of the starship Hesper in ship cells: every size and height of the model (model.js builds it from these numbers).
 * Axes: u = x - ox (+u is starboard, east), v = z - oz (the bow points to -v, north), h = y - keel. Every site uses the same model.
 *
 * Side view, bow to the left:
 *   saucer           a stepped octagonal lens, three decks of rooms (D3, D2, D1) on a grid of corridors round a ladder well,
 *                    the bridge on top, the Lantern (a glass lounge) hanging under its middle
 *   neck             a swept fin down to the secondary hull; the long ladder runs inside it
 *   secondary hull   an octagonal tube with three decks (S3, S2, S1) along one corridor; engineering (three decks tall, the drive
 *                    core in its middle) and the hangar with a shuttle at the stern
 *   nacelles         two long octagonal drive pods on swept pylons, square-stepped glowing intakes at the front
 *
 * Decks: floor at f, three cells of air (f + 1 .. f + 3; the player is 1.8 tall, the third keeps rooms from feeling like ducts), ceiling
 * at f + 4, the next floor at f + 5.
 */

/** The model's extent: u in -U..U, v in V0..V1, h in 0..NH - 1 (the saucer rim reaches u 58, its bow v -115, the nacelle tails v 122). */
export const U = 58, V0 = -118, V1 = 124, NH = 66;
export const NU = 2 * U + 1, NV = V1 - V0 + 1;
/** Cells of air in a deck (see the top of this file). */
export const AIR = 3;

/** The saucer: its middle (v), the three decks (floor height f, outer radius R of the octagon) and the solid plates [h, radius] above and below. */
export const SAUCER = {cv: -57, decks: [{id: "D3", f: 42, R: 50}, {id: "D2", f: 47, R: 58}, {id: "D1", f: 52, R: 54}],
  plates: [[40, 36], [41, 44], [57, 54], [58, 42], [59, 30]]};
/** Room grid of the saucer decks: a room every GRID cells, inner cells within ROOM_HALF of its middle, its wall one further, corridors between. */
export const GRID = 12, ROOM_HALF = 3;
/** A room cut by the hull with fewer inner cells than this is filled in (a closet nobody could use). */
export const MIN_ROOM_CELLS = 15;
/**
 * The named rooms of each saucer deck as [type, i0, j0, i1, j1]: grid cells (i east, j south; cell (i, j) has its middle at u = 12 i,
 * v = cv + 12 j); a room of several cells is one big room. Cell (0, 0) of every deck is the ladder well; every other cell is a cabin.
 */
export const SAUCER_ROOMS = {
  D3: [["stores", -2, 1, -1, 2], ["survey", 1, -2, 2, -1], ["workshop", 1, 1, 2, 1]],
  D2: [["beam", 0, -1, 0, -1], ["mess", -3, -1, -2, 1], ["lab", 2, -1, 3, 0], ["sick", 2, 1, 3, 1], ["lounge", -1, 2, 1, 3]],
  D1: [["ready", 0, -1, 0, -1], ["briefing", -1, -2, 1, -2], ["captain", 1, 1, 1, 1]],
};
/** The bridge on top of the saucer: floor f, outer radius R, roof height, radius of the cap on the roof. */
export const BRIDGE = {f: 59, R: 13, roof: 64, cap: 8};
/** The Lantern under the saucer: floor f, outer radius R (its glass wall), ceiling height, the stepped plates [h, radius] under it, and the radius of the glass floor in its middle. */
export const LANTERN = {f: 34, R: 12, ceil: 39, under: [[33, 9], [32, 6]], glass: 2};

/** The secondary hull: octagonal tube round (u 0, h ch) of radius r, from v0 to v1, narrowing over `taper` cells at the bow. */
export const HULL = {ch: 13, r: 13, v0: -24, v1: 104, taper: 5};
/** Decks of the secondary hull (floor heights). */
export const HULL_DECKS = [{id: "S3", f: 6}, {id: "S2", f: 11}, {id: "S1", f: 16}];
/** Cross walls of the secondary decks (v); rooms lie between two of them. Engineering is between 4 and 31, the hangar after 76. */
export const CROSS = [-17, -11, -3, 4, 31, 39, 47, 55, 63, 71, 76];
/** The vestibule at the front of each secondary deck: where the corridor is wider round the long ladder (v range, half width). */
export const VESTIBULE = {v0: -16, v1: -12, half: 3};
/** Half width of the secondary corridor. */
export const CORRIDOR_HALF = 1;
/** Room types of the secondary decks, one [port, starboard] pair per segment between cross walls (engineering and the hangar left out). */
export const HULL_ROOMS = {
  S1: [["lockers", "lockers"], ["cabin", "cabin"], ["stores", "workshop"], ["cabin", "cabin"], ["cabin", "cabin"], ["cabin", "cabin"], ["cabin", "cabin"], ["cabin", "cabin"], ["stores", "stores"]],
  S2: [["stores", "stores"], ["bunks", "bunks"], ["bunks", "bunks"], ["bunks", "bunks"], ["bunks", "bunks"], ["bunks", "bunks"], ["bunks", "bunks"], ["bunks", "bunks"], ["stores", "stores"]],
  S3: [["stores", "stores"], ["stores", "lockers"], ["stores", "stores"], ["bunks", "bunks"], ["bunks", "bunks"], ["bunks", "bunks"], ["bunks", "bunks"], ["bunks", "bunks"], ["office", "office"]],
};
/** Engineering: walls at v0 and v1, the drive core at v `core` (radius coreR), gallery floors at the S2 and S1 floor heights, galleries where |u| >= gallIn or within `walk` cells of an end wall. */
export const ENGINE = {v0: 4, v1: 31, core: 18, coreR: 2, galleries: [11, 16], gallIn: 6, walk: 3};
/** The hangar: its front wall (v0), the stern cap (v1), the radius of the glass stern door, the highest air row. */
export const HANGAR = {v0: 76, v1: 104, door: 9, top: 21};
/** The shuttle in the hangar: half width, nose and tail (v), roof height. */
export const SHUTTLE = {half: 3, v0: 86, v1: 95, roof: 10};
/** The neck: rows h0..h1, its v range at h0 (it sweeps forward one cell every two rows going up), half width. */
export const NECK = {h0: 22, h1: 41, front: -24, back: -6, half: 4};
/** The nacelles at u = +-u, round h ch, radius r, from v0 (the intake face) to v1 (the tail), intake radius. */
export const NACELLE = {u: 38, ch: 48, r: 5, v0: 14, v1: 122, intake: 3};
/** The pylons: from (u0, h0) at the hull to (u1, h1) inside a nacelle, over the v range v0..v1. */
export const PYLON = {u0: 10, h0: 17, u1: 37, h1: 47, v0: 74, v1: 86};
/** The ladders [u, v] and the heights of their lowest and highest cells: the saucer's ladder well, the ladder up to the bridge, the long ladder from the lowest secondary deck to the saucer. */
export const LADDERS = {
  well: {at: [-2, SAUCER.cv - 3], h: [LANTERN.f + 1, SAUCER.decks[2].f + 1], wall: 0},
  bridge: {at: [2, SAUCER.cv + 3], h: [SAUCER.decks[2].f + 1, BRIDGE.f + 1], wall: 2},
  neck: {at: [0, VESTIBULE.v0], h: [HULL_DECKS[0].f + 1, SAUCER.decks[0].f + 1], wall: 0},
};

/** Display names by room type. */
export const ROOM_NAMES = {cabin: "Crew cabin", bunks: "Bunk room", mess: "Mess hall", lab: "Science lab", sick: "Sickbay", lounge: "Crew lounge", stores: "Stores",
  survey: "Survey room", workshop: "Workshop", beam: "Beam room", ready: "Captain's office", briefing: "Briefing room", captain: "Captain's cabin", core: "Ladder well",
  lockers: "Suit room", office: "Hangar office", bridge: "Bridge", lantern: "The Lantern", engineering: "Engineering", hangar: "Hangar", shuttle: "Shuttle"};
