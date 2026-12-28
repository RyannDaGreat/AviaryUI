/**
 * The shape of the Flooded Cathedral (nooks2.js, cathedral.js): one pure function of a cell of the building's own frame, `cathedralCell(u, v, h)`.
 *
 * The frame: `u` runs along the nave from the west tower (u -51) through the nave (-36 .. -1), the crossing and transept (0 .. 11), the chancel (12 .. 30) to the apse (30 ..
 * 38); `v` runs across it (0 is the middle line, the building is mirror symmetric: a = |v|); `h` is the height over the nave pavement (the first air cell over it is 0).
 * Every cell is one of the NONE (outside, plain cavern), AIR (inside, an opening), a solid kind (WALL, FLOOR, PIER, RIB, FOUND, STAIR) or a window (GLASS + hue).
 *
 * The vessels (nave, aisle, chancel, apse, transept) are cross sections made once at load: the AIR of each is drawn from a pointed arch, and its solid is the
 * shell round the air (every cell within WALL_THICK of air). Along the nave the section is cut: the arcade (pointed arches between piers every BAY blocks), the
 * clerestory windows over it, the aisle windows, and flying buttresses outside (a pier, and a strut that rises to the nave wall). Under the pavement lies the crypt, a hall
 * of squat piers with niches for tombs, reached by a stair from the nave. At the west end stands the tower: a hollow shaft, a belfry with louvres, a stepped spire,
 * and a rose window in its west face. A causeway runs out west from the tower's door across the lake.
 */

/** Kinds a cell can have. GLASS is the base of the six window hues (GLASS + hue). */
export const NONE = 0, AIR = 1, WALL = 2, FLOOR = 3, PIER = 4, RIB = 5, FOUND = 6, STAIR = 7, QUAY = 8, GATE = 9, GLASS = 16, HUES = 6;

/** Cells between two piers of the arcade, and the thickness of every wall and shell (blocks). */
export const BAY = 6, WALL_THICK = 2;
/** Nave: half width of the air (blocks, to the face of the wall), the height where the vault springs, and the radius of its pointed arch. */
const NAVE = {half: 6.5, spring: 16, radius: 15}, ARCADE_TOP = 8, ARCADE = {half: 2, radius: 5};
/** Aisle: its air runs from AISLE.from to AISLE.to (blocks from the middle line); the roof is AISLE.roof high next to the arcade and falls one block per two outward. */
const AISLE = {from: 9, to: 12, roof: 12};
/** Where the vessels lie along u: the nave's west wall, the crossing and transept, the apse centre, the tower, the transept arm's end. */
export const WEST_WALL = -38, CROSSING = [0, 11], APSE_C = 30, TOWER = {from: -51, to: -37, half: 7}, ARM_A = 24, ARM_END = 26;
/** The air of the nave's last bay before the crossing (u of the last aisle cell) and the first cell of the chancel's raised floors. */
const AISLE_END = -1, CHANCEL_FROM = 12;
/** Crypt: the cells of its air (h), its footprint (u range, half width), the stair (u range, half width), pier rows and niche depth. */
const CRYPT = {air: [-9, -3], u: [-30, 28], half: 5, pierA: [2, 3], niche: [6, 7], nicheH: [-9, -6]}, STAIR_U = [-10, -2], STAIR_HALF = 1;
/** Tower: the interior half width, ladder shaft, the belfry floor (h) and its louvre heights, the top of the walls and the spire's rate of shrinking (blocks of height per block of width). */
const TOWER_AIR = {half: 5, from: -49, to: -39}, BELFRY = {floor: 30, louvre: [32, 37], top: 40}, SPIRE_RATE = 1.5;
/** The rose window of the tower: its middle height and radius; the great windows of the transept ends. */
const ROSE = {h: 20, r: 4.6}, ARM_ROSE = {h: 17, r: 4.2};
/** Windows: lancet heights of the clerestory, the aisle, the apse. */
const CLERESTORY = [13, 18], AISLE_WINDOW = [3, 8], APSE_WINDOW = [5, 17];
/** The flying buttresses: the outer pier (blocks from the middle line, width), its top, the strut's height at the wall and the blocks it falls over the aisle. */
const BUTTRESS = {pier: [19, 20], top: 22, strut: 21, fall: 6, span: 10};
/**
 * The vault under the apse, shut by the crypt gate in the crypt's east end: the gate's u and its opening (half width a, heights h), the passage behind it (to u), the room's u range, half width and heights.
 * The organ's hymn (HYMN) opens the gate: the apse windows show it, one hue each, from the south.
 */
export const VAULT = {gate: 29, door: {a: 1, h: [-9, -5]}, passage: 30, room: {u: [31, 36], a: 3, h: [-9, -4]}};
/** The hymn: the hue (0..HUES - 1, the organ key and the window) of each of the apse's six windows, from the south (v < 0) to the north. */
export const HYMN = [3, 0, 4, 1, 5, 2];

/** The causeway: it runs west from the tower, this wide (half), and ends this far out; its top is this height (h): just over the water (the lake surface is h 2). */
const CAUSEWAY = {half: 2, to: -140, top: 3};
/** The floor of the chancel: the first u of each step up, and the height of the dais (h). Water stands at h 2, so the last steps are wet and the dais is knee deep. */
const STEPS = [14, 17], DAIS = 2;
/** Deepest and highest cells the building reaches (h): the foundation under the lake and the top of the spire. */
export const H_MIN = -16, H_MAX = 52;

/**
 * Pure function. Height over the spring of a pointed (two centre) arch at a distance `t` from its axis, or -1 outside it.
 *
 * @param {number} t - blocks from the axis @param {number} half - half width of the opening @param {number} radius - radius of the two arcs
 * @returns {number}
 * @example pointed(0, 6.5, 15).toFixed(1) // "12.4"
 * @example pointed(6.5, 6.5, 15) // 0
 * @example pointed(7, 6.5, 15) // -1
 */
export function pointed(t, half, radius) {
  const a = Math.abs(t);
  return a > half ? -1 : Math.sqrt(Math.max(0, radius * radius - (a - half + radius) ** 2));
}

/**
 * Pure function. A cross section made from the air alone: `air(a, h)` says whether the cell (a blocks from the middle line, h high) is air, and the section is AIR for those,
 * WALL for every other cell within WALL_THICK of air (a square distance), NONE else. a runs 0 .. aMax, h from hMin to hMax.
 *
 * @param {(a: number, h: number) => boolean} air @param {number} aMax @param {number} hMin @param {number} hMax
 * @returns {{kind: (a: number, h: number) => number, top: number[]}} kind of a cell (NONE outside the table); `top[a]` the highest solid or air h in column a (-Infinity when none)
 * @example section((a, h) => a === 0 && h === 0, 3, -2, 2).kind(1, 0) // 2
 * @example section((a, h) => a === 0 && h === 0, 3, -2, 2).kind(0, 0) // 1
 * @example section((a, h) => a === 0 && h === 0, 3, -2, 2).kind(3, 0) // 0
 */
export function section(air, aMax, hMin, hMax) {
  const W = aMax + 1, H = hMax - hMin + 1, grid = new Uint8Array(W * H), at = (a, h) => a < 0 || a >= W || h < hMin || h > hMax ? 0 : grid[a * H + h - hMin];
  for (let a = 0; a < W; a++) for (let h = hMin; h <= hMax; h++) if (air(a, h)) grid[a * H + h - hMin] = AIR;
  const out = grid.slice();
  for (let a = 0; a < W; a++) for (let h = hMin; h <= hMax; h++) {
    if (grid[a * H + h - hMin]) continue;
    let near = false;
    for (let da = -WALL_THICK; da <= WALL_THICK && !near; da++) for (let dh = -WALL_THICK; dh <= WALL_THICK && !near; dh++) near = at(Math.abs(a + da), h + dh) === AIR;
    if (near) out[a * H + h - hMin] = WALL;
  }
  const top = Array.from({length: W}, (_, a) => { let t = -Infinity; for (let h = hMin; h <= hMax; h++) if (out[a * H + h - hMin]) t = h; return t; });
  return {kind: (a, h) => a < 0 || a >= W || h < hMin || h > hMax ? NONE : out[a * H + h - hMin], top};
}

/** Pure function. The first solid height over the nave's air at a blocks from the middle line (the vault). @example naveCeiling(0) // 28 */
export const naveCeiling = a => NAVE.spring + Math.floor(pointed(a, NAVE.half, NAVE.radius));
/** Pure function. The first solid height over the aisle's air at a (its roof falls outward). @example aisleCeiling(9) // 12 @example aisleCeiling(12) // 11 */
export const aisleCeiling = a => AISLE.roof - Math.floor((a - AISLE.from) / 2);

const naveAir = (a, h) => h >= 0 && a <= 6 && h < naveCeiling(a);
const aisleAir = (a, h) => h >= 0 && a >= AISLE.from && a <= AISLE.to && h < aisleCeiling(a);
/** The section of the nave with its aisles, and of the single vessel (chancel, crossing, apse) without them. */
const WITH_AISLES = section((a, h) => naveAir(a, h) || aisleAir(a, h), 20, -WALL_THICK, 32);
const SINGLE = section(naveAir, 20, -WALL_THICK, 32);
/** The transept (an arm is a nave on its side, a little lower): its section is indexed by the distance from the middle of the crossing, in 0 .. 5 for its air. */
const ARM = {half: 5.5, spring: 14, radius: 12}, ARM_MIDDLE = (CROSSING[0] + CROSSING[1]) / 2;
const ARM_SECTION = section((a, h) => h >= 0 && a <= 5 && h < ARM.spring + Math.floor(pointed(a, ARM.half, ARM.radius)), 8, -WALL_THICK, 32);

/** Pure function. The index of a cell along the transept's section: blocks from its middle, in 0 .. 5 (the two middle cells share 0). @example armOffset(5) // 0 @example armOffset(0) // 5 */
export const armOffset = u => Math.floor(Math.abs(u - ARM_MIDDLE));
/** The first and last u whose cells belong to a transept arm (its air and its walls). */
const ARM_U = [CROSSING[0] - WALL_THICK, CROSSING[1] + WALL_THICK];

/**
 * Pure function. The floor height (h of the first air cell) of the chancel at u: the nave's level, then the steps, then the dais.
 *
 * @param {number} u @returns {number}
 * @example floorAt(0) // 0
 * @example floorAt(15) // 1
 * @example floorAt(20) // 2
 */
export const floorAt = u => u >= STEPS[1] ? DAIS : u >= STEPS[0] ? 1 : 0;

/** Pure function. The first air height of the crypt stair at u (a flight that falls one block per block eastward), or null outside it. @example stairFloor(-10) // -1 @example stairFloor(-2) // -9 @example stairFloor(0) // null */
export const stairFloor = u => u >= STAIR_U[0] && u <= STAIR_U[1] ? -(u - STAIR_U[0]) - 1 : null;

/** Pure function. Whether a cell of the nave's side walls (a 7 or 8) is a pier column: u mod BAY in 0, 1. @example isPierColumn(-30) // true @example isPierColumn(-27) // false */
export const isPierColumn = u => ((u % BAY) + BAY) % BAY < 2;

/**
 * Pure function. The window of a cell of a wall column: lancets two wide in the bays between piers (u mod BAY in 3, 4), in heights [lo, hi] with a pointed top.
 * Returns the hue index (0..HUES - 1) or -1.
 *
 * @param {number} u @param {number} h @param {number[]} range - [lowest, highest] h of the window @returns {number}
 * @example lancet(-27, 15, [13, 18]) >= 0 // true
 * @example lancet(-27, 20, [13, 18]) // -1
 * @example lancet(-30, 15, [13, 18]) // -1 (a pier)
 */
export function lancet(u, h, range) {
  const m = ((u % BAY) + BAY) % BAY;
  if ((m !== 3 && m !== 4) || h < range[0] || h > range[1]) return -1;
  return (((Math.floor(u / BAY)) % HUES) + HUES) % HUES;
}

/** Pure function. Whether a cell of an opening of the arcade (the arch between two piers): a is 7 or 8. @example arcadeOpen(-27, 5) // true @example arcadeOpen(-30, 5) // false @example arcadeOpen(-27, 12) // false */
export function arcadeOpen(u, h) {
  const m = ((u % BAY) + BAY) % BAY;
  if (m < 2) return false;
  const t = m - 3.5, top = ARCADE_TOP + Math.floor(pointed(t, ARCADE.half, ARCADE.radius));
  return h >= 0 && h < top;
}

/**
 * Pure function. The hue of a rose window cell: rings and spokes. `x`, `y` are blocks from its middle (x along the wall). Returns a hue or -1 outside it.
 *
 * @param {number} x @param {number} y @param {number} radius @returns {number}
 * @example rose(0, 0, 4.6) >= 0 // true (the hub)
 * @example rose(6, 0, 4.6) // -1
 */
export function rose(x, y, radius) {
  const d = Math.hypot(x, y);
  if (d > radius) return -1;
  if (d < 1.2) return 1; // the amber hub
  const spoke = Math.floor(((Math.atan2(y, x) + Math.PI) / (2 * Math.PI)) * 8 + 0.5) % 8;
  return d > radius - 1.1 ? (spoke % 2 ? 3 : 4) : (spoke + (d > 2.6 ? 1 : 0)) % HUES;
}

/** Pure function. The hue of an apse lancet: one hue per window (6 of them, by the angle, in the order of HYMN). @example apseWindow(-1.3, 6) // 3 (the southmost window) @example apseWindow(1, 4) // -1 (under the windows) */
export function apseWindow(angle, h) {
  if (h < APSE_WINDOW[0] || h > APSE_WINDOW[1]) return -1;
  const deg = (angle * 180) / Math.PI, bin = Math.floor((deg + 90) / 30);
  const inBin = (deg + 90) - bin * 30;
  return inBin > 9 && inBin < 21 && bin >= 0 && bin < HYMN.length ? HYMN[bin] : -1;
}

/**
 * Pure function. Whether a cell of the building's footprint (every cell of it, from the foundation up to the pavement, is solid but for the crypt): the nave and aisles,
 * the transept arms, the apse, the tower. @example footprint(-20, 10) // true @example footprint(-20, 20) // false
 */
export function footprint(u, v) {
  const a = Math.abs(v);
  if (u >= TOWER.from && u <= TOWER.to) return a <= TOWER.half;
  if (u >= WEST_WALL - 0 && u <= APSE_C) return a <= (AISLE.to + WALL_THICK) || (u >= CROSSING[0] - 1 && u <= CROSSING[1] + 1 && a <= ARM_END);
  return u > APSE_C && Math.hypot(u - APSE_C, a) <= NAVE.half + WALL_THICK + 0.5;
}

/** Pure function. Whether a cell is crypt air: the hall under the nave, the niches in its sides, the stair, minus the piers of its rows. */
function cryptCell(u, a, h) {
  if (h < CRYPT.air[0] || h > CRYPT.air[1]) return NONE;
  const stairH = stairFloor(u);
  if (stairH !== null && a <= STAIR_HALF && h >= stairH) return AIR;
  if (u < CRYPT.u[0] || u > CRYPT.u[1]) return NONE;
  if (a <= CRYPT.half) return isPierColumn(u) && a >= CRYPT.pierA[0] && a <= CRYPT.pierA[1] ? PIER : AIR;
  if (a >= CRYPT.niche[0] && a <= CRYPT.niche[1] && h <= CRYPT.nicheH[1] && !isPierColumn(u)) return AIR;
  return NONE;
}

/**
 * Pure function. Whether a belfry wall cell is a louvre (an opening 3 wide, with a pointed head, in the middle of each of the four faces).
 *
 * @param {number} du - u from the tower's middle @param {number} v @param {number} h
 * @returns {boolean}
 * @example louvre(0, 7, 33) // true (the north face's middle)
 * @example louvre(5, 7, 33) // false
 * @example louvre(0, 7, 37) // false (above the pointed head)
 */
export function louvre(du, v, h) {
  const northSouth = Math.abs(v) > Math.abs(du), along = northSouth ? du : v;
  return Math.abs(along) <= 1 && h <= BELFRY.louvre[1] - 1 + Math.floor(pointed(along, 1.5, 3) / 2);
}

/** Pure function. The tower: a hollow shaft with a belfry, a spire and a rose window and a door in the west face. Returns a kind or NONE (outside it). */
function towerCell(u, a, h, v) {
  if (u < TOWER.from || u > TOWER.to || a > TOWER.half) return NONE;
  const mid = (TOWER.from + TOWER.to) / 2;
  if (h >= BELFRY.top) { // the spire: a stepped pyramid, solid
    const s = TOWER.half - Math.floor((h - BELFRY.top) / SPIRE_RATE);
    return s >= 0 && a <= s && Math.abs(u - mid) <= s ? WALL : NONE;
  }
  const inside = a <= TOWER_AIR.half && u >= TOWER_AIR.from && u <= TOWER_AIR.to;
  if (u <= TOWER.from + 1 && h >= 0) { // the west face: the door, the rose
    if (a <= 1 && h < 7 + Math.floor(pointed(a, 1.5, 3))) return AIR;
    const hue = rose(v, h - ROSE.h, ROSE.r);
    if (hue >= 0) return GLASS + hue;
  }
  if (u >= WEST_WALL && a <= 3 && h >= 0 && h < 8 + Math.floor(pointed(a, 3.5, 7))) return AIR; // the great arch into the nave
  if (!inside && h >= BELFRY.louvre[0] && h <= BELFRY.louvre[1] && louvre(u - mid, v, h)) return AIR;
  if (inside) {
    if (h >= BELFRY.floor && h < BELFRY.floor + WALL_THICK) return a >= 4 && u === TOWER_AIR.to ? AIR : FLOOR; // the hatch above the ladder
    return h >= 0 ? AIR : h === -1 ? FLOOR : FOUND;
  }
  return h >= H_MIN ? WALL : NONE;
}

/**
 * Pure function. What a cell of the building is. `h` below the pavement is the foundation and the crypt; above it the vessels, the tower and the buttresses.
 *
 * @param {number} u - along the nave, from the tower (west) to the apse (east) @param {number} v - across it @param {number} h - over the pavement
 * @returns {number} NONE, AIR, WALL, FLOOR, PIER, RIB, FOUND, STAIR, QUAY or GLASS + hue
 * @example cathedralCell(-20, 0, 0) // 1 (air in the nave)
 * @example cathedralCell(-20, 0, -1) // 2 (the pavement is wall)
 * @example cathedralCell(-20, 40, 0) // 0 (outside)
 */
export function cathedralCell(u, v, h) {
  const a = Math.abs(v);
  if (h > H_MAX || h < H_MIN || a > 30 || u < CAUSEWAY.to || u > APSE_C + 10) return NONE;
  if (u < TOWER.from) return a <= CAUSEWAY.half && h <= CAUSEWAY.top ? QUAY : NONE;
  const tower = towerCell(u, a, h, v);
  if (tower !== NONE) return tower;
  if (u <= TOWER.to) return NONE;
  const under = h < 0 ? foundation(u, v, a, h) : NONE;
  if (under !== NONE) return under;
  return h < 0 ? NONE : body(u, v, a, h);
}

/** Pure function. The vault: the gate in the crypt's east end, the passage behind it and the room. NONE elsewhere. @example vaultCell(29, 0, -7) // 9 (the gate) @example vaultCell(33, 0, -7) // 1 (the room) @example vaultCell(33, 0, -2) // 0 (not the vault) */
function vaultCell(u, a, h) {
  if (u === VAULT.gate && a <= VAULT.door.a && h >= VAULT.door.h[0] && h <= VAULT.door.h[1]) return GATE;
  if (u === VAULT.passage && a <= VAULT.door.a && h >= VAULT.door.h[0] && h <= VAULT.door.h[1]) return AIR;
  const r = VAULT.room;
  return u >= r.u[0] && u <= r.u[1] && a <= r.a && h >= r.h[0] && h <= r.h[1] ? AIR : NONE;
}

/** Pure function. A cell under the pavement: the crypt, its piers and stair, else the foundation of the footprint, else NONE. */
function foundation(u, v, a, h) {
  const c = cryptCell(u, a, h);
  const vault = vaultCell(u, a, h);
  if (vault !== NONE) return vault;
  if (c === AIR || c === PIER) return c;
  if (!footprint(u, v)) return NONE;
  const stairH = stairFloor(u);
  if (stairH !== null && a <= STAIR_HALF && h === stairH - 1) return STAIR;
  return h === -1 ? FLOOR : FOUND;
}

/** Pure function. A cell of a transept arm (air, shell and the great window of its end), or NONE. */
function armCell(u, a, h) {
  if (u < ARM_U[0] || u > ARM_U[1] || a > ARM_END) return NONE;
  const idx = armOffset(u), k = ARM_SECTION.kind(idx, h);
  if (a <= ARM_A) return k === AIR || k === WALL ? k : NONE;
  if (h > ARM_SECTION.top[idx] || idx > 7) return NONE;
  const hue = u >= CROSSING[0] && u <= CROSSING[1] ? rose(u - ARM_MIDDLE, h - ARM_ROSE.h, ARM_ROSE.r) : -1;
  return hue >= 0 ? GLASS + hue : WALL;
}

/** Pure function. A cell of the main vessel (nave and aisles, crossing, chancel, apse): the section kind at its distance from the middle line, or from the apse's centre. */
function vesselCell(u, a, h) {
  if (u < WEST_WALL) return NONE;
  if (u > APSE_C) return SINGLE.kind(Math.round(Math.hypot(u - APSE_C, a)), h);
  const k = (u <= AISLE_END ? WITH_AISLES : SINGLE).kind(a, h);
  return (u === WEST_WALL || u === WEST_WALL + 1) && k === AIR ? WALL : k; // the west wall closes the nave
}

/** Pure function. A cell of the building from the pavement up: vessels, arcade, windows, transept and apse, buttresses. */
function body(u, v, a, h) {
  const arm = armCell(u, a, h), vessel = vesselCell(u, a, h);
  if (arm === AIR || vessel === AIR) return h < floorAt(u) ? FLOOR : AIR;
  if (arm >= GLASS) return arm;
  if (arm === WALL || vessel === WALL) return wallCell(u, v, a, h);
  return outside(u, a, h);
}

/** Pure function. A solid cell of the shell: apply the cuts (arcade arches, windows, piers) to it. */
function wallCell(u, v, a, h) {
  if (a === 7 || a === 8) {
    if (u >= WEST_WALL + 2 && u <= AISLE_END && arcadeOpen(u, h)) return AIR;
    if (u >= WEST_WALL + 2 && u <= APSE_C && h >= CLERESTORY[0] && h <= CLERESTORY[1]) { const hue = lancet(u, h, CLERESTORY); if (hue >= 0) return GLASS + hue; }
    if (h < ARCADE_TOP + 3 && isPierColumn(u) && u <= AISLE_END) return PIER;
  }
  if (a === 13 || a === 14) {
    if (u >= WEST_WALL + 2 && u <= AISLE_END) { const hue = lancet(u, h, AISLE_WINDOW); if (hue >= 0) return GLASS + (hue + 3) % HUES; }
  }
  if (u > APSE_C) {
    const r = Math.hypot(u - APSE_C, a);
    if (r > 6.5 && r < 9) { const hue = apseWindow(Math.atan2(v, u - APSE_C), h); if (hue >= 0) return GLASS + hue; }
  }
  if (h >= naveCeiling(Math.min(a, 6)) && a <= 6 && isPierColumn(u)) return RIB;
  return WALL;
}

/** Pure function. A cell outside the vessels' own shell: the buttresses (piers and struts), the arm windows and the apse's. NONE where nothing stands. */
function outside(u, a, h) {
  const bay = isPierColumn(u);
  if (u >= WEST_WALL + 2 && u <= APSE_C - 4 && bay && !(u >= CROSSING[0] - 1 && u <= CROSSING[1] + 1)) {
    const aisled = u <= AISLE_END, outer = aisled ? BUTTRESS.pier : [13, 14], pierTop = aisled ? BUTTRESS.top : 22;
    if (a >= outer[0] && a <= outer[1]) return h <= pierTop - (a === outer[1] ? 0 : 0) ? WALL : (a === outer[0] && h <= pierTop + 2 ? WALL : NONE);
    const span = outer[0] - 9;
    if (a >= 9 && a < outer[0]) {
      const s = BUTTRESS.strut - Math.round(((a - 9) * (aisled ? BUTTRESS.fall : 2)) / span);
      if (h === s || h === s - 1) return WALL;
    }
  }
  return NONE;
}
