/**
 * One inside of a Tardis at run time. The inside lies in the same world as its box, in a far region (site.js), so nothing is loaded or switched when you walk in: the manager (manager.js) makes
 * one of these for the interior the player is standing in and frees it when they leave. It holds:
 *  - the hum, the time rotor's light (props.js), the scanner and the leaves of the door inside;
 *  - the console: right click a panel (blocks with `ageUse: "tardis:<kind>"`, blocks.js; ages/manager.js hands them here). The Dematerialisation lever sends the box away and brings it down somewhere else
 *    in this world; the destination selector chooses where (a random place nearby, or a place of the Warp list in the home world); the door switch holds the door shut or open; the scanner switch lights the scanner;
 *  - the flight: the old box is taken out of the world, the new one put down, and the interior keeps its number (registry.js moves it).
 * Every position here is local to the plan (plan.js) and turned into a world position by `w`.
 */
import {blocks, ID} from "../blocks.js";
import {locateSlowly, placeKinds} from "../places.js";
import {SEA} from "../constants.js";
import {FLOOR, SPOTS, CONSOLE_KINDS, consoleRing, DOOR} from "./plan.js";
import {BUILDING} from "./gen.js";
import {TWO_STATE} from "./console.js";
import {interiorKey} from "./blocks.js";
import {originOf, toWorld} from "./site.js";
import {spawnCrew, dismissCrew} from "./crew.js";
import {columnKey} from "../world.js";
import {landingBox, roughness, horizon} from "./landing.js";
import {KIND, KIND_LARGE} from "./boxes.js";

/** The player may be this many blocks outside the building's cells before the guard puts them back (a body half a block into a wall is not outside). */
const BUILDING_MARGIN = 0.5;
/** Seconds from the lever to the old box fading from the outside world, to the start of the landing sound, and to the box standing in its new place. */
const VANISH_AT = 2.5, LAND_SOUND_AT = 4, LAND_AT = 10;
/** Seconds between hums (the sound is a little longer, so they overlap into a drone) and the volume of the hum and of the console sounds. */
const HUM_PERIOD = 5, HUM_VOLUME = 0.5, CONSOLE_VOLUME = 0.8;
/** How the rotor's light moves: speed multiplier and glow at rest and in flight, and the share of the way to the target it goes each second. */
const ROTOR_REST = {speed: 1, glow: 0.4}, ROTOR_FLIGHT = {speed: 7, glow: 1}, ROTOR_EASE = 1.5;
/** A random landing is between these distances (blocks) from the box, and looks at this many spots: of the dry ones it takes the smoothest ground (if none is dry it takes the last). */
const NEAR_RANGE = [40, 160], NEAR_TRIES = 12;
/** The scanner's horizon: how many heights of the real ground it samples and how far out (blocks). */
const HORIZON_SAMPLES = 48, HORIZON_RANGE = 96;
/** How many columns round the landing place are kept loaded while the box is in flight, so the land is there when the door opens (world.js `pin`). */
const LANDING_PIN_COLUMNS = 3;
/** Place kinds of the Warp list the selector offers (places.js ids), after the random one. Each is a real place of the home world. */
const WARP_IDS = ["landmark:mountain", "landmark:harbour", "wonder:colossus_hand", "wild:salt_pan", "vignette:bench_lamp", "works:windmill_farm", "doors:town"];
/** Original lines of the console panels that only inform. */
const LINES = {
  plainA: ["You flick a switch. Somewhere a relay answers, rather grudgingly.", "The switch clicks. The hum does not change, which is probably good."],
  plainB: ["You press a button. A small lamp comes on and goes off again.", "The button sinks and springs back. Nothing leaves."],
  meters: ["The meters tremble round the middle of their scales. Nothing worth mentioning.", "One needle rests on the pin. The other has an opinion and keeps it to itself."],
  gravity: ["The gravity dials hold steady. Your feet agree.", "You nudge a control. The floor does not mind."],
  time: ["The time path detector draws one long, calm line.", "The detector's trace wanders and returns."],
};

/** Pure function. The key of the block a panel turns into when it is thrown or lit (or back), or null when the panel has one form. @example flipKey("tardis_door_2") // "tardis_door_on_2" */
export function flipKey(key) {
  const on = /^tardis_(demat|door|scanner)_on_(\d)$/.exec(key), off = /^tardis_(demat|door|scanner)_(\d)$/.exec(key);
  return on ? `tardis_${on[1]}_${on[2]}` : off ? `tardis_${off[1]}_on_${off[2]}` : null;
}

export class Interior {
  /**
   * @param {object} game - the Game @param {object} manager - the Tardis manager (manager.js) @param {number} k - the interior's number (site.js)
   * @param {{dest?: number, scanner?: boolean, last?: object, place?: string}|null} state - saved state
   */
  constructor(game, manager, k, state) {
    this.g = game; this.mgr = manager; this.k = k; this.timers = [];
    this.origin = originOf(k);
    this.dest = state?.dest ?? 0;
    this.scanner = state?.scanner ?? false;
    this.last = state?.last ?? null; // {x, y, z, f}: where the box stood before the last flight (the Fast Return switch goes back there)
    this.flying = false; this.leverAt = null; this.inited = false; this.humIn = 0;
    this.rotor = {...ROTOR_REST};
    this.screen = {mode: state?.scanner ? "outside" : "idle", name: state?.place ?? "", hour: 0.3, t: 0, horizon: null};
    this.place = state?.place ?? "";
  }

  /** Query. A local plan position as a world position. @example // new Interior(g, m, 0, null).w([0, 65, 0]) // [327744, 65, 327712] */
  w(p) { return toWorld(this.k, p); }

  /** Query. The box this inside belongs to (it stands in this world), or undefined while it flies. */
  get box() { return this.mgr.boxOfInterior(this.k); }

  /** Command. Once the world round it is up: puts the box back where it was if it is nowhere (the game was saved mid-flight), adds the rotor's light, the scanner and the door's leaves, brings the crew. */
  init() {
    const g = this.g;
    this.inited = true;
    if (!this.box && !this.flying) this.mgr.restoreBox(this.k);
    this.syncPanels();
    this.lookOutside();
    const prop = (spec, local) => { const [x, y, z] = this.w(local); return {...spec, x, y, z, key: columnKey(Math.floor(x / 16), Math.floor(z / 16))}; };
    for (const p of [
      prop({prop: "tardis_rotor", state: this.rotor}, [0.5, FLOOR + 3.2, 0.5]),
      prop({prop: "tardis_scanner", state: this.screen}, [13.2, FLOOR + 3, 0.5]),
      prop({prop: "tardis_door", f: 2, door: this.mgr.doorOfInterior(this.k)}, [DOOR.x, FLOOR + 1, DOOR.z]), // the leaves of the door in the north wall, facing into the room
    ]) { const {key, ...spec} = p; g.finds.props.add([spec], key); }
    const [cx, cy, cz] = this.w([0.5, FLOOR + 1, 0.5]);
    spawnCrew(g, {x: cx, y: cy, z: cz}); // the Doctor, the Schoolteacher and K9 stand by the console (crew.js)
  }

  /** Command. Puts the scanner picture right: the real ground in front of the box's door (a horizon of heights, see `horizon`) under this world's hour. */
  lookOutside() {
    const box = this.box ?? this.last;
    this.screen.horizon = box ? horizon(this.g.world.terrain, box, HORIZON_SAMPLES, HORIZON_RANGE) : null;
    this.screen.name = this.place || "OUTSIDE";
  }

  /** Command. After a load the panels are in the form their blocks were saved in, but the door is shut and the box is at rest: the lever and the door switch go back to their resting form, the scanner switch to the saved state. */
  syncPanels() {
    const g = this.g, ring = consoleRing();
    ring.forEach((c, i) => {
      const kind = CONSOLE_KINDS[i], [x, y, z] = this.w([c.x, FLOOR + 1, c.z]), key = blocks[g.world.getBlock(x, y, z)]?.key;
      if (!key || !TWO_STATE.includes(kind)) return;
      const lit = key.includes("_on_"), want = kind === "scanner" ? this.scanner : false;
      if (lit !== want) g.sim.set(x, y, z, ID[interiorKey(kind, c.f, want)]);
    });
  }

  /**
   * Command. The world-edge guard: the building is closed in on every side (gen.js), but a player who digs through a wall, or a fall that went wrong, must never be out in the empty region round it.
   * A body outside the building's cells is put back on the console room's floor, with a line that says so (and a note in the log). Not applied to a spectator, who flies through anything.
   */
  guardEdge() {
    const g = this.g, b = g.player.body, [x0, y0, z0, x1, y1, z1] = BUILDING, m = BUILDING_MARGIN, [lx, ly, lz] = [b.x - this.origin.x, b.y, b.z - this.origin.z];
    if (g.player.mode === "spectator") return;
    if (lx >= x0 - m && lx <= x1 + 1 + m && ly >= y0 - m && ly <= y1 + 1 + m && lz >= z0 - m && lz <= z1 + 1 + m) return;
    console.warn(`tardis: the player was outside the building at ${b.x.toFixed(1)}, ${b.y.toFixed(1)}, ${b.z.toFixed(1)}; put back on the console room's floor`);
    const [x, y, z] = this.w([SPOTS.console.x, SPOTS.console.y, SPOTS.console.z]);
    g.player.teleport(x, y, z); g.player.yaw = SPOTS.console.yaw; g.player.pitch = 0;
    g.say("The Tardis brings you back inside.");
  }

  /** Command. The inside stops (the player leaves, or the world ends): the crew that stays is taken out of the game; a crew member who follows the player has gone with them (crew.js). */
  dispose() { dismissCrew(this.g); }

  /** Command. One game step. */
  update(dt) {
    const g = this.g;
    for (const t of this.timers) t.t -= dt;
    const due = this.timers.filter(t => t.t <= 0);
    this.timers = this.timers.filter(t => t.t > 0);
    for (const t of due) t.fn();
    if (!this.inited) this.init();
    this.guardEdge();
    this.screen.t += dt; this.screen.hour = g.timeOfDay;
    const target = this.flying ? ROTOR_FLIGHT : ROTOR_REST, k = Math.min(1, ROTOR_EASE * dt);
    this.rotor.speed += (target.speed - this.rotor.speed) * k; this.rotor.glow += (target.glow - this.rotor.glow) * k;
    if ((this.humIn -= dt) <= 0) { this.humIn = HUM_PERIOD; this.play("tardis_hum", HUM_VOLUME); }
  }

  /** Command. Runs `fn` after `seconds` of game time. */
  after(seconds, fn) { this.timers.push({t: seconds, fn}); }

  /** Command. A sound at the console. */
  play(name, volume = CONSOLE_VOLUME) { const [x, y, z] = this.w([0.5, FLOOR + 2, 0.5]); this.g.sound(name, x, y, z, {volume, occlude: false}); }

  /** Command. Changes the panel at a cell to its other form. */
  flip(t, key) { const to = flipKey(key); if (to) this.g.sim.set(t.x, t.y, t.z, ID[to]); }

  /** Command. A right click on a console block. Returns whether it was handled. */
  use(kind, t) {
    const g = this.g, key = blocks[t.id].key;
    if (!kind.startsWith("tardis:")) return false;
    const panel = kind.slice("tardis:".length);
    if (this.flying && panel !== "scanner" && panel !== "screen") { this.play("tardis_refuse"); g.say("The Tardis is in flight. Wait for it to land."); return true; }
    switch (panel) {
      case "demat": this.leave(t, key); break;
      case "selector": this.select(); break;
      case "door": this.toggleDoor(t, key); break;
      case "scanner": case "screen": this.toggleScanner(); break;
      case "fastreturn": this.fastReturn(t, key); break;
      default: this.play("tardis_switch"); g.say(LINES[panel][Math.floor(Math.random() * LINES[panel].length)]);
    }
    return true;
  }

  /** Query. The destinations: a random place nearby, then (in the home world) the Warp places in `WARP_IDS` that this game has. @returns {{id: string|null, label: string}[]} */
  destinations() {
    const kinds = placeKinds(), warp = this.g.ages.id === null;
    return [{id: null, label: "A random place nearby"}, ...(warp ? WARP_IDS.map(id => kinds.find(k => k.id === id)).filter(Boolean).map(k => ({id: k.id, label: k.label})) : [])];
  }

  /** Command. The selector: the next destination. */
  select() {
    const list = this.destinations();
    this.dest = (this.dest + 1) % list.length;
    this.play("tardis_switch");
    this.g.say(`Destination: ${list[this.dest].label}. Pull the big lever to go.`);
  }

  /** Command. The door switch: holds the door shut or open (it holds until the switch is thrown again), here and at the box. */
  toggleDoor(t, key) {
    this.play("tardis_door");
    this.g.say(this.mgr.doorOfInterior(this.k).toggle(Infinity) ? "The doors open." : "The doors close.");
    this.flip(t, key);
  }

  /** Command. The scanner switch: lights or darkens the picture on the scanner wall. */
  toggleScanner() {
    this.scanner = !this.scanner;
    this.screen.mode = this.flying ? "flight" : this.scanner ? "outside" : "idle";
    this.play("tardis_scanner");
    this.g.say(this.scanner ? "The scanner wakes. It shows the land outside the door." : "The scanner goes dark.");
  }

  /** Command. The big lever: the box leaves for the chosen destination. */
  async leave(t, key) {
    const dest = this.destinations()[this.dest];
    await this.fly(t, key, dest, () => this.pick(dest));
  }

  /** Command. The Fast Return switch: the box goes back to where it stood before the last flight. Says so when it has not flown yet. */
  async fastReturn(t, key) {
    const g = this.g;
    if (!this.last) { this.play("tardis_switch"); g.say("The Tardis has not gone anywhere yet. There is nowhere to return to."); return; }
    const back = this.last;
    await this.fly(t, key, {id: null, label: "Back where it was"}, async () => ({x: back.x, z: back.z}));
  }

  /**
   * Command. A flight: the box leaves, travels and lands at the spot `where` gives, in this world. Sets `last` to the place it left. The panel at `t` (the lever or the fast return switch) is thrown until it lands.
   *
   * @param {{x: number, y: number, z: number}} t - the panel cell @param {string} key - its block key
   * @param {{label: string}} dest @param {() => Promise<{x: number, z: number}>} where - finds the landing column
   */
  async fly(t, key, dest, where) {
    const g = this.g, old = this.box;
    if (!old) { this.play("tardis_refuse"); g.say("The Tardis is already in flight."); return; }
    this.flying = true; this.leverAt = t; this.flip(t, key);
    this.play("tardis_lever"); this.play("tardis_takeoff", 1);
    this.screen.mode = "flight"; this.screen.name = dest.label;
    g.say("The Tardis shudders. The column begins to rise and fall.");
    const spot = await where();
    this.last = {...old};
    g.world.pin("tardis-landing", spot.x, g.world.terrain.surfaceY(Math.floor(spot.x), Math.floor(spot.z)), spot.z, LANDING_PIN_COLUMNS); // the land at the landing place is loaded before the box comes down
    this.after(VANISH_AT, () => this.mgr.removeBox(old));
    this.after(LAND_SOUND_AT, () => this.play("tardis_land", 1));
    this.after(LAND_AT, () => this.land(old, spot, dest));
  }

  /** Command. Finds where the box lands: a Warp place (searched between frames, home world) or dry land at a random distance. Returns {x, z}. */
  async pick(dest) {
    const from = this.box ?? this.last, terrain = this.g.world.terrain;
    if (dest.id) {
      const spot = await locateSlowly(dest.id, terrain, from);
      if (spot && !spot.travel) return {x: spot.x, z: spot.z};
    }
    let best = null, last = null;
    for (let i = 0; i < NEAR_TRIES; i++) {
      const r = NEAR_RANGE[0] + Math.random() * (NEAR_RANGE[1] - NEAR_RANGE[0]), a = Math.random() * 2 * Math.PI;
      last = {x: from.x + r * Math.cos(a), z: from.z + r * Math.sin(a)};
      if (terrain.surfaceY(Math.floor(last.x), Math.floor(last.z)) <= SEA) continue;
      const rough = roughness(terrain, Math.floor(last.x), Math.floor(last.z));
      if (!best || rough < best.rough) best = {...last, rough};
    }
    return best ?? last;
  }

  /** Command. The box stands in its new place: put into the world, its interior number moved with it, the door opens when the player walks up to it. */
  land(old, spot, dest) {
    const g = this.g, kind = old?.kind ?? KIND_LARGE, box = {...landingBox(g.world.terrain, spot.x, spot.z, kind === KIND ? 1 : 2), kind}; // the box lands as the kind it left as
    this.mgr.addBox(box, old);
    this.flying = false;
    g.world.unpin("tardis-landing");
    this.place = dest.label; this.lookOutside();
    this.screen.mode = this.scanner ? "outside" : "idle";
    this.rotor.speed = ROTOR_REST.speed;
    if (this.leverAt) { const [x, y, z] = [this.leverAt.x, this.leverAt.y, this.leverAt.z], k = blocks[g.world.getBlock(x, y, z)]?.key; if (k) this.flip(this.leverAt, k); this.leverAt = null; }
    this.play("tardis_door");
    g.say(`The Tardis has landed: ${dest.label}. The doors are open.`);
  }

  /** Query. State for the save file. */
  toJSON() { return {dest: this.dest, scanner: this.scanner, last: this.last, place: this.place}; }
}

