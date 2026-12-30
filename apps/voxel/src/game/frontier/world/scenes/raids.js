/**
 * The raids on caravans of the sim, acted on the road: where a robbed party passes the bandit camp the bandits step out of it and stand across the road, the party stops (wayfarers.js holds it), the
 * bandits take the crates the sim says were taken off the cart and carry them to the camp where they are set down, then the party walks on to town (and tells it there: its card and its words at
 * the store). A pure function of the sim's raid event, the road and the clock (raid.js plans it): a jump over it shows nothing, a jump into it shows it part way, x1 and x1000 agree.
 * The bandits are creatures made here, puppets, removed when the scene ends; the loot stays set down at the camp for LOOT_DAYS after it.
 *
 * Glossary: raid = the sim's "raid" event; hold = the party stands where the bandits stopped it; load = the crates of the cart; loot = the crates set down at the camp.
 * Every number here is invented, not approved by owner.
 */
import * as THREE from "three";
import {boxGroup} from "../../../occupations/gear.js";
import {progressAt, CART_SPEED, FOOT_SPEED, clockOf} from "../travel.js";
import {sackBoxes} from "../wayfarers.js";
import {banditKind} from "../camps.js";
import {GROUND_Y} from "../paint.js";
import {planRaid, projectOnPath, crossingTime} from "./raid.js";
import {yawOf} from "./lines.js";

/** The raid is looked at while the player is within this many blocks of the ambush point. */
const SCENE_RANGE = 140;
/** Units of a good one crate holds (wayfarers.js UNITS_PER_CRATE) and the most crates a cart shows (wayfarers.js: six). */
const UNITS_PER_CRATE = 20, CART_CRATES = 6;
/** Days the loot lies set down at the camp after the scene (the camp is painted by the sim's repaint, which knows nothing of loot). */
const LOOT_DAYS = 0.25;
/** The sim lists no members for old camps: the camp's smallest band (camps.js MIN_BANDITS). */
const UNNAMED_RAIDERS = 2;
/** Blocks above the ground a sound is placed. */
const SOUND_HEIGHT = 1;
/** Cues older than this many scene seconds are not played (a jump over them). */
const CUE_WINDOW = 1.5;
/** Where the crate a bandit carries is, held in front of the body (the body's frame; a sack on the back cannot be seen from the front). */
const BACK_AT = [0, 0.1, -0.85];
/** How much bigger than the sack on a walker's back (wayfarers.js sackBoxes) the crate a bandit carries and the loot at the camp are drawn, so that they read from a few blocks. Invented, not approved by owner. */
const CRATE_SCALE = 1.8;
/** The angle (radians, forward-up from hanging) of both arms round a crate held in front. */
const CARRY_ARM = 1.4;
/** The club leaning in the camp (a box, the colour of the bandits' club: bestiary/outlaws.js), and the knot at its head. */
const CLUB_BOXES = [{size: [0.12, 0.6, 0.12], at: [0, 0.3, 0], hex: "#6a4a2a"}, {size: [0.18, 0.18, 0.18], at: [0, 0.55, 0], hex: "#4a3220"}], CLUB_LEAN = 0.35, CLUB_SCALE = 1.6; // a club drawn bigger than the model's so that it reads from a few blocks (invented, not approved by owner)

export class Raids {
  /** @param {object} rt - the FrontierRuntime */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.holds = new Map(); this.live = new Map(); this.reported = new Set(); }

  /**
   * Query (reads the wayfarers' path and the camps; caches per plan version). What a robbed party's raid needs of the road: where the road passes the camp, when the party gets there, the plan of the raid.
   * @param {object} trip - a wayfarers journey @returns {{s: number, tc: number, holdDays: number, plan: object, total: number, leader: object, camp: number[], daysStart: number}|null} null when the party was not robbed on a drawable road with a camp
   */
  holdOf(trip) {
    const rt = this.rt, wf = rt.wayfarers, ev = wf.raids.get(trip.id);
    if (!ev || !wf.day0) return null;
    const key = trip.id + ":" + rt.avatars.version, hit = this.holds.get(trip.id);
    if (hit?.key === key) return hit.value;
    this.holds.set(trip.id, {key, value: null}); // set first: pathOf and the lookups below must not come back here
    const path = wf.pathOf(trip, 0), site = rt.bandits.seen.get(ev.data.edge);
    if (!path || !site) { this.report(trip.id, path ? `the camp of edge ${ev.data.edge} is not on the map` : "no drawable road"); return null; }
    const leg = trip.legs[0], days = leg.end - leg.start, speed = trip.cart ? CART_SPEED : FOOT_SPEED, camp = [site.x, site.z];
    const s = projectOnPath(path.pts, [camp[0] + 0.5, camp[1] + 0.5]).s, tcDays = crossingTime(t => progressAt(path.len, days, t, speed, trip.key).s, days, s);
    const spot = wf.spotAt(trip, path, s, null), leader = {x: spot.x - spot.dz * spot.lane, z: spot.z + spot.dx * spot.lane, dx: spot.dx, dz: spot.dz};
    const total = trip.cart ? Math.min(CART_CRATES, Math.ceil(ev.data.carried / UNITS_PER_CRATE)) : 1, // the load the cart carried before the raid (the journey lists what was left)
       share = ev.data.carried > 0 ? ev.data.taken / ev.data.carried : 0;
    const crates = share > 0 ? Math.min(total, Math.max(1, Math.round(total * share))) : 0;
    const plan = planRaid({leader, camp, bandits: ev.data.bandits.length || UNNAMED_RAIDERS, crates});
    const value = {s, tc: clockOf(leg.start, wf.day0) + tcDays, holdDays: plan.hold / this.g.ages.daySeconds, plan, total, leader, camp};
    this.holds.set(trip.id, {key, value});
    return value;
  }

  /** Command. Reports a raid that cannot be acted, once. */
  report(id, text) { if (!this.reported.has(id)) { this.reported.add(id); console.error("frontier raids: the raid on caravan", id, text); } }

  /**
   * Query. How many crates of a robbed party's cart are left at a clock (the bandits take them one by one at the lifts of the plan), or null for a party that was not robbed.
   * @param {object} trip @param {number} clock @returns {number|null}
   */
  cratesLeft(trip, clock) {
    const h = this.holdOf(trip);
    if (!h) return null;
    const t = (clock - h.tc) * this.g.ages.daySeconds + h.plan.lead;
    return h.total - h.plan.crates.filter(c => c.liftAt <= t).length;
  }

  /** Command. One frame: every raid near the player is placed at its second (bandits, loot, sounds), the others are taken away. @param {number} dt real seconds */
  update(dt) {
    const rt = this.rt, wf = rt.wayfarers, p = this.g.player.body, step = rt.animStep(dt), seen = new Set(), daySeconds = this.g.ages.daySeconds;
    for (const id of wf.raids.keys()) {
      const trip = wf.trips.get(id), h = trip && this.holdOf(trip);
      if (!h || Math.hypot(p.x - h.leader.x, p.z - h.leader.z) > SCENE_RANGE) continue;
      const t = (rt.clock - h.tc) * daySeconds + h.plan.lead;
      if (t < 0 || t > h.plan.duration + LOOT_DAYS * daySeconds) continue;
      seen.add(id);
      let s = this.live.get(id);
      if (!s) { s = {mobs: [], loot: new Map(), clubs: new Map(), prevT: null, version: h, edge: wf.raids.get(id).data.edge}; this.live.set(id, s); }
      if (s.version !== h) { this.drop(s); s.version = h; s.prevT = null; }
      this.place(s, trip, h, t, step);
      s.prevT = t;
    }
    for (const [id, s] of this.live) if (!seen.has(id)) { this.drop(s); this.live.delete(id); }
  }

  /** Command. Places the bandits and the loot of one raid at the second `t`, and plays the sounds since the last frame. */
  place(s, trip, h, t, step) {
    const rt = this.rt, mobs = this.g.mobs, plan = h.plan, over = t > plan.duration;
    this.campShows(s, over);
    plan.bandits.forEach((b, i) => {
      const w = over ? {here: false} : b.at(t);
      let m = s.mobs[i];
      if (!w.here) { if (m) { mobs.remove(m); s.mobs[i] = null; } return; }
      if (!m) {
        m = mobs.spawn(banditKind(i), w.x, GROUND_Y + 1, w.z, {spawnKey: `raid:${trip.id}:${i}`}); m.puppet = true; m.health = 1e9; s.mobs[i] = m;
        m.sack = boxGroup(sackBoxes(trip.good, UNITS_PER_CRATE), m.model.gear ??= new THREE.MeshBasicMaterial({vertexColors: true})); m.sack.position.set(...BACK_AT); m.sack.scale.setScalar(CRATE_SCALE); (m.model.parts.body ?? m.model.group).add(m.sack);
      }
      const threat = w.threat && !w.carry && !w.moving; // across the road facing the party with the club: the shout pose of the bandit (both arms up)
      m.body.x = w.x; m.body.z = w.z; m.body.y = rt.ground.heightAt(Math.floor(w.x), Math.floor(w.z)) + 1; m.yaw = threat ? yawOf(h.leader.x - w.x, h.leader.z - w.z) : w.yaw; m.body.vx = m.body.vy = m.body.vz = 0;
      m.state = threat ? "shout" : w.moving ? "chase" : "idle"; m.sack.visible = w.carry; if (m.model.parts.club) m.model.parts.club.visible = w.armed;
      m.doing = w.carry ? "carries the loot to the camp" : threat ? "holds up the caravan" : w.armed ? "goes out to rob the caravan" : "goes home";
      mobs.animate(m, step);
      if (w.carry) for (const arm of ["armL", "armR"]) m.model.parts[arm].rotation.set(CARRY_ARM, 0, 0); // both arms round the crate in front
    });
    plan.clubs.forEach((c, i) => { // the club leans in the camp until the bandit takes it by hand, and again after they put it back
      const leaning = t < c.takenAt || t >= c.putAt;
      let g = s.clubs.get(i);
      if (leaning && !g) { g = boxGroup(CLUB_BOXES, new THREE.MeshBasicMaterial({vertexColors: true})); g.position.set(c.at[0], rt.ground.heightAt(Math.floor(c.at[0]), Math.floor(c.at[1])) + 1, c.at[1]); g.rotation.z = CLUB_LEAN; g.scale.setScalar(CLUB_SCALE); this.g.renderer.scene.add(g); s.clubs.set(i, g); }
      if (!leaning && g) { this.g.renderer.scene.remove(g); s.clubs.delete(i); }
    });
    plan.crates.forEach((c, k) => { // the loot set down at the camp
      const down = t >= c.dropAt;
      let g = s.loot.get(k);
      if (down && !g) { g = boxGroup(sackBoxes(trip.good, UNITS_PER_CRATE), new THREE.MeshBasicMaterial({vertexColors: true})); g.position.set(c.to[0], rt.ground.heightAt(Math.floor(c.to[0]), Math.floor(c.to[1])) + 1, c.to[1]); g.scale.setScalar(CRATE_SCALE); this.g.renderer.scene.add(g); s.loot.set(k, g); }
      if (!down && g) { this.g.renderer.scene.remove(g); s.loot.delete(k); }
    });
    if (s.prevT === null || t < s.prevT || t - s.prevT > CUE_WINDOW) return;
    for (const c of plan.cues) {
      if (c.t <= s.prevT || c.t > t) continue;
      this.g.sound(c.name, c.at[0], rt.ground.heightAt(Math.floor(c.at[0]), Math.floor(c.at[1])) + SOUND_HEIGHT, c.at[1], {volume: c.volume});
    }
  }

  /** Command. Hides the camp's own bandits while the raid's are out (the raid's stand where theirs do), and shows them again after. @param {object} s @param {boolean} shown */
  campShows(s, shown) {
    for (const m of this.rt.bandits.camps.get(s.edge)?.mobs ?? []) m.model.group.visible = shown;
  }

  /** Command. Takes the creatures and the loot of a raid out of the world. */
  drop(s) {
    this.campShows(s, true);
    for (const m of s.mobs) if (m) this.g.mobs.remove(m);
    s.mobs = [];
    for (const g of [...s.loot.values(), ...s.clubs.values()]) this.g.renderer.scene.remove(g);
    s.clubs.clear();
    s.loot.clear();
  }

  /** Command. Removes everything (leaving the world). */
  clear() { for (const s of this.live.values()) this.drop(s); this.live.clear(); this.holds.clear(); }
}
