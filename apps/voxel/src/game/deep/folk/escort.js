/**
 * The escort job of the cave folk: a courier of one camp walks with you to another camp. The rules are here (pure) and the courier's step (a command that mobs.js runs in the gnome case);
 * runtime.js starts the job, watches the courier and pays.
 *
 *  - The courier is a camp guard (a soldier gnome, alive/soldiers.js) that follows you. It keeps near you, runs to catch up when you are ahead, and when a hostile creature comes within
 *    THREAT_SIGHT blocks it fights it with its spear while it is healthy and runs from it when its health is under FLEE_HEALTH of full.
 *  - The way: to the nearest other camp the player knows (runtime.js keeps the camps seen) at least ESCORT_MIN_BLOCKS away. The pay is coins by distance, ESCORT_BLOCKS_PER_COIN blocks a coin.
 *  - The job ends when the courier is within ARRIVE_BLOCKS of the other camp's post (delivered), when it dies (lost), or when you leave it more than LOST_BLOCKS behind for LOST_SECONDS (lost).
 */
import {isThreat, SOLDIER_TOUGHNESS} from "../../alive/soldiers.js";
import {compassOf} from "./talk.js";

/** The nearest camp that counts as "another camp" is at least this many blocks from the first (a camp across the road is no journey). */
export const ESCORT_MIN_BLOCKS = 40;
/** Blocks of the way that earn one coin, and the least pay (coins). */
export const ESCORT_BLOCKS_PER_COIN = 8, ESCORT_MIN_COINS = 6;
/** The courier has arrived within this many blocks of the post (flat) and this many up or down. */
export const ARRIVE_BLOCKS = 6, ARRIVE_HEIGHT = 8;
/** The courier is lost when you are farther than LOST_BLOCKS from it for LOST_SECONDS in a row. */
export const LOST_BLOCKS = 48, LOST_SECONDS = 20;
/** Blocks: the courier waits when it is this near you, follows beyond it, and hurries to catch up beyond CATCH_UP_FROM. */
export const FOLLOW_GAP = 3.5, CATCH_UP_FROM = 10;
/** Walking pace of the courier as a share of the gnome's speed: following, catching up, running away. */
const FOLLOW_PACE = 1.1, CATCH_UP_PACE = 1.9, FLEE_PACE = 1.9;
/** Blocks at which the courier sees a hostile creature, and the share of full health under which it runs from one. */
export const THREAT_SIGHT = 12, FLEE_HEALTH = 0.4;

/**
 * Pure function. The pay of an escort: a coin per ESCORT_BLOCKS_PER_COIN blocks of the way, at least ESCORT_MIN_COINS.
 *
 * @param {number} blocks - the distance to the other camp
 * @returns {number} coins
 * @example escortCoins(240) // 30
 * @example escortCoins(50) // 6
 */
export const escortCoins = blocks => Math.max(ESCORT_MIN_COINS, Math.round(blocks / ESCORT_BLOCKS_PER_COIN));

/**
 * Pure function. The nearest camp other than this one that is at least `minBlocks` away, among the camps the player knows.
 *
 * @param {Map<string, string>} known - site id to nook id @param {string} id - this camp @param {number[]} at - [x, y, z] of this camp's post @param {(id: string) => number[]} where - a camp's post
 * @param {number} [minBlocks] - nearer camps do not count
 * @returns {{id: string, nook: string, blocks: number, toward: string, post: number[]}|null} `blocks` is the flat distance; `toward` the compass word
 * @example nearestOther(new Map([["folk:0,-300,0", "a"], ["folk:100,-300,0", "b"], ["folk:30,-300,0", "c"]]), "folk:0,-300,0", [0, -300, 0], s => s.slice(5).split(",").map(Number)).id // "folk:100,-300,0" (30 blocks is too near)
 * @example nearestOther(new Map([["folk:0,-300,0", "a"]]), "folk:0,-300,0", [0, -300, 0], s => [0, 0, 0]) // null
 */
export function nearestOther(known, id, at, where, minBlocks = ESCORT_MIN_BLOCKS) {
  let best = null;
  for (const [other, nook] of known) {
    if (other === id) continue;
    const post = where(other), dx = post[0] - at[0], dz = post[2] - at[2], blocks = Math.hypot(dx, dz);
    if (blocks >= minBlocks && (!best || blocks < best.blocks)) best = {id: other, nook, blocks, toward: compassOf(dx, dz), post};
  }
  return best;
}

/**
 * Pure function. Whether a body stands at a camp's post: within ARRIVE_BLOCKS flat and ARRIVE_HEIGHT up or down.
 *
 * @param {{x: number, y: number, z: number}} body @param {number[]} post - [x, y, z]
 * @returns {boolean}
 * @example arrived({x: 3, y: -300, z: 4}, [0, -300, 0]) // true
 * @example arrived({x: 3, y: -280, z: 4}, [0, -300, 0]) // false (a level above)
 */
export const arrived = (body, post) => Math.hypot(body.x - post[0], body.z - post[2]) <= ARRIVE_BLOCKS && Math.abs(body.y - post[1]) <= ARRIVE_HEIGHT;

/**
 * Pure function. What the courier does now.
 *
 * @param {number|null} threatBlocks - distance to the nearest hostile creature in sight, or null @param {number} healthShare - health over full health, 0..1 @param {number} playerBlocks - distance to the player
 * @returns {"flee"|"fight"|"catch_up"|"follow"|"wait"}
 * @example escortMode(null, 1, 20) // "catch_up"
 * @example escortMode(null, 1, 6) // "follow"
 * @example escortMode(null, 1, 2) // "wait"
 * @example escortMode(8, 0.9, 5) // "fight"
 * @example escortMode(8, 0.3, 5) // "flee"
 */
export function escortMode(threatBlocks, healthShare, playerBlocks) {
  if (threatBlocks !== null) return healthShare < FLEE_HEALTH ? "flee" : "fight";
  if (playerBlocks > CATCH_UP_FROM) return "catch_up";
  return playerBlocks > FOLLOW_GAP ? "follow" : "wait";
}

/**
 * Command. One AI step of an escort courier (mobs.js, the gnome case, before the soldier step): its home moves with it (the spear defends the ground it walks, alive/soldiers.js),
 * and it follows, waits or runs. Returns false when it fights, so the soldier step runs.
 *
 * @param {object} ai - {m, mobs, dist (to the player), toP (yaw that faces the player), walk}
 * @returns {boolean} true when the courier moved itself (the caller skips the rest of the gnome AI)
 */
export function escortStep({m, mobs, dist, toP, walk}) {
  const b = m.body, threat = mobs.grid.nearest(b.x, b.z, THREAT_SIGHT, isThreat, m);
  const mode = escortMode(threat ? Math.hypot(threat.body.x - b.x, threat.body.z - b.z) : null, m.health / (m.def.health * SOLDIER_TOUGHNESS), dist), speed = m.def.speed;
  if (mode === "fight") return false;
  m.home = [b.x, b.z];
  if (mode === "flee") { m.guardFoe = null; m.state = "walk"; walk(Math.atan2(threat.body.x - b.x, threat.body.z - b.z), speed * FLEE_PACE); return true; }
  if (mode === "wait") { m.state = "idle"; m.dir = toP; walk(toP, 0); return true; }
  m.state = "walk"; walk(toP, speed * (mode === "catch_up" ? CATCH_UP_PACE : FOLLOW_PACE));
  return true;
}
