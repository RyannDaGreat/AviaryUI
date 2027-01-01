/**
 * Rails at run time: the network of the world, the player's cart, boarding (right-click any rail: no cart item), the rider's camera,
 * carts left on the rails (they roll on, and meet each other and the rider's cart: traffic.js), junction choice, switches, the rail blocks' auto-connection, sounds and the ride HUD. Created by the Game (`game.rails`).
 *
 * Controls while riding: W pushes along the way you face, S is the hand brake, A / D (or turning the view well to one side) choose the
 * branch at the next junction, Shift or Space hops out (the cart stays on the rails; Shift next to another cart also couples them). Right-click a rail again to hop in.
 */
import {blocks, ID} from "../blocks.js";
import {skyState} from "../render.js";
import {RailNet} from "./net.js";
import {Cart, PHYS} from "./cart.js";
import {stepTraffic, couple, uncouple} from "./traffic.js";
import {CartMesh} from "./cartmesh.js";
import {viewBasis, eulerYXZ, blendFrame, lookAlong, EYE_HEIGHT} from "./camera.js";
import {planPlace} from "./autoconnect.js";
import {opposite} from "./pieces.js";
import {cageStep} from "./cage.js";
import {aimBoard, clickMessage, promptText, waitingStation} from "./boarding.js";
import {RideAudio} from "./ridesound.js";
import {streamAhead, stopStreaming, railAhead} from "./stream.js";
import {limitCatchUp, RAIL_MARGIN} from "./pace.js";

/** The most speed (blocks per second) a cart on a coaster can reach: the spline cap plus a booster's push (cart.js PHYS). The catch-up is worked out for it. */
const FASTEST = PHYS.maxSpline + PHYS.boost;

/** How far (blocks) a rail block may be to hop in (a coaster's reach is rails/boarding.js BOARD). */
const BOARD_REACH = 5;
/** Speed (blocks per second) a rider rolls off with when boarding, unless the cart is held at a station. */
const BOARD_SPEED = 2;
/** The rider's feet above the cart's track point (the eyes are camera.js EYE_HEIGHT). */
const FEET = 0.12;
/** The view follows the cart's frame with this rate (1 / seconds). */
const FRAME_RATE = 9;
/** Turning the view this far (radians) to one side chooses that branch at a junction. */
const WISH_YAW = 0.5;
/** A junction is shown in the HUD from this far (blocks) before it. */
const JUNCTION_SHOW = 7;
/** Seconds between two clacks or screeches at a speed, and the speed (blocks per second) below which wheels are silent. */
const SCREECH_GAP = 0.5, CHAIN_GAP = 0.25, SILENT_SPEED = 1;
/** Where the rider goes when thrown off, as a share of the cart's speed, and a hop upward (blocks per second). */
const THROW_SHARE = 0.8, THROW_UP = 4;
/** A bump jolts the rider's view down this many radians per block per second of closing speed, and the jolt dies away at this rate (1 / seconds). */
const JOLT_PER_SPEED = 0.012, JOLT_DECAY = 6;
/** The clunk of two carts is full volume at this closing speed (blocks per second), and sounds at most once per this many seconds. */
const CLUNK_FULL = 12, CLUNK_GAP = 0.15;
/** How many cells around a detector rail a switch is looked for. */
const SWITCH_REACH = 3;
/** Seconds between looks for switches beside light-engine parts, and the half size (blocks) of the box around the player that is searched. */
const POWER_PERIOD = 0.5, POWER_BOX = 10;
/** Seconds between looks at the coaster stations for a waiting car to put in, or take away when the coaster's rails have gone. */
const WAIT_PERIOD = 0.5;
/** The six cells next to a cell. */
const NEXT_TO = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** Pitch limit of the rider's view relative to the cart (radians). */
const PITCH_LIMIT = Math.PI / 2 - 0.05;
/** The progress line of a ride that waits for its land moves in steps of this many percent (a new toast for every percent would be a flicker). */
const PREPARE_PERCENT_STEP = 10;

/** Pure function. Yaw of a horizontal direction (the game's convention: 0 looks north, positive turns left). @example yawOf([-1, 0, 0]) // Math.PI / 2 */
export const yawOf = d => Math.atan2(-d[0], -d[2]);
/** Pure function. An angle wrapped to -PI..PI. @example wrap(3 * Math.PI) // Math.PI (or -Math.PI) */
export const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export class Rails {
  /** @param {object} game - the Game */
  constructor(game) {
    this.g = game;
    this.net = new RailNet({getBlock: (x, y, z) => game.world.getBlock(x, y, z)}, id => blocks[id]?.rail);
    /** The player's ride: {cart, mesh, look: {yaw, pitch}, frame: {t, u}, wish, junction} or null. */
    this.ride = null;
    /** Whether the world was told a route to stream ahead (stream.js); cleared once the ride ends. */
    this.streaming = false;
    this.roll = 0; this.lastSound = {};
    /** Carts left on the rails by a rider who hopped out: {cart, mesh}. They roll and meet the other carts. */
    this.parked = []; this.jolt = 0;
    /** The sound of a coaster ride (ridesound.js). */
    this.rideAudio = new RideAudio(game, PHYS);
    /** Switches seen beside light-engine parts: "x,y,z" -> whether a beam was reaching a part next to them at the last look. */
    this.powered = new Map(); this.powerT = 0;
    this.waitT = 0;
  }

  /** Query. Whether the player is in a cart. */
  get riding() { return !!this.ride; }

  /** Command. Plays a sound at the cart, at most once per `gap` seconds per name. */
  sound(name, cart, volume = 1, gap = 0) {
    const now = this.g.playTime ?? 0;
    if (gap && now - (this.lastSound[name] ?? -1e9) < gap) return;
    this.lastSound[name] = now;
    const p = cart.frame.p;
    this.g.sound(name, p[0], p[1], p[2], {volume});
  }

  /* ---------------- boarding ---------------- */

  /**
   * Command. Right-click: hop into a cart on the rail aimed at (a block of cell track), or into a coaster: the car aimed at, its rails (the whole column of a track point, so
   * the rails of an inverted coaster over the cart count), or the station deck and gate (rails/boarding.js). Throw the switch aimed at while sneaking. A block in hand only boards
   * from a car in front of the block aimed at (a block in hand places otherwise: the game says so). A click that boards nothing says why in one line when it is about a coaster.
   * Returns whether it did something.
   *
   * @param {object|null} t - the aimed block target of Interact ({x, y, z, id, t})
   * @param {object|null} held - the held item
   * @param {object} p - the player
   */
  use(t, held, p) {
    if (this.ride) return false;
    const holdsBlock = held?.kind === "block", cell = t && blocks[t.id]?.rail && t.t <= BOARD_REACH ? t : null, aim = this.aimAt(t, held, p);
    if (!holdsBlock && cell && p.sneaking && /^track_(tee|cross)/.test(blocks[cell.id].key)) { this.flipSwitch(cell.x, cell.y, cell.z); return true; }
    if (aim?.kind === "board" && (holdsBlock || !cell || aim.t < cell.t)) return this.board(aim.track, aim.s, p);
    if (!holdsBlock && cell) {
      const point = [p.eye[0] + p.dir[0] * cell.t, p.eye[1] + p.dir[1] * cell.t, p.eye[2] + p.dir[2] * cell.t], at = this.net.boardAt([cell.x, cell.y, cell.z], point);
      return !!at && this.board(at.track, at.s, p);
    }
    const say = clickMessage(aim, this.trainState()); // a miss or a far aim is only reported when no block is in the way (rails/boarding.js)
    if (say) this.g.say(say);
    return false;
  }

  /** Query. What the aim (eye, direction) of the player is on, as rails/boarding.js `aimBoard` says; null with no coaster loaded. */
  aimAt(t, held, p) {
    if (!this.net.splines.size) return null;
    return aimBoard({tracks: this.net.splines.values(), waiting: this.waitingCars(), eye: p.eye, dir: p.dir, block: t, holdsBlock: held?.kind === "block"});
  }

  /** Query. The cars standing in a coaster station, as {track, frame, s} for the aim test. */
  waitingCars() { return this.parked.filter(e => e.waiting).map(e => ({track: e.cart.track, frame: e.cart.frame, s: e.cart.s})); }

  /** Query. Whether a car waits in a station of a loaded coaster ("here"), a loaded coaster has a station and no car in it ("away"), or no coaster station is loaded ("none"). */
  trainState() {
    if (this.parked.some(e => e.waiting)) return "here";
    return [...this.net.splines.values()].some(waitingStation) ? "away" : "none";
  }

  /** Query. The label under the crosshair while the aim is on a coaster that boards ("Right-click to ride"), or "" (shown by the quiet scenes' hint line, vignettes/runtime.js). */
  aimHint() {
    if (this.ride || !this.net.splines.size) return "";
    const g = this.g;
    return promptText(this.aimAt(g.interact.target, g.interact.held, g.player)) ?? "";
  }

  /** Command. Puts a car in every coaster station that has none (the train waits for a rider), and takes away the car of a coaster whose rails have gone. Looks every WAIT_PERIOD; none while riding. */
  scanWaiting(dt) {
    this.waitT -= dt;
    if (this.waitT > 0) return;
    this.waitT = WAIT_PERIOD;
    this.parked = this.parked.filter(e => { const alive = !e.waiting || this.net.splines.get(e.cart.track.id) === e.cart.track; if (!alive) e.mesh.dispose(); return alive; });
    if (this.ride) return;
    for (const track of this.net.splines.values()) {
      const zone = waitingStation(track);
      if (!zone || this.parked.some(e => e.waiting && e.cart.track === track)) continue;
      const cart = new Cart({track, s: zone.stop ?? (zone.from + zone.to) / 2, v: 0});
      cart.holdAt(zone, track); cart.refresh();
      this.parked.push({cart, mesh: new CartMesh(this.g.renderer.scene), waiting: true});
    }
  }

  /** Command. Puts the player into a cart at a distance along a track, facing the way they look. Returns true. */
  board(track, s, p) {
    const at = this.parked.findIndex(e => e.cart.track === track && Math.abs(e.cart.s - s) < PHYS.cartLength / 2), reuse = at >= 0 ? this.parked.splice(at, 1)[0] : null; // an empty cart on the spot is boarded, not doubled
    const cart = reuse?.cart ?? new Cart({track, s, v: 0}), sample = track.sample(s, {p: [0, 0, 0], t: [0, 0, -1], u: [0, 1, 0], k: [0, 0, 0]});
    const along = sample.t[0] * p.dir[0] + sample.t[1] * p.dir[1] + sample.t[2] * p.dir[2], park = track.zoneAt(s, "station"), sign = along < 0 && !park?.park ? -1 : 1, fwd = sample.t.map(c => c * sign);
    cart.rider = true;
    if (park?.park) cart.holdAt(park, track); // a coaster train is dispatched by the station, after its dwell
    if (!track.zones.some(z => z.kind === "station" && z.hard) && !(track.zones.some(z => z.park)) && !reuse) cart.v = sign * BOARD_SPEED;
    const mesh = reuse?.mesh ?? new CartMesh(this.g.renderer.scene);
    this.ride = {cart, mesh, look: {yaw: wrap(p.yaw - yawOf(fwd)), pitch: p.pitch - Math.asin(fwd[1])}, frame: {t: fwd, u: sample.u}, wish: 0, junction: null, held: false};
    cart.refresh(); this.pin(p);
    this.sound("cart_board", cart);
    return true;
  }

  /**
   * Command. Hops out. `thrown` flings the rider along the cart's way (a derailment); otherwise they step out where the cart is, and the cart
   * stays on the rails (cell rails only: a coaster train or a station cart goes away). `hitch` couples the cart to the one it touches.
   */
  dismount(thrown = false, hitch = false) {
    const r = this.ride, p = this.g.player;
    if (!r) return;
    const h = r.cart.heading(), v = Math.abs(r.cart.v) * (thrown ? THROW_SHARE : 0.15);
    p.locked = null;
    p.teleport(r.cart.frame.p[0], r.cart.frame.p[1] + 0.2, r.cart.frame.p[2]);
    p.push(h[0] * v, thrown ? THROW_UP : 2, h[2] * v);
    const cart = r.cart;
    if (!thrown && !cart.track.flags.coaster && !cart.station) {
      cart.rider = false; this.parked.push({cart, mesh: r.mesh});
      const touching = this.parked.filter(e => e.cart !== cart && Math.hypot(...e.cart.frame.p.map((v, k) => v - cart.frame.p[k])) < PHYS.cartLength).sort((a, b) => Math.abs(a.cart.s - cart.s) - Math.abs(b.cart.s - cart.s))[0];
      if (hitch && touching) { couple(cart, touching.cart); this.sound("rail_clunk", cart); }
    } else { uncouple(cart); r.mesh.dispose(); }
    this.ride = null; this.roll = 0; this.jolt = 0; this.rideAudio.stop();
    p.yaw = this.last?.yaw ?? p.yaw; p.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.last?.pitch ?? p.pitch));
  }

  /** Command. Pins the player's body to the cart. */
  pin(p) {
    const f = this.ride.cart.frame, u = this.ride.frame.u;
    p.locked = {x: f.p[0] + u[0] * FEET, y: f.p[1] + u[1] * FEET, z: f.p[2] + u[2] * FEET};
  }

  /* ---------------- switches ---------------- */

  /** Command. Throws the switch rail at a cell: a tee goes to its other state. */
  flipSwitch(x, y, z) {
    const piece = blocks[this.g.world.getBlock(x, y, z)]?.rail;
    if (piece?.kind === "tee") this.setSwitch(x, y, z, 1 - piece.state, true);
  }

  /** Command. Sets the switch rail at a cell to a state (0 straight, 1 the side branch); `say` also tells the player. */
  setSwitch(x, y, z, state, say = false) {
    const piece = blocks[this.g.world.getBlock(x, y, z)]?.rail;
    if (piece?.kind !== "tee" || piece.state === state) return;
    this.g.sim.set(x, y, z, ID[`track_tee_${"nesw"[piece.missing]}${state}`]);
    this.g.sound("rail_switch", x + 0.5, y + 0.5, z + 0.5);
    if (say) this.g.say(state ? "Switch set to the side branch" : "Switch set straight");
  }

  /**
   * Command. Switches beside the light engine: a switch rail with a part of the light engine (a lens, a mirror, a lamp, a sensor) next to
   * it turns to its side branch while a beam reaches that part, and back to straight when the beam goes. Only a change throws it, so a
   * hand on the switch still wins until the beam changes again. Looks every `POWER_PERIOD` around the player, and only when the world has light parts.
   */
  scanPower(dt) {
    const net = this.g.light?.net;
    if (!net?.parts.size) return;
    this.powerT -= dt;
    if (this.powerT > 0) return;
    this.powerT = POWER_PERIOD;
    const b = this.g.player.body, [x0, y0, z0] = [Math.floor(b.x), Math.floor(b.y), Math.floor(b.z)], world = this.g.world;
    for (let y = y0 - POWER_BOX; y <= y0 + POWER_BOX; y++) for (let z = z0 - POWER_BOX; z <= z0 + POWER_BOX; z++) for (let x = x0 - POWER_BOX; x <= x0 + POWER_BOX; x++) {
      if (blocks[world.getBlock(x, y, z)]?.rail?.kind !== "tee") continue;
      const key = `${x},${y},${z}`, lit = NEXT_TO.some(([dx, dy, dz]) => { const part = net.partAt(x + dx, y + dy, z + dz); return !!part && net.power(part) > 0; });
      const before = this.powered.get(key);
      this.powered.set(key, lit);
      if (before !== undefined && before !== lit) this.setSwitch(x, y, z, lit ? 1 : 0);
    }
  }

  /** Command. A detector rail was passed: throws the nearest switch within `SWITCH_REACH` cells (the ones next to a junction). */
  detect(cell) {
    let best = null;
    for (let dz = -SWITCH_REACH; dz <= SWITCH_REACH; dz++) for (let dx = -SWITCH_REACH; dx <= SWITCH_REACH; dx++) for (let dy = -1; dy <= 1; dy++) {
      const piece = this.net.pieceAt(cell[0] + dx, cell[1] + dy, cell[2] + dz)?.piece, d = Math.hypot(dx, dy, dz);
      if (piece?.kind === "tee" && (!best || d < best.d)) best = {d, at: [cell[0] + dx, cell[1] + dy, cell[2] + dz]};
    }
    if (best) this.flipSwitch(...best.at);
  }

  /* ---------------- placing ---------------- */

  /**
   * Command. A rail block is being placed at a cell: chooses its shape from its neighbours (slopes, curves, tees) and bends the neighbours that join it.
   *
   * @param {number} x @param {number} y @param {number} z - the cell
   * @param {number} id - block id of the rail item being placed
   * @param {number} facing - the player's facing (0 north, 1 east, 2 south, 3 west)
   * @returns {number} the block id to place
   */
  autoconnect(x, y, z, id, facing) {
    const plan = planPlace(this.net, x, y, z, blocks[id].rail.key, facing);
    for (const e of plan.edits) this.g.sim.set(e.x, e.y, e.z, ID[e.key]);
    return ID[plan.key];
  }

  /* ---------------- per frame ---------------- */

  /**
   * Command. Advances the player's ride one frame.
   *
   * @param {number} dt
   * @param {{yaw: number, pitch: number}} look - mouse look of this frame (added to the rider's view relative to the cart)
   * @param {object} input
   */
  update(dt, look, input) {
    const r = this.ride, p = this.g.player;
    this.scanPower(dt);
    this.scanWaiting(dt);
    this.rollParked(dt);
    if (!r) { if (this.streaming) { stopStreaming(this.g.world); this.streaming = false; } this.meet(); return; }
    this.streaming = true;
    const cart = r.cart;
    r.look.yaw = wrap(r.look.yaw + look.yaw); r.look.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, r.look.pitch + look.pitch));
    if (input.wasPressed("sneak") || input.wasPressed("jump") || p.dead) { this.dismount(false, input.wasPressed("sneak")); return; }
    const carried = cageStep(this, r, input, dt); // a cart in a mine cage is carried by the cab while it moves
    if (!carried && !this.net.valid(cart.track)) cart.derail("track broken");
    const side = (input.isDown("right") ? 1 : 0) - (input.isDown("left") ? 1 : 0), turned = Math.abs(r.look.yaw) > WISH_YAW && Math.abs(r.look.yaw) < Math.PI - WISH_YAW ? -Math.sign(r.look.yaw) : 0;
    r.wish = side || turned;
    const f = cart.frame, forwardKey = input.isDown("forward") ? 1 : 0;
    const facing = lookAlong(r.look.yaw, r.frame.t, f.t); // which end of the track the view looks toward (turning round turns the push round)
    if (!cart.station) r.left = true; // the cart has left the station the rider boarded in: a stop from now on is in the middle of the ride (streamAhead `boarding`)
    const slow = !!this.g.settings.slowRides, cap = carried ? undefined : streamAhead(this.g.world, cart, this.net, r.wish, slow, !r.left);
    let extra = this.g.rideExtra ?? 0; this.g.rideExtra = 0; // real time a long frame left over (game.js runFrame): the cart takes it in this first step, so the ride keeps pace with the clock
    if (extra > 0) extra = limitCatchUp(extra, dt, railAhead(cart, this.net, r.wish, FASTEST * (dt + extra) + RAIL_MARGIN), FASTEST); // not past the rails that are loaded (the cart would hit the end and derail)
    const waiting = cap === 0 && !!cart.station, status = waiting ? this.g.world.corridorLast : null, percent = status ? Math.floor(100 * status.fraction / PREPARE_PERCENT_STEP) * PREPARE_PERCENT_STEP : 0;
    if (waiting && (!r.preparing || percent !== r.percent)) this.g.say(status ? (status.fraction >= 1 ? "Preparing the ride: drawing the land just ahead (the train leaves when it shows)" : `Preparing the ride: ${percent}% of the land loaded`) : "Preparing the ride: loading the land ahead"); // said when the wait starts and as it passes each step
    r.preparing = waiting; r.percent = percent;
    const events = carried ? [] : cart.step(dt + extra, this.net, {wish: r.wish, go: forwardKey > 0 && !cart.station?.zone.cage, push: forwardKey * facing, cap, brake: input.isDown("back") && !cart.station?.zone.cage}); // W and S work the cage's cab while the cart is held in it
    for (const e of events) this.onEvent(e, cart);
    this.rideAudio.rider(dt, cart, events, (name, c, volume) => this.sound(name, c, volume));
    this.meet();
    if (cart.derailed) { this.dismount(true); return; }
    this.follow(r, dt);
    this.pin(p);
    r.junction = this.junction(r);
    const e = eulerYXZ(viewBasis(r.frame.t, r.frame.u, r.look.yaw, r.look.pitch)), u = r.frame.u;
    this.jolt *= Math.exp(-JOLT_DECAY * dt);
    p.yaw = e.yaw; p.pitch = e.pitch - this.jolt; this.roll = e.roll; this.last = e;
    r.eye = [cart.frame.p[0] + u[0] * EYE_HEIGHT, cart.frame.p[1] + u[1] * EYE_HEIGHT, cart.frame.p[2] + u[2] * EYE_HEIGHT];
  }

  /** Command. Rolls the empty carts one frame (sounds as for any cart); one that leaves the rails or whose track broke goes away. */
  rollParked(dt) {
    if (!this.parked.length) return;
    this.parked = this.parked.filter(e => {
      const c = e.cart;
      if (!this.net.valid(c.track)) c.derail("track broken");
      else for (const ev of c.step(dt, this.net, {})) this.onEvent(ev, c);
      if (c.derailed) { uncouple(c); e.mesh.dispose(); }
      return !c.derailed;
    });
  }

  /** Command. Lets every cart meet the others: a clunk for each impact, and a jolt of the rider's view when the rider's cart is hit. */
  meet() {
    const carts = this.parked.map(e => e.cart);
    if (this.ride) carts.push(this.ride.cart);
    if (carts.length < 2) return;
    for (const ev of stepTraffic(carts)) {
      this.sound("rail_clunk", ev.a, Math.min(1, ev.speed / CLUNK_FULL), CLUNK_GAP);
      if (this.ride && (ev.a === this.ride.cart || ev.b === this.ride.cart)) this.jolt = Math.max(this.jolt, ev.speed * JOLT_PER_SPEED);
    }
  }

  /** Command. Turns the smoothed view frame toward the cart's heading. A real reversal (a bump) keeps the world view by turning the rider's look half a turn. */
  follow(r, dt) {
    const cart = r.cart, h = cart.heading(), moving = Math.abs(cart.v) > SILENT_SPEED * 0.3;
    const dot = r.frame.t[0] * h[0] + r.frame.t[1] * h[1] + r.frame.t[2] * h[2];
    if (moving && dot < -0.5) { r.look.yaw = wrap(r.look.yaw + Math.PI); r.frame = {t: h, u: cart.frame.u}; return; }
    r.frame = blendFrame(r.frame, {t: moving ? h : r.frame.t, u: cart.frame.u}, Math.min(1, dt * FRAME_RATE));
  }

  /** Query. The junction ahead for the HUD: {options: [-1, 0, 1 available], pick, distance} or null. */
  junction(r) {
    const cart = r.cart, tr = cart.track;
    if (!tr.flags.cell) return null;
    const end = cart.v < 0 ? 0 : 1, left = end === 1 ? tr.length - cart.s : cart.s;
    if (left > JUNCTION_SHOW) return null;
    const j = this.net.junctionAhead(tr, end, r.wish);
    if (!j) return null;
    const heading = opposite(j.entry), rel = p => ((p - heading) % 4 + 4) % 4, kind = p => (rel(p) === 3 ? -1 : rel(p) === 1 ? 1 : 0);
    return {options: j.options.map(kind), pick: kind(j.exit), distance: left};
  }

  /** Command. Sounds and switches for the events of a step. */
  onEvent(e, cart) {
    const speed = Math.abs(cart.v);
    switch (e.type) {
      case "enter": if (speed > SILENT_SPEED && !cart.track.flags.coaster) this.sound("rail_clack", cart, Math.min(1, speed / 12), 0.08); break;
      case "boost": this.sound("rail_boost", cart); break;
      case "bump": this.sound("rail_bump", cart); break;
      case "derail": this.sound("rail_derail", cart); break;
      case "scrub": this.sound("rail_screech", cart, Math.min(1, speed / 20), SCREECH_GAP); break;
      case "chain": this.sound("rail_chain", cart, 1, CHAIN_GAP); break;
      case "detect": this.detect(e.track.flags.cell); this.g.signals?.onRailDetect(e.track.flags.cell); break;
    }
  }

  /** Command. Moves the cart mesh and shades it by the light. Call once per frame. */
  draw() {
    const day = skyState(this.g.timeOfDay).day;
    for (const {cart, mesh} of [...this.parked, ...(this.ride ? [this.ride] : [])]) {
      const f = cart.frame, l = this.g.world.getLight(Math.floor(f.p[0]), Math.floor(f.p[1] + 1), Math.floor(f.p[2]));
      mesh.place({p: f.p, t: cart.heading(), u: f.u}, 1, Math.max(l.sky / 15 * (0.3 + 0.7 * day), l.block / 15), cart.track.flags.hang);
    }
  }

  /** Query. The frame of the cart the player rides, as the other players draw it: [tx, ty, tz, ux, uy, uz] (the way it runs, and up), or null when not riding. */
  cartFrame() {
    const r = this.ride;
    return r ? [...r.cart.heading(), ...r.cart.frame.u] : null;
  }

  /** Query. The camera of a ride: {position, roll} or null. */
  view() { return this.ride?.eye ? {position: this.ride.eye, roll: this.roll} : null; }

  /** Query. HUD data of the ride, or null. */
  hud() {
    const r = this.ride;
    return r ? {speed: Math.abs(r.cart.v), g: r.cart.gForce.vertical, lateral: r.cart.gForce.lateral, junction: r.junction, wish: r.wish, held: !!r.cart.station, end: !!r.cart.station && !r.cart.station.zone.park, coaster: !!r.cart.track.flags.coaster} : null; // end: held in a station no train waits in (a coaster's last)
  }

  /** Command. Ends the ride and removes meshes (the world is closing). */
  dispose() {
    if (this.ride) { this.g.player.locked = null; this.ride.mesh.dispose(); this.ride = null; }
    this.rideAudio.stop();
    for (const e of this.parked) e.mesh.dispose();
    this.parked = [];
  }
}
