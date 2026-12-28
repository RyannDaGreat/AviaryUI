/**
 * Pure helpers for online play: names and colours, regions and the rooms they map to, the compact pose format, snapshot
 * interpolation and status text. Nothing here touches the network, the DOM or the game, so every function has runnable
 * examples (checked by `tests/net_unit.mjs`).
 */

/** Protocol version: it is part of the room name, so browsers with different versions never meet. */
export const PROTOCOL = 1;
/** Pose sending rate (per second), and the rate of creature snapshots. */
export const POSE_RATE = 12, SIM_RATE = 8;
/** The extension level (`hi.ext`) of the players that understand each extra: delta creature snapshots, `ping` and `pong`, the Buddy duel messages, and `view` (how far a player sees, so creatures beyond it are not sent). Level 1 is drops, things, blasts and shots (sync.js). */
export const EXTRA_LEVELS = {delta: 2, ping: 2, buddies: 2, view: 3};
/** Player colours (penguin tint, name tag and chat name). Index = colour id. */
export const PLAYER_COLORS = ["#e8504a", "#f0a030", "#e8d84a", "#58c860", "#38b8c8", "#4a78e8", "#a860e0", "#e870b0"];
/**
 * Side of a region in blocks. Players in one region share one room (a WebRTC mesh gets heavy with many links, so a crowd is split by place).
 * 2048 blocks is 128 columns across: most play stays in one region.
 */
export const REGION_BLOCKS = 2048;
/** How far (blocks) past a region's edge a player must go before the room changes, so walking along an edge does not reconnect every step. */
export const REGION_MARGIN = 64;
/** How far past a region's edge its columns are still exchanged (about the distance a player sees), so edits near an edge are not lost to a neighbour. */
export const REGION_SYNC_MARGIN = 512;

/** Regions are shifted by half a side, so the world origin (where everyone starts) is the middle of region 0_0 and not a corner shared by four rooms. */
const REGION_OFFSET = REGION_BLOCKS / 2;

/**
 * Pure function. The region a position is in, as "rx_rz". Region 0_0 is centred on the world origin.
 *
 * @example regionOf(10, -5) // "0_0"
 * @example regionOf(1100, 0) // "1_0"
 */
export const regionOf = (x, z) => `${Math.floor((x + REGION_OFFSET) / REGION_BLOCKS)}_${Math.floor((z + REGION_OFFSET) / REGION_BLOCKS)}`;

/**
 * Pure function. Whether a position is inside a region grown by a margin on every side.
 *
 * @example insideRegion("0_0", 1000, 0, 0) // true
 * @example insideRegion("0_0", 1100, 0, 0) // false (the edge is at 1024)
 * @example insideRegion("0_0", 1100, 0, 100) // true
 */
export function insideRegion(region, x, z, margin) {
  const [rx, rz] = region.split("_").map(Number), minX = rx * REGION_BLOCKS - REGION_OFFSET, minZ = rz * REGION_BLOCKS - REGION_OFFSET;
  return x >= minX - margin && x < minX + REGION_BLOCKS + margin && z >= minZ - margin && z < minZ + REGION_BLOCKS + margin;
}

/**
 * Pure function. The region to be in, given the one now and a position: the same region until the position is REGION_MARGIN blocks past its edge.
 *
 * @param {string|null} current - region now, or null at the start
 * @example nextRegion(null, 10, 10) // "0_0"
 * @example nextRegion("0_0", 1030, 10) // "0_0" (just over the edge: stay)
 * @example nextRegion("0_0", 1024 + 100, 10) // "1_0"
 */
export function nextRegion(current, x, z) {
  const wanted = regionOf(x, z);
  return current === null || wanted === current || !insideRegion(current, x, z, REGION_MARGIN) ? wanted : current;
}

/**
 * Pure function. Whether a column (by key, see log.js) lies in a region, or within REGION_SYNC_MARGIN blocks of it.
 * The margin is there so that two players next to a region edge still swap the columns they both can see across it.
 *
 * @example columnInRegion(0, "0_0") // true
 * @example columnInRegion(-65536, "0_0") // true (column x -1 is the block just west of the origin)
 * @example columnInRegion(200 * 65536, "0_0") // false (column x 200 is block 3200)
 */
export function columnInRegion(key, region) {
  const cz = ((((key + 32768) % 65536) + 65536) % 65536) - 32768, cx = (key - cz) / 65536;
  return insideRegion(region, cx * 16 + 8, cz * 16 + 8, REGION_SYNC_MARGIN);
}

/**
 * Pure function. The room name of a region. A tag (tests only) makes a private set of rooms.
 *
 * @example roomName("0_0") // "online-v1-0_0"
 * @example roomName("0_0", "t7") // "online-v1-t7-0_0"
 */
export const roomName = (region, tag = "") => `online-v${PROTOCOL}-${tag ? `${tag}-` : ""}${region}`;

/**
 * Pure function. A player name as typed, cleaned: control characters removed, spaces collapsed. A name has no length limit: it travels as a JSON string (Trystero splits big messages into chunks) and the name tag squeezes any text to the width of its texture.
 *
 * @example cleanName("  Pip   the  Brave  ") // "Pip the Brave"
 * @example cleanName("a".repeat(40)).length // 40
 * @example cleanName("   ") // ""
 */
export const cleanName = text => String(text).replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();

/**
 * Pure function. A name that no one in `taken` has (compared without case): a number is added when needed.
 *
 * @param {string} name
 * @param {Iterable<string>} taken
 * @returns {string}
 *
 * @example uniqueName("Pip", ["Moss"]) // "Pip"
 * @example uniqueName("Pip", ["pip", "Pip 2"]) // "Pip 3"
 */
export function uniqueName(name, taken) {
  const lower = new Set([...taken].map(n => n.toLowerCase()));
  if (!lower.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) {
    const candidate = `${name} ${n}`;
    if (!lower.has(candidate.toLowerCase())) return candidate;
  }
}

/** Pure function. A starting name for a new player. @example defaultName(() => 0.5) // "Penguin 50" */
export const defaultName = (random = Math.random) => `Penguin ${Math.floor(random() * 100)}`;

/* ---------------- poses ---------------- */

/** Bit flags of a pose. */
export const FLAG = {sneak: 1, sprint: 2, swim: 4, fly: 8, ground: 16, swing: 32, dead: 64, glide: 128, eat: 256, spectator: 512, boat: 1024, hang: 2048, cart: 4096, seated: 8192};  // seated: sitting (a sled, a helm seat of a balloon, airship or plane, furniture); cart: riding a rail cart or coaster car (the frame goes with the pose); spectator: other players do not draw this one (spectator.js)

/** Numbers of a cart rider's frame in a pose: the direction of travel and the up direction, 3 each. What a pose that is not in a cart decodes to for it. */
const CART_FRAME_NUMBERS = 6, CART_NONE = [0, 0, -1, 0, 1, 0];

/** Decimals kept for positions in a message (1/100 block is far below what is visible). */
const POSITION_DECIMALS = 100;
/** Decimals kept for angles (1/1000 radian). */
const ANGLE_DECIMALS = 1000;

/**
 * Pure function. A pose as a short array for a message.
 *
 * @param {{x: number, y: number, z: number, yaw: number, pitch: number, flags: number, item: number, boatYaw?: number, cart?: number[]}} p - feet position, radians, FLAG bits, held item id (0 for none), heading of the boat the player rows (only with FLAG.boat), the frame of the cart the player rides ([tx, ty, tz, ux, uy, uz]: unit direction of travel and up, only with FLAG.cart)
 * @returns {number[]} [x, y, z, yaw, pitch, flags, item], plus boatYaw as an 8th value for a rower, or the six cart frame numbers for a cart rider
 *
 * @example encodePose({x: 1.234, y: 70, z: -3.5, yaw: 1.5708, pitch: 0, flags: 16, item: 12}) // [1.23, 70, -3.5, 1.571, 0, 16, 12]
 * @example encodePose({x: 1, y: 70, z: 2, yaw: 0, pitch: 0, flags: FLAG.boat, item: 0, boatYaw: 1.5}) // [1, 70, 2, 0, 0, 1024, 0, 1.5]
 * @example encodePose({x: 1, y: 70, z: 2, yaw: 0, pitch: 0, flags: FLAG.cart, item: 0, cart: [0, 0, -1, 0, 1, 0]}) // [1, 70, 2, 0, 0, 4096, 0, 0, 0, -1, 0, 1, 0]
 */
export const encodePose = p => [
  Math.round(p.x * POSITION_DECIMALS) / POSITION_DECIMALS, Math.round(p.y * POSITION_DECIMALS) / POSITION_DECIMALS, Math.round(p.z * POSITION_DECIMALS) / POSITION_DECIMALS,
  Math.round(p.yaw * ANGLE_DECIMALS) / ANGLE_DECIMALS, Math.round(p.pitch * ANGLE_DECIMALS) / ANGLE_DECIMALS, p.flags, p.item,
  ...(p.boatYaw === undefined ? [] : [Math.round(p.boatYaw * ANGLE_DECIMALS) / ANGLE_DECIMALS]),
  ...(p.cart ?? []).map(c => Math.round(c * ANGLE_DECIMALS) / ANGLE_DECIMALS),
];

/**
 * Pure function. Inverse of encodePose. Throws on anything that is not a pose, so a bad message fails loudly.
 *
 * @example decodePose([1.23, 70, -3.5, 1.571, 0, 16, 12]).item // 12
 * @example decodePose([1, 70, 2, 0, 0, 1024, 0, 1.5]).boatYaw // 1.5
 * @example decodePose([1, 70, 2, 0, 0, 4096, 0, 0, 0, -1, 0, 1, 0]).cart // [0, 0, -1, 0, 1, 0]
 */
export function decodePose(a) {
  if (!Array.isArray(a) || ![7, 8, 7 + CART_FRAME_NUMBERS].includes(a.length) || a.some(v => typeof v !== "number" || !Number.isFinite(v))) throw new Error(`bad pose message: ${JSON.stringify(a)}`);
  const [x, y, z, yaw, pitch, flags, item, boatYaw = 0] = a, cart = a.length === 7 + CART_FRAME_NUMBERS ? a.slice(7) : CART_NONE;
  return {x, y, z, yaw, pitch, flags, item, boatYaw: a.length === 8 ? boatYaw : 0, cart};
}

/**
 * Pure function. Whether a flag is set.
 * @example hasFlag(FLAG.ground | FLAG.sneak, FLAG.sneak) // true
 */
export const hasFlag = (flags, flag) => (flags & flag) !== 0;

/* ---------------- edits ---------------- */

/** Most cells in one batch of columns, so one message stays a few hundred kilobytes before compression. */
export const BATCH_CELLS = 40000;

/**
 * Pure function. Splits columns ([[columnKey, [index, id, index, id ...]] ...]) into batches of at most
 * `maxCells` cells. A column larger than the limit is split as well.
 *
 * @param {Array<[number, number[]]>} columns
 * @param {number} [maxCells]
 * @param {number} [stride] - numbers per cell in a column list (2 for [index, id], 4 for the log's [index, id, clock, author])
 * @returns {Array<Array<[number, number[]]>>}
 *
 * @example batchEdits([[1, [0, 5, 1, 5]], [2, [0, 6]], [3, [0, 7]]], 3) // [[[1, [0, 5, 1, 5]], [2, [0, 6]]], [[3, [0, 7]]]]
 * @example batchEdits([[1, [0, 5, 1, 5, 2, 5]]], 2) // [[[1, [0, 5, 1, 5]]], [[1, [2, 5]]]]
 * @example batchEdits([], 3) // []
 */
export function batchEdits(columns, maxCells = BATCH_CELLS, stride = 2) {
  const batches = [];
  let batch = [], used = 0;
  const flush = () => { if (batch.length) batches.push(batch); batch = []; used = 0; };
  for (const [key, flat] of columns) {
    for (let at = 0; at < flat.length; ) {
      const room = maxCells - used;
      if (room <= 0) { flush(); continue; }
      const take = Math.min(room, (flat.length - at) / stride);
      batch.push([key, flat.slice(at, at + take * stride)]);
      used += take; at += take * stride;
    }
  }
  flush();
  return batches;
}

/**
 * Pure function. A world position as its column key and cell index (same as World.setBlock records).
 *
 * @param {number} x @param {number} y @param {number} z - integer block coordinates
 * @returns {{key: number, index: number}}
 *
 * @example cellOf(17, 3, -1) // {key: 65535, index: 1009}
 */
export function cellOf(x, y, z) {
  const cx = x >> 4, cz = z >> 4;
  return {key: cx * 65536 + cz, index: (y * 16 + (z & 15)) * 16 + (x & 15)};
}

/**
 * Pure function. The block position of a column key and cell index (inverse of cellOf).
 *
 * @example positionOf(65535, 1009) // {x: 17, y: 3, z: -1}
 */
export function positionOf(key, index) {
  const cz = ((((key + 32768) % 65536) + 65536) % 65536) - 32768, cx = (key - cz) / 65536;
  return {x: cx * 16 + (index & 15), y: index >> 8, z: cz * 16 + ((index >> 4) & 15)};
}

/* ---------------- interpolation ---------------- */

/**
 * Pure function. An angle blended along the short way round.
 *
 * @example lerpAngle(0, 1, 0.5) // 0.5
 * @example lerpAngle(3, -3, 0.5) // about 3.14 (through pi, not through 0)
 */
export function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/** Seconds a remote thing is drawn behind the newest snapshot, so there is nearly always one on each side of the drawn moment. */
export const INTERP_DELAY = 0.15;
/** Samples a track keeps. */
const TRACK_KEEP = 8;
/** Blocks between two snapshots of one thing above which it is taken to have teleported (a portal, a warp). Above any speed of a fall or a glide over one snapshot interval (a fall tops out near 6.5 blocks per pose message). */
const TELEPORT_JUMP = 10;

/**
 * Snapshots of one remote thing (a player, a creature), played back a little late so movement is smooth between updates.
 * A value is an array of numbers; the indexes in `angles` are turned the short way round.
 */
export class Track {
  /**
   * @param {number[]} [angles] - indexes of values that are angles
   */
  constructor(angles = []) { this.angles = angles; this.samples = []; }

  /**
   * Command. Adds a snapshot taken at `time` (seconds, any steady clock). Out-of-order samples are dropped.
   *
   * @param {number} time
   * @param {number[]} values
   */
  push(time, values) {
    const last = this.samples[this.samples.length - 1];
    if (last && time <= last.time) return;
    this.samples.push({time, values});
    if (this.samples.length > TRACK_KEEP) this.samples.shift();
  }

  /**
   * Command. Like `push`, but a snapshot whose position (the first three values) is more than `limit` blocks from the last one is a teleport (a portal, a warp):
   * the older snapshots go, so the picture jumps there at once instead of sliding across the world between the two places.
   *
   * @param {number} time
   * @param {number[]} values - [x, y, z, ...]
   * @param {number} [limit] - TELEPORT_JUMP
   */
  pushOrJump(time, values, limit = TELEPORT_JUMP) {
    const last = this.samples[this.samples.length - 1]?.values;
    if (last && Math.hypot(values[0] - last[0], values[1] - last[1], values[2] - last[2]) > limit) this.samples.length = 0;
    this.push(time, values);
  }

  /**
   * Query. The values at `time`: blended between the two snapshots around it, held at the oldest or newest one outside them.
   *
   * @param {number} time
   * @returns {number[]|null} null before any snapshot
   *
   * @example (() => { const t = new Track(); t.push(0, [0]); t.push(1, [10]); return t.at(0.5); })() // [5]
   * @example (() => { const t = new Track(); t.push(0, [0]); t.push(1, [10]); return t.at(5); })() // [10]
   */
  at(time) {
    const s = this.samples;
    if (!s.length) return null;
    if (time <= s[0].time) return s[0].values;
    const last = s[s.length - 1];
    if (time >= last.time) return last.values;
    let i = 1;
    while (s[i].time < time) i++;
    const a = s[i - 1], b = s[i], k = (time - a.time) / (b.time - a.time);
    return a.values.map((v, n) => this.angles.includes(n) ? lerpAngle(v, b.values[n], k) : v + (b.values[n] - v) * k);
  }
}

/* ---------------- time ---------------- */

/**
 * Pure function. The time of day (0..1) from the wall clock: online everyone's day is the same day, with no message needed.
 *
 * @param {number} nowMs - Date.now()
 * @param {number} daySeconds - length of one day in seconds
 * @returns {number}
 *
 * @example clockTimeOfDay(0, 720) // 0
 * @example clockTimeOfDay(180000, 720) // 0.25
 * @example clockTimeOfDay(720000 * 3 + 360000, 720) // 0.5
 */
export const clockTimeOfDay = (nowMs, daySeconds) => ((nowMs / 1000) / daySeconds) % 1;

/* ---------------- status text ---------------- */

/**
 * Pure function. The plain sentence for a connection phase, for the status line.
 *
 * @param {{phase: string, relays?: number, peers?: number}} s
 * @returns {string}
 *
 * @example connectionText({phase: "connecting"}) // "Connecting to the public relays"
 * @example connectionText({phase: "joining"}) // "Looking for the host. The host has to be online with the world open."
 * @example connectionText({phase: "live", relays: 4, peers: 0}) // "Online. Nobody else is here yet (looking through 4 relays)"
 * @example connectionText({phase: "live", relays: 4, peers: 2}) // "Online with 2 other players"
 */
export function connectionText(s) {
  switch (s.phase) {
    case "idle": return "Not online";
    case "opening": return "Opening your copy of the online world";
    case "connecting": return "Connecting to the public relays";
    case "joining": return "Looking for the host. The host has to be online with the world open.";
    case "live":
      if (!s.peers) return `Online. Nobody else is here yet (looking through ${s.relays ?? 0} relay${s.relays === 1 ? "" : "s"})`;
      return `Online with ${s.peers} other player${s.peers === 1 ? "" : "s"}`;
    case "error": return "Not online";
    default: throw new Error(`unknown connection phase ${s.phase}`);
  }
}

/**
 * Pure function. How long ago, in the shortest plain words.
 *
 * @param {number} seconds
 * @example agoText(4) // "just now"
 * @example agoText(95) // "1 min ago"
 * @example agoText(7300) // "2 h ago"
 */
export function agoText(seconds) {
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${Math.floor(seconds)} s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  return `${Math.floor(seconds / 3600)} h ago`;
}

/**
 * Pure function. The honest line about how the world is shared: alone, syncing, or synced with N players.
 *
 * @param {{peers: number, synced: number, lastSync: number|null, now: number}} s - times in milliseconds
 * @example syncText({peers: 0, synced: 0, lastSync: null, now: 0}) // "Nobody else is online. You play on your newest copy, and your changes spread when someone connects."
 * @example syncText({peers: 2, synced: 0, lastSync: null, now: 0}) // "Syncing with 2 players ..."
 * @example syncText({peers: 2, synced: 2, lastSync: 0, now: 95000}) // "Synced with 2 players, last sync 1 min ago"
 */
export function syncText({peers, synced, lastSync, now}) {
  if (!peers) return "Nobody else is online. You play on your newest copy, and your changes spread when someone connects.";
  const noun = n => `${n} player${n === 1 ? "" : "s"}`;
  if (!synced) return `Syncing with ${noun(peers)} ...`;
  return `Synced with ${noun(synced)}, last sync ${agoText((now - lastSync) / 1000)}`;
}
