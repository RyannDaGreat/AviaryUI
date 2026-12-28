/**
 * The Tardises of a world (`game.tardis`). A box is a multiblock (box.js) that stands in the world like any block; its inside lies in the SAME world, in a far reserved region (site.js), so going in
 * is a portal and not a world switch: no fade, no loading bar, no white screen. Why it used to be another world: see agents/reports/tardisportal295.md.
 *
 * The door is a pair of Portal Gun portals (portals.js, drawn by shaders/portal.js, the machinery of the ring gates): slot 0 on the front of the box, slot 1 on the door inside the console room, both
 * `door` frames, both in the one world. Walking into either puts you out of the other with your eye exactly where the view through it was drawn from, so the picture does not jump.
 *  - Near a box (WAKE_RANGE) the pair is made ready and the console room is pinned (world.js `pin`: it is generated, meshed and drawn before you reach the door, and the view through the opening is live).
 *  - The door is one state machine (door.js) shared by both sides: it opens when you walk up to the front (or from inside, to the inner door), with a creak, and shuts behind you.
 *  - Inside, the land round the box is pinned instead, so the doorway shows the real world outside. Walking out puts you in front of the box's door, in the same world.
 * One interior per box (registry.js). The inside's run-time (console, flight, crew) is interior.js, made for the interior you stand in and freed when you leave it.
 */
import {multiblockInfo} from "../multiblock/define.js";
import {columnKey} from "../world.js";
import {propKey} from "../finds/props.js";
import {boxesIn, boxDoor, innerDoor, placeBox, footprint, centreOf, kindOfBox, BOX_KINDS, KIND_LARGE} from "./boxes.js";
import {STEP_CELLS, SPOTS} from "./plan.js";
import {Door, spotOf, LATCH_RANGE} from "./door.js";
import {Registry, keyOf} from "./registry.js";
import {Interior} from "./interior.js";
import {interiorAt, toWorld} from "./site.js";
import {landingBox} from "./landing.js";

/** How close (blocks, flat) the player walks up to the front of a box to wake its door (the room behind it takes a moment to be built, so it wakes well before they arrive), and how far they go before it sleeps again. */
const WAKE_RANGE = 12, SLEEP_RANGE = 30;
/** Seconds between looks at the boxes near the player. */
const LOOK_PERIOD = 0.25;
/** A door is stepped every frame while the player is within this many blocks of its box (a door held open or shut by hand lets go at LATCH_RANGE), and while it is swinging. */
const DOOR_WATCH = LATCH_RANGE + 1;
/** A door's portal draws no view while its leaves are this shut (share of the swing): the leaves hide it. */
const SEALED_BELOW = 0.02;
/** Columns kept loaded round the console room's door while the player is outside (the room is 25 blocks across), and round the box while the player is inside (the land seen through the doorway). */
const ROOM_PIN_COLUMNS = 2, LAND_PIN_COLUMNS = 3;
/** Followers (pets, the crew who were asked to come) within this many blocks of the player come through the door with them, and stand this far (blocks) to either side of where the player arrives. */
const FOLLOW_RANGE = 16, FOLLOW_SPREAD = 1.2;
/** A box made for a player who came in by Warp stands this many blocks east of them (the large box is 2 wide, so its door is 3 blocks from them at most), its door facing south (plan.js STEP_CELLS index 2). */
const ARRIVE_OFFSET = 3, ARRIVE_FACING = 2;
/** Milliseconds between looks while a Warp into the inside waits for the room to be built. */
const WARP_POLL_MS = 60;

/** Pure function. The key of a box in the map. @example boxKey({x: 1, y: 64, z: -2}) // "1,64,-2" */
export const boxKey = keyOf;

export class Tardis {
  /**
   * @param {object} game - the Game, whose world exists
   * @param {{boxes?: number[][], state?: object}|null} [saved] - what `toJSON` gave when the world was saved: the registry (which interior each box has) and the state of the interiors
   */
  constructor(game, saved = null) {
    this.g = game;
    this.reg = new Registry(saved);
    this.saved = saved?.state ?? {};
    /** The doors of the boxes (door.js), by boxKey; the inside's door is the same object (`doorOfInterior`). */
    this.doors = new Map();
    /** @type {Map<string, {x: number, y: number, z: number, f: number}>} */
    this.boxes = new Map();
    /** The interiors made so far (interior.js), by number, and the one the player stands in (or null). */
    this.interiors = new Map(); this.interior = null;
    /** The pair that is open now: {box, k, outer, inner} (the frames in the portal slots), or null. */
    this.open = null;
    /** Doors of interiors whose box is in flight or gone: shut. */
    this.lost = new Map();
    this.lookIn = 0;
    for (const b of boxesIn(game.world.edits)) this.boxes.set(boxKey(b), b);
    game.world.on("block", (x, y, z, oldId, newId) => this.blockChanged(x, y, z, oldId, newId));
    game.world.on("ready", col => this.columnReady(col));
    game.portals.onPass = (A, B, eye) => this.passed(A, B, eye);
  }

  /** Query. Whether a block id is the part (0, 0, 0) of a box. */
  static isAnchor(id) { const info = id > 0 ? multiblockInfo(id) : null; return BOX_KINDS.includes(info?.kind) && info.part.every(v => v === 0) ? info : null; }

  /** Query. The door (door.js) of a box; made shut the first time it is asked for. */
  doorOf(b) {
    const key = boxKey(b);
    if (!this.doors.has(key)) this.doors.set(key, new Door());
    return this.doors.get(key);
  }

  /** Query. The portal frame of a box's door ({c, n, ...}, boxes.js boxDoor): where its door is, for callers (the browser test) that have only the box. */
  frameOf(b) { return boxDoor(b); }

  /** Query. The box that has interior k (it stands in this world), or undefined while it is in flight. */
  boxOfInterior(k) { const key = this.reg.placeOf(k); return key === undefined ? undefined : this.boxes.get(key); }

  /** Query. The door of interior k: its box's door, or a door that stays shut when the box is in flight. */
  doorOfInterior(k) {
    const b = this.boxOfInterior(k);
    if (b) return this.doorOf(b);
    if (!this.lost.has(k)) this.lost.set(k, new Door());
    return this.lost.get(k);
  }

  /** Command. A box was placed or broken: keeps the list and the lettering in step. */
  blockChanged(x, y, z, oldId, newId) {
    const added = Tardis.isAnchor(newId), gone = Tardis.isAnchor(oldId);
    if (gone && !added) this.forget({x, y, z});
    if (added) { const b = {x, y, z, f: added.facing, kind: added.kind}; this.boxes.set(boxKey(b), b); this.dress(b); }
  }

  /** Command. A column finished loading: its boxes get their lettering (the props of a column go when it unloads). */
  columnReady(col) { for (const b of this.boxes.values()) if (Math.floor(b.x / 16) === col.cx && Math.floor(b.z / 16) === col.cz) this.dress(b); }

  /** Command. Registers the lettering prop of a box. */
  dress(b) {
    const props = this.g.finds.props;
    if (props) props.add([{prop: "tardis_box", x: b.x, y: b.y, z: b.z, f: b.f, kind: kindOfBox(b), centre: centreOf(b), door: this.doorOf(b)}], columnKey(Math.floor(b.x / 16), Math.floor(b.z / 16)));
  }

  /** Command. A box is gone: forgets it, removes its lettering and closes its door when that is the open pair. */
  forget(at) {
    const b = this.boxes.get(boxKey(at));
    if (!b) return;
    this.boxes.delete(boxKey(b)); this.doors.delete(boxKey(b));
    this.g.finds.props?.remove(propKey({prop: "tardis_box", x: b.x, y: b.y, z: b.z}));
    if (this.open && boxKey(this.open.box) === boxKey(b)) this.closePair();
  }

  /**
   * Command. Puts a box into the world (it is there for whoever walks up), and moves the interior of the box that stood at `from` to it.
   * @param {{x: number, y: number, z: number, f: number}} box @param {{x: number, y: number, z: number}} [from]
   */
  addBox(box, from) {
    if (from) this.reg.move(from, box);
    placeBox(this.g.world, box, true);
    this.boxes.set(boxKey(box), box);
    this.dress(box);
  }

  /** Command. Takes a box out of the world (it is in flight). */
  removeBox(box) { placeBox(this.g.world, box, false); this.forget(box); }

  /** Command. The box of interior k is nowhere (the game was saved in flight): puts it down where the registry last had it. */
  restoreBox(k) {
    const key = this.reg.placeOf(k);
    if (key === undefined) throw new Error(`tardis: interior ${k} has no box and no place`);
    const [x, y, z] = key.split(",").map(Number), box = {x, y, z, f: ARRIVE_FACING, kind: KIND_LARGE};
    placeBox(this.g.world, box, true); this.boxes.set(key, box); this.dress(box);
    this.g.say("The Tardis settles where it was.");
  }

  /** Query. The box that has a cell (any cell of its footprint and height), or null. */
  boxAt(x, y, z) {
    for (const b of this.boxes.values()) { const p = footprint(kindOfBox(b), b.f); if (x >= b.x + p.x0 && x < b.x + p.x1 && z >= b.z + p.z0 && z < b.z + p.z1 && y >= b.y && y < b.y + p.h) return b; }
    return null;
  }

  /** Query. Whether the player has no portal open and none on its way. */
  portalsFree() { const P = this.g.portals; return !this.open && !P.list[0] && !P.list[1] && !P.far[0] && !P.far[1] && !this.g.portalGun.shots.length; }

  /**
   * Command. Opens the pair of a box: its door in slot 0, the door inside its room in slot 1 (shut until the leaves swing open), and keeps the other end loaded: the console room when the player is outside,
   * the land round the box when they are inside. Does nothing when the world is loading or the portals are in use.
   * @param {{x: number, y: number, z: number, f: number}} b @param {boolean} inside - whether the player is inside
   */
  openPair(b, inside) {
    const g = this.g;
    if (g.loading || g.portalGun.travelling || (!inside && !this.portalsFree())) return;
    const k = this.reg.idOf(b), outer = boxDoor(b), inner = innerDoor(k), door = this.doorOf(b);
    for (const P of [outer, inner]) { P.shut = !door.walkable; P.sealed = door.p < SEALED_BELOW; }
    g.portals.clear();
    g.portals.commit(0, outer); g.portals.commit(1, inner);
    this.open = {box: {...b}, k, outer, inner};
    this.pinEnds(inside);
  }

  /** Command. Keeps the end of the open pair the player is not at loaded (and lets the other go). */
  pinEnds(inside) {
    const w = this.g.world, {box, inner} = this.open;
    if (inside) { w.unpin("tardis-room"); w.pin("tardis-land", box.x + 0.5, box.y, box.z + 0.5, LAND_PIN_COLUMNS); } else { w.unpin("tardis-land"); w.pin("tardis-room", inner.c[0], inner.c[1], inner.c[2], ROOM_PIN_COLUMNS); }
  }

  /** Command. Closes the open pair: the portals and the pins go. */
  closePair() {
    const w = this.g.world;
    if (this.g.portals.list[0] === this.open?.outer) this.g.portals.clear();
    w.unpin("tardis-room"); w.unpin("tardis-land");
    this.open = null;
  }

  /** Command. A right click on a part of a box opens its door, or shuts it when it is open. Returns whether it was a box's. */
  use(t) {
    const info = t && multiblockInfo(t.id);
    if (!BOX_KINDS.includes(info?.kind)) return false;
    const b = this.boxAt(t.x, t.y, t.z);
    if (!b) return false;
    if (!this.open) this.openPair(b, false);
    this.g.say(this.doorOf(b).toggle() ? "The door of the Tardis swings open. It is bigger on the inside." : "The door of the Tardis swings shut.");
    return true;
  }

  /** Command. A right click on a console panel (blocks.js `ageUse` "tardis:..."): the interior the player stands in handles it. */
  useConsole(kind, t) { return this.interior?.use(kind, t) ?? false; }

  /**
   * Command. One frame of every door the player is near, or that is swinging: steps its state (door.js) from where the player stands (at the inner door when inside, else at the box's front), plays
   * the creak as it opens and the thud as it shuts, and tells the open pair's portals whether they may be walked into.
   */
  stepDoors(dt, p, k) {
    const g = this.g;
    for (const b of this.boxes.values()) {
      const door = this.doorOf(b), mine = this.open && boxKey(this.open.box) === boxKey(b), at = mine && k >= 0 ? this.open.inner : boxDoor(b);
      const near = Math.hypot(p.x - at.c[0], p.z - at.c[2]) < DOOR_WATCH && Math.abs(p.y - at.c[1]) < 3, here = mine && k >= 0;
      if (!near && !here && !door.p && !door.opening) continue; // far and shut: nothing to do
      const event = door.step(dt, near || here ? spotOf(at.c, at.n, [p.x, p.y, p.z]) : null);
      if (event === "opened") g.sound("tardis_creak", at.c[0], at.c[1], at.c[2]);
      else if (event === "shut") g.sound("tardis_door", at.c[0], at.c[1], at.c[2]);
      if (mine) for (const P of [this.open.outer, this.open.inner]) { P.shut = !door.walkable; P.sealed = door.p < SEALED_BELOW; }
    }
    if (this.open && !this.boxes.has(boxKey(this.open.box))) this.closePair();
  }

  /**
   * Command. The player has walked through a door (portals.js `enter`): the ends swap (what is kept loaded), the door sound plays, the followers come too.
   * @param {object} A - the door entered @param {object} B - the door left by @param {number[]} eye - the eye before the pass
   */
  passed(A, B, eye) {
    const g = this.g, p = g.player.body, inside = B.interior !== undefined;
    if (this.open) this.pinEnds(inside);
    g.sound("tardis_door", p.x, p.y + 1, p.z);
    const going = g.mobs.list.filter(m => m.friend && !m.removed && !m.puppet && Math.hypot(m.body.x - eye[0], m.body.z - eye[2]) < FOLLOW_RANGE);
    going.forEach((m, i) => { // the creatures that follow you come through behind you (they would otherwise walk to a door that is two hundred thousand blocks from where you are)
      const side = (i % 2 ? 1 : -1) * FOLLOW_SPREAD * Math.ceil((i + 1) / 2), b = m.body;
      b.x = p.x - B.r[0] * side; b.z = p.z - B.r[2] * side; b.y = p.y; b.vx = b.vy = b.vz = 0;
    });
  }

  /** Command. The pair's state for the player standing at k (-1: outside): opens it for the box they are in, or wakes the door of the box they walk up to, and puts it to sleep when they go away. */
  tendPair(p, k) {
    const g = this.g;
    if (k >= 0) {
      const b = this.interior?.box;
      if (this.interior?.flying || !b) { if (this.open) this.closePair(); return; }
      if (!this.open || boxKey(this.open.box) !== boxKey(b)) { if (this.open) this.closePair(); this.openPair(b, true); }
      return;
    }
    if (this.open) { if (Math.hypot(p.x - this.open.outer.c[0], p.z - this.open.outer.c[2]) > SLEEP_RANGE) { this.closePair(); for (const d of this.doors.values()) d.reset(); } return; }
    if (!this.portalsFree()) return;
    for (const b of this.boxes.values()) {
      const [nx, nz] = STEP_CELLS[b.f], c = centreOf(b), dx = p.x - c.x, dz = p.z - c.z;
      if (Math.hypot(dx, dz) < WAKE_RANGE && dx * nx + dz * nz > 0 && Math.abs(p.y - b.y) < 3) { this.openPair(b, false); return; }
    }
  }

  /** Command. The interior the player stands in: made the first time, its machines stepped; the one they left is freed. */
  tendInterior(dt, k) {
    if (this.interior && this.interior.k !== k) { this.interior.dispose(); this.interior.inited = false; this.interior = null; }
    if (k < 0) return;
    if (!this.interior) {
      if (!this.interiors.has(k)) this.interiors.set(k, new Interior(this.g, this, k, this.saved[k] ?? null));
      this.interior = this.interiors.get(k);
    }
    this.interior.update(dt);
  }

  /** Command. One frame. */
  update(dt) {
    const g = this.g, p = g.player.body;
    if (g.loading) return;
    const k = interiorAt(p.x, p.z);
    this.tendInterior(dt, k);
    this.stepDoors(dt, p, k);
    if ((this.lookIn -= dt) > 0) return;
    this.lookIn = LOOK_PERIOD;
    if (this.open && (g.portals.list[0] !== this.open.outer || g.portals.list[1] !== this.open.inner)) { this.open = null; g.world.unpin("tardis-room"); g.world.unpin("tardis-land"); } // the Portal Gun took the slots
    this.tendPair(p, k);
  }

  /**
   * Command. Puts the player in a room of a Tardis (a Warp row): in a box of this world, or, when this world has none, in one made for them a few blocks away; waits until the room is built, then
   * teleports them. Returns when they stand there.
   *
   * @param {string} key - a SPOTS key (plan.js)
   */
  async warpInside(key) {
    const g = this.g, p = g.player.body, spot = SPOTS[key];
    let box = [...this.boxes.values()].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (!box) { box = {...landingBox(g.world.terrain, p.x + ARRIVE_OFFSET, p.z, KIND_LARGE), f: ARRIVE_FACING, kind: KIND_LARGE}; this.addBox(box); }
    const k = this.reg.idOf(box), [x, y, z] = toWorld(k, [spot.x, spot.y, spot.z]);
    g.world.pin("tardis-warp", x, y, z, ROOM_PIN_COLUMNS);
    while (!g.world.readyAt(Math.floor(x), Math.floor(y), Math.floor(z))) await new Promise(done => setTimeout(done, WARP_POLL_MS));
    g.world.unpin("tardis-warp");
    g.player.teleport(x, y, z); g.player.yaw = spot.yaw; g.player.pitch = 0;
  }

  /** Query. For the save file: the registry and the state of the interiors (those made this session, over those that were saved). */
  toJSON() {
    const state = {...this.saved};
    for (const [k, i] of this.interiors) state[k] = i.toJSON();
    return {...this.reg.toJSON(), state};
  }
}

