/**
 * Residents: the people of a big structure (the silo city, the starship) who keep a daily routine. A resident is plain data made by the
 * structure's plan (pure, so the same person stands at the same bunk every visit):
 *
 *   {id, name, job, tunic: "#rrggbb", spots: {home: [x, y, z], work: [x, y, z], ...}, routine: [[from, to, spot, act], ...],
 *    lines: {work: [...], sleep: [...], eat: [...], any: [...]}, path?: (time) => [x, y, z, yaw]}
 *
 * `routine` rows use the time of day (0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight; a row may wrap past 1). `spots` are feet positions
 * (y = floor top + 1). A resident with `path` is a walker: a porter on a stair, a crew member on a round; the path sets the body every frame.
 *
 * The manager turns the residents a structure says are near the player into gnome bodies (mobs.js draws and moves them; a short home
 * radius keeps each one at the spot its routine names), and removes them when they are no longer near. Right click (an empty hand or not)
 * makes a resident say a line for what they are doing, as a caption with their name.
 */

/** Blocks a resident may wander from the spot its routine names (mobs.js reads `homeRadius`). */
const HOME_RADIUS = 1.5;
/** A resident farther than this from its spot for longer than STUCK_SECONDS is put on the spot (no pathfinding: walls can block a straight walk). */
const STUCK_DISTANCE = 6, STUCK_SECONDS = 20;
/** Seconds a caption stays, per word and at least. */
const CAPTION_PER_WORD = 0.32, CAPTION_MIN = 3;
/** Walkers: speed shown by the walk animation (blocks per second). */
const WALK_ANIM = 1.6;

/**
 * Pure function. The routine row of a resident at a time of day: [spot, act]. The first row that holds the time wins; with none, home and "rest".
 *
 * @param {Array<[number, number, string, string]>} routine
 * @param {number} t - time of day 0..1
 * @returns {[string, string]}
 * @example routineAt([[0.0, 0.45, "work", "work"], [0.45, 1.05, "home", "sleep"]], 0.2) // ["work", "work"]
 * @example routineAt([[0.0, 0.45, "work", "work"], [0.45, 1.05, "home", "sleep"]], 0.02) // ["work", "work"]
 * @example routineAt([[0.1, 0.45, "work", "work"], [0.45, 1.05, "home", "sleep"]], 0.03) // ["home", "sleep"] (the second row wraps past 1)
 * @example routineAt([], 0.5) // ["home", "rest"]
 */
export function routineAt(routine, t) {
  for (const [from, to, spot, act] of routine) if ((t >= from && t < to) || (to > 1 && t < to - 1)) return [spot, act];
  return ["home", "rest"];
}

/**
 * Pure function. The line a resident says on the n-th talk while doing `act`: the act's lines and the general ones, taken in turn.
 *
 * @param {{lines: Record<string, string[]>}} r @param {string} act @param {number} n
 * @returns {string}
 * @example lineFor({lines: {work: ["Busy."], any: ["Hello."]}}, "work", 0) // "Busy."
 * @example lineFor({lines: {work: ["Busy."], any: ["Hello."]}}, "work", 1) // "Hello."
 * @example lineFor({lines: {any: ["Hello."]}}, "sleep", 3) // "Hello."
 */
export function lineFor(r, act, n) {
  const list = [...(r.lines[act] ?? []), ...(r.lines.any ?? [])];
  if (!list.length) throw new Error(`residents: ${r.name} has no lines`);
  return list[n % list.length];
}

export class Residents {
  /** Command. The resident manager of a game. */
  constructor(game) { this.g = game; this.live = new Map(); this.talks = new Map(); }

  /** Command. Forgets every body (a world stops; mobs.clear removes the bodies themselves). */
  clear() { this.live.clear(); }

  /**
   * Command. Keeps bodies for the wanted residents (every wanted one: the cost of many bodies is bounded by mobs.js's time budget, not by a count here), removes the others, moves homes by the routine.
   *
   * @param {number} dt
   * @param {object[]} wanted - residents near the player, nearest first
   */
  update(dt, wanted) {
    const g = this.g, keep = new Set(wanted.map(r => r.id));
    for (const [id, m] of this.live) if (!keep.has(id) || m.removed) { if (!m.removed) g.mobs.remove(m); this.live.delete(id); }
    const t = g.timeOfDay;
    for (const r of wanted) {
      if (!keep.has(r.id)) continue;
      let m = this.live.get(r.id);
      const [spotName, act] = routineAt(r.routine, t), spot = r.path ? r.path(t) : r.spots[spotName] ?? r.spots.home;
      if (!m) {
        if (!(g.world.getBlock(Math.floor(spot[0]), Math.floor(spot[1]) - 1, Math.floor(spot[2])) > 0)) continue; // the floor is not loaded yet
        m = g.mobs.spawn("gnome", spot[0] + 0.5, spot[1], spot[2] + 0.5, {home: [spot[0] + 0.5, spot[2] + 0.5], tunic: r.tunic});
        m.resident = r; m.homeRadius = HOME_RADIUS; m.stuckFor = 0;
        this.live.set(r.id, m);
      }
      m.act = act;
      if (r.path) { this.walk(m, spot); continue; }
      m.home = [spot[0] + 0.5, spot[2] + 0.5];
      const away = Math.hypot(m.body.x - m.home[0], m.body.z - m.home[1]) + Math.abs(m.body.y - spot[1]);
      m.stuckFor = away > STUCK_DISTANCE ? m.stuckFor + dt : 0;
      if (m.stuckFor > STUCK_SECONDS) { Object.assign(m.body, {x: m.home[0], y: spot[1], z: m.home[1], vx: 0, vy: 0, vz: 0}); m.stuckFor = 0; }
    }
  }

  /** Command. A walker's body follows its path (set after the creature step, so physics does not fight it). */
  walk(m, [x, y, z, yaw]) {
    Object.assign(m.body, {x, y, z, vx: 0, vy: 0, vz: 0, onGround: true});
    m.yaw = yaw; m.dir = yaw; m.speedNow = WALK_ANIM; m.state = "walk"; m.timer = 1;
  }

  /**
   * Command. A resident says a line for what they are doing now. Returns false for a creature that is not a resident.
   *
   * @param {object} m - a creature (mobs.js)
   * @returns {boolean}
   */
  talk(m) {
    const r = m.resident;
    if (!r) return false;
    const n = this.talks.get(r.id) ?? 0, text = lineFor(r, m.act ?? "rest", n);
    this.talks.set(r.id, n + 1);
    this.g.emit("lab-caption", {speaker: `${r.name}, ${r.job}`, text, seconds: Math.max(CAPTION_MIN, text.split(" ").length * CAPTION_PER_WORD)});
    this.g.sound("mob_gnome_hello", m.body.x, m.body.y + 1, m.body.z);
    return true;
  }
}
