/**
 * Keeps the blocks and signs of the Frontier world in step with the running sim. The terrain generator (terrain.js) only knows the year-100
 * plan (plan.js); when the sim moves on, this compares the live plan (layout.js worldPlan of the newest snapshot) with that baseline and
 * repaints what differs: lots (a house built, a workshop ruined), stock piles (heights follow stock) and the wall, through the same painter
 * the generator uses, written with `record = false` so nothing becomes a player edit and nothing is saved. A column that loads (or loads
 * again) after a change is repainted from the same list, so a town never shows an old state.
 *
 * Glossary: baseline = the plan the generator draws (plan.js); live plan = the plan of the newest snapshot; item = one repaintable thing
 * (a lot, a pile, a town's wall, a road segment) with its rectangle and a paint function; dirty item = one whose live drawing differs from the baseline.
 */
import {foundedItems, foundedRoadItems} from "./founded.js";
import {paintWall} from "./walls.js";
import {isTrodden, paintLot, paintPile, paintRoadCell, pileHeight, stepOf, squareSpots, spotY, idOf, levelOf, onGround} from "./paint.js";
import {layOrder, stageOf} from "./roadwork.js";
import {homeSig} from "./layout.js";

/** Items repainted per game step: a repaint writes about a thousand blocks, and each write schedules a remesh, so a year jump spreads over frames. */
const ITEMS_PER_STEP = 4;
/** Tallest pile a repaint clears first, so a shrinking pile loses its top (paint.js pileHeight of the largest stock the sim can hold is far under this). */
const PILE_CLEAR = 16;

/** Pure function. Signature of a lot: what stands on it and where. @example lotSig({kind: "house", x0: 1, z0: 2, x1: 7, z1: 8, face: "s"}) // "house@1,2,s" */
export const lotSig = l => `${l.kind}@${l.x0},${l.z0},${l.face}${l.home ? "|" + homeSig(l.home) : ""}`;

/**
 * Pure function. What a lot's repaint item shows apart from the blocks the builders lay: the signature without the percent of a lot under way (the laid count says how much stands, works.js).
 * @example lotLook({kind: "underway:house:37", x0: 1, z0: 2, x1: 7, z1: 8, face: "s"}) // "underway:house@1,2,s"
 * @example lotLook({kind: "house", x0: 1, z0: 2, x1: 7, z1: 8, face: "s"}) // "house@1,2,s"
 */
export const lotLook = l => lotSig({...l, kind: l.kind.replace(/^(underway:[^:]+):\d+$/, "$1")});

/** Pure function. What the repaint item of a wall shows, apart from the blocks the builders lay of a wall under way: size, state, guards and gates (the ring project's stage and percent only matter while it is under way). @example wallLook({id: 0, wall: 30, wallUnderway: false, guards: 2, gates: []}) // "30falsetrue[]" */
export const wallLook = t => `${t.wall}${t.wallUnderway}${t.guards > 0}${JSON.stringify(t.gates)}`;

/**
 * Pure function. The repaint items where a live town plan differs from its baseline (or is one that was changed before, so it must go back):
 * changed or new lots, lots that vanished (painted as empty plots), piles whose height changed, and the wall.
 *
 * @param {object} base - baseline plan town @param {object} live - live plan town @param {string[]} goods - the sim's goods in order @param {object} ground - makeGround result (the wall is not drawn across roads)
 * @param {Set<string>} [touched] - ids of items painted away from the baseline earlier
 * @param {{get: Function, lookOf: Function, paintLot: Function}|null} [works] - the builders' works (works.js): a lot or wall under way, or a house being changed, is drawn as its laid count says
 * @returns {Array<{id: string, sig: string, isBase: boolean, rect: number[], paint: (put: Function) => void}>} rect = [x0, z0, x1, z1] in blocks, margins included; sig = what the item shows; isBase = it shows the baseline again
 * @example diffTown({lots: [{kind: "plot", x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}], stock: {}, cx: 0, cz: 0, square: [0, 0, 1, 1], wall: 0}, {lots: [{kind: "house", x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}], stock: {}, cx: 0, cz: 0, square: [0, 0, 1, 1], wall: 0}, [], null).length // 1
 */
export function diffTown(base, live, goods, ground, touched = new Set(), works = null) {
  const items = [], origin = l => `${l.x0},${l.z0}`, baseAt = new Map(base.lots.map(l => [origin(l), l])), liveAt = new Set(live.lots.map(origin));
  const pairs = [...live.lots.map(b => [baseAt.get(origin(b)), b]), ...base.lots.filter(a => !liveAt.has(origin(a))).map(a => [a, undefined])]; // a lot is the same lot where it stands (a building never moves, lotledger.js), whatever its place in the list
  for (const [a, b] of pairs) {
    const lot = b ?? {...a, kind: "plot"}; // a lot that vanished is painted as an emptied plot
    const same = a && b && lotSig(a) === lotSig(b), id = `lot:${lot.x0},${lot.z0}`, w = works?.get(id);
    const rect = [lot.x0 - 1, lot.z0 - 1, lot.x1 + 1, lot.z1 + 1];
    if (w) { // a lot under way, or a house being changed: the builders' laid count says what is drawn (works.js), and only a change of what is not blocks (the scaffold) repaints it
      if (!(same && w.fromBase) || touched.has(id)) items.push({id, sig: lotLook(lot) + (works.lookOf(w) ? "|" + works.lookOf(w) : ""), isBase: !!(same && w.fromBase), rect, paint: put => works.paintLot(put, live, lot, ground)});
      continue;
    }
    if (same && !touched.has(id)) continue;
    items.push({id, sig: lotSig(lot), isBase: !!same, rect, paint: put => paintLot(put, live, lot, ground)});
  }
  const spots = squareSpots(live, goods);
  for (const p of spots.piles) {
    const id = `pile:${p.at}`, h = pileHeight(live.stock[p.good] ?? 0), same = pileHeight(base.stock[p.good] ?? 0) === h;
    if (same && !touched.has(id)) continue;
    items.push({id, sig: String(h), isBase: same, rect: [p.at[0], p.at[1], ...stepOf(p)], paint: put => paintPile(put, p, live.stock[p.good] ?? 0, PILE_CLEAR)});
  }
  const wallId = `wall:${live.id}`, ww = works?.get(wallId), underwayAt = t => (t.wallUnderway ? `${t.wallStage}${t.wallPct}` : ""); // a wall that stands is drawn whole whatever the ring project does next
  const sameWall = wallLook(base) + underwayAt(base) === wallLook(live) + underwayAt(live) && (!ww || ww.fromBase);
  if (!sameWall || touched.has(wallId)) {
    const W = ww ? live.wall : Math.max(base.wall, live.wall), look = ww ? works.lookOf(ww) : underwayAt(live);
    items.push({id: wallId, sig: wallLook(live) + (look ? "|" + look : ""), isBase: sameWall, rect: [live.cx - W, live.cz - W, live.cx + W, live.cz + W], paint: put => paintWall(live.y === undefined ? put : onGround(put, ground), {...live, wall: W}, ground, ww ? {laid: ww.laid} : {})});
  }
  return items;
}

/**
 * Pure function. The repaint items where the live roads differ from the baseline roads (or were changed before): one item per road segment whose built flag changed,
 * so a road grows segment by segment. A cell shared by two segments is built when either is.
 *
 * @param {Array<{a: number, b: number, segs: Array<{built: number}>}>} baseRoads - baseline plan roads (the ground's indices are theirs)
 * @param {Array<{a: number, b: number, segs: Array<{built: number}>}>} liveRoads - live plan roads
 * @param {object} ground - makeGround result (segCells) @param {Set<string>} [touched] - ids of items painted away from the baseline earlier
 * @param {Map<string, {f: number, from: "a"|"b"}>} [work] - "road:ri:si" -> a crew at work on the stretch: share laid (0..1) and the end it starts at (roadwork.js)
 * @param {Map<string, {cells: Set<string>}>} [holes] - "road:ri:si" -> cells ("x,z") of the stretch that were dug up: only these are laid again, the rest of the stretch stays as it is
 * @returns {Array<{id: string, sig: string, isBase: boolean, rect: number[], paint: (put: Function) => void}>}
 * @example diffRoads([{a: 0, b: 1, segs: [{built: 0}]}], [{a: 0, b: 1, segs: [{built: 1}]}], {segCells: () => [{x: 5, z: 6, roads: [[0, 0]]}]})[0].id // "road:0:0"
 */
export function diffRoads(baseRoads, liveRoads, ground, touched = new Set(), work = new Map(), holes = new Map()) {
  const items = [];
  baseRoads.forEach((base, ri) => {
    const live = liveRoads.find(r => r.a === base.a && r.b === base.b);
    if (!live) return;
    base.segs.forEach((seg, si) => {
      const built = live.segs[si].built, id = `road:${ri}:${si}`, w = work.get(id), h = holes.get(id), same = built === seg.built && !w;
      if (same && !touched.has(id)) return;
      const cells = ground.segCells(ri, si), xs = cells.map(c => c.x), zs = cells.map(c => c.z);
      const builtAt = c => Math.max(...c.roads.map(([r, i]) => (r === ri && i === si ? built : (baseRoads[r].segs[i].built))));
      const mine = h && !built ? cells.filter(c => h.cells.has(`${c.x},${c.z}`)) : cells, order = layOrder(mine, seg, w?.from ?? "a"), laid = w ? Math.floor(w.f * order.length) : 0; // a stretch with holes: only the holes are worked
      const stage = new Map(order.map((c, rank) => [c, stageOf(rank, laid)])), crewed = !!w || (h && !built);
      items.push({id, sig: `${built}|${crewed ? laid : "-"}|${h && !built ? order.length : "-"}`, isBase: same, rect: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], paint: put => {
        for (const c of cells) {
          const s = crewed && stage.has(c) ? stage.get(c) : null, others = Math.max(...c.roads.filter(([r, i]) => !(r === ri && i === si)).map(([r, i]) => baseRoads[r].segs[i].built), 0);
          if (s === null) paintRoadCell(put, ground, c, h && !built ? 1 : builtAt(c)); // not worked on: as the sim says (a stretch with holes keeps its other cells built)
          else paintRoadCell(put, ground, c, s === 3 || others ? 1 : 0, s === 2 ? "levelled" : s === 1 ? "cleared" : null);
        }
      }});
    });
  });
  return items;
}

/**
 * Pure function. A town as it looks after its people left: every built lot a ruin, the piles gone (plots stay plots, the wall stands).
 * @param {{lots: Array<{kind: string}>, stock: object, wall: number}} base - baseline plan town @returns {object} plan town
 * @example abandoned({lots: [{kind: "house"}, {kind: "plot"}, {kind: "workplace:smith"}], stock: {grain: 5}, wall: 40}).lots.map(l => l.kind).join() // "ruin:house,plot,ruin:smith"
 */
export const abandoned = base => ({...base, lots: base.lots.map(l => (l.kind === "plot" || l.kind.startsWith("ruin") ? l : {...l, kind: "ruin:" + (l.kind.split(":")[1] ?? l.kind)})), stock: {}, wallUnderway: false});

export class LiveWorld {
  /**
   * @param {object} game @param {object} ground - makeGround result (the wall paint asks where roads are) @param {string[]} goods
   */
  constructor(game, ground, goods, base, founded) {
    this.g = game; this.ground = ground; this.goods = goods; this.base = base; // base: the plan the terrain was drawn from
    this.fieldItems = new Map(); // the crop fields' items by id (fieldpaint.js)
    this.founded = founded; this.padded = new Map(); this.newRoads = new Map(); // founded: whether towns the sim founds later are drawn (founded.js); padded: town id -> its flat rectangle
    this.todo = []; this.dirty = new Map(); this.signText = new Map();
    this.workItems = new Map(); // the woods and workings (workview.js)
    this.planItems = new Map(); this.campItems = new Map(); this.graveItems = new Map(); // current items by id, from the live plan, the camps and the graves
    this.applied = new Map(); // id -> sig of what was last painted over the baseline (only items away from the baseline)
    this.work = new Map(); this.holes = new Map(); this.livePlan = null; this.painting = false; this.keeps = null; this.works = null; this.onRoadDamaged = null; // road crews' laid shares, dug-up road cells, the newest plan, whether this class is painting, and who hears of a damaged stretch
    game.world.on("ready", col => this.columnReady(col)); // the listener goes with the world: a new world is a new object
    game.world.on("block", (x, y, z, old, id) => this.blockChanged(x, y, z, old, id));
  }

  /** Command. Writes a block without recording an edit, except into a cell that is an open hole of damage (`keeps`, set by the Mender): a repaint of the lot must not mend it for free; only a builder does (`fill`). */
  put = (x, y, z, id) => { if (!this.keeps?.(x, y, z)) this.g.world.setBlock(x, y, z, id, false); };

  /** Command. Writes a block without recording an edit, into any cell: what a builder sets into a hole. */
  fill = (x, y, z, id) => { this.g.world.setBlock(x, y, z, id, false); };

  /**
   * Command. Takes a new live plan: works out what differs from the baseline and queues the repaints of what changed since the last one.
   * @param {object} plan - layout.js worldPlan of the newest snapshot
   */
  setPlan(plan) {
    this.livePlan = plan;
    this.settleHoles(plan);
    const items = new Map(), touched = new Set(this.applied.keys());
    for (const live of plan.towns) {
      const base = this.base.towns.find(t => t.id === live.id);
      if (!base) { if (this.founded) for (const item of foundedItems(live, this.goods, this.ground, touched, this.padded, this.works)) items.set(item.id, item); continue; } // a town founded after the baseline: drawn on a pad of its own (founded.js), or not at all when that is off
      for (const item of diffTown(base, live, this.goods, this.ground, touched, this.works)) items.set(item.id, item);
    }
    for (const item of diffRoads(this.base.roads, plan.roads, this.ground, touched, this.work, this.holes)) items.set(item.id, item);
    for (const base of this.base.towns) if (!plan.towns.some(t => t.id === base.id)) for (const item of diffTown(base, abandoned(base), this.goods, this.ground, touched)) items.set(item.id, item); // a town the sim lost
    if (this.founded) for (const item of foundedRoadItems(plan, this.base, this.ground, this.newRoads)) items.set(item.id, item); // roads to and from founded towns
    this.planItems = items;
    this.refresh();
  }

  /** Command. A work changed its look or left the baseline (works.js): the items are worked out again from the newest plan, so the lot or the wall is repainted when its signature changed. */
  rediff() { if (this.livePlan) this.setPlan(this.livePlan); }

  /**
   * Command. Takes the stretches a crew is at work on (roadcrews.js): their laid shares. Repaints only the stretches whose number of laid cells changed.
   * @param {Map<string, {f: number, from: "a"|"b"}>} work - "road:ri:si" -> share laid and the end the crew starts at
   */
  setRoadWork(work) { this.work = work; if (this.livePlan) this.setPlan(this.livePlan); }

  /**
   * Command. Keeps the dug-up cells of stretches the sim has not yet torn up in step: a stretch whose live state is unbuilt is being laid again (its holes are refilled by the crew),
   * and one that is built again afterwards is whole (its holes are forgotten and it is painted whole).
   * @param {{roads: object[]}} plan - live plan
   */
  settleHoles(plan) {
    for (const [id, h] of this.holes) {
      const [, ri, si] = id.split(":").map(Number), base = this.base.roads[ri], live = plan.roads.find(r => r.a === base.a && r.b === base.b);
      if (!live) continue;
      if (!live.segs[si].built) h.reset = true;
      else if (h.reset) this.holes.delete(id);
    }
  }

  /**
   * Command. A block changed anywhere: when a built road cell lost its path block by any cause (the player digging, an explosion), the stretch is marked with that hole and
   * `onRoadDamaged(roadIndex, segmentIndex)` tells the sim (the world's own repaints are not damage).
   */
  blockChanged(x, y, z, old, id) {
    if (this.painting || !this.livePlan || !isTrodden(old) || id === old) return;
    const cell = this.ground.road(x, z);
    if (!cell || y !== this.ground.heightAt(x, z)) return;
    for (const [ri, si] of cell.roads) {
      const base = this.base.roads[ri], live = this.livePlan.roads.find(r => r.a === base.a && r.b === base.b), key = `road:${ri}:${si}`;
      if (!live?.segs[si].built) continue; // the stretch is not built (the crew's own work or an old hole): nothing the sim does not know
      const h = this.holes.get(key) ?? {cells: new Set(), reset: false};
      this.holes.set(key, h);
      if (!h.cells.has(`${x},${z}`)) { h.cells.add(`${x},${z}`); if (h.cells.size === 1) this.onRoadDamaged?.(ri, si); }
    }
  }

  /**
   * Command. Takes the camps' items (camps.js campItem): a camp that stands, or the cold ashes of one that was cleared.
   * @param {Array<{id: string, sig: string, isBase: false, rect: number[], paint: Function}>} items
   */
  setCamps(items) { this.campItems = new Map(items.map(i => [i.id, i])); this.refresh(); }

  /**
   * Command. Takes the graveyards' items (graves.js graveItems): a headstone for each death the sim logged.
   * @param {Array<{id: string, sig: string, isBase: false, rect: number[], paint: Function}>} items
   */
  setGraves(items) { this.graveItems = new Map(items.map(i => [i.id, i])); this.refresh(); }

  /**
   * Command. Takes the crop fields' items (fieldpaint.js fieldItems): each field's picture for the sim day.
   * @param {Array<{id: string, sig: string, isBase: false, rect: number[], paint: Function}>} items
   */
  setFields(items) { this.fieldItems = new Map(items.map(i => [i.id, i])); this.refresh(); }

  /** Command. Takes the work items (workview.js): trees felled, quarry and mine advanced. @param {Array<{id: string, sig: string, isBase: boolean, rect: number[], paint: Function}>} items */
  setWorks(items) { this.workItems = new Map(items.map(i => [i.id, i])); this.refresh(); }

  /** Command. Rebuilds the dirty list from the item groups (plan, camps, graves, fields, work) and queues the items whose picture changed. */
  refresh() {
    this.dirty = new Map([...this.planItems, ...this.campItems, ...this.graveItems, ...this.fieldItems, ...this.workItems]);
    this.todo = this.todo.filter(i => this.dirty.get(i.id) === i); // a queued item that was replaced is stale
    for (const item of this.dirty.values()) if (this.applied.get(item.id) !== item.sig && !this.todo.includes(item) && (!item.isBase || this.applied.has(item.id))) this.todo.push(item);
  }

  /** Command. A column loaded: repaints the dirty items that touch it (the generator drew the baseline there). */
  columnReady(col) {
    const x0 = col.cx * 16, z0 = col.cz * 16;
    for (const item of this.dirty.values()) {
      const [a, b, c, d] = item.rect;
      if (!item.isBase && c >= x0 && a <= x0 + 15 && d >= z0 && b <= z0 + 15 && !this.todo.includes(item)) this.todo.push(item); // an item that shows the baseline needs nothing: the generator drew it
    }
  }

  /** Command. One game step: paints a few queued items. Items that touch unloaded columns are painted again when those load (columnReady). */
  update() {
    for (let i = 0; i < ITEMS_PER_STEP && this.todo.length; i++) {
      const item = this.todo.shift();
      this.painting = true;
      item.paint(this.put);
      this.painting = false;
      if (item.isBase) this.applied.delete(item.id); else this.applied.set(item.id, item.sig);
    }
  }

  /**
   * Command. Sets the text of a sign block (the Decor entry of a sign) when it changed.
   * @param {number[]} at - [x, y, z] @param {string[]} lines
   */
  setSign(at, lines) {
    const key = at.join(","), text = lines.join("\n");
    if (this.signText.get(key) === text) return;
    this.signText.set(key, text);
    const decor = this.g.signals.decor;
    decor.data.set(key, {type: "sign", lines});
    decor.touch(...at);
  }

  /**
   * Command. Writes the signs of every town: its town sign and the stock signs, from the sign texts the caller built.
   * @param {object} plan - live plan @param {(town: object) => {sign: string[], piles: Object<string, string[]>, board: string[]}} textsOf
   */
  setSigns(plan, textsOf) {
    for (const t of plan.towns) {
      const spots = squareSpots(t, this.goods), texts = textsOf(t);
      this.setSign(spotY(spots.sign, levelOf(t) + 1), texts.sign);
      this.setSign(spotY(spots.board, levelOf(t) + 1), texts.board);
      for (const p of spots.piles) this.setSign(spotY(p.sign, levelOf(t) + 1), texts.piles[p.good]);
    }
  }
}
