/**
 * The locator (owner msg 313, R32 and R25 to R29: "being able to find where things are"; he could not find the arcade, the massive roller coaster, the linking book, the backrooms and always
 * went through the Demos menu). Pick any named place, biome, structure, creature home or landmark and the game guides you there on foot: a marker on the screen and a compass pill with the
 * distance, pointing at the NEAREST instance. The search asks the world's deterministic generator (search.js), so it finds places in land you have never seen. `/locate <words>`, the Find
 * dialog (O) and the Warp dialog's guide buttons all start it; `/marker` drops a marker of your own. The Compass item points at the target (else at your spawn point).
 *
 * One target at a time; you arrive when you stand at it (math.js `reached`), and the guide ends. Markers and the target are saved with the world.
 */
import {runSlowly, SEARCH_RADIUS} from "../places.js";
import {directionText} from "../stories/compass.js";
import {locateTargets, pickTarget} from "./targets.js";
import {findNearest, wayIn} from "./search.js";
import {bearingOf, heightHint, reached} from "./math.js";

/** Seconds between the checks of whether you have arrived (a walk of a few blocks is not worth a check every frame). */
const ARRIVE_CHECK_SECONDS = 0.25;
/** Other matches named after the one a search guides to. */
const OTHERS_SHOWN = 3;

export class Locator {
  /**
   * @param {object} game
   * @param {{markers?: object[], target?: object}|null} [saved] - from `toJSON`
   */
  constructor(game, saved) {
    this.g = game;
    this.markers = (saved?.markers ?? []).map(m => ({...m}));
    this.nextMarker = this.markers.reduce((n, m) => Math.max(n, m.id + 1), 1);
    /** The target being guided to: `{id, label, icon, kind, x, y, z}`, or null. */
    this.target = saved?.target ? {...saved.target} : null;
    /** The search under way: `{label, icon}`, or null. */
    this.searching = null;
    this.token = 0; // a newer request makes an older search's answer stale
    this.arriveTimer = 0;
  }

  /** Command. The world ends: a search still running gives its answer to nobody. */
  dispose() { this.token++; this.searching = null; }

  /** Query. Every target of this world (targets.js). */
  targets() {
    const g = this.g;
    return locateTargets(g.world.terrain, {charted: g.atlas.entries, markers: this.markers, spawn: g.player.spawn});
  }

  /** Command. Says a line on the HUD and in the chat, the way Warp does. */
  tell(text) { this.g.say(text); this.g.chat.post(text, {kind: "info"}); }

  /**
   * Command. Guides to the nearest instance of a target: searches the generator between frames, then sets the target and says which way and how far. A place in another world cannot be walked
   * to: that is said, and the guide points at the way in when there is one (search.js `wayIn`). A newer call replaces a search still running.
   *
   * @param {object} target - from `targets()`
   * @returns {Promise<boolean>} whether a target is set now
   */
  async guide(target) {
    const g = this.g, token = ++this.token, b = g.player.body, from = {x: b.x, z: b.z};
    this.searching = {label: target.label, icon: target.icon};
    let found;
    try { found = await runSlowly(findNearest(target, g.world.terrain, from)); }
    finally { if (token === this.token) this.searching = null; }
    if (token !== this.token) return false; // replaced, or the world ended
    if (!found) { this.tell(`No ${target.label} within ${SEARCH_RADIUS} blocks.`); return false; }
    if (found.elsewhere) return this.guideToWayIn(target);
    this.target = {id: target.id, label: target.label, icon: target.icon, kind: target.kind, x: found.x, y: found.y, z: found.z};
    this.arriveTimer = 0;
    this.tell(`${target.label}: ${directionText(from, found)}. Follow the marker.`);
    return true;
  }

  /** Command. A target in another world: says so, then guides to the way in (the entrance in this world) when there is one. */
  async guideToWayIn(target) {
    const way = wayIn(target.id), entrance = way && this.targets().find(t => t.id === way.id);
    if (!entrance) { this.tell(`${target.label} is in another world. Warp (J) goes there.`); return false; }
    this.tell(`${target.label} is in another world. The way in: ${entrance.label}. ${way.text}`);
    return this.guide(entrance);
  }

  /**
   * Command. Guides to what a text names (the same matcher as the Warp search).
   *
   * @param {string} text
   * @returns {string} what to tell the player at once (the search runs on, and the result is said when it ends)
   * @throws {Error} when nothing matches
   */
  guideTo(text) {
    const pick = pickTarget(this.targets(), text);
    if (!pick) throw new Error(`Nothing is called "${text}". Press O to look through the list.`);
    const also = pick.others.slice(0, OTHERS_SHOWN).map(t => t.label).join(", ");
    this.guide(pick.target).catch(err => { this.tell(err.message); throw err; }); // runs on; `guide` says the result
    return `Looking for ${pick.target.label}...${also ? ` Also matches: ${also}${pick.others.length > OTHERS_SHOWN ? ", ..." : ""}.` : ""}`;
  }

  /** Command. Drops a marker of your own where you stand. @param {string} [name] @returns {object} the marker */
  mark(name = "") {
    const b = this.g.player.body, id = this.nextMarker++;
    const marker = {id, name: name.trim() || `Marker ${id}`, x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, z: Math.round(b.z * 10) / 10};
    this.markers.push(marker);
    return marker;
  }

  /** Command. Removes a marker (and the guide to it). */
  removeMarker(id) {
    this.markers = this.markers.filter(m => m.id !== id);
    if (this.target?.id === `marker:${id}`) this.target = null;
  }

  /** Command. Ends the guide (the compass points at the spawn point again). */
  clear() { this.token++; this.searching = null; this.target = null; }

  /** Command. One frame: now and then checks whether you have arrived; arriving says so and ends the guide. */
  update(dt) {
    if (!this.target) return;
    this.arriveTimer += dt;
    if (this.arriveTimer < ARRIVE_CHECK_SECONDS) return;
    this.arriveTimer = 0;
    const b = this.g.player.body, t = this.target;
    if (reached(t.x - b.x, (t.y ?? b.y) - b.y, t.z - b.z)) { this.tell(`You are at ${t.label}.`); this.target = null; }
  }

  /**
   * Query. What the HUD shows: the target's name, picture, distance and the way to turn (radians, the Compass item's sign), or the search under way, or null.
   *
   * @returns {{label: string, icon: string, searching: boolean, distance?: number, bearing?: number, height?: string}|null}
   */
  info() {
    const t = this.target;
    if (!t) return this.searching ? {label: this.searching.label, icon: this.searching.icon, searching: true} : null;
    const p = this.g.player, b = p.body, dx = t.x - b.x, dz = t.z - b.z;
    return {label: t.label, icon: t.icon, searching: false, distance: Math.hypot(dx, dz), bearing: bearingOf(p.yaw, dx, dz), height: heightHint((t.y ?? b.y) - b.y)};
  }

  /** Query. The saved form: the markers and the target. */
  toJSON() { return {markers: this.markers.map(m => ({...m})), target: this.target ? {...this.target} : null}; }
}

