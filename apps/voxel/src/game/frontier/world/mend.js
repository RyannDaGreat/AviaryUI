/**
 * Damage to houses, workshops, venues and the town wall, as the Frontier town learns of it. A hole is a fact of the world the moment a force removes a block of a finished building or of
 * the wall (the player digging, an explosion, fire, a storm: world.setBlock with record = true on a cell the finished model holds a block at). The world layer does NOT compare the world with
 * the models any more: nothing the town's own painters do (crops, yard piles, meals, doors opening) is ever a loss. The sim does not know of a hole until a person has seen it (sight.js: near
 * enough, in the light, with a clear line) and has told the town: at the hall (the town sign on the square), or a builder, or after a night's sleep. Then the damage goes to the sim
 * (damage_building, naming the witness), the sim queues a mend project, and the crew (crew.js) puts the told blocks back as the project's labour is done.
 *
 * A HOUSE WITH A HOUSEHOLD, A WORKSHOP OR VENUE WITH WORKERS is the exception (mendrun.js): the hole is theirs; a witness who is not of the place walks to one of them to tell (`told` = they know), one of them mends it with the player's verbs from the crates of the place, and the sim and the builders are not asked.
 * Glossary: structure = a house, workshop or venue lot paired with the sim building on it, or the town's wall paired with its outermost ring; hole = a removed block of a structure's model;
 * witness = the first person who saw holes (they carry the news, `witness`); told = the holes the sim has been told of; job = a structure with told holes (crew.js works on it).
 * Every number here is invented, not approved by owner. A lot is paired with a building by order (the k-th house lot with the k-th standing house).
 */
import {townOf} from "./townof.js";
import {lostShare} from "./damage.js";
import {modelOf} from "./underway.js";
import {wallModel, wallSigOf} from "./wallmodel.js";
import {ringGeometry} from "./walls.js";
import {squareSpots, standLevel} from "./paint.js";
import {lotSig} from "./live.js";
import {labourShare} from "./crewmath.js";
import {firstWitness, SIGHT_RANGE, GUARD_FACTOR} from "./sight.js";
import {OPAQUE} from "../../blocks.js";

/** What world.getBlock returns for an empty cell. */
const AIR = 0;
/** Percent of the mend labor that counts as all done. */
const ALL_DONE = 100;
/** Cells in from the wall's outer edge that belong to the wall, its towers and its gate towers (walls.js WALL_DEPTH is not exported: the tallest tower is 4 cells deep). */
const WALL_BAND = 4;
/** Blocks a house's model reaches outside its lot box (the eaves): measured over every lot of every plan town (agents/.scratchpad/mend1/overhang.mjs), always 1. */
export const EAVE = 1;
/** Blocks from the town sign a person must be to tell the hall, and from a builder to tell the builder. */
const HALL_RANGE = 8, BUILDER_RANGE = 3;
/** Seconds between looks for a witness (and for the witness reaching someone to tell). */
export const NOTICE_EVERY = 1;
/** Blocks a person's evening spot may lie outside the box of the venue lot and still be "at" it: measured in town 1, the evening spots lie up to 2 outside the tavern box (agents/.scratchpad/mend3/scratch_v1.mjs); 4 is a margin, not approved by the owner. */
const EVENING_REACH = 4;

/**
 * Pure function. The standing buildings of a town and the lots they stand on, paired by order of appearance.
 * @param {{lots: Array<{kind: string}>}} planTown @param {{buildings: {list: Array<{id: number, kind: string, job: string|null, damage?: number}>}}} snapTown
 * @returns {Array<{lot: object, building: object, name: string}>} name = what the painter calls it ("house", "smith", "tavern")
 * @example pairBuildings({lots: [{kind: "house"}, {kind: "workplace:smith"}, {kind: "plot"}]}, {buildings: {list: [{id: 5, kind: "workplace", job: "smith"}, {id: 2, kind: "house", job: null}]}}).map(p => p.building.id) // [2, 5]
 */
export function pairBuildings(planTown, snapTown) {
  const used = new Map(), out = [];
  for (const lot of planTown.lots) {
    const [kind, what] = lot.kind.split(":");
    if (kind !== "house" && kind !== "workplace" && kind !== "venue") continue;
    const name = kind === "house" ? "house" : what, k = used.get(lot.kind) ?? 0;
    const mine = snapTown.buildings.list.filter(b => (kind === "house" ? b.kind === "house" : kind === "workplace" ? b.kind === "workplace" && b.job === what : b.kind === what));
    used.set(lot.kind, k + 1);
    if (mine[k]) out.push({lot, building: mine[k], name});
  }
  return out;
}

/**
 * Pure function. How far the mend of a building is, 0 to 100 (100 when it has no damage and no mend project).
 * @param {{id: number, damage?: number}} building @param {Array<{kind: string, mend: number|null, daysDone: number, daysTotal: number}>} progress
 * @example mendPercent({id: 3, damage: 0.2}, [{kind: "repair", mend: 3, daysDone: 1, daysTotal: 4}]) // 25
 * @example mendPercent({id: 3, damage: 0}, []) // 100
 */
export function mendPercent(building, progress) {
  const p = progress.find(q => q.kind === "repair" && q.mend === building.id);
  if (p) return p.daysTotal ? 100 * p.daysDone / p.daysTotal : 0;
  return building.damage > 0 ? 0 : ALL_DONE;
}

/** Pure function. "x,y,z" of a cell. @example cellKey(3, 41, -2) // "3,41,-2" */
export const cellKey = (x, y, z) => `${x},${y},${z}`;

/**
 * Command (mutates the structure's `holes`, `told` and `witness`). A block changed somewhere: when a force removed a block that belongs to the structure's finished model, it is a hole; when
 * someone put a block into a hole (the player mending it by hand), it is not one any more. Changes without `record` are the world's own painters and are never damage.
 *
 * @param {{index: Map<string, number>, holes: Map<string, number[]>, told: Set<string>, witness: {cells: Set<string>}|null}} s - a structure with its model index (cell -> block id)
 * @param {number} x @param {number} y @param {number} z @param {number} old - block id before @param {number} id - block id now @param {boolean} record - a real edit (digging, explosion, fire), not a painter
 * @returns {boolean} whether the structure's holes changed
 * @example const s = {index: new Map([["1,41,1", 5]]), holes: new Map(), told: new Set(), witness: null}; blockChanged(s, 1, 41, 1, 5, 0, true); s.holes.size // 1
 * @example blockChanged(s, 1, 41, 1, 5, 0, false) // false (a painter, not a force)
 */
export function blockChanged(s, x, y, z, old, id, record) {
  const key = cellKey(x, y, z), modelId = s.index.get(key);
  if (!record || modelId === undefined || old === id) return false;
  if (id === AIR && old !== AIR) { s.holes.set(key, [x, y, z, modelId]); return true; }
  if (s.holes.delete(key)) { s.told.delete(key); s.witness?.cells.delete(key); return true; } // somebody put a block back by hand
  return false;
}

/**
 * Pure function. Which hole cells to put back first: the told holes in the model's laying order (lowest and supporting first).
 * @param {number[][]} order - the model's blocks [x, y, z, id] in laying order @param {Map<string, number[]>} holes @param {Set<string>} told
 * @returns {number[][]} [x, y, z, id]
 * @example repairOrder([[0, 41, 0, 5], [0, 42, 0, 5], [1, 41, 0, 5]], new Map([["0,42,0", [0, 42, 0, 5]], ["0,41,0", [0, 41, 0, 5]]]), new Set(["0,42,0", "0,41,0"])).map(b => b[1]) // [41, 42]
 */
export const repairOrder = (order, holes, told) => order.filter(b => holes.has(cellKey(b[0], b[1], b[2])) && told.has(cellKey(b[0], b[1], b[2])));

export class Mender {
  /** @param {object} rt - the FrontierRuntime (g.world, live.put, sim.command, avatars, state, clock, ground) */
  constructor(rt) {
    this.rt = rt; this.structs = new Map(); this.holeKeys = new Set();
    rt.g.world.on("block", (x, y, z, old, id, record) => this.onBlock(x, y, z, old, id, record));
    rt.live.keeps = (x, y, z) => this.holeKeys.has(cellKey(x, y, z)); // the painters leave open holes alone: a repaint of the lot must not mend damage for free
  }

  /** Command. Rebuilds the set of every open hole's cell key (what the painters are told to leave alone) from the structures. */
  syncHoles() { this.holeKeys = new Set([...this.structs.values()].flatMap(s => [...s.holes.keys()])); }

  /**
   * Command. A new state arrived: the structures of the live plan (a structure whose lot changed, or whose building left the list, is forgotten with its holes: a ruin is not mended hole by hole).
   * @param {object} plan - live plan @param {object} snap - newest snapshot
   */
  refresh(plan, snap) {
    const next = new Map();
    for (const planTown of plan.towns) {
      const snapTown = townOf(snap, planTown.id);
      if (!snapTown?.buildings?.list) continue;
      for (const found of pairBuildings(planTown, snapTown)) {
        const key = `${planTown.id}:lot:${found.lot.x0},${found.lot.z0}`, sig = lotSig(found.lot) + found.name, old = this.structs.get(key);
        const bound = old?.boundId === undefined ? found.building : snapTown.buildings.list.find(b => b.id === old.boundId); // once the town was told, the sim's project belongs to that very building: pairing by order must not move it to another house
        const pair = bound ? {...found, building: bound} : found;
        next.set(key, old?.sig === sig && bound ? Object.assign(old, {planTown, snapTown, pair}) : this.carry(old, this.fresh({key, sig, kind: "lot", planTown, snapTown, pair})));
      }
      const ring = snapTown.buildings.list.filter(b => b.kind === "ring").at(-1);
      if (ring && planTown.wall && !planTown.wallUnderway) {
        const key = `${planTown.id}:wall`, sig = wallSigOf(planTown), old = this.structs.get(key);
        next.set(key, old?.sig === sig ? Object.assign(old, {planTown, snapTown, pair: {building: ring}}) : this.carry(old, this.fresh({key, sig, kind: "wall", planTown, snapTown, pair: {building: ring}})));
      }
    }
    for (const [key, old] of this.structs) { // pairing is by order of appearance: a lot that lost its building in the list for a day still stands in the world with its holes, so a hole is never lost with the pairing
      const planTown = plan.towns.find(t => t.id === old.planTown.id), lot = old.kind === "lot" && planTown?.lots.find(l => l.x0 === old.pair.lot.x0 && l.z0 === old.pair.lot.z0 && l.kind === old.pair.lot.kind);
      if (!next.has(key) && old.holes.size && lot) next.set(key, Object.assign(old, {planTown, snapTown: townOf(snap, planTown.id)}));
    }
    this.structs = next;
    this.syncHoles(); // a structure forgotten (its lot was redesigned) lets the painters draw its cells again
  }

  /** Command. A structure record with empty books. */
  fresh(s) { return {...s, holes: new Map(), told: new Set(), witness: null, awaiting: null, model: null, index: null}; }

  /**
   * Command. The structure's drawing changed (its lot or the wall was redrawn: a new design, a new gate): the holes of the old record that the new model still has the same block at stay holes
   * (a redraw must not mend damage for free, the painters leave them alone); holes where the new design differs are gone, that part was rebuilt by the redraw.
   * @param {object|undefined} old - the record that is replaced @param {object} s - the new record @returns {object} s
   */
  carry(old, s) {
    if (!old?.holes.size) return s;
    this.modelOf(s);
    const changing = s.kind === "lot" && this.rt.works.works.get(`lot:${s.pair.lot.x0},${s.pair.lot.z0}`)?.kind === "change"; // a house the builders are changing: a redraw lays nothing, so every hole the new design still has a block for stays a hole (the builders lay the new block there)
    for (const [k, h] of old.holes) {
      const now = s.index.get(k);
      if (now === h[3] || (changing && now !== undefined)) { s.holes.set(k, [h[0], h[1], h[2], now]); if (old.told.has(k)) s.told.add(k); }
    }
    if (s.holes.size) Object.assign(s, {boundId: old.boundId, placedN: old.placedN, witness: old.witness, awaiting: old.awaiting});
    return s;
  }

  /** Query. The structure's model (blocks in laying order and a cell index), made when first needed. */
  modelOf(s) {
    if (!s.model) {
      const blocks = s.kind === "wall" ? wallModel(s.planTown, {}).blocks : modelOf(s.planTown, s.pair.lot, s.pair.name).blocks;
      s.model = blocks; s.index = new Map(blocks.map(b => [cellKey(b[0], b[1], b[2]), b[3]]));
    }
    return s.model;
  }

  /** Query. Whether the cell (x, z) can belong to the structure (a cheap test before the model is made). */
  covers(s, x, z) {
    if (s.kind === "lot") { const l = s.pair.lot; return x >= l.x0 - EAVE && x <= l.x1 + EAVE && z >= l.z0 - EAVE && z <= l.z1 + EAVE; } // the eaves count: a missing roof block is a hole
    const d = ringGeometry(s.planTown).depth(x, z);
    return d >= 0 && d < WALL_BAND;
  }

  /** Command. A block changed in the world (world "block" listener): a removal by a force becomes a hole of the structure it was part of. */
  onBlock(x, y, z, old, id, record) {
    if (!record) return;
    for (const s of this.structs.values()) {
      if (!this.covers(s, x, z)) continue;
      this.modelOf(s);
      if (!blockChanged(s, x, y, z, old, id, record)) continue;
      const key = cellKey(x, y, z);
      if (s.holes.has(key)) { this.holeKeys.add(key); s.boundId ??= s.pair.building.id; } else this.holeKeys.delete(key);
      if (!s.holes.size) s.boundId = undefined;
    }
  }

  /**
   * Query. The people whose place the structure is, who mend it: the people who live in a house; the people who work at a workshop or venue (their places.workLot is the lot). None for the wall (it has no owner)
   * and for a workshop or venue nobody works at. @returns {object[]} people (sim)
   */
  householdOf(s) {
    if (s.kind !== "lot" || !this.rt.avatars.householdsOf) return [];
    const l = s.pair.lot;
    if (s.pair.name === "house") {
      const av = this.rt.avatars.householdsOf(s.planTown), lot = [...av.keys()].find(k => k.x0 === l.x0 && k.z0 === l.z0);
      return lot ? av.get(lot) : [];
    }
    const worksHere = e => e.town.id === s.planTown.id && e.places.workLot?.x0 === l.x0 && e.places.workLot.z0 === l.z0 && e.places.workLot.kind === l.kind;
    const workers = [...this.rt.avatars.entries.values()].filter(worksHere).map(e => e.person);
    if (workers.length || !l.kind.startsWith("venue:")) return workers;
    const near = p => p && p[0] >= l.x0 - EVENING_REACH && p[0] <= l.x1 + EVENING_REACH && p[1] >= l.z0 - EVENING_REACH && p[1] <= l.z1 + EVENING_REACH;
    return [...this.rt.avatars.entries.values()].filter(e => e.town.id === s.planTown.id && near(e.places.evening)).map(e => e.person); // nobody works at a venue: the people who use it (who spend their evenings there) are its menders, the nearest free one mends it
  }

  /** Query. The told holes of a structure in laying order (lowest and supporting first): [x, y, z, id]. */
  openOrder(s) { return repairOrder(this.modelOf(s), s.holes, s.told); }

  /** Query. The structures that have holes the town has not been told of yet. */
  untold() { return [...this.structs.values()].filter(s => [...s.holes.keys()].some(k => !s.told.has(k))); }

  /**
   * Query. Residents of a town who are out of doors now, with where they stand: the people who could see a hole (the sleeping, those indoors and babies in arms are not).
   * @returns {Array<{id: number, name: string, job: string, x: number, y: number, z: number, guard: boolean}>}
   */
  outdoors(planTown) {
    const rt = this.rt, tod = rt.timeOfDay(), out = [];
    for (const person of rt.state.people[planTown.id] ?? []) {
      const at = rt.avatars.placeAt(rt.avatars.entry(person, planTown), tod); // a resident who cannot be placed is a bug of the avatars: it fails loudly (systems.js reports it once) instead of being skipped here
      if (at.hidden || at.doing === "is asleep") continue;
      out.push({id: person.id, name: person.name, job: person.job, x: at.x, y: standLevel(planTown, rt.ground, at.x, at.z) + 1, z: at.z, guard: person.job === "guard"});
    }
    return out;
  }

  /** Query. The world's light 0..1 at a cell, and whether a cell blocks sight (the readers the sight test takes). */
  lightAt = (x, y, z) => this.rt.avatars.acts.seeLightAt(x, y, z); // as a witness sees it: no draw floor, null while no job has lit the section (sight.js canSee: not seen yet)
  opaqueAt = (x, y, z) => OPAQUE[this.rt.g.world.getBlock(x, y, z)] === 1;

  /**
   * Command. One look (every NOTICE_EVERY seconds): structures with untold holes get a witness when a person out of doors sees one; a witness who has reached the hall, a builder, or the next
   * morning tells the town (the damage goes to the sim, naming them). Costs: only structures with holes are looked at, and only people near the holes are tested for a line of sight.
   * @returns {Promise<void>}
   */
  async notice() {
    const rt = this.rt, sends = [];
    for (const s of this.untold()) {
      if (!s.witness) this.findWitness(s);
      else if (this.householdOf(s).length) continue; // a house with a household: the household is told by a walk to one of them (mendrun.js), and the town's builders are not asked
      else if (this.reaches(s)) sends.push(this.tell(s));
    }
    await Promise.all(sends);
  }

  /** Command. Looks for the first person out of doors who sees an untold hole of the structure; they become the witness (they carry the news). */
  findWitness(s) {
    const holes = [...s.holes].filter(([k]) => !s.told.has(k)).map(([, h]) => h), who = this.outdoors(s.planTown);
    const near = who.filter(p => holes.some(h => Math.hypot(p.x - h[0], p.z - h[2]) < SIGHT_RANGE * GUARD_FACTOR + 1)); // nobody further sees anything (sight.js, a guard sees furthest); the flat distance is the cheap test, first
    const w = firstWitness(near, holes.map(h => h.slice(0, 3)), this.lightAt, this.opaqueAt);
    if (!w) return;
    const person = near.find(p => p.id === w.id);
    s.witness = {id: w.id, name: person.name, cells: new Set(w.cells.map(c => cellKey(...c))), day: Math.floor(this.rt.clock), clock: this.rt.clock, where: where(s, w.cells)};
    this.rt.avatars.notes?.set(w.id, `has seen ${s.witness.where} ${this.householdOf(s).length ? "and will tell the household" : "and is on the way to tell the town"}`);
  }

  /** Query. Whether the witness of a structure has reached someone to tell: the hall, a builder, or it is a day later (the news was told in the town's evening). */
  reaches(s) {
    const rt = this.rt, w = s.witness, person = (rt.state.people[s.planTown.id] ?? []).find(p => p.id === w.id);
    if (!person) { s.witness = null; return false; } // they left or died carrying it: somebody else will see it
    if (Math.floor(rt.clock) > w.day) return true;
    const e = rt.avatars.entry(person, s.planTown), at = rt.avatars.placeAt(e, rt.timeOfDay()), [sx, sz] = squareSpots(s.planTown, Object.keys(s.planTown.stock)).sign;
    if (Math.hypot(at.x - sx, at.z - sz) <= HALL_RANGE) return true;
    return this.outdoors(s.planTown).some(p => p.job === "builder" && p.id !== w.id && Math.hypot(at.x - p.x, at.z - p.z) <= BUILDER_RANGE);
  }

  /** Command. The witness tells the town: the cells they saw (and that are still holes) become told, and the damage goes to the sim, naming them. */
  tell(s) {
    const w = s.witness, cells = [...w.cells].filter(k => s.holes.has(k) && !s.told.has(k));
    s.witness = null; this.rt.avatars.notes?.delete(w.id);
    if (!cells.length) return Promise.resolve();
    for (const k of cells) s.told.add(k);
    const lost = lostShare(cells.length, this.modelOf(s).length), d = s.pair.building.damage || 0;
    s.awaiting = {sentTotal: d + lost}; s.boundId = s.pair.building.id;
    return this.rt.sim.command({kind: "damage_building", town: s.planTown.id, id: s.pair.building.id, lost, by: w.id});
  }

  /** Command. Somebody other than the Mender put a block into a cell (the builders of a change of design): when the cell was a hole of the model's own block, the hole is closed. */
  filled(x, y, z, id) {
    const key = cellKey(x, y, z);
    for (const s of this.structs.values()) {
      const h = s.holes.get(key);
      if (!h || h[3] !== id) continue;
      s.holes.delete(key); s.told.delete(key); s.witness?.cells.delete(key); this.holeKeys.delete(key);
      if (!s.holes.size) s.boundId = undefined;
    }
  }

  /**
   * Query. The structures with told holes: the work for the crew (crew.js). A job is `{kind: "repair", ordered: false, key, townId, project, pct, remaining(), placed(), put(block), canPut(), share(crew, dayFrac), stalled(crew)}`:
   * `remaining()` = told holes still open, in repair order; `placed()` = blocks the crew has put back of the told ones; `share` = the share of the job the sim's labour has paid for (crewmath.js labourShare);
   * `project` = the sim's project view ({daysDone, daysTotal, stalled, ready ...}) or null while the sim's answer has not arrived; `pct` = labor done of it (0..100).
   * @returns {Array<object>}
   */
  jobs() {
    const out = [];
    for (const s of this.structs.values()) {
      if (!s.told.size || this.householdOf(s).length) continue; // a household's hole is its own (mendrun.js)
      const b = s.pair.building, progress = s.snapTown.buildings.progress ?? [], d = b.damage || 0;
      if (s.awaiting) { if (d + 1e-9 < s.awaiting.sentTotal) continue; s.awaiting = null; } // the sim has not answered yet
      const project = progress.find(p => p.kind === "repair" && p.mend === b.id) ?? null, pct = project || d > 0 ? mendPercent(b, progress) : ALL_DONE;
      const missing = repairOrder(this.modelOf(s), s.holes, s.told);
      if (!missing.length) { s.told.clear(); s.placedN = 0; if (!s.holes.size) s.boundId = undefined; continue; }
      out.push({kind: "repair", ordered: false, key: s.key, townId: s.planTown.id, project, pct, s,
        remaining: () => missing.filter(b => s.holes.has(cellKey(b[0], b[1], b[2]))), placed: () => s.placedN ?? 0, put: (block, inWorld) => this.place(s, block, inWorld), canPut: () => true,
        share: (crew, dayFrac) => labourShare(project, pct, crew, dayFrac), stalled: () => project?.stalled ?? null, dead: () => false,
        words: left => `${left} told block${left === 1 ? "" : "s"} still to set; the sim's mend: ${project ? `${project.daysDone} of ${project.daysTotal} labour days done${project.stalled ? ", stalled: " + project.stalled : ""}` : "done"}.`});
    }
    return out;
  }

  /** Command. A told hole is filled (by the crew, or at once when nobody watches): the block goes into the world without recording an edit, and the hole is gone. */
  place(s, [x, y, z, id], inWorld = false) {
    if (!inWorld) this.rt.live.fill(x, y, z, id); // inWorld: a builder's own verb has put it there already
    const key = cellKey(x, y, z);
    s.holes.delete(key); s.told.delete(key); this.holeKeys.delete(key);
    s.placedN = (s.placedN ?? 0) + 1; // blocks put back of the told ones: the crew measures the sim's labour against this
  }
}

/** Pure function. Words for where holes are, "a hole in the north wall of the house" is not known to the code; this says what it can: how many blocks and which structure. @example where({kind: "wall"}, [[1, 42, 0]]) // "a hole in the town wall" */
function where(s, cells) {
  const n = cells.length, what = s.kind === "wall" ? "the town wall" : s.pair.name === "house" ? "a house" : "the " + s.pair.name;
  return `${n === 1 ? "a hole" : n + " blocks gone"} in ${what}`;
}
