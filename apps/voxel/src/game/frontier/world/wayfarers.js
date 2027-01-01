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

/** Age drawn for a traveller whose age the sim did not give (a grown-up). Not the sim's ADULT_AGE (18): a look pick only, invented, not approved by the owner. */
const UNGIVEN_TRAVELLER_AGE = 30;
import {findPath, nearestOpen, gateOpen} from "./pathfind.js";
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
/** Crates in one layer of the cart bed (2 x 3), a crate's height and its lid's (blocks). Invented, not approved by owner. */
const CRATES_PER_LAYER = 6, CRATE_HEIGHT = 0.3, CRATE_LID = 0.05;
/** What a household's things look like on the cart: a tool crate and a coin chest (colours). Invented, not approved by owner. */
const TOOLS_HEX = "#7a7e88", COIN_HEX = "#e0b030";
/** Parties that leave together (the sim sends several at once) are spread so they do not stand in one another: each keeps its own lane (blocks to the side, within the road's three) and its own distance behind the sim's place. */
const LANE_JITTER = 1.0, ALONG_JITTER = 3;
/** Seconds a party stands at the destination's store unloading before it goes into town (the cargo is gone from the cart halfway through). */
const UNLOAD_SECONDS = 25;
/** A moving household unloading: seconds between one crate leaving the cart and the next, seconds a member carries a crate before it is set down inside, where the crate is held (in the body's frame) and how big it looks in arms, and the arm angle. Invented, not approved by owner. */
const UNLOAD_STEP = 2.5, CARRY_IN_SECONDS = 4,
  /** Blocks from a cart's cell that must be open for it to stand (the cart is about two blocks wide), and the step the stop is searched in. Invented, not approved by owner. */
  CART_CLEARANCE = 1, CART_STOP_STEP = 0.5, CARRIED_AT = [0, 0.1, -0.85], CARRIED_SCALE = 1.8, CARRY_ARM = 1.4;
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
  return [...boxes, ...crateBoxes(Array(Math.min(6, Math.ceil(qty / UNITS_PER_CRATE))).fill(CARGO_COLOR[good]))]; // 6 = the sim's cart load (CARRY_CART = 120) over UNITS_PER_CRATE
}

/**
 * Pure function. Crates on a handcart bed, one per colour, in a 2 x 3 grid (x across, y up, z back); a seventh crate and on go in a second layer, and so on (no limit: a household's own things are not a trade load).
 * @param {string[]} hexes - the colour of each crate
 * @returns {Array<{size: number[], at: number[], hex: string, cargo: true}>}
 * @example crateBoxes(["#d8b84a", "#7a7e88"]).length // 4 (a box and a lid each)
 * @example crateBoxes(Array(7).fill("#7a7e88")).at(-2).at[1] > crateBoxes(["#7a7e88"])[0].at[1] // true (the seventh sits on the first layer)
 */
export function crateBoxes(hexes) {
  return hexes.flatMap((hex, i) => {
    const slot = i % CRATES_PER_LAYER, layer = Math.floor(i / CRATES_PER_LAYER), col = slot % 2, row = Math.floor(slot / 2), y = 0.8 + layer * (CRATE_HEIGHT + CRATE_LID);
    const at = [(col - 0.5) * 0.45, y, CART_BEHIND - 0.4 + row * 0.42], lid = new THREE.Color(hex).multiplyScalar(0.8).getStyle();
    return [{size: [0.4, CRATE_HEIGHT, 0.38], at, hex, cargo: true}, {size: [0.4, CRATE_LID, 0.38], at: [at[0], y + (CRATE_HEIGHT + CRATE_LID) / 2, at[2]], hex: lid, cargo: true}];
  });
}

/**
 * Pure function. What the sim says a moving household owns and so carries: for each member their own tools (the sim's `mind.tools`, days of use left) and their coin (`income.coin`). Nothing else is
 * recorded, so nothing else is shown: a household with neither has an empty cart.
 * @param {Array<{name: string, mind?: {tools: number}, income?: {coin: number}}>} who - the movers as the sim's people view lists them
 * @returns {Array<{what: "tools"|"coin", owner: string, qty: number, hex: string}>}
 * @example householdLoad([{name: "Ada Stone", mind: {tools: 40}, income: {coin: 12}}]).map(l => l.what) // ["tools", "coin"]
 * @example householdLoad([{name: "Bo Stone", mind: {tools: 0}, income: {coin: 0}}]) // []
 */
export function householdLoad(who) {
  return who.flatMap(p => [
    ...(p.mind?.tools > 0 ? [{what: "tools", owner: p.name, qty: p.mind.tools, hex: TOOLS_HEX}] : []),
    ...(p.income?.coin > 0 ? [{what: "coin", owner: p.name, qty: p.income.coin, hex: COIN_HEX}] : []),
  ]);
}

/**
 * Pure function. Whether a handcart can stand at a point: every cell within CART_CLEARANCE blocks of the point's cell is open (the cart and its wheels are about two blocks wide).
 * @param {(x: number, z: number) => boolean} open @param {number[]} p - [x, z]
 * @returns {boolean}
 * @example cartFits((x, z) => z >= 0 && z <= 2, [5.5, 1.5]) // true (a lane three cells wide)
 * @example cartFits((x, z) => z === 1, [5.5, 1.5]) // false (a lane one cell wide)
 */
export function cartFits(open, p) {
  const cx = Math.floor(p[0]), cz = Math.floor(p[1]);
  for (let dz = -CART_CLEARANCE; dz <= CART_CLEARANCE; dz++) for (let dx = -CART_CLEARANCE; dx <= CART_CLEARANCE; dx++) if (!open(cx + dx, cz + dz)) return false;
  return true;
}

/**
 * Pure function. Where a handcart on a path stops so that it never stands in a wall: the last point of the path (sampled every half block from the end) where the cart fits. The path is cut there.
 * @param {(x: number, z: number) => boolean} open @param {number[][]} pts - [[x, z], ...] ending at the door
 * @returns {{pts: number[][], s: number}|null} the path cut at the stop and the distance of the stop along it, or null when the cart fits nowhere
 * @example cartStop((x, z) => z >= 0 && z <= 2 && x < 8, [[0.5, 1.5], [9.5, 1.5]]).s // 6 (the last point whose three-cell neighbourhood is open)
 */
export function cartStop(open, pts) {
  const len = polyLength(pts);
  for (let s = len; s >= 0; s -= CART_STOP_STEP) {
    const p = pointAt(pts, s);
    if (cartFits(open, [p.x, p.z])) return {pts: s === len ? pts : cutPath(pts, s), s};
  }
  return null;
}

/**
 * Pure function. A path cut at a distance: the points up to it and the point at it.
 * @param {number[][]} pts @param {number} s
 * @returns {number[][]}
 * @example cutPath([[0, 0], [10, 0], [10, 10]], 15) // [[0, 0], [10, 0], [10, 5]]
 */
export function cutPath(pts, s) {
  const out = [pts[0]]; let left = s;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (left <= seg) { const u = seg ? left / seg : 0; out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u]); return out; }
    out.push(pts[i]); left -= seg;
  }
  return out;
}

/**
 * Pure function. One crate in a member's arms: a box and a lid around the origin.
 * @param {string} hex @returns {Array<{size: number[], at: number[], hex: string}>}
 * @example carriedCrate("#e0b030").length // 2
 */
export function carriedCrate(hex) {
  return crateBoxes([hex]).map(b => ({...b, at: [0, b.hex === hex ? 0 : (CRATE_HEIGHT + CRATE_LID) / 2, 0]}));
}

/**
 * Pure function. A moving household unloading `arrived` seconds after the cart stopped: crate k leaves the cart at k * UNLOAD_STEP, member k % members carries it to the door (CARRY_IN_SECONDS), sets it
 * down inside and walks back (CARRY_IN_SECONDS). Before arriving (arrived < 0) the whole load is on the cart.
 * @param {number} crates @param {number} members @param {number} arrived
 * @returns {{onCart: number, walkers: Array<{member: number, crate: number, u: number, carrying: boolean}>}} u = how far from the cart to the door the walker is (0 at the cart, 1 at the door)
 * @example unloadState(3, 2, -1) // {onCart: 3, walkers: []}
 * @example unloadState(3, 2, 2) // {onCart: 2, walkers: [{member: 0, crate: 0, u: 0.5, carrying: true}]} (crate 0 is in the arms of the first member, half way to the door)
 * @example unloadState(3, 2, 60) // {onCart: 0, walkers: []}
 */
export function unloadState(crates, members, arrived) {
  const left = Array.from({length: crates}, (_, k) => k).filter(k => k * UNLOAD_STEP <= arrived), trip = 2 * CARRY_IN_SECONDS;
  return {onCart: crates - left.length, walkers: left.filter(k => arrived < k * UNLOAD_STEP + trip).map(k => {
    const f = (arrived - k * UNLOAD_STEP) / trip;
    return {member: k % members, crate: k, u: f < 0.5 ? f * 2 : 2 - f * 2, carrying: f < 0.5};
  })};
}

/**
 * Pure function. The "Carrying" words of a move's card, from its load.
 * @param {Array<{what: string, qty: number}>} load
 * @returns {string}
 * @example loadText([{what: "tools", qty: 40}, {what: "coin", qty: 12}, {what: "coin", qty: 5}]) // "1 set of tools and 17 coin"
 * @example loadText([]) // "nothing the sim records them owning"
 */
export function loadText(load) {
  const tools = load.filter(l => l.what === "tools").length, coin = load.filter(l => l.what === "coin").reduce((s, l) => s + l.qty, 0);
  const parts = [...(tools ? [`${tools} set${tools > 1 ? "s" : ""} of tools`] : []), ...(coin ? [`${Math.round(coin)} coin`] : [])];
  return parts.length ? parts.join(" and ") : "nothing the sim records them owning";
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
  if (p.arrived !== null) return p.move ? "carries their things into their new home" : p.robbed ? "tells " + to + " that bandits robbed them on the road" : "unloads at the store of " + to;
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
    this.trips.set("m" + e.index, {id: "m" + e.index, kind: "move", cart: true, key: e.index, mobs: [], moved: true, good: null, qty: 0, load: householdLoad(who), home: from, why: e.text, price: 0, fee: 0, robbed: false,
      people: who.map((p, i) => ({id: p.id, name: p.name, job: p.job, age: p.age, role: i === 0 ? "head of the household" : "household"})), hide: who.map(p => p.id),
      legs: [{from, to: e.town, edge: edge.id, start: e.day, end: e.day + edge.days}]});
  }

  /** Query. Whether a resident must not be drawn by the town because a party shows them (a move or an escort in progress). @param {number} id */
  hides(id) {
    const now = this.rt.clock;
    for (const t of this.trips.values()) {
      if (!t.hide.includes(id) || now >= clockOf(t.legs.at(-1).end, this.day0)) continue;
      const at = t.kind === "move" ? this.where(t, now) : null; // a household that has carried its things in is home: the town draws them again
      if (!(at && at.prog.arrived !== null && at.prog.arrived > UNLOAD_SECONDS)) return true;
    }
    return false;
  }

  /** Query. Where a moving household's new front door is (the cell in front of it), or null when the town has no place for them yet. @param {object} trip @param {object} town @returns {number[]|null} */
  newDoor(trip, town) {
    const head = this.rt.state.people[town.id]?.find(p => p.id === trip.people[0].id);
    return head ? this.rt.avatars.entry(head, town).places.homeIn?.[0] ?? null : null;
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
    const good = trip.good && trip.good !== "belongings" ? trip.good : null, a = spot(A, good), door = trip.kind === "move" ? this.newDoor(trip, B) : null, b = door ? {open: rt.avatars.openOf(B), at: door} : spot(B, good), line = roadLine(road, leg.from, towns, ROAD_STOP);
    const out = findPath(a.open, a.at, gateOpen(a.open, line[0])), inn = findPath(b.open, gateOpen(b.open, line.at(-1)), b.at); // a gate can lie inside a lot of the town it is in (pathfind.js gateOpen)
    if (!out || !inn) { this.fail(key, `no walkable lane between the store and the gate of ${out ? B.name : A.name}`); return null; }
    const full = [a.at, ...out, ...line.slice(1), ...inn], stop = door ? cartStop(b.open, full) : null;
    if (door && !stop) console.error("frontier wayfarers: no stretch wide enough for the cart of move", trip.id, "in", B.name, "(it stops at the door)");
    const pts = stop ? stop.pts : full, path = {pts, len: polyLength(pts), door: stop ? door : null};
    this.paths.set(key, path);
    return path;
  }

  /** Command. Reports a journey that cannot be drawn, once. */
  fail(key, text) { if (!this.reported.has(key)) { this.reported.add(key); console.error("frontier wayfarers:", key, text); } }

  /** Command. Gives a party its creatures (and cart and fire) at a place. */
  show(trip, at) {
    const mobs = this.g.mobs;
    trip.people.forEach((p, i) => {
      const cls = classOf(p.age ?? UNGIVEN_TRAVELLER_AGE), ages = [cls.look];
      const m = mobs.spawn("gnome", at.x, GROUND_Y + 1, at.z, {home: [at.x, at.z], spawnKey: `frontier:trip:${trip.id}:${p.id}`, ages, appearance: workerAppearance(p.job, String(p.id), ages)});
      m.puppet = true; m.job = null; m.health = 1e9; m.gnomeName = p.name; m.frontierTrip = {id: trip.id, who: i};
      if (cls.scale !== 1) m.model.group.scale.setScalar(cls.scale); // as the town's own avatars (life.js show)
      trip.mobs.push(m);
      const model = m.model, material = model.gear ??= new THREE.MeshBasicMaterial({vertexColors: true});
            if (i === 0 && trip.cart) {
        const boxes = trip.load ? [...cartBoxes(null, 0), ...crateBoxes(trip.load.map(l => l.hex))] : cartBoxes(trip.good, trip.qty);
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
      const to = rt.plan.towns.find(t => t.id === at.leg.to)?.name ?? "town", doing = doingText({...at.prog, robbed: trip.robbed, move: trip.kind === "move"}, to, trip.key, trip.cart);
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
    if (m.cargo && !trip.load) m.cargo.visible = prog.arrived === null || prog.arrived < UNLOAD_SECONDS / 2;
    if (m.fire) { m.fire.visible = prog.night; m.fire.scale.y = 1 + FLICKER_DEPTH * Math.sin(performance.now() / 1000 * FLICKER_HZ * 2 * Math.PI); }
    this.g.mobs.animate(m, step);
    if (i === 0) this.showLoad(m, trip);
    this.poseHeld(m, trip, i, prog);
    if (trip.load) this.carryIn(m, trip, i, prog, path);
  }

  /**
   * Command. A moving household at its new door: the crates of the cart (trip.load) come off one by one, each into the arms of a member who carries it in (unloadState); the cart is left with what has not been taken.
   * @param {object} m - the member's creature @param {object} trip - a move @param {number} i - the member's index @param {object} prog - progressAt result (arrived: seconds since arrival, or null) @param {object} path - the leg path (door: [x, z] of the new front door, where the carried crates go)
   */
  carryIn(m, trip, i, prog, path) {
    const carriers = Math.max(1, trip.people.length - 1), st = unloadState(trip.load.length, carriers, prog.arrived ?? -1); // the puller stays with the cart (it is part of them): the others carry
    const mine = st.walkers.find(w => (trip.people.length > 1 ? 1 + w.member : 0) === i);
    if (mine && path.door && i > 0) { // out to the door and back again on foot
      const x = m.body.x + (path.door[0] - m.body.x) * mine.u, z = m.body.z + (path.door[1] - m.body.z) * mine.u, dx = path.door[0] - m.body.x, dz = path.door[1] - m.body.z, sign = mine.carrying ? 1 : -1;
      m.body.x = x; m.body.z = z; m.body.y = this.rt.ground.heightAt(Math.floor(x), Math.floor(z)) + 1; m.yaw = Math.atan2(-dx * sign, -dz * sign); m.state = "wander";
    }
    if (i === 0 && m.cratesOnCart !== st.onCart) {
      m.cratesOnCart = st.onCart;
      const parent = m.cargo.parent; parent.remove(m.cargo); m.cargo = boxGroup(crateBoxes(trip.load.slice(trip.load.length - st.onCart).map(l => l.hex)), m.model.gear); parent.add(m.cargo);
    }
    if (m.carried !== (mine?.carrying ? mine.crate : null)) {
      m.carried = mine?.carrying ? mine.crate : null;
      if (m.sack) { m.sack.parent.remove(m.sack); m.sack = null; }
      if (m.carried !== null) { m.sack = boxGroup(carriedCrate(trip.load[mine.crate].hex), m.model.gear); m.sack.position.set(...CARRIED_AT); m.sack.scale.setScalar(CARRIED_SCALE); (m.model.parts.body ?? m.model.group).add(m.sack); }
    }
    if (m.carried !== null) for (const arm of ["armL", "armR"]) m.model.parts[arm].rotation.set(CARRY_ARM, 0, 0); // both arms round the crate in front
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
    const carrying = trip.load ? loadText(trip.load) : trip.good && trip.qty > 0 ? `${Math.round(trip.qty)} ${trip.good}` : trip.kind === "visit" ? "nothing but their holiday clothes" : "nothing";
    const lines = [`${me.name}, ${me.role === "trader" ? "trader" : me.role}: from ${name(leg.from)} to ${name(leg.to)}`, `Carrying ${carrying}.`, `Why: ${trip.why}.`, `Now: ${trip.now.doing}. Arrives in ${trip.now.arrives.toFixed(1)} days.`];
    if (trip.people.length > 1) lines.push("With: " + trip.people.filter(p => p !== me).map(p => `${p.name} (${p.role})`).join(", ") + ".");
    if (trip.fee) lines.push(`The escort was paid ${trip.fee} coin.`);
    if (trip.robbed) lines.push("Bandits robbed this trader on the road.");
    return {title: me.name, lines};
  }
}
