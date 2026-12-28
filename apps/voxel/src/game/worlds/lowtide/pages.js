/**
 * The discovery log of Low Tide: logbook pages (in your own handwriting, found in wrecks) and murals (cut in stone, in whale skulls, the
 * lighthouses and the walls of the Hadal Stair). Together they hint at the mystery without saying it outright: the sea is being breathed
 * in, the breath is slowing, and the logbook grows every time you come back up. Plain data and small pure functions.
 */
import {hash3} from "../../noise.js";

/** The first page, on the stand in the ferry cabin (the premise's words). */
export const FIRST_PAGE = {id: "p0", title: "Logbook, first page", text: "BUILD UP, OR BUILD TIGHT. YOU HAVE FIVE DAYS."};

/** Logbook pages found in wrecks, in the order a reader would best meet them (a page stand picks one by its position). */
export const PAGES = [
  {id: "p1", title: "Logbook", text: "Water comes from the still, not the pools. The pools are salt. I tried. Twice."},
  {id: "p2", title: "Logbook", text: "The clock has eight marks. When the hand reaches the sixth, go home. Do not finish what you are doing. Go home."},
  {id: "p3", title: "Logbook", text: "The little ones in boots took my good knife and left a spoon. The next day they took the spoon and left a better knife. I have stopped arguing."},
  {id: "p4", title: "Logbook", text: "Look for the chain before you look at the loot. They cannot come past the end of it. I counted the links."},
  {id: "p5", title: "Logbook", text: "Day 7. One bead of water on the inside of the hull. I watched it for an hour. It did not get bigger. I am writing this so I stop watching it."},
  {id: "p6", title: "Logbook", text: "The water went out further this time. I am almost sure. I marked the rock with a nail and the nail is dry."},
  {id: "p7", title: "Logbook", text: "There is a road under the sea. Flagstones, cut square, running straight for miles. Nobody builds a road where they cannot walk."},
  {id: "p8", title: "Logbook", text: "The horn again. Long, low, from past the edge of the world. It is not a horn. Horns stop when the player runs out of breath."},
  {id: "p9", title: "Logbook", text: "Asked a Highdry woman why they never come down. She closed the shutter. Then she opened it again and gave me an orange."},
  {id: "p10", title: "Logbook", text: "The Ebb lasted longer than the last one. Six hours more by my count. The sea is taking its time getting back."},
  {id: "p11", title: "Logbook", text: "Found the steps. Each one taller than me. I went down three and came back up and could not remember the second one."},
  {id: "p12", title: "Logbook", text: "This page is in my handwriting. I do not remember writing it. I am writing that down so I will remember writing this one."},
  {id: "p13", title: "Logbook", text: "Kelp burns. All of it, all at once. Do not carry a torch through the brown vaults. Learned this the warm way."},
  {id: "p14", title: "Logbook", text: "The coral rings when you break it, and the ringing carries. Something on the other side of the field turned to listen."},
  {id: "p15", title: "Logbook", text: "Count your buckets before the Flood, not during. During, you will only count the sound of the boards."},
  {id: "p16", title: "Logbook", text: "There are more pages in this book than there were. I tore one out to check. When I came back up from the steps it was there again."},
];

/** Murals cut in stone: pictures more than words; the text says what the picture shows. */
export const MURALS = [
  {id: "m1", title: "Mural", text: "A figure as tall as a mountain, kneeling at the edge of the sea, its mouth at the water. The sea runs into it in lines."},
  {id: "m2", title: "Mural", text: "Eight marks in a row. Five are cut deep, one is a single notch, two are filled with wavy lines. Under them, the same marks again, each one a little longer."},
  {id: "m3", title: "Mural", text: "People carrying stones down a long stair. At the bottom, one person sits beside a door with a bowl of water in their lap."},
  {id: "m4", title: "Mural", text: "A chest of the lungs, drawn like a map: two great basins, a branching trench between them, and a tiny ship at the bottom."},
  {id: "m5", title: "Mural", text: "The same person three times: once with an open book, once asleep, once writing. The book is thicker in each picture."},
  {id: "m6", title: "Mural", text: "A row of houses on a mountain top. Every door faces inward. Below, the sea stands up like a wall and stops just short of them."},
  {id: "m7", title: "Mural", text: "A horn, very long, with no one holding it. Its mouth points down, into the stair."},
  {id: "m8", title: "Mural", text: "Three seas: one full to the sky, one dry to the bone, and one in the middle where the waves go in and out. A hand rests on the middle one."},
];

/**
 * Pure function. The page a stand shows: the first page in the ferry cabin, else one of PAGES picked by the stand's position.
 *
 * @param {number} seed - uint32
 * @param {number[]} at - the stand's cell [x, y, z]
 * @param {number[]} first - the ferry cabin stand's cell
 * @returns {{id: string, title: string, text: string}}
 * @example pageAt(1, [5, 40, 0], [5, 40, 0]).id // "p0"
 * @example pageAt(1, [90, 40, 3], [5, 40, 0]).id.startsWith("p") // true
 */
export function pageAt(seed, at, first) {
  if (at[0] === first[0] && at[1] === first[1] && at[2] === first[2]) return FIRST_PAGE;
  return PAGES[hash3(seed, at[0], at[1], at[2]) % PAGES.length];
}

/** Pure function. The mural a mural stone shows, picked by its position. @example muralAt(3, [1, 2, 3]).id.startsWith("m") // true */
export const muralAt = (seed, at) => MURALS[hash3(seed ^ 0x5bd1e995, at[0], at[1], at[2]) % MURALS.length];

/** Pure function. How much of the log has been found: "pages 3 of 17, murals 1 of 8". @example logLine(["p0", "p3", "m2"]) // "Logbook 2 of 17 pages, 1 of 8 murals" */
export function logLine(found) {
  const pages = found.filter(id => id.startsWith("p")).length, murals = found.filter(id => id.startsWith("m")).length;
  return `Logbook ${pages} of ${PAGES.length + 1} pages, ${murals} of ${MURALS.length} murals`;
}
