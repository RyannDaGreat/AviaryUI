/**
 * The liminal places in the home world at run time (a part of vast/runtime.js: start, stop, update, use):
 *  - slipping through: walking into a seam (a field scrap, the mall's service corridor, the yellow shop) links the player into the Yellow
 *    Rooms; the way back out returns them a step back from where they went in;
 *  - the mall wakes: the first time someone reaches the atrium, its light banks switch on one after another outward from the middle, each
 *    with a clunk, and the music starts. The new lights are world edits, so a woken mall stays awake in the save;
 *  - the music: faint from the stair's foot and the vestibule while the mall sleeps, full inside once it is awake;
 *  - the parade figure (mall/figure.js) rolls after you in an awake mall, only while you walk and are not looking at it.
 */
import {blocks, ID} from "../blocks.js";
import {YELLOW_ROOMS} from "./catalog.js";
import {M, floors, lightBanks} from "./mall/plan.js";
import {createMuzak} from "./muzak.js";
import {ParadeFigure} from "./mall/figure.js";

/** Seconds between checks of where the player is (mall, atrium), and between light banks as the mall wakes. */
const WHERE_PERIOD = 0.25, BANK_SECONDS = 0.7;
/** Music level asleep (heard through the walls from the vestibule) and awake. */
const MUZAK_FAINT = 0.05, MUZAK_AWAKE = 0.4;
/** Blocks behind the player (against their walking direction) where they come back out of a seam. */
const STEP_BACK = 2;
/** Blocks south of the mall's south wall that still count as "at the mall" for the music (the vestibule and the stair's foot). */
const VESTIBULE_REACH = 14;
/** The mall lies COVER (mall/plan.js) rows under its field, so a player fewer than this many rows under the ground cannot be in one; above that
 *  the mall sites are not asked for at all (finding a cell's site reads the terrain and some structure plans: tens of ms, once per cell). */
const UNDER = 8;
/** The light banks of each mall site (sites are kept by the generator, so a site object stands for its mall). */
const BANKS = new WeakMap();
/** Query (memoized). The light banks of a site. */
const banksOf = site => { if (!BANKS.has(site)) BANKS.set(site, lightBanks(site)); return BANKS.get(site); };

export class LiminalOverworld {
  /** @param {object} vast - the Vast runtime (vast/runtime.js) */
  constructor(vast) { this.v = vast; this.g = vast.g; this.reset(); }

  /** Command. Forgets everything of the last world. */
  reset() { this.whereIn = 0; this.mall = null; this.mallAwake = false; this.waking = null; this.bankIn = 0; this.slipping = false; this.muzak?.dispose(); this.muzak = null; this.figure?.dispose(); this.figure = null; }

  /** Command. A world starts. */
  start() { this.reset(); }

  /** Command. The world stops. */
  stop() { this.reset(); }

  /** Command. One frame (home world only: vast/runtime.js skips the Ages). */
  update(dt) {
    const g = this.g;
    if (g.loading || this.slipping) return;
    this.checkSeam();
    if ((this.whereIn -= dt) <= 0) { this.whereIn = WHERE_PERIOD; this.where(); }
    if (this.waking && (this.bankIn -= dt) <= 0) { this.bankIn = BANK_SECONDS; this.wakeStep(); }
    this.runMuzak();
    this.runFigure(dt);
  }

  /** Command. Keeps the parade figure in the mall the player is in while it is awake, and lets it go when they leave or it caught them. */
  runFigure(dt) {
    const want = this.mall && this.mallAwake ? this.mall : null;
    if (this.figure && (this.figure.site !== want || this.figure.caught)) { this.figure.dispose(); this.figure = null; }
    if (!want) return;
    this.figure ??= new ParadeFigure(this.g, want);
    this.figure.update(dt);
  }

  /** Command. Slips the player into the Yellow Rooms when they walk into a seam. */
  checkSeam() {
    const g = this.g, p = g.player, b = p.body, id = g.world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.5), Math.floor(b.z));
    if (id <= 0 || blocks[id].liminal !== "in") return;
    this.slipping = true;
    const back = {x: b.x + Math.sin(p.yaw) * STEP_BACK, y: b.y, z: b.z + Math.cos(p.yaw) * STEP_BACK, yaw: p.yaw + Math.PI}; // yaw 0 looks toward -z: behind is +z
    const [sx, sy, sz] = YELLOW_ROOMS.spawn;
    g.sound("lim_noclip");
    g.ages.notebook.take("home>yellowrooms", g.sundries.days);
    g.ages.link(YELLOW_ROOMS.id, {arrive: spec => ({...spec, ageState: {...(spec.ageState ?? {}), back}, player: {...spec.player, x: sx, y: sy, z: sz, yaw: YELLOW_ROOMS.yaw, pitch: 0}})})
      .then(() => { this.slipping = false; });
  }

  /** Command. Finds the mall the player is in (or at), and starts waking it when they reach the atrium. */
  where() {
    const g = this.g, b = g.player.body, terrain = g.world.terrain, vast = terrain.vast;
    const deep = !!vast && b.y < terrain.surfaceY(Math.floor(b.x), Math.floor(b.z)) - UNDER;
    const site = deep ? vast.sitesAt(b.x, b.z).find(([k]) => k === "fieldstair")?.[1] ?? null : null;
    if (!site) { this.mall = null; return; }
    const {yL, yR} = floors(site.yU), u = Math.floor(b.x) - site.x0, v = site.zS - Math.floor(b.z);
    const inside = u >= 0 && u < M.W && v >= -VESTIBULE_REACH && v < M.D && b.y >= yL && b.y <= yR;
    this.mall = inside ? site : null;
    this.mallAwake = inside && (!!this.waking || this.awake(site));
    if (!inside || this.waking) return;
    const atrium = u >= M.ATRIUM.u[0] - 2 && u <= M.ATRIUM.u[1] + 2 && v >= M.CONCOURSE[0] && v <= M.CONCOURSE[1];
    if (atrium && !this.mallAwake) { this.waking = {site, banks: banksOf(site).map(b => [...b]), next: 0}; this.bankIn = 0; this.mallAwake = true; }
  }

  /** Query. Whether a mall's lights are on: its first light bank holds lit panels. */
  awake(site) { const [x, y, z] = banksOf(site)[0][0]; return this.g.world.getBlock(x, y, z) === ID.lim_fluoro; }

  /** Command. Switches on the next light bank (cells not loaded yet are tried again with the next bank). */
  wakeStep() {
    const w = this.waking, world = this.g.world;
    if (w.next >= w.banks.length) { this.waking = null; return; }
    const bank = w.banks[w.next++], left = [];
    for (const [x, y, z] of bank) if (world.setBlock(x, y, z, ID.lim_fluoro) < 0) left.push([x, y, z]);
    if (left.length) w.banks.push(left);
    const [x, y, z] = bank[0];
    this.g.sound("lim_wake", x + 0.5, y, z + 0.5);
  }

  /** Command. Builds the music once sound runs and sets its level by where the player is and whether the mall is awake. */
  runMuzak() {
    const I = this.g.audio.internals;
    if (!I || !this.g.audio.running) return;
    if (!this.mall && !this.muzak) return;
    this.muzak ??= createMuzak(I);
    this.muzak.set(!this.mall ? 0 : this.mallAwake ? MUZAK_AWAKE : MUZAK_FAINT);
    this.muzak.tick();
  }

  /** Command. Right click: nothing here to use. */
  use() { return false; }
}
