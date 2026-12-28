/**
 * Vignettes at run time (main thread): the hook the game owns (`game.vignettes`). The generator draws the blocks of every scene; this class
 * keeps what the blocks cannot be: swings that swing, people you can talk to, notes you can read, secrets that tell you they were found.
 *
 * It reads the same structure plans the generator drew, as plan cards from the planner worker (planner.js), so nothing travels from the world workers: for the cells near the player it
 * takes the plan's entity list, gives the moving models to a second prop manager and the clickable things to a spot table. A click
 * (`use`) is tested against the spots with a ray; a hint under the crosshair says what the click does.
 *
 * Seats: sitting locks the player to the seat (the same lock the zip line uses), the camera rides the seat, any move key or another click
 * stands you up at the place you sat down from. A telescope is a seat that zooms the view.
 */
import {Props} from "../finds/props.js";
import {skyState} from "../render.js";
import {cellsAround} from "../structures.js";
import {NATURAL} from "../structures/kinds.js";
import {ITEM} from "../items.js";
import {PLAYER} from "../player.js";
import {propKey} from "../finds/props.js";
import {rayBox, spotBox} from "./pick.js";
import {viewer} from "./models.js";
import {timeFlags, enter, view, choose} from "../stories/dialogue.js";
import {DIALOGUES} from "../stories/talk.js";
import {SPELLS} from "../stories/spells.js";
import {directionText} from "../stories/compass.js";
import {locateSlowly, placeKinds} from "../places.js";
import {EXTRA_ACTS, EXTRA_HINTS, HOOKS, SEAT_TICKS} from "./acts.js";

/** Kinds of plan whose entities the runtime keeps, in the order they are asked. */
const PLAN_KINDS = ["vignette", "secret", "story", "pier", "wild"]; // a pier's entities are its moored rowboats (structures/pier.js), a wild place's its fire seats and teller (wild/camp.js)
/** Blocks around the player within which plans are read, and the distance at which their entities are let go (further, so a scene does not flicker). */
const LOAD_RADIUS = 110, UNLOAD_RADIUS = 150;
/** Plans read per frame (planning a cell can take a few milliseconds the first time). */
const PLANS_PER_FRAME = 2;
/** Seconds between scans of the cells around the player. */
const SCAN_PERIOD = 0.5;
/** How far the player can reach to use something, in blocks (a spot may carry its own `reach`). */
const USE_REACH = 5.5;
/** The place a dialogue line points at: "{loc:stone_circle}" (a vignette or secret type). */
const PLACE_PLACEHOLDER = /\{loc:([a-z_]+)\}/g;
/** What a dialogue says when a place it points at cannot be found. */
const NO_PLACE_TEXT = "somewhere I cannot point to";
/** A scene counts as seen when the player comes this close to its middle (blocks). */
const SEEN_RADIUS = 16;
/** Seconds after sitting down before a move key stands you up (so the key that brought you there does not). */
const SIT_GRACE = 0.5;
/** Height of the eye above a sitting surface, lying surface, and an eyepiece, in blocks. */
const SIT_EYE = 0.95, LIE_EYE = 0.45, SCOPE_EYE = 0;
/** Field of view multiplier through a telescope, and how fast the view eases (per second). */
const SCOPE_ZOOM = 0.2, ZOOM_EASE = 6;
/** Move actions that stand a seated player up. */
const STAND_KEYS = ["forward", "back", "left", "right", "jump", "sneak"];

/** Thrown by `visit` when an online player picks a place in another world: going there ends online play, so the player has to agree first. */
export class LeaveOnline extends Error {
  constructor(label) { super(`${label} is in another world. Going there takes you out of online play (your changes are saved, and you can come back from the title screen).`); this.name = "LeaveOnline"; this.label = label; }
}

export class Vignettes {
  /** @param {object} game - the Game */
  constructor(game) {
    this.g = game;
    this.props = null;
    this.cells = new Map();
    this.spots = new Map();
    this.pointers = new Map();
    this.seat = null; this.zoom = 1; this.hint = "";
    this.dialogue = null;
    this.scanT = 0; this.pending = [];
    this.timers = []; // [{t, fn}]: things that happen a few seconds from now (`later`)
    this.reset();
  }

  /** Command. Clears the per-world memory. */
  reset() {
    this.found = new Set(); this.read = new Set(); this.flags = new Set(); this.seen = new Set(); this.taken = new Set();
    this.heard = new Map(); // storyteller id -> lines told (acts.js tell): not saved, the tale comes from the place
  }

  /** Command. Starts for a new world; `saved` is what `snapshot()` returned (or null). */
  start(saved) {
    this.stop(); this.reset();
    this.props = new Props(this.g.renderer.scene, this.g.world);
    for (const k of ["found", "read", "flags", "seen", "taken"]) for (const v of saved?.[k] ?? []) this[k].add(v);
  }

  /** Command. Stops (leaving a world). */
  stop() {
    if (this.seat) this.stand(false);
    this.props?.clear(); this.props = null; this.cells.clear(); this.spots.clear(); this.pending = []; this.timers = []; this.dialogue = null; this.zoom = 1;
    this.setHint("");
  }

  /** Query. What to keep in the save file. */
  snapshot() { return Object.fromEntries(["found", "read", "flags", "seen", "taken"].map(k => [k, [...this[k]]])); }

  /* ---------------- cells ---------------- */

  /** Command. Asks the planner worker for the plans of the cells near a spot, and lets go of the cells far away. */
  scan(x, z) {
    const scout = this.g.world.scout, want = new Set();
    for (const name of PLAN_KINDS) {
      const kind = NATURAL.find(k => k.name === name), cells = cellsAround(kind, [x - LOAD_RADIUS, z - LOAD_RADIUS, x + LOAD_RADIUS, z + LOAD_RADIUS]);
      scout.cells(name, cells); // one question for the cells it does not know yet (load takes the answers)
      for (const [ix, iz] of cells) {
        const key = `${name}:${ix},${iz}`;
        want.add(key);
        if (!this.cells.has(key) && !this.pending.some(p => p.key === key)) this.pending.push({name, ix, iz, key});
      }
    }
    this.pending = this.pending.filter(p => want.has(p.key));
    for (const [key, cell] of this.cells) {
      if (want.has(key)) continue;
      const c = cell.plan?.centre, far = c ? Math.hypot(c[0] - x, c[1] - z) - (cell.plan.radius ?? 0) : Infinity;
      if (far > UNLOAD_RADIUS) this.unload(key);
    }
  }

  /**
   * Command. Loads one pending cell: takes its plan card (structures/cards.js: the plan's data, which is all this class reads) and its entities. A cell the planner worker
   * has not answered for stays pending, at the back of the queue.
   */
  load(item) {
    const {name, ix, iz, key} = item, answer = this.g.world.scout.cells(name, [[ix, iz]]);
    if (!answer) { this.pending.push(item); return; }
    const [plan] = answer;
    if (!plan) { this.cells.set(key, {plan: null, ids: []}); return; }
    const specs = (plan.entities ?? []).map(e => ({...e, plan: {kind: plan.kind, type: plan.type, x: plan.centre[0], z: plan.centre[1]}}));
    this.props.add(specs.filter(e => e.prop), key);
    for (const e of specs) if (e.act) this.spots.set(e.id, e);
    this.cells.set(key, {plan, ids: specs.filter(e => e.act).map(e => e.id)});
  }

  /** Command. Drops the entities of a cell. */
  unload(key) {
    const cell = this.cells.get(key);
    if (cell.plan) this.props.removeColumn(key);
    for (const id of cell.ids) this.spots.delete(id);
    this.cells.delete(key);
  }

  /* ---------------- per frame ---------------- */

  /** Command. One frame: moves the models, scans the cells, keeps the seat, finds the hint. */
  update(dt, backdrop = false) {
    const g = this.g, p = g.player, feet = {x: p.body.x, y: p.body.y, z: p.body.z};
    Object.assign(viewer, feet);
    if (!backdrop && !g.ages.id) { // an Age (a linked world) has its own ground and its own things to find
      this.scanT -= dt;
      if (this.scanT <= 0) { this.scanT = SCAN_PERIOD; this.scan(feet.x, feet.z); this.markSeen(feet); }
      for (let i = 0; i < PLANS_PER_FRAME && this.pending.length; i++) this.load(this.pending.shift());
    }
    this.props.update(dt, g.finds.clock, feet);
    if (backdrop) return;
    this.timers = this.timers.filter(timer => { timer.t -= dt; if (timer.t > 0) return true; timer.fn(); return false; });
    this.updateSeat(dt);
    const goal = this.seat?.scope ? SCOPE_ZOOM : 1;
    this.zoom += (goal - this.zoom) * Math.min(1, dt * ZOOM_EASE);
    this.setHint(this.seat ? "Move or press Space to get up" : g.boats?.hint() || g.sleds?.hint() || g.rails?.aimHint() || this.aimedHint());
  }

  /** Command. Notes the scenes the player has come close to. */
  markSeen(feet) {
    for (const {plan} of this.cells.values()) {
      if (!plan?.type || !plan.spec) continue;
      const key = `${plan.kind}:${plan.type}`;
      if (!this.seen.has(key) && Math.hypot(plan.centre[0] - feet.x, plan.centre[1] - feet.z) <= SEEN_RADIUS) this.seen.add(key);
    }
  }

  /** Command. Runs `fn` in `seconds` seconds of play (dropped when the world stops). */
  later(seconds, fn) { this.timers.push({t: seconds, fn}); }

  /** Command. Tells the UI the hint under the crosshair (only when it changes). */
  setHint(text) { if (text !== this.hint) { this.hint = text; this.g.emit("vg-hint", text); } }

  /* ---------------- aiming ---------------- */

  /** Query. The live model of a spot (for the position of a moving seat), or null. */
  liveOf(e) { return e.prop ? this.props.records.get(propKey(e))?.live ?? null : null; }

  /** Query. Where a spot is now: the seat of a swinging model, else its fixed position. */
  positionOf(e) {
    const live = this.liveOf(e);
    if (!live?.pose) return null;
    const out = {x: 0, y: 0, z: 0};
    live.pose(out);
    return out;
  }

  /**
   * Query. The spot a ray from the eye hits first, within reach and in front of a block hit at distance `blockT`.
   *
   * @param {number[]} eye @param {number[]} dir
   * @param {number} blockT - distance to the block the crosshair touches (Infinity when none)
   * @returns {{spot: object, t: number}|null}
   */
  aim(eye, dir, blockT = Infinity) {
    let best = null;
    for (const e of this.spots.values()) {
      if (e.block) continue;
      const reach = e.reach ?? USE_REACH;
      if (Math.abs(e.x - eye[0]) > reach + 1 || Math.abs(e.z - eye[2]) > reach + 1) continue;
      const box = spotBox(e, this.positionOf(e)), t = rayBox(eye, dir, box.lo, box.hi);
      if (t !== null && t <= reach && t < blockT && (!best || t < best.t)) best = {spot: e, t};
    }
    return best;
  }

  /** Query. The block-bound spot at a block position (a buried capsule), or undefined. */
  blockSpot(t) {
    for (const e of this.spots.values()) if (e.block && e.block[0] === t.x && e.block[1] === t.y && e.block[2] === t.z) return e;
    return undefined;
  }

  /** Query. The text of the hint for what the crosshair touches ("" when nothing). */
  aimedHint() {
    const g = this.g, p = g.player, t = g.interact.target, hit = this.aim(p.eye, p.dir, t?.t ?? Infinity) ?? (t && this.blockSpot(t) ? {spot: this.blockSpot(t)} : null);
    return hit ? hit.spot.hint ?? ACT_HINT[hit.spot.act] ?? EXTRA_HINTS[hit.spot.act] ?? "" : "";
  }

  /* ---------------- using ---------------- */

  /**
   * Command. The use button, before the game handles blocks. Returns true when it used the click.
   *
   * @param {object|null} target - block hit {x, y, z, id, t}
   * @param {object|null} held - item in hand
   * @param {number[]} eye @param {number[]} dir
   */
  use(target, held, eye, dir) {
    if (this.seat) { this.stand(true); return true; }
    const hit = this.aim(eye, dir, target?.t ?? Infinity), spot = hit?.spot ?? (target ? this.blockSpot(target) : undefined);
    if (!spot) return false;
    this.act(spot, target, held);
    return true;
  }

  /** Command. Does what a spot does (`held` is the item definition in hand, or null). */
  act(e, target, held = null) {
    const g = this.g;
    switch (e.act) {
      case "sit": case "lie": case "look": this.sit(e); break;
      case "boat": g.boats.adoptFound(); { const boat = g.boats.list.find(b => b.key === e.id); if (boat) g.boats.board(boat); } break; // a rowboat the scan has not put on the water yet
      case "read": this.readNote(e); break;
      case "talk": this.talk(e); break;
      case "take": this.takeItem(e, target); break;
      case "inspect": this.discover(e); g.inspect.lookAt(e); break;  // `inspect: name` (registry in inspect/) or `say`
      case "toss": this.toss(e); break;
      default:
        if (!EXTRA_ACTS[e.act]) throw new Error(`vignettes: unknown act "${e.act}"`);
        EXTRA_ACTS[e.act](this, e, target, held);
    }
    if (e.hook) HOOKS[e.hook](this, e, target, held);
  }

  /** Command. Marks a secret as found (once) and says so. */
  discover(e) {
    if (!e.secret) return;
    const key = `secret:${e.plan.type}:${e.plan.x},${e.plan.z}`;
    if (this.found.has(key)) return;
    this.found.add(key);
    this.g.say(`A secret: ${e.secret} (${this.foundCount} found)`);
    this.g.emit("vg-found", {key, name: e.secret});
  }

  /** Query. How many secrets the player has found. */
  get foundCount() { return [...this.found].filter(k => k.startsWith("secret:")).length; }

  /** Command. Hands over an item from a spot, once per spot. */
  takeItem(e, target) {
    const g = this.g, key = `take:${e.id}`;
    if (this.taken.has(key)) { g.say(e.after ?? "Nothing more here"); return; }
    this.taken.add(key);
    if (e.block && target) g.sim.set(e.block[0], e.block[1], e.block[2], 0);
    if (e.say) g.say(e.say);
    this.discover(e);
    for (const [itemKey, n] of e.give ?? []) { const left = g.inventory.add(ITEM[itemKey], n); if (left) g.drop(itemKey, left, e.x, e.y + 0.5, e.z); }
    if (e.note) this.openNote(e.note);
    g.sound("pickup");
  }

  /** Command. Tossing a coin into a well or a fountain: costs one brass coin and gives a small answer. */
  toss(e) {
    const g = this.g;
    if (g.inventory.count("gnome_coin") < 1) { g.say("You have no coin to toss"); return; }
    g.inventory.remove("gnome_coin", 1);
    g.sound("splash", e.x, e.y, e.z, {volume: 0.4});
    const wishes = e.wishes, n = this.flags.size + g.inventory.count("gnome_coin") + Math.floor(e.x + e.z);
    g.say(wishes[Math.abs(n) % wishes.length]);
    this.discover(e);
  }

  /* ---------------- notes and talks ---------------- */

  /** Command. Reads a note: the first time it counts as read. */
  readNote(e) {
    this.openNote(e.note);
    this.discover(e);
    this.g.sound("ui_open", e.x, e.y, e.z, {volume: 0.4});
  }

  /** Command. Shows a note in the note dialog and records that it was read. */
  openNote(note) {
    const key = note.key ?? `${note.thread}:${note.index}`;
    this.read.add(key);
    this.g.emit("vg-note", {...note, read: [...this.read]});
  }

  /** Query. The flags that hold in a talk: the ones the dialogues set, notes read (`read:<thread>:<index>`), scenes seen (`seen:<kind>:<type>`), and the time of day. */
  talkFlags() {
    return new Set([...this.flags, ...timeFlags(this.g.timeOfDay), ...[...this.read].map(k => `read:${k}`), ...[...this.seen].map(k => `seen:${k}`)]);
  }

  /** Command. Starts a talk with a person. */
  talk(e) {
    const tree = DIALOGUES[e.who];
    if (!tree) throw new Error(`vignettes: no dialogue for "${e.who}"`);
    this.dialogue = {tree, e, node: enter(tree, this.talkFlags())};
    this.g.sound("mob_gnome_hello", e.x, e.y + 1, e.z);
    this.emitTalk();
  }

  /**
   * Query (slow the first time). "to the north-west, about 400 steps from here" for the nearest scene of a type, seen from a spot. Searches between
   * frames and remembers the answer.
   *
   * @param {string} type - key of a vignette or secret type @param {{x: number, z: number}} from
   */
  async pointerTo(type, from) {
    const key = `${type}@${Math.round(from.x)},${Math.round(from.z)}`;
    if (!this.pointers.has(key)) {
      const kind = placeKinds().find(k => k.id === `vignette:${type}` || k.id === `secret:${type}`);
      if (!kind) throw new Error(`vignettes: a dialogue points at "${type}", which is not a vignette or secret type`);
      const spot = await locateSlowly(kind.id, this.g.world.terrain, from);
      this.pointers.set(key, spot ? `to the ${directionText(from, spot)} from here` : NO_PLACE_TEXT);
    }
    return this.pointers.get(key);
  }

  /** Command. Tells the UI what the dialogue shows now (or that it ended). Lines that point at places wait for the search. */
  async emitTalk() {
    const d = this.dialogue;
    if (!d) { this.g.emit("vg-talk", null); return; }
    const v = view(d.tree, d.node, this.talkFlags());
    const lines = await Promise.all(v.lines.map(async line => {
      let out = line;
      for (const [token, type] of line.matchAll(PLACE_PLACEHOLDER)) out = out.replace(token, await this.pointerTo(type, d.e));
      return out;
    }));
    if (this.dialogue === d) this.g.emit("vg-talk", {...v, lines, look: d.e.look});
  }

  /** Command. The player picked a choice in the dialogue. */
  choose(index) {
    const d = this.dialogue, g = this.g;
    if (!d) return;
    const r = choose(d.tree, d.node, index);
    for (const f of r.set) this.flags.add(f);
    if (r.give) { const [key, n] = r.give, left = g.inventory.add(ITEM[key], n); if (left) g.drop(key, left, d.e.x, d.e.y + 1, d.e.z); else g.say(`Given: ${n} ${key.replaceAll("_", " ")}`); g.sound("pickup"); }
    if (r.spell) g.say(SPELLS[r.spell](g));
    if (r.note) this.openNote({key: r.note.key ?? `${d.tree.name}:${r.note.title}`, ...r.note});
    if (r.next === null) { this.dialogue = null; this.discover(d.e); } else d.node = r.next;
    this.emitTalk();
  }

  /** Command. The dialog was closed. */
  endTalk() { this.dialogue = null; }

  /* ---------------- going to places ---------------- */

  /**
   * Command. Teleports to the nearest instance of a kind from the Places registry (places.js), generating the area on arrival: the search runs
   * between frames, then the player goes there and the loading screen waits for the ground. Optionally at the hour the thing looks best at.
   *
   * Online there is one shared world, so a place in another world (an Age, the Moon, the Cinderlands) needs the player to leave online play first:
   * without `leaveOnline` it throws a `LeaveOnline` (the dialog or chat asks the player, then calls again with `leaveOnline`); with it, the player leaves
   * online play (the world stays as an ordinary world, changes saved) and links there.
   *
   * @param {string} id - kind id @param {{bestTime?: boolean, leaveOnline?: boolean}} [options]
   * @returns {Promise<string>} what to tell the player
   * @throws {Error} for an unknown kind
   * @throws {LeaveOnline} when the place is in another world and the player is online
   */
  async visit(id, {bestTime = false, leaveOnline = false} = {}) {
    const g = this.g, kind = placeKinds().find(k => k.id === id);
    if (!kind) throw new Error(`vignettes: no place kind "${id}"`);
    const b = g.player.body;
    g.emit("vg-searching", kind.label);
    const spot = await locateSlowly(id, g.world.terrain, {x: b.x, z: b.z});
    g.emit("vg-searching", null);
    if (!spot) return `No ${kind.label.toLowerCase()} within the search range.`;
    if (spot.travel && !spot.sameWorld && g.net.active) {
      if (!leaveOnline) throw new LeaveOnline(kind.label);
      g.net.leave(); // the shared world stays as an ordinary world (changes saved); the link below swaps worlds, which online play cannot do
    }
    if (spot.travel) return spot.travel(g); // a place in another world (space/places.js): it links there and says where
    if (this.seat) this.stand(false);
    g.player.teleport(spot.x, spot.y, spot.z);
    g.player.yaw = spot.yaw ?? 0; g.player.pitch = spot.pitch ?? 0;
    g.needsGround = !spot.exact;
    g.loading = true;
    if (bestTime && kind.time !== null && !g.net.timeLocked) g.timeOfDay = kind.time;
    if (kind.festival && !g.net.timeLocked) g.finds.goToFestival(); // the evening of the next festival night (finds/index.js)
    if (kind.weather && g.weather.active) g.weather.go(kind.weather); // a weather place (weather/places.js)
    const extra = kind.arrive?.(g); // what the place hands over on arrival (the Front's soldier kit), said after the place
    return [`${kind.label}: ${Math.round(spot.x)} ${Math.round(spot.y)} ${Math.round(spot.z)}`, extra].filter(Boolean).join("; ");
  }

  /* ---------------- seats ---------------- */

  /** Command. Sits the player on a spot. */
  sit(e) {
    const g = this.g, p = g.player, b = p.body;
    const scope = e.act === "look", eye = e.eye ?? (scope ? SCOPE_EYE : e.act === "lie" ? LIE_EYE : SIT_EYE);
    this.seat = {e, eye, scope, t: 0, from: {x: b.x, y: b.y, z: b.z}};
    this.liveOf(e)?.setRidden?.(true);
    p.locked = {x: b.x, y: b.y, z: b.z};
    this.updateSeat(0);
    this.discover(e);
    if (e.say) g.say(e.say);
    g.sound("equip", e.x, e.y, e.z, {volume: 0.3});
  }

  /** Command. One frame of sitting: the player rides the seat; a move key stands them up. */
  updateSeat(dt) {
    const s = this.seat;
    if (!s) return;
    const g = this.g, p = g.player, input = g.input;
    s.t += dt;
    if (p.dead) { this.stand(false); return; }
    SEAT_TICKS[s.e.tick]?.(this, s, dt);
    if (s.t > SIT_GRACE && STAND_KEYS.some(k => input.wasPressed(k))) { this.stand(true); return; }
    const at = this.positionOf(s.e) ?? {x: s.e.x, y: s.e.y, z: s.e.z};
    const y = at.y + s.eye - PLAYER.eye;
    p.locked = {x: at.x, y, z: at.z};
    Object.assign(p.body, p.locked, {vx: 0, vy: 0, vz: 0});
  }

  /** Command. Stands the player up where they sat down from. */
  stand(announce) {
    const s = this.seat, p = this.g.player;
    this.liveOf(s.e)?.setRidden?.(false);
    this.seat = null; p.locked = null;
    p.teleport(s.from.x, s.from.y, s.from.z);
    if (announce) this.g.sound("equip", undefined, undefined, undefined, {volume: 0.25});
  }

  /** Query. How dark the sky is now, 0 day to 1 night (for the UI). */
  get night() { return skyState(this.g.timeOfDay).night; }
}

/** Hints by act (a spot may carry its own `hint`). */
const ACT_HINT = {boat: "Right click to sit in the boat", sit: "Right click to sit", lie: "Right click to lie down", look: "Right click to look through it", read: "Right click to read", talk: "Right click to talk", take: "Right click to take", inspect: "Right click to look closer", toss: "Right click to toss a coin"};
