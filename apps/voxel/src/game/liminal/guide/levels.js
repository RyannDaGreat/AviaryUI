/**
 * The Backrooms as the player is told about them: each level's number, title and one-line feel (the title card, the notebook), and every way
 * between the levels as a catalogue of EXITS (the notebook's map: which are found, which are still to find, and a scrawled hint for each).
 * Plain data and pure functions, no blocks and no three.js, so the notebook, the title card and the node tests all read it.
 *
 * An exit's key is `<from>><to>` plus `:<arrival>` where two exits of one level lead to the same level by different ways (the Yellow Rooms'
 * fire door and its holes both lead to the chasm). All names and lines here are original.
 */

/** Id of the world outside the Backrooms (the home world). */
export const HOME = "home";

/**
 * Number, title, chalk colour (what the wall marks are drawn in) and feel of every level. The numbers are ours: the order a first-time player is likely to meet them in.
 * @type {Record<string, {number: number, title: string, chalk: string, feel: string}>}
 */
export const LEVEL_INFO = {
  yellowrooms: {number: 0, title: "The Yellow Rooms", chalk: "#3a3020", feel: "Damp carpet, and a hum you can feel in your teeth."},
  chasm: {number: 1, title: "The Maintenance Chasm", chalk: "#f0f0e8", feel: "Wind from far below, and a wall of doors that all look alike."},
  utility: {number: 2, title: "The Utility Halls", chalk: "#e8782a", feel: "Concrete, a slow drip, and numbers that do not agree."},
  stacks: {number: 3, title: "The Stacks", chalk: "#e6e6dc", feel: "Forty floors of grey, and something black wheeling in the shafts."},
  hotel: {number: 4, title: "The Terror Hotel", chalk: "#d8b46a", feel: "Red carpet, brass, and a very tall silence."},
};

/** Every level id of the Backrooms, in number order. */
export const LEVEL_IDS = Object.keys(LEVEL_INFO);

/** What the map calls the world outside. */
export const HOME_TITLE = "Outside";

/**
 * Where each node sits on the notebook's map page, in percent of the page (x right, y down).
 * @type {Record<string, {x: number, y: number}>}
 */
export const MAP_AT = {
  [HOME]: {x: 10, y: 20}, yellowrooms: {x: 32, y: 52}, chasm: {x: 58, y: 16}, utility: {x: 88, y: 38}, stacks: {x: 72, y: 78}, hotel: {x: 30, y: 88},
};

/**
 * Every way between the levels, as {key, from, to, how, name, hint}. `name` is what the exit is called once found; `hint` is the line the previous
 * owner of the notebook scribbled about it (shown while it is not yet taken), and says what to look for, never where on the map it is.
 * `how` says how a player uses it: "walk" into a portal or a light, or "fall" down a hole.
 */
export const EXITS = [
  {key: "home>yellowrooms", from: "home", to: "yellowrooms", how: "walk", name: "A slipped wall", hint: "A scrap of yellow wall standing in open grass. It does not match the grass. Walk into it."},
  {key: "yellowrooms>chasm:fire", from: "yellowrooms", to: "chasm", how: "walk", name: "The fire door", hint: "A fire door in a plain room, and a stair behind it that goes down further than the building is tall. A green sign over the door."},
  {key: "yellowrooms>chasm:house", from: "yellowrooms", to: "chasm", how: "fall", name: "The holes in the carpet", hint: "Where the carpet stops there is a drop. You land hard in a quiet beige room."},
  {key: "yellowrooms>hotel:elevator", from: "yellowrooms", to: "hotel", how: "walk", name: "The lift that is already open", hint: "A lobby of shut lift doors, and one car standing open with its light on. The back wall of the car is the wrong colour. The lift hum gets louder as you near it."},
  {key: "yellowrooms>stacks", from: "yellowrooms", to: "stacks", how: "walk", name: "The ladder up", hint: "A tall bare room with a steel ladder up one wall. Climb to the hatch at the top."},
  {key: "yellowrooms>home", from: "yellowrooms", to: "home", how: "walk", name: "The white light", hint: "Rare. A short passage that ends in plain white light. Walk into it and you are outside."},
  {key: "chasm>yellowrooms", from: "chasm", to: "yellowrooms", how: "walk", name: "The fire exit", hint: "At the north end of the white hall, a steel door with a green sign. Stairs go up behind it."},
  {key: "chasm>utility", from: "chasm", to: "utility", how: "walk", name: "The heavy door", hint: "Cross the steel walk to the wall of doors. A thousand doors the same, and one of them is heavier than the rest."},
  {key: "utility>chasm", from: "utility", to: "chasm", how: "walk", name: "The heavy door back", hint: "The short corridor you came in by ends in a heavy door."},
  {key: "utility>stacks", from: "utility", to: "stacks", how: "walk", name: "The freight lift", hint: "Down the pipe well, all the way to the black water. A steel door in the south wall, and a lift behind it."},
  {key: "stacks>yellowrooms", from: "stacks", to: "yellowrooms", how: "walk", name: "The roof ladder", hint: "A closet at the corner of the roof with a ladder in it that goes a very long way down."},
  {key: "stacks>utility", from: "stacks", to: "utility", how: "walk", name: "The tenth-floor closet", hint: "Where the stair tower stands there is a closet on every floor. On the tenth the closet is wrong."},
  {key: "stacks>hotel", from: "stacks", to: "hotel", how: "walk", name: "The thirtieth-floor closet", hint: "Where the stair tower stands there is a closet on every floor. On the thirtieth the closet is wrong."},
  {key: "stacks>home", from: "stacks", to: "home", how: "fall", name: "The drop", hint: "The floating floors have nothing under them. Fall far enough and you come out in daylight."},
  {key: "hotel>yellowrooms", from: "hotel", to: "yellowrooms", how: "walk", name: "The open lift", hint: "In the lobby, among the shut lifts, one stands open with its light on."},
  {key: "hotel>stacks", from: "hotel", to: "stacks", how: "walk", name: "The service door", hint: "Under the lobby, in the boiler rooms, a steel door in the far wall. The pipes hum louder near it."},
];

/** Pure function. The exit with a key, or undefined. @example exitByKey("chasm>utility").name // "The heavy door" */
export const exitByKey = key => EXITS.find(e => e.key === key);

/**
 * Pure function. The key of the exit a portal answer takes (the `{to, arrive}` a generator's `portalAt` or a level's `fall` gives).
 *
 * @param {string} from - level id
 * @param {{to: string, arrive?: string}} dest
 * @returns {string} an exit key; throws when the catalogue has no such exit, so a new way between levels must be listed here
 * @example exitKeyOf("yellowrooms", {to: "chasm", arrive: "fire"}) // "yellowrooms>chasm:fire"
 * @example exitKeyOf("chasm", {to: "utility"}) // "chasm>utility"
 * @example exitKeyOf("yellowrooms", {to: "hotel", arrive: "elevator"}) // "yellowrooms>hotel:elevator"
 */
export function exitKeyOf(from, dest) {
  const exact = `${from}>${dest.to}${dest.arrive ? `:${dest.arrive}` : ""}`;
  const key = exitByKey(exact) ? exact : `${from}>${dest.to}`;
  if (!exitByKey(key)) throw new Error(`liminal guide: no exit "${exact}" in the catalogue (levels.js EXITS)`);
  return key;
}

/** Pure function. The exits of a level. @example exitsOf("chasm").map(e => e.to) // ["yellowrooms", "utility"] */
export const exitsOf = id => EXITS.filter(e => e.from === id);

/**
 * Pure function. The title card of a level: the kicker over the name, the name, and the feel line.
 *
 * @param {string} id - level id
 * @returns {{kicker: string, name: string, blurb: string}|null} null for the world outside
 * @example levelCard("utility") // {kicker: "Backrooms: Level 2", name: "The Utility Halls", blurb: "Concrete, a slow drip, and numbers that do not agree."}
 * @example levelCard("home") // null
 */
export function levelCard(id) {
  const info = LEVEL_INFO[id];
  return info ? {kicker: `Backrooms: Level ${info.number}`, name: info.title, blurb: info.feel} : null;
}
