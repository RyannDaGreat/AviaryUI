/**
 * The geometry of the Clockwork Ruins (clockwork_ruins.js), as pure functions, so every window of the world and the main thread (the turning gears, the pendulum, the vents, the puzzle:
 * clockwork/) draw the same machine. Everything is measured from the HEART: the middle cell of the great drum, with the clock tower standing on it.
 *
 *            tower      plinth     moat (a pit, a ring of ten meshed gears over it)      outer floor      wall      gates (4, along +x +z -x -z)
 *   dh:   0 ......... 9 ....... 14 ............................................ 33 ................ 48 ......... to the rim of the lens
 *
 * Heights called `rel` are blocks over the middle of the biome's lens. Offsets `dx`, `dz` are whole cells from the heart cell (+x east, +z south). Angles are atan2(dz, dx).
 */
import {hash3, rand01, lerp} from "../../noise.js";

/** Radii (blocks from the heart): the tower's wall, the plinth round it, the moat's outer edge, the drum's wall. */
export const SIZE = {tower: 9, plinth: 14, moat: 33, wall: 48};
/** Heights over the lens middle: the machine floor (the first air cell over it), the moat's bottom, and the roof at the wall and over the tower. */
export const LEVEL = {floor: -22, pit: -40, roofWall: 28, roofCenter: 44};
/** A gate: half width (cells from its axis), height of the arch's middle over the floor, and how far in from the wall it begins (it opens the wall). */
export const GATE = {half: 3, height: 7};
/** The ramp up out of the pit: it hugs the moat's wall between these radii, and climbs from the pit to the floor over SPAN radians counter-clockwise from START. */
export const RAMP = {inner: 31.2, start: Math.PI / 8, span: Math.PI * 0.85};
/** The vault: the chamber's radius and height (cells over the floor, counting the floor cell), and the passage to the door: half width, and the z offset of the door plane (cells south of the heart). */
export const VAULT = {radius: 4.5, height: 5, passHalf: 1, door: 8, doorHeight: 4};
/** The dials of the lock: dz of their row, dx of each. A lamp burns over each dial, on a post of pipe in the same column. */
export const LOCK = {row: 11, dials: [-3, 0, 3]};
/** A dial has four positions (a quarter turn each); the lock is open when all three stand at 0. */
export const DIAL_STATES = 4;
/** Presses (of the dials) that scramble a new lock, at the least and the most. */
export const SCRAMBLE = [5, 9];

/** The ring of gears over the moat: how many (even, so they mesh all the way round), the radius of their centres, a body's radius, a tooth's height, teeth per gear, the turn (radians a second). */
export const GEARS = {count: 10, ring: 23.5, body: 6.4, tooth: 0.9, teeth: 12, spin: 0.32, thickness: 2, hub: 1.5, hubHeight: 3};
/** The pendulum: its pivot (x offset from the heart, east), the swing's half angle (radians), its period (seconds) and the bob's radius (blocks). The rod reaches down to BOB_ABOVE over the floor. */
export const PENDULUM = {x: 40, swing: 0.42, period: 9, bob: 2.2, bobAbove: 3.5};
/** A vent's cycle: its period, the warning's length and the blast's length (seconds), the lift of the steam (blocks per second, upward), the reach of the column (radius, height), the scald (damage). */
export const VENT = {period: 8, warn: 1.4, blast: 1.6, lift: 13, radius: 1.3, height: 7, damage: 2};
/** Salts of the seeded parts. */
const SALT = {spin: 5101, vent: 5102, scramble: 5103, post: 5104};

/** Pure function. A number wrapped into [0, 2 PI). @example wrapAngle(-Math.PI / 2).toFixed(3) // "4.712" */
export const wrapAngle = a => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

/**
 * Pure function. The roof of the drum at a distance from the heart (rel): a shallow dome, highest over the tower, `roofWall` at the wall and beyond.
 *
 * @param {number} dh @returns {number}
 * @example roofAt(0) // 44
 * @example roofAt(48) // 28
 * @example roofAt(100) // 28
 */
export const roofAt = dh => Math.round(lerp(LEVEL.roofCenter, LEVEL.roofWall, Math.min(1, (dh / SIZE.wall) ** 2)));

/**
 * Pure function. The floor of the ramp at a point of its lane (rel): from the pit's bottom where it starts to the floor where it ends; null off the lane.
 *
 * @param {number} dh @param {number} angle - atan2(dz, dx)
 * @returns {number|null}
 * @example rampFloor(32, RAMP.start) // -40
 * @example rampFloor(32, RAMP.start + RAMP.span) // -22
 * @example rampFloor(20, RAMP.start) // null
 */
export function rampFloor(dh, angle) {
  if (dh < RAMP.inner || dh > SIZE.moat) return null;
  const t = wrapAngle(angle - RAMP.start) / RAMP.span;
  return t > 1 ? null : Math.round(lerp(LEVEL.pit, LEVEL.floor, t));
}

/** Kinds of column in the plan. 0 is none (outside the drum and its gates). */
export const KIND = {none: 0, tower: 1, plinth: 2, moat: 3, ramp: 4, ring: 5, gate: 6, vault: 7};

/**
 * Pure function. What a column of the ruins is, and its floor and roof (rel; the air runs from `floor` to `roof` inclusive; a tower column has none: floor > roof).
 *
 * @param {number} dx @param {number} dz - whole cells from the heart cell
 * @returns {{kind: number, floor: number, roof: number}}
 * @example cellShape(0, 0).kind === KIND.vault // true (the vault chamber is inside the tower)
 * @example cellShape(7, 0).kind === KIND.tower // true
 * @example cellShape(12, 0) // {kind: 2, floor: -22, roof: 40}
 * @example cellShape(24, 24).kind === KIND.moat // true
 * @example cellShape(60, 1).kind === KIND.gate // true
 * @example cellShape(60, 8).kind === KIND.none // true
 */
export function cellShape(dx, dz) {
  const dh = Math.hypot(dx, dz), none = {kind: KIND.none, floor: 1, roof: 0}, {floor} = LEVEL;
  if (dh < SIZE.tower) {
    if (dh < VAULT.radius) return {kind: KIND.vault, floor, roof: floor + VAULT.height - 1};
    if (Math.abs(dx) <= VAULT.passHalf && dz > 0 && dz <= VAULT.door) return {kind: KIND.vault, floor, roof: floor + VAULT.doorHeight - 1};
    return {kind: KIND.tower, floor: 1, roof: 0};
  }
  if (dh <= SIZE.plinth) return {kind: KIND.plinth, floor, roof: roofAt(dh)};
  if (dh <= SIZE.moat) {
    const ramp = rampFloor(dh, Math.atan2(dz, dx));
    return ramp === null ? {kind: KIND.moat, floor: LEVEL.pit, roof: roofAt(dh)} : {kind: KIND.ramp, floor: ramp, roof: roofAt(dh)};
  }
  if (dh <= SIZE.wall) return {kind: KIND.ring, floor, roof: roofAt(dh)};
  const along = Math.abs(dz) <= GATE.half ? Math.abs(dx) : Math.abs(dx) <= GATE.half ? Math.abs(dz) : 0, lateral = Math.abs(dz) <= GATE.half ? Math.abs(dz) : Math.abs(dx);
  if (!along || along < SIZE.wall - GATE.half) return none;
  return {kind: KIND.gate, floor, roof: floor + GATE.height - Math.max(0, lateral - 1)};
}

/**
 * Pure function. The ring of gears, relative to the heart's middle (x east, z south): each gear's centre, the angle of its first tooth at time 0, and its turn direction (+1 or -1).
 * Neighbours turn opposite ways and their teeth are set so one's tooth always meets the other's gap: with c_i the direction from centre i to centre i+1, the angle of gear i+1 is
 * 2 c_i + PI - T/2 - (the angle of gear i), T the tooth pitch. With an even count the ring closes on itself.
 *
 * @param {number} seed
 * @returns {{i: number, x: number, z: number, base: number, dir: number}[]}
 * @example gearRing(1).length // 10
 * @example gearRing(1).every((g, i) => g.dir === -gearRing(1)[(i + 1) % 10].dir) // true
 */
export function gearRing(seed) {
  const n = GEARS.count, sign = rand01(hash3(seed + SALT.spin, 0, 0, 0)) < 0.5 ? 1 : -1, pitch = 2 * Math.PI / GEARS.teeth;
  const centres = Array.from({length: n}, (_, i) => { const a = 2 * Math.PI * (i + 0.5) / n; return [GEARS.ring * Math.cos(a), GEARS.ring * Math.sin(a)]; });
  const out = [];
  let base = 0;
  for (let i = 0; i < n; i++) {
    out.push({i, x: centres[i][0], z: centres[i][1], base, dir: sign * (i % 2 ? -1 : 1)});
    const [x1, z1] = centres[(i + 1) % n], c = Math.atan2(z1 - centres[i][1], x1 - centres[i][0]);
    base = wrapAngle(2 * c + Math.PI - pitch / 2 - base);
  }
  return out;
}

/**
 * Pure function. The angle (atan2 convention, where the first tooth points) of a gear at a time.
 *
 * @param {{base: number, dir: number}} g @param {number} seconds - the world clock
 * @returns {number} radians in [0, 2 PI)
 * @example gearAngle({base: 1, dir: 1}, 0) // 1
 * @example gearAngle({base: 0, dir: -1}, 1).toFixed(3) // "5.963"
 */
export const gearAngle = (g, seconds) => wrapAngle(g.base + g.dir * GEARS.spin * seconds);

/**
 * Pure function. The blocks of one gear in its own frame: cells (x, y, z), the gear's centre at the corner (0, 0) of the cells, its first tooth along +x at yaw 0.
 * Two layers of plate (iron underneath, spokes of brass on top), teeth on the rim, and a hub that stands three cells over the top with a lamp at its head.
 *
 * @param {{iron: number, brass: number, lamp: number}} ids - block ids
 * @returns {{x: number, y: number, z: number, id: number}[]}
 * @example gearBlocks({iron: 1, brass: 2, lamp: 3}).filter(c => c.y === 0).length > 100 // true
 * @example gearBlocks({iron: 1, brass: 2, lamp: 3}).some(c => c.id === 3) // true (the hub's lamp)
 */
export function gearBlocks({iron, brass, lamp}) {
  const {body, tooth, teeth, thickness, hub, hubHeight} = GEARS, reach = Math.ceil(body + tooth), out = [], spokes = 6;
  for (let z = -reach; z < reach; z++) for (let x = -reach; x < reach; x++) {
    const px = x + 0.5, pz = z + 0.5, r = Math.hypot(px, pz), a = Math.atan2(pz, px);
    if (r > body + tooth) continue;
    const solid = r <= body || Math.cos(teeth * a) > -0.1;
    if (!solid) continue;
    const spoke = r > hub + 1 && r < body - 0.8 && Math.abs(Math.sin(spokes * a / 2)) < 0.22, ring = r > body - 1 && r <= body;
    for (let y = 0; y < thickness; y++) out.push({x, y, z, id: y === thickness - 1 && (spoke || ring || r <= hub + 1) ? brass : iron});
    if (r <= hub) for (let y = thickness; y < thickness + hubHeight; y++) out.push({x, y, z, id: y === thickness + hubHeight - 1 && r <= hub - 0.6 ? lamp : brass});
  }
  return out;
}

/**
 * Pure function. The steam vents: where they stand (offsets from the heart cell) and their phase (seconds). Six on the outer floor, spaced round it between the gates, and two on
 * the plinth; each a pure function of the seed so every player's vent hisses at the same moment.
 *
 * @param {number} seed
 * @returns {{dx: number, dz: number, phase: number}[]}
 * @example ventsOf(1).length // 8
 */
export function ventsOf(seed) {
  const out = [];
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) * Math.PI / 3 + (rand01(hash3(seed + SALT.vent, i, 1, 0)) - 0.5) * 0.2, r = 38 + rand01(hash3(seed + SALT.vent, i, 2, 0)) * 5;
    out.push({dx: Math.round(r * Math.cos(a)), dz: Math.round(r * Math.sin(a)), phase: rand01(hash3(seed + SALT.vent, i, 3, 0))});
  }
  for (let i = 0; i < 2; i++) { const a = Math.PI * (1 + i * 0.5); out.push({dx: Math.round(11.5 * Math.cos(a)), dz: Math.round(11.5 * Math.sin(a)), phase: rand01(hash3(seed + SALT.vent, 10 + i, 3, 0))}); }
  return out;
}

/**
 * Pure function. The three dials of the lock: where each stands (offsets from the heart cell), the lamp over each, and the start positions (0..3).
 * Pressing dial i turns it a quarter and turns each neighbour a quarter back (`press`). The start is the open lock after a seeded run of presses, so it can always be solved.
 *
 * @param {number} seed
 * @returns {{dials: {dx: number, dz: number}[], lamps: {dx: number, dz: number}[], start: number[]}}
 * @example dialsOf(1).start.length // 3
 * @example dialsOf(1).start.some(s => s !== 0) // true (never handed over open)
 * @example solvePresses(dialsOf(1).start).length >= 0 // true
 */
export function dialsOf(seed) {
  const dials = LOCK.dials.map(dx => ({dx, dz: LOCK.row})), lamps = LOCK.dials.map(dx => ({dx, dz: LOCK.row}));
  let state = [0, 0, 0];
  const n = SCRAMBLE[0] + hash3(seed + SALT.scramble, 0, 0, 0) % (SCRAMBLE[1] - SCRAMBLE[0] + 1);
  for (let k = 0; k < n; k++) state = press(state, hash3(seed + SALT.scramble, k + 1, 0, 0) % state.length);
  if (state.every(s => s === 0)) state = press(state, 1);
  return {dials, lamps, start: state};
}

/**
 * Pure function. The lock after dial `i` is pressed: it turns a quarter, its neighbours a quarter back.
 *
 * @param {number[]} state @param {number} i
 * @returns {number[]}
 * @example press([0, 0, 0], 1) // [3, 1, 3]
 * @example press([0, 0, 0], 0) // [1, 3, 0]
 */
export const press = (state, i) => state.map((s, j) => (s + (j === i ? 1 : Math.abs(j - i) === 1 ? DIAL_STATES - 1 : 0)) % DIAL_STATES);

/**
 * Pure function. The fewest presses (a list of dial numbers) that open a lock, found by search (the presses commute, so only how many times each dial is pressed matters).
 *
 * @param {number[]} state
 * @returns {number[]|null} the dials to press, in order; null when no way exists
 * @example solvePresses([0, 0, 0]) // []
 * @example solvePresses(press([0, 0, 0], 1)).length // 3
 */
export function solvePresses(state) {
  let best = null;
  for (let a = 0; a < DIAL_STATES; a++) for (let b = 0; b < DIAL_STATES; b++) for (let c = 0; c < DIAL_STATES; c++) {
    const list = [...Array(a).fill(0), ...Array(b).fill(1), ...Array(c).fill(2)];
    if (list.reduce(press, state).every(s => s === 0) && (!best || list.length < best.length)) best = list;
  }
  return best;
}

/**
 * Pure function. The door of the vault: the cells (offsets from the heart cell) it fills, 3 wide and 4 high over the floor.
 *
 * @returns {{dx: number, dz: number, rel: number}[]}
 * @example doorCells().length // 12
 */
export function doorCells() {
  const out = [];
  for (let dx = -VAULT.passHalf; dx <= VAULT.passHalf; dx++) for (let k = 0; k < VAULT.doorHeight; k++) out.push({dx, dz: VAULT.door, rel: LEVEL.floor + k});
  return out;
}

/**
 * Pure function. The sentries' posts: four on the outer floor, between the gates, each looking at the tower (offsets from the heart cell).
 *
 * @returns {{dx: number, dz: number}[]}
 * @example sentryPosts().length // 4
 */
export const sentryPosts = () => [0, 1, 2, 3].map(i => { const a = Math.PI * (0.25 + i * 0.5); return {dx: Math.round(41 * Math.cos(a)), dz: Math.round(41 * Math.sin(a))}; });

/**
 * Pure function. The posts of brass pipe that stand along the wall from the floor to the roof: twelve, every 30 degrees, in the wall's face (offsets from the heart cell). Gates take their place.
 *
 * @returns {{dx: number, dz: number}[]}
 * @example wallPosts().length > 4 // true
 */
export function wallPosts() {
  const out = [];
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6 + Math.PI / 12, dx = Math.round(46 * Math.cos(a)), dz = Math.round(46 * Math.sin(a));
    if (Math.abs(dx) > GATE.half + 1 && Math.abs(dz) > GATE.half + 1) out.push({dx, dz});
  }
  return out;
}

/**
 * Pure function. The vault's chests: a brass chest on each side (kind "hoard"), and one at the back (kind "vault"); all three hold the same brass chest block (offsets from the heart cell; the floor cell).
 *
 * @returns {{dx: number, dz: number, kind: string}[]}
 * @example chestsOf().length // 3
 */
export const chestsOf = () => [{dx: -3, dz: -1, kind: "hoard"}, {dx: 3, dz: -1, kind: "hoard"}, {dx: 0, dz: -3, kind: "vault"}];

/**
 * Pure function. Where the pendulum hangs: the pivot (offsets from the heart, `rel` over the lens middle) and the rod's length (blocks) to the bob's middle.
 *
 * @returns {{dx: number, dz: number, rel: number, length: number}}
 * @example pendulumPivot().length > 40 // true
 */
export function pendulumPivot() {
  const rel = roofAt(PENDULUM.x) - 2;
  return {dx: PENDULUM.x, dz: 0, rel, length: rel - (LEVEL.floor + PENDULUM.bobAbove)};
}

/**
 * Pure function. The pendulum's angle off the vertical at a time (a plain swing).
 *
 * @param {number} seconds @returns {number} radians
 * @example pendulumAngle(0) // 0
 * @example pendulumAngle(PENDULUM.period / 4).toFixed(2) // "0.42"
 */
export const pendulumAngle = seconds => PENDULUM.swing * Math.sin(2 * Math.PI * seconds / PENDULUM.period);

/**
 * Pure function. The phase of a vent in its cycle at a time: "quiet", "warn" (it hisses), or "blast" (it throws steam up).
 *
 * @param {number} phase - the vent's own offset in [0, 1) @param {number} seconds - the world clock
 * @returns {"quiet"|"warn"|"blast"}
 * @example ventState(0, 0) // "quiet"
 * @example ventState(0, 5.5) // "warn"
 * @example ventState(0, 7) // "blast"
 */
export function ventState(phase, seconds) {
  const t = (((seconds / VENT.period + phase) % 1) + 1) % 1 * VENT.period; // seconds into this vent's cycle
  const blastFrom = VENT.period - VENT.blast, warnFrom = blastFrom - VENT.warn;
  return t >= blastFrom ? "blast" : t >= warnFrom ? "warn" : "quiet";
}
