/**
 * The Amateria runtime (an Age runtime, ages/manager.js): the three machines, the tower's door and switchboard, the ride, and the weather of a
 * dusk that never ends (far lightning, thunder, wind chimes).
 *
 * Every machine keeps its state in `state` (saved with the Age) and draws it with block edits (ages/mech/util.js putBlock), so a reload shows what
 * the player left. Orbs and the ride are meshes that move along polylines (orbs.js). Per frame the work is a few movers, two timers and the
 * lightning; nothing scans the world.
 */
import {AgeRuntime} from "../../ages/mech/base.js";
import {putBlock} from "../../ages/mech/util.js";
import {Lightning} from "../../weather/lightning.js";
import {ID} from "../../blocks.js";
import {AMATERIA_AGE, DECK_Y, SEA_Y, TOWER, FAR_LIGHT, DIAL_AT, ISLETS} from "./age.js";
import {inWalk} from "./gen.js";
import {MACHINES, layout, beamCells, orbBoardPath, FLIP_KEY} from "./machines.js";
import {beamTilt, chimeRun, tumbleRun, CHIME_PITCHES, HOOKS, PAN_SLOTS, FLIPPERS, HOOP_COUNT, TUMBLE_ORBS, flipperIndex} from "./puzzles.js";
import {doorCells} from "./tower.js";
import {rideSpeeds, cumulative, STEP} from "./track.js";
import {makeOrb, Mover, SMALL_ORB, RIDE_ORB} from "./orbs.js";

/** Machine orbs: blocks per second on the Chime Run's rail and on the Tumble Board, the gap between two Tumble orbs (seconds), and how long a finished run waits before the machine resets. */
const CHIME_SPEED = 4.5, BOARD_SPEED = 9, ORB_GAP = 1.1, RESET_AFTER = 1.6;
/** The drum plays one note every this many seconds. */
const DRUM_GAP = 0.55, DRUM_LEAD = 0.25;
/** Pitch of the knock a pan slot gives when set empty, wood, bronze or lead. */
const SLOT_KNOCK = [1.5, 1.2, 0.9, 0.6];
/** Branch names, left to right, for the toast. */
const BRANCH = ["left", "straight", "right"], GLYPH_KEY = ["amt_glyph_l", "amt_glyph_s", "amt_glyph_r"], DIAL_KEY = ["amt_dial_l", "amt_dial_s", "amt_dial_r"];
/** The ride: the orb's start speed (blocks per second), the player's feet above the rail's groove floor, the orb's centre above it, and the seconds it waits at a dead end before it takes you back. */
const START_SPEED = 3, FEET_OVER = 0.1, CENTRE_OVER = 1.5, DEAD_END_WAIT = 2.6;
/** How near the cradle (blocks, horizontal) the player has to stand to start the ride. */
const CRADLE_REACH = 3;
/** Rail clack sound while riding: seconds between clacks at the slowest speed; the interval shrinks with speed. */
const CLACK_BASE = 0.5, CLACK_SPEED = 10;
/** Ring gates: where the player is told about them is the track (track.js `rings`); the note a gate rings is its number in this cycle of pitches. */
const GATE_PITCHES = [1, 1.125, 1.25, 1.5, 1.667];
/** Weather: seconds between far strikes (random between the two), how far they land (blocks), the cloud height, the share of strikes that hit the tower's rod, light of a far and a rod strike. */
const STRIKE_EVERY = [9, 26], STRIKE_FAR = [260, 420], CLOUD_Y = 150, ROD_SHARE = 0.22, FAR_LIGHT_LEVEL = 0.5, ROD_LIGHT_LEVEL = 1;
/** Wind chimes: seconds between two chimes (random between), their pitch range and volume; they ring near the tower or the walkways, at the player's side. */
const CHIME_EVERY = [5, 14], CHIME_PITCH = [1.8, 3.2], CHIME_VOLUME = 0.28, CHIME_SIDE = 9;
/** Flash of the sky at a strike: the colours the zenith, horizon and light go to at full flash. */
const FLASH = {zenith: [0.7, 0.6, 0.95], horizon: [1, 0.85, 0.8], light: [1.7, 1.6, 2]};
/** Machine names for the toasts, the rock each one stands on, and where the lamp that starts the ride stands (the cupola, one step from the cradle). */
const MACHINE_NAME = ["The Weighbridge", "The Chime Run", "The Tumble Board"], MACHINE_ROCK = ["north", "east", "west"], LAMP_AT = [2, TOWER.cupolaFloor + 1, -1];
/** A pulled lever stays down this long (seconds). */
const LEVER_DOWN = 0.5;
/** Ambience: seconds between two events (random between), by kind; and how far they sound from the player (blocks). The sea laps near the water, the planks creak on the walkways, a buoy bell tolls far out, the eaves drip at the tower. */
const LAP_EVERY = [2.5, 6], CREAK_EVERY = [7, 16], BUOY_EVERY = [22, 48], DRIP_EVERY = [2, 6], LAP_NEAR = [6, 14], CREAK_NEAR = [3, 6], BUOY_FAR = [34, 44], DRIP_NEAR = 5;
/** The sea is only heard below this height over the deck; the drips only within this distance of the tower's axis. */
const SEA_HEARD_ABOVE_DECK = 12, DRIP_TOWER_R = 14;
/** A machine is heard (it creaks, clicks, hums) within this many blocks, once every few seconds (random between). */
const MACHINE_HEARD = 26, BEAM_EVERY = [6, 12], HOOP_EVERY = [2, 5], BOARD_EVERY = [3, 8], MACHINE_VOLUME = 0.4, HOOP_HUM_VOLUME = 0.2;
/** Chime stands ring when you walk past: the player's reach (blocks), how often the stands are looked for (seconds), and the seconds a stand stays quiet after it rang. */
const CHIME_REACH = 2, CHIME_SCAN = 0.25, CHIME_REST = 5;
/** After the gong: seconds until the chimes answer, until thunder answers, and the chance that it does. */
const GONG_CHIMES_AFTER = 1.4, GONG_THUNDER_AFTER = 2.6, GONG_THUNDER_CHANCE = 0.4;
/** The tower's iron hums this long (seconds) before a strike on the rod. */
const ROD_WARNING = 1.8;
/** The ride: how often the rolling rumble sounds at the slowest speed (seconds, shrinks with speed), the speed above which wind rushes, and the loudest rumble. */
const ROLL_BASE = 0.55, RUSH_FROM = 14, ROLL_LOUDEST = 0.55;
/** Wind rush on the ride: seconds between two rushes, the speed range over RUSH_FROM that takes it to full volume, and its loudest. */
const RUSH_EVERY = 0.9, RUSH_RANGE = 24, RUSH_LOUDEST = 0.5;

/** Dusk time of the Age and the dawn the sky eases to once the ride is done (day fraction), and the seconds the change takes. */
const DUSK = AMATERIA_AGE.look.time, DAWN = 0.55, DAWN_SECONDS = 90;

const same = (a, t) => a[0] === t.x && a[1] === t.y && a[2] === t.z;
const mixv = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const rand = ([lo, hi]) => lo + Math.random() * (hi - lo);

export class AmateriaRuntime extends AgeRuntime {
  /**
   * @param {object} game - the Game
   * @param {object|null} state - toJSON of an earlier session, or a demo's start (`autoDials: true` sets the dials to the true route)
   */
  constructor(game, state) {
    super(game);
    const gen = game.world.terrain.amateria;
    this.ride = gen.ride; this.seeds = gen.seeds; this.route = gen.route;
    this.layouts = Object.fromEntries(MACHINES.map(n => [n, layout(n, gen.seed)]));
    this.state = {solved: [false, false, false], slots: Array(PAN_SLOTS).fill(0), hook: 1, tuning: Array(HOOP_COUNT).fill(1), flips: Array(FLIPPERS).fill(false), dials: [1, 1, 1], rode: false, dawn: 0};
    this.beamDrawn = new Map(beamCells(-1, 1).map(e => [this.cellKey(this.layouts.weighbridge.at(e.lx, e.y, e.lz)), e.key])); // what the generator drew
    if (state) { Object.assign(this.state, state); if (state.autoDials) this.state.dials = [...this.route]; delete this.state.autoDials; this.paintAll(); }
    this.busy = {chime: false, tumble: false};
    this.movers = []; this.riding = null;
    this.lightning = new Lightning(game.renderer.scene);
    this.nextStrike = 4 + Math.random() * 6; this.nextChime = 3;
    this.clack = 0;
    this.time = 0; this.chimeScan = 0; this.chimeRest = new Map();
    this.amb = {lap: rand(LAP_EVERY), creak: rand(CREAK_EVERY), buoy: rand(BUOY_EVERY), drip: rand(DRIP_EVERY), beam: rand(BEAM_EVERY), hoop: rand(HOOP_EVERY), board: rand(BOARD_EVERY)};
  }

  /* ---------------- block drawing ---------------- */

  cellKey([x, y, z]) { return `${x},${y},${z}`; }
  put([x, y, z], key) { putBlock(this.g.world, x, y, z, key); }

  /** Command. Draws every machine from the state (a saved or demo start; a fresh Age is drawn by the generator). */
  paintAll() {
    const {solved, slots, hook, tuning, flips, dials} = this.state, W = this.layouts.weighbridge, C = this.layouts.chime, T = this.layouts.tumble;
    slots.forEach((v, i) => this.put(W.slots[i], `amt_slot_${v}`));
    this.put(W.hook, `amt_hook_${hook}`);
    this.drawBeam(beamTilt(hook, slots), hook, true);
    tuning.forEach((v, i) => this.put(C.pegs[i], `amt_peg_${v}`));
    flips.forEach((f, i) => this.put(T.flippers[i], FLIP_KEY[+f]));
    this.dialCells().forEach((p, i) => this.put(p, DIAL_KEY[dials[i]]));
    solved.forEach((s, k) => { if (s) this.paintSolved(k); });
    this.refreshLamp();
    if (this.state.rode) this.openFarLight();
  }

  /** Command. The blue lamp is dark until all three machines are done, then it lights. */
  refreshLamp() { this.put(LAMP_AT, this.state.solved.every(Boolean) ? "amt_ride_lamp" : "amt_ride_lamp_off"); }

  /** Query. The three dial cells on the switchboard. */
  dialCells() { return DIAL_AT.map(([dx, dz]) => [TOWER.x + dx, TOWER.cupolaFloor + 1, TOWER.z + dz]); }

  /** Command. Redraws the Weighbridge's beam for a tilt: clears the cells of the old drawing that the new one does not use, then writes the new ones. */
  drawBeam(tilt, hook, fresh = false) {
    const W = this.layouts.weighbridge, next = new Map(beamCells(tilt, hook).map(e => [this.cellKey(W.at(e.lx, e.y, e.lz)), e.key]));
    for (const [k] of this.beamDrawn ?? []) if (!next.has(k)) { const [x, y, z] = k.split(",").map(Number); this.put([x, y, z], 0); }
    for (const [k, key] of next) if (fresh || this.beamDrawn?.get(k) !== key) { const [x, y, z] = k.split(",").map(Number); this.put([x, y, z], key); }
    this.beamDrawn = next;
  }

  /** Command. The solved look of machine k: its glyph lights and its seal on the tower door goes. */
  paintSolved(k) {
    this.put(this.layouts[MACHINES[k]].glyph, GLYPH_KEY[this.route[k]]);
    for (const d of doorCells()) if (d.k === k) this.put([d.x, d.y, d.z], 0);
  }

  /** Command. The Far Light's door seal goes (the ride is done). */
  openFarLight() { for (let dy = 0; dy < 3; dy++) this.put([FAR_LIGHT.x, DECK_Y + 1 + dy, FAR_LIGHT.z + 3], 0); }

  /* ---------------- using blocks ---------------- */

  /**
   * Command. Right click on a block with an Amateria use.
   *
   * @param {string} kind - the block's `ageUse` @param {object} t - the aimed target @returns {boolean} handled
   */
  use(kind, t) {
    if (this.riding) return true;
    const W = this.layouts.weighbridge, C = this.layouts.chime, T = this.layouts.tumble;
    switch (kind) {
      case "slot": { const i = W.slots.findIndex(p => same(p, t)); return i >= 0 && this.cycleSlot(i, t); }
      case "hook": return same(W.hook, t) && this.cycleHook(t);
      case "peg": { const i = C.pegs.findIndex(p => same(p, t)); return i >= 0 && this.cyclePeg(i, t); }
      case "drum": return same(C.drum, t) && this.playPhrase(t);
      case "flip": { const i = T.flippers.findIndex(p => same(p, t)); return i >= 0 && this.toggleFlip(i, t); }
      case "lever": return same(C.lever, t) ? this.runChime(t) : same(T.lever, t) ? this.runTumble(t) : false;
      case "dial": { const i = this.dialCells().findIndex(p => same(p, t)); return i >= 0 && this.turnDial(i, t); }
      case "ride": return this.startRide();
      case "seal": return this.touchSeal(t);
      case "glyph": return this.touchGlyph(t);
      case "cradle": return this.touchCradle(t);
      case "hoop": return this.touchHoop(t);
      case "weight": return this.touchWeight(t);
      case "gong": return this.strikeGong(t);
      case "chimes": return this.ringChimes(t);
      default: return false;
    }
  }

  /** Command. A click that did something: the lever's clunk at the block. */
  click(t, pitch = 1) { this.g.sound("lever_clunk", t.x + 0.5, t.y + 0.5, t.z + 0.5, {pitch}); return true; }

  /** Command. A lever is pulled: it goes down for a moment, with its ratchet and clunk. */
  pullLever(t) {
    this.put([t.x, t.y, t.z], "amt_lever_down");
    this.g.sound("am_lever", t.x + 0.5, t.y + 0.5, t.z + 0.5);
    this.after(LEVER_DOWN, () => this.put([t.x, t.y, t.z], "amt_lever"));
    return true;
  }

  /** Command. Marks machine k solved: glyph, seal, a gong and a line of text. */
  solve(k) {
    if (this.state.solved[k]) return;
    this.state.solved[k] = true; this.paintSolved(k); this.refreshLamp();
    const name = MACHINE_NAME[k], door = doorCells().find(d => d.k === k), g = this.layouts[MACHINES[k]].glyph;
    this.g.sound("bell_note", g[0] + 0.5, g[1] + 0.5, g[2] + 0.5, {pitch: 0.5, volume: 1});
    this.after(0.5, () => this.g.sound("stone_scrape", door.x + 0.5, door.y + 0.5, door.z + 0.5, {volume: 1}));
    const left = this.state.solved.filter(s => !s).length;
    if (!left) this.after(1, () => this.g.sound("am_hum", LAMP_AT[0] + 0.5, LAMP_AT[1] + 0.5, LAMP_AT[2] + 0.5, {volume: 0.8, pitch: 1.5}));
    this.say(`${name} is done. Its glyph lights: ${BRANCH[this.route[k]]}. ${left ? `A seal on the tower door goes dark. ${left} to go.` : "The last seal goes dark: the tower is open."}`);
  }

  /* ---- things that only answer when touched ---- */

  /** Command. A sealed door: a dull knock, and which machine opens it. */
  touchSeal(t) {
    this.g.sound("am_seal_knock", t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: 0.9});
    const door = doorCells().find(d => d.x === t.x && d.y === t.y && d.z === t.z);
    if (door) this.say(`The seal of ${MACHINE_NAME[door.k]} is shut. Its machine is on the ${MACHINE_ROCK[door.k]} rock.`);
    else this.say("This door is sealed. It opens for the one who rides to the end of the track.");
    return true;
  }

  /** Command. A glyph plate: lit (its machine is done) or dark, and the marks of the Tumble Board. */
  touchGlyph(t) {
    const k = MACHINES.findIndex(n => same(this.layouts[n].glyph, t));
    this.g.sound("am_glass_tap", t.x + 0.5, t.y + 0.5, t.z + 0.5, {pitch: k >= 0 && this.state.solved[k] ? 1.3 : 0.8, volume: 0.7});
    if (k >= 0) this.say(this.state.solved[k] ? `${MACHINE_NAME[k]}: its glyph says ${BRANCH[this.route[k]]}.` : `${MACHINE_NAME[k]} is not done yet: its glyph is dark.`);
    else this.say("These marks show the bin each orb must land in.");
    return true;
  }

  /** Command. The cradle: a glassy ring, and what is missing before the ride. */
  touchCradle(t) {
    this.g.sound("am_glass_tap", t.x + 0.5, t.y + 0.5, t.z + 0.5, {pitch: 0.6, volume: 0.8});
    this.say(this.state.solved.every(Boolean) ? "The cradle is ready. Stand on the pad and touch the blue lamp." : "The cradle waits. The lamp stays dark until all three machines are done.");
    return true;
  }

  /** Command. A hoop of the Chime Run rings the note of its peg. */
  touchHoop(t) {
    const hoops = this.layouts.chime.hoops, i = hoops.findIndex(h => h.some(p => same(p, t)));
    if (i < 0) return false;
    this.g.sound("bell_note", t.x + 0.5, t.y + 0.5, t.z + 0.5, {pitch: CHIME_PITCHES[this.state.tuning[i]], volume: 0.8});
    return true;
  }

  /** Command. The pan and the glass weight of the Weighbridge: a tap on metal or glass. */
  touchWeight(t) {
    const glass = this.g.world.getBlock(t.x, t.y, t.z) === ID.amt_orb_weight;
    this.g.sound(glass ? "am_glass_tap" : "bell_note", t.x + 0.5, t.y + 0.5, t.z + 0.5, glass ? {volume: 0.8} : {pitch: 0.7, volume: 0.5});
    return true;
  }

  /** Command. The gong: it rings long, the chimes answer, and sometimes the thunder does. */
  strikeGong(t) {
    const at = [t.x + 0.5, t.y + 0.5, t.z + 0.5];
    this.g.sound("am_gong", ...at, {volume: 1});
    this.after(GONG_CHIMES_AFTER, () => this.g.sound("am_chimes", ...at, {volume: 0.5}));
    if (Math.random() < GONG_THUNDER_CHANCE) { this.after(GONG_THUNDER_AFTER, () => this.farStrike()); this.say("The gong rolls out over the sea. Far away, thunder answers."); }
    return true;
  }

  /** Command. A wind chime stand rung by a hand. */
  ringChimes(t) { this.g.sound("am_chimes", t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: 0.9}); return true; }

  /* ---- Weighbridge ---- */

  cycleSlot(i, t) {
    if (this.state.solved[0]) { this.say("The beam is locked: it is done."); return true; }
    this.state.slots[i] = (this.state.slots[i] + 1) % 4;
    this.put(this.layouts.weighbridge.slots[i], `amt_slot_${this.state.slots[i]}`);
    this.g.sound("am_knock", t.x + 0.5, t.y + 0.5, t.z + 0.5, {pitch: SLOT_KNOCK[this.state.slots[i]], volume: 0.8}); // empty, wood, bronze and lead each knock at their own pitch
    return this.weighed(t);
  }

  cycleHook(t) {
    if (this.state.solved[0]) { this.say("The beam is locked: it is done."); return true; }
    this.state.hook = this.state.hook % HOOKS + 1;
    this.put(this.layouts.weighbridge.hook, `amt_hook_${this.state.hook}`);
    this.g.sound("am_gear", t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: 0.8});
    return this.weighed(t);
  }

  /** Command. The beam settles after a change; level means the machine is done. */
  weighed(t) {
    const {hook, slots} = this.state, tilt = beamTilt(hook, slots);
    this.drawBeam(tilt, hook);
    this.g.sound("winch_creak", t.x + 0.5, t.y + 0.5, t.z + 0.5, {pitch: 1.2, volume: 0.6});
    if (tilt === 0) this.after(0.6, () => this.solve(0));
    else this.say(tilt > 0 ? "The pan side is heavier: the beam tips toward it." : "The orb side is heavier: the beam tips toward it.");
    return true;
  }

  /* ---- Chime Run ---- */

  cyclePeg(i, t) {
    if (this.state.solved[1] || this.busy.chime) { this.say(this.state.solved[1] ? "The Chime Run is done." : "Wait for the orb."); return true; }
    this.state.tuning[i] = (this.state.tuning[i] + 1) % 3;
    this.put(this.layouts.chime.pegs[i], `amt_peg_${this.state.tuning[i]}`);
    this.g.sound("bell_note", t.x + 0.5, t.y + 0.5, t.z + 0.5, {pitch: CHIME_PITCHES[this.state.tuning[i]], volume: 0.6});
    return true;
  }

  /** Command. The drum plays the five notes of the phrase. */
  playPhrase(t) {
    this.g.sound("am_boom", t.x + 0.5, t.y + 0.5, t.z + 0.5, {volume: 0.8});
    this.seeds.phrase.forEach((n, k) => this.after(DRUM_LEAD + k * DRUM_GAP, () => this.g.sound("bell_note", t.x + 0.5, t.y + 0.5, t.z + 0.5, {pitch: CHIME_PITCHES[n], volume: 0.9})));
    return true;
  }

  runChime(t) {
    if (this.state.solved[1]) { this.say("The Chime Run is done."); return true; }
    if (this.busy.chime) return true;
    this.busy.chime = true; this.pullLever(t);
    const C = this.layouts.chime, {passed, ok} = chimeRun(this.seeds.phrase, this.state.tuning), path = C.orbPath;
    const marks = C.hoopZ.map((lz, i) => ({s: lz + 1, fn: m => this.hoopHit(i, i < passed, m)}));
    this.chimeMover = new Mover(this.g.renderer.scene, makeOrb(SMALL_ORB), path, {speed: CHIME_SPEED, marks, onDone: m => {
      if (!ok) this.g.sound("splash", ...m.here().p);
      this.after(0.4, () => this.endChime(ok));
    }});
    this.movers.push(this.chimeMover);
    return true;
  }

  /** Command. The orb reaches hoop i: it rings (lit) or turns it red and stops the orb. */
  hoopHit(i, good, m) {
    const C = this.layouts.chime, [x, y, z] = m.here().p;
    for (const p of C.hoops[i]) this.put(p, good ? "amt_hoop_lit" : "amt_hoop_bad");
    this.g.sound("bell_note", x, y, z, {pitch: CHIME_PITCHES[this.state.tuning[i]], volume: good ? 1 : 0.5});
    if (!good) m.length = m.s; // a wrong hoop stops the orb there: the mover ends at this distance
  }

  /** Command. A run ends: everything resets, or the machine is solved. */
  endChime(ok) {
    this.busy.chime = false;
    this.disposeMover(this.chimeMover);
    if (ok) { for (const h of this.layouts.chime.hoops) for (const p of h) this.put(p, "amt_hoop_lit"); this.solve(1); return; }
    this.after(RESET_AFTER, () => { for (const h of this.layouts.chime.hoops) for (const p of h) this.put(p, "amt_hoop"); });
    this.say("The orb did not get through. Check the pegs against the drum.");
  }

  /* ---- Tumble Board ---- */

  toggleFlip(i, t) {
    if (this.state.solved[2] || this.busy.tumble) { this.say(this.state.solved[2] ? "The Tumble Board is done." : "Wait for the orbs."); return true; }
    this.state.flips[i] = !this.state.flips[i];
    this.put(this.layouts.tumble.flippers[i], FLIP_KEY[+this.state.flips[i]]);
    return this.click(t, this.state.flips[i] ? 1.3 : 0.8);
  }

  runTumble(t) {
    if (this.state.solved[2]) { this.say("The Tumble Board is done."); return true; }
    if (this.busy.tumble) return true;
    this.busy.tumble = true; this.pullLever(t);
    const T = this.layouts.tumble, run = tumbleRun(this.state.flips, TUMBLE_ORBS), live = [...this.state.flips];
    run.paths.forEach((cells, o) => this.after(o * ORB_GAP * 2.5, () => {
      const pts = orbBoardPath("tumble", cells, run.bins[o]);
      const marks = cells.map(([row, col], k) => ({s: 0, k, fn: () => this.flipperHit(flipperIndex(row, col), live)}));
      const cum = cumulative(pts);
      // each flipper's mark is the distance of the orb's point over that flipper: point 1 + 2k of the path
      marks.forEach((m, k) => { m.s = cum[1 + 2 * k]; });
      const mover = new Mover(this.g.renderer.scene, makeOrb(SMALL_ORB), pts, {speed: BOARD_SPEED, marks, onDone: m => {
        const [x, y, z] = m.here().p;
        this.g.sound("bell_note", x, y, z, {pitch: 0.7 + run.bins[o] * 0.2, volume: 0.8});
        this.after(0.3, () => this.disposeMover(m));
        if (o === TUMBLE_ORBS - 1) this.after(RESET_AFTER, () => this.endTumble(run.bins));
      }});
      this.movers.push(mover);
    }));
    return true;
  }

  /** Command. An orb hits flipper i: it clacks and turns round. */
  flipperHit(i, live) {
    live[i] = !live[i];
    const p = this.layouts.tumble.flippers[i];
    this.put(p, FLIP_KEY[+live[i]]);
    this.g.sound("lever_clunk", p[0] + 0.5, p[1] + 0.5, p[2] + 0.5, {pitch: 1.4, volume: 0.7});
  }

  /** Command. The orbs have landed: compare with the target, put the flippers back to what the player set. */
  endTumble(bins) {
    this.busy.tumble = false;
    this.state.flips.forEach((f, i) => this.put(this.layouts.tumble.flippers[i], FLIP_KEY[+f]));
    const target = this.seeds.target;
    if (bins.every((b, i) => b === target[i])) { this.solve(2); return; }
    this.say(`The orbs landed in bins ${bins.map(b => b + 1).join(", ")} (counting from the left). The marks over the board show where they should go.`);
  }

  /* ---- switchboard ---- */

  turnDial(i, t) {
    if (this.riding) return true;
    this.state.dials[i] = (this.state.dials[i] + 1) % 3;
    this.put(this.dialCells()[i], DIAL_KEY[this.state.dials[i]]);
    this.say(`Dial ${["north", "east", "west"][i]}: ${BRANCH[this.state.dials[i]]}.`);
    return this.click(t, 0.9 + this.state.dials[i] * 0.2);
  }

  /* ---------------- the ride ---------------- */

  /** Query. The path the orb takes for the dials: the true route to the Far Light, or up to a wrong fork's dead end. @returns {{path: number[][], wrong: number}} `wrong` is the first wrong fork or -1 */
  ridePath() {
    const {path, forks} = this.ride, wrong = this.state.dials.findIndex((d, k) => d !== this.route[k]);
    return {path: wrong < 0 ? path : [...path.slice(0, forks[wrong].index + 1), ...forks[wrong].branches[this.state.dials[wrong]].slice(1)], wrong};
  }

  /** Command. The lamp: starts the ride when the tower is open and the player stands on the cradle. */
  startRide() {
    const p = this.g.player.body;
    if (!this.state.solved.every(Boolean)) { this.say("The lamp stays dark. The machines are not all done."); return true; }
    if (Math.hypot(p.x - (TOWER.x + 0.5), p.z - (TOWER.z + 0.5)) > CRADLE_REACH) { this.say("Stand on the pad first, then touch the lamp."); return true; }
    const {path, wrong} = this.ridePath(), cum = cumulative(path), speeds = rideSpeeds(path, {v0: START_SPEED});
    const mesh = makeOrb(RIDE_ORB, true), marks = [], limit = wrong < 0 ? path.length : this.ride.forks[wrong].index + 1; // the part of the true path the orb really rolls
    this.ride.forks.forEach((f, k) => { if (f.index < limit) marks.push({s: cum[f.index], fn: () => this.forkPassed(k)}); });
    this.ride.rings.forEach(r => { if (r.index < limit) marks.push({s: cum[r.index], fn: () => this.gatePassed(r.index)}); });
    this.riding = {path, wrong, mover: null, clack: 0, roll: 0, rush: 0, left: 0, strike: 6};
    this.riding.mover = new Mover(this.g.renderer.scene, mesh, path.map(q => [q[0], q[1] + CENTRE_OVER, q[2]]), {
      speed: s => speeds[Math.min(speeds.length - 1, Math.floor(s / STEP))], marks, onDone: () => this.rideEnded(),
    });
    this.g.player.locked = {x: path[0][0], y: path[0][1] + FEET_OVER, z: path[0][2]};
    this.g.sound("link_whoosh", p.x, p.y, p.z, {pitch: 0.7, volume: 0.8});
    this.say("The orb closes round you and rolls.");
    return true;
  }

  forkPassed(k) { const p = this.g.player.body; this.g.sound("bell_note", p.x, p.y, p.z, {pitch: 1 + k * 0.25, volume: 0.7}); }
  gatePassed(i) { const p = this.g.player.body; this.g.sound("bell_note", p.x, p.y, p.z, {pitch: GATE_PITCHES[i % GATE_PITCHES.length], volume: 0.35}); }

  /** Command. The orb is at the end of its path: the Far Light (the ride is won) or a dead end. */
  rideEnded() {
    const {wrong} = this.riding, m = this.riding.mover, [x, y, z] = m.here().p;
    this.g.sound("splash", x, y - 1, z, {volume: wrong < 0 ? 0.2 : 1});
    if (wrong >= 0) {
      this.say("The track ends over the water. The orb stops.");
      this.after(DEAD_END_WAIT, () => this.finishRide([TOWER.x + 0.5, TOWER.cupolaFloor + 1, TOWER.z + 3.5], "The orb brings you back to the cradle."));
      return;
    }
    this.state.rode = true; this.openFarLight();
    this.finishRide([FAR_LIGHT.x + 4.5, DECK_Y + 1, FAR_LIGHT.z + 2.5], "The orb opens at the Far Light and its door unseals. The chest and the book home are inside.");
    this.g.sound("bell_note", x, y, z, {pitch: 0.5, volume: 1});
  }

  /** Command. Lets the player out of the orb at a spot. */
  finishRide([x, y, z], text) {
    if (!this.riding) return;
    this.disposeMover(this.riding.mover);
    this.g.player.locked = null; this.g.player.teleport(x, y, z);
    this.riding = null;
    this.say(text);
  }

  /* ---------------- frame ---------------- */

  disposeMover(m) { m.dispose(); this.movers = this.movers.filter(o => o !== m); }

  /** Command. One game step: movers, the ride, the weather. */
  update(dt) {
    this.tickTimers(dt);
    for (const m of [...this.movers]) m.step(dt);
    if (this.riding) this.updateRide(dt);
    this.updateWeather(dt);
    this.updateAmbience(dt);
    this.updateChimes(dt);
  }

  /**
   * Command. The island's own sounds, one timer each: the sea against the piles (near the water), planks creaking (on a walkway), a buoy
   * bell far out, drips at the tower, and each machine heard from near (the beam, the hoops humming their notes, the board's clockwork).
   */
  updateAmbience(dt) {
    const a = this.amb, p = this.g.player.body;
    for (const k of Object.keys(a)) a[k] -= dt;
    const near = ([lo, hi]) => { const ang = Math.random() * Math.PI * 2, r = rand([lo, hi]); return [p.x + Math.cos(ang) * r, p.z + Math.sin(ang) * r]; };
    const hear = name => Math.hypot(p.x - ISLETS[name].x, p.z - ISLETS[name].z) < MACHINE_HEARD;
    if (a.lap <= 0) { a.lap = rand(LAP_EVERY); if (p.y < DECK_Y + SEA_HEARD_ABOVE_DECK) { const [x, z] = near(LAP_NEAR); this.g.sound("am_lap", x, SEA_Y + 1, z, {volume: 0.5}); } }
    if (a.creak <= 0) { a.creak = rand(CREAK_EVERY); if (inWalk(Math.floor(p.x), Math.floor(p.z)) && p.y < DECK_Y + 3) { const [x, z] = near(CREAK_NEAR); this.g.sound("am_creak", x, DECK_Y + 1, z, {volume: 0.35}); } }
    if (a.buoy <= 0) { a.buoy = rand(BUOY_EVERY); const [x, z] = near(BUOY_FAR); this.g.sound("am_buoy", x, SEA_Y + 2, z, {volume: 0.6}); }
    if (a.drip <= 0) { a.drip = rand(DRIP_EVERY); if (Math.hypot(p.x - TOWER.x, p.z - TOWER.z) < DRIP_TOWER_R && p.y < DECK_Y + SEA_HEARD_ABOVE_DECK) { const [x, z] = near([1, DRIP_NEAR]); this.g.sound("am_drip", x, DECK_Y + 1, z, {volume: 0.6}); } }
    const W = this.layouts.weighbridge, C = this.layouts.chime, T = this.layouts.tumble;
    if (a.beam <= 0) { a.beam = rand(BEAM_EVERY); if (hear("weighbridge") && !this.state.solved[0]) this.soundAt("am_beam_creak", W.post[W.post.length - 1], {volume: MACHINE_VOLUME}); }
    if (a.hoop <= 0) { a.hoop = rand(HOOP_EVERY); if (hear("chime")) { const i = Math.floor(Math.random() * HOOP_COUNT); this.soundAt("bell_note", C.hoops[i][3], {pitch: CHIME_PITCHES[this.state.tuning[i]], volume: HOOP_HUM_VOLUME}); } }
    if (a.board <= 0) { a.board = rand(BOARD_EVERY); if (hear("tumble")) this.soundAt(Math.random() < 0.5 ? "am_gear" : "am_ratchet", T.flippers[Math.floor(Math.random() * FLIPPERS)], {volume: MACHINE_VOLUME}); }
  }

  /** Command. Chime stands ring when the player walks past them (looked for a few times a second in a small box round the player). */
  updateChimes(dt) {
    this.time += dt; this.chimeScan -= dt;
    if (this.chimeScan > 0) return;
    this.chimeScan = CHIME_SCAN;
    const p = this.g.player.body, w = this.g.world, x0 = Math.floor(p.x), y0 = Math.floor(p.y), z0 = Math.floor(p.z);
    for (let dx = -CHIME_REACH; dx <= CHIME_REACH; dx++) for (let dz = -CHIME_REACH; dz <= CHIME_REACH; dz++) for (let dy = 0; dy <= 2; dy++) {
      const x = x0 + dx, y = y0 + dy, z = z0 + dz;
      if (w.getBlock(x, y, z) !== ID.amt_chimes) continue;
      const key = `${x},${y},${z}`;
      if ((this.chimeRest.get(key) ?? 0) > this.time) continue;
      this.chimeRest.set(key, this.time + CHIME_REST);
      this.g.sound("am_chimes", x + 0.5, y + 0.5, z + 0.5, {volume: 0.6});
    }
  }

  /** Command. The ride's step: the orb moves, the player is carried, the rail clacks, far lightning flashes. */
  updateRide(dt) {
    const r = this.riding, m = r.mover;
    m.step(dt);
    if (!this.riding) return; // the step ended the ride
    const [px, py, pz] = m.here().p, v = m.speed(m.s);
    this.g.player.locked = {x: px, y: py - CENTRE_OVER + FEET_OVER, z: pz};
    r.clack -= dt;
    if (r.clack <= 0 && !m.done) { r.clack = CLACK_BASE * CLACK_SPEED / Math.max(v, 1) / 2; this.g.sound("rail_clack", px, py - CENTRE_OVER, pz, {volume: 0.5, pitch: 0.7 + v / 40}); }
    r.roll -= dt;
    if (r.roll <= 0 && !m.done) { r.roll = ROLL_BASE * CLACK_SPEED / Math.max(v, 1); this.g.sound("am_roll", px, py - CENTRE_OVER, pz, {volume: Math.min(ROLL_LOUDEST, 0.15 + v / 50), pitch: 0.8 + v / 70}); }
    r.rush -= dt;
    if (r.rush <= 0 && v > RUSH_FROM) { r.rush = RUSH_EVERY; this.g.sound("am_rush", px, py, pz, {volume: Math.min(RUSH_LOUDEST, (v - RUSH_FROM) / RUSH_RANGE), pitch: 0.8 + v / 60}); }
    r.strike -= dt;
    if (r.strike <= 0) { r.strike = 5 + Math.random() * 5; this.farStrike(); }
  }

  /** Command. Weather: strikes, the lightning's own step, wind chimes. */
  updateWeather(dt) {
    this.lightning.update(dt);
    if (this.state.rode) this.state.dawn += dt; // the sky eases to dawn once the ride is done (timeOfDay)
    this.nextStrike -= dt;
    if (this.nextStrike <= 0) {
      this.nextStrike = rand(STRIKE_EVERY);
      if (Math.random() < ROD_SHARE) { this.g.sound("am_hum", TOWER.x + 0.5, TOWER.cupolaFloor + 3, TOWER.z + 0.5, {volume: 0.7}); this.after(ROD_WARNING, () => this.rodStrike()); } // the iron hums just before the bolt
      else this.farStrike();
    }
    this.nextChime -= dt;
    if (this.nextChime <= 0) {
      this.nextChime = rand(CHIME_EVERY);
      const p = this.g.player.body, a = Math.random() * Math.PI * 2;
      this.g.sound("bell_note", p.x + Math.cos(a) * CHIME_SIDE, p.y + 2, p.z + Math.sin(a) * CHIME_SIDE, {pitch: rand(CHIME_PITCH), volume: CHIME_VOLUME});
    }
  }

  /** Command. A strike far over the sea, in a random direction: a flash on the horizon and thunder that arrives late. */
  farStrike() {
    const p = this.g.player.body, a = Math.random() * Math.PI * 2, d = rand(STRIKE_FAR), gx = p.x + Math.cos(a) * d, gz = p.z + Math.sin(a) * d;
    this.strike([gx, 20, gz], FAR_LIGHT_LEVEL);
  }

  /** Command. A strike on the rod at the top of the tower. */
  rodStrike() { this.strike([TOWER.x + 0.5, TOWER.rodTop + 1, TOWER.z + 0.5], ROD_LIGHT_LEVEL); }

  /** Command. A bolt to the ground point, with its thunder. */
  strike(ground, level) {
    this.lightning.strike(ground, CLOUD_Y, this.g.player.eye, level);
    this.g.sfxWire.thunder(ground[0], ground[1], ground[2]);
  }

  /** Query. The sky: the Age's own, brightened while a bolt flashes. */
  skyLook() {
    const look = AMATERIA_AGE.look, f = this.lightning.flash;
    return f < 0.01 ? look : {...look, zenith: mixv(look.zenith, FLASH.zenith, f), horizon: mixv(look.horizon, FLASH.horizon, f), light: mixv(look.light, FLASH.light, f)};
  }

  /** Query. The time of day: dusk, or the slow dawn once the ride is done. */
  timeOfDay() { return this.state.rode ? DUSK + (DAWN - DUSK) * Math.min(1, this.state.dawn / DAWN_SECONDS) : DUSK; }

  toJSON() { return this.state; }

  dispose() {
    for (const m of [...this.movers]) this.disposeMover(m);
    if (this.riding) { this.disposeMover(this.riding.mover); this.g.player.locked = null; this.riding = null; }
    this.lightning.clear();
  }
}
