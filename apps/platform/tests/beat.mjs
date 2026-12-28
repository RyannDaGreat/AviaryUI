/* Proof that every demo level can be beaten, by a bot that plays the real engine (src/game/engine.js, headless).
   Usage (from apps/platform):
     node tests/beat.mjs            plan every demo level (one child process per level, in parallel), write tests/replays.json
     node tests/beat.mjs <levelId>  plan one level in this process and merge its replay into tests/replays.json
     node tests/beat.mjs --replay   replay tests/replays.json through the engine and check that every level is won
   Exit code is non-zero unless every level is won.
   How it plays: no teleporting or state edits, only tick(game, input). Each decision is one input held for a few steps.
   A beam search over copies of the game state looks ahead; the score is the walking distance (through free tiles) to the
   next objective (a key when a door blocks the way, else the goal). Plans that kill or hurt the player are dropped.
   Replay format: {levelId: {steps, inputs: [[mask, count], ...]}}, mask bits left=1 right=2 up=4 down=8 jump=16 run=32;
   jumpPressed and runPressed are the rising edges of the previous step's mask (the first step has no previous mask). */

import {spawn} from "node:child_process";
import {readFileSync, writeFileSync, existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {createGame, tick} from "../src/game/engine.js";
import {TILE, STEP_HZ, THEMES} from "../src/game/constants.js";
import {TILE_BY_CODE, solidity} from "../src/game/tiles.js";
import {entityRect} from "../src/game/entities.js";
import {levelProblems} from "../src/game/level.js";
import {DEMOS, CAMPAIGN} from "../src/demos/index.js";

const REPLAYS_FILE = fileURLToPath(new URL("./replays.json", import.meta.url));
const SELF = fileURLToPath(import.meta.url);

const BIT = {left: 1, right: 2, up: 4, down: 8, jump: 16, run: 32};
const STEPS_PER_DECISION = 6;  // one macro-action holds one input this long (0.1 s)
const TIERS = [{width: 60, depth: 14}, {width: 200, depth: 22}, {width: 600, depth: 34}];  // beam width and look-ahead, widened when stuck
const EXECUTE_FRACTION = 0.5;  // of a plan's decisions are played before planning again
const SETTLE_STEPS = 100;  // a plan must survive this long after its last decision (falling, sliding) to count
const SETTLE_CANDIDATES = 24;  // best beam states that get the settle test
const STUCK_REPLANS = 8;  // replans without progress before the beam is widened
const PROGRESS_PX = 4;  // distance gained that counts as progress
const UNLIMITED_STEPS = 20000;  // step limit when a level has no time limit
const SUPPORT_REACH_X = 4;  // columns a running jump covers on each side of a standing place (a jump spans about 8 tiles)
const SUPPORT_REACH_Y = 5;  // rows a running jump rises above a standing place
const SPRING_REACH_X = 3;  // columns a spring launch can drift sideways
const SPRING_REACH_Y = 9;  // rows a normal spring lifts (about 8.5 with jump held)
const SUPER_SPRING_REACH_Y = 14;  // rows a super spring lifts
const LOOSE_PENALTY = 400;  // px added when a state is outside the supported cells (e.g. high in the air)
const EXTRA_VIEWS = [{w: 400, h: 225}, {w: 533, h: 300}];  // camera sizes (px) the replays must also win at
const OBJECTIVE_BONUS = 1e6;  // score credit per key collected or door opened
const FAR = 1e9;  // distance of a cell that cannot reach the objective
const DIAGONAL = Math.SQRT2;
const PROGRESS_EVERY = 10;
const BUCKET_PX = 8;  // beam states are spread over spots this wide (px)
const BUCKET_CAP = 3;  // beam states kept per spot
const MAX_CHILD_FAILS = 4;  // dead-end children a state may have before it counts as a dead end itself
const BACKTRACK_LIMIT = 300;  // dead ends tolerated per level
const SNAPSHOT_EVERY = 20;  // steps between the states the gem search may start from
const GEM_TRIES = 5;  // start states tried per gem
const GEM_TRY_SPACING = 60;  // steps between those start states, so they are different places
const GEM_STEPS = 900;  // steps a gem search may play (15 s)
const GEM_BACKTRACKS = 40;  // dead ends a gem search tolerates  // replans between progress lines
const MOVES = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];  // (dx, dy) tile steps, diagonals last

/* ---------- inputs ---------- */

/**
 * Pure function. The engine input for a key mask, given the previous step's mask (for the press edges).
 *
 * @example inputOf(BIT.right | BIT.jump, 0).jumpPressed // true
 * @example inputOf(BIT.right | BIT.jump, BIT.jump).jumpPressed // false
 */
function inputOf(mask, prev) {
  const jump = Boolean(mask & BIT.jump), run = Boolean(mask & BIT.run);
  return {left: Boolean(mask & BIT.left), right: Boolean(mask & BIT.right), up: Boolean(mask & BIT.up), down: Boolean(mask & BIT.down),
    jump, jumpPressed: jump && !(prev & BIT.jump), run, runPressed: run && !(prev & BIT.run)};
}

/** The macro-actions: standing (with or without jump), and left or right, each with and without run and jump. */
const ACTIONS = [0, BIT.jump, ...[BIT.left, BIT.right].flatMap(dir => [dir, dir | BIT.jump, dir | BIT.run, dir | BIT.run | BIT.jump])];

/**
 * Pure function. Run-length encoding of a list.
 *
 * @example runLength([1, 1, 2, 2, 2, 1]) // [[1, 2], [2, 3], [1, 1]]
 */
function runLength(list) {
  const out = [];
  for (const value of list) {
    if (out.length && out[out.length - 1][0] === value) out[out.length - 1][1] += 1; else out.push([value, 1]);
  }
  return out;
}

/**
 * Pure function. The inverse of runLength.
 *
 * @example runLengthDecode([[1, 2], [2, 3]]) // [1, 1, 2, 2, 2]
 */
function runLengthDecode(pairs) {
  return pairs.flatMap(([value, count]) => Array(count).fill(value));
}

/* ---------- game copies ---------- */

/**
 * Query (reads game). A copy of a game state that can be stepped without touching the original. The level and view are
 * shared (never changed by the engine); particles and events are dropped (they never feed back into the simulation).
 */
function cloneGame(game) {
  const platforms = game.platforms.map(plat => ({...plat}));
  const platform = game.player.platform ? platforms[game.platforms.indexOf(game.player.platform)] : null;
  return {
    ...game, tiles: game.tiles.slice(), block: game.block.slice(),
    crumbles: new Map([...game.crumbles].map(([i, c]) => [i, {...c}])), bumps: game.bumps.map(b => ({...b})),
    actors: game.actors.map(a => ({...a})), platforms, particles: [], events: [], keys: game.keys.slice(),
    stats: {...game.stats}, camera: {...game.camera}, player: {...game.player, platform}, sign: null, signSeen: null,
  };
}

/**
 * Command (mutates game). Holds one mask for up to `steps` steps; stops after the step that wins or kills.
 *
 * @returns {number} steps run
 */
function runMacro(game, mask, prevMask, steps) {
  for (let n = 0; n < steps; n++) {
    tick(game, inputOf(mask, n === 0 ? prevMask : mask));
    game.events.length = 0; game.particles.length = 0;
    if (game.status !== "playing") return n + 1;
  }
  return steps;
}

/* ---------- distance fields ---------- */

/** The tile column and row a point (px) is in. */
const cellOf = (x, y) => [Math.floor(x / TILE), Math.floor(y / TILE)];

/**
 * Pure function. A binary min-heap of [priority, value] pairs: push(priority, value), pop() -> [priority, value].
 *
 * @example (() => { const h = makeHeap(); h.push(2, "b"); h.push(1, "a"); return h.pop()[1]; })() // "a"
 */
function makeHeap() {
  const items = [];
  return {
    get size() { return items.length; },
    push(priority, value) {
      items.push([priority, value]);
      let i = items.length - 1;
      while (i > 0 && items[(i - 1) >> 1][0] > items[i][0]) { [items[i], items[(i - 1) >> 1]] = [items[(i - 1) >> 1], items[i]]; i = (i - 1) >> 1; }
    },
    pop() {
      const top = items[0], last = items.pop();
      if (items.length) {
        items[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < items.length && items[l][0] < items[m][0]) m = l;
          if (r < items.length && items[r][0] < items[m][0]) m = r;
          if (m === i) break;
          [items[i], items[m]] = [items[m], items[i]]; i = m;
        }
      }
      return top;
    },
  };
}

/**
 * Pure function. Shortest walking distances (in tiles, 8 neighbours, no corner cutting) from a set of source cells to every free cell.
 *
 * @param {Uint8Array} free - 1 where the player may be, w*h
 * @param {number[]} sources - cell indices
 * @returns {Float64Array} distance per cell, FAR where unreachable
 *
 * @example distances(Uint8Array.of(1, 1, 0, 1), 2, 2, [0])[1] // 1
 */
function distances(free, w, h, sources) {
  const dist = new Float64Array(w * h).fill(FAR);
  const heap = makeHeap();
  for (const s of sources) { dist[s] = 0; heap.push(0, s); }
  while (heap.size) {
    const [d, i] = heap.pop();
    if (d > dist[i]) continue;
    const x = i % w, y = (i - x) / w;
    for (const [dx, dy] of MOVES) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || !free[ny * w + nx]) continue;
      if (dx && dy && !(free[y * w + nx] && free[ny * w + x])) continue;
      const nd = d + (dx && dy ? DIAGONAL : 1);
      if (nd < dist[ny * w + nx]) { dist[ny * w + nx] = nd; heap.push(nd, ny * w + nx); }
    }
  }
  return dist;
}

/** Static facts about a level the planner needs: door cells and colours, goal cells, cannon cells. */
function levelFacts(level) {
  const cells = e => { const r = entityRect(e); return Array.from({length: r.w * r.h}, (_, n) => (r.y + Math.floor(n / r.w)) * level.width + r.x + (n % r.w)); };
  const of = type => level.entities.filter(e => e.type === type);
  return {doors: of("door").map(e => ({color: e.color, cells: cells(e)})), goal: of("goal").flatMap(cells), cannons: of("cannon").flatMap(cells), support: supportCells(level)};
}

/**
 * Pure function. The cells a jumping player can plausibly be in: within SUPPORT_REACH_X columns and SUPPORT_REACH_Y rows
 * above some standing place (ground, a one-way ledge, a moving platform's path), or above a spring (springs lift higher).
 * A route through the air over a gap wider than a running jump has no supported cells, so the distance field does not
 * lead the player into dead-end routes (a high road that needs a power-up).
 *
 * @returns {Uint8Array} 1 for supported cells, w*h
 */
function supportCells(level) {
  const {width: w, height: h} = level;
  const tile = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? "#" : level.layers.main[y * w + x];
  const isFree = (x, y) => solidity(tile(x, y)) !== "solid" && !TILE_BY_CODE[tile(x, y)]?.hazard;
  const supported = new Uint8Array(w * h);
  const mark = (x, y, reachX, reachY) => {
    for (let dx = -reachX; dx <= reachX; dx++) for (let dy = 0; dy <= reachY; dy++) {
      const cx = x + dx, cy = y - dy;
      if (cx >= 0 && cy >= 0 && cx < w && cy < h && isFree(cx, cy)) supported[cy * w + cx] = 1;
    }
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (isFree(x, y) && solidity(tile(x, y + 1)) !== "none" && y + 1 < h) mark(x, y, SUPPORT_REACH_X, SUPPORT_REACH_Y);
  }
  for (const e of level.entities) {
    if (e.type === "spring") mark(e.x, e.y, SPRING_REACH_X, e.power === "super" ? SUPER_SPRING_REACH_Y : SPRING_REACH_Y);
    if (e.type !== "platform") continue;
    const columns = e.width + (e.axis === "x" ? e.range : 0), rows = e.axis === "y" ? e.range : 0;
    for (let dx = 0; dx < columns; dx++) for (let dy = 0; dy <= rows; dy++) mark(e.x + dx, e.y - dy, 0, SUPPORT_REACH_Y);
  }
  return supported;
}

/**
 * Query (reads game). Which cells the player could stand in now: no solid or hazard tile, doors only when their key is held or opened.
 *
 * @returns {Uint8Array}
 */
function freeCells(game, facts) {
  const free = new Uint8Array(game.w * game.h);
  for (let i = 0; i < free.length; i++) {
    const code = game.tiles[i];
    free[i] = solidity(code) !== "solid" && !TILE_BY_CODE[code]?.hazard ? 1 : 0;
  }
  for (const i of facts.cannons) free[i] = 0;
  for (const door of facts.doors) {
    const passable = game.block[door.cells[0]] === 0 || game.keys.includes(door.color);
    for (const i of door.cells) free[i] = passable ? 1 : 0;
  }
  return free;
}

/**
 * Query (reads game). The distance fields to the current objective: the target cells (the goal) if the player can reach
 * them now, else the nearest key the player can reach. `strict` only walks through supported cells (null when the
 * player's cell cannot reach the target that way), `loose` walks through every free cell. Throws when neither can reach
 * anything (a sealed level).
 *
 * @returns {{strict: Float64Array|null, loose: Float64Array}}
 */
function objectiveField(game, facts, targets) {
  const free = freeCells(game, facts);
  const strictFree = free.map((v, i) => v && facts.support[i]);
  const [px, py] = cellOf(game.player.x, game.player.y - game.player.h / 2);
  const at = py * game.w + px;
  const keys = game.actors.filter(a => a.kind === "key" && a.alive).map(a => cellOf(a.x, a.y - 1)).map(([x, y]) => y * game.w + x);
  const fieldTo = (mask, sources) => distances(mask, game.w, game.h, sources);
  const reaches = (mask, sources) => { const d = fieldTo(mask, sources); return d[at] < FAR ? d : null; };
  const goalLoose = reaches(free, targets);
  if (goalLoose) return {strict: reaches(strictFree, targets), loose: goalLoose};
  const fromPlayer = fieldTo(free, [at]);
  const reachable = keys.filter(i => fromPlayer[i] < FAR).sort((a, b) => fromPlayer[a] - fromPlayer[b]);
  if (!reachable.length) throw new Error(`no objective is reachable from tile ${px},${py} (goal sealed, no key reachable)`);
  return {strict: reaches(strictFree, [reachable[0]]), loose: fieldTo(free, [reachable[0]])};
}

/**
 * Pure function. Walking distance in px from a body's centre to the objective: the best neighbouring cell's distance
 * plus the straight-line px to that cell's centre (smooth, so a pixel of progress counts).
 */
function distanceToGo(field, w, h, x, y) {
  const [cx, cy] = cellOf(x, y);
  let best = FAR;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nx = cx + dx, ny = cy + dy;
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
    const d = field[ny * w + nx];
    if (d >= FAR) continue;
    best = Math.min(best, d * TILE + Math.hypot(x - (nx + 0.5) * TILE, y - (ny + 0.5) * TILE));
  }
  return best;
}

/**
 * A planner for one objective in one level: scores states by walking distance to the target cells and says when the
 * objective is done. It caches distance fields per objective state (keys held, doors open).
 *
 * @param {object} level
 * @param {{targets?: number[], done?: (game: object) => boolean}} [objective] - default: reach the goal igloo
 */
function makePlanner(level, objective = {}) {
  const facts = levelFacts(level);
  const targets = objective.targets ?? facts.goal;
  const done = objective.done ?? (game => game.status === "won");
  const fields = new Map();
  const signature = game => game.keys.join() + "|" + facts.doors.map(d => game.block[d.cells[0]]).join("");
  const fieldFor = game => {
    const sig = signature(game);
    if (!fields.has(sig)) fields.set(sig, objectiveField(game, facts, targets));
    return fields.get(sig);
  };
  const distance = game => {
    const {strict, loose} = fieldFor(game), x = game.player.x, y = game.player.y - game.player.h / 2;
    const near = strict ? distanceToGo(strict, game.w, game.h, x, y) : FAR;
    return near < FAR ? near : distanceToGo(loose, game.w, game.h, x, y) + LOOSE_PENALTY;
  };
  /* Keys collected plus doors opened (opening spends a key, so a door counts twice). Each step is worth more than any
     distance, so picking up a key is never "worse" than the short walk to it. */
  const progress = game => game.keys.length + 2 * facts.doors.filter(d => game.block[d.cells[0]] === 0).length;
  const score = game => done(game) ? 0 : distance(game) - OBJECTIVE_BONUS * progress(game);
  return {score, done, signature, facts};
}

/* ---------- beam search ---------- */

/** A coarse key of a state, so near-identical states are searched once. */
function stateKey(game, prevMask) {
  const p = game.player;
  return [Math.round(p.x / 2), Math.round(p.y / 2), Math.round(p.vx * 2), Math.round(p.vy), p.onGround ? 1 : 0, p.platform ? 1 : 0, p.canDouble ? 1 : 0,
    p.big ? 1 : 0, game.keys.length, game.stats.coins, game.stats.gems, game.stats.enemies, prevMask & (BIT.jump | BIT.run)].join(",");
}

/**
 * Query (reads node). One decision from a node: a copy of its game stepped with one mask. Null when the player would die or be hurt.
 */
function expand(node, mask, planner) {
  const game = cloneGame(node.game);
  const wasBig = game.player.big;
  const steps = runMacro(game, mask, node.prevMask, STEPS_PER_DECISION);
  if (game.status === "dying" || (wasBig && !game.player.big)) return null;
  return {game, prevMask: mask, mask, steps, parent: node, score: planner.score(game)};
}

/** Pure function. The decisions from the root to a node, as [mask, steps] pairs. */
function pathOf(node) {
  const path = [];
  for (let n = node; n.parent; n = n.parent) path.push([n.mask, n.steps]);
  return path.reverse();
}

/**
 * Query. How well a beam state ends up if the player just lets go: the best score of settling with the last direction
 * held and with nothing held (no jump), or Infinity if both kill or hurt the player.
 */
function settledScore(node, planner) {
  const dirs = [node.mask & (BIT.left | BIT.right), 0];
  let best = Infinity;
  for (const dir of new Set(dirs)) {
    const game = cloneGame(node.game);
    const wasBig = game.player.big;
    let mask = dir;
    for (let n = 0; n < SETTLE_STEPS && game.status === "playing"; n++) {
      tick(game, inputOf(mask, n === 0 ? node.prevMask : mask));
      game.events.length = 0; game.particles.length = 0;
      if (game.player.onGround && Math.abs(game.player.vy) < 0.01 && n > 0) break;
    }
    if (game.status === "dying" || (wasBig && !game.player.big)) continue;
    best = Math.min(best, planner.score(game));
  }
  return best;
}

/** Pure function. How many decisions of a plan are played before planning again (all of a winning plan). */
const executeCount = (tier, plan) => plan.won ? plan.path.length : Math.max(1, Math.floor(tier.depth * EXECUTE_FRACTION));

/**
 * Pure function. The first `width` of a score-sorted list of nodes, with at most BUCKET_CAP per spot (a few px square), so
 * the beam keeps states spread over the level and not only the best-scoring corner (a spring that must be reached by
 * first walking away from the goal still has its states alive).
 *
 * @example diverse([{game: {player: {x: 1, y: 1}}}, {game: {player: {x: 2, y: 2}}}], 5).length // 2
 */
function diverse(sorted, width) {
  const counts = new Map(), out = [];
  for (const node of sorted) {
    const p = node.game.player;
    const spot = `${Math.floor(p.x / BUCKET_PX)},${Math.floor(p.y / BUCKET_PX)},${p.onGround ? 1 : 0}`;
    const count = counts.get(spot) ?? 0;
    if (count >= BUCKET_CAP) continue;
    counts.set(spot, count + 1); out.push(node);
    if (out.length >= width) break;
  }
  return out;
}

/**
 * Query. Beam search from a game state. Returns {won: true, path} when a plan reaches the goal, {won: false, path} for the
 * best surviving plan, or null when every plan kills the player. Plans whose first `executeCount` decisions spell a banned
 * trail (a way already found to lead to a dead end) are dropped.
 *
 * @param {{width: number, depth: number}} tier
 * @param {Set<string>} banned - trails of masks, e.g. "2,18,50"
 */
function beamSearch(game, prevMask, planner, tier, banned) {
  const played = executeCount(tier, {won: false});
  let layer = [{game: cloneGame(game), prevMask, mask: 0, steps: 0, parent: null, trail: "", score: planner.score(game)}];
  for (let depth = 0; depth < tier.depth; depth++) {
    const next = new Map();
    for (const node of layer) for (const mask of ACTIONS) {
      const child = expand(node, mask, planner);
      if (!child) continue;
      if (planner.done(child.game)) return {won: true, path: pathOf(child)};
      if (depth < played) child.trail = node.trail + mask + ",";
      else child.trail = node.trail;
      if (depth + 1 === played && banned.has(child.trail)) continue;
      const key = stateKey(child.game, mask) + "|" + (depth < played ? child.trail : "");
      const old = next.get(key);
      if (!old || child.score < old.score) next.set(key, child);
    }
    layer = diverse([...next.values()].sort((a, b) => a.score - b.score), tier.width);
    if (!layer.length) return null;
  }
  const ranked = layer.slice(0, SETTLE_CANDIDATES).map(node => ({node, settled: settledScore(node, planner)})).filter(c => c.settled < Infinity);
  if (!ranked.length) return null;
  ranked.sort((a, b) => a.settled - b.settled);
  return {won: false, path: pathOf(ranked[0].node)};
}

/* ---------- playing a level ---------- */

/**
 * Command. Plays from a state until the planner's objective is done: replans every few decisions, and when every plan
 * from a state dies it goes back to the previous state and bans the decisions that led there. The plan is searched on
 * copies of the engine state; the callers prove it by replaying the inputs through a fresh game.
 *
 * @param {{game: object, prevMask: number}} start - not changed
 * @param {{maxSteps: number, backtrackLimit: number}} limits
 * @returns {{ok: boolean, reason?: string, masks: number[], game: object}} masks: the input of every step played
 */
function search(start, planner, limits, log) {
  const masks = [];
  const stack = [{game: cloneGame(start.game), prevMask: start.prevMask, len: 0, banned: new Set(), played: "", fails: 0}];
  let tierIndex = 0, stuck = 0, best = Infinity, bestSignature = null, replans = 0, backtracks = 0;
  let latest = stack[0].game;  // the last state looked at, for the report when the search gives up
  const finish = (ok, reason) => ({ok, reason, masks, game: latest});
  const tileText = game => `tile ${Math.floor(game.player.x / TILE)},${Math.floor(game.player.y / TILE)}`;
  /** Command. Drops the current state and bans the plan prefix that led into it; false when nothing is left to try. */
  const backtrack = why => {
    let dead = stack.pop();
    while (stack.length) {  // a state whose plans keep leading to dead ends is a dead end itself
      const parent = stack[stack.length - 1];
      parent.banned.add(parent.played);
      parent.fails += 1;
      masks.length = parent.len;
      if (parent.fails <= MAX_CHILD_FAILS) break;
      dead = stack.pop();
    }
    if (!stack.length) return false;
    const parent = stack[stack.length - 1];
    tierIndex = 0; stuck = 0; best = Infinity; bestSignature = null; backtracks += 1;
    log(`dead end at step ${dead.len} (${why}); back to step ${parent.len} (backtrack ${backtracks})`);
    return backtracks <= limits.backtrackLimit;
  };
  for (;;) {
    const snap = stack[stack.length - 1], game = snap.game;
    latest = game;
    if (planner.done(game)) return finish(true);
    if (snap.len >= limits.maxSteps) { if (!backtrack("out of steps")) return finish(false, `out of steps (${limits.maxSteps}) or too many dead ends`); continue; }
    const tier = TIERS[tierIndex];
    const plan = beamSearch(game, snap.prevMask, planner, tier, snap.banned);
    if (!plan) {
      if (tierIndex < TIERS.length - 1) { tierIndex += 1; continue; }
      if (!backtrack(`every plan dies at ${tileText(game)}`)) return finish(false, `too many dead ends; last near step ${snap.len} (${tileText(game)})`);
      continue;
    }
    const next = {game: cloneGame(game), prevMask: snap.prevMask, len: snap.len, banned: new Set(), played: "", fails: 0};
    snap.played = "";
    for (const [mask, steps] of plan.path.slice(0, executeCount(tier, plan))) {
      snap.played += mask + ",";
      for (let n = 0; n < steps && next.game.status === "playing"; n++) {
        tick(next.game, inputOf(mask, next.prevMask));
        next.game.events.length = 0; next.game.particles.length = 0;
        masks.push(mask); next.prevMask = mask; next.len += 1;
      }
    }
    stack.push(next);
    replans += 1;
    const sig = planner.signature(next.game), now = planner.score(next.game);
    if (sig !== bestSignature || now < best - PROGRESS_PX) { best = now; bestSignature = sig; stuck = 0; tierIndex = 0; }
    else if (++stuck >= STUCK_REPLANS) {
      stuck = 0;
      if (tierIndex < TIERS.length - 1) tierIndex += 1;
      else if (!backtrack(`no progress at ${tileText(next.game)}`)) return finish(false, `too many dead ends; last near step ${next.len} (${tileText(next.game)})`);
    }
    if (replans % PROGRESS_EVERY === 0) log(`step ${next.len}, score ${Math.round(now)}, tier ${tierIndex}, x ${Math.floor(next.game.player.x / TILE)}/${next.game.w}`);
  }
}

/** Query. The step limit of a level: its time limit, or UNLIMITED_STEPS. */
const stepLimit = level => level.timeLimit > 0 ? level.timeLimit * STEP_HZ : UNLIMITED_STEPS;

/**
 * Command. Plays a level from its start to the goal igloo.
 *
 * @returns {{ok: boolean, reason?: string, masks: number[], game: object}}
 */
function solveLevel(demo, log) {
  const planner = makePlanner(demo.level);
  return search({game: createGame(demo.level), prevMask: 0}, planner, {maxSteps: stepLimit(demo.level), backtrackLimit: BACKTRACK_LIMIT}, log);
}

/**
 * Query. Which star gems the bot can pick up, proven by planning: from states along the winning run (copies taken every
 * SNAPSHOT_EVERY steps, the closest few to each gem) it searches for a way to touch the gem. A gem counts when one of
 * those searches picks it up; each such search also stays within the level's time limit.
 *
 * @returns {{gem: object, ok: boolean, reason?: string}[]}
 */
function verifyGems(demo, masks, log) {
  const level = demo.level, gems = level.entities.filter(e => e.type === "gem");
  const probe = makePlanner(level);
  const snapshots = [];
  const game = createGame(level);
  let prev = 0;
  masks.forEach((mask, n) => {
    if (n % SNAPSHOT_EVERY === 0) snapshots.push({game: cloneGame(game), prevMask: prev, step: n});
    tick(game, inputOf(mask, prev)); prev = mask;
    game.events.length = 0; game.particles.length = 0;
  });
  return gems.map(gem => {
    const cell = gem.y * level.width + gem.x;
    const nearest = snapshots.map(snap => {
      const free = freeCells(snap.game, probe.facts);
      const dist = distances(free, level.width, level.height, [cell]);
      const [px, py] = cellOf(snap.game.player.x, snap.game.player.y - snap.game.player.h / 2);
      return {snap, distance: dist[py * level.width + px]};
    }).filter(c => c.distance < FAR).sort((a, b) => a.distance - b.distance - (a.snap.derived ? 1e6 : 0) + (b.snap.derived ? 1e6 : 0));
    const tries = [];
    for (const {snap} of nearest) if (snap.derived || tries.every(t => t.derived || Math.abs(t.step - snap.step) >= GEM_TRY_SPACING)) tries.push(snap);
    const label = `gem at tile ${gem.x},${gem.y}`;
    for (const snap of tries.slice(0, GEM_TRIES)) {
      const before = snap.game.stats.gems;
      const planner = makePlanner(level, {targets: [cell], done: g => g.stats.gems > before});
      const result = search(snap, planner, {maxSteps: GEM_STEPS, backtrackLimit: GEM_BACKTRACKS}, () => {});
      if (result.ok) {  // the state at the pickup is a new start for later gems (a high road may chain several)
        log(`${label}: reachable from step ${snap.step} in ${result.masks.length} steps`);
        snapshots.push({game: cloneGame(result.game), prevMask: result.masks[result.masks.length - 1] ?? snap.prevMask, step: snap.step + result.masks.length, derived: true});
        return {gem, ok: true};
      }
    }
    return {gem, ok: false, reason: `${label} could not be reached from ${Math.min(tries.length, GEM_TRIES)} places along the route`};
  });
}

/**
 * Command. Replays recorded masks through a fresh game.
 *
 * @param {object} level - level in memory
 * @param {number[]} masks - one input mask per step
 * @param {{w: number, h: number}} [view] - camera size in px; the engine default when omitted
 * @returns {{won: boolean, steps: number, game: object}}
 */
function replayLevel(level, masks, view) {
  const game = createGame(level, view ? {view} : {});
  let prev = 0, steps = 0;
  for (const mask of masks) {
    tick(game, inputOf(mask, prev)); prev = mask; steps += 1;
    if (game.status !== "playing") break;
  }
  return {won: game.status === "won", steps, game};
}

/* ---------- reporting ---------- */

/** Pure function. The result row of a finished game. */
function rowOf(demo, game, steps, ok, reason = "", wallSeconds = 0) {
  return {id: demo.id, ok, steps, seconds: +(steps / STEP_HZ).toFixed(1), coins: game.stats.coins, gems: game.stats.gems, gemsTotal: game.stats.gemsTotal,
    enemies: game.stats.enemies, deaths: 0, wall: +wallSeconds.toFixed(0), reason};
}

/** Command. Prints the summary table. */
function printTable(rows) {
  console.log("\nlevel            result  steps   game s  coins  gems   reach  enemies  deaths  wall s");
  for (const r of rows) {
    console.log(`${r.id.padEnd(16)} ${(r.ok ? "ok" : "FAIL").padEnd(7)} ${String(r.steps).padEnd(7)} ${String(r.seconds).padEnd(7)} ${String(r.coins).padEnd(6)} ${`${r.gems}/${r.gemsTotal}`.padEnd(6)} ${`${r.gemsReachable ?? "-"}/${r.gemsTotal}`.padEnd(6)} ${String(r.enemies).padEnd(8)} ${String(r.deaths).padEnd(7)} ${r.wall}${r.reason ? "  " + r.reason : ""}`);
  }
}

/** Query. The stored replays ({} when there is no file yet). */
function loadReplays() {
  return existsSync(REPLAYS_FILE) ? JSON.parse(readFileSync(REPLAYS_FILE, "utf8")) : {};
}

/** Command. Writes the replays file, levels in campaign order. */
function saveReplays(replays) {
  const ordered = Object.fromEntries(CAMPAIGN.levelIds.filter(id => replays[id]).map(id => [id, replays[id]]));
  writeFileSync(REPLAYS_FILE, JSON.stringify(ordered) + "\n");
}

/**
 * Query. Structural checks of the demo set (what the brief asks for). Returns the list of problems.
 */
function lintDemos(wholeSet) {
  const problems = [];
  if (wholeSet && DEMOS.length < 7) problems.push(`only ${DEMOS.length} demo levels (7 wanted)`);
  if (wholeSet && new Set(DEMOS.map(d => d.theme)).size < 3) problems.push("fewer than 3 themes");
  if (CAMPAIGN.levelIds.join() !== DEMOS.map(d => d.id).join()) problems.push("CAMPAIGN.levelIds does not list the demos in order");
  DEMOS.forEach((d, n) => {
    const where = `${d.id}:`, level = d.level;
    if (!THEMES.includes(d.theme) || level.theme !== d.theme) problems.push(`${where} theme mismatch`);
    if (d.blurb.length > 90) problems.push(`${where} blurb is ${d.blurb.length} chars`);
    if (!Number.isInteger(d.difficulty) || d.difficulty < 1 || d.difficulty > 5) problems.push(`${where} difficulty`);
    if (level.height < 15 || level.height > 22) problems.push(`${where} height ${level.height}`);
    problems.push(...levelProblems(level).map(p => `${where} ${p}`));
    const count = type => level.entities.filter(e => e.type === type).length;
    if (n < 6 && count("gem") < 3) problems.push(`${where} only ${count("gem")} gems`);
    if (count("checkpoint") === 0 && level.width > 80) problems.push(`${where} long level without a checkpoint`);
    for (const e of level.entities) {
      const r = entityRect(e);
      if (r.x < 0 || r.y < 0 || r.x + r.w > level.width || r.y + r.h > level.height) { problems.push(`${where} ${e.type} #${e.id} off the grid`); continue; }
      if (e.type === "platform") continue;
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        if (solidity(level.layers.main[y * level.width + x]) === "solid") problems.push(`${where} ${e.type} #${e.id} at ${x},${y} is inside a solid tile`);
      }
    }
    const keys = level.entities.filter(e => e.type === "key").map(e => e.color), doors = level.entities.filter(e => e.type === "door").map(e => e.color);
    if (keys.slice().sort().join() !== doors.slice().sort().join()) problems.push(`${where} keys ${keys} do not match doors ${doors}`);
  });
  return problems;
}

/* ---------- entry points ---------- */

/** Command. Plans one level in this process and returns its row and replay. */
function runOne(demo) {
  const started = Date.now();
  const result = solveLevel(demo, text => console.log(`[${demo.id}] ${text}`));
  const check = result.ok ? replayLevel(demo.level, result.masks) : null;
  let ok = result.ok && check.won;
  let reason = result.ok && !check.won ? "replay of the plan does not win" : result.reason;
  let reachable = 0;
  if (ok) {
    const gems = verifyGems(demo, result.masks, text => console.log(`[${demo.id}] ${text}`));
    reachable = gems.filter(g => g.ok).length;
    const missed = gems.filter(g => !g.ok);
    if (missed.length) { ok = false; reason = missed.map(g => g.reason).join("; "); }
  }
  const row = {...rowOf(demo, check?.game ?? result.game, result.masks.length, ok, reason, (Date.now() - started) / 1000), gemsReachable: reachable};
  return {row, replay: result.ok && check.won ? {steps: result.masks.length, inputs: runLength(result.masks)} : null};
}

/** Command. Runs every level in its own child process, in parallel. */
async function runAll() {
  const results = await Promise.all(DEMOS.map(demo => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [SELF, "--child", demo.id], {stdio: ["ignore", "pipe", "inherit"]});
    let out = "";
    child.stdout.on("data", chunk => {
      out += chunk;
      const lines = out.split("\n"); out = lines.pop();
      for (const line of lines) if (!line.startsWith("RESULT ")) console.log(line); else resolve(JSON.parse(line.slice(7)));
    });
    child.on("exit", code => { if (code !== 0) reject(new Error(`child for ${demo.id} exited with code ${code}`)); });
  })));
  const replays = Object.fromEntries(results.filter(r => r.replay).map(r => [r.row.id, r.replay]));
  saveReplays(replays);
  printTable(results.map(r => r.row));
  return results.every(r => r.row.ok);
}

/**
 * Command. Replays tests/replays.json through the engine, at the default view and at each of EXTRA_VIEWS (the camera
 * size must not change what happens in the world). A level is ok only when it is won at every view.
 */
function runReplay() {
  const replays = loadReplays();
  const rows = DEMOS.map(demo => {
    const rec = replays[demo.id];
    if (!rec) return {id: demo.id, ok: false, steps: 0, seconds: 0, coins: 0, gems: 0, gemsTotal: 0, enemies: 0, deaths: 0, wall: 0, reason: "no replay recorded"};
    const masks = runLengthDecode(rec.inputs);
    const result = replayLevel(demo.level, masks);
    const lost = EXTRA_VIEWS.filter(view => !replayLevel(demo.level, masks, view).won).map(view => `${view.w}x${view.h}`);
    const reason = !result.won ? `replay ends with status ${result.game.status}` : lost.length ? `not won at view ${lost.join(", ")}` : "";
    return rowOf(demo, result.game, result.steps, !reason, reason);
  });
  printTable(rows);
  return rows.every(r => r.ok);
}

/** Command. Entry point: see the usage at the top of the file. */
async function main() {
  const [arg, id] = process.argv.slice(2);
  const problems = lintDemos(!arg || arg === "--replay");
  if (problems.length) { console.error("Demo level problems:\n  " + problems.join("\n  ")); process.exit(1); }
  if (arg === "--replay") process.exit(runReplay() ? 0 : 1);
  if (arg === "--child") { console.log("RESULT " + JSON.stringify(runOne(DEMOS.find(d => d.id === id)))); return; }
  if (arg) {
    const demo = DEMOS.find(d => d.id === arg);
    if (!demo) throw new Error(`Unknown level "${arg}". Levels: ${DEMOS.map(d => d.id).join(", ")}`);
    const {row, replay} = runOne(demo);
    const replays = loadReplays();
    if (replay) replays[demo.id] = replay; else delete replays[demo.id];
    saveReplays(replays);
    printTable([row]);
    process.exit(row.ok ? 0 : 1);
  }
  process.exit((await runAll()) ? 0 : 1);
}

if (process.argv[1] === SELF) await main();
export {solveLevel, replayLevel, cloneGame, inputOf, makePlanner, beamSearch, search, stepLimit, TIERS, ACTIONS};
