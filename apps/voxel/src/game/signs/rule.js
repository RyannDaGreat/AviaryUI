/**
 * THE SIGN RULE (owner msg R203: "Does the fish market need to be labeled 'fish market' or is it better to leave the user to decide on their own? Make
 * signs more rare and only put them when they're meaningful").
 *
 * A generated sign (a text plane or a sign block) exists only if it tells the player something the build itself does not:
 *   - a NAME that cannot be guessed (a keeper's name over a shop, a pub's name, a place's name),
 *   - a DIRECTION or a DISTANCE (a post that points at another place),
 *   - a WARNING, an INSTRUCTION, a STORY LINE, a PRICE or a MEASUREMENT (a danger rating, "right click with a hang glider", a floor number, a height above the sea).
 * A sign never says only the category the building already shows ("BAKERY" over a bakery with loaves in the window, "FISH MARKET" over fish stalls, "INN" on
 * an inn): the build shows its trade through its goods, awning colours, props and keeper. A bare label is allowed only as part of a longer text that
 * carries one of the things above (`ALLOWED_BARE` in tests/signs.mjs lists each exception with its reason).
 *
 * Signs are also RARE: seeing one is an event. Shops and stalls get a sign at SHOP_SIGN_SHARE, pubs at TAVERN_SIGN_SHARE, a town names itself at one gate.
 *
 * Old worlds keep every label they were made with: all of this runs only for worlds of era ERA_SIGNS or later (world/era.js).
 */
import {hash3, seedToInt} from "../noise.js";
import {gnomeName} from "../alive/villages.js";
import {ERA_SIGNS} from "../world/era.js";

/**
 * Share of shops, stalls and booths that carry a sign with their keeper's name. One in eight: a market of eight stalls has about one, a town of five or six
 * shops often none. Chosen by the owner's "more rare ... seeing one is an event"; a front with no keeper never has one (a sign needs an owner to name).
 */
export const SHOP_SIGN_SHARE = 0.12;
/** Share of taverns with a sign: a pub's name is the one name people look for (and the sign is a joke), so half of them have it. */
export const TAVERN_SIGN_SHARE = 0.5;
/** A town names itself at this gate only (the first of its eight gates), not at every one. */
export const NAMED_GATE = 0;
/** Salt of the rolls here (unused elsewhere), so a sign roll never moves another random stream. */
const SIGN_SALT = 0x51617;
/** Pub names: a joke or a picture, never the word "tavern" or "inn". */
export const PUB_NAMES = ["THE LAME GOAT", "THE SLEEPY PIG", "THE CROOKED KETTLE", "THE THIRD ACORN", "THE WET HAT", "THE GLAD BADGER", "THE ROUND MUG",
  "THE TIPSY TURNIP", "THE ONE-EYED OWL", "THE LAST CANDLE", "THE FAT WREN", "THE HONEST MOLE"];

/**
 * Pure function. Whether a world of this era uses the sign rule.
 *
 * @param {number|undefined} era
 * @returns {boolean}
 *
 * @example ruleApplies(9) // true
 * @example ruleApplies(6) // false (an older world keeps its labels)
 * @example ruleApplies(undefined) // false (a frame with no era is an old one)
 */
export const ruleApplies = era => era >= ERA_SIGNS;

/**
 * Pure function. The spawn key a mob gets from its spawn record (mobs.js addSpawnPoints): kind, then the rounded cell.
 *
 * @example spawnKeyOf("gnome", 10, 64, -3) // "gnome:10,64,-3"
 */
export const spawnKeyOf = (kind, x, y, z) => `${kind}:${Math.round(x)},${Math.round(y)},${Math.round(z)}`;

/**
 * Pure function. A number in [0, 1) from a key and a salt: the same key always gives the same number, and no random stream is used.
 *
 * @example rollOf("gnome:1,2,3", 1) === rollOf("gnome:1,2,3", 1) // true
 */
export const rollOf = (key, n) => hash3(seedToInt(key), n, 0, SIGN_SALT) / 2 ** 32;

/**
 * Pure function. The words on a shop sign of the new era, or null when this shop has none. The sign names the keeper (the given name the keeper answers to,
 * alive/villages.js gnomeName, so the sign and the person agree): "TILLY'S". A tavern gets a pub name instead.
 *
 * @param {string|null} keeperKey - spawn key of the keeper (spawnKeyOf), null when the shop has no keeper
 * @param {string} shop - shop kind key
 * @returns {string|null}
 *
 * @example signTextFor(null, "bakery") // null (no keeper, no sign)
 * @example [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => signTextFor(`gnome:${i},5,5`, "bakery")).filter(Boolean).every(t => t.endsWith("'S")) // true
 */
export function signTextFor(keeperKey, shop) {
  if (!keeperKey || rollOf(keeperKey, 1) >= (shop === "tavern" ? TAVERN_SIGN_SHARE : SHOP_SIGN_SHARE)) return null;
  if (shop === "tavern") return PUB_NAMES[Math.floor(rollOf(keeperKey, 2) * PUB_NAMES.length)];
  return `${gnomeName(keeperKey, 0).split(" ")[0].toUpperCase()}'S`;
}

/**
 * Pure function. Whether a sign's words are ONLY the category of a building: its text, with case and spacing ignored, is a category word (a shop kind's name,
 * a fair role's title, or any word in `extra`), alone or with an "S" or "THE". Longer texts that add a name, a direction or a warning are not bare.
 *
 * @param {string|string[]} text - the words (lines joined)
 * @param {Iterable<string>} categories - the category words, any case
 * @returns {boolean}
 *
 * @example bareLabel("BAKERY", ["Bakery", "Tool Smith"]) // true
 * @example bareLabel("GULL PIER", ["Pier"]) // false (a name and a category word is more than a category)
 * @example bareLabel("TILLY'S", ["Bakery"]) // false (a name)
 * @example bareLabel("Fish Market", ["fish market"]) // true
 */
export function bareLabel(text, categories) {
  const norm = s => s.toUpperCase().replace(/[^A-Z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const t = norm(Array.isArray(text) ? text.join(" ") : text), words = new Set([...categories].map(norm));
  return words.has(t) || words.has(t.replace(/^THE /, "")) || words.has(t.replace(/S$/, ""));
}
