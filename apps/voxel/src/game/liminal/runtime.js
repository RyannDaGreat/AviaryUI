/**
 * The Yellow Rooms at run time (an Age runtime: ages/manager.js builds it when the level starts and frees it when it stops):
 *  - the hum, louder under many lit panels, with the rattle of failing tubes near dim ones (hum.js);
 *  - the lights stutter now and then: the whole block light dips a few times in a fraction of a second (the tube colour uniform of the
 *    renderer, so the dip is a change of light in the world, the same from every view direction, and costs nothing per frame);
 *  - far sounds with nothing to see: a thump, a door, a chair dragged; the creatures and their director (spook.js);
 *  - the phone in its room rings when you come near; right click answers it;
 *  - the ways out: walking into white light, or falling down a hole in the floor, puts you back where you slipped in.
 */
import {AgeRuntime} from "../ages/mech/base.js";
import {blocks, ID} from "../blocks.js";
import {FLOOR} from "./layout.js";
import {STOREY} from "./stack.js";
import {toWorld} from "./frame.js";
import {createHum} from "./hum.js";
import {createSpooks} from "./spook.js";
import {GuideWatch} from "./guide/watch.js";
import {GuestPost, poolHallSpots} from "./guests.js";
import {portalUnder, takePortal} from "./levels/portal.js";
import {FALL_OUT, FALL_TO} from "./levels/yellow.js";

/** Tube colour of the dynamic lights here (the renderer's warm torch colour turned to the cold white-yellow of fluorescent tubes; the tube blocks' own light has its colour from their blocks). */
const TUBE = [1.0, 0.97, 0.8];
/** Seconds between light scans, and the half size (blocks) and height (rows over the carpet) of the scanned box. */
const SCAN_PERIOD = 0.5, SCAN_HALF = 6, SCAN_ROWS = 16;
/** Hum level: a floor even in the dark (the building hums), a step per lit panel in the scan, and the most it reaches (keeps the ambience bus out of clipping). */
const HUM_FLOOR = 0.15, HUM_PER_PANEL = 0.05, HUM_MOST = 0.9, BUZZ_PER_DIM = 0.25, BUZZ_MOST = 0.8;
/** Light stutters: seconds between them (random in the range), dips per stutter, length of a dip, and how far the light falls (share left, random in the range). */
const STUTTER_GAP = [9, 26], STUTTER_DIPS = [2, 5], DIP_SECONDS = [0.04, 0.12], DIP_DEPTH = [0.15, 0.6];
/** Far sounds: seconds between them, and how far away they are (blocks). */
const EVENT_GAP = [14, 38], EVENT_DISTANCE = [18, 40];
/** The phone: blocks within which it rings, seconds between rings. */
const RING_RANGE = 14, RING_PERIOD = 3.2;
/** Where the phone stands in its piece (local u, y over the carpet, v): see pieces.js "phone". */
const PHONE_AT = [4, 2, 2];
/** What the phone says when answered (original lines, one by turn). */
const PHONE_LINES = [
  "Only the hum on the line. The same hum as the room.",
  "Someone on the line breathes once, then puts the receiver down very gently.",
  "A recorded voice reads a list of room numbers. None of them are this room.",
];

/** What the cardboard figure says (original, cheerful, in a loop). */
const STANDEE_LINES = ["\"Hello! Welcome! We are so glad you could make it!\"", "\"Hello! Have you found what you are looking for?\"", "\"Hello! Please enjoy your stay. Please enjoy your stay.\""];

/** Pure function. A random number in [a, b) from a source in [0, 1). @example between([2, 4], () => 0.5) // 3 */
const between = ([a, b], r = Math.random) => a + (b - a) * r();

export class YellowRoomsRuntime extends AgeRuntime {
  /**
   * @param {object} game - the Game
   * @param {object|null} state - saved state: {answered: string[], back: {x, y, z, yaw}|null}
   */
  constructor(game, state) {
    super(game);
    this.answered = new Set(state?.answered ?? []);
    this.back = state?.back ?? null;
    this.hum = null; this.scanIn = 0; this.lit = 0; this.dim = 0;
    this.stutterIn = between(STUTTER_GAP); this.dips = []; this.clock = 0;
    this.spooks = createSpooks(game, "yellow"); // the creatures and their director (spook.js)
    this.watch = new GuideWatch(game, "yellowrooms"); // the notebook, the wall marks and the cue at an exit (guide/watch.js)
    this.guests = new GuestPost(game, () => { const b = game.player.body; return poolHallSpots(game.world.terrain.liminal, b.x, b.z); }); // the people of the pool halls (guests.js)
    this.eventIn = between(EVENT_GAP); this.ringIn = 0; this.leaving = false; this.greeted = false;
    const u = game.renderer.uniforms;
    this.torch = u.uTorch.value.clone();
    this.tube = u.uTorch.value.clone().set(...TUBE);
    u.uTorch.value.copy(this.tube);
  }

  /** Command. One game step. */
  update(dt) {
    super.update(dt);
    const g = this.g;
    if (g.loading || this.leaving) return;
    if (!this.greeted) { this.greeted = true; g.say("The air smells of wet carpet. Somewhere, lights hum."); }
    this.clock += dt;
    this.checkExits();
    this.watch.update(dt);
    if ((this.scanIn -= dt) <= 0) { this.scanIn = SCAN_PERIOD; this.scanLights(); }
    this.runHum();
    this.runStutter(dt);
    if ((this.eventIn -= dt) <= 0) { this.eventIn = between(EVENT_GAP); this.farSound(); }
    this.runPhone(dt);
    this.spooks.update(dt);
    this.guests.update(dt);
  }

  /** Command. Walking into white light takes the player home; a hole or a portal leads to another level. */
  checkExits() {
    const b = this.g.player.body, id = this.g.world.getBlock(Math.floor(b.x), Math.floor(b.y + 0.5), Math.floor(b.z));
    if (id > 0 && blocks[id].liminal === "out") { this.leave("You walk into the light and out of the rooms."); return; }
    const dest = b.y < FLOOR - FALL_OUT ? FALL_TO : portalUnder(this.g, this.g.world.terrain.liminal); // a hole drops you into the quiet beige room under the chasm's gallery; a link piece's portal leads on
    if (!dest) return;
    this.leaving = true;
    takePortal(this.g, "yellowrooms", dest);
  }

  /**
   * Command. Links home: to the spot the player slipped in from (a step back from it), or near the home spawn when they came another way.
   * The height is left out, so the game settles the player on the ground there (the remembered height may be inside the seam's footing).
   * @param {string} text - what to tell the player
   */
  leave(text) {
    this.leaving = true;
    const back = this.back;
    this.g.sound("lim_noclip");
    this.g.ages.notebook.take("yellowrooms>home", this.g.sundries.days);
    this.g.ages.link("home", {arrive: spec => (back ? {...spec, player: {...spec.player, x: back.x, y: undefined, z: back.z, yaw: back.yaw, pitch: 0}} : spec)}).then(() => this.g.say(text));
  }

  /** Command. Counts the lit and dim panels near the player (for the hum and the rattle). */
  scanLights() {
    const w = this.g.world, b = this.g.player.body, x0 = Math.floor(b.x), z0 = Math.floor(b.z);
    let lit = 0, dim = 0;
    const floor = FLOOR + Math.round((b.y - FLOOR) / STOREY) * STOREY; // the storey the player is on (stack.js)
    for (let y = floor + 1; y <= floor + SCAN_ROWS; y++) for (let z = z0 - SCAN_HALF; z <= z0 + SCAN_HALF; z++) for (let x = x0 - SCAN_HALF; x <= x0 + SCAN_HALF; x++) {
      const id = w.getBlock(x, y, z);
      if (id === ID.lim_fluoro) lit++; else if (id === ID.lim_fluoro_dim) dim++;
    }
    this.lit = lit; this.dim = dim;
  }

  /** Command. Builds the hum once the sound runs, and sets its level from the last scan and the light stutter. */
  runHum() {
    const I = this.g.audio.internals;
    if (!I || !this.g.audio.running) return;
    this.hum ??= createHum(I);
    const dip = this.dipShare();
    this.hum.set(Math.min(HUM_MOST, HUM_FLOOR + HUM_PER_PANEL * this.lit + this.watch.droneBoost()) * dip, Math.min(BUZZ_MOST, BUZZ_PER_DIM * this.dim + (dip < 1 ? 0.5 : 0)));
  }

  /** Query. Share of the light left by the stutter now (1 when steady). */
  dipShare() {
    let m = 1;
    for (const d of this.dips) if (this.clock >= d.at && this.clock < d.at + d.len) m = Math.min(m, d.depth);
    return m;
  }

  /** Command. Starts a stutter when it is due, and dims the block light and the tube colour while a dip lasts. */
  runStutter(dt) {
    if ((this.stutterIn -= dt) <= 0) {
      this.stutterIn = between(STUTTER_GAP);
      const n = Math.round(between(STUTTER_DIPS));
      let at = this.clock;
      this.dips = Array.from({length: n}, () => { const len = between(DIP_SECONDS), d = {at, len, depth: between(DIP_DEPTH)}; at += len * 2.2; return d; });
      this.g.sound("lim_flicker");
    }
    const m = this.dipShare(), u = this.g.renderer.uniforms;
    u.uTorch.value.copy(this.tube).multiplyScalar(m); u.uBlockGain.value = m;
  }

  /** Command. A far sound with nothing to see: a thump, a door, or a chair dragged. (Steps behind the player are the spook director's: spook.js.) */
  farSound() {
    const g = this.g, b = g.player.body, kind = Math.floor(Math.random() * 3);
    const a = Math.random() * Math.PI * 2, d = between(EVENT_DISTANCE);
    g.sound(["lim_thump", "lim_slam", "lim_scrape"][kind], b.x + Math.cos(a) * d, FLOOR + 2, b.z + Math.sin(a) * d);
  }

  /** Query. The world cell of the phone in the piece cell under the player, or null when that cell holds no phone room. */
  phoneHere() {
    const gen = this.g.world.terrain.liminal, b = this.g.player.body, plan = gen?.plan(b.x, b.z);
    if (!plan || plan.piece.id !== "phone") return null;
    const [x, z] = toWorld(plan.rect, plan.rot, PHONE_AT[0], PHONE_AT[2]);
    return [x, FLOOR + PHONE_AT[1], z];
  }

  /** Command. Rings the phone while the player is near and has not answered it. */
  runPhone(dt) {
    if ((this.ringIn -= dt) > 0) return;
    this.ringIn = RING_PERIOD;
    const p = this.phoneHere(), b = this.g.player.body;
    if (!p || this.answered.has(p.join(",")) || Math.hypot(p[0] + 0.5 - b.x, p[2] + 0.5 - b.z) > RING_RANGE) return;
    this.soundAt("lim_ring", p);
  }

  /** Command. Right click on a block with an Age use: the phone, or the cardboard figure. */
  use(kind, t) {
    if (kind === "standee") { this.soundAt("lim_standee", [t.x, t.y, t.z]); this.say(STANDEE_LINES[Math.floor(Math.random() * STANDEE_LINES.length)]); return true; }
    if (kind !== "phone") return false;
    const key = [t.x, t.y, t.z].join(",");
    this.soundAt("lim_pickup", [t.x, t.y, t.z]);
    this.say(PHONE_LINES[this.answered.size % PHONE_LINES.length]);
    this.answered.add(key);
    return true;
  }

  /** Query. Saved state: answered phones and the way back. */
  toJSON() { return {answered: [...this.answered], back: this.back}; }

  /** Command. Stops the hum and gives the renderer back its torch colour and full block light. */
  dispose() {
    this.hum?.dispose(); this.hum = null;
    this.spooks.dispose(); this.guests.dispose(); this.watch.dispose();
    const u = this.g.renderer.uniforms;
    u.uTorch.value.copy(this.torch); u.uBlockGain.value = 1;
  }
}

