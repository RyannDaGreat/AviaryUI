/**
 * The quarries and mines follow the sim and the miners act the change out where the player can watch (the pit counterpart of workview.js). The truth is the town's cumulative stone and ore (snapshot
 * `produced`): pits.js turns it into blows struck and blocks broken in the gallery under each pit lot. Near the player the gallery changes only when a blow LANDS (the activities.js contact: the crack
 * deepens, the block comes off and the sound plays on the same frame), the broken block lies as rubble until a miner carries it up the shaft and out to the yard, and a miner with nothing to break leans on
 * the pick. Out of sight nothing is acted: the picture is what the amounts say, so a jump in time shows the right gallery at once. The miners themselves are on the rig (minecrew.js: the pick from the rack,
 * the ladder, the blows, the basket carried up on the back and tipped on the heap in the yard).
 *
 * Glossary: done = blows struck so far on a pit (a monotone count); target = blows the shown amount calls for (worksync.js); watched = a miner of the pit was in sight lately; claimed = broken blocks a miner
 * has taken on to carry out; hauled = broken blocks lifted from the floor into the basket so far; tipped = blocks emptied on the heap so far; heap = the pieces of rock the yard shows (one for each unit of the
 * town's stock of the pit's good, shared by the town's pits of the job: the blocks tipped less what the town has used since).
 */
import {workShare, shownAmount, settleDone, WATCH_GRACE} from "./worksync.js";
import {CRACK_STAGES} from "../../textures/cracks.js";
import {idOf} from "./paint.js";
import {MineCrew} from "./minecrew.js";
import {roofOver, isLoose, TIMBER_KEY} from "./heading.js";
import {PIT_GOOD, RUBBLE_KEY, LAMP_KEY, LADDER_KEY, STROKES_PER_BLOCK, pitStrokes, pitOrigin, columnDug, rubbleColumns, hauledTarget, galleryRings, faceCell} from "./pits.js";

/** Blocks from the player beyond which no crack is drawn and no miner counts as in sight (as workview.js CRACK_RANGE). */
const NEAR = 40;

export class PitView {
  /** @param {object} rt - the FrontierRuntime @param {object} fx - the WorkFx (cracks) */
  constructor(rt, fx) {
    this.rt = rt; this.g = rt.g; this.fx = fx;
    this.goods = new Map(); // "town:good" -> {cum, prev, day}
    this.pits = new Map(); // "town:job:x0,z0" -> record
    this.crew = new MineCrew(this); // the miners on the rig (minecrew.js)
    this.near = NEAR; this.planSeen = null; this.dirty = false;
  }

  /** Query. The activity clock (seconds the work animations have run). */
  get now() { return this.rt.avatars?.acts.now ?? 0; }

  /** Command. Takes a snapshot: each town's cumulative stone and ore (and the day's start amount when exactly a day passed), as workview.js take does for wood. @param {{day: number, towns: Array<{id: number, produced: object}>}} snap */
  take(snap) {
    for (const t of snap.towns) for (const good of Object.values(PIT_GOOD)) {
      const amount = t.produced?.[good], key = `${t.id}:${good}`;
      if (amount === undefined) throw new Error(`pitview: town ${t.id} of the snapshot has no produced.${good} (the sim's cumulative output)`);
      if (t.stock?.[good] === undefined) throw new Error(`pitview: town ${t.id} of the snapshot has no stock.${good} (the sim's stock, shown as the heap)`);
      if (!this.goods.has(key)) this.goods.set(key, {cum: amount, prev: amount, day: null, stock: t.stock[good]});
      const g = this.goods.get(key);
      g.stock = t.stock[good];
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
        if (!rec) { rec = {key, town: town.id, job, good: PIT_GOOD[job], lot, origin: pitOrigin(lot), done: null, target: 0, hauled: 0, claimed: 0, tipped: 0, heap: 0, hauler: null, watched: -Infinity, blocksDrawn: -1}; this.pits.set(key, rec); this.dirty = true; /* a pit of a converted job is never settled by update (the body digs it), so a new record must ask for its shaft and chamber itself */ }
        rec.lot = lot; rec.n = lots.length;
      }
    }
    for (const [key, rec] of this.pits) if (!seen.has(key)) { this.fx.crack(`pit:${key}`, [0, 0, 0], -1); this.pits.delete(key); this.dirty = true; }
  }

  /** Query. The pits of a town for a job in a fixed order. @param {number} townId @param {string} job @returns {object[]} */
  pitsOf(townId, job) { return [...this.pits.values()].filter(r => r.town === townId && r.job === job).sort((a, b) => a.lot.x0 - b.lot.x0 || a.lot.z0 - b.lot.z0); }

  /** Query. The pit a miner of a town works at by their turn among the town's miners of the job (they share the pits round), and their place in that pit's crew. @param {number} townId @param {string} job @param {number} slot @returns {{rec: object, group: number}|null} */
  pitFor(townId, job, slot) {
    if (this.rt.actors?.converted(job)) return null; // the body digs it by errand (pitdig.js): no rig round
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
      if (this.rt.actors?.converted(rec.job)) continue; // the body digs this pit by errand (pitdig.js): the sim's amount paints nothing
      const g = this.goods.get(`${rec.town}:${rec.good}`);
      if (!g || g.day === null) continue;
      rec.target = pitStrokes(shownAmount(g.prev, g.cum, share) / rec.n);
      if (rec.done === null) { rec.done = rec.target; rec.hauled = rec.claimed = rec.tipped = hauledTarget(rec.done); this.dirty = true; } // first sight: the pit is what the amount says (its rubble already carried out), not a floor nobody has cleared
      const watched = now - rec.watched < WATCH_GRACE;
      rec.done = settleDone(rec.done, rec.target, watched);
      const blocks = Math.floor(rec.done / STROKES_PER_BLOCK), want = hauledTarget(rec.done);
      const jumped = rec.blocksDrawn >= 0 && Math.abs(blocks - rec.blocksDrawn) > 1; // more than the one block a landed blow breaks: time jumped
      if (rec.hauled > want || jumped || !watched && (rec.hauled !== want || rec.tipped !== want)) { rec.hauled = rec.claimed = rec.tipped = want; rec.hauler = null; this.dirty = true; } // out of sight the rubble is what the amount says
      rec.heap = Math.max(0, Math.floor((g.stock - g.cum) / rec.n + rec.tipped)); // what is in stock less what was never tipped on the heap: the blocks tipped, less what the town has used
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
      const own = this.rt.actors?.converted(rec.job); // a converted pit shows its shaft and chamber once; the body digs the rest
      if (rec.done === null && !own) continue;
      const blocks = own ? 0 : Math.floor(rec.done / STROKES_PER_BLOCK), [ox, oz] = rec.origin, rubble = own ? [] : rubbleColumns(blocks, rec.hauled), rubbleKey = RUBBLE_KEY[rec.job];
      for (const ring of galleryRings(rec.origin, blocks, rubble)) {
        items.push({id: `pit:${rec.key}:r${ring.r}`, sig: `${rec.lot.kind}|${ring.dug.length}|${ring.rubble.map(c => c.join(",")).join(";")}|${ring.lamps.length}`, isBase: false, rect: [ox - ring.r, oz - ring.r, ox + ring.r, oz + ring.r],
          paint: put => { if (own) for (const [x, y, z] of roofOver(ring.dug, rec.origin)) if (isLoose(this.g.world.getBlock(x, y, z))) put(x, y, z, idOf(TIMBER_KEY)); /* ground that runs is timbered before the chamber opens under it */ for (const [x, y, z] of ring.dug) put(x, y, z, 0); for (const [x, y, z] of ring.rubble) put(x, y, z, idOf(rubbleKey)); for (const [x, y, z] of ring.lamps) put(x, y, z, idOf(LAMP_KEY)); for (const [x, y, z] of ring.ladder) put(x, y, z, idOf(LADDER_KEY)); }});
      }
    }
    return items;
  }

  /** Command. The town is near (near.js): every pit of it is watched, the bodies' strokes are the work. @param {number} townId */
  watchTown(townId) { for (const rec of this.pits.values()) if (rec.town === townId) rec.watched = this.now; }

  /** Command. A figure was posed for a pick act in sight: its pit is watched. @param {{person: {id: number}}} e @param {string} act */
  seen(e, act) {
    if (!act.startsWith("pick")) return;
    const w = this.crew.workers.get(e.person.id), rec = w && this.pits.get(w.pitKey);
    if (rec) rec.watched = this.now;
  }

  /** Command. A blow landed (the contact frame of the plan's strike, minecrew.js event): the pit's blows go up by one when the sim's amount is ahead of them, the crack deepens, and on the last blow of a block it comes off. @param {object} rec */
  strike(rec) {
    if (rec.done >= rec.target) return;
    rec.done++;
    if (rec.done % STROKES_PER_BLOCK === 0) { rec.blocksDrawn = Math.floor(rec.done / STROKES_PER_BLOCK); this.dirty = true; }
    this.showCrack(rec, true);
  }

  /** Query. Whether a gallery cell is open to walk (dug out in both its blocks). @param {object} rec @returns {(x: number, z: number) => boolean} */
  galleryOpen(rec) {
    const blocks = Math.floor((rec.done ?? 0) / STROKES_PER_BLOCK);
    return (x, z) => columnDug(x - rec.origin[0], z - rec.origin[1], blocks);
  }

  /** Command. Where a miner is and what they do, for the round (rounds.js `live` step): on the rig (minecrew.js minerAt). @param {number} personId @param {number} townId @param {string} job @param {number} slot @param {number} k @param {number} [left] @returns {object} */
  minerAt(personId, townId, job, slot, k, left) { return this.crew.minerAt(personId, townId, job, slot, k, left); }

  /** Query. Where the first step of a miner's round is (the rack outside the pit's door): the stand and the point faced. @param {number} townId @param {string} job @param {number} slot @returns {{stand: number[], face: number[]}} */
  startOf(townId, job, slot) {
    const found = this.pitFor(townId, job, slot);
    if (!found) throw new Error(`pitview: town ${townId} has no ${job} pit (the round was made for one)`);
    return this.crew.startOf(found.rec, found.group);
  }

  /** Command. Removes the cracks (leaving the world). */
  dispose() { for (const key of this.pits.keys()) this.fx.crack(`pit:${key}`, [0, 0, 0], -1); }
}
