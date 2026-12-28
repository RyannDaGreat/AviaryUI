/**
 * What a settlement's notice board posts (review289 idea 2): simple jobs for coins, of three kinds.
 *
 *   fetch    bring some of a good the town's shops sell (the shelves are never full of everything); the goods go into the stock
 *   deliver  carry a parcel to another town (the parcel is in the quest log, not in the pack); it pays when the other town's board is used
 *   hunt     a bounty on a creature that bothers the roads: kill some, then come back
 *
 * Postings are a pure function of the settlement, the day and what is around it, so the board looks the same after a reload and needs no saved list. A
 * posting stays up for WINDOW_DAYS days. Prices come from the one price table (shops/value.js); the reward of a job is the coins the treasury sets aside
 * for it when it is taken (shops/civic.js).
 */
import {ITEM, items} from "../items.js";
import {KINDS as CREATURES} from "../mobs.js";
import {valueOf, ASK_RATE} from "./value.js";
import {hashString} from "./standing.js";

/** Days a posting stays on the board, counting the day it went up. */
export const WINDOW_DAYS = 3;
/** The kinds of job, in the order the board lists them. */
export const JOB_KINDS = ["fetch", "deliver", "hunt"];
/** A fetch job asks for about this much in value (coins), up to twice as much; goods worth less than FETCH_MIN_VALUE each are never asked for (two dozen is a job, a hundred pebbles is a chore). */
export const FETCH_WORTH = 6, FETCH_MIN_VALUE = 0.5;
/** A parcel pays this much, plus one coin for every PARCEL_BLOCKS blocks of the way. */
export const PARCEL_BASE = 2, PARCEL_BLOCKS = 50;
/** A bounty pays this many coins for each point of the creature's health, per PER_HEALTH health, and asks for between HUNT_MIN and HUNT_MIN + HUNT_SPREAD - 1 of them. */
export const PER_HEALTH = 5, HUNT_MIN = 2, HUNT_SPREAD = 4;

/** Creatures a bounty names: kind key, and where they bother people (shown on the board). Every kind is a hostile one of mobs.js (tests/civic.mjs checks). */
export const HUNT_TARGETS = [
  {kind: "zombie", where: "the roads and fields at night"},
  {kind: "nightkite", where: "the open sky after dark"},
  {kind: "bandit", where: "the bandit camps"},
  {kind: "bandit_slinger", where: "the bandit camps"},
  {kind: "pirate", where: "the pirate coves"},
  {kind: "mite", where: "the deep caves"},
  {kind: "sporeling", where: "the mushroom caves"},
  {kind: "boulderback", where: "the rocky caves"},
];

/** Pure function. The days a board shows, newest first. @example postedDays(5) // [5, 4, 3] */
export const postedDays = day => Array.from({length: WINDOW_DAYS}, (_, i) => day - i).filter(d => d >= 0);

/** Pure function. The id of a posting: board, day and kind. @example postingId("town:0,0", 3, "fetch") // "town:0,0|3|fetch" */
export const postingId = (board, day, kind) => `${board}|${day}|${kind}`;

/** Pure function. The day a posting id went up. @example dayOfPosting("town:0,0|3|fetch") // 3 */
export const dayOfPosting = id => Number(id.split("|")[1]);

/** Pure function. A plain plural of a creature's name. @example plural("Zombie") // "Zombies" */
const plural = name => `${name}s`;

/**
 * Query. The fetch job of a day: a good the town's shops sell, in the number that makes it worth FETCH_WORTH coins. Reads the item registry and the price table.
 *
 * @param {string} board @param {number} day @param {string[]} sold - item keys of the goods the settlement's shops sell, in a fixed order
 * @returns {object|null} null when the settlement sells nothing worth asking for
 */
function fetchJob(board, day, sold) {
  const goods = sold.filter(item => valueOf(item) >= FETCH_MIN_VALUE);
  if (!goods.length) return null;
  const h = hashString(`${postingId(board, day, "fetch")}|item`), item = goods[h % goods.length], value = valueOf(item);
  const n = Math.max(1, Math.round(FETCH_WORTH * (1 + (h >>> 8) % 3 / 2) / value)), reward = Math.ceil(n * value * ASK_RATE);
  const name = items[ITEM[item]].name;
  return {kind: "fetch", item, n, reward, text: `Bring ${name} x${n}. The shops are short of it.`};
}

/**
 * Pure function. The deliver job of a day: a parcel for one of the nearest settlements.
 *
 * @param {string} board @param {number} day
 * @param {Array<{id: string, name: string, dist: number, dir: string}>} neighbours - other settlements, nearest first
 * @returns {object|null} null when there is no other settlement in reach
 * @example postingOfDeliver("town:0,0", 2, [{id: "town:300,0", name: "Glade Town", dist: 300, dir: "east"}]).reward // 8
 */
export function postingOfDeliver(board, day, neighbours) {
  if (!neighbours.length) return null;
  const dest = neighbours[hashString(`${postingId(board, day, "deliver")}|to`) % neighbours.length];
  return {kind: "deliver", to: dest.id, toName: dest.name, reward: PARCEL_BASE + Math.ceil(dest.dist / PARCEL_BLOCKS), text: `Carry a parcel to ${dest.name}, about ${Math.round(dest.dist)} blocks ${dest.dir}.`};
}

/**
 * Query. The hunt job of a day. Reads the creature table.
 *
 * @param {string} board @param {number} day
 * @returns {object}
 */
function huntJob(board, day) {
  const h = hashString(`${postingId(board, day, "hunt")}|mob`), target = HUNT_TARGETS[h % HUNT_TARGETS.length], def = CREATURES[target.kind];
  const count = HUNT_MIN + (h >>> 8) % HUNT_SPREAD, reward = count * Math.max(1, Math.round(def.health / PER_HEALTH));
  return {kind: "hunt", mob: target.kind, count, reward, text: `Bounty: ${count} ${plural(def.name)}, seen in ${target.where}.`};
}

/**
 * Query. Everything a board posts on a day and the days before it (WINDOW_DAYS), newest first. Each posting is {id, kind, reward, text, ...the job's own fields}.
 *
 * @param {{id: string, day: number, sold: string[], neighbours: Array<object>}} ctx - the settlement's id, the game day, goods its shops sell, other settlements near it
 * @returns {object[]}
 */
export function postings({id, day, sold, neighbours}) {
  const out = [];
  for (const d of postedDays(day)) {
    const jobs = [fetchJob(id, d, sold), postingOfDeliver(id, d, neighbours), huntJob(id, d)];
    for (const job of jobs) if (job) out.push({...job, id: postingId(id, d, job.kind), day: d});
  }
  return out;
}

/**
 * Pure function. The compass word of a step (dx east, dz south; the game's north is -z).
 *
 * @param {number} dx @param {number} dz
 * @returns {string}
 * @example compass(300, 0) // "east"
 * @example compass(-100, -100) // "north-west"
 * @example compass(10, 300) // "south"
 */
export function compass(dx, dz) {
  const sector = Math.round(Math.atan2(dx, -dz) / (Math.PI / 4));
  return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][((sector % 8) + 8) % 8];
}
