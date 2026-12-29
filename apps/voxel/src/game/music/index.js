/**
 * The music director: one object per game (`game.music`). Every DECIDE_PERIOD it reads the scene (scene.js), picks the first rule of the
 * priority list that holds (rules.js `decide`) and tells the engine (engine.js) what it wishes to hear. The engine does the rest (fades,
 * silences, tension, stingers). The ambience is not touched here: it stays in director.js and the sound/ folder.
 *
 * Without a world (menu, loading) the title theme is wished.
 */
import {MusicEngine} from "./engine.js";
import {SceneReader} from "./scene.js";
import {FILE_SONGS} from "./songs_registry.js";
import {decide} from "./rules.js";
import {moodsOf} from "./pick.js";
import {skyState} from "../render.js";
import {blocks} from "../blocks.js";
import {ageById} from "../ages/catalog.js";
import {allows, defaultMusic, worldIdOf} from "../universe/profiles.js"; // the World Profile: which themes a world plays (universe/profiles.js)

/** Seconds between decisions (the scene itself is read in slices every frame, see scene.js). */
const DECIDE_PERIOD = 0.5;
/** Seconds between looks for a music box, and the reach of the look: blocks sideways, up and down (a box is heard inside this box). */
const BOX_PERIOD = 1;
const BOX_RANGE = {xz: 12, y: 6};
/** Rules whose music starts at once instead of waiting for the place to settle. */
const URGENT = new Set(["boss", "fireworks", "music-box", "dogfight", "meteor", "coaster"]);
/** Themes that play on repeat while the place asks for them: the music of a fight, a storm or a ride does not stop for the usual silence between songs. */
const LOOPING = new Set(["frontAlert", "frontCombat", "dogfight", "meteor", "coaster"]);
/** A boss that disappears while its health was at or below this fraction was beaten (the victory stinger), else the player walked away. */
const BEATEN_BELOW = 0.25;
/** The title theme wished while there is no world. */
const TITLE_WISH = {theme: "title", variant: "day", danger: 0, urgent: false, loop: false, explicit: false};
/** The wish in a silent Age (catalog row `silent: true`, the Yellow Rooms): no theme at all, the engine fades out and starts nothing. */
const SILENT_WISH = {theme: null, variant: "day", danger: 0, urgent: true, loop: false, explicit: false};

/** Block id -> theme of a recorded music box (built once; ids are fixed after startup). */
const BOX_THEME = (() => {
  const map = new Map();
  for (const b of blocks) if (b.musicBox && b.musicBox !== "blank") map.set(b.id, b.musicBox);
  return map;
})();

export class Music {
  /** @param {import("../game.js").Game} game */
  constructor(game) {
    this.g = game;
    this.engine = new MusicEngine(game.audio, {songs: FILE_SONGS});
    this.scene = null;
    this.decideIn = 0; this.boxIn = 0; this.box = null;
    this.decision = {rule: "title", theme: "title", variant: "day", explicit: false};
    /** The theme of the place itself (what a blank music box records), ignoring boxes. */
    this.ambient = {theme: "title", variant: "day"};
    this.bossFraction = null; this.ageSeen = undefined;
  }

  /** Command. Sets how long the silences are: "always", "sometimes" or "rarely" (the "Music frequency" setting). */
  setFrequency(name) { this.engine.setFrequency(name); }

  /** Command. A world started: begin reading the scene. A change of Age since the last world plays the linking stinger. */
  attach() {
    this.scene = new SceneReader(this.g);
    this.bossFraction = null;
    const age = this.g.ages?.id ?? null;
    if (this.ageSeen !== undefined && this.ageSeen !== age && !this.silent()) this.engine.stinger("book");
    this.ageSeen = age;
  }

  /** Command. The world was freed: back to the title theme. */
  detach() { this.scene = null; this.box = null; }

  /** Query. Whether the player is in a silent Age (no music, no stingers: the Yellow Rooms). */
  silent() { const id = this.g.ages?.id; return !!id && !!ageById(id)?.silent; }

  /** Command. Plays a discovery stinger ("chart", "vault", "book", "discover", "victory"). Returns false while the audio has not started; in a silent Age it plays nothing. */
  stinger(name) { return this.silent() || this.engine.stinger(name); }

  /** Query. The nearest recorded music box within reach, as the theme it plays (or null). */
  findBox() {
    const g = this.g, b = g.player.body, px = Math.floor(b.x), py = Math.floor(b.y + 1), pz = Math.floor(b.z);
    let best = null, bestD = Infinity;
    for (let y = py - BOX_RANGE.y; y <= py + BOX_RANGE.y; y++) for (let z = pz - BOX_RANGE.xz; z <= pz + BOX_RANGE.xz; z++) for (let x = px - BOX_RANGE.xz; x <= px + BOX_RANGE.xz; x++) {
      const theme = BOX_THEME.get(g.world.getBlock(x, y, z));
      if (!theme) continue;
      const d = (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2;
      if (d < bestD) { bestD = d; best = theme; }
    }
    return best;
  }

  /** Command. Plays the victory stinger when the boss that was being fought is gone after being nearly beaten. */
  watchBoss() {
    const boss = this.g.mobs?.boss;
    if (boss) { this.bossFraction = boss.health / boss.max; return; }
    if (this.bossFraction !== null && this.bossFraction <= BEATEN_BELOW) this.engine.stinger("victory");
    this.bossFraction = null;
  }

  /** Command. Per frame. */
  update(dt) {
    if (!this.scene) this.engine.setWish(TITLE_WISH);
    else {
      this.scene.update(dt);
      this.boxIn -= dt; this.decideIn -= dt;
      if (this.boxIn <= 0) { this.box = this.findBox(); this.boxIn = BOX_PERIOD; }
      if (this.decideIn <= 0) { this.decideIn = DECIDE_PERIOD; this.decideNow(); }
    }
    this.engine.update(dt);
  }

  /**
   * Query. A decision whose theme the world's profile allows, else the decision with the world's own theme (its first music entry), else silence. A recorded music box
   * is the player's own and always plays; the home world allows every theme.
   * @param {{rule: string, theme: string, variant: string, explicit: boolean}} decision
   */
  profiled(decision) {
    const id = worldIdOf(this.g.world);
    if (decision.rule === "music-box" || allows(id, `music:${decision.theme}`)) return decision;
    return {...decision, theme: defaultMusic(id)};
  }

  /** Command. Reads the scene, picks the winning rule and wishes its theme. */
  decideNow() {
    if (this.silent()) { this.decision = {rule: "silent", theme: null, variant: "day", explicit: false}; this.ambient = this.decision; this.engine.setWish(SILENT_WISH); return; }
    const scene = this.scene.read(this.box);
    this.decision = this.profiled(decide(scene));
    this.ambient = this.box ? this.profiled(decide({...scene, musicBox: null})) : this.decision;
    this.watchBoss();
    const {rule, theme, variant, explicit} = this.decision;
    this.engine.setWish({theme, variant, explicit, danger: scene.danger, urgent: URGENT.has(rule) || theme === "frontCombat", loop: rule === "music-box" || LOOPING.has(theme), world: worldIdOf(this.g.world), moods: [...moodsOf(skyState(this.g.timeOfDay), {rain: scene.rain, snow: !!scene.is.snow, danger: scene.danger}), ...(scene.frontier?.moods ?? [])]});
  }

  /** Query. A snapshot for the debug overlay and tests: the winning rule and what the engine plays. */
  stats() { return {...this.engine.stats(), rule: this.decision.rule, scene: this.scene ? {is: this.scene.is, counts: this.scene.counts} : null, box: this.box}; }
}
