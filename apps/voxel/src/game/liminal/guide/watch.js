/**
 * The notebook's eyes in one Backrooms level (an Age runtime builds one when the level starts, frees it when the level stops):
 *  - logs the level as reached (the first time it is entered, a line says so and the notebook is put in the pack if the player has none);
 *  - twice a second, notes every exit the player comes near as seen;
 *  - draws the wall marks round the exits within reach (marks.js, chalk.js);
 *  - sounds a soft cue at an exit the player is near, so the hum of the level changes toward it.
 * `took(key)` logs an exit as taken (the portal code calls it just before it links on).
 */
import {REELS_NEEDED} from "../survey/story.js";
import {blocks} from "../../blocks.js";
import {ITEM} from "../../items.js";
import {seedToInt} from "../../noise.js";
import {LEVEL_INFO, exitByKey} from "./levels.js";
import {spotsNear} from "./spots.js";
import {planMarks} from "./marks.js";
import {ChalkMarks} from "./chalk.js";

/** Seconds between looks at the exits near the player. */
const LOOK_PERIOD = 0.5;
/** An exit is "seen" within this many blocks across and this many up or down. */
const SEE_RANGE = 8, SEE_HEIGHT = 5;
/** Marks are made for exits within MARK_RANGE blocks (the level's loaded view reaches this far in every level) and removed again beyond DROP_RANGE. */
const MARK_RANGE = 40, DROP_RANGE = 90;
/** The cue: sounds within CUE_RANGE blocks of an exit, every CUE_GAP seconds, louder the nearer; the level's drone rises by CUE_DRONE of its range at the exit. */
const CUE_RANGE = 18, CUE_GAP = 5, CUE_DRONE = 0.3, CUE_VOLUME = 0.7;
/** Pack key of the notebook (liminal/guide/items.js). */
const NOTEBOOK_KEY = "wanderers_notebook";

export class GuideWatch {
  /**
   * @param {object} game - the Game
   * @param {string} levelId - the level's id ("yellowrooms", "chasm", ...)
   */
  constructor(game, levelId) {
    this.g = game; this.id = levelId;
    this.notebook = game.ages.notebook;
    this.logged = false; this.looked = 0; this.cueIn = 0; this.cue = 0;
    this.chalk = null; this.dead = new Set(); // exit spot ids whose area was not loaded yet are simply tried again; marks of a spot that cannot be marked are not tried again
  }

  /** Command. One game step. */
  update(dt) {
    const g = this.g;
    if (g.loading) return;
    if (!this.logged) this.logArrival();
    if ((this.looked -= dt) > 0) { this.cueIn -= dt; return; }
    this.looked = LOOK_PERIOD;
    this.look();
    if ((this.cueIn -= LOOK_PERIOD) <= 0 && this.nearest) { this.cueIn = CUE_GAP; this.sounds(); }
  }

  /** Command. Logs the level as reached, and says so the first time. Puts the notebook in the pack when the player has none. */
  logArrival() {
    this.logged = true;
    const g = this.g, first = this.notebook.reach(this.id, g.sundries.days);
    if (first) g.say(`Notebook: ${LEVEL_INFO[this.id].title} (Backrooms level ${LEVEL_INFO[this.id].number}) noted`);
    if (!this.notebook.given && g.inventory.count(NOTEBOOK_KEY) === 0) {
      this.notebook.given = true;
      if (g.inventory.add(ITEM[NOTEBOOK_KEY], 1) > 0) g.drop(NOTEBOOK_KEY, 1, ...g.player.eye);
      g.say("A battered notebook is in your pocket. You do not remember putting it there. Someone has written in the margins.");
    }
  }

  /** Query. The solid cell test of marks.js over the loaded world: true solid, false free, null not loaded. */
  solid = (x, y, z) => { const id = this.g.world.getBlock(x, y, z); return id < 0 ? null : id === 0 ? false : !!blocks[id].solid; };

  /** Command. Notes the exits near the player as seen, makes the marks round the ones in reach and drops the far ones. */
  look() {
    const g = this.g, b = g.player.body, gen = g.world.terrain.liminal, seed = seedToInt(g.ages.homeSeed ?? g.seed);
    this.chalk ??= new ChalkMarks(g.renderer.scene);
    const colour = LEVEL_INFO[this.id].chalk, day = g.sundries.days;
    if (this.notebook.holdReels(g.inventory.count("reel_fragment"))) g.say(`Notebook: survey reels ${this.notebook.reels} of ${REELS_NEEDED}`);
    let nearest = null, nearestD = Infinity;
    for (const s of spotsNear(this.id, gen, seed, b.x, b.z)) {
      const d = Math.hypot(s.x + 0.5 - b.x, s.z + 0.5 - b.z), id = `${s.key}@${s.x},${s.y},${s.z}`;
      if (d < SEE_RANGE && Math.abs(s.y - b.y) < SEE_HEIGHT && this.notebook.see(s.key, day)) { g.sound("guide_page"); g.say(`Notebook: ${exitByKey(s.key).name} noted`); }
      if (d < nearestD) { nearestD = d; nearest = {...s, d}; }
      if (d < MARK_RANGE && !this.chalk.has(id) && !this.dead.has(id)) {
        const marks = planMarks({key: s.key, x: s.x, y: s.y, z: s.z, seed}, this.solid);
        if (marks) { if (marks.length) this.chalk.set(id, marks, colour); else this.dead.add(id); }
      }
    }
    for (const id of [...this.chalk.byKey.keys()]) {
      const [, at] = id.split("@"), [x, , z] = at.split(",").map(Number);
      if (Math.hypot(x - b.x, z - b.z) > DROP_RANGE) this.chalk.clear(id);
    }
    this.nearest = nearest && nearest.d < CUE_RANGE ? nearest : null;
    this.cue = this.nearest ? 1 - this.nearest.d / CUE_RANGE : 0;
  }

  /** Command. The soft cue at the nearest exit. */
  sounds() {
    const n = this.nearest;
    this.g.sound("lim_cue", n.x + 0.5, n.y + 1, n.z + 0.5, {volume: CUE_VOLUME * this.cue});
  }

  /** Query. How much the level's drone rises: 0 away from an exit, up to CUE_DRONE at one. */
  droneBoost() { return CUE_DRONE * this.cue; }

  /** Command. Logs an exit as taken. @param {string} key */
  took(key) { this.notebook.take(key, this.g.sundries.days); }

  /** Command. Frees the marks. */
  dispose() { this.chalk?.dispose(); this.chalk = null; }
}
