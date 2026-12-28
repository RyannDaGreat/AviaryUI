/**
 * What the cave folk say. One person talks in turn: a line of the nook (camps.js `lines`, eight a camp), a line of the trade (ROLE_LINES), at night a line about the hour,
 * when a camp of the folk is known a word about the road to it, and on Lantern Night (festival.js) the festival's own lines. The order is not the same in every camp:
 * the camp's site picks where the round starts and how far it steps (`rotate`), so two camps of one nook do not tell the tale in step. Guards talk of their post.
 * Light data and pure functions: no items, no shops.
 */
import {requireInteger} from "../../finite.js";
import {hashString, levelOf} from "../../shops/standing.js";
import {CAMPS, campName} from "./camps.js";

/** Four lines of each trade, said by the trader and by the people of a camp of that trade. */
export const ROLE_LINES = {
  lantern_keeper: ["A lamp is a promise to whoever comes next.", "Wick low and steady. Never turn it up to look better.", "Glow dust and resin: I take both, no questions.", "Spare lanterns are in the back. Ask once you are known."],
  mole_miner: ["Ore is honest. It weighs what it weighs.", "I buy iron and sell iron. The difference is my rent.", "Coal burns, copper bends, iron holds. That is all you need.", "A pickaxe is a promise to your back."],
  crystal_tuner: ["Hold a shard to your ear. It has a note, like you.", "I pay more for whole shards than for chips.", "A lens is just a crystal that learned to behave.", "Tuning takes years. Selling takes minutes."],
  fossil_hunter: ["Bone is bone. Fossil stone has a story. I pay for stories.", "Rope first, always rope first.", "Older than the camp is worth money. Older than the hill, more.", "Chalk marks mean I have already looked there."],
  librarian: ["Shh. Every book here was read by someone now gone.", "A book is a recipe you can carry. Read before you sell.", "Paper, ink, loose pages: I buy them all.", "The stairs swing on a timetable only the stairs know."],
  potter: ["Clay wants patience. The pit gives it, the kiln keeps it.", "Red for roofs, ochre for floors, white for plates, blue for show.", "Four lumps of one colour make a tile. Mixed, a mess.", "A pot is only a hole with an opinion about its edges."],
  bath_keeper: ["Teal and green are for soaking. Yellow is for looking at.", "Orange will cook you. The sign is not loud enough.", "The Gusher goes when it goes. The ground warns eight seconds early.", "Towels are extra. So is hot water, in the wrong pool."],
  deep_trader: ["Everything has a price. Most things have two.", "I buy what floats, what glows and what smells of salt.", "A map is cheaper than a funeral.", "Pearls first, questions never."],
  fire_keeper: ["The trees burn so the fruit stays warm. Pick, do not shake.", "A bud is a promise. Wait a minute and it keeps it.", "I pay for ember fruit by the basket, cracks and all.", "Elk antlers, ember fruit, lilies: all of it warms somebody."],
  spire_smith: ["Steel is slag that was told what to be.", "I sell a glider to anyone who wants off the deck.", "Slag, iron, coal: bring them and I pay by the pound.", "The forge likes a steady hand and a short sleeve."],
};

/** What a guard says, with `{camp}` for the camp's name; and one line of each nook about its post. */
export const GUARD_LINES = ["Move along gently. {camp} is a quiet place.", "I keep the lamps lit and the way open. Mostly.", "Anything with teeth gets the spear. Anything else gets a nod.", "Pay the trader fairly and you and I will be fine."];
export const GUARD_POST = {
  fossil_gallery: "The big sleeper to the east is why I carry this spear.", rime_hollows: "The cold gets into the spear. Hold it with a mitt.", buried_halls: "The gate is the only door I trust. I count what comes through it.",
  magma_chamber: "Shift change is when the lake rumbles. I use that as my clock.", flooded_cathedral: "I walk the dry aisles only. The wet ones walk me.", crystal_geode_hall: "The clear crystal in the middle sings a tune. Play it back on the big ones and the cage on the dais opens. I never got past the third note.",
  ember_spires: "I stand where the bridge meets the deck. If it sways, I am the first to know.",
  ember_orchard: "The tree is warm all the way round. I stand on the cool side and call it a post.", glowcap_forest: "The roofs are alive. I walk round them, never over.", root_caverns: "Roots grow where I stand. I mean that as it sounds.", clockwork_ruins: "I stand by the chains. Rattle them and you answer to me.", sunken_library: "Shh. The dome carries everything, and the water below carries the rest.",
  clay_beds: "Mind the pits. The slip at the bottom is not deep, but climbing out of it is slow.",
  sinter_springs: "Nothing in here is hostile except the water. I stand where it is dry.",
};

/** Said after dark (the hours of the sky above: mobs.js randomSpawn has the same two numbers), when a camp keeps the old hours out of habit. */
export const NIGHT_FROM = 0.5, NIGHT_TO = 0.98;

/**
 * Pure function. Whether the sky above is dark.
 *
 * @param {number} timeOfDay - 0..1 (0.25 noon, 0.75 midnight)
 * @returns {boolean}
 * @example isNight(0.75) // true
 * @example isNight(0.25) // false
 */
export const isNight = timeOfDay => timeOfDay >= NIGHT_FROM && timeOfDay < NIGHT_TO;

export const NIGHT_LINES = ["It is night up top. We keep the old hours.", "Quiet now. Things with teeth are louder at night.", "The lamps burn lower at night. Do not ask why."];
/** Said on Lantern Night, in place of the rest. */
export const FESTIVAL_LINES = ["Lantern Night! Take a lamp, hang it high, and eat something warm.", "We light every lantern we own tonight. The dark can wait.", "The stall marks everything down on Lantern Night. Go on.", "Light one for someone gone. Hold it a moment, then hang it."];
/** Said to a Regular, among the rest. */
export const REGULAR_LINES = ["You know the way by now. Good.", "Back again. The kettle is on, in spirit."];

/** Pure function. Greatest common divisor. @example gcd(12, 18) // 6 */
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

/**
 * Pure function. The item a round of `n` lines says at turn `turn`: the round starts where the camp's hash says and steps by a number that shares no factor with `n`, so
 * `n` turns say each line once.
 *
 * @param {number} n - how many lines (at least 1) @param {string} id - the camp's site id @param {number} turn - 0, 1, 2, ...
 * @returns {number} an index below n
 * @example rotate(5, "folk:0,-300,0", 0) // 0 to 4, the same for the same camp
 * @example new Set(Array.from({length: 8}, (_, t) => rotate(8, "folk:1,-300,0", t))).size // 8 (every line once in eight turns)
 */
export function rotate(n, id, turn) {
  requireInteger("rotate", n); if (n < 1) throw new RangeError(`rotate: n is ${n}, there is no line to pick`); // gcd(step, n) loops need a whole n of at least 1
  const h = hashString(`${id}|talk`);
  let step = 1 + (h >>> 8) % Math.max(1, n - 1);
  while (gcd(step, n) !== 1) step++;
  return (h + turn * step) % n;
}

/**
 * Pure function. The way to a camp of the folk as a rumour: its name, a distance and a compass word. `{name, blocks, toward}` is what runtime.js knows.
 * @example roadLine({name: "Gear Shift", blocks: 240, toward: "north"}) // "Travellers from Gear Shift say the road is open. It is about 240 blocks north of here."
 */
export const roadLine = ({name, blocks, toward}) => `Travellers say ${name} is ${blocks} blocks ${toward}. The road is open.`;

/**
 * Pure function. What a person of a camp says now. Unwelcome is turned away; the first words to a stranger are a welcome; otherwise the round of lines for the person
 * (a guard's, the festival's, or the nook's and the trade's with the hour's and the road's), and to a Trusted friend now and then a thank-you.
 *
 * @param {string} nook - a key of CAMPS @param {number} points - standing with the camp @param {number} talks - how many times the player has spoken to the camp
 * @param {{id?: string, guard?: boolean, festival?: boolean, night?: boolean, road?: {name: string, blocks: number, toward: string}|null}} [at] - `id`: the camp's site id
 * @returns {string}
 * @example greeting("fossil_gallery", -5, 0) // "Keep walking. We have nothing for you."
 * @example greeting("fossil_gallery", 0, 0, {id: "folk:0,-300,0"}).startsWith("Welcome to ") // true
 * @example FESTIVAL_LINES.includes(greeting("fossil_gallery", 0, 1, {id: "folk:0,-300,0", festival: true})) // true (a line of Lantern Night)
 * @example greeting("fossil_gallery", 0, 2, {id: "folk:0,-300,0", guard: true}).length > 10 // true
 * @example greeting("fossil_gallery", 50, 12, {id: "folk:0,-300,0"}).startsWith("You have been good to this camp") // true (every so often)
 */
export function greeting(nook, points, talks, at = {}) {
  const {id = "folk:0,0,0", guard = false, festival = false, night = false, road = null} = at, camp = CAMPS[nook], level = levelOf(points).name, name = campName(nook, id);
  if (level === "Unwelcome") return "Keep walking. We have nothing for you.";
  if (talks === 0 && points === 0 && !guard) return `Welcome to ${name}. Mind the lamps.`;
  let pool;
  if (guard) pool = [...GUARD_LINES.map(l => l.replace("{camp}", name)), GUARD_POST[nook]];
  else if (festival) pool = FESTIVAL_LINES;
  else pool = [...camp.lines, ...ROLE_LINES[camp.role], ...(night ? NIGHT_LINES : []), ...(level === "Regular" ? REGULAR_LINES : []), ...(road ? [roadLine(road)] : [])];
  const thanks = !guard && (level === "Trusted" || level === "Friend of the Town");
  if (thanks && talks % (pool.length + 1) === pool.length) return `You have been good to this camp. ${level === "Trusted" ? "Ask about the back shelf." : "The back shelf is yours."}`;
  return pool[rotate(pool.length, id, talks)];
}

/** The eight compass words, clockwise from north (north is -z, east is +x, as in the game's light code). */
const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

/**
 * Pure function. The compass word of a step (dx east, dz south).
 *
 * @param {number} dx @param {number} dz
 * @returns {string}
 * @example compassOf(0, -10) // "north"
 * @example compassOf(10, 10) // "south-east"
 * @example compassOf(-7, 1) // "west"
 */
export const compassOf = (dx, dz) => COMPASS[Math.round(Math.atan2(dx, -dz) / (Math.PI / 4) + COMPASS.length) % COMPASS.length];
