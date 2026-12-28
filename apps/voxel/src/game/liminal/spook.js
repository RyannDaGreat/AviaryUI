/**
 * The spook director of the Backrooms levels. The creatures themselves are ordinary creatures of mobs.js (entities.js); this file decides
 * when one shows up, where, and how often, so scares are spaced out and never spammy.
 *
 * What it knows: the camera (direction, field of view, aspect), whether you sprint or stand still, how lit your cell is. From those it
 * places a creature at the edge of your view (40 to 50 degrees off centre, leaning on a corner or pillar), or at the far end of a long hall
 * just outside your view, so it is there when you turn. Each creature then watches your gaze (a few times a second, see TICK) and obeys its own
 * rules: it freezes when you look at it, moves when you look away, is gone when you look straight at it.
 *
 * Ramp (stageOf): 0 sightings only, 1 stalking, 2 closing in, 3 an attack becomes possible, rarely (attackAllowed). Every creature warns first.
 * Cost: one cheap tick TICK seconds apart (a gaze check per live creature, one raycast each), placement searches of at most a few hundred block reads
 * and only when a scare is due. Nothing runs per frame except a counter. `stats()` reports the measured cost.
 *
 * Wire: `this.spooks = createSpooks(game, level)` (level: "yellow" | "pools" | "vast" | "dark"), `spooks.update(dt)` every game step, `spooks.dispose()`.
 */
import {blocks} from "../blocks.js";
import {isTargetable} from "../targeting.js";

/* ---------- constants ---------- */

/** Creature kinds (entities.js), by the short name the tables below use. */
export const KIND = {grin: "spk_grin", hound: "spk_hound", faceless: "spk_faceless", greeter: "spk_greeter", pipe: "spk_pipe"};

/** Where a point is in the view: straight ahead (you turned to look at it), the middle of the view, the edge band, or off screen. */
export const ZONE = {stare: "stare", view: "view", edge: "edge", out: "out"};
/** Screen share (0 centre .. 1 screen edge, sideways): under STARE_NX and STARE_NY is "looking straight at it", under EDGE_NX the middle of the view, past it the edge band. */
export const STARE_NX = 0.3, STARE_NY = 0.6, EDGE_NX = 0.6;
/** Where a peeking figure stands, as a screen share sideways (0.64..0.9 is 40 to 50 degrees off centre on a wide screen). */
export const PEEK_NX = [0.64, 0.9];
/** Block light (0..15) of a cell: at most DARK_MAX is dark enough for a dark creature, from LIT_MIN up the light pushes it back. */
export const DARK_MAX = 4, LIT_MIN = 7;

/** Seconds between gaze checks and scheduling ticks (8 a second). */
export const TICK = 0.125;
/** Seconds a creature must be seen (on screen, nothing in between) to count as a sighting. */
const SIGHT_SECONDS = 0.5;
/** Seconds a new creature stays hidden while its cue plays: you hear it before you see it. */
const CUE_LEAD = 1.2;
/** Seconds before the director tries again after a failed placement, and the first scare of a visit is not before FIRST_DELAY. */
const RETRY = 4, FIRST_DELAY = 40;
/** A creature farther than this many blocks, or older than its `life`, is removed. */
const LEAVE_DISTANCE = 60;
/** Tries to find a spot, and the blocks marched along a bearing looking for a long hall. */
const SPOT_TRIES = 8, HALL_MAX = 40, HALL_MIN = 14;
/** Bearings (degrees off the view centre, each side) a far hall is looked for in: just outside the view, so the creature is there when you turn. */
const FAR_BEARINGS = [48, 60, 72, 84, 96];
/** The view-relative bearings above miss the hall by a few degrees (a hall a few blocks wide cuts a slanted look short), so the four compass headings that lie this many degrees off the view centre (least, most) are tried too: the walls of the levels follow the grid. */
const FAR_COMPASS = [40, 115];
/** Distance the pale shape keeps after each sighting of the same kind: every far sighting is this share of the last one, down to the least in `far`. */
const RATCHET = 0.8;
/** How far a block of cover pulls the figure toward it (blocks from the cell centre): it stands flush against the pillar. */
const FLUSH = 0.2;
/** Sound-only events (heard before seen): blocks behind the player. */
const BEHIND = [4, 8];

/** Stage rules: seconds and sightings needed for each stage 0..3, least gap (s) since the last scare, most creatures alive, most scares in WINDOW seconds. */
export const STAGES = [{seconds: 0, sightings: 0}, {seconds: 60, sightings: 2}, {seconds: 240, sightings: 6}, {seconds: 600, sightings: 12}];
export const MIN_GAP = [100, 80, 60, 45], MAX_LIVE = [1, 1, 2, 2], WINDOW = 600, WINDOW_MAX = 5, SAME_KIND_GAP = 120;
/** Extra random wait after a scare (share of the least gap, range), scaled by the level's pace. */
const JITTER = [0.4, 1.6];
/** A creature may hurt only from this stage on, with at least this many sightings, and this many seconds since the last attack. */
const ATTACK = {stage: 3, sightings: 12, gap: 150};

/**
 * Per creature: first stage it shows up, the modes it uses (far: the end of a long hall just outside the view; peek: the edge of the view),
 * distance ranges (blocks) of each, whether it needs a dark cell, its height (blocks, must match entities.js), its life (s), and the cue it plays first.
 */
export const RULES = {
  faceless: {from: 0, modes: ["far", "peek"], far: [7, 34], peek: [6, 14], dark: false, h: 1.9, life: {far: 70, peek: 30}, cue: "spk_static"},
  grin: {from: 0, modes: ["far", "peek"], far: [14, 30], peek: [9, 16], dark: true, h: 2.2, life: {far: 70, peek: 30}, cue: "spk_grin_hum"},
  hound: {from: 1, modes: ["far", "peek"], far: [16, 30], peek: [10, 16], dark: false, h: 0.9, life: {far: 60, peek: 40}, cue: "spk_hound_pant"},
  greeter: {from: 1, modes: ["far", "peek"], far: [10, 26], peek: [8, 14], dark: false, h: 1.7, life: {far: 60, peek: 30}, cue: "spk_greeter_giggle"},
  pipe: {from: 1, modes: ["peek"], far: [8, 16], peek: [6, 12], dark: false, h: 0.9, life: {far: 40, peek: 30}, cue: "spk_pipe_knock"},
};
/** Share of scares that are sound only (steps and breath behind you, nothing there when you turn), from stage 1. */
const SOUND_SHARE = 0.25;
/** The sound-only events by creature: what you hear behind you. */
const BEHIND_SOUNDS = {faceless: ["spk_static", "spk_faceless_creak"], hound: ["spk_hound_pant", "spk_hound_whine"], grin: ["spk_grin_hum"], greeter: ["spk_greeter_giggle"], pipe: ["spk_pipe_knock"]};

/** Per level: weights of the creatures, the pace (more than 1 is livelier), and `reach`, how much longer the far sightings may be (the vast halls are long). The dark level is the grin's home; the pools have the pipes. */
export const LEVELS = {
  yellow: {kinds: {faceless: 5, greeter: 2, hound: 2, grin: 1}, pace: 1},
  pools: {kinds: {faceless: 3, pipe: 4, hound: 1, grin: 1}, pace: 1},
  vast: {kinds: {faceless: 4, hound: 3, greeter: 1}, pace: 0.9, reach: 1.5},
  dark: {kinds: {grin: 6, hound: 3, faceless: 3}, pace: 1.2},
  hotel: {kinds: {faceless: 4, greeter: 4, grin: 1}, pace: 0.85, reach: 1.6},
  utility: {kinds: {pipe: 4, hound: 3, faceless: 3, grin: 1}, pace: 1, reach: 1.3},
};

/* ---------- pure rules ---------- */

/**
 * Pure function. The tangents of the half view angles from the vertical field of view and the aspect ratio.
 *
 * @param {number} vfovDeg - vertical field of view in degrees (three.js camera.fov)
 * @param {number} aspect - width / height
 * @returns {{tanV: number, tanH: number}}
 * @example fovTans(90, 1) // {tanV: 1, tanH: 1}
 * @example fovTans(75, 16 / 9).tanH.toFixed(2) // "1.36" (a half angle of 53.7 degrees sideways)
 */
export const fovTans = (vfovDeg, aspect) => { const tanV = Math.tan(vfovDeg * Math.PI / 360); return {tanV, tanH: tanV * aspect}; };

/**
 * Pure function. Where a point is on the screen: nx -1 (left edge) .. 1 (right edge), ny -1 (bottom) .. 1 (top), and `ahead` (in front of the eye).
 * Yaw 0 looks toward -z, so right is +x. Same convention as the camera of game.js.
 *
 * @param {number[]} eye - [x, y, z] @param {number} yaw @param {number} pitch - radians (up is positive)
 * @param {number[]} p - [x, y, z] the point
 * @param {{tanV: number, tanH: number}} tans - fovTans(...)
 * @returns {{nx: number, ny: number, ahead: boolean, dist: number}}
 * @example gazeOf([0, 0, 0], 0, 0, [0, 0, -10], fovTans(90, 1)) // {nx: 0, ny: 0, ahead: true, dist: 10}
 * @example gazeOf([0, 0, 0], 0, 0, [5, 0, -10], fovTans(90, 1)).nx // 0.5 (right of centre)
 * @example gazeOf([0, 0, 0], 0, 0, [0, 0, 10], fovTans(90, 1)).ahead // false (behind)
 */
export function gazeOf(eye, yaw, pitch, p, {tanV, tanH}) {
  const dx = p[0] - eye[0], dy = p[1] - eye[1], dz = p[2] - eye[2];
  const cp = Math.cos(pitch), sp = Math.sin(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
  const df = dx * -sy * cp + dy * sp + dz * -cy * cp, dr = dx * cy - dz * sy, du = dx * sy * sp + dy * cp + dz * cy * sp;
  const dist = Math.hypot(dx, dy, dz);
  if (df <= 0) return {nx: Math.sign(dr || 1) * Infinity, ny: 0, ahead: false, dist};
  return {nx: dr / df / tanH, ny: du / df / tanV, ahead: true, dist};
}

/**
 * Pure function. The zone of a screen position (see ZONE).
 *
 * @param {{nx: number, ny: number, ahead: boolean}} g - gazeOf(...)
 * @returns {string}
 * @example zoneOf({nx: 0.1, ny: 0, ahead: true}) // "stare"
 * @example zoneOf({nx: 0.45, ny: 0, ahead: true}) // "view"
 * @example zoneOf({nx: -0.8, ny: 0.2, ahead: true}) // "edge"
 * @example zoneOf({nx: 1.4, ny: 0, ahead: true}) // "out"
 * @example zoneOf({nx: 0, ny: 0, ahead: false}) // "out"
 */
export function zoneOf({nx, ny, ahead}) {
  if (!ahead || Math.abs(nx) > 1 || Math.abs(ny) > 1) return ZONE.out;
  if (Math.abs(nx) < STARE_NX && Math.abs(ny) < STARE_NY) return ZONE.stare;
  return Math.abs(nx) < EDGE_NX ? ZONE.view : ZONE.edge;
}

/**
 * Pure function. The world heading (yaw convention: 0 looks toward -z) of a point `nx` of the half screen width to the right of the view centre
 * (negative: left), on the horizon.
 *
 * @param {number} yaw - view yaw @param {number} nx - screen share, -1..1 @param {number} tanH
 * @returns {number}
 * @example bearingOf(0, 0, 1) // 0
 * @example bearingOf(0, 1, 1).toFixed(3) // "-0.785" (right of a view toward -z is a smaller yaw: 45 degrees)
 */
export const bearingOf = (yaw, nx, tanH) => yaw - Math.atan(nx * tanH);

/**
 * Pure function. The point `dist` blocks from `from` along a heading (yaw convention).
 *
 * @param {number[]} from - [x, z] @param {number} heading @param {number} dist
 * @returns {number[]} [x, z]
 * @example spotAlong([0, 0], 0, 10).map(Math.round) // [-0, -10]
 * @example spotAlong([0, 0], -Math.PI / 2, 10).map(Math.round) // [10, -0] (right of a view toward -z is +x)
 */
export const spotAlong = (from, heading, dist) => [from[0] - Math.sin(heading) * dist, from[1] - Math.cos(heading) * dist];

/**
 * Pure function. The stage (0..3) reached after `seconds` in the level with `sightings` creatures seen: the least of what time and sightings allow.
 *
 * @param {number} seconds @param {number} sightings
 * @returns {number}
 * @example stageOf(0, 0) // 0
 * @example stageOf(120, 1) // 0 (too few sightings)
 * @example stageOf(120, 5) // 1
 * @example stageOf(900, 20) // 3
 * @example stageOf(30, 20) // 0 (too early)
 */
export const stageOf = (seconds, sightings) => STAGES.reduce((s, r, i) => seconds >= r.seconds && sightings >= r.sightings ? i : s, 0);

/**
 * Pure function. Why a scare may not start now (a short word), or null when it may: the director spaces them out.
 *
 * @param {{start: number, last: number, kinds: Record<string, number>, recent: number[]}} st - pacing state
 * @param {number} now - level clock, seconds @param {string} kind @param {number} live - creatures alive now @param {number} stage
 * @returns {string|null}
 * @example scareBlock(newPacing(0), 5, "faceless", 0, 0) // "early"
 * @example scareBlock(newPacing(0), 50, "faceless", 0, 0) // null
 * @example scareBlock({...newPacing(0), last: 20}, 50, "faceless", 0, 0) // "gap"
 * @example scareBlock({...newPacing(0), kinds: {faceless: 10}}, 60, "faceless", 0, 0) // "repeat"
 * @example scareBlock(newPacing(0), 90, "grin", 1, 0) // "busy"
 */
export function scareBlock(st, now, kind, live, stage) {
  if (now < st.start + FIRST_DELAY) return "early";
  if (live >= MAX_LIVE[stage]) return "busy";
  if (now - st.last < MIN_GAP[stage]) return "gap";
  if (now - (st.kinds[kind] ?? -Infinity) < SAME_KIND_GAP) return "repeat";
  if (st.recent.filter(t => now - t < WINDOW).length >= WINDOW_MAX) return "crowded";
  return null;
}

/**
 * Pure function. A fresh pacing state.
 * @param {number} now
 * @example newPacing(3) // {start: 3, last: -Infinity, kinds: {}, recent: []}
 */
export const newPacing = now => ({start: now, last: -Infinity, kinds: {}, recent: []});

/**
 * Pure function. The pacing state after a scare of a kind at `now` (a new object).
 * @example noteScare(newPacing(0), 50, "grin").kinds // {grin: 50}
 */
export const noteScare = (st, now, kind) => ({...st, last: now, kinds: {...st.kinds, [kind]: now}, recent: [...st.recent.filter(t => now - t < WINDOW), now]});

/**
 * Pure function. Whether a creature may hurt the player now: late stage, enough sightings, and long enough since the last attack.
 *
 * @example attackAllowed(3, 14, 1000, -Infinity) // true
 * @example attackAllowed(2, 14, 1000, -Infinity) // false (too early in the ramp)
 * @example attackAllowed(3, 14, 1000, 900) // false (it attacked 100 s ago)
 */
export const attackAllowed = (stage, sightings, now, lastAttack) => stage >= ATTACK.stage && sightings >= ATTACK.sightings && now - lastAttack >= ATTACK.gap;

/**
 * Pure function. Seconds to wait after a scare: the stage's least gap times a random share, shorter on lively levels.
 * @param {number} r - random in [0, 1)
 * @example gapFor(0, 1, 0) // 40
 * @example gapFor(3, 2, 1) // 36
 */
export const gapFor = (stage, pace, r) => MIN_GAP[stage] * (JITTER[0] + (JITTER[1] - JITTER[0]) * r) / pace;

/**
 * Pure function. The distance of the next far sighting: a share of the last one of the same kind (it is closer each time), kept within the range.
 *
 * @param {number|undefined} last - last far distance of this kind, or undefined for the first @param {number[]} range - [least, most]
 * @example ratchet(undefined, [10, 34]) // 34
 * @example ratchet(34, [10, 34]) // 27.2
 * @example ratchet(11, [10, 34]) // 10
 */
export const ratchet = (last, [lo, hi]) => last === undefined ? hi : Math.max(lo, Math.min(hi, last * RATCHET));

/**
 * Pure function. A key of a weight table picked with r in [0, 1); keys with weight 0 never.
 *
 * @example pickWeighted({a: 1, b: 3}, 0.1) // "a"
 * @example pickWeighted({a: 1, b: 3}, 0.9) // "b"
 * @example pickWeighted({a: 0, b: 3}, 0) // "b"
 */
export function pickWeighted(table, r) {
  const rows = Object.entries(table).filter(([, w]) => w > 0), total = rows.reduce((s, [, w]) => s + w, 0);
  let x = r * total;
  for (const [k, w] of rows) { if (x < w) return k; x -= w; }
  return rows[rows.length - 1][0];
}

/**
 * Pure function. The four compass headings (multiples of 90 degrees, yaw convention) whose angle off the view direction is between two limits (degrees).
 *
 * @param {number} yaw - view yaw @param {number[]} range - [least, most] degrees off the view centre
 * @returns {number[]}
 * @example compassHeadings(0, [40, 115]).map(h => Math.round(h * 180 / Math.PI)) // [90, 270] (to the left and to the right of a view toward -z)
 * @example compassHeadings(0.1, [40, 115]).length // 2
 * @example compassHeadings(Math.PI / 4, [40, 115]).map(h => Math.round(h * 180 / Math.PI)) // [0, 90] (the other two are 135 degrees away)
 */
export const compassHeadings = (yaw, [lo, hi]) => [0, 1, 2, 3].map(k => k * Math.PI / 2).flatMap(h => {
  const off = Math.abs(Math.atan2(Math.sin(h - yaw), Math.cos(h - yaw))) * 180 / Math.PI;
  return off >= lo && off <= hi ? [h] : [];
});

/* ---------- world queries ---------- */

/** Query. Whether a cell lets a body through (air and non-solid things such as the seam). Unloaded cells (negative ids) do not. */
const open = (world, x, y, z) => { const id = world.getBlock(x, y, z); return id === 0 || (id > 0 && !blocks[id].solid); };

/** Query. Whether a body `h` tall stands on carpet at (x, z) with its feet in row `y`: floor under it, air over it. */
const standable = (world, x, y, z, h) => {
  const id = world.getBlock(x, y - 1, z);
  if (!(id > 0 && blocks[id].solid)) return false;
  for (let k = 0; k < Math.ceil(h); k++) if (!open(world, x, y + k, z)) return false;
  return true;
};

/** Query. Block light (0..15) of the cell a body stands in. */
const lightAtFeet = (world, x, y, z) => world.getLight(Math.floor(x), Math.floor(y + 0.5), Math.floor(z)).block;

/** Query. Whether nothing blocks the line from the eye to a point (a raycast of at most `dist` blocks). */
function seesPoint(world, eye, p) {
  const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]], len = Math.hypot(...d);
  return !world.raycast(eye, d.map(v => v / len), len);
}

/**
 * Query. How many open cells run straight along a heading from a spot, a block at a time (a hall's length), up to `most`.
 * @returns {number}
 */
function hallLength(world, x, z, y, heading, h, most) {
  let n = 0;
  for (; n < most; n++) {
    const [px, pz] = spotAlong([x, z], heading, n + 1);
    if (!standable(world, Math.floor(px), y, Math.floor(pz), h)) break;
  }
  return n;
}

/**
 * Query. A wall cell next to a spot (one of four), as the direction [dx, dz] from the cell centre toward it, or null: a pillar or door frame to lean on.
 * @returns {number[]|null}
 */
function coverSide(world, x, y, z, h) {
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dx, dz] of sides) if (!open(world, Math.floor(x) + dx, y, Math.floor(z) + dz) && world.getBlock(Math.floor(x) + dx, y + Math.ceil(h) - 1, Math.floor(z) + dz) > 0) return [dx, dz];
  return null;
}

/* ---------- the director ---------- */

export class Spooks {
  /**
   * Command. Creates the director (spawns nothing yet).
   *
   * @param {object} game - the Game (player, world, mobs, renderer, interact, sound)
   * @param {string} level - a key of LEVELS
   * @param {{random?: () => number}} [opts] - `random` for tests
   * @throws {Error} on an unknown level
   */
  constructor(game, level, opts = {}) {
    if (!LEVELS[level]) throw new Error(`spooks: unknown level "${level}" (known: ${Object.keys(LEVELS).join(", ")})`);
    this.g = game; this.level = level; this.cfg = LEVELS[level]; this.rand = opts.random ?? Math.random;
    this.clock = 0; this.acc = 0; this.nextIn = 0; this.live = []; this.sightings = 0; this.lastAttack = -Infinity; this.nextId = 1;
    this.pacing = newPacing(0); this.far = {}; this.forced = null; this.log = [];
    this.cost = {updates: 0, ms: 0, ticks: 0, tickMs: 0, worst: 0};
  }

  /** Query. The stage now (a debug override wins). */
  stage() { return this.forced ?? stageOf(this.clock, this.sightings); }

  /** Command. One game step: a counter, and every TICK seconds a tick. Measures its own cost. */
  update(dt) {
    const t0 = performance.now();
    this.clock += dt; this.acc += dt;
    if (this.acc >= TICK) {
      const d = this.acc; this.acc = 0;
      const t1 = performance.now();
      this.tick(d);
      const spent = performance.now() - t1;
      this.cost.ticks++; this.cost.tickMs += spent; this.cost.worst = Math.max(this.cost.worst, spent);
    }
    this.cost.updates++; this.cost.ms += performance.now() - t0;
  }

  /** Command. A tick: reads the camera, checks every live creature's gaze, retires the done ones, and starts a scare when one is due. */
  tick(d) {
    const g = this.g;
    if (g.loading) return;
    const snap = this.snapshot();
    if (snap.dead) { this.clear("dead"); return; }
    for (const e of [...this.live]) {
      if (e.m.removed) { this.retire(e, e.m.spook.gone ?? "removed"); continue; }
      this.watch(e, snap, d);
      const far = Math.hypot(e.m.body.x - snap.eye[0], e.m.body.z - snap.eye[2]);
      if (this.clock - e.born > e.life || far > LEAVE_DISTANCE) { g.mobs.remove(e.m); this.retire(e, "expired"); }
    }
    this.nextIn -= d;
    if (this.nextIn <= 0) this.schedule(snap);
  }

  /** Query. What the director needs of the player and camera now. */
  snapshot() {
    const g = this.g, p = g.player, cam = g.renderer.camera, b = p.body;
    const eye = p.eye;
    return {
      eye, yaw: p.yaw, pitch: p.pitch, tans: fovTans(cam.fov, cam.aspect), dead: !isTargetable(p), // a creative or spectator player is not scared: the director clears and waits
      speed: g.mobs.ctx?.playerSpeed ?? 0, // the creature step has not run before the first frame
      sprinting: p.sprinting, lamp: g.interact.lampLevel(), pLit: lightAtFeet(g.world, b.x, b.y, b.z) >= LIT_MIN, feetY: Math.floor(b.y + 0.01),
    };
  }

  /**
   * Command. Writes the gaze of one creature into `m.gz` for its AI: the zone of its head on the screen, whether nothing blocks the view, how far
   * away it is, the block light at its feet, and whether the player stands in light. Counts the first long sight as a sighting; reveals it after its cue.
   */
  watch(e, snap, d) {
    const m = e.m, b = m.body, world = this.g.world;
    if (e.hidden && this.clock >= e.reveal) { e.hidden = false; m.model.group.visible = true; }
    const head = [b.x, b.y + b.h * 0.85, b.z], g = gazeOf(snap.eye, snap.yaw, snap.pitch, head, snap.tans), zone = e.hidden ? ZONE.out : zoneOf(g);
    const los = zone !== ZONE.out && seesPoint(world, snap.eye, head);
    m.gz = {zone, los, nx: g.nx, ny: g.ny, dist: Math.hypot(b.x - snap.eye[0], b.z - snap.eye[2]), light: lightAtFeet(world, b.x, b.y, b.z), pLit: snap.pLit, lamp: snap.lamp, t: this.clock};
    e.seen = los ? e.seen + d : 0;
    if (!e.sighted && e.seen >= SIGHT_SECONDS) { e.sighted = true; this.sightings++; this.note(`sighting ${m.kind} ${e.mode} at ${m.gz.dist.toFixed(1)}`); }
    m.spook.canHurt = attackAllowed(this.stage(), this.sightings, this.clock, this.lastAttack);
    if (m.spook.hurt && !e.attacked) { e.attacked = true; this.lastAttack = this.clock; this.far = {}; this.note(`attack ${m.kind}`); }
  }

  /** Command. Ends a creature's visit: pacing counts from now, and the reason is logged. */
  retire(e, why) {
    this.live.splice(this.live.indexOf(e), 1);
    this.pacing = {...this.pacing, last: this.clock};
    this.note(`gone ${e.m.kind} (${why}) after ${(this.clock - e.born).toFixed(1)} s, seen ${e.sighted}`);
  }

  /** Command. Removes every creature of the director. */
  clear(why) { for (const e of [...this.live]) { if (!e.m.removed) this.g.mobs.remove(e.m); this.retire(e, why); } }

  /** Command. Records a line for the debug log (kept short: the last 40). */
  note(text) { this.log.push(`${this.clock.toFixed(1)} ${text}`); if (this.log.length > 40) this.log.shift(); }

  /** Command. Starts a scare when the spacing rules allow one, and sets the next wait. */
  schedule(snap) {
    const stage = this.stage(), kinds = Object.fromEntries(Object.entries(this.cfg.kinds).filter(([k]) => RULES[k].from <= stage));
    const kind = pickWeighted(kinds, this.rand());
    if (scareBlock(this.pacing, this.clock, kind, this.live.length, stage)) { this.nextIn = RETRY; return; }
    const ok = stage >= 1 && this.rand() < SOUND_SHARE ? this.behind(kind, snap) : this.launch(kind, snap);
    if (!ok) { this.nextIn = RETRY; return; }
    this.pacing = noteScare(this.pacing, this.clock, kind);
    this.nextIn = gapFor(stage, this.cfg.pace, this.rand());
  }

  /** Command. A sound only: the creature's breath or steps behind the player, and nothing there. @returns {boolean} true */
  behind(kind, snap) {
    const sounds = BEHIND_SOUNDS[kind], name = sounds[Math.floor(this.rand() * sounds.length)], dist = BEHIND[0] + (BEHIND[1] - BEHIND[0]) * this.rand();
    const [x, z] = spotAlong([snap.eye[0], snap.eye[2]], snap.yaw + Math.PI, dist);
    this.g.sound(name, x, snap.eye[1] - 0.5, z);
    this.note(`behind ${name} at ${dist.toFixed(1)}`);
    return true;
  }

  /**
   * Command. Places a creature in a mode ("far" or "peek", chosen by stage and chance unless given) and starts its visit.
   *
   * @param {string} kind - a key of RULES @param {object} snap @param {string} [mode]
   * @returns {boolean} whether a spot was found
   */
  launch(kind, snap, mode) {
    const rule = RULES[kind], stage = this.stage();
    mode ??= rule.modes.includes("far") && (stage === 0 || this.rand() < 0.5) ? "far" : rule.modes.includes("peek") ? "peek" : "far";
    const spot = mode === "far" ? this.findFar(kind, rule, snap) : this.findPeek(kind, rule, snap);
    if (!spot) return false;
    this.spawn(kind, rule, mode, spot, snap);
    return true;
  }

  /** Command. Creates the creature at a spot, hidden until its cue has played. */
  spawn(kind, rule, mode, spot, snap) {
    const g = this.g, m = g.mobs.spawn(KIND[kind], spot.x, spot.y, spot.z, {home: [spot.x, spot.z]});
    const toP = Math.atan2(-(snap.eye[0] - spot.x), -(snap.eye[2] - spot.z));
    m.yaw = m.dir = toP;
    m.spook = {id: this.nextId++, key: kind, mode, canHurt: false, gone: null, hurt: false, struck: false};
    m.gz = {zone: ZONE.out, los: false, nx: 0, ny: 0, dist: spot.dist, light: 0, pLit: false, lamp: 0, t: this.clock};
    m.model.group.visible = false;
    g.sound(rule.cue, spot.x, spot.y + 1, spot.z);
    const e = {m, kind, mode, born: this.clock, life: rule.life[mode], hidden: true, reveal: this.clock + CUE_LEAD, seen: 0, sighted: false, attacked: false};
    this.live.push(e);
    this.note(`spawn ${kind} ${mode} at ${spot.dist.toFixed(1)}`);
  }

  /**
   * Query. A spot at the edge of the view, 40 to 50 degrees off centre: standable, in sight, dark when the kind needs it (else the darkest of the tries), leaning on a wall when there is one.
   * @returns {{x: number, y: number, z: number, dist: number, light: number}|null}
   */
  findPeek(kind, rule, snap) {
    const [lo, hi] = rule.peek, y = snap.feetY;
    let best = null;
    for (let i = 0; i < SPOT_TRIES; i++) {
      const nx = (this.rand() < 0.5 ? -1 : 1) * (PEEK_NX[0] + (PEEK_NX[1] - PEEK_NX[0]) * this.rand()), dist = lo + (hi - lo) * this.rand();
      const [x, z] = spotAlong([snap.eye[0], snap.eye[2]], bearingOf(snap.yaw, nx, snap.tans.tanH), dist);
      const spot = this.fit(rule, x, y, z, snap, ZONE.edge);
      if (spot && (!best || spot.light < best.light)) best = spot; // they keep to the dark: of the spots that fit, the darkest
    }
    return best;
  }

  /**
   * Query. The end of a long hall just outside the view, at a distance closer than the last time for this kind. The hall must be at least HALL_MIN long.
   * @returns {{x: number, y: number, z: number, dist: number}|null}
   */
  findFar(kind, rule, snap) {
    const w = this.g.world, y = snap.feetY, reach = this.cfg.reach ?? 1, want = ratchet(this.far[kind], [rule.far[0], rule.far[1] * reach]), e = [snap.eye[0], snap.eye[2]];
    const bearings = [...FAR_BEARINGS.flatMap(a => [a, -a]).map(a => snap.yaw - a * Math.PI / 180), ...compassHeadings(snap.yaw, FAR_COMPASS)].sort(() => this.rand() - 0.5);
    let best = null;
    for (const heading of bearings) {
      const len = hallLength(w, snap.eye[0], snap.eye[2], y, heading, rule.h, Math.round(HALL_MAX * reach));
      if (len < Math.min(HALL_MIN, want) || (best && len <= best.len)) continue;
      const dist = Math.min(len - 1, want), [x, z] = spotAlong(e, heading, dist);
      const spot = this.fit(rule, x, y, z, snap, null);
      if (spot) best = {...spot, len};
    }
    if (best) this.far[kind] = best.dist;
    return best;
  }

  /**
   * Query. A spot fitted to a body: standable at (x, y, z), dark when needed, in sight (unless `zone` is null), in the wanted zone, pulled against a wall
   * when one stands beside it. Tries the cell centre.
   * @returns {{x: number, y: number, z: number, dist: number, light: number}|null}
   */
  fit(rule, x, y, z, snap, zone) {
    const w = this.g.world, cx = Math.floor(x) + 0.5, cz = Math.floor(z) + 0.5;
    if (!standable(w, Math.floor(x), y, Math.floor(z), rule.h)) return null;
    if (rule.dark && lightAtFeet(w, cx, y, cz) > DARK_MAX) return null;
    const side = coverSide(w, cx, y, cz, rule.h);
    const px = side ? cx + side[0] * FLUSH : cx, pz = side ? cz + side[1] * FLUSH : cz;
    const head = [px, y + rule.h * 0.85, pz];
    if (zone && (zoneOf(gazeOf(snap.eye, snap.yaw, snap.pitch, head, snap.tans)) !== zone || !seesPoint(w, snap.eye, head))) return null;
    return {x: px, y, z: pz, dist: Math.hypot(px - snap.eye[0], pz - snap.eye[2]), light: lightAtFeet(w, cx, y, cz)};
  }

  /** Command. Forces a scare now, ignoring the spacing (testing). @returns {boolean} whether a spot was found */
  force(kind, mode) { return this.launch(kind, this.snapshot(), mode); }

  /** Command. Sets the stage by hand (testing); null gives the clock back. */
  setStage(n) { this.forced = n; }

  /** Query. Measured cost: ms per game step (all steps), ms per tick, the worst tick, and what is going on. */
  stats() {
    const c = this.cost;
    return {msPerStep: c.ms / Math.max(1, c.updates), msPerTick: c.tickMs / Math.max(1, c.ticks), worstTick: c.worst, ticks: c.ticks, live: this.live.length, sightings: this.sightings, stage: this.stage(), clock: this.clock};
  }

  /** Command. Removes every creature (leaving the level). */
  dispose() { this.clear("dispose"); }
}

/**
 * Command. Creates the spook director of a level (see the top of this file for what to wire).
 *
 * @param {object} game - the Game @param {string} level - "yellow" | "pools" | "vast" | "dark"
 * @returns {Spooks}
 */
export const createSpooks = (game, level) => new Spooks(game, level);
