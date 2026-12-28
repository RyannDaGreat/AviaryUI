/**
 * The stope of each level: the worked-out room at the end of the crosscut, painted after the level's theme (themes.js: coal and rubble at the top, wet clay with a pump, a flooded
 * copper stope, hot basalt with a lava pit, a gold reef under scaffolds, a hollow of crystals at the bottom). The room is x -42..-26, z -16..-8 (offsets), floor F, four blocks of air;
 * the cart line runs up its middle at x = -34 and is never built over. Every painter is a Command that writes into the column of `w` (mineshaft/draw.js `writer`).
 */
import {B} from "../mineshaft/draw.js";
import {hash3, rand01} from "../noise.js";
import {STOPE} from "./layout.js";
import {themeOf} from "./themes.js";

/** Cells either side of the cart line that stay clear of everything painted here (the miner stands beside the line at the face). */
const CLEAR = 1;
/** Hash salt of the crystal and rubble scatter. */
const SALT = 9715;

/** Pure function. Whether an offset (x, z) of the room lies within CLEAR cells of the cart line. @example onLine(-34, -10) // true @example onLine(-40, -10) // false */
export const onLine = (x, z) => Math.abs(x - STOPE.x) <= CLEAR && z <= -2;

/** Command. Writes `id` over the cells of a room rectangle [x0, z0, x1, z1] at heights y0..y1 that are off the cart line. */
function patch(w, [x0, z0, x1, z1], y0, y1, id, only) {
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (!onLine(x, z)) w.fill(x, y0, z, x, y1, z, id, only);
}

/** Command. Level 1: a fall of rubble in the north-west corner, coal dust on the floor, a gas pocket cut into the roof with a safety lamp standing under it. */
function coalSeam(w, kit, F) {
  patch(w, [-42, -16, -40, -14], F + 1, F + 2, B.rubble);
  patch(w, [-31, -16, -26, -15], F, F, B.coal_ore);
  w.fill(-30, F + 5, -12, -28, F + 5, -10, 0); // the pocket where the gas gathers
  w.set(-29, F + 1, -11, B.lantern);
}

/** Command. Level 2: puddles on the clay floor and a pump house at the east end with a boiler, a pipe up to the roof and a sump of water beside it. */
function clayAndIron(w, kit, F) {
  for (const [x, z] of [[-40, -12], [-39, -12], [-39, -11], [-37, -9], [-30, -14], [-29, -14]]) w.set(x, F, z, B.water_8);
  w.fill(-29, F + 1, -11, -27, F + 3, -9, B.iron_plate);
  w.fill(-28, F + 1, -10, -28, F + 2, -10, 0); // the house is hollow, a window of air to see the boiler by
  w.set(-28, F + 1, -10, B.boiler_vent);
  w.fill(-27, F + 1, -14, -27, F + 4, -14, B.brass_pipe);
  w.set(-26, F, -14, B.water_8);
}

/** Command. Level 3: the stope is a lake with the cart line on a plank causeway across it and a stone jetty at each side. */
function copperFlood(w, kit, F) {
  patch(w, [-41, -15, -36, -9], F, F, B.water_8);
  patch(w, [-32, -15, -27, -9], F, F, B.water_8);
  for (let z = -15; z <= -9; z++) w.fill(STOPE.x, F, z, STOPE.x, F, z, B.oak_planks); // the causeway under the line
  w.set(-42, F + 1, -16, B.barrel); w.set(-41, F + 1, -16, B.crate);
}

/** Command. Level 4: a pit of lava off the line (one block deep, in the west of the room), veins of magma in the north wall, and steam vents in the floor. */
function hotRock(w, kit, F) {
  patch(w, [-41, -14, -37, -11], F, F, B.lava_8);
  for (const [x, z] of [[-40, -9], [-30, -9], [-28, -13], [-31, -15]]) w.set(x, F, z, B.steam_vent);
  for (let x = -42; x <= -26; x += 2) if (!onLine(x, -17)) w.fill(x, F + 1, -17, x, F + 3, -17, B.magmarock);
  patch(w, [-27, -15, -26, -14], F + 1, F + 2, B.magmarock);
}

/** Command. Level 5: a scaffold gallery over the north-east of the room with a ladder, planks on top, and the loose rock hung over the reef. */
function goldReef(w, kit, F) {
  w.fill(-30, F + 1, -15, -27, F + 3, -12, B.scaffold);
  w.fill(-30, F + 3, -15, -27, F + 3, -12, B.oak_planks);
  w.fill(-30, F + 1, -13, -30, F + 3, -13, B.oak_planks); // the post the ladder leans on
  w.fill(-31, F + 1, -13, -31, F + 3, -13, B.ladder_w);
  w.fill(-27, F + 1, -9, -27, F + 2, -9, B.crate);
  patch(w, [-41, -15, -38, -13], F + 3, F + 4, B.marble); // loose rock hanging from the roof over the reef
}

/** Command. Level 6: crystals up out of the floor in clusters, a geode in the west side (a shell round a crystal) and glowing crystal in the roof. */
function gemHollow(w, kit, F) {
  const crystals = [B.crystal_violet, B.crystal_azure, B.crystal_jade];
  for (let z = -15; z <= -9; z++) for (let x = -42; x <= -26; x++) {
    if (onLine(x, z)) continue;
    const r = rand01(hash3(kit.seed + SALT, kit.cx + x, F, kit.cz + z));
    if (r < 0.12) w.fill(x, F + 1, z, x, F + 1 + (r < 0.03 ? 1 : 0), z, crystals[Math.floor(r * 100) % crystals.length]);
  }
  w.fill(-41, F + 1, -13, -39, F + 3, -11, B.geode_shell);
  w.set(-40, F + 2, -12, B.crystal_violet);
  w.set(-40, F + 4, -10, B.crystal_azure);
}

/** The painters by level (the first is level 1). */
const PAINTERS = [coalSeam, clayAndIron, copperFlood, hotRock, goldReef, gemHollow];

/** Command. The stope of level i (floor y F): its theme's painter, and the creatures of the level in the two ends of the room. */
export function paintStope(w, kit, i, F) {
  PAINTERS[i - 1](w, kit, F);
  const [west, east] = themeOf(i).creatures;
  w.spawn(west, -39, F + 1, -10); w.spawn(east, -29, F + 1, -10);
}
