/**
 * Everything that changes blocks in a building or the wall, as work for the builders (crew.js): a new house or workshop (a lot under way), the town wall under way, and the change of a
 * house when its household changes (a new storey, a dormer, another bed). Each is a WORK: a list of ops, [x, y, z, id, take], and a `laid` count (the first `laid` ops are done). Builders fetch, carry
 * and set (or take out) the blocks one by one; where nobody is watching, the amount the sim's labour has paid for is laid at once. EVERY painter honours the count (live.js asks this registry for it
 * when a lot or the wall is repainted), so a repaint can no longer put back what the builders have not, and nothing the builders have laid is taken away by a repaint.
 *
 * The amount is a pure function of the sim's state and the clock: for a lot or the wall under way, the sim's labour days (and the builders at work today); for a change of a house, the builder days
 * worked on it (the sim has no project for it) at OPS_PER_BUILDER_DAY. A time jump or fast speed therefore leaves exactly the right amount laid, and nothing is half placed. Repairs of damage
 * (mend.js) are the fourth kind of work and keep their own record of told holes; road crews (roadcrews.js) are not builders of buildings.
 *
 * Glossary: work = lot under way ("build"), the wall under way ("wall"), or the change of a house ("change"); design = what a painter writes for a lot; `from` = the design the world shows when a change began;
 * look = the part of a work's picture that is not the laid blocks themselves (scaffold stage, the work face of the wall): the lot is repainted when it changes and not when blocks are added.
 * Every number here is invented, not approved by owner.
 */
import {buildingName} from "./buildingnames.js";
import {townOf} from "./townof.js";
import {modelOf, placedAt, scaffoldKey} from "./underway.js";
import {wallLayModel, wallLaidAt, wallSpan, liftWallBlocks} from "./walls.js";
import {paintLot as drawLot} from "./paint.js";
import {homeSig, underwayProjects} from "./layout.js";
import {designOf, changeOps, shownAfter, alreadyDone, builderDays, opsDone, paintChange} from "./buildwork.js";
import {labourShare, goodForName} from "./crewmath.js";
import {builderShare} from "./roadwork.js";
import {blocks as BLOCKS} from "../../blocks.js";

/** Percent steps of the ring's work face at which the wall is repainted (the scaffold bays move with the face). */
const WALL_LOOK_STEPS = 100;
/** What a good is called in the reason a work is stalled ("no planks"). */
const GOOD_WORDS = {plank: "planks", stone: "stone"};
/** Units of a good in the town's store that one block of it needs to be set (the sim does not price a change of a house, so this only asks that the store is not empty). */
const UNITS_PER_BLOCK = 1;

/** Pure function. The key of the work or design of a lot. @example lotKey({x0: 12, z0: -3}) // "lot:12,-3" */
export const lotKey = lot => `lot:${lot.x0},${lot.z0}`;
/** Pure function. The key of the wall work of a town. @example wallKey(4) // "wall:4" */
export const wallKey = townId => `wall:${townId}`;
/** Pure function. The rectangle of a lot as a string (two lots with the same one are the same footprint). @example rectOf({x0: 1, z0: 2, x1: 8, z1: 9, face: "s"}) // "1,2,8,9,s" */
export const rectOf = l => `${l.x0},${l.z0},${l.x1},${l.z1},${l.face}`;
/** Pure function. What the wall is drawn from, as a string (a work is for one such geometry). @example geoKey({id: 4, wall: 66, cx: 7, cz: 8, gates: []}) // "4|66|7,8|[]" */
export const geoKey = t => `${t.id}|${t.wall}|${t.cx},${t.cz}|${JSON.stringify(t.gates ?? [])}`;
/** Pure function. The household of a house lot as a string, "" for a lot with none (what changes a house's drawing). @example homeSigOf({}) // "" */
export const homeSigOf = lot => (lot.home ? homeSig(lot.home) : "");

export class Works {
  /** @param {object} rt - the FrontierRuntime (base, ground, clock, state, live, mender, g.world) */
  constructor(rt) { this.rt = rt; this.works = new Map(); this.designs = new Map(); this.version = 0; }

  /**
   * Command. A new plan arrived: makes the works of the lots and the wall under way and of the houses whose household changed, and forgets those whose lot or ring is gone (the lot is then repainted whole
   * by live.js, as a finished building). A work made now starts with the amount the world already shows: the generator's (the baseline), or what the sim's percent says.
   * @param {{towns: object[]}} plan - live plan @param {{towns: object[]}} snap - newest snapshot
   */
  sync(plan, snap) {
    const seen = new Set();
    for (const town of plan.towns) {
      const b = townOf(snap, town.id).buildings;
      if (!b?.underway) continue;
      const {lots, ring} = underwayProjects(b);
      let u = 0;
      for (const lot of town.lots) {
        const [kind, name] = lot.kind.split(":");
        if (kind === "underway") seen.add(this.syncBuild(town, lot, name, lots[u++] ?? null));
        else if (kind === "house") seen.add(this.syncHouse(town, lot));
      }
      if (town.wall && town.wallUnderway) seen.add(this.syncWall(town, ring));
    }
    for (const w of [...this.works.values()]) if (!seen.has(w.key) && !this.keepFinishing(w, plan)) this.retire(w);
    for (const key of [...this.designs.keys()]) if (!seen.has(key)) this.designs.delete(key);
  }

  /**
   * Command. A building or the wall that the sim has finished while someone can see the builders' work on it is not drawn whole at once: its work is kept (the sim's labour counts as all paid) until the
   * builders have laid the last block by hand, and then the lot or the wall is drawn as finished. Nobody in sight: the work ends and the repaint draws it whole at once.
   * @param {object} w @param {{towns: object[]}} plan @returns {boolean} whether the work is kept
   */
  keepFinishing(w, plan) {
    if (w.kind === "change" || w.dead || w.laid >= w.ops.length) return false;
    const town = plan.towns.find(t => t.id === w.townId);
    const finished = w.kind === "build" ? !!town?.lots.some(l => rectOf(l) === w.rect && !l.kind.startsWith("underway")) : !!town?.wall && !town.wallUnderway && geoKey(town) === w.geo;
    if (!finished || !this.rt.sitecrews.sees(w.ops[w.laid])) return false;
    Object.assign(w, {finishing: true, finishDays: w.project?.daysTotal || 1, project: null, pct: 100});
    return true;
  }

  /** Query. The baseline plan's lot at the same footprint as a live lot, or undefined. */
  baseLot(townId, lot) { return this.rt.base.towns.find(t => t.id === townId)?.lots.find(l => rectOf(l) === rectOf(lot)); }

  /** Command. A new work with the next version number; its look is the one the world shows. */
  make(fields) {
    const w = {version: ++this.version, why: null, dead: false, ...fields};
    w.seenLook = this.lookOf(w);
    this.works.set(w.key, w);
    return w;
  }

  /** Command. A work ends without being finished (its lot or ring changed): its crew puts down what it carries. */
  retire(w) { w.dead = true; this.works.delete(w.key); }

  /** Command. The lot of a building under way: a work with the amount the world shows, kept while the same project stands on it. @returns {string} the key */
  syncBuild(town, lot, name, project) {
    const key = lotKey(lot), pct = Number(lot.kind.split(":")[2]), w = this.works.get(key);
    if (w?.kind === "build" && w.name === name && w.rect === rectOf(lot)) { Object.assign(w, {project, pct, town}); return key; }
    if (w) this.retire(w);
    const model = modelOf(town, lot, name), base = this.baseLot(town.id, lot);
    this.make({key, kind: "build", townId: town.id, rect: rectOf(lot), name, model, ops: model.blocks, laid: placedAt(model.blocks.length, pct), project, pct, town, fromBase: base?.kind === lot.kind && !this.rt.live.applied.has(key)});
    return key;
  }

  /** Command. A house: its design is what the world shows; when the household's drawing differs from it, a change of design is made. @returns {string} the key */
  syncHouse(town, lot) {
    const key = lotKey(lot), w = this.works.get(key), prior = w?.kind === "change" && w.rect === rectOf(lot) ? w : null, held = this.designs.get(key);
    if (w?.finishing) return key; // the builders are laying the last blocks of the building the sim has finished (keepFinishing)
    if (w?.kind === "build" && this.keepFinishing(w, {towns: [town]})) return key; // the sim has finished the house while hands are still laying it in view: the lot stays a site, no roof pops on
    const design = prior ? prior.target : held?.rect === rectOf(lot) ? held : this.firstDesign(town, lot);
    if (!prior) this.designs.set(key, design);
    if (w && !prior) this.retire(w);
    if (homeSigOf(design.lot) !== homeSigOf(lot)) this.startChange(key, town, lot, design, prior);
    return key;
  }

  /**
   * Query. The design the world shows of a house this registry has not seen before: the baseline's drawing when the lot is still as the generator drew it (the baseline has a house at that footprint
   * and live.js has never repainted the lot), else this plan's own (live.js is about to draw it whole, or has: there is nothing for builders to change).
   */
  firstDesign(town, lot) {
    const base = this.baseLot(town.id, lot), untouched = !this.rt.live.applied.has(lotKey(lot));
    return base?.kind === "house" && untouched ? {town: this.rt.base.towns.find(t => t.id === town.id), lot: base, rect: rectOf(lot)} : {town, lot, rect: rectOf(lot)};
  }

  /** Command. Makes the change from what the world shows (the held design, or the state a change in progress reached) to the household's new drawing; nothing to do when the two are the same blocks. */
  startChange(key, town, lot, design, prior) {
    const from = prior ? shownAfter(prior.from, prior.ops, prior.laid) : designOf(put => drawLot(put, design.town, design.lot)), to = designOf(put => drawLot(put, town, lot)), ops = changeOps(from, to);
    if (prior) this.retire(prior);
    const target = {town, lot, rect: rectOf(lot)};
    if (!ops.length) { this.designs.set(key, target); return; }
    this.make({key, kind: "change", townId: town.id, rect: rectOf(lot), from, ops, laid: 0, target, workDays: 0, lastClock: this.rt.clock, project: null, pct: 0, town, fromBase: false});
  }

  /** Command. The ring of a town under way: a work over the wall's lay order, kept while the wall is drawn from the same geometry. @returns {string} the key */
  syncWall(town, ring) {
    const key = wallKey(town.id), geo = geoKey(town), pct = town.wallPct ?? 0, w = this.works.get(key);
    if (w?.kind === "wall" && w.geo === geo) { Object.assign(w, {project: ring, pct, town}); return key; }
    if (w) this.retire(w);
    const model = wallLayModel(town, this.rt.ground), base = this.rt.base.towns.find(t => t.id === town.id);
    this.make({key, kind: "wall", townId: town.id, geo, model, ops: liftWallBlocks(model.blocks, town, this.rt.ground), laid: wallLaidAt(model.total, town.wallStage ?? 1, town.wallPct), project: ring, pct, town,
      fromBase: !!base?.wallUnderway && geoKey(base) === geo && base.wallPct === town.wallPct && base.wallStage === town.wallStage && !this.rt.live.applied.has(key)});
    return key;
  }

  /** Query. The work of a lot or the wall by its key (a lot's key is lotKey, the wall's is wallKey), or undefined. */
  get(key) { return this.works.get(key); }

  /**
   * Query. The part of a work's picture that is not its laid blocks, as a string: live.js repaints the lot (or the wall) when this changes and not when blocks are laid.
   * @param {object} w @returns {string}
   */
  lookOf(w) {
    if (w.kind === "build") return scaffoldKey(w.model, w.laid);
    if (w.kind === "wall") return String(Math.floor(wallSpan(w.model, w.town, w.laid) * WALL_LOOK_STEPS));
    return "";
  }

  /** Command. Draws a lot as its work says (the laid blocks of a lot under way, the state a change of design has reached), or whole when it has no work. @param {Function} put @param {object} town @param {object} lot @param {object|null} [ground] - makeGround result: a lot at its own level on the varied land gets its footing with it (paint.js paintLot) */
  paintLot(put, town, lot, ground = null) {
    const w = this.works.get(lotKey(lot));
    if (w?.kind === "build") drawLot(put, town, w.finishing ? {...lot, kind: `underway:${w.name}:${w.pct}`} : lot, ground, w.opsOwn ? w.ops.slice(0, w.laid) : w.laid); // a finished building the builders have not finished laying is still drawn as the site
    else if (w?.kind === "change") paintChange(put, w.from, w.ops, w.laid);
    else drawLot(put, town, lot, ground);
  }

  /**
   * Command. One op is done: the block goes into the world (or out of it) without recording an edit, the count goes up. The ops of a work are done in order, because the count is the picture: asking
   * for another throws. A hole of the Mender's that this fills is closed.
   * @param {object} w @param {number[]} op - the work's next op @param {boolean} [inWorld] - a builder's own verb (placeBlock) has already put the block into the world: only the count and the bookkeeping go on
   */
  put(w, op, inWorld = false) {
    if (w.ops.indexOf(op) < w.laid && w.ops.includes(op)) return; // skipDone already passed it (the world showed it): a builder in flight with it has nothing left to do
    if (w.ops[w.laid] !== op) throw new Error(`frontier works: ${w.key} lays its ops in order (asked for ${w.ops.indexOf(op)}, the next is ${w.laid})`);
    const [x, y, z, id, take] = op, set = take ? 0 : id;
    if (!inWorld) this.rt.live.fill(x, y, z, set);
    this.rt.mender.filled(x, y, z, set);
    w.laid++;
    this.afterLay(w);
  }

  /**
   * Command. A builder's verb refused the next op (no place to stand, nothing to place it against, something in the way): the op goes to the end of the list, so the builders go on with the next one the player's rules allow.
   * The list is copied the first time (it is the model's, shared). Only an op not yet laid moves. @param {object} w @param {number[]} op
   */
  defer(w, op) {
    const i = w.ops.indexOf(op);
    if (i < w.laid) return;
    if (!w.opsOwn) { w.ops = [...w.ops]; w.opsOwn = true; }
    w.ops.splice(i, 1); w.ops.push(op);
  }

  /**
   * Command. A deferred op woke (a block changed near it): it goes back into the list to be laid in its turn by height, before the first op not yet laid that is higher than it (a roof is laid from the eaves up).
   * Only an op not yet laid moves, and never in front of an op a builder carries (the list is laid in order: a builder in flight sets its ops in list order). @param {object} w @param {number[]} op @param {number[][]} inFlight - ops in builders' hands
   * @example works.undefer(w, [5, 43, 9, id], []) // ops [.., [5, 44, 9, id]] not yet laid: the op goes in front of the 44 row
   */
  undefer(w, op, inFlight = []) {
    const i = w.ops.indexOf(op);
    if (i < w.laid) return;
    if (!w.opsOwn) { w.ops = [...w.ops]; w.opsOwn = true; }
    w.ops.splice(i, 1);
    const from = Math.max(w.laid, ...inFlight.map(o => w.ops.indexOf(o) + 1));
    const above = w.ops.findIndex((o, k) => k >= from && o[1] > op[1]);
    w.ops.splice(above < 0 ? w.ops.length : above, 0, op);
  }

  /** Command. The count went up: a finished change hands its design to the world; a lot or the wall is repainted when its look changed, or when it is no longer the baseline's picture. */
  afterLay(w) {
    if (w.kind === "change" && w.laid >= w.ops.length) { this.designs.set(w.key, w.target); this.works.delete(w.key); this.rt.live.rediff(); return; }
    if (w.finishing && w.laid >= w.ops.length) { this.works.delete(w.key); this.rt.live.rediff(); return; } // the last block of a finished building: it is drawn as the finished building now
    const look = this.lookOf(w), leaving = w.fromBase;
    w.fromBase = false;
    if (look !== w.seenLook || leaving) { w.seenLook = look; this.rt.live.rediff(); }
  }

  /** Command. Passes the ops the world already shows (a bed's other half the cascade took, a block the player put back): their count goes up without a trip. */
  skipDone(w) {
    const world = this.rt.g.world;
    let moved = false;
    while (w.laid < w.ops.length && alreadyDone(w.ops[w.laid], world.getBlock(w.ops[w.laid][0], w.ops[w.laid][1], w.ops[w.laid][2]))) { w.laid++; moved = true; }
    if (moved) this.afterLay(w);
  }

  /**
   * Query. The jobs the builders have in works: one for each work with ops left, in the order builders are given them (the wall, then buildings, then changes of houses). A job has the shape
   * mend.js jobs() describes, with `ordered: true` (ops are laid in their order), `dead()` (the work was replaced: the crew puts down what it carries and places nothing), `focus(left)` (where the next op is) and `tick`.
   * @returns {Array<object>}
   */
  jobs() {
    const order = {wall: 0, build: 1, change: 2}, out = [];
    for (const w of [...this.works.values()].sort((a, b) => order[a.kind] - order[b.kind])) {
      this.skipDone(w);
      if (w.laid < w.ops.length) out.push(this.jobOf(w));
    }
    return out;
  }

  /** Query. The job of one work (see jobs). */
  jobOf(w) {
    const finishing = (crew, frac) => { // the sim has finished it: the hands go on at the pace the sim paid (a builder-day of the project's own days), from where they stood at the day's start
      const day = Math.floor(this.rt.clock); if (w.dayBase?.day !== day) w.dayBase = {day, laid: w.laid};
      return Math.min(1, (w.dayBase.laid + crew * (w.ops.length / w.finishDays) * builderShare(frac)) / w.ops.length);
    };
    const share = w.finishing ? finishing : w.kind === "change" ? (crew, frac, now = frac) => opsDone(w.ops.length, w.workDays + crew * Math.max(0, builderShare(frac) - builderShare(now))) / w.ops.length : (crew, frac) => labourShare(w.project, w.pct, crew, frac);
    return {kind: w.kind, ordered: true, key: `${w.key}#${w.version}`, townId: w.townId, project: w.project, pct: w.pct, w,
      remaining: () => w.ops.slice(w.laid), placed: () => w.laid, put: (op, inWorld) => this.put(w, op, inWorld), defer: op => this.defer(w, op), undefer: (op, inFlight) => this.undefer(w, op, inFlight), canPut: op => w.ops[w.laid] === op, indexOf: op => w.ops.indexOf(op), dead: () => w.dead,
      share, stalled: crew => this.stall(w, crew), tick: (crew, clock) => this.tick(w, crew, clock), words: left => this.words(w, left)};
  }

  /** Command. A change of a house earns builder days for the builders at work on it since the last look (none while it is stalled); the others earn nothing here (the sim's labour pays them). */
  tick(w, crew, clock) {
    if (w.kind !== "change") return;
    if (!w.why) w.workDays += crew * Math.max(0, builderDays(w.lastClock, clock));
    w.lastClock = clock;
  }

  /**
   * Command. Why the work has nobody working on it now, or null: no builders (the town has none free for it), the sim's own reason for a project (no planks, no builder knows how), or no stock of the
   * good the next block is made of. Kept on the work for the click card.
   * @param {object} w @param {number} crew - builders on it @returns {string|null}
   */
  stall(w, crew) {
    let why = null;
    if (w.kind === "change") why = crew === 0 ? "no builders" : this.noMaterial(w);
    else why = w.project?.stalled ?? (crew === 0 ? "no builders" : null);
    w.why = why;
    return why;
  }

  /** Query. "no planks" / "no stone" when the town's store has none of the good the next block to set is made of (taking a block out needs none), else null. */
  noMaterial(w) {
    const op = w.ops[w.laid];
    if (!op || op[4]) return null;
    const good = goodForName(BLOCKS[op[3]].name), have = this.rt.state ? townOf(this.rt.state.snap, w.townId).stock[good] ?? 0 : 0; // no snapshot yet: nothing in stock
    return have < UNITS_PER_BLOCK ? `no ${GOOD_WORDS[good]}` : null;
  }

  /** Query. The words a click card says of a work: what it is, how far it is, and why nothing happens when nothing does. @param {object} w @param {number} left - ops left */
  words(w, left) {
    const total = w.ops.length, what = w.kind === "wall" ? "Building the town wall" : w.kind === "build" ? `Building ${buildingName(w.name)}` : "Changing a house for the household as it is now";
    const labour = w.project ? `${w.project.daysDone} of ${w.project.daysTotal} labour days done` : w.kind === "change" ? `${w.workDays.toFixed(1)} builder days worked` : "not begun";
    return `${what}: ${total - left} of ${total} blocks laid; ${labour}${w.why ? "; waiting: " + w.why : ""}.`;
  }

  /** Query. The lines a click card of a lot adds when builders are at work on it (none otherwise). @param {{x0: number, z0: number}} lot @returns {string[]} */
  cardLines(lot) {
    const w = this.works.get(lotKey(lot));
    return w ? [this.words(w, w.ops.length - w.laid)] : [];
  }
}
