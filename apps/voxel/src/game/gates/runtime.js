/**
 * Ring gates at run time (`game.gates`): the Gate Dialer, the dialling, the horizon, and closing it again.
 *
 * Right click a Gate Dialer within six blocks of a ring (gates/frame.js): the dialer reads the gate (complete, or what is missing) and opens its panel
 * (ui/GateDial.svelte), which lists a destination per row with its three glyphs: every other belt world, and every gate of the home world the player has used
 * (gates/book.js). Dialling one locks three chevrons (a sound each), then opens the horizon: the gate's own portal in slot 0 and, in slot 1, a far link to the
 * destination, exactly the pair a Portal Shrine opens (finds/shrines.js), so walking in is the Portal Gun's own far trip (portalgun/gun.js travel) and the other
 * world holds the way back. The horizon shows the far world through it (portalgun/far.js) as rippling water (shaders/portal.js).
 *
 * Arrival is safe by construction. A belt world is entered at its nearest portal pedestal (space/pedestals.js: a dry, flat, graded dais), where a gate is
 * stamped into the world's edits before it is streamed (space/index.js surfaceSpec, gates/portal.js gateEdits): the ring stands on the dais with a dialer beside
 * it, so the traveller steps out onto flat stone, facing on, and can dial again from there. A gate of the home world is entered at its own horizon.
 *
 * An open gate closes by itself when the player walks CLOSE_RANGE blocks from it (an open gate streams the far world into a second world with its own worker,
 * which should not run for nobody), or from the dialer panel. Gates of other worlds than home are not in the book: their coordinates move with their chart.
 */
import {ID, blocks} from "../blocks.js";
import {BODIES, bodyById} from "../space/belt.js";
import {RING_CELLS, findGate, gateSide, arrivalGate, DIAL_REACH} from "./frame.js";
import {ADDRESS_LENGTH, sameAddress} from "./address.js";
import {GateBook, destinations, HOME_WORLD} from "./book.js";
import {gatePortal} from "./portal.js";

/** Seconds each chevron takes to lock, and the wait after the last one before the horizon opens. */
const CHEVRON_SECONDS = 0.7, OPEN_DELAY = 0.6;
/**
 * Blocks the player may walk from every open horizon before it closes. An open gate keeps a second world (with its own worker) streaming for the view through
 * it, so it must not stay open for nobody; 40 is a little more than the loaded ring of columns a gate is seen from.
 */
const CLOSE_RANGE = 40;
/** Radius (blocks) of the light an open horizon gives (game.js dynamicLights). */
const HORIZON_LIGHT = 14;
/** The ring count the problem line reports against. */
const RING_TOTAL = RING_CELLS.length;
/** Faces of a cube world (a gate looks for a pedestal on each in turn). */
const FACES = 6;

/**
 * Pure function. What is wrong with a gate reading, in plain words for the dialer panel, or null when it is complete.
 *
 * @param {{status: object}|null} reading - from findGate
 * @returns {string|null}
 * @example gateProblem(null) // "There is no ring within six blocks."
 * @example gateProblem({status: {ring: 10, inside: 0, floor: 0}}) // "The ring is missing 3 Gate Ring blocks."
 * @example gateProblem({status: {ring: 13, inside: 0, floor: 0}}) // null
 */
export function gateProblem(reading) {
  if (!reading) return `There is no ring within ${DIAL_REACH} blocks.`;
  const {ring, inside, floor} = reading.status, missing = RING_TOTAL - ring;
  if (missing) return `The ring is missing ${missing} Gate Ring ${missing === 1 ? "block" : "blocks"}.`;
  if (inside) return "Something is inside the ring. Clear the 3 by 5 opening.";
  if (floor) return "The ring needs solid ground under its opening.";
  return null;
}

export class Gates {
  /**
   * @param {object} game
   * @param {{gates?: object[]}} spec - the world's start spec (the saved book)
   */
  constructor(game, spec) {
    this.g = game;
    game.gateBook = game.ages.switching && game.gateBook ? game.gateBook : new GateBook(); // a trip between worlds keeps the book; a new or loaded world starts from its save
    game.gateBook.merge(spec.gates);
    this.book = game.gateBook;
    /** The panel state: {at: dialer cell, reading: the gate found, or null}. */
    this.panel = null;
    /** A dialling in progress: {gate, side, dest, t, locked}. */
    this.dialing = null;
    /** The destination of the horizon this player opened here (its name, for the panel), or null. */
    this.openTo = null;
  }

  /** Query. The id of the world the player is in ("home", or a world's id). */
  get here() { return this.g.ages.id ?? HOME_WORLD; }

  /** Query. What a cell is, for the gate finder (gates/frame.js): a cell that is not loaded counts as solid, so an unfinished look never reads as complete. */
  kindAt = (x, y, z) => {
    const id = this.g.world.getBlock(x, y, z);
    if (id < 0) return "solid";
    if (id === ID.gate_ring) return "ring";
    const d = blocks[id];
    return d.liquid ? "liquid" : d.solid ? "solid" : "open";
  };

  /** Query. The destinations the dialer shows from here (gates/book.js destinations). */
  destinations() { return destinations(BODIES, this.book.toJSON(), this.here); }

  /** Command. A right click: on a Gate Dialer, reads its gate and opens the panel. Returns whether the click was a dialer's. */
  use(target, held, sneaking) {
    if (!target || blocks[target.id].gate !== "dialer" || (sneaking && held)) return false;
    const g = this.g;
    this.panel = {at: [target.x, target.y, target.z], reading: findGate(this.kindAt, [target.x, target.y, target.z])};
    g.sound("ui_open", target.x, target.y, target.z, {volume: 0.4});
    g.emit("gatedial", {});
    return true;
  }

  /** Query. What the panel shows: the gate's state, why it cannot dial, what it is open to, and the rows. */
  view() {
    const problem = gateProblem(this.panel?.reading ?? null), open = this.g.portals.list.some(P => P?.gate);
    return {problem, dialing: !!this.dialing, open, openTo: this.openTo, rows: this.destinations()};
  }

  /** Command. Starts dialling a destination row. Says why when it cannot. Returns whether the dialling started. */
  dial(key) {
    const g = this.g, reading = this.panel?.reading, problem = gateProblem(reading ?? null);
    const dest = this.destinations().find(d => d.key === key);
    if (!dest) throw new Error(`gate: no destination ${key}`);
    if (problem) return this.refuse(problem);
    if (this.dialing || g.portals.list.some(P => P?.gate)) return this.refuse("The gate is already in use.");
    if (g.portals.list.some(Boolean) || g.portals.far.some(Boolean)) return this.refuse("Close your portals first.");
    const side = gateSide(reading, g.player.eye);
    this.book.add(this.here, reading, side);
    this.dialing = {gate: reading, side, dest, t: 0, locked: 0};
    return true;
  }

  /**
   * Command. Dials by keyed glyphs: opens the destination with that address, or refuses when no known gate has it.
   * @param {number[]} address - ADDRESS_LENGTH glyph indices
   */
  dialAddress(address) {
    const dest = address.length === ADDRESS_LENGTH && this.destinations().find(d => sameAddress(d.address, address));
    return dest ? this.dial(dest.key) : this.refuse("No gate answers to those signs.");
  }

  /** Command. Says why and plays the refusal. Returns false. */
  refuse(line) { this.g.say(line); this.g.sound("gate_refuse"); return false; }

  /** Command. Closes the horizon (and the dialling) from the panel. */
  close() { this.dialing = null; this.shutdown(); }

  /** Command. Each frame: chevrons lock one after another, the horizon opens, and an open horizon the player has left closes. */
  update(dt) {
    const g = this.g;
    if (g.loading || g.portalGun.travelling) return;
    if (this.dialing) this.advance(dt);
    const open = g.portals.list.filter(P => P?.gate);
    if (!open.length) { this.openTo = null; return; }
    const eye = g.player.eye;
    if (!open.some(P => Math.hypot(P.c[0] - eye[0], P.c[1] - eye[1], P.c[2] - eye[2]) < CLOSE_RANGE)) this.shutdown();
  }

  /** Command. One step of a dialling: locks the next chevron when its time comes, opens the horizon after the last. */
  advance(dt) {
    const d = this.dialing, g = this.g, at = g.player.eye;
    d.t += dt;
    while (d.locked < ADDRESS_LENGTH && d.t >= (d.locked + 1) * CHEVRON_SECONDS) { d.locked++; g.sound(`gate_chevron_${d.locked}`, ...at); }
    if (d.locked === ADDRESS_LENGTH && d.t >= ADDRESS_LENGTH * CHEVRON_SECONDS + OPEN_DELAY) { this.dialing = null; this.open(d); }
  }

  /** Command. Opens the horizon of a dialled gate: its portal in slot 0, a far link to the destination in slot 1. */
  open({gate, side, dest}) {
    const g = this.g, A = gatePortal(gate, side), link = dest.kind === "world" ? this.worldLink(dest.world, A) : this.gateLink(dest.gate);
    g.portals.commit(0, A); g.portals.setFar(1, link);
    this.openTo = dest.name;
    g.sound("gate_open", ...A.c);
    g.say(`The gate opens. It leads to ${dest.name.replace(/^The /, "the ")}.`);
  }

  /**
   * Query. The far link to a belt world's gate: the pedestal site of that world (`siteHit`), facing the way a walker through A heads, with the gate that
   * space/index.js surfaceSpec stamps there.
   */
  worldLink(world, A) {
    const heading = Math.atan2(A.n[0], A.n[2]); // yaw that looks along -n: walking in through the front
    const hit = {...this.siteHit(world), gate: {yaw: heading}}, s = this.g.space.surfaceSpec(hit);
    const gate = arrivalGate(Math.floor(s.x), Math.floor(s.z), s.y, heading);
    return {world: s.id, P: gatePortal(gate, gate.side), hit};
  }

  /** Query. The far link to a gate of the book: the gate's own horizon, on the side the player stood when they used it. */
  gateLink(entry) { return {world: entry.world, P: gatePortal(entry, entry.side), hit: null}; }

  /**
   * Query. The first portal pedestal a belt world has, trying its faces in turn (some faces are open sea and hold none): the face point of that pedestal.
   * @returns {{body: string, face: number, u: number, v: number, name: string, site: true}}
   */
  siteHit(world) {
    const body = bodyById(world), space = this.g.space, start = BODIES.indexOf(body);
    for (let k = 0; k < FACES; k++) {
      const at = space.snapToSite({body: world, name: body.name, face: (start + k) % FACES, u: body.N / 2, v: body.N / 2});
      if (at.site) return at;
    }
    throw new Error(`gate: ${world} has no portal pedestal on any face`);
  }

  /** Command. Closes every open horizon here (the portals of the pair). */
  shutdown() {
    const g = this.g, open = g.portals.list.find(P => P?.gate);
    if (!open) return;
    g.sound("gate_close", ...open.c);
    g.portals.clear();
    this.openTo = null;
  }

  /** Query. Dynamic lights [x, y, z, radius] of the open horizons (game.js dynamicLights). */
  lights() { return this.g.portals.list.filter(P => P?.gate).map(P => [...P.c, HORIZON_LIGHT]); }

  /** Query. The book for the save file. */
  toJSON() { return this.book.toJSON(); }
}
