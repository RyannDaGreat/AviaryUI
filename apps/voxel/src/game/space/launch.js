/**
 * The launch yard of the home world: a small complex a short walk from the spawn, in view from the first moment.
 * - a concrete pad with a spaceship waiting on it; whenever the home world has no spaceship (a new world, or you flew yours to another world and
 *   left it there), a new one stands on the pad: the yard always has a ship for you;
 * - a second pad where a ship now and then comes down and lifts off again (show.js): the rumour that ships exist;
 * - a tall mast with a light on top, the signpost of the place: it stands out over trees and hills;
 * - a signpost near the spawn that gives the way and the distance.
 * The sites are pure functions of the terrain (yard.js), so the Places menu finds the yard without the runtime.
 */
import {ID, blocks} from "../blocks.js";
import {PAD_HALF} from "./station.js";
import {buildShip} from "./ship.js";
import {rememberYardSite, restingY} from "./yard.js";
import {startPlannerWorker} from "../planner.js";
import {ShowShip} from "./show.js";
import {buildOutfitter, outfitterRect, outfitterKeeper, outfitterSign} from "./outfitter.js";
import {gradeSite, worldPainter} from "../structures/grounding.js";
import {allows, worldIdOf} from "../universe/profiles.js";

/** Air cleared over a pad (blocks): the ship is 7 tall with its fin, and the pilot should see the sky. */
const CLEAR_HEIGHT = 16;
/** The yard is built when the player comes this close (blocks) and its columns are loaded. */
const BUILD_RANGE = 160;
/** The mast: height of the shaft (blocks over the ground), half width of its footing, and height of the lamp room at its top. */
const MAST = {height: 38, foot: 1, lamp: 3};
/** The signpost is moved this far (blocks) at most from its place to find a free cell on the ground. */
const SIGN_SEARCH = 3;
/** The outfitter's plot (7 wide, 8 deep with its forecourt) plus its apron lies within this half width (blocks) of its middle: every column of it must be generated before it is laid. */
const OUTFITTER_LOAD_HALF = 12;

/** Pure function. The rectangle [x0, z0, x1, z1] of a pad. @example padRect({x: 10, z: 20}) // [-2, 8, 22, 32] */
export const padRect = s => [s.x - PAD_HALF, s.z - PAD_HALF, s.x + PAD_HALF, s.z + PAD_HALF];

/**
 * Command. Sets a pad into the land (structures/grounding.js: filled down to the real ground, the slope cut, an apron ramped out to the land;
 * `others`: the other pad, whose base this one must not regrade and whose slope its apron joins), lays it, and clears the air over it (once: a pad already there is left as it is).
 */
export function layPad(w, s, others = []) {
  const pad = ID.concrete_dark, light = ID.hull_lit;
  if (w.getBlock(s.x, s.y, s.z) === pad) return;
  gradeSite(worldPainter(w), (x, z) => w.terrain.surfaceY(x, z), {rect: padRect(s), level: s.y, ground: ID.dirt, top: ID.grass, clearTo: s.y + CLEAR_HEIGHT, others: others.map(o => ({rect: padRect(o), level: o.y}))});
  for (let z = s.z - PAD_HALF; z <= s.z + PAD_HALF; z++) for (let x = s.x - PAD_HALF; x <= s.x + PAD_HALF; x++) {
    const edge = Math.max(Math.abs(x - s.x), Math.abs(z - s.z)) === PAD_HALF - 1, corner = edge && (x === s.x || z === s.z || Math.abs(x - s.x) === Math.abs(z - s.z));
    w.setBlock(x, s.y, z, corner ? light : pad);
  }
}

/** Command. Raises the mast on the ground at (x, z): a footing, a thin shaft and a lit room at the top (once). */
function raiseMast(w, terrain, {x, z}) {
  const ground = terrain.surfaceY(x, z);
  if (w.getBlock(x, ground + MAST.height, z) === ID.hull_lit) return;
  for (let dz = -MAST.foot; dz <= MAST.foot; dz++) for (let dx = -MAST.foot; dx <= MAST.foot; dx++) w.setBlock(x + dx, ground, z + dz, ID.hull_dark);
  for (let y = ground + 1; y < ground + MAST.height - MAST.lamp; y++) w.setBlock(x, y, z, ID.hull_dark);
  for (let y = ground + MAST.height - MAST.lamp; y <= ground + MAST.height; y++) for (let dz = -MAST.foot; dz <= MAST.foot; dz++) for (let dx = -MAST.foot; dx <= MAST.foot; dx++) w.setBlock(x + dx, y, z + dz, ID.hull_lit);
}

/**
 * Command. Sets a signpost with its lines at a cell (the world block, and its text in the sign registry that the save keeps).
 * @param {object} g - the game @param {number} x @param {number} y @param {number} z - the cell @param {string} face - n, e, s or w: the way it faces @param {string[]} lines
 */
function postSign(g, x, y, z, face, lines) {
  const post = ID[`sign_post_${face}`];
  g.world.setBlock(x, y, z, post);
  const decor = g.signals.decor;
  decor.entry(x, y, z, blocks[post]).lines = lines; decor.touch(x, y, z);
}

/** Query. Every column under a square of half width `half` round (x, z) is generated. */
function loadedAround(w, x, z, half) {
  for (let dz = -half; dz <= half; dz += 8) for (let dx = -half; dx <= half; dx += 8) if (!w.column((x + dx) >> 4, (z + dz) >> 4)?.ready) return false;
  return true;
}

export class LaunchYard {
  /**
   * Command (starts a thread). The search for the yard runs in a worker of its own (planner.worker.js: it takes seconds and would freeze the page);
   * `site`, `complex` and `outfitter` stay null until it answers, and `update` does nothing before that.
   *
   * @param {object} game
   * @param {() => void} [onFound] - called when the answer is in
   */
  constructor(game, onFound = () => {}) {
    this.g = game;
    this.site = null; this.complex = null;
    /** The Space Outfitter's place (outfitter.js): only where the World Profile has it (the home world) and the land has room, else null. */
    this.outfitter = null;
    this.done = false; this.signed = false; this.show = null;
    /** Whether the worker is still searching (an error ends it too: the page shows the fault and the yard stays absent). */
    this.searching = true;
    this.worker = startPlannerWorker("launch yard worker");
    this.worker.onmessage = ({data}) => { this.found(data); onFound(); };
    this.worker.addEventListener("error", () => { this.searching = false; });
    this.worker.postMessage({type: "yard", seed: game.world.seed});
  }

  /**
   * Command. Takes the worker's answer, and the worker goes: the yard exists from now on.
   * @param {{site: object|null, complex: object|null, outfitter: object|null}} plan - yard.js yardPlan
   */
  found({site, complex, outfitter}) {
    this.worker.terminate(); this.worker = null; this.searching = false;
    this.site = site; this.complex = complex;
    this.outfitter = allows(worldIdOf(this.g.world), "structure:yard_outfitter") ? outfitter : null;
    rememberYardSite(this.g.world.terrain, site);
  }

  /** Query. Whether every column under the yard (both pads, the mast and the outfitter's plot) is generated. */
  loaded() {
    const w = this.g.world, s = this.site, c = this.complex, o = this.outfitter, r = o && outfitterRect(o);
    return loadedAround(w, s.x, s.z, PAD_HALF) && (!c.show || loadedAround(w, c.show.x, c.show.z, PAD_HALF)) && loadedAround(w, c.mast.x, c.mast.z, MAST.foot)
      && (!o || loadedAround(w, (r[0] + r[2]) >> 1, (r[1] + r[3]) >> 1, OUTFITTER_LOAD_HALF));
  }

  /**
   * Command. Once the player is near and the land is loaded: lays the pads and the mast (once per world), puts a ship on the first pad if the world
   * has none, and starts the show ship. Every step: the show ship, and the signpost (when the land under it has loaded).
   * @param {number} dt - seconds
   */
  update(dt) {
    const g = this.g, s = this.site;
    if (!s) return;
    this.show?.update(dt);
    if (!this.signed) this.placeSign();
    if (this.done) return;
    const b = g.player.body;
    if (Math.hypot(b.x - s.x, b.z - s.z) > BUILD_RANGE || !this.loaded()) return;
    this.done = true;
    const w = g.world, c = this.complex;
    layPad(w, s);
    if (c.show) layPad(w, c.show, [s]);
    raiseMast(w, w.terrain, c.mast);
    if (!g.assemblies.list.some(a => a.kind === "spaceship")) g.assemblies.add(buildShip({x: s.x, y: restingY(s.y), z: s.z, yaw: 0}));
    if (c.show) this.show = new ShowShip(g, c.show, c.heading);
    if (this.outfitter) this.openOutfitter(w, [s, c.show].filter(Boolean));
  }

  /**
   * Command. Lays the Space Outfitter beside the pads (once: a saved world has it), puts up its sign, and registers its keeper as a spawn point (every
   * session: the keeper comes when the player is near, as any shopkeeper of a town does, and trades at the shop kind's own list and the one price table).
   * @param {object} w - the World @param {Array<{x: number, y: number, z: number}>} pads - the yard's pads, whose slopes the apron joins
   */
  openOutfitter(w, pads) {
    const o = this.outfitter;
    if (buildOutfitter(w, o, pads.map(p => ({rect: padRect(p), level: p.y})))) { const sign = outfitterSign(o); postSign(this.g, sign.x, sign.y, sign.z, sign.face, sign.lines); }
    this.g.mobs.addSpawnPoints([outfitterKeeper(o)]);
  }

  /** Command. Puts the signpost by the spawn once (a free ground cell near its place), when its column is loaded. */
  placeSign() {
    const g = this.g, w = g.world, sign = this.complex.sign;
    if (!sign) { this.signed = true; return; }
    if (!w.column(sign.x >> 4, sign.z >> 4)?.ready) return;
    this.signed = true;
    const post = ID[`sign_post_${sign.face}`], cells = [];
    for (let dz = -SIGN_SEARCH; dz <= SIGN_SEARCH; dz++) for (let dx = -SIGN_SEARCH; dx <= SIGN_SEARCH; dx++) cells.push([sign.x + dx, sign.z + dz]);
    if (cells.some(([x, z]) => w.getBlock(x, w.terrain.surfaceY(x, z) + 1, z) === post)) return; // a saved world has it already
    for (let r = 0; r <= SIGN_SEARCH; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const x = sign.x + dx, z = sign.z + dz, y = w.terrain.surfaceY(x, z) + 1;
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r || w.getBlock(x, y, z) !== 0 || w.getBlock(x, y - 1, z) <= 0 || w.getBlock(x, y + 1, z) !== 0) continue;
      postSign(g, x, y, z, sign.face, sign.lines);
      return;
    }
  }

  /** Command. Frees the show ship (the world is going away). */
  dispose() { this.worker?.terminate(); this.worker = null; this.searching = false; this.show?.dispose(); this.show = null; }
}
