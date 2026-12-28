/**
 * The geometry of the Glowcap Forest (glowcap_forest.js), as pure functions of the seed and a position, so every window of the world draws the same forest (decorate.js slab independence).
 *
 *  - Towers: giant mushrooms on a jittered lattice. A giant (and a medium) has a stalk, a domed cap with glowing gills under it, a spiral of shelf steps winding up the stalk and a ladder
 *    up through the cap to its top. The small ones are springy caps you bounce on. Every number of a tower is drawn from the hash of its lattice cell.
 *  - The ancient tree at the heart: a hollow trunk with a doorway, a spiral stair inside up to a chamber in the crown, a broad skirt of cap round it, and a crown cap on top.
 *  - Rivers: two meandering rivers through the village; `riverDistance` is the distance to the nearer one.
 *  - Houses: round huts of glow stem under a cap roof, on a ring round the tree; and a market stall at the tree's foot.
 *
 * Heights called `gy` are blocks over the ground (the plan's GROUND level, which is a number over the lens middle). Positions are cells; a cell's offset from a feature is its integer offset.
 */
import {hash3, rand01, lerp, smoothstep} from "../../noise.js";

/** Hash salts of the lattice, the rivers, the houses and the cells' own rolls. */
const SALT = {tower: 9701, river: 9702, house: 9703, gill: 9704, door: 9705};

/** The ground, the water surface and the river bed, as heights over the lens middle (blocks). The water stands 2 under the ground; the bed 4. */
export const GROUND = -12, WATER_TOP = GROUND - 2, BED = GROUND - 4;
/** Cell kinds a geometry function answers (small integers so a cell is a switch, not a string compare). */
export const CELL = {none: 0, stem: 1, cap: 2, gill: 3, stepLow: 4, stepHigh: 5, ladder: 6, spring: 7, wall: 8, window: 9, floor: 10, dangler: 11, capPink: 12, capBlue: 13, capViolet: 14};

/* ---------- towers ---------- */

/** The lattice step (blocks), the share of lattice cells holding a mushroom, how far one strays from its cell's middle (share of the step). */
export const TOWER_STEP = 24, TOWER_ODDS = 0.85, TOWER_JITTER = 0.3;
/** The kinds, by cumulative share of a roll: stalk radius, height of the cap base over the ground, cap radius (each [least, most], blocks). */
const KINDS = [
  {name: "giant", upTo: 0.3, stalk: [3.2, 4.4], height: [26, 42], cap: [11, 15], climb: true},
  {name: "medium", upTo: 0.6, stalk: [1.8, 2.6], height: [12, 20], cap: [6, 9], climb: true},
  {name: "spring", upTo: 1, stalk: [1, 1.6], height: [2, 4], cap: [2.4, 3.6], climb: false},
];
/** A cap's dome rises this share of its radius over its rim; its underside rises this share of the dome. A stalk flares over this many blocks at the foot, by up to this much. */
const DOME = 0.42, UNDER = 0.55, FLARE_HEIGHT = 5, FLARE = 1.2;
/** The step ring: its width (blocks) and the arc length of one step (blocks). The ring starts half a block inside the ladder's column. */
const RING_WIDTH = 2, STEP_ARC = 1.3, RING_GAP = 0.5;
/** A tower stands no nearer the heart than this (the village keeps the middle), and no nearer a river than its stalk plus this. */
const TOWER_KEEP = 64, RIVER_KEEP = 6;
/** The colours of a cap, by roll. */
const COLOURS = [CELL.capBlue, CELL.capViolet, CELL.capPink];

/**
 * Pure function. The tower of lattice cell (i, j), or null: where it stands (integer cell x, z), its kind and numbers. `world` holds the seed, the heart and the radius of the lens.
 *
 * @param {{seed: number, heart: {cx: number, cz: number}, radius: number, rivers: object[]}} world @param {number} i @param {number} j
 * @returns {{x: number, z: number, kind: string, stalk: number, height: number, cap: number, colour: number, climb: boolean, turn: number}|null}
 * @example towerCell({seed: 1, heart: {cx: 0, cz: 0}, radius: 200, rivers: []}, 40, 40) === towerCell({seed: 1, heart: {cx: 0, cz: 0}, radius: 200, rivers: []}, 40, 40) // true (pure)
 * @example towerCell({seed: 1, heart: {cx: 0, cz: 0}, radius: 200, rivers: []}, 0, 0) // null (inside the village keep-out)
 */
export function towerCell(world, i, j) {
  const h = hash3(world.seed + SALT.tower, i, 0, j), roll = k => rand01(hash3(h, k, 0, 0));
  if (roll(0) >= TOWER_ODDS) return null;
  const x = Math.round((i + 0.5 + (roll(1) - 0.5) * 2 * TOWER_JITTER) * TOWER_STEP), z = Math.round((j + 0.5 + (roll(2) - 0.5) * 2 * TOWER_JITTER) * TOWER_STEP);
  const kind = KINDS.find(k => roll(3) < k.upTo), dh = Math.hypot(x - world.heart.cx, z - world.heart.cz);
  const stalk = lerp(kind.stalk[0], kind.stalk[1], roll(4)), cap = lerp(kind.cap[0], kind.cap[1], roll(5));
  if (dh < TOWER_KEEP || dh > world.radius - TOWER_EDGE || riverDistance(world, x, z) < stalk + RIVER_KEEP) return null;
  return {x, z, kind: kind.name, stalk, height: Math.round(lerp(kind.height[0], kind.height[1], roll(6))), cap, colour: COLOURS[Math.floor(roll(7) * COLOURS.length)], climb: kind.climb, turn: roll(8) < 0.5 ? 1 : -1};
}
/** Towers stand no nearer the rim than this (blocks): the hall is not whole there (the lens thins to the rim). */
const TOWER_EDGE = 45;

/**
 * Pure function. The towers whose cap can reach a rectangle: every tower of the lattice cells round it.
 *
 * @param {object} world @param {{x0: number, z0: number, x1: number, z1: number}} rect @param {number} reach - blocks
 * @returns {object[]} towerCell records
 */
export function towersNear(world, {x0, z0, x1, z1}, reach) {
  const out = [];
  for (let j = Math.floor((z0 - reach) / TOWER_STEP); j <= Math.floor((z1 + reach) / TOWER_STEP); j++)
    for (let i = Math.floor((x0 - reach) / TOWER_STEP); i <= Math.floor((x1 + reach) / TOWER_STEP); i++) {
      const t = towerCell(world, i, j);
      if (t) out.push(withShape(t));
    }
  return out;
}

/**
 * Pure function. A tower with its derived numbers: the dome rise, the step ring and its step count, the ladder's column, and the height of the stair's last step surface.
 * The ring is RING_WIDTH wide, starts at the ladder's column and winds round the stalk; the stair's last surface is two cells under the cap where the cap is lowest over the ring.
 *
 * @param {object} t - a towerCell record
 * @returns {object} the same record with `dome`, `ladderX`, `ringIn`, `perTurn`, `steps` and `top` added
 * @example withShape({kind: "giant", stalk: 3.5, height: 30, cap: 13}).ladderX // -4
 * @example withShape({kind: "giant", stalk: 3.5, height: 30, cap: 13}).perTurn % 2 // 0
 * @example withShape({kind: "spring", stalk: 1, height: 3, cap: 3, climb: false}).steps // 0
 */
export function withShape(t) {
  const dome = Math.max(1, Math.round(t.cap * DOME)), shaped = {...t, dome, reach: Math.ceil(t.cap) + 1};
  if (!t.climb) return {...shaped, steps: 0};
  const ladderX = -(Math.floor(t.stalk) + 1), ringIn = -ladderX - RING_GAP, ringOut = ringIn + RING_WIDTH, perTurn = 2 * Math.round(Math.PI * (ringIn + RING_WIDTH / 2) / STEP_ARC);
  const top = capBottom(shaped, ringOut) - 2;
  return {...shaped, ladderX, ringIn, perTurn, steps: 2 * top, top};
}

/**
 * Pure function. The height (over the ground) of the lowest cell of a cap at distance r from its axis; the top is `capTop`.
 *
 * @param {{height: number, dome: number, cap: number}} t @param {number} r
 * @returns {number}
 * @example capBottom({height: 30, dome: 5, cap: 13}, 13) // 29 (the rim)
 * @example capBottom({height: 30, dome: 5, cap: 13}, 0) // 32
 * @example capTop({height: 30, dome: 5, cap: 13}, 0) // 36
 */
export const capBottom = (t, r) => t.height - 1 + Math.round(UNDER * t.dome * (1 - (r / t.cap) ** 2) ** 1.2);
/** Pure function. The height of the top cell of a cap at distance r from its axis. @example capTop({height: 30, dome: 5, cap: 13}, 13) // 31 */
export const capTop = (t, r) => t.height + 1 + Math.round(t.dome * (1 - (r / t.cap) ** 2));

/**
 * Pure function. The block a tower puts in a cell: a CELL kind, or 0. (dx, gy, dz) is the cell's offset from the tower's foot (gy over the ground).
 *
 * @param {object} t - withShape(...) @param {number} dx @param {number} gy @param {number} dz
 * @param {number} roll - the cell's own roll, 0..1 (for gills)
 * @returns {number}
 * @example const t = withShape({kind: "giant", stalk: 3.5, height: 30, cap: 13, colour: 14, climb: true, turn: 1}); towerBlock(t, 0, 5, 0, 0.5) // 1 (stalk)
 * @example const t = withShape({kind: "giant", stalk: 3.5, height: 30, cap: 13, colour: 14, climb: true, turn: 1}); towerBlock(t, 0, 34, 0, 0.5) // 14 (cap)
 * @example const t = withShape({kind: "giant", stalk: 3.5, height: 30, cap: 13, colour: 14, climb: true, turn: 1}); towerBlock(t, t.ladderX, t.top, 0, 0.5) // 6 (ladder over the last step)
 */
export function towerBlock(t, dx, gy, dz, roll) {
  const r2 = dx * dx + dz * dz, r = Math.sqrt(r2);
  if (gy < 0 || r > t.cap + 0.5 || gy > capTop(t, 0) + 1) return CELL.none;
  if (t.kind === "spring") return springBlock(t, r, gy);
  if (dx === t.ladderX && dz === 0 && gy >= t.top && gy <= capTop(t, -t.ladderX) + 1) return CELL.ladder;
  if (r >= t.ringIn && r < t.ringIn + RING_WIDTH && gy < t.top) { const s = stepAt(t, dx, gy, dz); if (s) return s; }
  if (r <= Math.min(t.stalk + Math.max(0, 1 - gy / FLARE_HEIGHT) ** 2 * FLARE, t.ringIn - STEM_CLEAR) && gy < capBottom(t, Math.min(r, t.cap))) return CELL.stem; // the stalk never reaches into the step ring
  if (r <= t.cap && gy >= capBottom(t, r) && gy <= capTop(t, r)) return t.colour;
  if (r > t.ringIn + RING_WIDTH + 1 && r < t.cap - 0.5 && gy === capBottom(t, r) - 1 && roll < GILL_SHARE) return CELL.gill;
  return CELL.none;
}
/** The share of cells under a cap's underside that carry a glowing gill. */
const GILL_SHARE = 0.55;
/** The stalk stops this far inside the step ring (blocks), so a step has head room. */
const STEM_CLEAR = 0.01;

/** Pure function. The block a springy cap puts in a cell: a thin stalk and one springy cap whose middle is a step higher than its rim. */
function springBlock(t, r, gy) {
  if (r <= t.stalk && gy < t.height) return CELL.stem;
  const top = t.height + (r <= t.cap - 1 ? 1 : 0);
  return r <= t.cap && gy >= t.height && gy <= top ? CELL.spring : CELL.none;
}

/**
 * Pure function. The step of a spiral stair a cell holds: CELL.stepLow (a bottom half) or CELL.stepHigh (a top half), or 0. Step number s (0 at the foot) sits in cell
 * floor(s / 2), the low half for an even s and the high half for an odd one, so every step is half a block over the last (the player walks up half blocks without a jump).
 * The steps are numbered backwards from the last one, which lies on the west axis (angle PI): `perTurn` steps make a full turn.
 *
 * @param {{ringIn: number, perTurn: number, steps: number, turn: number}} t @param {number} dx @param {number} gy @param {number} dz
 * @returns {number}
 * @example stepAt({perTurn: 20, steps: 40, turn: 1}, -5, 19, 0) // 5 (the last step: its top half)
 * @example stepAt({perTurn: 20, steps: 40, turn: 1}, -5, 0, 0) // 0 (no step at the foot on this side)
 */
export function stepAt(t, dx, gy, dz) {
  const theta = t.turn * Math.atan2(dz, dx), q = (((Math.PI - theta) % TAU) + TAU) % TAU / (TAU / t.perTurn);
  const back = Math.floor(q + 0.5) % t.perTurn, parity = (back + 1) % 2, s = 2 * gy + parity;
  if (s < 0 || s > t.steps - 1) return CELL.none;
  const turns = (t.steps - 1 - s - back) / t.perTurn;
  return Number.isInteger(turns) && turns >= 0 ? (parity ? CELL.stepHigh : CELL.stepLow) : CELL.none;
}
const TAU = 2 * Math.PI;

/* ---------- rivers ---------- */

/** The rivers: how far from the heart each passes at its nearest (blocks), how wide its bed is (half width), how far a bank takes to reach the ground, the meander amplitude and wavelength. */
export const RIVER = {offset: [24, 34], halfWidth: 3.5, bank: 4, amp: [10, 18], wave: [90, 140]};

/**
 * Pure function. The two rivers of a lens: each a line through the heart's side that meanders. A river's centre at distance u along its axis is `offset + amp * sin(u / wave * 2 PI + phase)` to its side.
 *
 * @param {number} seed @returns {{cos: number, sin: number, offset: number, amp: number, wave: number, phase: number}[]}
 * @example rivers(1).length // 2
 */
export function rivers(seed) {
  const roll = k => rand01(hash3(seed + SALT.river, k, 0, 0)), first = roll(0) * Math.PI;
  return [0, 1].map(n => {
    const angle = n ? first + lerp(1.1, 2.0, roll(1)) : first, side = n ? -1 : 1;
    return {cos: Math.cos(angle), sin: Math.sin(angle), offset: side * lerp(RIVER.offset[0], RIVER.offset[1], roll(2 + n)), amp: lerp(RIVER.amp[0], RIVER.amp[1], roll(4 + n)), wave: lerp(RIVER.wave[0], RIVER.wave[1], roll(6 + n)), phase: roll(8 + n) * TAU};
  });
}

/**
 * Pure function. How far (blocks, across the river) a position is from the nearer river's centre line.
 *
 * @param {{heart: {cx: number, cz: number}, rivers: object[]}} world @param {number} x @param {number} z
 * @returns {number}
 * @example riverDistance({heart: {cx: 0, cz: 0}, rivers: [{cos: 1, sin: 0, offset: 20, amp: 0, wave: 100, phase: 0}]}, 5, 20) // 0
 * @example riverDistance({heart: {cx: 0, cz: 0}, rivers: [{cos: 1, sin: 0, offset: 20, amp: 0, wave: 100, phase: 0}]}, 5, 0) // 20
 */
export function riverDistance({heart, rivers: list}, x, z) {
  let best = Infinity;
  for (const r of list) {
    const u = (x - heart.cx) * r.cos + (z - heart.cz) * r.sin, v = -(x - heart.cx) * r.sin + (z - heart.cz) * r.cos, w = TAU * u / r.wave + r.phase;
    const slope = r.amp * TAU / r.wave * Math.cos(w);
    best = Math.min(best, Math.abs(v - (r.offset + r.amp * Math.sin(w))) / Math.sqrt(1 + slope * slope));
  }
  return best;
}

/* ---------- the village ---------- */

/** The village keeps the ground flat within this many blocks of the heart, easing out over the next VILLAGE_EASE. */
export const VILLAGE_FLAT = 54, VILLAGE_EASE = 14;
/** Houses: how many sites are tried on the ring, the ring's radii (blocks), the least gap between two houses, and the gap kept from a river. */
const HOUSE_SITES = 14, HOUSE_RING = [22, 46], HOUSE_GAP = 11, HOUSE_RIVER = 9;
/** A house is a hut of this inner radius and wall height, under a cap roof of this radius, whose eaves hang this far past the wall; the door is this wide and high. */
export const HOUSE = {inner: 3, wall: 4, roof: 6, doorWide: 1.6, doorHigh: 2, roofRise: 3};
/** The market stall stands this far from the heart along the tree's door side. */
const MARKET_DISTANCE = 18;
/** The stall's angle is tried this many times round the tree (the first that stands this far from a river wins). */
const MARKET_TRIES = 12, MARKET_RIVER = 10;

/**
 * Pure function. The place of the village: the tree's door angle, the market stall's cell and the house sites, all from the seed and the heart. A house site that falls in a river, near the
 * market or on another house is dropped.
 *
 * @param {{seed: number, heart: {cx: number, cz: number}, rivers: object[]}} world
 * @returns {{door: number, market: {x: number, z: number}, houses: {x: number, z: number, colour: number, face: number}[]}}
 * @example village({seed: 1, heart: {cx: 0, cz: 0}, rivers: []}).houses.length > 0 // true
 */
export function village(world) {
  const {seed, heart} = world, roll = k => rand01(hash3(seed + SALT.house, k, 0, 0));
  const doors = Array.from({length: MARKET_TRIES}, (_, n) => roll(0) * TAU + n * TAU / MARKET_TRIES);
  const stall = a => ({x: Math.round(heart.cx + Math.cos(a) * MARKET_DISTANCE), z: Math.round(heart.cz + Math.sin(a) * MARKET_DISTANCE)});
  const door = doors.find(a => riverDistance(world, stall(a).x, stall(a).z) >= MARKET_RIVER) ?? doors[0], market = stall(door), houses = [];
  for (let n = 0; n < HOUSE_SITES; n++) {
    const a = roll(1) * TAU + (n + (roll(10 + n) - 0.5) * 0.6) * TAU / HOUSE_SITES, d = lerp(HOUSE_RING[0], HOUSE_RING[1], roll(30 + n));
    const x = Math.round(heart.cx + Math.cos(a) * d), z = Math.round(heart.cz + Math.sin(a) * d);
    if (riverDistance(world, x, z) < HOUSE_RIVER || Math.hypot(x - market.x, z - market.z) < HOUSE_GAP || houses.some(h => Math.hypot(h.x - x, h.z - z) < HOUSE_GAP)) continue;
    houses.push({x, z, colour: COLOURS[Math.floor(roll(50 + n) * COLOURS.length)], face: Math.atan2(heart.cz - z, heart.cx - x)});
  }
  return {door, market, houses};
}

/**
 * Pure function. The block a house puts in a cell: wall (glow stem), a window (glowing gill), the cap roof (the house's colour), a gill under the eaves, or 0. (dx, gy, dz) is the offset from the
 * house's middle cell, gy over the floor; the door faces `face` (radians, atan2 of the step toward the heart).
 *
 * @param {{colour: number, face: number}} h @param {number} dx @param {number} gy @param {number} dz
 * @returns {number}
 * @example houseBlock({colour: 14, face: 0}, 3, 0, 0) // 0 (the doorway: east, at the floor)
 * @example houseBlock({colour: 14, face: 0}, -3, 0, 0) // 1 (a wall cell opposite the door)
 * @example houseBlock({colour: 14, face: 0}, 0, 4, 0) // 14 (the roof over the middle)
 */
export function houseBlock(h, dx, gy, dz) {
  const r = Math.hypot(dx, dz);
  if (r > HOUSE.roof + 0.5 || gy < 0 || gy > HOUSE.wall + HOUSE.roofRise) return CELL.none;
  const along = Math.atan2(dz, dx), gap = Math.abs(((along - h.face + Math.PI) % TAU + TAU) % TAU - Math.PI);
  const wallCell = r > HOUSE.inner - 0.5 && r <= HOUSE.inner + 0.7 && gy < HOUSE.wall;
  if (wallCell) {
    if (gap * r < HOUSE.doorWide && gy < HOUSE.doorHigh) return CELL.none;
    if (gy === 2 && (Math.abs(gap - Math.PI / 2) * r < 0.8)) return CELL.window;
    return CELL.stem;
  }
  const u = (r / HOUSE.roof) ** 2, top = HOUSE.wall + Math.round(HOUSE.roofRise * (1 - u)), bottom = HOUSE.wall - (r > HOUSE.inner + 0.7 ? 1 : 0);
  return gy >= bottom && gy <= top ? h.colour : CELL.none;
}

/* ---------- the ancient tree ---------- */

/** The ancient tree's numbers (blocks): the hollow's radius, the trunk's radius over the flare, the stair ring's inner radius, the chamber floor's height over the ground, the skirt's base height and radius, the crown's radius. */
export const TREE = {hollow: 5.3, trunk: 8, ring: 3.2, chamber: 44, skirt: 38, skirtRadius: 38, crown: 13, doorHigh: 3, doorWide: 1.8, chamberDoorHigh: 2, chamberRoom: 6};
/** Skirt: its top rises this much over its rim at the middle, and its underside drops this much at the rim. */
const SKIRT_RISE = 5, SKIRT_DROP = 2;
/** Crown: its top rises this much over its base at the middle, its underside drops this much at the rim. */
const CROWN_RISE = 6, CROWN_DROP = 2;

/** Pure function. The tree's trunk radius at a height and an angle: a flare at the foot, with five root buttresses. @example trunkRadius(0, 0) // 15.8 @example trunkRadius(30, 0) // 8 */
export const trunkRadius = (gy, angle) => TREE.trunk + 6 * Math.max(0, 1 - gy / 12) ** 2 + 1.8 * Math.cos(5 * angle) * Math.max(0, 1 - gy / 16);

/** The tree's stair: the last step surface is the chamber floor; the steps count and the steps in a turn. */
const TREE_STAIR = (() => { const perTurn = 2 * Math.round(Math.PI * (TREE.ring + (TREE.hollow - TREE.ring) / 2) / STEP_ARC); return {perTurn, steps: 2 * TREE.chamber, ringIn: TREE.ring, turn: 1}; })();

/**
 * Pure function. The block the ancient tree puts in a cell. (dx, gy, dz) is the offset from the tree's middle cell, gy over the ground. `door` is the angle of the doorway at the foot
 * (radians); `roll` is the cell's own roll 0..1 (gills and danglers).
 *
 * @param {number} dx @param {number} gy @param {number} dz @param {number} door @param {number} roll
 * @returns {number} a CELL kind
 * @example ancientBlock(12, 20, 0, 3, 0.5) // 0 (outside the trunk)
 * @example ancientBlock(7, 20, 0, 3, 0.5) // 8 (trunk wall)
 * @example ancientBlock(0, TREE.chamber - 1, 0, 3, 0.5) // 10 (the chamber floor)
 */
export function ancientBlock(dx, gy, dz, door, roll) {
  const r = Math.hypot(dx, dz), angle = Math.atan2(dz, dx);
  if (gy < 0 || r > TREE.skirtRadius + 0.5 || gy > TREE.chamber + TREE.chamberRoom + CROWN_RISE + 2) return CELL.none;
  const inside = r < TREE.hollow && gy < TREE.chamber + TREE.chamberRoom;
  if (inside) {
    if (gy === TREE.chamber - 1 && r < TREE.ring) return CELL.floor;
    if (r >= TREE.ring && gy < TREE.chamber) { const s = stepAt(TREE_STAIR, dx, gy, dz); if (s) return s; }
    return CELL.none;
  }
  const outer = trunkRadius(gy, angle), gapDoor = angleGap(angle, door);
  if (r <= outer + 0.5 && gy < TREE.chamber + TREE.chamberRoom) {
    if (r > TREE.hollow - 0.2 && gy < TREE.doorHigh && gapDoor * r < TREE.doorWide) return CELL.none;
    if (r > TREE.hollow - 0.2 && gy >= TREE.chamber && gy < TREE.chamber + TREE.chamberDoorHigh && angleGap(angle, door + Math.PI) * r < TREE.doorWide) return CELL.none;
    if (WINDOW_GY.includes(gy) && r > TREE.hollow - 0.2 && WINDOW_ANGLES.some(a => angleGap(angle, a + door) * r < 0.8)) return CELL.window;
    if (r <= outer) return CELL.wall;
  }
  const u = (r / TREE.skirtRadius) ** 2, skirtTop = TREE.skirt + Math.round(SKIRT_RISE * (1 - u)), skirtBottom = TREE.skirt - 1 - Math.round(SKIRT_DROP * u);
  if (gy >= skirtBottom && gy <= skirtTop) return Math.floor(r / SKIRT_BAND) % 2 ? CELL.capPink : CELL.capViolet;
  if (gy === skirtBottom - 1 && r > TREE.crown && roll < SKIRT_GILL) return CELL.gill;
  if (gy < skirtBottom && gy >= skirtBottom - 1 - dangle(roll / DANGLE_SHARE) && r > TREE.skirtRadius - DANGLE_BAND && r < TREE.skirtRadius - 1 && roll < DANGLE_SHARE) return CELL.dangler;
  const crownBase = TREE.chamber + TREE.chamberRoom, v = (r / TREE.crown) ** 2;
  if (r <= TREE.crown && gy >= crownBase - Math.round(CROWN_DROP * v) && gy <= crownBase + 1 + Math.round(CROWN_RISE * (1 - v))) return CELL.capBlue;
  if (r <= TREE.crown && r > TREE.hollow + 1 && gy === crownBase - Math.round(CROWN_DROP * v) - 1 && roll < CROWN_GILL) return CELL.gill;
  return CELL.none;
}
/** The skirt is striped in rings of this width (blocks); its underside carries a gill with this chance; its rim hangs danglers (chance, over the outer band of this width, up to this long). */
const SKIRT_BAND = 6, SKIRT_GILL = 0.3, DANGLE_SHARE = 0.2, DANGLE_BAND = 10, DANGLE_LONG = 9, CROWN_GILL = 0.5;
/** Pure function. The length of a dangler from the cell's roll (3 to DANGLE_LONG). @example dangle(0) // 3 */
const dangle = roll => 3 + Math.floor(roll * (DANGLE_LONG - 2));
/** The cells of a window in the trunk: their heights over the ground, and the angles (radians from the door) of the three. */
const WINDOW_GY = [10, 11, 22, 23, 34, 35], WINDOW_ANGLES = [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6];

/** Pure function. The smallest angle between two directions (radians). @example angleGap(0.1, 2 * Math.PI) // about 0.1 */
export const angleGap = (a, b) => Math.abs(((a - b + Math.PI) % TAU + TAU) % TAU - Math.PI);
