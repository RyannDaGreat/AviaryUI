/**
 * What you can do with each kind of creature, as data. One table, `USES`, keyed by creature kind (mobs.js KINDS); right click on any creature
 * shows its info card (farm/runtime.js), and the card is built from this table plus the kind's own definition. A kind with no entry still gets
 * a card with its name and temperament, so new bestiary and Buddy kinds are covered the day they exist; give them an entry to list their uses.
 *
 * Entry fields (all optional):
 *   temper   "neutral" for a kind that fights only when hit or crowded. Without it a kind is "hostile" when its definition says so, else "passive".
 *   ride     {speed, jump, seat, back, saddle}: rideable with a Saddle. speed: run speed in blocks per second, jump: jump speed (blocks per second, a jump of
 *            jump^2 / 52 blocks), seat: how high above its feet the rider's feet are, back: how high its back is (the saddle goes there), saddle: [width, length]
 *            of the saddle in blocks. Each animal differs a little (see rideStats).
 *   shear    item key of what Shears take from it, `{look}` standing for the creature's look (it regrows).
 *   regrow   [least, most] seconds the shorn animal takes to grow it back (default care.js WOOL_REGROW).
 *   milk     true: a Bucket (the item `pail`) takes milk from it (and it needs time before the next).
 *   breed    item keys that make two adults breed (hearts, then a baby that grows up).
 *   lay      [least, most] seconds between eggs.
 *   lead     true: a Lead takes it for a walk and ties it to a fence.
 *   tag      true: a Name Tag gives it a name.
 *   tame     item keys that make a wild one your friend (dogs).
 *   baby     seconds a baby takes to grow up.
 *   keep     true: under the real rules (numbers.js) it has a sex, a hunger bar, fertile eggs and chicks (flock.js); feed it Wheat or Wheat Seeds.
 */
import {DANGER, MAX_DANGER} from "../bestiary/zones.js";

/** Seconds a baby takes to grow into an adult unless its entry says otherwise. */
export const GROW_SECONDS = 300;
/** Seconds before an animal that was just bred (or milked) can be again. */
export const BREED_COOLDOWN = 120;

/** Seconds of one world day (game.js DAY_SECONDS; not imported here, game.js reaches this file through the farm): a shorn capback grows its cap back after one. */
const WORLD_DAY = 720;

/** The fields every farm animal shares: a Lead and a Name Tag work on it. */
const FARM = {lead: true, tag: true};

/** @type {Record<string, object>} what each kind can do; see the top of this file. A kind that the world does not have yet is simply never asked about. */
export const USES = {
  horse: {...FARM, ride: {speed: 8, jump: 10.4, seat: 1.12, back: 1.42, saddle: [0.66, 0.5]}, breed: ["apple", "wheat"]},
  zebra: {...FARM, ride: {speed: 8.5, jump: 9.6, seat: 1.06, back: 1.36, saddle: [0.6, 0.5]}},
  elephant: {temper: "neutral", ride: {speed: 4.2, jump: 7, seat: 2.2, back: 2.52, saddle: [1.6, 0.9]}, tag: true},
  giraffe: {...FARM, ride: {speed: 6, jump: 8, seat: 1.6, back: 1.9, saddle: [0.66, 0.5]}},
  rhino: {temper: "neutral", ride: {speed: 6.5, jump: 7.4, seat: 1.26, back: 1.56, saddle: [1.15, 0.7]}, tag: true},
  sheep: {...FARM, shear: "wool_{look}", breed: ["wheat"]},
  goat: {...FARM, milk: true, breed: ["wheat"]},
  cow: {...FARM, milk: true, breed: ["wheat"]},
  ox: {...FARM, breed: ["wheat"]},
  pig: {...FARM, breed: ["wheat", "apple"]},
  capback: {shear: "capwool", regrow: [WORLD_DAY, WORLD_DAY]}, // the Moon Meadow deer (bestiary/underground/meadow.js)
  llama: {...FARM, shear: "wool_white", ride: {speed: 5.4, jump: 8.2, seat: 1.05, back: 1.38, saddle: [0.56, 0.46]}, breed: ["wheat"]},
  chicken: {...FARM, breed: ["wheat"], lay: [180, 300], keep: true},
  duck: {...FARM, breed: ["wheat"], lay: [300, 480]},
  deer: {...FARM, breed: ["apple"]},
  dog: {...FARM, tame: ["bone", "chop", "grilled_chop"]},
  cat: {...FARM, breed: ["chop"]},
  waddler: {...FARM, breed: ["berries"], lay: [240, 420]},
  penguin: {...FARM, lay: [300, 480]},
  flamingo: {tag: true, lay: [300, 480]},
  finch: {lay: [360, 600]},
  lion: {temper: "neutral"}, hippo: {temper: "neutral"}, crab: {temper: "neutral"}, jellyfish: {temper: "neutral"}, shark: {temper: "neutral"}, anglerfish: {temper: "neutral"},
  // the big plant eaters of Dinosaur Valley (dinosaurs/more.js, creatures.js): saddle one and ride it; the seat is the top of its back
  longneck: {ride: {speed: 4.8, jump: 6, seat: 3.7, back: 3.65, saddle: [1.1, 0.9]}, tag: true}, mammoth: {ride: {speed: 5, jump: 6.2, seat: 3.2, back: 3.15, saddle: [1.4, 1.0]}, tag: true},
  threehorn: {temper: "neutral", ride: {speed: 6.5, jump: 6.4, seat: 1.95, back: 1.95, saddle: [0.9, 0.8]}, tag: true}, duckbill: {ride: {speed: 7.6, jump: 8, seat: 2.15, back: 2.1, saddle: [0.6, 0.7]}, tag: true},
  ankylosaur: {temper: "neutral", ride: {speed: 4.6, jump: 5.2, seat: 1.5, back: 1.45, saddle: [1.0, 0.9]}, tag: true},
  cinderkit: {temper: "neutral"}, cragling: {temper: "neutral"}, sparkhop: {temper: "neutral"}, bogbelly: {temper: "neutral"}, drakeling: {temper: "neutral"},
};

/** Display words of the three temperaments, and what each one means for you. */
export const TEMPER_WORDS = {
  passive: {word: "Passive", note: "never attacks"},
  neutral: {word: "Neutral", note: "fights back if hit or crowded"},
  hostile: {word: "Hostile", note: "attacks you"},
};

/** Display names of items a card mentions (item key to name); kept here so the card reads without loading the item table. */
const ITEM_WORDS = {saddle: "Saddle", shears: "Shears", lead: "Lead", name_tag: "Name Tag", pail: "Bucket", wheat: "Wheat", apple: "Apple", berries: "Berries", bone: "Bone", chop: "Raw Chop", grilled_chop: "Grilled Chop"};

/**
 * Pure function. How a kind behaves toward you.
 *
 * @param {string} kind
 * @param {{hostile?: boolean}} def - the kind's definition (mobs.js KINDS)
 * @returns {"passive"|"neutral"|"hostile"}
 *
 * @example temperOf("sheep", {}) // "passive"
 * @example temperOf("lion", {}) // "neutral"
 * @example temperOf("zombie", {hostile: true}) // "hostile"
 */
export const temperOf = (kind, def) => def.hostile ? "hostile" : USES[kind]?.temper ?? "passive";

/**
 * Pure function. The bestiary danger rating of a kind as a line, or "" when it has none. Hostile kinds without a rating of their own say nothing.
 *
 * @param {{danger?: number}} def
 * @returns {string}
 *
 * @example dangerLine({danger: 4}) // "Danger 4 of 5: Perilous"
 * @example dangerLine({danger: 0}) // ""
 * @example dangerLine({}) // ""
 */
export const dangerLine = def => def.danger > 0 ? `Danger ${def.danger} of ${MAX_DANGER}: ${DANGER[def.danger].word}` : "";

/** Pure function. A list of item keys as words. @example itemList(["apple", "wheat"]) // "Apple or Wheat" */
const itemList = keys => keys.map(k => ITEM_WORDS[k] ?? k).join(" or ");

/**
 * Pure function. The "what you can do" lines of a kind, from its entry and its definition.
 *
 * @param {string} kind
 * @param {{buddy?: object, hostile?: boolean, boss?: boolean, trainer?: boolean, dummy?: boolean}} def
 * @param {boolean} [real] - the real rules of keeping animals are on (numbers.js): a chicken is fed and hatches chicks instead of breeding on Wheat
 * @returns {string[]} each line starts with a short verb and a colon
 *
 * @example canDo("horse", {}).includes("Ride: put a Saddle on it, then right click it. Shift gets off.") // true
 * @example canDo("sheep", {}).includes("Shear: right click with Shears. The wool grows back.") // true
 * @example canDo("zombie", {hostile: true}) // ["Catch: throw an empty ball at it."]
 * @example canDo("chicken", {}, true).some(l => l.startsWith("Feed:")) // true (real rules: a hunger bar)
 * @example canDo("chicken", {}, false).some(l => l.startsWith("Breed:")) // true (today: wheat breeds two)
 */
export function canDo(kind, def, real = false) {
  const u = USES[kind] ?? {}, out = [];
  if (u.ride) out.push("Ride: put a Saddle on it, then right click it. Shift gets off.");
  if (u.shear) out.push("Shear: right click with Shears. The wool grows back.");
  if (u.milk) out.push("Milk: right click with a Bucket.");
  if (u.tame) out.push(`Tame: hold ${itemList(u.tame)} close to a wild one.`);
  if (u.keep && real) out.push("Feed: right click with Wheat or Wheat Seeds, or scatter it on the ground. A hungry bird stops laying; a starving one dies.");
  if (u.breed && !(u.keep && real)) out.push(`Breed: feed two adults ${itemList(u.breed)}. The baby grows up.`);
  if (u.lay && u.keep && real) out.push("Eggs: a hen lays them (not in winter). With a rooster near they are fertile: leave them under the hen and chicks hatch.");
  else if (u.lay) out.push("Eggs: it lays an egg now and then.");
  if (u.lead) out.push("Lead: right click with a Lead, then click a fence to tie it.");
  if (u.tag) out.push("Name: right click with a Name Tag.");
  if (!def.boss && !def.trainer && !def.dummy) out.push("Catch: throw an empty ball at it.");
  return out;
}

/**
 * Pure function. The info card of a kind: everything the card shows.
 *
 * @param {string} kind
 * @param {{name: string, hostile?: boolean, danger?: number}} def - mobs.js KINDS entry
 * @param {string|null} flavour - the Field Guide line of the kind (inspect/), or null
 * @param {string} [given] - the creature's own name (a Name Tag, a dog), or ""
 * @param {boolean} [real] - the real rules of keeping animals are on (numbers.js)
 * @returns {{title: string, temper: string, temperWord: string, temperNote: string, danger: string, flavour: string, uses: string[]}}
 *
 * @example cardOf("sheep", {name: "Sheep"}, "It chews.").temperWord // "Passive"
 * @example cardOf("sheep", {name: "Sheep"}, null, "Dolly").title // "Dolly, Sheep"
 * @example cardOf("lion", {name: "Lion", danger: 2}, null).danger // "Danger 2 of 5: Wild"
 * @example cardOf("x", {name: "X"}, null).uses // ["Catch: throw an empty ball at it."]
 */
export function cardOf(kind, def, flavour, given = "", real = false) {
  const temper = temperOf(kind, def), words = TEMPER_WORDS[temper];
  return {title: given ? `${given}, ${def.name}` : def.name, temper, temperWord: words.word, temperNote: words.note, danger: dangerLine(def), flavour: flavour ?? "", uses: canDo(kind, def, real)};
}

/**
 * Pure function. A small whole number from a creature id and a salt, the same every time (a horse keeps its speed).
 *
 * @example unitOf(7, 1) === unitOf(7, 1) // true
 * @example unitOf(7, 1) >= 0 && unitOf(7, 1) < 1 // true
 */
export const unitOf = (id, salt) => { let h = Math.imul(id + 1, 2654435761) ^ Math.imul(salt + 1, 40503); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** How far a single animal's speed and jump may differ from its kind's (share): 0.18 is 18 percent either way. */
const RIDE_SPREAD = 0.18;

/**
 * Pure function. The riding numbers of one animal: its kind's speed and jump, each moved up or down by up to RIDE_SPREAD by the animal's id.
 *
 * @param {{speed: number, jump: number, seat: number}} ride - the kind's `ride`
 * @param {number} id - the creature's id
 * @returns {{speed: number, jump: number, seat: number, reach: number}} reach: the jump height in blocks (jump^2 / (2 * 26)); the seat is the kind's
 *
 * @example rideStats({speed: 8, jump: 10, seat: 1}, 3).speed > 6.5 // true
 * @example rideStats({speed: 8, jump: 10, seat: 1}, 3).seat // 1
 * @example rideStats({speed: 8, jump: 10, seat: 1}, 3).speed === rideStats({speed: 8, jump: 10, seat: 1}, 3).speed // true
 */
export function rideStats(ride, id) {
  const spread = salt => 1 + (unitOf(id, salt) * 2 - 1) * RIDE_SPREAD;
  const speed = ride.speed * spread(1), jump = ride.jump * spread(2);
  return {speed, jump, seat: ride.seat, reach: jump * jump / 52};
}
