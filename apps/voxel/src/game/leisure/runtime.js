/**
 * The games of the alley at run time (main thread): the hook the game owns (`game.leisure`). While a bowling lane or a pool table stands near the player it has
 * a `Site` (site.js) that draws the pins or balls and runs the shots; far from every table nothing exists and nothing runs.
 *
 *   find      one slice of the area round the player is read each frame, so a whole look takes about 0.7 s and no frame reads more than a few hundred blocks;
 *   use       a right click with an empty hand on a table sits you down; once seated, every right click plays the shot; sneaking with an empty hand stands you up;
 *   online    the `play` message (match.js) is sent to every player and routed back here by net/online.js.
 *
 * A block in hand always places (to build a lane you hold the lane), so the games answer only to an empty hand or a tool.
 */
import {blocks} from "../blocks.js";
import {parsePlay} from "./match.js";
import {BowlSite} from "./bowlsite.js";
import {PoolSite} from "./poolsite.js";
import {AlleySite} from "./alleysite.js";
import {RackSite} from "./racksite.js";
import {BigPoolSite} from "./bigpoolsite.js";
import {AlleyHand} from "./alleyhand.js";
import {Halls} from "./halls.js";
import {HallSigns} from "./hallsigns.js";

/** The kinds of table: how a block is recognised as the anchor of one (`mark` is read for every block id once, by `anchorMarks`: the pin deck is 1, the right half of a pool table 2), and how its site is made. */
const KINDS = [
  {mark: 1, make: (leisure, anchor) => new BowlSite(leisure, anchor), anchorOf: (id, x, y, z) => ({x, y, z, facing: blocks[id].facing})},
  {mark: 2, make: (leisure, anchor) => new PoolSite(leisure, anchor), anchorOf: (id, x, y, z) => ({x, y, z, facing: blocks[id].facing})},
  {mark: 3, make: (leisure, anchor) => new AlleySite(leisure, anchor), anchorOf: (id, x, y, z) => ({x, y, z, facing: blocks[id].facing})}, // the Pinsetter of a full-size lane
  {mark: 4, make: (leisure, anchor) => new RackSite(leisure, anchor), anchorOf: (id, x, y, z) => ({x, y, z, facing: blocks[id].facing})}, // a Bowling Ball Rack
  {mark: 5, make: (leisure, anchor) => new BigPoolSite(leisure, anchor), anchorOf: (id, x, y, z) => ({x, y, z, facing: blocks[id].facing})}, // the corner of a full-size pool table
];
/** Blocks round the player that are looked at (a square, so a table at the far corner is found at LOAD_RADIUS * 1.4), the height above and below, and how near a table must be to get a site. */
/** Blocks within which a hall's quiet sounds play (the loudest is faint at this distance). */
const EMIT_RANGE = 24;
const SCAN_RADIUS = 32, LOAD_RADIUS = 30, SCAN_UP = 6, SCAN_DOWN = 6; // a full-size lane is found by its Pinsetter, 21 blocks past the foul line: a player on the approach is up to 30 blocks from it

/** Query. Which kind of table anchor each block id is (0 for none), built from the block table. @returns {Uint8Array} */
function anchorMarks() {
  const marks = new Uint8Array(blocks.length);
  for (const b of blocks) marks[b.id] = b.bowl === "deck" ? 1 : b.pool === "right" ? 2 : b.bowl === "alley" ? 3 : b.bowl === "rack" ? 4 : b.pool === "big" ? 5 : 0;
  return marks;
}

/**
 * Pure function. The saved lane records, checked: [[key, {patron, match}]]. Throws on a record that is not one (a damaged world file fails here, loudly, not as a lane that never works).
 *
 * @example checkLanes([["1,2,3", {patron: true, match: {kind: "alley", key: "1,2,3", players: [], shot: 0, game: {}}}]]).length // 1
 * @example checkLanes([["1,2,3", {patron: true}]]) // throws: damaged lane record
 */
export function checkLanes(list) {
  for (const [key, rec] of list) {
    const m = rec?.match;
    if (typeof key !== "string" || rec.patron !== true || !m || m.key !== key || !Array.isArray(m.players) || !Number.isInteger(m.shot) || !m.game || typeof m.game !== "object") throw new Error(`This world file has a damaged lane record (${key}).`);
  }
  return list;
}

export class Leisure {
  /** @param {object} game - the Game (world, player, renderer, say, sound, net) @param {{halls: object[], lanes: Array<[string, object]>}|null} [saved] - `toJSON` output of a saved world */
  constructor(game, saved) {
    this.g = game; this.sites = new Map(); this.marks = anchorMarks();
    this.slice = -1; this.centre = [0, 0, 0]; this.seen = new Set();
    /** The keys (match.js tableKey of the Pinsetter) of the lanes where patrons bowl by themselves until the player sits down: the Rec Hall marks its lanes (halls.js). */
    this.patronLanes = new Set();
    /** The quiet sounds of a hall ({x, y, z, name, volume, pitch, every, t}): each is played now and then, at random, while the player is within EMIT_RANGE blocks of it. */
    this.emitters = [];
    /** What a lane keeps while no player is near it, and in a save: Pinsetter key -> {patron, match} (alleysite.js `keep`). A lane that is not near has no site, so the game of its patrons waits here. */
    this.lanes = new Map(checkLanes(saved?.lanes ?? []));
    /** The keys of the lanes that are jammed (the screen says OUT OF ORDER and nobody can throw there until the mechanic has mended it: halls.js). */
    this.jammed = new Set();
    this.halls = new Halls(this, saved?.halls); // the halls of the world, their people, patrons, sounds and records (halls.js)
    this.signs = new HallSigns(this); // their menu boards, plaques and notices (hallsigns.js)
  }

  /* ---------------- finding tables ---------------- */

  /** Command. Reads one slice (a fixed x) of the area round the player; after the last slice, tables that were not seen are put away. */
  scanStep() {
    const {world, player} = this.g, b = player.body;
    if (this.slice < 0) { this.centre = [Math.floor(b.x), Math.floor(b.y), Math.floor(b.z)]; this.slice = 0; this.seen.clear(); }
    const [cx, cy, cz] = this.centre, x = cx - SCAN_RADIUS + this.slice;
    for (let z = cz - SCAN_RADIUS; z <= cz + SCAN_RADIUS; z++) for (let y = cy - SCAN_DOWN; y <= cy + SCAN_UP; y++) {
      const id = world.getBlock(x, y, z), kind = id > 0 ? this.marks[id] : 0;
      if (!kind) continue;
      const anchor = KINDS[kind - 1].anchorOf(id, x, y, z), key = `${x},${y},${z}`;
      this.seen.add(key);
      let site = this.sites.get(key);
      if (!site && Math.hypot(x + 0.5 - b.x, z + 0.5 - b.z) <= LOAD_RADIUS) {
        site = KINDS[kind - 1].make(this, anchor); this.sites.set(key, site);
        if (kind === 3 || kind === 4) this.hand ??= new AlleyHand(this); // the picture hints and the throw exist once a full-size lane or a rack is near
      }
      site?.refresh?.();
    }
    if (++this.slice > SCAN_RADIUS * 2) {
      this.slice = -1;
      for (const [key, site] of this.sites) if (!this.seen.has(key)) { site.dispose(); this.sites.delete(key); }
    }
  }

  /** Command. One frame: reads a slice and steps every table that is near. */
  update(dt) {
    this.scanStep();
    for (const site of this.sites.values()) site.update(dt);
    this.hand?.update(dt);
    this.emit(dt);
    this.halls.update(dt);
    this.signs.update(dt);
  }

  /** Command. A game at a lane the player played is over (alleysite.js finish): the hall keeps the best score and a perfect game opens the Hall of Fame. */
  gameOver(site, results) { this.halls.gameOver(site, results); }

  /** Query. What a save keeps of the leisure of a world: its halls and the games of the patrons on every lane that has one (those of lanes that are near are read from the lane itself). @returns {{halls: object[], lanes: Array<[string, object]>}} */
  toJSON() {
    const lanes = new Map(this.lanes);
    for (const [key, site] of this.sites) if (site.keep) lanes.set(key, site.keep());
    return {halls: this.halls.toJSON(), lanes: [...lanes].filter(([, rec]) => rec.patron && rec.match)};
  }

  /** Command. The hall's quiet sounds: each emitter counts down and plays at a random time between half and one and a half of its period, when the player is near. */
  emit(dt) {
    const b = this.g.player.body;
    for (const e of this.emitters) {
      if ((e.t -= dt) > 0) continue;
      e.t = e.every * (0.5 + Math.random());
      if (Math.hypot(e.x - b.x, e.z - b.z) < EMIT_RANGE) this.g.sound(e.name, e.x, e.y, e.z, {volume: e.volume, pitch: e.pitch});
    }
  }

  /** Command. A ball comes back with no ball return to ride: it goes into the hand of whoever is on the approach. */
  giveBall(ball) { this.hand?.give(ball); }

  /* ---------------- the player's clicks ---------------- */

  /**
   * Command. Right click. Returns true when the click was used: sitting down at a table, playing a shot, or standing up.
   *
   * @param {{target: {x: number, y: number, z: number}|null}} interact @param {{kind: string}|null} held @param {{sneaking: boolean, eye: number[], dir: number[]}} p
   */
  use(interact, held, p) {
    if (!this.sites.size) return false;
    if (!p.sneaking && this.hand?.take(interact, held)) return true; // a rack or a ball return gives its ball, whatever is in hand (alleyhand.js)
    if (held?.kind === "block") return false;
    const t = interact.target;
    if (!p.sneaking && this.hand?.use(held)) return true; // a ball in hand on the approach of a full-size lane: the throw (alleyhand.js)
    for (const site of this.sites.values()) { // a seated player is bowling: every click is theirs, whatever it points at, until they stand up
      if (!site.seated) continue;
      if (p.sneaking && !held) { site.stand(); return true; }
      if (site.click(p.eye, p.dir)) return true; // a full-size lane does not take clicks: the hand throws
    }
    if (!t || (p.sneaking && held)) return false;
    for (const site of this.sites.values()) if (site.join && site.owns(t.x, t.y, t.z)) { site.join(); return true; }
    return false;
  }

  /* ---------------- other players ---------------- */

  /** Command. Sends a `play` message to every player, or to one. Offline it does nothing (the game is the same alone). */
  send(payload, target) {
    const net = this.g.net;
    if (!net?.online || !net.transport) return;
    if (target) net.send("play", payload, target); else net.online.broadcast("play", payload);
  }

  /** Command. A `play` message from another player: it goes to the table it names, if that table is near. Throws on a message that is not one. */
  onRemote(peer, message) {
    const m = parsePlay(message);
    let site = this.sites.get(m.t);
    if (!site) { this.rescan(); site = this.sites.get(m.t); }
    if (site?.kind === m.g) site.receive(peer, m);
  }

  /** Command. Reads the whole area at once (a message came for a table that has no site yet). */
  rescan() { this.slice = -1; do this.scanStep(); while (this.slice >= 0); }

  /** Command. Reports a problem the way online play does (a message in the chat and the console), or on the console alone offline. */
  report(err, context) {
    if (this.g.net?.report) this.g.net.report(err, context); else console.error(`leisure: problem in ${context}:`, err);
  }

  /** Command. The game is leaving: every table is put away. */
  stop() {
    for (const site of this.sites.values()) site.dispose();
    this.sites.clear();
    this.halls.dispose(); this.signs.dispose();
    this.hand?.dispose(); this.hand = null;
  }
}
