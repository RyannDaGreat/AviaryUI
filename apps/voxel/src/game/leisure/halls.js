/**
 * The Rec Halls of a world: the registry that makes a built hall a living place and keeps it across a save. The blocks of a hall are plain world edits (they save like any build); what
 * is NOT blocks is kept here: where each hall is (so its people, patrons, sounds and signs come back when the world is loaded), how many times the player has visited, the best game
 * bowled there, the perfect games (the Hall of Fame opens for the first one), and the pinsetter the mechanic is mending.
 *
 * People are gnome mobs, and the creature manager takes a mob away when it is more than 72 blocks from the player, so this registry puts every person back when the player comes within
 * SPAWN_RANGE blocks of their spot, and only then (a person is never spawned where the player cannot see them). Cost: one pass over the halls a second.
 *
 * Saved (`toJSON`): [{kind, o: {x, y, z}, visits, best: {name, score}|null, perfect: [{name, score}]}]. Everything else (who stands where, a jam) is rebuilt.
 */
import {tableKey} from "./match.js";
import {staffSpots} from "./hallstaff.js";
import {HALL, LANES, JAM_LANES, hallLife, pinsetterAt, builderFor} from "./hall.js";
import {openSeal, FAME_PRIZE} from "./hallwing.js";

/** Seconds between two passes of the registry. */
const PERIOD_S = 1;
/** A person is put back this many blocks from the player (less than the creature manager's 72, so nobody is made and taken away again at once). */
const SPAWN_RANGE = 60;
/** The mean seconds between two jams of a pinsetter while the mechanic is on duty, and how much it varies (a share of the mean either way). */
const JAM_EVERY_S = 150, JAM_SPREAD = 0.4;
/** A player this many blocks outside the hall's walls has left it (so walking out of the door and back is a second visit). */
const LEAVE_MARGIN = 8;
/** The score of a perfect game: twelve strikes (bowling.js scoreGame). */
export const PERFECT = 300;

/** Pure function. A hall's key, from its origin. @example hallKey({x: 3, y: 47, z: -393}) // "3,47,-393" */
export const hallKey = o => `${o.x},${o.y},${o.z}`;

/**
 * Pure function. Whether a world point is inside a hall's outer walls, `margin` blocks beyond them.
 *
 * @example insideHall({x: 0, y: 40, z: 0}, 10, -20, 0) // true
 * @example insideHall({x: 0, y: 40, z: 0}, -3, -20, 0) // false
 * @example insideHall({x: 0, y: 40, z: 0}, -3, -20, 4) // true
 */
export const insideHall = (o, x, z, margin) => x >= o.x + HALL.x0 - margin && x <= o.x + HALL.x1 + margin && z >= o.z + HALL.z0 - margin && z <= o.z + HALL.z1 + margin;

/**
 * Pure function. The text of a saved hall, checked: throws on a record that is not one (a damaged world file fails here, loudly).
 *
 * @example checkHall({kind: "rec_hall", o: {x: 1, y: 2, z: 3}, visits: 2, best: null, perfect: []}).visits // 2
 */
export function checkHall(h) {
  const ok = h && h.kind === "rec_hall" && h.o && [h.o.x, h.o.y, h.o.z].every(Number.isInteger) && Number.isInteger(h.visits) && Array.isArray(h.perfect)
    && (h.best === null || (typeof h.best?.name === "string" && Number.isInteger(h.best.score)));
  if (!ok) throw new Error(`This world file has a damaged bowling hall record: ${JSON.stringify(h)}`);
  return h;
}

export class Halls {
  /**
   * @param {object} leisure - the Leisure manager (g, patronLanes, emitters, jammed) @param {object[]|null} saved - `toJSON` output
   */
  constructor(leisure, saved) {
    this.L = leisure; this.g = leisure.g; this.list = [];
    this.timer = 0;
    for (const h of saved ?? []) this.activate({...checkHall(h)});
  }

  /** Query. The hall with this key, or undefined. */
  byKey(key) { return this.list.find(h => h.key === key); }

  /** Query. The hall a world point is inside, or undefined. */
  hallAt(x, z) { return this.list.find(h => insideHall(h.o, x, z, 0)); }

  /** Query. The x (hall coordinates) of the middle board of a lane. */
  laneX(lane) { return LANES.x[lane]; }

  /** Command. A hall was just built at `o`: it is entered in the registry and comes to life. Building the same hall again changes nothing. */
  add(o) {
    const key = hallKey(o);
    if (this.byKey(key)) return this.byKey(key);
    return this.activate({kind: "rec_hall", o: {x: o.x, y: o.y, z: o.z}, visits: 0, best: null, perfect: []});
  }

  /** Command. Gives a hall (new or from a save) its runtime parts: the patron lanes and the quiet sounds go to the Leisure manager, the people are made as the player comes near. */
  activate(h) {
    h.key = hallKey(h.o); h.people = new Map(); h.inside = false; h.jam = null; h.fixing = false; h.nextJam = JAM_EVERY_S * (1 - JAM_SPREAD + 2 * JAM_SPREAD * Math.random()); h.rev = 0;
    const life = hallLife(h.o);
    for (const key of life.patronKeys) this.L.patronLanes.add(key);
    h.emitters = life.sounds.map(e => ({...e, t: e.every * Math.random()}));
    this.L.emitters.push(...h.emitters);
    this.list.push(h);
    return h;
  }

  /** Command. One frame: once a second the visits, the people and the jams of every hall are looked at. */
  update(dt) {
    if ((this.timer -= dt) > 0) return;
    this.timer = PERIOD_S;
    const p = this.g.player.body;
    for (const h of this.list) { this.visit(h, p); this.people(h, p); this.jams(h); }
  }

  /** Command. Counts a visit when the player comes in (the first time after the hall is built, or again after being away). The second visit onward is greeted with the best game. */
  visit(h, p) {
    const inside = insideHall(h.o, p.x, p.z, h.inside ? LEAVE_MARGIN : 0);
    if (inside === h.inside) return;
    h.inside = inside;
    if (!inside) return;
    h.visits++; h.rev++;
    if (h.visits > 1) this.g.say(h.best ? `Welcome back to the hall. Your best game here: ${h.best.score}` : "Welcome back to the hall");
  }

  /** Command. Puts back the people of a hall whom the player is near and who are gone (the creature manager takes a mob far from the player away). */
  people(h, p) {
    const {mobs, world} = this.g;
    for (const spot of staffSpots(h.o)) {
      const m = h.people.get(spot.id);
      if (m && !m.removed) continue;
      h.people.delete(spot.id);
      if (Math.hypot(spot.x - p.x, spot.z - p.z) > SPAWN_RANGE) continue;
      if (world.getBlock(Math.floor(spot.x), Math.floor(spot.y), Math.floor(spot.z)) < 0) continue; // its column is not loaded yet
      h.people.set(spot.id, mobs.spawn("gnome", spot.x, spot.y, spot.z, {staff: {hall: h.key, id: spot.id}, home: [Math.floor(spot.x), Math.floor(spot.z)]}));
    }
  }

  /** Query. Whether this person of the hall is here now. */
  hasPerson(h, id) { const m = h.people.get(id); return !!m && !m.removed; }

  /** Command. The pinsetters: while the mechanic is on duty one of the visitor's lanes jams now and then (the screen says OUT OF ORDER and the mechanic walks to it); a jam whose mechanic is gone is mended. */
  jams(h) {
    if (h.jam !== null && !this.hasPerson(h, "mechanic")) { this.mended(h, h.jam); return; } // mended while the player was away
    if (!this.hasPerson(h, "mechanic") || h.jam !== null) return;
    if ((h.nextJam -= PERIOD_S) > 0) return;
    h.nextJam = JAM_EVERY_S * (1 - JAM_SPREAD + 2 * JAM_SPREAD * Math.random());
    const free = JAM_LANES.filter(i => { const site = this.L.sites.get(tableKey(...pinsetterAt(h.o, i))); return !site?.seated && !site?.run; });
    if (!free.length) return;
    const lane = free[Math.floor(Math.random() * free.length)], at = pinsetterAt(h.o, lane), p = this.g.player.body;
    h.jam = lane; h.fixing = false; this.L.jammed.add(tableKey(...at));
    if (Math.hypot(at[0] - p.x, at[2] - p.z) < 40) { this.g.sound("impact_stone", at[0] + 0.5, at[1] + 2, at[2] + 0.5, {volume: 0.9, pitch: 0.6}); this.g.say(`Lane ${lane + 1} jammed: out of order`); }
  }

  /** Query. The lane the mechanic should go and mend now, or -1 (none jammed, or somebody is already on it). Marks it taken. */
  jamToFix(h) {
    if (h.jam === null || h.fixing) return -1;
    h.fixing = true;
    return h.jam;
  }

  /** Command. The mechanic has mended the lane: it works again. */
  mended(h, lane) {
    const at = pinsetterAt(h.o, lane), p = this.g.player.body;
    this.L.jammed.delete(tableKey(...at));
    h.jam = null; h.fixing = false;
    if (Math.hypot(at[0] - p.x, at[2] - p.z) < 40) this.g.sound("level", at[0] + 0.5, at[1] + 2, at[2] + 0.5, {volume: 0.6});
  }

  /**
   * Command. A game of a hall's lane the player played is over: the best game of the hall is kept, and a perfect game opens the Hall of Fame.
   *
   * @param {object} site - the AlleySite @param {Array<{mine: boolean, score: number}>} results - one per player at the lane
   */
  gameOver(site, results) {
    const h = this.hallAt(site.anchor.x, site.anchor.z), mine = results.find(r => r.mine);
    if (!h || !mine) return;
    const name = this.g.net?.me?.display || "You";
    if (mine.score > 0 && (!h.best || mine.score > h.best.score)) { h.best = {name, score: mine.score}; h.rev++; if (mine.score !== PERFECT) this.g.say(`New best game in this hall: ${mine.score}`); }
    if (mine.score === PERFECT) this.perfect(h, name);
  }

  /** Command. A perfect game: the name goes on the wall; the first one opens the sealed Hall of Fame (the stone in the lobby's east wall is taken out), and every one drops a prize on its pedestal. */
  perfect(h, name) {
    const first = h.perfect.length === 0;
    h.perfect.push({name, score: PERFECT}); h.rev++;
    const b = builderFor(this.g.world, h.o), at = FAME_PRIZE.at;
    if (first) openSeal(b);
    this.g.say(first ? "PERFECT GAME! 300! Something opened in the lobby" : "PERFECT GAME! 300 again!");
    for (const [key, n] of FAME_PRIZE.items) this.g.drop(key, n, h.o.x + at[0], h.o.y + at[1], h.o.z + at[2]);
    const p = this.g.player.body;
    this.g.sound("level", p.x, p.y + 1, p.z, {volume: 0.9}); this.g.sound("level", h.o.x + at[0], h.o.y + at[1], h.o.z + at[2], {volume: 0.7, pitch: 1.5});
  }

  /** Query. What is saved: where each hall is and what has happened in it. @returns {object[]} */
  toJSON() { return this.list.map(({kind, o, visits, best, perfect}) => ({kind, o, visits, best, perfect})); }

  /** Command. The game is leaving: the sounds of every hall are taken off the Leisure manager (the people go with the creature manager). */
  dispose() {
    for (const h of this.list) for (const e of h.emitters) this.L.emitters.splice(this.L.emitters.indexOf(e), 1);
    this.list = [];
  }
}
