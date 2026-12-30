/**
 * Felling: what a tree is when it is cut, and how it comes down. Pure rules, no three.js and no world object: they read blocks through a `get(x, y, z) -> id` function (id -1 = not loaded),
 * so the player, a villager and the tests all use the same code (the run-time part is nature/fellrun.js).
 *
 * THE RULE: a tree is whatever loses its hold on the ground when a log is cut. After the cut, every log that is still joined (face, edge or corner) to the cut cell and has no
 * ground under any log of its piece is the severed tree; the leaves that belong to those logs come with it. Cut the trunk low and the whole tree comes down; cut a branch and only the branch does.
 * A stump stays below a cut that is above the lowest log. A piece that still stands on the ground somewhere (a fat trunk with logs left in the cut row, a log wall) does not fall.
 *
 * Glossary: severed = cut off from the ground; hinge = the line on the bottom edge of the cut cell, on the side the tree falls to, the tree turns about; dir = [dx, dz] the way it falls
 * (a cardinal direction, away from the one who cut); holder = a block somebody built (planks, doors, furniture) that a log of the tree touches.
 * Every number here is invented and not approved by owner.
 */

/** Leaves count as a tree's own up to this many leaf-to-leaf steps from its nearest log (Minecraft decays leaves beyond 6). Not approved by owner. */
export const LEAF_REACH = 6;
/** A tree needs at least this many leaves: a bare set of logs is a building, not a tree (FallingTree's "minimum leaves" rule, there to protect log houses). Not approved by owner. */
export const MIN_LEAVES = 1;
/**
 * Most logs (and, separately, leaves) one cut may examine. Technical, not a game limit: the cut is worked out inside ONE frame, and without a bound a cut in a huge log structure (a log
 * wall a hundred blocks long, a player's log fortress) would freeze the game while it is walked. Measured (tests: agents/.scratchpad/fell1/time_big.mjs, node, map lookups): a generated tree
 * (at most about 160 logs, 400 leaves) takes 5 to 20 ms; 3000 logs about 85 ms; 6000 logs about 170 ms, a stall of ten frames. Past the bound the cut is left as an ordinary block break and
 * the caller is told `why: "too big"`.
 */
export const MAX_BLOCKS = 6000;
/** Seconds a tree takes to tip over, per square root of its height in blocks (a pendulum's time grows with the square root of its length). Not approved by owner. */
export const TIP_SECONDS_PER_ROOT_BLOCK = 1;
/** The tip's angle is the share of its time raised to this power: slow at first, quick at the end (as the Frontier woodcutter's tree, workfx.js). Not approved by owner. */
export const TIP_EASE = 2.4;
/** The cut log's height in blocks, and the seconds the severed tree takes to drop onto the stump before it tips (it hangs one block above it the moment the log is gone). Not approved by owner. */
export const SETTLE_BLOCKS = 1, SETTLE_SECONDS = 0.25;
/** A quarter turn: the angle at which a trunk lies flat. */
export const QUARTER_TURN = Math.PI / 2;

/** The 26 cells around a cell. */
const AROUND = [];
for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if (dx || dy || dz) AROUND.push([dx, dy, dz]);
/** The 6 cells that share a face with a cell. */
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const keyOf = (x, y, z) => `${x},${y},${z}`;

/**
 * Pure function. Whether a block definition is a standing log of a tree (its key ends in _log; a lying log is not one).
 *
 * @param {{key: string}} def
 * @returns {boolean}
 * @example isLogDef({key: "oak_log"}) // true
 * @example isLogDef({key: "fallen_oak_x"}) // false
 * @example isLogDef({key: "oak_planks"}) // false
 */
export const isLogDef = def => /_log$/.test(def.key);

/**
 * Pure function. The rules of a block registry: which ids are logs, leaves, ground and holders.
 *
 * @param {Array<object>} blocks - the registry (blocks.js)
 * @returns {{isLog: (id: number) => boolean, isLeaf: (id: number) => boolean, isGround: (id: number) => boolean, isHolder: (id: number) => boolean}}
 * @example rulesOf(blocks).isLog(ID.oak_log) // true (a standing log: its key ends in _log)
 * @example rulesOf(blocks).isLog(ID.fallen_oak_x) // false (a lying log is not a tree)
 * @example rulesOf(blocks).isHolder(ID.oak_planks) // true
 */
export function rulesOf(blocks) {
  const isLog = id => id > 0 && isLogDef(blocks[id]);
  const isLeaf = id => id > 0 && !!blocks[id].leaf;
  const isHolder = id => id > 0 && (blocks[id].cat === "build" || blocks[id].cat === "function" || /_planks$/.test(blocks[id].key));
  const isGround = id => id > 0 && blocks[id].solid !== false && !blocks[id].liquid && !isLog(id) && !isLeaf(id);
  return {isLog, isLeaf, isGround, isHolder};
}

/**
 * Query. The logs of one piece: every standing log joined to `start` (26 neighbours), and whether the piece has ground under any log (or reaches a cell that is not loaded: unknown counts
 * as held). Stops at MAX_BLOCKS.
 *
 * @param {(x: number, y: number, z: number) => number} get
 * @param {number[]} start - [x, y, z] of a log
 * @param {object} rules - from rulesOf
 * @param {Set<string>} seen - cells already taken by earlier pieces (this call adds the piece's)
 * @returns {{logs: number[][], rooted: boolean, tooBig: boolean}} logs as [x, y, z]
 */
export function pieceOf(get, start, rules, seen) {
  const logs = [start], queue = [start];
  let rooted = false;
  seen.add(keyOf(...start));
  while (queue.length) {
    const [x, y, z] = queue.pop();
    const below = get(x, y - 1, z);
    if (below < 0 || rules.isGround(below)) rooted = true;
    for (const [dx, dy, dz] of AROUND) {
      const nx = x + dx, ny = y + dy, nz = z + dz, k = keyOf(nx, ny, nz);
      if (seen.has(k)) continue;
      const id = get(nx, ny, nz);
      if (id < 0) { rooted = true; continue; }
      if (!rules.isLog(id)) continue;
      seen.add(k); logs.push([nx, ny, nz]); queue.push([nx, ny, nz]);
      if (logs.length > MAX_BLOCKS) return {logs, rooted, tooBig: true};
    }
  }
  return {logs, rooted, tooBig: false};
}

/**
 * Query. The leaves that fall with a set of severed logs: leaf cells within LEAF_REACH leaf-to-leaf steps of a severed log, unless a log that stays is as near or nearer (a branch's leaves
 * come down with the branch, the trunk's stay with the trunk, and the crown of a tree beside it keeps its own).
 *
 * @param {(x: number, y: number, z: number) => number} get
 * @param {number[][]} falling - severed logs [x, y, z]
 * @param {Set<string>} fallingKeys - their cell keys
 * @param {object} rules
 * @returns {{leaves: number[][], tooBig: boolean}} leaves as [x, y, z]
 */
function leavesOf(get, falling, fallingKeys, rules) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of falling) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - LEAF_REACH); hi[a] = Math.max(hi[a], p[a] + LEAF_REACH); }
  const staying = [];
  for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
    if (rules.isLog(get(x, y, z)) && !fallingKeys.has(keyOf(x, y, z))) staying.push([x, y, z]);
  }
  const owner = new Map(), queue = [];
  for (const p of staying) { owner.set(keyOf(...p), false); queue.push([...p, 0, false]); } // staying logs first: they win a tie
  for (const p of falling) { owner.set(keyOf(...p), true); queue.push([...p, 0, true]); }
  const leaves = [];
  for (let head = 0; head < queue.length; head++) {
    const [x, y, z, dist, falls] = queue[head];
    if (dist >= LEAF_REACH) continue;
    for (const [dx, dy, dz] of FACES) {
      const nx = x + dx, ny = y + dy, nz = z + dz, k = keyOf(nx, ny, nz);
      if (owner.has(k) || !rules.isLeaf(get(nx, ny, nz))) continue;
      owner.set(k, falls); queue.push([nx, ny, nz, dist + 1, falls]);
      if (falls) leaves.push([nx, ny, nz]);
      if (leaves.length > MAX_BLOCKS) return {leaves, tooBig: true};
    }
  }
  return {leaves, tooBig: false};
}

/**
 * Query. The tree that a cut severs. Call it after the cut log is gone (the cell reads as air). Returns the severed logs and leaves, or null with the reason nothing comes down.
 *
 * @param {(x: number, y: number, z: number) => number} get - block id at a cell, -1 when not loaded
 * @param {number[]} cut - [x, y, z] of the cell that was cut
 * @param {object} rules - from rulesOf(blocks)
 * @returns {{logs: number[][], leaves: number[][]}|{why: string}} logs and leaves as [x, y, z]; or why not: "no logs", "held" (a log stands on the ground), "too big", "no leaves", "built" (touches a holder)
 * @example // a trunk of 3 logs on dirt with a leaf on top, cut at its foot: all 3 logs and the leaf come down
 * severedTree(get, [0, 1, 0], rules) // {logs: [[0, 2, 0], [0, 3, 0], [0, 4, 0]], leaves: [[0, 5, 0]]}
 * @example // the same tree cut in the middle: the stump (the first log) stays
 * severedTree(get, [0, 3, 0], rules) // {logs: [[0, 4, 0]], leaves: [[0, 5, 0]]}
 */
export function severedTree(get, cut, rules) {
  const seen = new Set([keyOf(...cut)]), logs = [];
  let any = false;
  for (const [dx, dy, dz] of AROUND) {
    const p = [cut[0] + dx, cut[1] + dy, cut[2] + dz];
    if (seen.has(keyOf(...p)) || !rules.isLog(get(...p))) continue;
    any = true;
    const piece = pieceOf(get, p, rules, seen);
    if (piece.tooBig) return {why: "too big"};
    if (!piece.rooted) logs.push(...piece.logs);
  }
  if (!any) return {why: "no logs"};
  if (!logs.length) return {why: "held"};
  for (const [x, y, z] of logs) for (const [dx, dy, dz] of FACES) if (rules.isHolder(get(x + dx, y + dy, z + dz))) return {why: "built"};
  const {leaves, tooBig} = leavesOf(get, logs, new Set(logs.map(p => keyOf(...p))), rules);
  if (tooBig) return {why: "too big"};
  if (leaves.length < MIN_LEAVES) return {why: "no leaves"};
  return {logs, leaves};
}

/**
 * Pure function. The way a tree falls: the cardinal direction away from where the cutter stands.
 *
 * @param {number[]} cut - [x, y, z] cell cut
 * @param {number[]} from - [x, z] where the cutter stands
 * @returns {number[]} [dx, dz], one of [1, 0], [-1, 0], [0, 1], [0, -1]
 * @example fallDir([10, 5, 10], [8.5, 10.5]) // [1, 0] (cut from the west: it falls east)
 * @example fallDir([10, 5, 10], [10.5, 14]) // [0, -1] (cut from the south side: it falls north)
 */
export function fallDir(cut, from) {
  const ax = cut[0] + 0.5 - from[0], az = cut[2] + 0.5 - from[1];
  return Math.abs(ax) >= Math.abs(az) ? [Math.sign(ax) || 1, 0] : [0, Math.sign(az)];
}

/**
 * Pure function. Where a point goes when the tree turns by `angle` about its hinge (a horizontal line across the fall direction).
 *
 * @param {number[]} p - [x, y, z] the point
 * @param {number[]} hinge - [x, y, z] a point of the hinge line
 * @param {number[]} dir - [dx, dz] the fall direction
 * @param {number} angle - radians from upright, 0 to a quarter turn
 * @returns {number[]} [x, y, z]; the tree has settled onto the stump by SETTLE_BLOCKS (the cut log's height) and rises that much again as it lies down, so it ends level with the cut cell
 * @example rotateAbout([0.5, 2.5, 0.5], [1, 1, 0.5], [1, 0], QUARTER_TURN).map(v => +v.toFixed(3)) // [2.5, 1.5, 0.5] (lies on its side, away from the hinge)
 * @example rotateAbout([3, 4, 5], [1, 1, 1], [0, 1], 0) // [3, 3, 5] (upright, settled one block onto the stump)
 */
export function rotateAbout(p, hinge, dir, angle) {
  const u = (p[0] - hinge[0]) * dir[0] + (p[2] - hinge[2]) * dir[1], y = p[1] - hinge[1], c = Math.cos(angle), s = Math.sin(angle);
  const along = u * c + y * s, up = y * c - u * s - SETTLE_BLOCKS * (1 - s), shift = along - u;
  return [p[0] + dir[0] * shift, hinge[1] + up, p[2] + dir[1] * shift];
}

/**
 * Pure function. How far above its settled place the tree still hangs `t` seconds after the cut: it drops the one block the cut log took, speeding up like a fall (0 from SETTLE_SECONDS on).
 *
 * @param {number} t - seconds since the cut
 * @returns {number} blocks, SETTLE_BLOCKS at t = 0 down to 0
 * @example settleLift(0) // 1
 * @example settleLift(SETTLE_SECONDS / 2) // 0.75
 * @example settleLift(SETTLE_SECONDS) // 0
 */
export const settleLift = t => SETTLE_BLOCKS * (1 - Math.min(1, Math.max(0, t / SETTLE_SECONDS)) ** 2);

/**
 * Pure function. The hinge of a cut: the bottom edge of the cut cell, on the side the tree falls to. (The trunk lies level with the cut cell, on the ground the stump stands on.)
 *
 * @param {number[]} cut - [x, y, z]
 * @param {number[]} dir - [dx, dz]
 * @returns {number[]} [x, y, z]
 * @example hingeOf([10, 5, 20], [1, 0]) // [11, 5, 20.5]
 */
export const hingeOf = (cut, dir) => [cut[0] + 0.5 + dir[0] * 0.5, cut[1], cut[2] + 0.5 + dir[1] * 0.5];

/**
 * Pure function. How far the tree gets in turning before a log meets something solid, in radians (a quarter turn when nothing is in the way). The turn is tried in steps small enough that
 * the farthest log moves under half a block between two tries (so no log can jump through a wall); the centre of each log is what is tested.
 *
 * @param {number[][]} logs - [x, y, z] cells of the severed logs
 * @param {number[]} hinge
 * @param {number[]} dir
 * @param {(x: number, y: number, z: number) => boolean} blocked - whether a cell stops a log (solid and not a leaf)
 * @returns {{angle: number, hit: boolean}}
 * @example // a trunk of 3 logs, free ground: it lies flat
 * tipLimit([[0, 1, 0], [0, 2, 0], [0, 3, 0]], [1, 1, 0.5], [1, 0], () => false) // {angle: 1.5707963267948966, hit: false}
 */
export function tipLimit(logs, hinge, dir, blocked) {
  const centres = logs.map(([x, y, z]) => [x + 0.5, y + 0.5, z + 0.5]);
  const reach = Math.max(1, ...centres.map(p => Math.hypot(p[0] - hinge[0], p[1] - hinge[1], p[2] - hinge[2])));
  const step = 0.5 / reach, steps = Math.ceil(QUARTER_TURN / step);
  for (let i = 1; i <= steps; i++) {
    const angle = Math.min(QUARTER_TURN, i * step);
    for (const p of centres) {
      const q = rotateAbout(p, hinge, dir, angle);
      if (blocked(Math.floor(q[0]), Math.floor(q[1]), Math.floor(q[2]))) return {angle: (i - 1) * step, hit: true};
    }
  }
  return {angle: QUARTER_TURN, hit: false};
}

/**
 * Pure function. Seconds from the cut to the landing: the settle onto the stump (SETTLE_SECONDS), then the tip, which to a lying trunk lasts TIP_SECONDS_PER_ROOT_BLOCK * sqrt(height); a stopped tree stops at the time its angle is reached.
 *
 * @param {number} height - blocks from the hinge to the highest log
 * @param {number} angle - radians the tree turns in the end (0..QUARTER_TURN)
 * @returns {number} seconds
 * @example tipSeconds(9, QUARTER_TURN) // 3.25 (0.25 settle and 3 tipping)
 * @example tipSeconds(9, QUARTER_TURN / 2) < 3.25 // true (stopped half way: it takes less)
 */
export const tipSeconds = (height, angle) => SETTLE_SECONDS + TIP_SECONDS_PER_ROOT_BLOCK * Math.sqrt(Math.max(height, 1)) * (angle / QUARTER_TURN) ** (1 / TIP_EASE);

/**
 * Pure function. The angle of the tip `t` seconds in (radians, 0 up to `limit`).
 *
 * @param {number} t - seconds since the cut
 * @param {number} height - blocks from the hinge to the highest log
 * @param {number} limit - the angle the tree stops at (tipLimit)
 * @returns {number}
 * @example tipAngle(0, 9, QUARTER_TURN) // 0 (settling first: upright for SETTLE_SECONDS)
 * @example tipAngle(3.25, 9, QUARTER_TURN) // 1.5707963267948966
 * @example tipAngle(1.5, 9, QUARTER_TURN) < QUARTER_TURN / 2 // true (slow at first)
 */
export const tipAngle = (t, height, limit) => Math.min(limit, QUARTER_TURN * Math.max(0, (t - SETTLE_SECONDS) / (TIP_SECONDS_PER_ROOT_BLOCK * Math.sqrt(Math.max(height, 1)))) ** TIP_EASE);

/**
 * Query. The nearest free cell at or above a cell, so an item never starts inside a solid block.
 *
 * @param {(x: number, y: number, z: number) => boolean} blocked
 * @param {number[]} cell - [x, y, z]
 * @returns {number[]} [x, y, z]
 * @example liftToFree((x, y) => y < 3, [4, 1, 4]) // [4, 3, 4]
 */
export function liftToFree(blocked, cell) {
  let [x, y, z] = cell;
  while (blocked(x, y, z)) y++;
  return [x, y, z];
}
