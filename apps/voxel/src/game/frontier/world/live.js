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
import {paintLot, paintPile, paintWall, paintRoadCell, pileHeight, squareSpots, spotY, GROUND_Y} from "./paint.js";

/** Items repainted per game step: a repaint writes about a thousand blocks, and each write schedules a remesh, so a year jump spreads over frames. */
const ITEMS_PER_STEP = 4;
/** Tallest pile a repaint clears first, so a shrinking pile loses its top (paint.js pileHeight of the largest stock the sim can hold is far under this). */
const PILE_CLEAR = 16;

/** Pure function. Signature of a lot: what stands on it and where. @example lotSig({kind: "house", x0: 1, z0: 2, x1: 7, z1: 8, face: "s"}) // "house@1,2,s" */
export const lotSig = l => `${l.kind}@${l.x0},${l.z0},${l.face}`;

/**
 * Pure function. The repaint items where a live town plan differs from its baseline (or is one that was changed before, so it must go back):
 * changed or new lots, lots that vanished (painted as empty plots), piles whose height changed, and the wall.
 *
 * @param {object} base - baseline plan town @param {object} live - live plan town @param {string[]} goods - the sim's goods in order @param {object} ground - makeGround result (the wall is not drawn across roads)
 * @param {Set<string>} [touched] - ids of items painted away from the baseline earlier
 * @returns {Array<{id: string, sig: string, isBase: boolean, rect: number[], paint: (put: Function) => void}>} rect = [x0, z0, x1, z1] in blocks, margins included; sig = what the item shows; isBase = it shows the baseline again
 * @example diffTown({lots: [{kind: "plot", x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}], stock: {}, cx: 0, cz: 0, square: [0, 0, 1, 1], wall: 0}, {lots: [{kind: "house", x0: 0, z0: 0, x1: 6, z1: 6, face: "s"}], stock: {}, cx: 0, cz: 0, square: [0, 0, 1, 1], wall: 0}, [], null).length // 1
 */
export function diffTown(base, live, goods, ground, touched = new Set()) {
  const items = [], n = Math.max(base.lots.length, live.lots.length);
  for (let i = 0; i < n; i++) {
    const a = base.lots[i], b = live.lots[i], lot = b ?? {...a, kind: "plot"}; // a lot that vanished is painted as an emptied plot
    const same = a && b && lotSig(a) === lotSig(b), id = `lot:${lot.x0},${lot.z0}`;
    if (same && !touched.has(id)) continue;
    items.push({id, sig: lotSig(lot), isBase: !!same, rect: [lot.x0 - 1, lot.z0 - 1, lot.x1 + 1, lot.z1 + 1], paint: put => paintLot(put, live, lot)});
  }
  const spots = squareSpots(live, goods);
  for (const p of spots.piles) {
    const id = `pile:${p.at}`, h = pileHeight(live.stock[p.good] ?? 0), same = pileHeight(base.stock[p.good] ?? 0) === h;
    if (same && !touched.has(id)) continue;
    items.push({id, sig: String(h), isBase: same, rect: [p.at[0], p.at[1], p.at[0], p.at[1]], paint: put => paintPile(put, p, live.stock[p.good] ?? 0, PILE_CLEAR)});
  }
  const sameWall = base.wall === live.wall && base.wallUnderway === live.wallUnderway;
  if (!sameWall || touched.has(`wall:${live.id}`)) {
    const W = Math.max(base.wall, live.wall);
    items.push({id: `wall:${live.id}`, sig: `${live.wall}${live.wallUnderway}`, isBase: sameWall, rect: [live.cx - W, live.cz - W, live.cx + W, live.cz + W], paint: put => { paintWall(put, {...live, wall: W}, ground); }});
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
 * @returns {Array<{id: string, sig: string, isBase: boolean, rect: number[], paint: (put: Function) => void}>}
 * @example diffRoads([{a: 0, b: 1, segs: [{built: 0}]}], [{a: 0, b: 1, segs: [{built: 1}]}], {segCells: () => [{x: 5, z: 6, roads: [[0, 0]]}]})[0].id // "road:0:0"
 */
export function diffRoads(baseRoads, liveRoads, ground, touched = new Set()) {
  const items = [];
  baseRoads.forEach((base, ri) => {
    const live = liveRoads.find(r => r.a === base.a && r.b === base.b);
    if (!live) return;
    base.segs.forEach((seg, si) => {
      const built = live.segs[si].built, id = `road:${ri}:${si}`, same = built === seg.built;
      if (same && !touched.has(id)) return;
      const cells = ground.segCells(ri, si), xs = cells.map(c => c.x), zs = cells.map(c => c.z);
      const builtAt = c => Math.max(...c.roads.map(([r, i]) => (r === ri && i === si ? built : (baseRoads[r].segs[i].built))));
      items.push({id, sig: String(built), isBase: same, rect: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], paint: put => { for (const c of cells) paintRoadCell(put, ground, c, builtAt(c)); }});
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
    this.founded = founded; this.padded = new Map(); this.newRoads = new Map(); // founded: whether towns the sim founds later are drawn (founded.js); padded: town id -> its flat rectangle
    this.todo = []; this.dirty = new Map(); this.signText = new Map();
    this.planItems = new Map(); this.campItems = new Map(); // current items by id, from the live plan and from the camps
    this.applied = new Map(); // id -> sig of what was last painted over the baseline (only items away from the baseline)
    game.world.on("ready", col => this.columnReady(col)); // the listener goes with the world: a new world is a new object
  }

  /** Command. Writes a block without recording an edit. */
  put = (x, y, z, id) => { this.g.world.setBlock(x, y, z, id, false); };

  /**
   * Command. Takes a new live plan: works out what differs from the baseline and queues the repaints of what changed since the last one.
   * @param {object} plan - layout.js worldPlan of the newest snapshot
   */
  setPlan(plan) {
    const items = new Map(), touched = new Set(this.applied.keys());
    for (const live of plan.towns) {
      const base = this.base.towns.find(t => t.id === live.id);
      if (!base) { if (this.founded) for (const item of foundedItems(live, this.goods, this.ground, touched, this.padded)) items.set(item.id, item); continue; } // a town founded after the baseline: drawn on a pad of its own (founded.js), or not at all when that is off
      for (const item of diffTown(base, live, this.goods, this.ground, touched)) items.set(item.id, item);
    }
    for (const item of diffRoads(this.base.roads, plan.roads, this.ground, touched)) items.set(item.id, item);
    for (const base of this.base.towns) if (!plan.towns.some(t => t.id === base.id)) for (const item of diffTown(base, abandoned(base), this.goods, this.ground, touched)) items.set(item.id, item); // a town the sim lost
    if (this.founded) for (const item of foundedRoadItems(plan, this.base, this.ground, this.newRoads)) items.set(item.id, item); // roads to and from founded towns
    this.planItems = items;
    this.refresh();
  }

  /**
   * Command. Takes the camps' items (camps.js campItem): a camp that stands, or the cold ashes of one that was cleared.
   * @param {Array<{id: string, sig: string, isBase: false, rect: number[], paint: Function}>} items
   */
  setCamps(items) { this.campItems = new Map(items.map(i => [i.id, i])); this.refresh(); }

  /** Command. Rebuilds the dirty list from the two item groups and queues the items whose picture changed. */
  refresh() {
    this.dirty = new Map([...this.planItems, ...this.campItems]);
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
      item.paint(this.put);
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
      this.setSign(spotY(spots.sign, GROUND_Y + 1), texts.sign);
      this.setSign(spotY(spots.board, GROUND_Y + 1), texts.board);
      for (const p of spots.piles) this.setSign(spotY(p.sign, GROUND_Y + 1), texts.piles[p.good]);
    }
  }
}
