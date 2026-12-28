/**
 * Seat figures: the gnomes you can see at the controls of a machine (owner msg 295: "Why is the tank operating itself and shooting at me? There's no gnome inside of it." and "same with
 * the helicopters, right? They don't operate themselves, do they?"). One helper for every machine: `addSeats(asm, kind)` reads the machine's seats (seatdata.js), and a figure shows in each
 * seat that somebody holds: enemies at the controls of a vehicle (crew.js), an AI pilot (fleet/ai.js, fleet/shipai.js) or a driver a system puts there. Nobody holds a seat of a parked machine,
 * of a wreck or of the one you drive yourself: then no figure shows and the machine does nothing by itself.
 *
 * A figure is a gnome (finds/figures.js) posed once, seated, hands on the controls, and baked into two meshes: the body (with a cushion) and the head, which is a pivot that turns toward
 * what the crew looks at. Building happens the first time a seat is held, so a parked fleet costs nothing. The look of a gnome is options for `gnomeParts` plus `parts` (extra parts): the hook
 * for faces and personalities.
 */
import * as THREE from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {buildFigure, gnomeParts} from "../finds/figures.js";
import {shadedBox} from "../animals.js";
import {SEATS, CREW_LOOKS, CREW_KINDS, KEEP_SPEED, NECK_TURN} from "./seatdata.js";

/** Arm angles (radians about x; positive swings the arm forward) of what the hands hold. */
export const GRIPS = {wheel: [1.0, 1.0], stick: [1.15, 0.9], gun: [1.35, 1.3], rim: [0.85, 0.85], lap: [0.45, 0.45]};
/** Angle of a sitter's thighs (radians forward from hanging): level. */
const SIT_LEGS = 1.5;
/** Hips of a gnome are 0.4 over its feet; a sitter's legs are 0.2 thick: the thighs rest on a seat when the hips sit this far under where the feet would stand on it. */
const SIT_DROP = -0.3;
/** Cushion: width, depth (blocks) and back rest height, and its colour. */
const CUSHION = {width: 0.6, depth: 0.55, backHeight: 0.45, back: 0.1, hex: "#4a3a30"};
/** Seconds between two readings of the light at a machine; how fast a head turns (as an easing rate per second); how far (radians) and how fast an idle head sweeps. */
const LIGHT_EVERY = 0.4, HEAD_EASE = 6, IDLE_SWEEP = 0.35, IDLE_HZ = 0.35;
/** How hard (blocks per second) crew leaping out of a machine jump sideways and up. */
const JUMP_OUT = 3.5, JUMP_UP = 6;

/** Pure function. An angle wrapped to -PI..PI. @example wrap(4).toFixed(2) // "-2.28" */
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Pure function. How many seats of a machine hold somebody: its enemy crew (crew.js), else an AI pilot, else nobody. A wreck, a falling plane and one whose crew got out hold nobody.
 *
 * @param {object} c - the machine's controller (`crew`, `brain`, `wrecked`, `dying`, `crewGone`) @param {number} seatCount
 * @returns {number}
 *
 * @example crewCount({crew: {size: 2}}, 2) // 2
 * @example crewCount({crew: {size: 3}}, 2) // 2
 * @example crewCount({brain: {}}, 2) // 2 (an AI pilot has the whole crew aboard)
 * @example crewCount({brain: {}, dying: true}, 2) // 0
 * @example crewCount({}, 2) // 0 (a parked machine, or the one you drive: nobody)
 */
export function crewCount(c, seatCount) {
  if (c.wrecked || c.dying || c.crewGone) return 0;
  if (c.crew) return Math.min(c.crew.size, seatCount);
  return c.brain ? seatCount : 0;
}

/**
 * Pure function. The point a crew looks at: where an alert enemy crew aims, else what the AI pilot hunts, else nothing.
 *
 * @param {object} c - controller @returns {number[]|null} world [x, y, z]
 *
 * @example lookTarget({crew: {alert: 3, target: [1, 2, 3]}}) // [1, 2, 3]
 * @example lookTarget({crew: {alert: 0, target: [1, 2, 3]}}) // null
 * @example lookTarget({brain: {target: {pos: [4, 5, 6]}}}) // [4, 5, 6]
 */
export const lookTarget = c => (c.crew?.alert > 0 ? c.crew.target : c.brain?.target?.pos ?? c.aimAt ?? null);

/**
 * Pure function. The look of a crew member: a colour set of the team, picked by a hash of the machine and the seat, then the crew's own `looks` (a list: one per seat) on top.
 *
 * @param {string} team - "enemy", "ally" or "civilian" @param {number} key - the machine's number @param {number} index - seat number @param {object[]} [looks] - the crew's own look options
 * @returns {object} options of `gnomeParts` (plus `parts`)
 *
 * @example seatLook("enemy", 0, 0).hat // "#26262a"
 * @example seatLook("enemy", 0, 0, [{hat: "#000"}]).hat // "#000"
 */
export function seatLook(team, key, index, looks = []) {
  const set = CREW_LOOKS[team] ?? CREW_LOOKS.civilian;
  return {...set[Math.abs(key * 7 + index * 3) % set.length], ...looks[index]};
}

/**
 * Pure function. The creature a crew of a team becomes when it leaves its machine.
 *
 * @example crewKind("enemy") // "bandit_rifleman"
 * @example crewKind("player") // "gnome"
 */
export const crewKind = team => CREW_KINDS[team] ?? CREW_KINDS.civilian;

/**
 * Pure function. The head yaw (relative to the body, radians) that looks at a point from a seat: the bearing of the point minus the body's heading, wrapped, held inside NECK_TURN.
 *
 * @param {number[]} from - seat [x, y, z] @param {number[]} to - world [x, y, z] @param {number} bodyYaw - heading of the body in the world (yaw 0 faces -z)
 * @returns {number}
 *
 * @example headYawTo([0, 0, 0], [0, 0, -9], 0) // 0
 * @example headYawTo([0, 0, 0], [-9, 0, 0], 0).toFixed(2) // "1.40" (to the left, as far as a neck turns)
 */
export const headYawTo = (from, to, bodyYaw) => Math.max(-NECK_TURN, Math.min(NECK_TURN, wrap(Math.atan2(-(to[0] - from[0]), -(to[2] - from[2])) - bodyYaw)));

/** Attributes the crew's unlit vertex-colour material reads; every other one (normal, uv, the skin atlas id of a figure part) must go or the merged parts disagree. */
const KEPT_ATTRIBUTES = new Set(["position", "color"]);

/**
 * Command. Strips a geometry down to KEPT_ATTRIBUTES so figure parts and cushion boxes can be merged (mergeGeometries returns null, and the Mesh then throws, when attribute sets differ).
 * @param {THREE.BufferGeometry} geometry - changed in place @returns {THREE.BufferGeometry} the same geometry
 */
function unlit(geometry) {
  for (const name of Object.keys(geometry.attributes)) if (!KEPT_ATTRIBUTES.has(name)) geometry.deleteAttribute(name);
  return geometry;
}

/** Query. Whether a node is the head or sits inside it. */
const inHead = (node, head) => { for (let n = node; n; n = n.parent) if (n === head) return true; return false; };

/**
 * Command (allocates). Builds the figure of one seat: a gnome posed for the seat, its hands on the controls, merged into a body mesh and a head mesh on a pivot at the neck. The group stands at
 * the seat's point, turned by the seat's `face`. Colour comes from the shared material (`lit`: vertex colours, its colour is the light).
 *
 * @param {object} seat - a seatdata.js row @param {object} look - options of `gnomeParts`, plus `parts` (extra parts) @param {THREE.Material} lit
 * @returns {{group: THREE.Group, head: THREE.Group}} group: the seat's figure; head: the neck pivot (rotation.y turns the head)
 */
export function seatFigure(seat, look, lit) {
  const {parts: extra = [], ...gnome} = look;
  const fig = buildFigure([...gnomeParts(gnome), ...extra], {shaded: true}), P = fig.parts, sit = seat.pose === "sit", cushion = seat.seat ?? 0;
  fig.bright.dispose(); fig.lit.dispose();
  const [armL, armR] = GRIPS[seat.grip ?? "lap"];
  P.armL.rotation.x = armL; P.armR.rotation.x = armR;
  if (sit) { P.legL.rotation.x = P.legR.rotation.x = SIT_LEGS; fig.group.position.y = cushion + SIT_DROP; }
  fig.group.updateMatrixWorld(true);
  const neck = new THREE.Vector3().setFromMatrixPosition(P.head.matrixWorld), toNeck = new THREE.Matrix4().makeTranslation(-neck.x, -neck.y, -neck.z), body = [], head = [];
  fig.group.traverse(o => {
    if (!o.isMesh) return;
    const geometry = o.geometry.clone();
    geometry.applyMatrix4(inHead(o, P.head) ? new THREE.Matrix4().multiplyMatrices(toNeck, o.matrixWorld) : o.matrixWorld);
    unlit(geometry); // the material is unlit
    (inHead(o, P.head) ? head : body).push(geometry);
    o.geometry.dispose();
  });
  if (sit && cushion > 0) {
    const {width, depth, backHeight, back, hex} = CUSHION;
    for (const [size, at] of [[[width, cushion, depth], [0, cushion / 2, 0]], [[width, backHeight, back], [0, cushion + backHeight / 2, depth / 2]]]) {
      const box = shadedBox(size, hex); box.translate(...at); body.push(unlit(box));
    }
  }
  const pivot = new THREE.Group(), group = new THREE.Group();
  pivot.position.copy(neck); pivot.add(new THREE.Mesh(mergeGeometries(head), lit));
  group.add(new THREE.Mesh(mergeGeometries(body), lit), pivot);
  group.position.set(...seat.at); group.rotation.y = seat.face ?? 0;
  return {group, head: pivot};
}

/**
 * Command. Gives a machine its crew: one part on the assembly that, on the first step a seat is held, builds the figures (hull seats under the assembly, turret seats under the turret pivot), and
 * every step after that shows the held seats, turns heads to what the crew watches and keeps the light of the place. The figures leave when the player takes the controls.
 *
 * @param {object} asm - the assembly (its `controller` holds the state) @param {string} kind - a key of SEATS
 * @param {{team?: string, held?: function(object): number}} [o] - team: the crew's colours ("enemy" by the controller's team when it has one, else "enemy" for an enemy crew and "ally"); held: how many seats are held now (default `crewCount`)
 */
export function addSeats(asm, kind, {team, held} = {}) {
  const seats = SEATS[kind];
  if (!seats) throw new Error(`seats: no seats for ${kind}`);
  const holder = new THREE.Group(), s = {figs: null, lit: null, clock: 0, light: 1, key: (asm.id ?? 0) + kind.length};
  asm.seatState = s; s.seats = seats; s.kind = kind;
  asm.addPart(holder, (dt, a) => {
    const g = a.manager?.g, c = a.controller;
    const count = (held ?? crewCount)(c, seats.length), shown = g && g.assemblies.helm !== a ? count : 0;
    c.crewShown = shown;
    if (!s.figs) { if (!shown) return; build(a, c, g, holder, s, team); }
    s.figs.forEach((f, i) => { f.group.visible = i < shown && !(seats[i].deck && c.submerged); });
    if (!shown) return;
    s.clock -= dt;
    if (s.clock <= 0) { s.clock = LIGHT_EVERY; const [x, y, z] = a.toWorld(seats[0].at); s.light = g.finds.people.lightAt(x, y + 1, z); }
    s.lit.color.setScalar(s.light);
    watch(dt, a, c, s);
  });
}

/** Command (allocates). Builds every figure of a machine (see addSeats). */
function build(asm, c, g, holder, s, team) {
  const crewTeam = team ?? (c.crew ? "enemy" : c.team === "enemy" ? "enemy" : c.team === "ally" ? "ally" : "civilian");
  s.lit = new THREE.MeshBasicMaterial({vertexColors: true});
  s.figs = s.seats.map((seat, i) => {
    const fig = seatFigure(seat, seatLook(crewTeam, s.key, i, c.crew?.looks), s.lit);
    (seat.on === "turret" ? c.turretPivot : holder).add(fig.group);
    return fig;
  });
  void asm; void g;
}

/** Command. Turns every shown head toward what the crew watches (or sweeps idly when it watches nothing). */
function watch(dt, asm, c, s) {
  const target = lookTarget(c), k = Math.min(1, dt * HEAD_EASE);
  s.figs.forEach((f, i) => {
    if (!f.group.visible) return;
    const seat = s.seats[i], frame = seat.on === "turret" ? c.turretYaw : c.yaw, body = (frame ?? 0) + (seat.face ?? 0);
    const want = target ? headYawTo(asm.toWorld(seat.at), target, body) : Math.sin(asm.time * IDLE_HZ * Math.PI * 2 + i * 2.1) * IDLE_SWEEP;
    f.head.rotation.y += (want - f.head.rotation.y) * k;
  });
}

/**
 * Query. The world point of a seat (its `at`): in the hull's frame, or in the turret's frame for a turret seat.
 *
 * @param {object} asm - the machine (its controller holds `turretPivot` for turret seats) @param {object} seat - a seatdata.js row
 * @returns {number[]} world [x, y, z]
 */
export function seatPoint(asm, seat) {
  return seat.on === "turret" ? asm.controller.turretPivot.localToWorld(new THREE.Vector3(...seat.at)).toArray() : asm.toWorld(seat.at);
}

/**
 * Command. The crew leaves a machine: each held seat's gnome appears as a creature of `kind` at the seat and jumps out sideways and up (then it runs: it is an ordinary creature). The seats
 * show nobody from then on (`crewGone`). Returns the creatures.
 *
 * @param {object} asm @param {object} g - the game @param {{kind: string, count?: number}} o - count: how many (default every seat held). They keep KEEP_SPEED of the machine's speed
 * @returns {object[]} the creatures
 */
export function ejectCrew(asm, g, {kind, count}) {
  const c = asm.controller, seats = asm.seatState.seats, n = count ?? Math.max(c.crewShown ?? 0, 1), out = [];
  for (let i = 0; i < n; i++) {
    const seat = seats[i % seats.length], at = seatPoint(asm, seat);
    const side = Math.sign(seat.at[0] - 0.5) || (i % 2 ? 1 : -1), dir = asm.dirToWorld([side, 0, 0]);
    const m = g.mobs.spawn(kind, at[0], at[1] + 0.1, at[2]);
    Object.assign(m.body, {vx: asm.vel[0] * KEEP_SPEED + dir[0] * JUMP_OUT, vy: Math.max(asm.vel[1], 0) * KEEP_SPEED + JUMP_UP, vz: asm.vel[2] * KEEP_SPEED + dir[2] * JUMP_OUT, onGround: false});
    out.push(m);
  }
  c.crewGone = true;
  return out;
}
