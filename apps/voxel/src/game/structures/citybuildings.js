/**
 * Buildings of the Lantern City district: glass towers with a lobby, an elevator and a purpose for every floor (towerlife.js); the Galleria mall with
 * working escalators and themed shops; the Great Lantern on its plaza; city parks. All draw into a local frame (u, v, y).
 */
import {ID, FACING_NAMES} from "../blocks.js";
import {makeFrame, stairId, slabId, townBoardId} from "./kit.js";
import {SHOP_LOOK} from "./townparts.js";
import {drawLamp} from "./buildings.js";
import {drawShaft, SIDE} from "../elevator/shaft.js";
import {planFloors, directoryLines, drawFloor, drawRoofGarden, FLOOR_KINDS} from "./towerlife.js";
import {drawCabinetRow, rowCells} from "../arcade/place.js";
import {Y_MAX} from "./kit.js";

/** Blocks between two floor plates of a tower or the mall, and the highest y a building reaches (the world lid is 127). */
export const STOREY = 5, TOP_LIMIT = 118;
/** Spacing of mullions (piers between window panes) along a glass wall. */
const MULLION = 4;
/** The lobby shop and bookshelves run along the east end of the back wall from this u (the lift takes the middle), and the directory is this many signs high. */
const SHOP_FROM = SIDE + 1, DIRECTORY_SIGNS = 2;
/** Height of the doorways in tower and mall walls. */
const DOOR_HEIGHT = 3;
const FACING_LETTER = ["n", "e", "s", "w"];
const SALT = 7700;
/** Cabinets in the arcade row of the mall (a cell between each), and the multiplier that turns a mall's position into the seed of its row. */
const ARCADE_CABINETS = 4, ARCADE_SEED_STEP = 31;
/** The cabinets stand at u = 7 (the east glass); the walk in front of them is u = 6, and a visitor starts at its north end (v = -4, south of the shop booths that fill v -7..-5), next to the first cabinet (v = -3). */
const ARCADE_WALK_U = 6, ARCADE_WALK_V = -4, ARCADE_CABINET_U = 7, ARCADE_LAST_V = 3;

/**
 * Pure function. Where a visitor stands to see the arcade of a mall centred at (bx, bz) on ground L: on the first floor, in the walk between the atrium rail and the
 * cabinets, looking south down the row (yaw is pi, as a yaw of 0 looks north).
 *
 * @example mallArcadeView(100, 50, 60).z // 46.5
 * @example mallArcadeView(100, 50, 60).y // 66
 */
export const mallArcadeView = (bx, bz, L) => ({
  x: bx + ARCADE_WALK_U + 0.5, y: L + STOREY + 1, z: bz + ARCADE_WALK_V + 0.5, yaw: Math.PI, pitch: 0.05,
  focus: {at: [bx + ARCADE_CABINET_U + 0.5, L + STOREY + 2, bz + ARCADE_LAST_V + 0.5], size: 2}, // the far cabinet
});

/** Pure function. Id of an escalator step (kind "up" or "down") whose slope rises toward a world facing. @example escalatorId("up", 0) === ID.escup_stair_n */
export const escalatorId = (kind, facing) => ID[`esc${kind}_stair_${FACING_LETTER[facing]}`];

/** Pure function. How many floors a tower of a wanted height may have at ground level L without passing TOP_LIMIT. @example floorsFor(60, 20) // 11 */
export const floorsFor = (L, wanted) => Math.max(2, Math.min(wanted, Math.floor((TOP_LIMIT - L) / STOREY)));

/** Command. Writes a frame-relative sub-frame turned `turns` quarter turns, centred on local (u, v) of `f`. */
export const subFrame = (b, f, u, v, turns) => makeFrame(b, f.wx(u, v), f.wz(u, v), (f.rot + turns) & 3);

/**
 * Command. A glass tower: pier-and-glass shell with windows that are lit by what each floor is used for, a lobby open to three streets with a directory and a lift, a
 * floor plate on every storey with the elevator shaft through them, a purpose for every floor (towerlife.js), a lit ceiling, and a roof garden with a viewpoint.
 *
 * @param {object} gen - terrain generator (hashAt for the lit windows)
 * @param {object} f - frame centred on the tower
 * @param {{L: number, hw: number, floors: number, pier: string, shop: (string|null), seed: number}} s - L ground y, hw half width, floors storeys, pier block key, lobby shop theme or null, seed of the tower
 */
export function drawTower(gen, f, s) {
  const {L, hw, floors} = s, top = L + STOREY * floors, pier = ID[s.pier], inner = hw - 1, plan = planFloors(s.seed, floors), vBack = hw - 1;
  f.fill(-hw, L, -hw, hw, L, hw, ID.terrazzo);
  f.fill(-inner, L + 1, -inner, inner, top, inner, 0, id => id !== 0);
  for (let k = 1; k <= floors; k++) f.fill(-hw, L + STOREY * k, -hw, hw, L + STOREY * k, hw, ID.polished);
  // shell: pier or glass column on every perimeter cell, a band of piers at every floor plate
  for (let t = -hw; t <= hw; t++) for (const [u, v] of [[t, -hw], [t, hw], [-hw, t], [hw, t]]) {
    if (!f.inside(u, v)) continue;
    const isPier = (Math.abs(u) === hw && Math.abs(v) === hw) || ((Math.abs(v) === hw ? u : v) + hw) % MULLION === 0 || (u === 0 && v === hw);
    f.fill(u, L + 1, v, u, top - 1, v, isPier ? pier : ID.glass_tower);
    if (!isPier) for (let k = 0; k < floors; k++) {
      const lit = FLOOR_KINDS[plan[k].kind].lit;
      for (const dy of [2, 3]) {
        const y = L + STOREY * k + dy;
        if (gen.hashAt(f.wx(u, v), y, f.wz(u, v), SALT) % 100 < lit) f.set(u, y, v, ID.window_lit);
      }
    }
    for (let k = 1; k < floors; k++) f.set(u, L + STOREY * k, v, pier);
  }
  // lobby doorways on the front and both sides (the back wall is the lift's)
  for (const [u0, v0, u1, v1] of [[-1, -hw, 1, -hw], [-hw, -1, -hw, 1], [hw, -1, hw, 1]]) {
    f.fill(u0, L + 1, v0, u1, L + DOOR_HEIGHT, v1, 0);
    f.fill(u0, L + DOOR_HEIGHT + 1, v0, u1, L + DOOR_HEIGHT + 1, v1, pier);
  }
  // the doors: a revolving door on the front, sliding glass doors east and west
  f.mb("door_revolving", -1, L + 1, -hw - 1, 0, {corner: true});
  f.mb("door_auto", -hw, L + 1, -1, 3, {corner: true}); f.fill(-hw, L + 1, 1, -hw, L + DOOR_HEIGHT, 1, pier); f.fill(-hw, L + 3, -1, -hw, L + 3, 0, ID.glass_tower);
  f.mb("door_auto", hw, L + 1, -1, 1, {corner: true}); f.fill(hw, L + 1, 1, hw, L + DOOR_HEIGHT, 1, pier); f.fill(hw, L + 3, -1, hw, L + 3, 0, ID.glass_tower);
  if (f.hitsLocal(-inner, -inner, inner, inner)) {
    // ceiling lights
    for (let k = 1; k <= floors; k++) for (let u = -inner + 1; u < inner; u += MULLION) for (let v = -inner + 1; v < inner; v += MULLION) f.set(u, L + STOREY * k, v, ID.lumen);
    // lobby: reception desk and clerk, a shop in some towers (on the east side), the directory on the lift's west wall
    for (let u = -2; u <= 2; u++) f.set(u, L + 1, -inner + 3, u % 2 ? ID.crate : ID.workbench);
    f.spawn("gnome", 0, L + 1, -inner + 4);
    if (s.shop) {
      const look = SHOP_LOOK[s.shop];
      for (let u = inner; u >= SHOP_FROM; u--) { f.set(u, L + 1, hw - 3, ID[look.counter[(u + hw) % look.counter.length]]); f.set(u, L + 1, hw - 1, ID[look.shelf]); }
      f.spawn("gnome", SHOP_FROM + 1, L + 1, hw - 2, {shop: s.shop});
    } else for (let u = inner; u >= SHOP_FROM; u--) f.fill(u, L + 1, hw - 1, u, L + 2, hw - 1, ID.bookshelf);
    // a purpose for every upper floor
    for (let k = 1; k < floors; k++) drawFloor(f, plan[k], L + STOREY * k, {inner, seed: s.seed});
    drawDirectory(f, plan, L, vBack, inner);
    // roof: parapet, corner lamps, a lamp mast, then the garden
    f.fill(-hw, top + 1, -hw, hw, top + 1, hw, ID.stone_wall); f.fill(-inner, top + 1, -inner, inner, top + 1, inner, 0);
    for (const [u, v] of [[-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]]) f.set(u, top + 2, v, ID.lumen);
    f.fill(-inner + 1, top + 1, -inner + 1, -inner + 1, top + 6, -inner + 1, ID.fence); f.set(-inner + 1, top + 7, -inner + 1, ID.lantern);
    drawRoofGarden(f, top, {inner, seed: s.seed});
    if (s.crown) drawCrown(f, top, inner, s.crown);
  }
  drawShaft(f, {cu: 0, vBack, L, step: STOREY, count: floors, pier});
}

/** Blocks kept free under the highest block a structure may write (kit.js Y_MAX): a crown stops here. */
const CROWN_HEADROOM = 2;

/**
 * Command. The crown of a tower (variety295): masts, a water tank or a beacon on the corners of the roof that the garden leaves free (the front-right and back-right corners; the lamp mast
 * stands front-left). The height is cut so the top stays under kit.js Y_MAX.
 *
 * @param {object} f - frame centred on the tower
 * @param {number} top - y of the roof plate
 * @param {number} inner - half width of the open floor
 * @param {{kind: string, mast: number}} crown - skyline.js crownOf
 */
function drawCrown(f, top, inner, crown) {
  const y = top + 1, room = Y_MAX - CROWN_HEADROOM - y, c = inner - 1;
  const mast = (u, v, h) => { const n = Math.min(h, room); if (n >= 1) { f.fill(u, y, v, u, y + n - 1, v, ID.fence); f.set(u, y + n, v, ID.lantern); } };
  if (crown.kind === "mast") mast(c, -c, crown.mast);
  else if (crown.kind === "twin") { mast(c, -c, crown.mast); mast(c, c, Math.max(MAST_TWIN_MIN, crown.mast - MAST_TWIN_DROP)); }
  else if (crown.kind === "beacon") { mast(c, -c, crown.mast); const n = Math.min(crown.mast, room); if (n >= 3) f.set(c, y + Math.floor(n / 2), -c, ID.lumen); }
  else if (crown.kind === "tank" && room >= TANK_ROOM) {
    for (const [u, v] of [[c, c], [c - 1, c], [c, c - 1], [c - 1, c - 1]]) { f.fill(u, y, v, u, y + 2, v, ID.fence); f.set(u, y + 3, v, ID.barrel); f.set(u, y + 4, v, ID.barrel); }
    f.set(c, y + 5, c, ID.lantern);
  }
}
/** The shorter mast of a pair of twin masts is this much lower (not below MAST_TWIN_MIN); a water tank needs this many blocks of room (3 legs, 2 barrels, a lantern). */
const MAST_TWIN_DROP = 3, MAST_TWIN_MIN = 3, TANK_ROOM = 6;

/**
 * Command. The directory of a tower: three signs one above the other on the west rail wall of the lift, listing every floor.
 *
 * @param {object} f - frame
 * @param {Array<{kind: string}>} plan - the tower's floors
 * @param {number} L - ground y
 * @param {number} vBack - v of the back row of the lift cab
 * @param {number} inner - half width of the open floor
 */
function drawDirectory(f, plan, L, vBack, inner) {
  const lines = directoryLines(plan), per = Math.ceil(lines.length / DIRECTORY_SIGNS), face = FACING_NAMES[f.face(3)], u = -(SIDE + 1), v = vBack - 1;
  for (let i = 0; i < DIRECTORY_SIGNS; i++) {
    const y = L + DIRECTORY_SIGNS - i;
    f.set(u, y, v, ID[`sign_wall_${face}`]);
    f.spawn("@prop", u, y, v, {prop: "sign_text", lines: lines.slice(i * per, (i + 1) * per)});
  }
}

/** Command. A shop booth against a wall: shelves on the wall, a storekeeper, a counter and a striped awning. Frame front at v = 0 faces the aisle; 7 wide. */
function drawBooth(f, y, theme) {
  const look = SHOP_LOOK[theme], [ca, cb] = look.awning;
  for (let u = -3; u <= 3; u++) {
    f.fill(u, y + 1, 0, u, y + 2, 0, ID[look.shelf]);
    f.set(u, y + 1, 2, ID[look.counter[(u + 3) % look.counter.length]]);
    for (const v of [2, 3]) f.set(u, y + 4, v, ID[`fluff_${Math.abs(u) % 2 === 0 ? ca : cb}`]);
  }
  f.spawn("gnome", 0, y + 1, 1, {shop: theme});
}

/**
 * Command. One escalator flight of STOREY steps: an up lane and a down lane side by side, steps rising toward local facing `face` from
 * (v0, y0), a brick wedge under every step and a rail beside each lane. The down lane carries its rider the other way (see blocks.js).
 *
 * @param {object} f - frame
 * @param {number} up - u of the up lane (one block wide)
 * @param {number} down - u of the down lane
 */
function drawFlight(f, up, down, v0, y0, face) {
  const step = [[0, -1], [1, 0], [0, 1], [-1, 0]][face][1], lo = Math.min(up, down), hi = Math.max(up, down);
  for (let k = 0; k < STOREY; k++) {
    const v = v0 + step * k;
    for (const [u, kind] of [[up, "up"], [down, "down"]]) {
      f.fill(u, y0 - 1, v, u, y0 + k - 1, v, ID.basalt_brick);
      f.set(u, y0 + k, v, escalatorId(kind, f.face(face)));
      f.fill(u, y0 + k + 1, v, u, y0 + k + 3, v, 0, id => id !== 0);
    }
    for (const u of [lo - 1, lo + 1, hi - 1, hi + 1].filter(u => u !== up && u !== down)) { f.fill(u, y0 - 1, v, u, y0 + k, v, ID.basalt_brick); f.set(u, y0 + k + 1, v, ID.fence); }
  }
}

/**
 * Command. The Galleria: a three-floor glass mall, 17 x 17, around an open atrium. Two escalator flights (each an up lane and a down lane)
 * join the floors, shops with storekeepers line the north and south walls, doors open on the east and west streets.
 *
 * Floors: ground at L, plates at L + 5 and L + 10, glass roof at L + 15. The atrium void in the plates is u -4..4, v -1..3. West flight: ground to
 * first floor, rising north; east flight: first to second floor, rising south. Walk around the north gallery from one flight to the other.
 *
 * @param {object} b - column builder
 * @param {object} f - frame centred on the block centre
 * @param {{L: number, pier: string, themes: string[]}} s - ground y, pier block key, shop themes (cycled)
 */
export function drawMall(b, f, s) {
  const {L} = s, W = 8, pier = ID[s.pier], FLOORS = 3, top = L + STOREY * FLOORS, VOID = [-4, -1, 4, 3];
  f.fill(-W, L, -W, W, L, W, ID.tile_checker);
  f.fill(-W + 1, L + 1, -W + 1, W - 1, top, W - 1, 0, id => id !== 0);
  for (let k = 1; k < FLOORS; k++) {
    const y = L + STOREY * k;
    f.fill(-W, y, -W, W, y, W, ID.terrazzo); f.fill(VOID[0], y, VOID[1], VOID[2], y, VOID[3], 0);
    for (let u = VOID[0] - 1; u <= VOID[2] + 1; u++) for (const v of [VOID[1] - 1, VOID[3] + 1]) f.set(u, y + 1, v, ID.fence);
    for (let v = VOID[1]; v <= VOID[3]; v++) for (const u of [VOID[0] - 1, VOID[2] + 1]) f.set(u, y + 1, v, ID.fence);
  }
  for (let t = -W; t <= W; t++) for (const [u, v] of [[t, -W], [t, W], [-W, t], [W, t]]) {
    f.fill(u, L + 1, v, u, top - 1, v, (t + W) % MULLION === 0 ? pier : ID.glass_tower);
    f.set(u, top, v, pier);
  }
  for (let u = -W + 1; u < W; u++) for (let v = -W + 1; v < W; v++) f.set(u, top, v, (u + W) % MULLION === 0 || (v + W) % MULLION === 0 ? pier : ID.glass_tower);
  // a wide automatic door in the middle of the east and west walls (four cells with the fixed panes; a glass transom over it)
  for (const [side, facing] of [[-W, 3], [W, 1]]) {
    f.fill(side, L + 1, -2, side, L + DOOR_HEIGHT, 1, 0); f.fill(side, L + DOOR_HEIGHT + 1, -2, side, L + DOOR_HEIGHT + 1, 1, pier);
    f.fill(side, L + 3, -2, side, L + 3, 1, ID.glass_tower);
    f.mb("door_auto_wide", side, L + 1, -2, facing, {corner: true});
  }
  for (const [u, v] of [[-4, 3], [4, 3], [-4, -1], [4, -1]]) { f.set(u, L + 1, v, ID.stone_wall); f.set(u, L + 2, v, ID.flower_sunpoppy); }
  for (let k = 0; k < FLOORS; k++) for (let u = -W + 2; u < W; u += MULLION * 2) for (const v of [-W + 2, W - 2]) f.set(u, L + STOREY * (k + 1), v, ID.lumen);
  let n = 0;
  for (let k = 0; k < FLOORS; k++) for (const [turns, v] of [[0, -W + 1], [2, W - 1]]) for (const u of [-4, 4]) {
    drawBooth(subFrame(b, f, u, v, turns), L + STOREY * k, s.themes[n++ % s.themes.length]);
  }
  drawCabinetRow(f, L + STOREY + 1, rowCells([W - 1, -3], [0, 1], ARCADE_CABINETS, 2), 3, f.ox * ARCADE_SEED_STEP + f.oz); // an arcade on the first floor: cabinets along the east glass, a cell apart, fronts to the atrium (arcade/)
  drawFlight(f, -3, -2, 3, L + 1, 0);
  drawFlight(f, 2, 3, -1, L + 1 + STOREY, 2);
  // the rails of the plate edges stop at the landings
  for (const u of [-3, -2, 2, 3]) f.set(u, L + STOREY + 1, -2, 0);
  for (const u of [2, 3]) f.set(u, L + STOREY * 2 + 1, 4, 0);
  drawLamp(f, -W - 1, L, 3); drawLamp(f, W + 1, L, -3);
}

/**
 * Command. The Great Lantern: a round paved plaza with a fountain and benches, and the lantern itself, a chalk tower with a glowing
 * lantern room that the whole district grew around. The dark shrine stands on an altar at its foot.
 *
 * @param {object} f - frame centred on the plaza
 * @param {number} L - ground y
 * @param {number} height - tower height above the ground
 */
export function drawGreatLantern(f, L, height) {
  const R = 9;
  for (let u = -R; u <= R; u++) for (let v = -R; v <= R; v++) {
    const d = Math.hypot(u, v);
    if (d > R) continue;
    f.set(u, L, v, Math.floor(d) % 2 ? ID.polished : ID.chalk_brick);
    f.fill(u, L + 1, v, u, L + 4, v, 0, id => id !== 0);
  }
  f.fill(-3, L, -3, 3, L + 1, 3, ID.chalk_brick); f.fill(-2, L + 2, -2, 2, L + 2, 2, ID.chalk_brick);
  for (const [face, du, dv] of [[2, 0, -4], [0, 0, 4], [1, -4, 0], [3, 4, 0]]) for (let t = -1; t <= 1; t++) f.set(du ? du : t, L + 1, dv ? dv : t, stairId("chalk_brick", f.face(face)));
  f.fill(-1, L + 3, -1, 1, L + height, 1, ID.chalk_brick);
  for (let y = L + 6; y < L + height - 6; y += 6) for (const [u, v] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) f.set(u, y, v, ID.window_lit);
  const room = L + height - 5;
  f.fill(-2, room, -2, 2, room + 5, 2, ID.window_lit); f.fill(-1, room + 1, -1, 1, room + 4, 1, ID.lumen);
  for (const [u, v] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) f.fill(u, room, v, u, room + 5, v, ID.chalk_brick);
  f.fill(-2, room + 6, -2, 2, room + 6, 2, ID.chalk_brick); f.fill(-1, room + 7, -1, 1, room + 7, 1, slabId("chalk_brick"));
  f.fill(0, room + 8, 0, 0, room + 11, 0, ID.fence); f.set(0, room + 12, 0, ID.lantern);
  // the altar with the dark shrine, and water at the corners
  f.set(0, L + 1, 6, ID.chalk_brick); f.set(0, L + 2, 6, ID.shrine_dark);
  for (const [u, v] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) { f.set(u, L + 1, v, ID.stone_wall); f.set(u, L + 2, v, ID.lantern); }
  for (const [u, v] of [[-4, 4], [4, 4], [-4, -4], [4, -4]]) f.set(u, L, v, ID.water_8);
  f.spawn("gnome", 3, L + 1, 6); f.spawn("gnome", -3, L + 1, 7);
  f.set(0, L + 1, -7, townBoardId(f.face(2))); // the notice board of the city, on the north side of the plaza facing the lantern (shops/boardblock.js)
}

/** Command. A city garden block: lawn, a water basin, benches and flowers (use the block frame, 17 wide). */
export function drawCityGarden(b, f, L, seed) {
  f.fill(-8, L, -8, 8, L, 8, ID.grass); f.fill(-8, L + 1, -8, 8, L + 12, 8, 0, id => id !== 0);
  f.fill(-2, L, -2, 2, L, 2, ID.stone_brick); f.fill(-1, L, -1, 1, L, 1, ID.water_8); f.set(0, L + 1, 0, ID.moonlamp);
  for (let u = -8; u <= 8; u++) for (let v = -8; v <= 8; v++) {
    const h = cityHash(seed, u, v);
    if (h < 14 && Math.hypot(u, v) > 3) f.set(u, L + 1, v, [ID.flower_sunpoppy, ID.flower_bluebell, ID.flower_pinkwhorl][h % 3]);
    else if (h < 30 && Math.hypot(u, v) > 3) f.set(u, L + 1, v, ID.tallgrass);
  }
  for (const [u, v, face] of [[0, -4, 2], [0, 4, 0], [-4, 0, 1], [4, 0, 3]]) f.set(u, L + 1, v, stairId("oak_planks", f.face(face)));
  for (const [u, v] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) drawLamp(f, u, L, v);
}

/** Pure function. A small hash of a seed and two offsets, 0..99. @example cityHash(1, 2, 3) < 100 // true */
export const cityHash = (seed, u, v) => (((seed + u * 73856093) ^ (v * 19349663)) >>> 0) % 100;
