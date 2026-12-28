/**
 * The surface camp of the Mine Shaft Colony: smelter with a chimney, company store, bunkhouse, winch house, the ore bin at the foot of the headframe, the scales where the
 * buyer weighs ingots, lamp posts, and the people who work there and below (spawn records with a `colony` extra that colony.js turns into jobs). A pure function of the plan's kit.
 */
import {tunnelOf, CAMP, DOORS, SHAFT, LEVELS, HALL, floorOf, colonyPoints} from "./layout.js";
import {B, writer} from "./draw.js";
import {ruleApplies} from "../signs/rule.js";

/** Wall height of every camp building (air rows), and the chimney's height over the smelter floor. */
const WALL_HEIGHT = 4, CHIMNEY_HEIGHT = 11;
/** Rows of the doors (they are gaps two high) and the row of the windows. */
const DOOR_ROWS = 2, WINDOW_ROW = 2;
/** Spacing of the windows along a wall, and of the lamp posts along the camp's paths. */
const WINDOW_STEP = 4;

/** Command. A building: plank floor, walls, flat roof, air inside, doors cut in the walls, windows. `rect` is the footprint including the walls (offsets), `door` a rectangle in a wall. */
function building(w, rect, S, wall, door) {
  const [x0, z0, x1, z1] = rect, top = S + WALL_HEIGHT;
  w.fill(x0, S, z0, x1, S, z1, B.oak_planks);
  w.fill(x0, S + 1, z0, x1, top, z1, wall);
  w.fill(x0 + 1, S + 1, z0 + 1, x1 - 1, top, z1 - 1, 0);
  w.fill(x0, top + 1, z0, x1, top + 1, z1, B.oak_planks);
  for (let x = x0 + 2; x < x1 - 1; x += WINDOW_STEP) for (const z of [z0, z1]) w.set(x, S + WINDOW_ROW, z, B.glass);
  for (let z = z0 + 2; z < z1 - 1; z += WINDOW_STEP) for (const x of [x0, x1]) w.set(x, S + WINDOW_ROW, z, B.glass);
  w.fill(door[0], S + 1, door[1], door[2], S + DOOR_ROWS, door[3], 0);
}

/** Command. The smelter: a stone hall with the forge, a kiln, the hopper crates that hold ore, shelves for ingots, and a chimney over the forge. */
function smelter(w, S) {
  building(w, CAMP.smelter, S, B.stone_brick, DOORS.smelter);
  w.set(-20, S + 1, -4, B.forge); w.set(-25, S + 1, -4, B.kiln); w.set(-23, S + 1, -4, B.anvil);
  w.set(-20, S + 1, -1, B.crate); w.set(-20, S + 2, -1, B.crate); // the hopper: ore waits here for the forge
  for (let x = -26; x <= -22; x++) w.set(x, S + 1, 3, B.crate);
  w.set(-24, S + 2, 3, B.barrel);
  w.fill(-26, S + WALL_HEIGHT + 1, -4, -26, S + CHIMNEY_HEIGHT, -4, B.stone_brick);
  w.fill(-26, S + 1, -4, -26, S + WALL_HEIGHT, -4, B.stone_brick);
  w.set(-23, S + WALL_HEIGHT, 0, B.hang_lantern);
}

/** Command. The company store: a counter across the room, shelves behind it, crates and barrels on the customer's side, a sign over the door. */
function store(w, S) {
  building(w, CAMP.store, S, B.oak_planks, DOORS.store);
  for (let x = -3; x <= 1; x++) w.set(x, S + 1, 18, B.counter_oak);
  for (let x = -5; x <= 5; x += 2) w.set(x, S + 1, 23, B.bookshelf), w.set(x, S + 2, 23, B.bookshelf);
  for (const x of [-6, 6]) { w.set(x, S + 1, 17, B.crate); w.set(x, S + 1, 18, B.barrel); }
  w.set(0, S + WALL_HEIGHT, 17, B.hang_lantern); w.set(0, S + WALL_HEIGHT, 21, B.hang_lantern);
  if (!ruleApplies(w.b.era)) w.set(-2, S + WALL_HEIGHT, 14, B.sign_wall_n); // its words were a random town sign (defaults.js); later worlds put none (signs/rule.js)
}

/** Command. The bunkhouse: two rows of cots, a lantern, a crate at the foot of each bed. */
function bunkhouse(w, S) {
  building(w, CAMP.bunk, S, B.oak_planks, DOORS.bunk);
  for (let x = -26; x <= -18; x += 2) { w.set(x, S + 1, -21, B.cot); w.set(x, S + 1, -14, B.cot); }
  w.set(-18, S + WALL_HEIGHT, -17, B.hang_lantern);
}

/** Command. The winch house: the drum on its axle that pays out the skip's rope, a workbench, a lantern. */
function winchHouse(w, S) {
  building(w, CAMP.winch, S, B.oak_planks, DOORS.winch);
  w.fill(14, S + 1, -12, 18, S + 1, -12, B.oak_log); w.fill(14, S + 2, -12, 18, S + 2, -12, B.oak_log);
  w.set(13 + 1, S + 1, -13, B.fence); w.set(18, S + 1, -13, B.fence);
  w.set(18, S + 1, -9, B.workbench);
  w.set(16, S + WALL_HEIGHT, -10, B.hang_lantern);
}

/** Command. The ore bin at the foot of the headframe: a plank trough with the heap the skip tips into. */
function oreBin(w, S) {
  const [x0, z0, x1, z1] = CAMP.bin;
  w.fill(x0, S + 1, z0, x1, S + 2, z1, B.oak_planks);
  w.fill(x0 + 1, S + 1, z0 + 1, x1 - 1, S + 2, z1 - 1, 0);
  w.fill(x0 + 1, S + 1, z0 + 1, x1 - 1, S + 1, z1 - 1, B.coal_ore);
  w.set(x0 + 1, S + 2, 0, B.iron_ore);
}

/** Command. The scales: an iron plate on a post with a crate to its side; the buyer weighs ingots there. */
function scales(w, S) {
  const [x0, z0, x1, z1] = CAMP.scales;
  w.fill(x0, S + 1, z0, x0, S + 1, z0, B.fence); w.set(x0, S + 2, z0, B.iron_plate); w.set(x1, S + 1, z1, B.crate);
}

/** Command. Lamp posts along the paths between the buildings. */
function lamps(w, S) {
  for (const [x, z] of [[-12, 6], [12, 6], [-12, -6], [12, -6]]) w.set(x, S + 1, z, B.lamp_post);
}

/** Command. The whole camp. */
export function drawCamp(b, kit) {
  const w = writer(b, kit.cx, kit.cz), S = kit.S;
  smelter(w, S); store(w, S); bunkhouse(w, S); winchHouse(w, S); oreBin(w, S); scales(w, S); lamps(w, S);
}

/** A colony gnome comes only while the player is within the depth of the mine (a cave far above or below does not wake it): mobs.js `reachY`. */
const REACH_Y = LEVELS.step * LEVELS.count + 8;

/** The people of the camp: role, the level (0 for the surface) and where they begin (a key of colonyPoints' surface or levels). Miners are one per level. */
export const ROLES = ["miner", "hoist", "carter", "smelter", "keeper", "buyer", "foreman"];

/**
 * Query. The people of a site: [{kind, x, y, z, colony}] as spawn records (gnomes). `colony` carries what colony.js needs to rebuild the site's points: {cx, cz, S, seed, role, level}.
 *
 * @param {{cx: number, cz: number, S: number, seed: number, lens: number[][]}} kit
 * @returns {object[]}
 * @example peopleOf({cx: 0, cz: 0, S: 80, seed: 1, lens: [[20, 20], [20, 20], [20, 20]]}).map(p => p.colony.role).join() // "miner,miner,miner,hoist,carter,smelter,keeper,buyer,foreman"
 */
export function peopleOf(kit) {
  const {cx, cz, S, seed} = kit, pts = colonyPoints(cx, cz, kit.lens.map(l => l[0])), extra = {cx, cz, S, seed};
  const miners = pts.levels.map((lv, i) => {
    const level = i + 1, t = tunnelOf(cx, cz, kit.lens[i][0], -1);
    return {kind: "gnome", x: t.xm + 0.5, y: floorOf(S, level) + 1, z: t.zEnd + 0.5, colony: {...extra, role: "miner", level}};
  });
  const at = (role, [x, z], y = S + 1) => ({kind: "gnome", x, y, z, colony: {...extra, role, level: 0}}), s = pts.surface;
  return [...miners, at("hoist", s.winch), at("carter", s.binStand), at("smelter", s.forge), at("keeper", s.counter), at("buyer", s.scales), at("foreman", s.foremanStart)];
}

/** Command. Writes the people into the column as spawn records. */
export function drawPeople(b, kit) {
  for (const p of peopleOf(kit)) b.spawn(p.kind, p.x, p.y, p.z, {colony: p.colony, reachY: REACH_Y});
}
