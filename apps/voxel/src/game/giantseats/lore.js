/**
 * The lore of the giants' chairs, as data and plain text. The giants of the hall (giants/hall.js: two readers and a shepherd, 9.5 blocks tall) walk the land
 * between their hall and the high pastures, and they stop and sit on the way. Two kinds of chair stand out there:
 *
 *   "rest"  the rest seat (wild/more_places.js): cut to the size of the armchairs in the hall (seat 3 blocks up). The hall giants sit here on the long walk home
 *           and watch the sheep. Each one leaves a note for the next, so the next one knows which way home is.
 *   "old"   the old ones' seat (structures/finds/wonders/monuments.js): four times as high. The giants who came before the hall sat here and counted the flocks
 *           of the whole country (seat 12 blocks up: four times the hall's). Nobody in the hall fits in it. The young ones still leave a note and a crumb.
 *
 * The notes make a trail: each seat says which way the next seat is, the last one says which way the hall is. A giant's stride is STRIDE blocks.
 * Everything here is plain text and numbers: no imports, so tests and the main bundle read it freely.
 */

/** Blocks in one giant stride: a giant is 9.5 blocks tall (giants/creatures.js) and a stride is a bit under a height. The notes count in strides, the map in blocks. */
export const STRIDE = 8;
/** Distances in a note are rounded to this many strides (a giant does not count exactly). */
const ROUND_STRIDES = 5;

/** Names of the two kinds, as the map and the notes use them. */
export const SEAT_NAME = {rest: "Giant's rest seat", old: "Old giants' seat"};

/** How a rest seat's note starts: the giant says what they did here. A seat picks one by its place, so each seat reads a little differently. */
const REST_OPENERS = [
  "Sat here. The knee is bad.",
  "Sat here with the flock. Nothing to report.",
  "Sat here and read a page. The wind turned it for me.",
  "Rest stop. The seat is warm because I was in it.",
  "Sat here a while. Left a crumb for the next one.",
];
/** The old seats: an elder's voice. */
const OLD_OPENERS = [
  "From this seat the old ones counted every flock in the country.",
  "The old ones sat here and watched the weather come in. They were never wrong about rain.",
  "Nobody in the hall fits this seat. We leave a note anyway.",
  "The old ones made this seat for one giant. It has held none since.",
];

/**
 * Pure function. Strides for a distance in blocks, rounded the way a giant counts (stops of a trail are far apart: no stop is near enough to round to nothing).
 *
 * @param {number} blocks
 * @returns {number}
 * @example strides(400) // 50
 * @example strides(1000) // 125
 */
export const strides = blocks => Math.round(blocks / STRIDE / ROUND_STRIDES) * ROUND_STRIDES;

/**
 * Pure function. The line that points at the next stop of the trail.
 *
 * @param {{type: "seat"|"hall"|"none", dist?: number, way?: string}} stop - dist in blocks, way a compass word
 * @returns {string}
 * @example pointerLine({type: "seat", dist: 400, way: "north-east"}) // "The next seat is 50 strides north-east."
 * @example pointerLine({type: "hall", dist: 2000, way: "west"}) // "Home is 250 strides west. The fire is lit. Mind the doormat."
 * @example pointerLine({type: "none"}) // "I never counted the way home. Follow the sheep."
 */
export function pointerLine(stop) {
  if (stop.type === "seat") return `The next seat is ${strides(stop.dist)} strides ${stop.way}.`;
  if (stop.type === "hall") return `Home is ${strides(stop.dist)} strides ${stop.way}. The fire is lit. Mind the doormat.`;
  return "I never counted the way home. Follow the sheep.";
}

/**
 * Pure function. The note on a seat: who wrote it and what it says. `pick` (any whole number, from the seat's place) chooses the opening.
 *
 * @param {"rest"|"old"} kind
 * @param {{type: "seat"|"hall"|"none", dist?: number, way?: string}} stop
 * @param {number} pick
 * @returns {{title: string, text: string}}
 * @example noteText("rest", {type: "hall", dist: 800, way: "south"}, 0).text // "Sat here. The knee is bad. Home is 100 strides south. The fire is lit. Mind the doormat."
 * @example noteText("old", {type: "seat", dist: 300, way: "east"}, 1).title // "Note left on an old giants' seat"
 */
export function noteText(kind, stop, pick) {
  const openers = kind === "old" ? OLD_OPENERS : REST_OPENERS;
  return {title: kind === "old" ? "Note left on an old giants' seat" : "Note left on a giant's seat", text: `${openers[Math.abs(pick) % openers.length]} ${pointerLine(stop)}`};
}

/**
 * Pure function. What the player is told on sitting down: how far the view reaches and how many places it put on the map.
 *
 * @param {"rest"|"old"} kind
 * @param {number} count - places marked on the map by this view (the trail stop included)
 * @returns {string}
 * @example viewLine("old", 5) // "You sit where the old ones sat. You can see for miles. 5 places marked on your map."
 * @example viewLine("rest", 1) // "You sit where a giant sat. You can see over the next hills. 1 place marked on your map."
 * @example viewLine("rest", 0) // "You sit where a giant sat. You can see over the next hills. Nothing new out there."
 */
export function viewLine(kind, count) {
  const head = kind === "old" ? "You sit where the old ones sat. You can see for miles." : "You sit where a giant sat. You can see over the next hills.";
  return `${head} ${count ? `${count} place${count === 1 ? "" : "s"} marked on your map.` : "Nothing new out there."}`;
}

/** What each kind says when you right click it with an empty hand (inspect/text_places.js and wild/more_places.js read these). */
export const SEAT_LINES = {
  rest: [
    "A giant's rest seat, cut to the size of the armchairs in the giants' hall. They stop here on the long walk home and watch the sheep.",
    "Whoever sat here got up and left it warm. The stone is warm.",
  ],
  old: [
    "A giant's chair, carved in the rock: the old ones' seat, four times the size of the ones in the giants' hall. It has been sat in, and it has been missed.",
    "The old ones counted the whole country from up there. Climb the ladder and sit down to see what they saw.",
  ],
};
