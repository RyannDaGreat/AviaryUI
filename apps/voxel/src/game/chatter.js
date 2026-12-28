/**
 * The chatter budget: how much a talking character (the facility steward SADOS, testlab/overseer.js) may say on its own. A remark nobody asked for
 * is a cost to a player who is trying to concentrate, so ordinary remarks are rationed (minutes apart, never the same line twice, never while the
 * player is fighting, falling or running), and only important moments (first arrival, a solved chamber, being stuck, danger, the finale) speak
 * freely. Node-safe: no browser globals. Settings: `robotChatter` ("rare" | "normal" | "off").
 */

/**
 * Seconds of silence kept after any spoken line before an ordinary remark may follow. A chamber takes a few minutes to solve, so one aside per
 * five minutes lands at most about once per chamber and leaves the player's thinking time alone.
 */
export const ORDINARY_SILENCE = 300;
/** Seconds before an ordinary remark of the same kind (wander, dig, lift, ...) may be made again: three silences, so a kind never becomes a habit. */
export const KIND_COOLDOWN = 3 * ORDINARY_SILENCE;
/** Seconds in one chamber with no progress before the steward nudges (solving a chamber takes a few minutes, so a stall shorter than this is still thinking). */
export const STUCK_SECONDS = 240;

/** Rules per setting. `normal` is the cadence the game had before the budget existed. `off` is null: nothing is said, no caption, no voice. */
export const CHATTER_MODES = {
  rare: {silence: ORDINARY_SILENCE, kindCooldown: KIND_COOLDOWN, noRepeat: true, hushWhenBusy: true, stuckSeconds: STUCK_SECONDS},
  normal: {silence: 0, kindCooldown: 0, noRepeat: false, hushWhenBusy: false, stuckSeconds: 80},
  off: null,
};
/** The default setting. */
export const DEFAULT_CHATTER = "rare";

/**
 * Lines that bypass the budget (ids as in testlab/lines.js, `c<n>:<kind>` for chamber lists): the first arrival, the first chamber's
 * instructions, how to use the Portal Gun, a solved chamber, being stuck, the drop into the intake pool (danger), the Old Annex and the finale.
 * Each fires once per chamber or world run by its caller, and "no repeated line" still applies to them.
 */
const IMPORTANT_KINDS = new Set(["arrive", "door", "trap", "hall", "old", "finale", "win", "idle"]);
const IMPORTANT_IDS = new Set(["c1:enter"]);

/**
 * Pure function. The kind of a line id: the part that names what happened, without the chamber number.
 *
 * @param {string} id
 * @returns {string}
 *
 * @example kindOf("c3:wander") // "wander"
 * @example kindOf("descent:down") // "descent"
 * @example kindOf("dig") // "dig"
 */
export const kindOf = id => /^c\d+:/.test(id) ? id.split(":")[1] : id.split(":")[0];

/**
 * Pure function. Whether a line id is an important moment.
 *
 * @param {string} id
 * @returns {boolean}
 *
 * @example isImportant("c4:win") // true
 * @example isImportant("c4:wander") // false
 * @example isImportant("c1:enter") // true
 * @example isImportant("c2:enter") // false
 */
export const isImportant = id => IMPORTANT_IDS.has(id) || IMPORTANT_KINDS.has(kindOf(id));

/** Seconds after the last hit taken that the player still counts as fighting. */
export const FIGHT_SECONDS = 8;
/** Blocks per second of falling that counts as a fall (more than any jump lands at: a one block step lands at about 8). */
export const FALL_SPEED = 10;
/** Blocks per second on the ground that counts as moving fast: above sprinting (player.js PLAYER.sprint is 6.6). */
export const FAST_SPEED = 7.5;

/**
 * Pure function. Whether the player is too busy to be spoken to: hurt a moment ago, falling, or moving fast.
 *
 * @param {{sinceHurt: number, vy: number, vx: number, vz: number}} s - seconds since the last hit, and the body velocity (blocks per second)
 * @returns {boolean}
 *
 * @example isBusy({sinceHurt: 3, vy: 0, vx: 0, vz: 0}) // true (fighting)
 * @example isBusy({sinceHurt: 99, vy: -14, vx: 0, vz: 0}) // true (falling)
 * @example isBusy({sinceHurt: 99, vy: 0, vx: 6, vz: 6}) // true (8.5 blocks per second)
 * @example isBusy({sinceHurt: 99, vy: 0, vx: 2, vz: 1}) // false
 */
export const isBusy = ({sinceHurt, vy, vx, vz}) => sinceHurt < FIGHT_SECONDS || -vy > FALL_SPEED || Math.hypot(vx, vz) > FAST_SPEED;

/**
 * Pure function. The next line of a list that was not said yet, reading in turn from counter `n`; with `noRepeat` off it is plain reading in turn.
 *
 * @param {string[]} lines
 * @param {number} n - how many times the list was used
 * @param {Set<string>} said - every line said this session
 * @param {boolean} noRepeat
 * @returns {string|null} null when `noRepeat` and every line was said
 *
 * @example freshLine(["a", "b"], 0, new Set(["a"]), true) // "b"
 * @example freshLine(["a", "b"], 0, new Set(["a", "b"]), true) // null
 * @example freshLine(["a", "b"], 2, new Set(["a", "b"]), false) // "a"
 */
export function freshLine(lines, n, said, noRepeat) {
  if (!noRepeat) return lines[n % lines.length];
  for (let i = 0; i < lines.length; i++) { const text = lines[(n + i) % lines.length]; if (!said.has(text)) return text; }
  return null;
}

/** What a talker has said and when: the shared state of the budget. One per talker. */
export class ChatterBudget {
  constructor() { this.lastAt = -Infinity; this.kindAt = new Map(); this.said = new Set(); }

  /**
   * Query. Whether a remark may be made now.
   *
   * @param {object|null} rules - an entry of CHATTER_MODES (null: off)
   * @param {string} id - line list id
   * @param {number} now - seconds of play
   * @returns {boolean}
   */
  allows(rules, id, now) {
    if (!rules) return false;
    if (isImportant(id)) return true;
    return now - this.lastAt >= rules.silence && now - (this.kindAt.get(kindOf(id)) ?? -Infinity) >= rules.kindCooldown;
  }

  /** Command. Records that a line was said (it starts the silence, and counts for its kind and for "no repeat"). */
  spoke(id, text, now) { this.lastAt = now; this.kindAt.set(kindOf(id), now); this.said.add(text); }
}
