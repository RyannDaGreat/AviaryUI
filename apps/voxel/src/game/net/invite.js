/**
 * Pure helpers for hosted worlds: the invite link, the world id, the room of a hosted world, the version check on joining,
 * the `welcome` message that tells a guest which world to build, and how a guest's clock follows the host's.
 * Nothing here touches the network, the DOM or the game, so every function has runnable examples (checked by `tests/net_invite.mjs`).
 *
 * A hosted world is the host's own game. Its guests join the room `host-v<protocol>-<worldId>`; the world id is in the link after `#join=`.
 */
import {PROTOCOL} from "./codec.js";

/** The public page that opens a link. The id goes in the hash, which no server ever sees. */
export const INVITE_BASE = "https://ryanndagreat.github.io/AviaryUI/voxel/";
/** Random bytes in a world id: 16 bytes = 128 bits, so the id cannot be guessed (the link is the key to the world). */
const ID_BYTES = 16;
/** Length of a world id: 16 bytes in base64url without padding. */
const ID_LENGTH = 22;
/** Characters of a world id (base64url). */
const ID_CHARS = "A-Za-z0-9_-";
const ID_PATTERN = new RegExp(`^[${ID_CHARS}]{${ID_LENGTH}}$`);
const JOIN_PATTERN = new RegExp(`[#&?]join=([${ID_CHARS}]*)`);

/**
 * Pure function. Bytes as base64url text without padding.
 *
 * @param {Uint8Array} bytes
 * @returns {string}
 *
 * @example toBase64Url(Uint8Array.of(251, 255, 190)) // "-_--"
 * @example toBase64Url(Uint8Array.of(0, 0, 0, 0)) // "AAAAAA"
 */
export function toBase64Url(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/**
 * Near-pure function (advances the random source). A new world id.
 *
 * @param {(bytes: Uint8Array) => Uint8Array} [fill] - fills a byte array with random bytes (default: the browser's crypto)
 * @returns {string} 22 base64url characters
 *
 * @example newWorldId(b => b.fill(0)) // "AAAAAAAAAAAAAAAAAAAAAA"
 * @example newWorldId().length // 22
 */
export function newWorldId(fill = bytes => crypto.getRandomValues(bytes)) {
  return toBase64Url(fill(new Uint8Array(ID_BYTES)));
}

/**
 * Pure function. Whether text is a world id.
 *
 * @example isWorldId("AAAAAAAAAAAAAAAAAAAAAA") // true
 * @example isWorldId("short") // false
 */
export const isWorldId = text => typeof text === "string" && ID_PATTERN.test(text);

/**
 * Pure function. The link that opens a hosted world.
 *
 * @param {string} id - a world id
 * @param {string} [base] - the page the link opens
 * @returns {string}
 *
 * @example inviteLink("AAAAAAAAAAAAAAAAAAAAAA") // "https://ryanndagreat.github.io/AviaryUI/voxel/#join=AAAAAAAAAAAAAAAAAAAAAA"
 */
export function inviteLink(id, base = INVITE_BASE) {
  if (!isWorldId(id)) throw new Error(`"${id}" is not a world id`);
  return `${base}#join=${id}`;
}

/**
 * Pure function. The world id in a link, or a hash, or a query string; null when there is none.
 *
 * @param {string} text - a whole link, or `location.hash`
 * @returns {string|null}
 * @throws when there is a `join=` that is not a valid id (a damaged link says so instead of opening the title screen)
 *
 * @example parseInvite("https://ryanndagreat.github.io/AviaryUI/voxel/#join=AAAAAAAAAAAAAAAAAAAAAA") // "AAAAAAAAAAAAAAAAAAAAAA"
 * @example parseInvite("#join=AAAAAAAAAAAAAAAAAAAAAA") // "AAAAAAAAAAAAAAAAAAAAAA"
 * @example parseInvite("https://example.com/voxel/") // null
 */
export function parseInvite(text) {
  const found = JOIN_PATTERN.exec(text ?? "");
  if (!found) return null;
  if (!isWorldId(found[1])) throw new Error("This invite link is damaged: the world code in it is not complete. Ask for the link again.");
  return found[1];
}

/**
 * Pure function. The name of the room of a hosted world. A test tag (`?room=`) keeps test runs apart.
 *
 * @example hostRoomName("AAAAAAAAAAAAAAAAAAAAAA") // "host-v1-AAAAAAAAAAAAAAAAAAAAAA"
 * @example hostRoomName("AAAAAAAAAAAAAAAAAAAAAA", "t1") // "host-v1-t1-AAAAAAAAAAAAAAAAAAAAAA"
 */
export const hostRoomName = (id, tag = "") => `host-v${PROTOCOL}-${tag ? `${tag}-` : ""}${id}`;

/**
 * Pure function. A version text such as "2.3.27" as numbers, so versions can be compared.
 *
 * @example versionParts("2.3.27") // [2, 3, 27]
 */
export function versionParts(text) {
  const parts = String(text).split(".").map(Number);
  if (!parts.length || parts.some(n => !Number.isInteger(n) || n < 0)) throw new Error(`"${text}" is not a version`);
  return parts;
}

/**
 * Pure function. Whether version a is older than version b.
 *
 * @example isOlderVersion("2.3.26", "2.3.27") // true
 * @example isOlderVersion("2.3.27", "2.3.27") // false
 * @example isOlderVersion("2.10.0", "2.9.9") // false
 */
export function isOlderVersion(a, b) {
  const [x, y] = [versionParts(a), versionParts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
  return false;
}

/**
 * Pure function. What a guest needs from the host to build the same world: the `welcome` message.
 *
 * @param {{name: string, seed: string, era: number, extras: object[], mode: string, host: string, version: string, tod: number, days: number}} w
 * @returns {object} the message
 *
 * @example buildWelcome({name: "Home", seed: "s", era: 8, extras: [], mode: "survival", host: "Ada", version: "2.3.27", tod: 0.5, days: 3}).v // 1
 */
export function buildWelcome({name, seed, era, extras, mode, host, version, tod, days}) {
  return {v: PROTOCOL, name, seed, era, extras, mode, host, version, tod, days};
}

/**
 * Pure function. Checks a `welcome` message: throws a plain sentence when the world cannot be joined, else returns it unchanged.
 *
 * @param {object} welcome - from the network (not trusted)
 * @param {string} myVersion - the version of this page
 * @returns {object}
 * @throws {Error} the reason, written for a player
 *
 * @example checkWelcome({v: 1, name: "Home", seed: "s", era: 8, extras: [], mode: "survival", host: "Ada", version: "2.3.27", tod: 0.5, days: 3}, "2.3.27").seed // "s"
 * @example checkWelcome({v: 1, name: "H", seed: "s", era: 8, extras: [], mode: "survival", host: "A", version: "2.4.0", tod: 0, days: 0}, "2.3.27") // throws "This world runs a newer version (2.4.0, you have 2.3.27). Reload this page to get the newest one."
 */
export function checkWelcome(welcome, myVersion) {
  if (!welcome || typeof welcome !== "object") throw new Error("The host sent a world description that cannot be read.");
  if (welcome.v !== PROTOCOL) throw new Error(`The host runs another version of the online protocol (${welcome.v}, you have ${PROTOCOL}). Reload this page to get the newest one.`);
  if (typeof welcome.seed !== "string" || !welcome.seed) throw new Error("The host sent a world without a seed.");
  if (!Number.isInteger(welcome.era) || welcome.era < 1) throw new Error("The host sent a world without a generation number (era).");
  if (!Array.isArray(welcome.extras)) throw new Error("The host sent a world with a damaged list of places.");
  if (typeof welcome.name !== "string") throw new Error("The host sent a world without a name.");
  if (!Number.isFinite(welcome.tod) || !Number.isFinite(welcome.days)) throw new Error("The host sent a world with a damaged clock.");
  if (isOlderVersion(myVersion, welcome.version)) throw new Error(`This world runs a newer version (${welcome.version}, you have ${myVersion}). Reload this page to get the newest one.`);
  return welcome;
}

/**
 * Pure function. The shortest signed distance from time of day `from` to `to` (both 0..1, one turn is a day), in -0.5..0.5.
 *
 * @example dayDifference(0.9, 0.1) // 0.2 (about)
 * @example dayDifference(0.1, 0.9) // -0.2 (about)
 */
export const dayDifference = (from, to) => ((to - from + 1.5) % 1) - 0.5;

/**
 * Pure function. The guest's time of day after hearing the host's. A small difference is closed a bit per call (smooth); a large one
 * (the host slept, or the guest was away) jumps at once.
 *
 * @param {number} mine - the guest's time of day, 0..1
 * @param {number} theirs - the host's time of day, 0..1
 * @param {number} daySeconds - seconds in a day
 * @param {number} snapSeconds - differences larger than this many seconds of day time jump at once
 * @param {number} share - the share of a small difference closed per call, 0..1
 * @returns {number} 0..1
 *
 * @example followDay(0.5, 0.5001, 720, 1, 0.5) // 0.50005
 * @example followDay(0.5, 0.9, 720, 1, 0.5) // 0.9 (jump)
 * @example followDay(0.99, 0.01, 720, 1, 1) // 0.01 (across midnight)
 */
export function followDay(mine, theirs, daySeconds, snapSeconds, share) {
  const diff = dayDifference(mine, theirs);
  const next = Math.abs(diff) * daySeconds > snapSeconds ? theirs : mine + diff * share;
  return ((next % 1) + 1) % 1;
}

/**
 * Pure function. Whether the host's time of day jumped (sleep, `/time`) instead of just running on.
 *
 * @param {number} before - time of day at the last frame, 0..1
 * @param {number} now - time of day now, 0..1
 * @param {number} dt - seconds since the last frame
 * @param {number} daySeconds - seconds in a day
 * @param {number} slackSeconds - how many seconds of difference (beyond the elapsed time) count as a jump
 * @returns {boolean}
 *
 * @example dayJumped(0.5, 0.5 + 1 / 720, 1, 720, 2) // false (it ran on)
 * @example dayJumped(0.6, 0.02, 0.016, 720, 2) // true (slept to the morning)
 */
export const dayJumped = (before, now, dt, daySeconds, slackSeconds) => Math.abs(dayDifference(before, now)) * daySeconds > dt + slackSeconds;

/**
 * Pure function. The environment message the host sends: time of day, day count, and the weather state (what `Weather.netState` reports).
 * `at` is the host's wall clock in milliseconds.
 *
 * @example buildEnv({tod: 0.25, days: 2, weather: {t: 10, forced: null, fronts: [], calm: 0, run: true}, at: 1000}).w.t // 10
 */
export const buildEnv = ({tod, days, weather, at}) => ({tod, days, w: weather, at});

/**
 * Pure function. Checks an `env` message from the network. Throws on a damaged one, else returns it.
 *
 * @example checkEnv({tod: 0.5, days: 1, w: null, at: 5}).tod // 0.5
 */
export function checkEnv(env) {
  if (!env || !Number.isFinite(env.tod) || !Number.isFinite(env.days) || !Number.isFinite(env.at)) throw new Error("bad env message");
  if (env.w !== null && (typeof env.w !== "object" || !Number.isFinite(env.w.t))) throw new Error("bad weather in an env message");
  return env;
}
