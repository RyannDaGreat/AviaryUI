/**
 * Downhold at run time: its people near the player (the resident manager in vast/residents.js gives them bodies), the floor signs (their
 * text is set when the player comes near), and the notes people left (right click reads one). Loaded on demand with vast/runtime.js.
 */
import {blocks} from "../../blocks.js";
import {hash3, seedToInt} from "../../noise.js";
import {defaultDecor} from "../../signals/defaults.js";
import {routineAt} from "../residents.js";
import {FLOORS, floorAt, floorTop} from "./shape.js";
import {bandOf, AX0} from "./plan.js";
import {hatchSign} from "./kind.js";
import {residentsOf, NOTES, ROOT_NOTES} from "./people.js";

/** Residents are wanted while their spot is within this many floors of the player's (about the reach of sight across the well). */
const NEAR_FLOORS = 3;
/** Seconds between the checks that set floor signs near the player. */
const SIGN_EVERY = 1;
/** Seconds a note stays on screen per word, and at least. */
const NOTE_PER_WORD = 0.35, NOTE_MIN = 4;
/** The player's position is looked up against the site grid again only when it moves to another square of this size (blocks). */
const HERE_STEP = 32;
/** The text of the sign by the hatch door. */
const HATCH_SIGN = ["DOWNHOLD", "SHUT THE", "DOOR", "BEHIND YOU"];
const SALT = 23113;

/** Pure function. The floor of a world y in a site (may be out of 0..FLOORS - 1). @example floorOfY({t0: 30}, 26.5) // 1 */
export const floorOfY = (site, y) => floorAt(site.t0, Math.floor(y))[0];

/** Pure function. The sign text of a floor: its number and its band's two words. @example signLines(57) // ["FLOOR 57", "MIDROW", "HOMES", ""] */
export const signLines = n => [`FLOOR ${n}`, ...bandOf(n).sign, ""].slice(0, 4);

/** Pure function. Whether two lists of sign lines say the same. @example sameLines(["A", ""], ["A", ""]) // true */
const sameLines = (a, b) => a.length === b.length && a.every((l, i) => l === b[i]);

/**
 * Pure function. The text of the note at a position: the Root's four notes by the side of the hall they lie on, elsewhere one of NOTES.
 *
 * @example noteText({x: 0, z: 0, t0: 30, seed: 1}, 20, -666, 0) === ROOT_NOTES[0] // true (the archive, +x side of the Root)
 */
export function noteText(site, x, y, z) {
  if (floorOfY(site, y) >= bandOf(FLOORS - 1).floors[0]) {
    const dx = x - site.x, dz = z - site.z;
    return ROOT_NOTES[Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 0 : 2) : (dz > 0 ? 1 : 3)];
  }
  return NOTES[hash3(site.seed, x, y, z ^ SALT) % NOTES.length];
}

export class SiloRuntime {
  /** Command. @param {object} host - the Vast runtime (host.g is the game, host.residents the resident manager) */
  constructor(host) { this.host = host; this.stop(); }

  /** Command. A world starts. */
  start() { this.stop(); }

  /** Command. The world stops: forgets the city it was near. */
  stop() { this.site = null; this.people = null; this.views = new Map(); this.signT = 0; this.signed = new Set(); this.hereKey = ""; }

  /** Query (memoized by HERE_STEP square). The silo site whose box holds the player (horizontally), or null. */
  here() {
    const g = this.host.g, b = g.player.body, vast = g.world?.terrain?.vast, key = `${Math.floor(b.x / HERE_STEP)},${Math.floor(b.z / HERE_STEP)}`;
    if (!vast) return null;
    if (key !== this.hereKey) { this.hereKey = key; this.near = vast.nearest("silo", b.x, b.z); }
    const s = this.near;
    return s && b.x >= s.box[0] && b.x < s.box[2] + 1 && b.z >= s.box[1] && b.z < s.box[3] + 1 ? s : null;
  }

  /** Command. One frame: notices the city the player is in, and sets the floor signs near them now and then. */
  update(dt) {
    const s = this.here();
    if (s !== this.site) { this.site = s; this.people = s ? residentsOf(s) : null; this.views.clear(); }
    if (!s || (this.signT -= dt) > 0) return;
    this.signT = SIGN_EVERY;
    this.setSigns(s);
  }

  /**
   * Command. Writes the floor number and band on the landing signs of the floors near the player, and the hatch sign. A sign whose text is
   * neither the generated default (signals/defaults.js) nor ours has been written on by a player, and keeps its text.
   */
  setSigns(s) {
    const g = this.host.g, decor = g.signals?.decor;
    if (!decor) return;
    const n0 = floorOfY(s, g.player.body.y), want = [[hatchSign(s), HATCH_SIGN]];
    for (let n = Math.max(0, n0 - NEAR_FLOORS); n <= Math.min(FLOORS - 1, n0 + NEAR_FLOORS); n++) want.push([[s.x + AX0 - 1, floorTop(s.t0, n) + 3, s.z], signLines(n)]);
    for (const [[x, y, z], lines] of want) {
      const key = `${x},${y},${z}`;
      if (this.signed.has(key) || blocks[g.world.getBlock(x, y, z)]?.decor?.type !== "sign") continue;
      this.signed.add(key);
      const cur = decor.data.get(key)?.lines;
      if (cur && !sameLines(cur, lines) && !sameLines(cur, defaultDecor("sign", hash3(seedToInt(g.world.seed), x, y, z)).lines)) continue;
      decor.data.set(key, {type: "sign", lines});
      decor.touch(x, y, z);
    }
  }

  /**
   * Query. The residents near the player: whose spot by the routine at this hour, or whose place on the stair, is within NEAR_FLOORS
   * floors. Each comes as a stable view whose spots all point at where the person is now, so the host sorts by that spot.
   */
  wanted() {
    if (!this.people) return [];
    const g = this.host.g, s = this.site, n0 = floorOfY(s, g.player.body.y), t = g.timeOfDay, out = [];
    for (const r of this.people) {
      const spot = r.path ? r.path(t) : r.spots[routineAt(r.routine, t)[0]] ?? r.spots.home;
      if (Math.abs(floorOfY(s, spot[1] - 1) - n0) > NEAR_FLOORS) continue;
      let v = this.views.get(r.id);
      if (!v) { v = {...r, spots: {}}; this.views.set(r.id, v); }
      v.spots.home = v.spots.work = v.spots.eat = spot;
      out.push(v);
    }
    return out;
  }

  /** Command. Right click on a block: a note in the city is read out. True when handled. */
  use(t) {
    const s = this.site;
    if (!s || !t || blocks[t.id]?.key !== "silo_note") return false;
    const text = noteText(s, t.x, t.y, t.z);
    this.host.g.emit("lab-caption", {speaker: `A note, floor ${floorOfY(s, t.y)}`, text, seconds: Math.max(NOTE_MIN, text.split(" ").length * NOTE_PER_WORD)});
    return true;
  }
}
