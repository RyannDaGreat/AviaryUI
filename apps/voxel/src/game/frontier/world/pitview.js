/**
 * The quarries and mines follow the sim and the miners act the change out where the player can watch (the pit counterpart of workview.js). The truth is the town's cumulative stone and ore (snapshot
 * `produced`): pits.js turns it into blows struck and blocks broken in the gallery under each pit lot. Near the player the gallery changes only when a blow LANDS (the activities.js contact: the crack
 * deepens, the block comes off and the sound plays on the same frame), the broken block lies as rubble until a miner carries it up the shaft and out to the yard, and a miner with nothing to break leans on
 * the pick. Out of sight nothing is acted: the picture is what the amounts say, so a jump in time shows the right gallery at once. Every duration here is invented and not approved by owner.
 *
 * Glossary: done = blows struck so far on a pit (a monotone count); target = blows the shown amount calls for (worksync.js); watched = a miner of the pit was in sight lately; hauled = broken blocks carried
 * out so far; legs = the stretches of a miner's way (a walk over open cells, or a climb of the shaft); under = the miner is in the gallery (their avatar `lift` is then GALLERY_LIFT).
 */
import {workShare, shownAmount, settleDone, WATCH_GRACE} from "./worksync.js";
import {CRACK_STAGES} from "../../textures/cracks.js";
import {idOf, doorOf} from "./paint.js";
import {ROUND_WALK_SPEED} from "./rounds.js";
import {findPath, walkAlong} from "./pathfind.js";
import {WORK_CYCLE, LIFT_SECONDS} from "./workacts.js";
import {PIT_GOOD, RUBBLE_KEY, LAMP_KEY, STROKES_PER_BLOCK, FIRST_COLUMN, GALLERY_LIFT, pitStrokes, pitOrigin, digFace, pickStand, columnAt, columnDug, rubbleColumns, hauledTarget, galleryRings, faceCell, pitRoute, pitStore} from "./pits.js";

/** Blocks from the player beyond which no crack is drawn and no miner counts as in sight (as workview.js CRACK_RANGE). */
const NEAR = 40;
/** Seconds to climb the shaft (five blocks) one way. */
const CLIMB_SECONDS = 3;
/** The modes of a miner carrying rubble out: to the rubble, lifting it, carrying it, putting it down, back to the face. */
const HAUL_MODES = new Set(["toRubble", "lift", "carry", "drop", "back"]);
/** The prop a miner carries a broken block out in (activities.js PROPS: a crate). */
const CARRY_PROP = "crate";
/** The act of a miner lifting a broken block and putting it down (workacts.js). */
const HAUL_ACT = {lift: "haul_take", drop: "put_crate"};

const centre = c => [c[0] + 0.5, c[1] + 0.5];

export class PitView {
  /** @param {object} rt - the FrontierRuntime @param {object} fx - the WorkFx (cracks) */
  constructor(rt, fx) {
    this.rt = rt; this.g = rt.g; this.fx = fx;
    this.goods = new Map(); // "town:good" -> {cum, prev, day}
    this.pits = new Map(); // "town:job:x0,z0" -> record
    this.workers = new Map(); // person id -> worker
    this.planSeen = null; this.dirty = false;
  }

  /** Query. The activity clock (seconds the work animations have run). */
  get now() { return this.rt.avatars?.acts.now ?? 0; }

  /** Command. Takes a snapshot: each town's cumulative stone and ore (and the day's start amount when exactly a day passed), as workview.js take does for wood. @param {{day: number, towns: Array<{id: number, produced: object}>}} snap */
  take(snap) {
    for (const t of snap.towns) for (const good of Object.values(PIT_GOOD)) {
      const amount = t.produced?.[good], key = `${t.id}:${good}`;
      if (amount === undefined) throw new Error(`pitview: town ${t.id} of the snapshot has no produced.${good} (the sim's cumulative output)`);
      if (!this.goods.has(key)) this.goods.set(key, {cum: amount, prev: amount, day: null});
      const g = this.goods.get(key);
      if (g.day === null) g.prev = amount;
      else if (snap.day === g.day + 1) g.prev = g.cum;
      else if (snap.day !== g.day) g.prev = amount; // a jump: no day to act out
      g.cum = amount; g.day = snap.day;
    }
  }

  /** Command. Makes the record of every pit of the live plan (and forgets the ones that are gone), keeping what a pit already shows. */
  syncPits() {
    const seen = new Set();
    for (const town of this.rt.plan.towns) for (const job of Object.keys(PIT_GOOD)) {
      const lots = town.lots.filter(l => l.kind === `workplace:${job}`);
      for (const lot of lots) {
        const key = `${town.id}:${job}:${lot.x0},${lot.z0}`; seen.add(key);
        let rec = this.pits.get(key);
        if (!rec) { rec = {key, town: town.id, job, good: PIT_GOOD[job], lot, origin: pitOrigin(lot), done: null, target: 0, hauled: 0, claimed: 0, hauler: null, watched: -Infinity, blocksDrawn: -1}; this.pits.set(key, rec); }
        rec.lot = lot; rec.n = lots.length;
      }
    }
    for (const [key, rec] of this.pits) if (!seen.has(key)) { this.fx.crack(`pit:${key}`, [0, 0, 0], -1); this.pits.delete(key); this.dirty = true; }
  }

  /** Query. The pits of a town for a job in a fixed order. @param {number} townId @param {string} job @returns {object[]} */
  pitsOf(townId, job) { return [...this.pits.values()].filter(r => r.town === townId && r.job === job).sort((a, b) => a.lot.x0 - b.lot.x0 || a.lot.z0 - b.lot.z0); }

  /** Query. The pit a miner of a town works at by their turn among the town's miners of the job (they share the pits round), and their place in that pit's crew. @param {number} townId @param {string} job @param {number} slot @returns {{rec: object, group: number}|null} */
  pitFor(townId, job, slot) {
    if (this.planSeen !== this.rt.plan) { this.planSeen = this.rt.plan; this.syncPits(); } // a round may ask before the first frame's update
    const list = this.pitsOf(townId, job);
    return list.length ? {rec: list[slot % list.length], group: Math.floor(slot / list.length)} : null;
  }

  /** Command. One frame: moves each pit's shown amount on, settles the blows struck, keeps the carried-out rubble true to the sim, and draws the crack. @param {number} dt */
  update(dt) {
    if (!this.rt.state) return;
    if (this.planSeen !== this.rt.plan) { this.planSeen = this.rt.plan; this.syncPits(); }
    const now = this.now, share = workShare(this.rt.timeOfDay()), p = this.g.player.body;
    for (const rec of this.pits.values()) {
      const g = this.goods.get(`${rec.town}:${rec.good}`);
      if (!g || g.day === null) continue;
      rec.target = pitStrokes(shownAmount(g.prev, g.cum, share) / rec.n);
      rec.done ??= rec.target;
      const watched = now - rec.watched < WATCH_GRACE;
      rec.done = settleDone(rec.done, rec.target, watched);
      const blocks = Math.floor(rec.done / STROKES_PER_BLOCK), want = hauledTarget(rec.done);
      const jumped = rec.blocksDrawn >= 0 && Math.abs(blocks - rec.blocksDrawn) > 1; // more than the one block a landed blow breaks: time jumped
      if (rec.hauled > want || jumped || !watched && rec.hauled !== want) { rec.hauled = rec.claimed = want; rec.hauler = null; this.dirty = true; } // out of sight the rubble is what the amount says
      if (blocks !== rec.blocksDrawn) { rec.blocksDrawn = blocks; this.dirty = true; }
      this.showCrack(rec, Math.hypot(p.x - rec.origin[0], p.z - rec.origin[1]) < NEAR);
    }
  }

  /** Command. Draws or removes the crack on the block being broken. */
  showCrack(rec, near) {
    const strokes = rec.done % STROKES_PER_BLOCK;
    this.fx.crack(`pit:${rec.key}`, faceCell(rec.origin, Math.floor(rec.done / STROKES_PER_BLOCK)), near && strokes > 0 ? Math.floor(strokes / STROKES_PER_BLOCK * CRACK_STAGES) : -1);
  }

  /** Query. The gallery as live-world items (live.js): one per ring of each pit, drawn again only when its dug blocks or its rubble change. @returns {Array<{id: string, sig: string, isBase: boolean, rect: number[], paint: Function}>} */
  items() {
    this.dirty = false;
    const items = [];
    for (const rec of this.pits.values()) {
      if (rec.done === null) continue;
      const blocks = Math.floor(rec.done / STROKES_PER_BLOCK), [ox, oz] = rec.origin, rubble = rubbleColumns(blocks, rec.hauled), rubbleKey = RUBBLE_KEY[rec.job];
      for (const ring of galleryRings(rec.origin, blocks, rubble)) {
        items.push({id: `pit:${rec.key}:r${ring.r}`, sig: `${rec.lot.kind}|${ring.dug.length}|${ring.rubble.map(c => c.join(",")).join(";")}|${ring.lamps.length}`, isBase: false, rect: [ox - ring.r, oz - ring.r, ox + ring.r, oz + ring.r],
          paint: put => { for (const [x, y, z] of ring.dug) put(x, y, z, 0); for (const [x, y, z] of ring.rubble) put(x, y, z, idOf(rubbleKey)); for (const [x, y, z] of ring.lamps) put(x, y, z, idOf(LAMP_KEY)); }});
      }
    }
    return items;
  }

  /** Command. A figure was posed for a pick act in sight: its pit is watched. @param {{person: {id: number}}} e @param {string} act */
  seen(e, act) {
    if (!act.startsWith("pick")) return;
    const w = this.workers.get(e.person.id), rec = w && this.pits.get(w.pitKey);
    if (rec) rec.watched = this.now;
  }

  /** Command. A blow landed (the contact frame of the act): the pit's blows go up by one when the sim's amount is ahead of them, the crack deepens, and on the last blow of a block it comes off. @param {{person: {id: number, job: string}}} e @param {string} act */
  impact(e, act) {
    if (!act.startsWith("pick") || act === "pick_wait") return;
    const w = this.workers.get(e.person.id), rec = w && this.pits.get(w.pitKey);
    if (!rec || w.mode !== "pick" || rec.done >= rec.target) return;
    rec.done++;
    if (rec.done % STROKES_PER_BLOCK === 0) { rec.blocksDrawn = Math.floor(rec.done / STROKES_PER_BLOCK); this.dirty = true; }
    this.showCrack(rec, true);
  }

  /** Query. Whether a gallery cell is open to walk (dug out in both its blocks). @param {object} rec @returns {(x: number, z: number) => boolean} */
  galleryOpen(rec) {
    const blocks = Math.floor((rec.done ?? 0) / STROKES_PER_BLOCK);
    return (x, z) => columnDug(x - rec.origin[0], z - rec.origin[1], blocks);
  }

  /** Query. Where a miner stands to dig the block after `blocks` broken ones (world x, z) and the point they face. @returns {{stand: number[], face: number[], key: string, layer: number}} */
  faceOf(rec, blocks) {
    const f = digFace(blocks), [ox, oz] = rec.origin, s = pickStand(f);
    return {stand: [ox + 0.5 + s[0], oz + 0.5 + s[1]], face: [ox + 0.5 + f.col[0], oz + 0.5 + f.col[1]], key: f.col.join(","), layer: f.layer};
  }

  /** Command. Where a miner is and what they do, for the round (rounds.js `live` step): in through the door and down the shaft to the face, striking while the pit is behind the sim, leaning on the pick while it is not, carrying broken blocks up and out to the yard between blows. @param {number} personId @param {number} townId @param {string} job @param {number} slot @returns {object} {x, z, dx, dz, moving, act, t, carry, lift} */
  minerAt(personId, townId, job, slot) {
    const found = this.pitFor(townId, job, slot);
    if (!found) throw new Error(`pitview: town ${townId} has no ${job} pit (the round was made for one)`);
    const {rec, group} = found, now = this.now, blocks = Math.floor((rec.done ?? 0) / STROKES_PER_BLOCK), face = this.faceOf(rec, blocks), store = pitStore(rec.lot);
    const column = columnAt(Math.max(0, FIRST_COLUMN + Math.floor(blocks / 2) - 1 - group)), spot = group === 0 ? face.stand : centre([rec.origin[0] + column.dx, rec.origin[1] + column.dz]); // the crew beside the striker wait in the open column behind
    const standKey = group === 0 ? face.key : `crew${column.dx},${column.dz}`;
    let w = this.workers.get(personId);
    if (!w || w.pitKey !== rec.key) { const out = centre(doorOf(rec.lot).out); w = {pitKey: rec.key, x: out[0], z: out[1], dx: 0, dz: 1, lift: 0, under: false, mode: "enter", since: now, last: now, legs: null, standKey: null}; this.workers.set(personId, w); }
    const dt = Math.max(0, now - w.last); w.last = now;
    const behind = group === 0 && rec.done < rec.target;
    if (w.mode === "enter" && w.legs === null) this.setLegs(rec, w, spot, true);
    let free = w.mode === "wait";
    if (w.mode === "wait" && behind && w.standKey === standKey) { w.mode = "pick"; w.since = now; }
    else if (w.mode === "pick" && now - w.since >= WORK_CYCLE.pick) { w.mode = behind ? "pick" : "wait"; w.since = now; free = true; }
    if (free && this.startHaul(rec, w, personId, now)) free = false;
    if (free && w.standKey !== standKey) { w.mode = "enter"; this.setLegs(rec, w, spot, true); } // the face moved on to the next column
    if (w.mode === "enter" || HAUL_MODES.has(w.mode)) this.step(rec, w, personId, spot, standKey, now, dt);
    if (Math.hypot(this.g.player.body.x - w.x, this.g.player.body.z - w.z) < NEAR) rec.watched = now; // a miner near the player is in sight even when no act is posed
    const walking = w.legs !== null && w.legs.length > 0, aim = w.mode === "lift" ? w.rubbleAt : w.mode === "drop" ? store.face : face.face;
    const facing = walking ? [w.dx, w.dz] : [aim[0] - w.x, aim[1] - w.z];
    const act = walking ? null : HAUL_ACT[w.mode] ?? (HAUL_MODES.has(w.mode) || w.mode === "enter" ? null : w.mode === "pick" ? (face.layer >= 2 ? "pick_high" : "pick") : "pick_wait");
    return {x: w.x, z: w.z, dx: facing[0], dz: facing[1], moving: walking, act, t: now - w.since, carry: w.mode === "carry" || w.mode === "drop" ? CARRY_PROP : null, lift: w.lift};
  }

  /**
   * Query. The legs of a way from where a worker is to a point, above or under the ground: walks over the lot (through the door) or over the open gallery, and a climb of the shaft between them.
   * @param {object} rec @param {{x: number, z: number, under: boolean}} w @param {number[]} to - [x, z] @param {boolean} toUnder @returns {object[]} legs {type: "walk", path, under} | {type: "climb", down}
   */
  legsOf(rec, w, to, toUnder) {
    const shaft = centre(rec.origin), open = this.galleryOpen(rec), legs = [];
    const walk = (from, dest, under) => {
      const path = under ? findPath(open, from, dest) : pitRoute(rec.lot, from, dest);
      if (!path) throw new Error(`pitview: no way through the gallery of ${rec.key} from ${from} to ${dest}`);
      return {type: "walk", path, under};
    };
    let at = [w.x, w.z];
    if (w.under !== toUnder) { legs.push(walk(at, shaft, w.under), {type: "climb", down: toUnder}); at = shaft; }
    legs.push(walk(at, to, toUnder));
    return legs;
  }

  /** Command. Starts a way for the worker (see legsOf). */
  setLegs(rec, w, to, toUnder) { w.legs = this.legsOf(rec, w, to, toUnder); }

  /** Command. A miner with a free moment takes the oldest rubble the sim's blows leave to carry out (one at a time at a pit): they go to it. @returns {boolean} whether they set off */
  startHaul(rec, w, personId, now) {
    const want = hauledTarget(rec.done);
    if (rec.hauler !== null || rec.claimed >= want || rec.hauled !== rec.claimed) return false;
    const k = rec.claimed + 1, c = FIRST_COLUMN + Math.floor((k - 1) / 2), at = this.faceOf(rec, 2 * (c - FIRST_COLUMN));
    rec.hauler = personId; rec.claimed = k;
    Object.assign(w, {mode: "toRubble", since: now, k, rubbleAt: at.face});
    this.setLegs(rec, w, at.stand, true);
    return true;
  }

  /** Command. One step of a way or a haul: along the legs; at their end the next mode (lift, put down, back to the face, or at the face). At the lift the block leaves the floor and is in the arms the same frame. */
  step(rec, w, personId, spot, standKey, now, dt) {
    if (HAUL_MODES.has(w.mode) && rec.hauler !== personId) { w.mode = "enter"; w.legs = null; w.lift = w.under ? GALLERY_LIFT : 0; return; } // the sim settled the rubble while nobody watched: this haul is over
    const leg = w.legs?.[0];
    if (leg) {
      if (leg.type === "walk") {
        w.under = leg.under; w.lift = leg.under ? GALLERY_LIFT : 0;
        leg.from ??= [w.x, w.z]; leg.dist = (leg.dist ?? 0) + ROUND_WALK_SPEED * dt;
        const at = walkAlong(leg.from, leg.path, leg.dist);
        w.x = at.x; w.z = at.z; w.dx = at.dx; w.dz = at.dz;
        if (at.done) w.legs.shift();
      } else {
        leg.t = (leg.t ?? 0) + dt;
        const f = Math.min(1, leg.t / CLIMB_SECONDS);
        w.lift = GALLERY_LIFT * (leg.down ? f : 1 - f);
        if (f >= 1) { w.under = leg.down; w.legs.shift(); }
      }
      if (w.legs.length) return;
      w.legs = null; w.since = now;
      if (w.mode === "toRubble") w.mode = "lift";
      else if (w.mode === "carry") w.mode = "drop";
      else if (w.mode === "back") { w.mode = "wait"; w.standKey = standKey; rec.hauler = null; }
      else { w.mode = "wait"; w.standKey = standKey; }
      return;
    }
    if (w.mode === "lift" && now - w.since >= LIFT_SECONDS) { rec.hauled = w.k; this.dirty = true; w.mode = "carry"; this.setLegs(rec, w, pitStore(rec.lot).stand, false); }
    else if (w.mode === "drop" && now - w.since >= LIFT_SECONDS) { w.mode = "back"; this.setLegs(rec, w, spot, true); }
  }

  /** Command. Removes the cracks (leaving the world). */
  dispose() { for (const key of this.pits.keys()) this.fx.crack(`pit:${key}`, [0, 0, 0], -1); }
}
