/**
 * Demos of the Tardis: the box on the grass of the home world (walk up to the door and it opens), and the console room from the inside.
 * Both are the same kind of world: an ordinary world with the box already in its saved edits (the way a flight puts it there: boxes.js writeBox). The second starts the visitor in the box's console
 * room, which lies in a far region of that same world (site.js), with the box's interior number saved in the world's Tardis registry (registry.js).
 */
import {terrainFor} from "../places.js";
import {SEA} from "../constants.js";
import {writeBox, boxDoor, centreOf, KIND_LARGE} from "./boxes.js";
import {SPOTS} from "./plan.js";
import {Registry} from "./registry.js";
import {toWorld} from "./site.js";

/** The sample world of every demo, how far (blocks) the visitor starts from the box, and the sample hour. */
const SAMPLE = "penguin", START_DISTANCE = 7, TIME = 0.3;
/** The box stands on level dry ground: every cell of a square this wide (blocks), and this much further toward the visitor, is within FLAT of the middle's height and above the sea by DRY. */
const PAD = 5, FLAT = 1, DRY = 2, SEARCH_RADIUS = 60;

/**
 * Query (pure of its arguments). The nearest cell to the origin whose surroundings are level dry ground: the box stands on it and the visitor starts START_DISTANCE south of it.
 *
 * @param {{surfaceY: Function}} terrain
 * @returns {[number, number]} [x, z]
 */
export function flatSpot(terrain) {
  for (let r = 0; r <= SEARCH_RADIUS; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const y = terrain.surfaceY(dx, dz);
    if (y <= SEA + DRY) continue;
    let level = true;
    for (let z = dz - PAD; z <= dz + START_DISTANCE + 1 && level; z++) for (let x = dx - PAD; x <= dx + PAD && level; x++) level = Math.abs(terrain.surfaceY(x, z) - y) <= FLAT;
    if (level) return [dx, dz];
  }
  throw new Error("tardis demo: no level dry ground near the origin of the sample world");
}
/** What the visitor has: the box itself, to put down anywhere. */
const KIT = [[KIND_LARGE, 1]];
/** How far ahead (blocks) of the visitor the demo's subject is, and how big and near it must be. */
const SUBJECT = {within: 14, size: 3};

/** Query (memoised). The spec of the outside demo: the box in the saved edits, the visitor a few blocks in front of its door. */
function outside() {
  const terrain = terrainFor(SAMPLE), [bx, bz] = flatSpot(terrain), by = terrain.surfaceY(bx, bz) + 1, edits = new Map();
  const box = {x: bx, y: by, z: bz, f: 2, kind: KIND_LARGE}, c = centreOf(box), door = boxDoor(box).c; // the door faces south: the visitor stands START_DISTANCE south of it
  writeBox(edits, box, true);
  const py = terrain.surfaceY(Math.floor(c.x), Math.floor(door[2] + START_DISTANCE)) + 1;
  return {name: "The Tardis", seed: SAMPLE, mode: "creative", time: TIME, edits, give: KIT, box, player: {x: c.x, y: py, z: door[2] + START_DISTANCE, yaw: 0, pitch: 0}, subject: {at: [c.x, by + 2.5, c.z], ...SUBJECT}};
}

/** Query (memoised). The spec of the inside demo: the same world, the visitor at the console of the box's interior. */
function inside() {
  const o = outside(), reg = new Registry(), k = reg.idOf(o.box), [x, y, z] = toWorld(k, [INSIDE.x, INSIDE.y, INSIDE.z]);
  return {name: "Inside the Tardis", seed: SAMPLE, mode: "creative", time: TIME, edits: o.edits, tardis: reg.toJSON(), player: {x, y, z, yaw: INSIDE.yaw, pitch: 0, spawn: [x, y, z]}, subject: {at: toWorld(k, [0.5, INSIDE.y + 1, 0.5]), ...SUBJECT}};
}

const INSIDE = SPOTS.console;
export const DEMOS = [
  {
    id: "tardis", name: "The Tardis", icon: "mdi:phone-classic",
    blurb: "A blue police box on the grass. It looks too small for anyone to stand in. Walk up to the door and it opens onto a white hall with a six-sided console, a glass column, a scanner and a lever that sends the box somewhere else.",
    get spec() { const o = outside(); return {name: o.name, seed: o.seed, mode: o.mode, time: o.time, edits: o.edits, give: o.give, player: o.player}; },
    get subject() { return outside().subject; },
  },
  {
    id: "tardis_inside", name: "Inside the Tardis", icon: "mdi:clock-time-eight-outline",
    blurb: "The console room: round lights in white walls, a console with levers and dials, a time rotor rising and falling, and corridors to a library, a wardrobe, a workshop and more. Pull the big lever.",
    get spec() { const o = inside(); return {name: o.name, seed: o.seed, mode: o.mode, time: o.time, edits: o.edits, tardis: o.tardis, player: o.player}; },
    get subject() { return inside().subject; },
  },
];
