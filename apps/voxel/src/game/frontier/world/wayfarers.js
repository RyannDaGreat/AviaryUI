/**
 * Wayfarers of the Frontier: every journey the sim has under way (snapshot.travellers: trading caravans, escorts, families going to the
 * fireworks) is drawn as a real party walking its road, plus households that moved (the sim moves them at once; here they travel by cart
 * for the days the road takes). A party's place is a function of the clock (travel.js), so a jump of years puts it where the sim has it
 * and nobody is spawned after the fact. They leave from the stall or store, cross the gate, walk the road in strides with stops, camp at
 * night with a fire, and arrive at the destination's store to unload. The sim does not simulate the walk itself; the stops are the world's.
 *
 * Glossary: journey = one party's trip as the sim states it (travel.js legs); registry = the journeys the world knows; hidden = people the
 * towns' own residents must not draw because the party shows them (an escort the sim keeps at home, a household that already lives in the
 * destination town in the sim).
 */
import * as THREE from "three";
import {boxGroup} from "../../occupations/gear.js";
import {GROUND_Y, ROAD_STOP, squareSpots} from "./paint.js";
import {workerAppearance} from "./life.js";
import {classOf} from "./ages.js";

/** Age drawn for a traveller whose age the sim did not give (a grown-up). */
const ADULT_AGE = 30;
import {findPath, nearestOpen} from "./pathfind.js";
import {FOOT_SPEED, CART_SPEED, DAY_SECONDS, progressAt, pointAt, polyLength, roadLine, stopText, hash3, clockOf, CAMP} from "./travel.js";
import {heldDistance} from "./scenes/raid.js";

/** Draw distance of a party in blocks: the game's view distance in columns times a column's width; parties hide a tenth further out (no flicker at the edge). */
const COLUMN = 16, HIDE_FACTOR = 1.1;
/** Brightness of the unlit gear boxes (0..1) by day and by night: they must not glow in the dark. */
const GEAR_DAY = 1.0, GEAR_NIGHT = 0.35;
/** Colour of a good's cargo (hex), and of a household's belongings. */
const CARGO_COLOR = {grain: "#d8b84a", fish: "#6a9ec0", bread: "#c88a4a", wood: "#8a5a2a", plank: "#c8a060", stone: "#8a8e96", ore: "#b0705a", tools: "#7a7e88", paper: "#e8e4d0", fireworks: "#c84a4a", belongings: "#9a6a4a"};
/** Units of a good that fill one crate on a cart, and units at which a back sack is full. A cart holds the sim's load (CARRY_CART = 120): six crates. */
const UNITS_PER_CRATE = 20, FULL_SACK_UNITS = 20;
/** Sack size (blocks) when nearly empty and when full: width, height, depth. */
const SACK_MIN = [0.3, 0.3, 0.2], SACK_MAX = [0.55, 0.55, 0.3];
/** Blocks the cart trails behind its puller, and the blocks a party member walks to the side of and behind the leader. */
const CART_BEHIND = 1.9, SIDE = 0.9, FOLLOW = 0.7;
/** Parties that leave together (the sim sends several at once) are spread so they do not stand in one another: each keeps its own lane (blocks to the side, within the road's three) and its own distance behind the sim's place. */
const LANE_JITTER = 1.0, ALONG_JITTER = 3;
/** Seconds a party stands at the destination's store unloading before it goes into town (the cargo is gone from the cart halfway through). */
const UNLOAD_SECONDS = 25;
/** The camp fire: the box colours and the flicker (scale change per second). */
const FIRE_BOXES = [{size: [0.5, 0.1, 0.5], at: [0, 0.05, 0], hex: "#4a3a2a"}, {size: [0.28, 0.4, 0.28], at: [0, 0.3, 0], hex: "#f08a2a"}, {size: [0.16, 0.3, 0.16], at: [0, 0.5, 0], hex: "#f8d84a"}];
const FLICKER_HZ = 7, FLICKER_DEPTH = 0.12;
/** The acts (scenes/acts.js SCENE_POSES) of a party held up by bandits: hands up, and an escort on guard. */
const HELD_ACT = "alarmed", ESCORT_ACT = "guard";

/**
 * Pure function. The boxes of a back sack for `qty` units of a good (a box in the good's colour with a darker lid).
 * @param {string} good @param {number} qty
 * @returns {Array<{size: number[], at: number[], hex: string}>}
 * @example sackBoxes("grain", 20)[0].size // [0.55, 0.55, 0.3]
 * @example sackBoxes("grain", 0)[0].size // [0.3, 0.3, 0.2]
 */
export function sackBoxes(good, qty) {
  const f = Math.min(1, qty / FULL_SACK_UNITS), size = SACK_MIN.map((lo, i) => lo + (SACK_MAX[i] - lo) * f), color = CARGO_COLOR[good];
  const lid = new THREE.Color(color).multiplyScalar(0.7).getStyle();
  return [{size, at: [0, 0, size[2] / 2], hex: color}, {size: [size[0], 0.06, size[2]], at: [0, size[1] / 2, size[2] / 2], hex: lid}];
}

/**
 * Pure function. The boxes of a handcart in its own frame (x across, y up, z back; the puller stands at z = 0 facing -z): bed, side boards, two wheels, two shafts, and
 * the cargo as crates (a good, or the belongings of a household) in a 2 x 3 grid, one more crate for every UNITS_PER_CRATE units.
 * @param {string|null} good - cargo key or null for an empty cart @param {number} qty - units
 * @returns {Array<{size: number[], at: number[], hex: string}>}
 * @example cartBoxes("grain", 60).filter(b => b.hex === "#d8b84a").length // 3
 * @example cartBoxes(null, 0).length // 8 (bed, two side boards, two wheels, two shafts, a tail board)
 */
export function cartBoxes(good, qty) {
  const wood = "#b08850", dark = "#6a5236", boxes = [
    {size: [1.0, 0.1, 1.3], at: [0, 0.5, CART_BEHIND], hex: wood},
    {size: [0.08, 0.3, 1.3], at: [-0.5, 0.7, CART_BEHIND], hex: wood}, {size: [0.08, 0.3, 1.3], at: [0.5, 0.7, CART_BEHIND], hex: wood},
    {size: [0.1, 0.9, 0.9], at: [-0.62, 0.45, CART_BEHIND + 0.1], hex: dark}, {size: [0.1, 0.9, 0.9], at: [0.62, 0.45, CART_BEHIND + 0.1], hex: dark},
    {size: [0.06, 0.06, 1.2], at: [-0.35, 0.55, CART_BEHIND - 1.15], hex: wood}, {size: [0.06, 0.06, 1.2], at: [0.35, 0.55, CART_BEHIND - 1.15], hex: wood},
    {size: [1.0, 0.3, 0.08], at: [0, 0.7, CART_BEHIND + 0.65], hex: wood},
  ];
  if (!good || qty <= 0) return boxes;
  const crates = Math.min(6, Math.ceil(qty / UNITS_PER_CRATE)), lid = new THREE.Color(CARGO_COLOR[good]).multiplyScalar(0.8).getStyle();
  for (let i = 0; i < crates; i++) {
    const col = i % 2, row = Math.floor(i / 2), at = [(col - 0.5) * 0.45, 0.8, CART_BEHIND - 0.4 + row * 0.42];
    boxes.push({size: [0.4, 0.3, 0.38], at, hex: CARGO_COLOR[good], cargo: true}, {size: [0.4, 0.05, 0.38], at: [at[0], 0.97, at[2]], hex: lid, cargo: true});
  }
  return boxes;
}

/**
 * Pure function. In plain words what a party is doing now.
 * @param {{moving: boolean, night: boolean, stop: number|null, arrived: number|null}} p - progressAt result @param {string} to - destination town name @param {number} key @param {boolean} cart
 * @returns {string}
 * @example doingText({moving: true, night: false, stop: null, arrived: null}, "Dunfell", 1, false) // "is walking to Dunfell"
 * @example doingText({moving: false, night: true, stop: null, arrived: null}, "Dunfell", 1, false) // "sits by the camp fire"
 * @example doingText({moving: false, night: false, stop: null, arrived: 3}, "Dunfell", 1, false) // "unloads at the store of Dunfell"
 * @example doingText({moving: false, night: false, stop: null, arrived: 3, robbed: true}, "Dunfell", 1, false) // "tells Dunfell that bandits robbed them on the road"
 * @example doingText({moving: false, held: true, arrived: null}, "Dunfell", 1, false) // "is held up by bandits"
 */
export function doingText(p, to, key, cart) {
  if (p.held) return "is held up by bandits";
  if (p.arrived !== null) return p.robbed ? "tells " + to + " that bandits robbed them on the road" : "unloads at the store of " + to;
  if (p.moving) return "is walking to " + to;
  return p.night ? CAMP : stopText(p.stop, key, cart);
}

/**
 * Pure function. Brightness of unlit gear at a time of day (the game's day: 0 sunrise, 0.25 noon, 0.5 sunset, then night).
 * @param {number} tod - time of day 0..1 @returns {number} GEAR_NIGHT..GEAR_DAY
 * @example gearLight(0.25) // 1
 * @example gearLight(0.75) // 0.35
 */
export const gearLight = tod => GEAR_NIGHT + (GEAR_DAY - GEAR_NIGHT) * Math.max(0, Math.sin(2 * Math.PI * tod));

export class Wayfarers {
  /** @param {object} rt - the FrontierRuntime (g, plan, ground, state, clock, avatars) */
  constructor(rt) { this.rt = rt; this.g = rt.g; this.trips = new Map(); this.day0 = null; this.lastEvent = -1; this.paths = new Map(); this.pathVersion = -1; this.reported = new Set(); this.done = new Set(); this.raids = new Map(); }

  /**
   * Command. Takes a new state: registers every journey the snapshot lists that the world does not know yet (those already under way too, at their place by the clock), and the households that moved.
   * @param {{snap: object, people: object, events: object[]}} s
   */
  take(s) {
    const snap = s.snap;
    this.day0 ??= snap.day;
    for (const j of snap.travellers ?? []) if (!this.trips.has(j.id) && !this.done.has(j.id)) this.register(j, snap); // a journey that ended on the clock may still be listed until the sim's next state
    for (const e of s.events) {
      if (e.index <= this.lastEvent) continue;
      this.lastEvent = Math.max(this.lastEvent, e.index);
      if (e.kind === "moved") this.registerMove(e, s);
      if (e.kind === "raid" && e.data?.caravan !== undefined) this.raids.set("c" + e.data.caravan, e); // travellers.js names a trade journey "c" + the caravan id; // the raid on a caravan: scenes/raids.js acts it where the party passes the camp
    }
  }

  /** Command. Adds a sim journey. The cart is the sim's own rule: a finished road carries a cart load, a trail a back load. */
  register(j, snap) {
    const edge = snap.edges[j.legs[0].edge], cart = j.kind === "trade" && edge.progress >= 1;
    this.trips.set(j.id, {...j, cart, key: Math.floor(hash3(j.people[0].id, j.legs[0].start, 1) * 1e9), mobs: [], hide: j.people.filter(p => p.role === "escort").map(p => p.id), moved: false});
  }

  /** Command. Adds a household move as a cart of belongings over the days the road takes (the sim has no travel time for moves). */
  registerMove(e, s) {
    const from = e.data?.from, edge = s.snap.edges.find(x => (x.a === from && x.b === e.town) || (x.b === from && x.a === e.town));
    if (!edge) { console.error("frontier wayfarers: a move from town", from, "to", e.town, "has no road between"); return; }
    if (e.day + edge.days <= this.day0) return; // finished before the world opened
    const who = s.people[e.town]?.filter(p => e.actors.includes(p.id)) ?? [];
    if (!who.length) { console.error("frontier wayfarers: the movers of event", e.index, "are not in town", e.town); return; }
    this.trips.set("m" + e.index, {id: "m" + e.index, kind: "move", cart: true, key: e.index, mobs: [], moved: true, good: "belongings", qty: 6 * 20, home: from, why: e.text, price: 0, fee: 0, robbed: false,
      people: who.map((p, i) => ({id: p.id, name: p.name, job: p.job, age: p.age, role: i === 0 ? "head of the household" : "household"})), hide: who.map(p => p.id),
      legs: [{from, to: e.town, edge: edge.id, start: e.day, end: e.day + edge.days}]});
  }

  /** Query. Whether a resident must not be drawn by the town because a party shows them (a move or an escort in progress). @param {number} id */
  hides(id) {
    const now = this.rt.clock;
    for (const t of this.trips.values()) if (t.hide.includes(id) && now < clockOf(t.legs.at(-1).end, this.day0)) return true;
    return false;
  }

  /** Query. The leg a journey is walking at a clock (days since the world opened) with the days since it began, or null. */
  legAt(trip, clock) {
    for (const [i, leg] of trip.legs.entries()) { const t = clock - clockOf(leg.start, this.day0); if (t >= 0 && t < leg.end - leg.start) return {leg, i, t}; }
    return null;
  }

  /** Query. A leg's walking path from the store of the first town to the store of the last: lane out, road, lane in. Made once per plan version. */
  pathOf(trip, i) {
    const rt = this.rt, key = trip.id + ":" + i;
    if (this.pathVersion !== rt.avatars.version) { this.paths.clear(); this.pathVersion = rt.avatars.version; }
    if (this.paths.has(key)) return this.paths.get(key);
    const leg = trip.legs[i], towns = rt.plan.towns, A = towns.find(t => t.id === leg.from), B = towns.find(t => t.id === leg.to);
    const road = rt.plan.roads.find(r => (r.a === leg.from && r.b === leg.to) || (r.a === leg.to && r.b === leg.from));
    if (!A || !B || !road) { this.fail(key, `no town or road for leg ${leg.from} to ${leg.to}`); return null; }
    const spot = (town, good) => { const open = rt.avatars.openOf(town), p = good && squareSpots(town, rt.goods).piles.find(q => q.good === good); return {open, at: nearestOpen(open, p ? [p.at[0] + 0.5, p.at[1] + 0.5] : [town.cx + 0.5, town.cz + 0.5], 6)}; };
    const good = trip.good && trip.good !== "belongings" ? trip.good : null, a = spot(A, good), b = spot(B, good), line = roadLine(road, leg.from, towns, ROAD_STOP);
    const out = findPath(a.open, a.at, line[0]), inn = findPath(b.open, line.at(-1), b.at);
    if (!out || !inn) { this.fail(key, `no walkable lane between the store and the gate of ${out ? B.name : A.name}`); return null; }
    const pts = [a.at, ...out, ...line.slice(1), ...inn];
    const path = {pts, len: polyLength(pts)};
    this.paths.set(key, path);
    return path;
  }

  /** Command. Reports a journey that cannot be drawn, once. */
  fail(key, text) { if (!this.reported.has(key)) { this.reported.add(key); console.error("frontier wayfarers:", key, text); } }

  /** Command. Gives a party its creatures (and cart and fire) at a place. */
  show(trip, at) {
    const mobs = this.g.mobs;
    trip.people.forEach((p, i) => {
      const cls = classOf(p.age ?? ADULT_AGE), ages = [cls.look];
      const m = mobs.spawn("gnome", at.x, GROUND_Y + 1, at.z, {home: [at.x, at.z], spawnKey: `frontier:trip:${trip.id}:${p.id}`, ages, appearance: workerAppearance(p.job, String(p.id), ages)});
      m.puppet = true; m.job = null; m.health = 1e9; m.gnomeName = p.name; m.frontierTrip = {id: trip.id, who: i};
      if (cls.scale !== 1) m.model.group.scale.setScalar(cls.scale); // as the town's own avatars (life.js show)
      trip.mobs.push(m);
      const model = m.model, material = model.gear ??= new THREE.MeshBasicMaterial({vertexColors: true});
            if (i === 0 && trip.cart) {
        const boxes = cartBoxes(trip.good, trip.qty);
        model.parts.root.add(boxGroup(boxes.filter(b => !b.cargo), material));
        m.cargo = boxGroup(boxes.filter(b => b.cargo), material); model.parts.root.add(m.cargo);
      } else if (i === 0 && trip.good && trip.qty > 0) { m.cargo = boxGroup(sackBoxes(trip.good, trip.qty), material); model.parts.body.add(m.cargo); }
      if (i === 0) { const fire = new THREE.MeshBasicMaterial({vertexColors: true}); m.fire = boxGroup(FIRE_BOXES, fire); m.fire.position.set(SIDE * 2.2, 0, 0.8); m.fire.visible = false; model.parts.root.add(m.fire); }
    });
  }

  /** Command. Takes a party's creatures out of the world. */
  drop(trip) { for (const m of trip.mobs) this.g.mobs.remove(m); trip.mobs = []; }

  /** Command. Removes every creature (leaving the world). */
  clear() { for (const t of this.trips.values()) this.drop(t); this.trips.clear(); this.done.clear(); }

  /**
   * Query. Where a journey's leader is at a clock and what the party is doing, or null when no leg is under way (or its path cannot be made, which is reported).
   * @param {object} trip @param {number} clock - days since the world opened
   * @returns {{x: number, z: number, dx: number, dz: number, prog: object, leg: object, path: object, days: number, cart: boolean}|null}
   */
  where(trip, clock) {
    const now = this.legAt(trip, clock), path = now && this.pathOf(trip, now.i);
    if (!path) return null;
    const days = now.leg.end - now.leg.start, walked = progressAt(path.len, days, now.t, trip.cart ? CART_SPEED : FOOT_SPEED, trip.key), prog = this.heldBy(trip, walked, clock);
    return {...this.spotAt(trip, path, prog.s, prog.arrived), prog, leg: now.leg, path, days, cart: trip.cart};
  }

  /** Query. The leader's spot at a distance along a leg's path: the point (and unit heading) of the path, a little behind the sim's place while the party is on the road, and the lane they keep. @param {object} trip @param {object} path @param {number} s @param {number|null} arrived */
  spotAt(trip, path, s, arrived) {
    const behind = hash3(trip.key, 11, 0) * ALONG_JITTER * (arrived === null && s < path.len ? 1 : 0), lane = (hash3(trip.key, 12, 0) - 0.5) * 2 * LANE_JITTER;
    return {...pointAt(path.pts, Math.max(0, s - behind)), lane};
  }

  /**
   * Query. A robbed party's progress at a clock: the walk as the sim has it, except that the party is held at the ambush point while the bandits take their crates (scenes/raids.js holdOf) and walks on after
   * at its own pace until it meets the sim's walk again. Any other party's walk is returned as it is.
   * @param {object} trip @param {object} walked - progressAt result @param {number} clock
   * @returns {object} progressAt's fields (s, moving, stop, night, done, arrived) and `held`
   */
  heldBy(trip, walked, clock) {
    const h = this.rt.raids.holdOf(trip);
    if (!h) return walked;
    const d = heldDistance({s: h.s, tc: h.tc, hold: h.holdDays, speed: (trip.cart ? CART_SPEED : FOOT_SPEED) * DAY_SECONDS}, walked.s, clock);
    if (d.held) return {...walked, s: d.s, moving: false, stop: null, night: false, arrived: null, held: true};
    return d.catching ? {...walked, s: d.s, moving: true, stop: null, night: false, arrived: null, done: false} : walked;
  }

  /** Command. One game step: puts every party where the clock says, and shows the ones within draw distance. @param {number} dt real seconds */
  update(dt) {
    const rt = this.rt, clock = rt.clock, p = this.g.player.body, show = this.g.world.viewDistance * COLUMN, step = rt.animStep(dt), light = gearLight(rt.timeOfDay());
    for (const [id, trip] of this.trips) {
      if (!this.day0 || clock >= clockOf(trip.legs.at(-1).end, this.day0)) { this.drop(trip); this.trips.delete(id); this.done.add(id); continue; }
      const at = this.where(trip, clock);
      if (!at || at.prog.arrived > UNLOAD_SECONDS) { this.drop(trip); continue; } // not on a leg, or in town by now
      const d = Math.hypot(p.x - at.x, p.z - at.z);
      if (trip.mobs.length && d > show * HIDE_FACTOR) this.drop(trip);
      else if (!trip.mobs.length && d < show) this.show(trip, at);
      if (!trip.mobs.length) continue;
      const to = rt.plan.towns.find(t => t.id === at.leg.to)?.name ?? "town", doing = doingText({...at.prog, robbed: trip.robbed}, to, trip.key, trip.cart);
      trip.now = {leg: at.leg, prog: at.prog, doing, to, arrives: clockOf(at.leg.end, this.day0) - clock};
      trip.mobs.forEach((m, i) => this.place(m, trip, at.path, at.prog, at, i, doing, step, light));
    }
  }

  /** Command. Puts one member of a party at its spot beside and behind the leader, and animates it. */
  place(m, trip, path, prog, lead, i, doing, step, light) {
    const rt = this.rt, back = i === 0 ? 0 : FOLLOW * i, at = i === 0 ? lead : pointAt(path.pts, Math.max(0, prog.s - back)), side = lead.lane + (i === 0 ? 0 : (i % 2 ? 1 : -1) * SIDE * Math.ceil(i / 2) * (trip.cart ? 1.2 : 1));
    const x = at.x - at.dz * side, z = at.z + at.dx * side, cx = Math.floor(x), cz = Math.floor(z);
    m.body.x = x; m.body.z = z; m.body.y = (rt.ground.waterAt(cx, cz) ? GROUND_Y : rt.ground.heightAt(cx, cz)) + 1;
    m.yaw = Math.atan2(-lead.dx, -lead.dz); m.state = prog.moving ? "wander" : "idle"; m.doing = doing;
    m.body.vx = m.body.vy = m.body.vz = 0;
    m.model.gear.color.setScalar(light);
    if (m.cargo) m.cargo.visible = prog.arrived === null || prog.arrived < UNLOAD_SECONDS / 2;
    if (m.fire) { m.fire.visible = prog.night; m.fire.scale.y = 1 + FLICKER_DEPTH * Math.sin(performance.now() / 1000 * FLICKER_HZ * 2 * Math.PI); }
    this.g.mobs.animate(m, step);
    if (i === 0) this.showLoad(m, trip);
    this.poseHeld(m, trip, i, prog);
  }

  /** Command. Shows the load of a robbed party's leader without the crates the bandits have taken by now (nothing changes for a party that was not robbed). @param {object} m - the leader's creature @param {object} trip */
  showLoad(m, trip) {
    const left = this.rt.raids.cratesLeft(trip, this.rt.clock);
    if (left === null || left === m.cratesLeft || !m.cargo) return;
    m.cratesLeft = left;
    const qty = left * UNITS_PER_CRATE, parent = m.cargo.parent, boxes = trip.cart ? cartBoxes(trip.good, qty).filter(b => b.cargo) : left ? sackBoxes(trip.good, qty) : [];
    parent.remove(m.cargo); m.cargo = boxGroup(boxes, m.model.gear); parent.add(m.cargo);
  }

  /** Command. A party held up by bandits stands with its hands up (an escort stands guard with the spear, but is not shown fighting: the sim does not record a fight); when it is let go the pose is taken off. @param {object} m @param {object} trip @param {number} i @param {object} prog */
  poseHeld(m, trip, i, prog) {
    const acts = this.rt.avatars.acts;
    if (!prog.held) { if (m.posedAct === HELD_ACT || m.posedAct === ESCORT_ACT) acts.unpose(m); return; }
    const seconds = (this.rt.clock - this.rt.raids.holdOf(trip).tc) * this.g.ages.daySeconds;
    acts.pose(m, trip.people[i].role === "escort" ? ESCORT_ACT : HELD_ACT, seconds);
  }

  /**
   * Query. The click card of a traveller's creature: who they are, from where to where, carrying what, why, what they are doing and when they arrive; null when the creature is not a traveller.
   * @param {object} mob @returns {{title: string, lines: string[]}|null}
   */
  cardOf(mob) {
    const trip = mob.frontierTrip && this.trips.get(mob.frontierTrip.id);
    if (!trip?.now) return null;
    const towns = this.rt.plan.towns, name = id => towns.find(t => t.id === id)?.name ?? "a town", leg = trip.now.leg, me = trip.people[mob.frontierTrip.who];
    const carrying = trip.good && trip.qty > 0 ? `${Math.round(trip.qty)} ${trip.good}` : trip.kind === "visit" ? "nothing but their holiday clothes" : "nothing";
    const lines = [`${me.name}, ${me.role === "trader" ? "trader" : me.role}: from ${name(leg.from)} to ${name(leg.to)}`, `Carrying ${carrying}.`, `Why: ${trip.why}.`, `Now: ${trip.now.doing}. Arrives in ${trip.now.arrives.toFixed(1)} days.`];
    if (trip.people.length > 1) lines.push("With: " + trip.people.filter(p => p !== me).map(p => `${p.name} (${p.role})`).join(", ") + ".");
    if (trip.fee) lines.push(`The escort was paid ${trip.fee} coin.`);
    if (trip.robbed) lines.push("Bandits robbed this trader on the road.");
    return {title: me.name, lines};
  }
}
