/**
 * The Ages manager: one per game. It switches the game between the home world and the Age worlds without reloading the page,
 * keeps each world's state while you are away, runs the machines of the Age you are in, and supplies the Age's sky.
 *
 * MULTIPLAYER NOTE: `link(id)` is the one function that moves a player between worlds. Today it swaps the whole local game. When
 * rooms carry more than one world, a player links on their own: call the same function with that player's state.
 */
import {CURRENT_ERA} from "../world/era.js";
import {AGES, HOME, ageById, ageSeed, parseAgeSeed} from "./catalog.js";
import {ageSky} from "./sky.js";
import {cloudsShown} from "./skyflags.js";
import {blocks} from "../blocks.js";
import {ITEM} from "../items.js";
import {PLACE_RUNTIMES} from "./mech/index.js";
import {KettleRuntime} from "./mech/kettle.js";
import {BoughRuntime} from "./mech/bough.js";
import {NoonRuntime} from "./mech/noon.js";
import {LowTideRuntime} from "../worlds/lowtide/runtime.js";
import {CinderRuntime} from "../worlds/cinder/runtime.js";
import {AmateriaRuntime} from "../worlds/amateria/runtime.js";
import {FrontRuntime} from "../front/runtime.js";
import {FrontierRuntime} from "../frontier/world/runtime.js";
import {YellowRoomsRuntime} from "../liminal/runtime.js";
import {LEVEL_RUNTIMES} from "../liminal/levels/runtimes.js";
import {Notebook} from "../liminal/guide/notebook.js";
import {levelCard} from "../liminal/guide/levels.js";
import {Preview} from "./preview.js";
import {BookStands} from "./bookstands.js";
import {OPEN_SECONDS} from "./bookrig.js";

/** The machines of each Age that has any. */
const RUNTIMES = {kettle: KettleRuntime, bough: BoughRuntime, noonwatch: NoonRuntime, lowtide: LowTideRuntime, cinder: CinderRuntime, amateria: AmateriaRuntime, front: FrontRuntime, frontier: FrontierRuntime, yellowrooms: YellowRoomsRuntime, ...LEVEL_RUNTIMES}; // LEVEL_RUNTIMES: the other Backrooms levels (liminal/levels/)
/** Seconds the screen takes to fade out and in when linking. */
const FADE_SECONDS = 0.55;
/** Below this y an Age with a void (clouds under the island) puts you back at its arrival point, without harm. */
const VOID_Y = {noonwatch: 22};
/** Share of a book's opening that plays in the world (the cover swings, the pages riffle) before the reading screen fades in, and the page-flip sound's share. */
const READ_AFTER = 0.92, FLIP_AT = 0.4;
/** Milliseconds between checks while waiting for a world to load. */
const LOAD_POLL_MS = 60;

const wait = ms => new Promise(r => setTimeout(r, ms));

export class Ages {
  /**
   * @param {object} game - the Game
   * @param {number} daySeconds - seconds in a full day
   */
  constructor(game, daySeconds) {
    this.g = game; this.daySeconds = daySeconds;
    /** Id of the Age the player is in, or null at home. */
    this.id = null;
    this.run = null;
    /** Ids of the Ages whose name card has been shown in this game session (titleCard). */
    this.titled = new Set();
    /** The Wanderer's Notebook (liminal/guide/notebook.js): kept here, not in a world, because it follows the player from level to level; saved as `backrooms` of the home world. */
    this.notebook = new Notebook();
    this.homeSeed = null;
    /** Snapshot of the home world while the player is away (null at home). */
    this.homeSpec = null;
    /** Saved states of the Ages left behind: {id: spec}. */
    this.saved = {};
    this.linking = false; this.switching = false; this.elapsed = 0;
    /** The live view of a book's panel while a book is open, or null. */
    this.preview = null;
    /** The books on the pedestals of the loaded world (bookstands.js), or null. */
    this.stands = null;
    /** A book that is opening: {data (the "book" event), rig (on a pedestal, or null: the hand's), wait, flip} until the reading screen comes up; then {data, rig, shown: true} until it is closed. */
    this.reading = null;
  }

  /** Query. Catalog entry of the current Age, or null. */
  get age() { return this.id ? ageById(this.id) : null; }

  /* ---------------- linking ---------------- */

  /** Query. The spec for an Age the player has never visited, carrying the pack and health from `raw`. */
  freshSpec(age, raw) {
    const [x, y, z] = age.spawn;
    return {
      name: age.name, ...(age.liminal ? {era: CURRENT_ERA} : {}), seed: ageSeed(age.id, this.homeSeed), extras: [], mode: raw.mode, time: age.look.time ?? 0.3, districts: false,
      player: {x, y, z, yaw: age.yaw, pitch: 0, health: raw.player.health, hunger: raw.player.hunger, saturation: raw.player.saturation, spawn: [x, y, z], flying: false},
      inventory: raw.inventory, crew: raw.crew, edits: new Map(), containers: [], zips: [], friends: [], atlas: [], finds: null, light: null, players: [],
    };
  }

  /**
   * Command. Links the player to an Age (or "home"): fades out, stores the world left behind, starts the target world, fades in.
   * No page reload. Resolves when the new world is playable.
   *
   * @param {string} id - Age id or "home"
   * @param {object} [opts]
   * @param {(spec: object, raw: object) => object|void} [opts.arrive] - called with the target world's spec and the snapshot of the world left
   *   behind, before the target starts: may change the spec (where the player arrives, a spaceship that comes along) and the snapshot (the ship leaves it)
   * @param {{color: string, seconds: number, sound: string}} [opts.quiet] - a link that is a door and not a teleport (the Tardis): the cover is this colour and this long, this sound plays
   *   instead of the whoosh, and the loading bar waits one second before it shows (ui/App.svelte), so a world that comes up fast is only a flash
   */
  async link(id, {arrive, quiet} = {}) {
    const g = this.g;
    if (this.linking || id === (this.id ?? "home")) return;
    if (id !== "home" && !ageById(id)) throw new Error(`unknown Age ${id}`);
    this.linking = true;
    const seconds = quiet?.seconds ?? FADE_SECONDS, color = quiet?.color ?? null;
    try {
      g.emit("fade", {on: true, seconds, color});
      g.sound(quiet?.sound ?? "link_whoosh");
      await wait(seconds * 1000);
      const raw = g.rawSnapshot();
      raw.ageState = this.run?.toJSON() ?? null;
      if (this.id !== null && !this.homeSpec) this.homeSpec = this.freshHome(); // a world started straight in an Age (a cube world demo) has no stashed home
      if (this.id === null) { this.homeSpec = raw; this.homeSeed = raw.seed; } else this.saved[this.id] = raw;
      let spec;
      if (id === "home") spec = {...this.homeSpec, inventory: raw.inventory, crew: raw.crew, mode: raw.mode, player: {...this.homeSpec.player, health: raw.player.health, hunger: raw.player.hunger, saturation: raw.player.saturation}};
      else spec = this.saved[id] ? {...this.saved[id], inventory: raw.inventory, crew: raw.crew, mode: raw.mode, player: {...this.saved[id].player, health: raw.player.health, hunger: raw.player.hunger, saturation: raw.player.saturation}} : this.freshSpec(ageById(id), raw);
      if (arrive) spec = arrive(spec, raw) ?? spec; // space/runtime.js: a ship landing on another world
      this.switching = true;
      g.start(spec);
      this.switching = false;
      g.quietLoad = !!quiet;
      while (g.loading) await wait(LOAD_POLL_MS);
      g.quietLoad = false;
      g.emit("fade", {on: false, seconds, color});
    } catch (err) {
      g.quietLoad = false;
      g.emit("fade", {on: false, seconds, color}); // a start that threw left the screen faded out and `linking` set: every later link returned early, for good
      throw err;
    } finally { this.linking = false; this.switching = false; }
    this.titleCard(id);
  }

  /**
   * Command. Shows the Age's name card once per game session, the first time you arrive in it (the home world has none: you know it). Adds `id` to `titled`. A Backrooms level shows its card on every arrival.
   * @param {string} id - Age id
   */
  titleCard(id) {
    if (id === "home") return;
    const age = ageById(id), level = levelCard(id);
    if (level) { this.cards = (this.cards ?? 0) + 1; this.g.emit("age-title", {...level, trim: age.trim, key: `${id}:card${this.cards}`}); return; } // a Backrooms level: "Level N", its name and its feel, on every arrival (liminal/guide/levels.js)
    if (this.titled.has(id)) return;
    this.titled.add(id);
    this.g.emit("age-title", {name: age.name, blurb: age.blurb, trim: age.trim, key: `${id}:${this.titled.size}`});
  }

  /** Query. The spec of an Age never visited in this game, as its far side needs it to stream the land (no player, no edits): the Age's seed for the home seed. */
  unvisited(id) { return {seed: ageSeed(id, this.homeSeed), extras: [], edits: new Map()}; }

  /** Query. A home world never visited in this game (the game started in an Age): the home seed, the player put on open ground near its spawn. */
  freshHome() {
    return {name: HOME.name, seed: this.homeSeed, extras: [], mode: "survival", time: 0.3, player: {}, edits: new Map(), containers: [], zips: [], friends: [], atlas: [], finds: null, light: null};
  }

  /** Command. Called by Game.start after the world exists: finds out which Age this is and builds its machines. */
  onStart(spec) {
    const parsed = parseAgeSeed(spec.seed);
    this.id = parsed ? parsed[0] : null;
    this.elapsed = 0;
    if (!this.switching) { // a new or loaded world: forget the stashes of the old one
      this.homeSpec = null; this.homeSeed = parsed ? parsed[1] : spec.seed;
      this.saved = spec.ages ?? {};
      this.notebook = new Notebook(spec.backrooms ?? null); // the notebook of the loaded world
    } else if (this.id === null) this.homeSpec = null;
    const Runtime = this.id ? RUNTIMES[this.id] ?? PLACE_RUNTIMES[this.id] : null; // PLACE_RUNTIMES: the seven later Ages (mech/index.js)
    this.run = Runtime ? new Runtime(this.g, spec.ageState ?? null) : null;
    this.stands = new BookStands(this.g);
  }

  /** Command. Called by Game.stopWorld: frees what the machines made and any open preview. */
  onStop() { this.run?.dispose(); this.run = null; this.closePreview(); this.stands?.dispose(); this.stands = null; this.reading = null; this.g.hand?.setBookOpen(false); }

  /** Command. Starts the live panel view of an Age (or "home") into a canvas. */
  openPreview(id, canvas) { this.closePreview(); this.preview = new Preview(this.g, id, canvas); }

  /** Command. Stops and frees the live panel view. */
  closePreview() { this.preview?.dispose(); this.preview = null; }

  /** Command. Called by Game.draw before the main render: draws the panel view while a book is open. */
  drawPreview(dt) { this.preview?.frame(dt); }

  /** Command. Called by Game.draw each frame: moves the books on the pedestals, and brings up the reading screen once an opening book is open far enough. */
  drawBooks(dt) {
    this.stands?.update(dt);
    const r = this.reading;
    if (!r || r.shown) return;
    r.wait -= dt;
    if (!r.flipped && r.wait <= r.flip) { r.flipped = true; this.g.sound("page_flip", ...r.at); }
    if (r.wait <= 0) { r.shown = true; this.g.emit("book", r.data); }
  }

  /**
   * Command. Starts a book opening: the book on its pedestal (`rig`), or the one in the hand (null), swings open in the world; when it is
   * open the reading screen (the "book" event) comes up. The screen's close calls `bookClosed`.
   *
   * @param {object} data - the "book" event
   * @param {BookRig|null} rig
   * @param {number[]} at - where the sounds are heard
   */
  beginReading(data, rig, at) {
    if (this.reading) return;
    this.reading = {data, rig, at, wait: OPEN_SECONDS * READ_AFTER, flip: OPEN_SECONDS * READ_AFTER * (1 - FLIP_AT), shown: false, flipped: false};
    if (rig) rig.setTarget(1); else this.g.hand.setBookOpen(true);
    this.g.sound("page_turn", ...at);
  }

  /** Command. A page of the open book in the hand was turned (dir 1 forward, -1 back): a leaf of the hand model swings and the page sound plays. */
  pageTurned(dir) {
    const rig = this.g.hand.model?.rig, p = this.g.player.body;
    rig?.flip(dir);
    this.g.sound("page_flip", p.x, p.y, p.z);
  }

  /** Command. The reading screen closed: the book closes again, the opening played backwards. */
  bookClosed() {
    const r = this.reading;
    this.reading = null;
    if (!r) return;
    if (r.rig) r.rig.setTarget(0); else this.g.hand.setBookOpen(false);
  }

  /* ---------------- per frame ---------------- */

  /** Command. One game step in an Age: machines, the Age's clock, the void. */
  update(dt) {
    if (!this.id || this.g.loading) return;
    const g = this.g, look = this.age.look;
    this.elapsed += dt;
    this.run?.update(dt);
    const t = this.run?.timeOfDay?.();
    if (t !== undefined) g.timeOfDay = t;
    else if (look.time !== null) g.timeOfDay = (look.time + this.elapsed * look.rate / this.daySeconds) % 1;
    const voidY = VOID_Y[this.id];
    if (voidY !== undefined && g.player.body.y < voidY) { const s = this.age.spawn; g.player.teleport(s[0], s[1], s[2]); g.sound("link_whoosh"); g.say("The clouds give you back"); }
  }

  /**
   * Query. The dynamic lights the Age's runtime adds to the frame ([[x, y, z, level]]; a runtime may have none, and the home world has no runtime).
   * @param {number[]} eye - [x, y, z] of the camera @returns {number[][]}
   */
  lights(eye) { return this.run?.lights?.(eye) ?? []; }

  /** Query. Sky arguments for the renderer (empty at home). */
  skyArgs() {
    if (!this.id) return {};
    const look = this.run?.skyLook?.() ?? this.age.look; // a machine may darken the sky (the Front's night raid)
    return {sky: ageSky(look, this.g.timeOfDay), clouds: cloudsShown(look) ? undefined : false, mist: look.mist, ambient: look.ambient, fogScale: this.run?.fogScale?.() ?? look.fog}; // a machine may push the fog back (Tallow Moor's cairns)
  }

  /* ---------------- using blocks and books ---------------- */

  /**
   * Command. Right click on a block with an Age use. Returns whether it was handled.
   *
   * @param {object} t - the aimed target {x, y, z, id}
   * @returns {boolean}
   */
  use(t) {
    const def = blocks[t.id];
    if (!def.ageUse) return false;
    if (def.ageUse === "book") { this.beginReading({id: def.ageTo, lectern: true}, this.stands?.at(t.x, t.y, t.z) ?? null, [t.x + 0.5, t.y + 0.5, t.z + 0.5]); return true; }
    if (def.ageUse === "note") { this.openNote(t); return true; }
    if (def.ageUse.startsWith("tardis:")) return this.g.tardis.useConsole(def.ageUse, t); // the console of a Tardis: its inside is in this world (tardis/interior.js)
    return this.run?.use(def.ageUse, t, def) ?? false;
  }

  /** Command. Opens the journal at a stand as a readable page. */
  openNote(t) {
    const here = this.age?.notes?.find(n => n.at[0] === t.x && n.at[1] === t.y && n.at[2] === t.z);
    this.g.emit("book", {note: here ?? {title: "Journal", text: "The pages are blank."}});
    this.g.sound("page_turn", t.x + 0.5, t.y + 0.5, t.z + 0.5);
  }

  /** Command. Opens the book screen for a book in the pack. */
  openBook(id) { const p = this.g.player.body; this.beginReading({id, lectern: false}, null, [p.x, p.y, p.z]); }

  /** Command. Copies a lectern's book into the pack (the lectern keeps its own). Does nothing if the pack already has it. */
  takeBook(id) {
    const g = this.g, key = ITEM[`book_${id}`];
    if (g.inventory.count(`book_${id}`) > 0) { g.say("You already carry this book"); return; }
    g.inventory.add(key, 1);
    g.say(`${ageById(id).name}: book added to your pack`);
  }

  /* ---------------- saving ---------------- */

  /**
   * Query. A save snapshot of the whole game. When the player is in an Age the top level is the home world (so loading puts you home)
   * and every Age's state is in `ages`.
   *
   * @param {object} raw - the current world's snapshot
   */
  wrap(raw) {
    if (this.id === null) return {...raw, ages: this.saved, backrooms: this.notebook.toJSON()};
    const home = this.homeSpec ?? this.freshHome(); // a game started straight in an Age has not stashed its home yet
    const here = {...raw, ageState: this.run?.toJSON() ?? null};
    return {...home, inventory: raw.inventory, crew: raw.crew, mode: raw.mode, player: {...home.player, health: raw.player.health, hunger: raw.player.hunger, saturation: raw.player.saturation}, ages: {...this.saved, [this.id]: here}, backrooms: this.notebook.toJSON()};
  }
}

export {AGES, HOME};
