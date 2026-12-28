/**
 * Shared drawing helpers of the military places: region palettes, block lookups, rectangular buildings, walls of bars, sandbag walls, watch
 * towers, and the plan wrapper that turns a draw function into a structure plan with a levelled pad and a list of vehicles.
 * All drawing is in a frame (`makeFrame`): local u runs east, v runs south, y is world height; with rot 0 the front of a place faces -z.
 */
import {ID} from "../blocks.js";
import {BIOME} from "../biomes.js";
import {furnKey} from "../furniture/blockdefs.js";
import {levelTerrain, discTarget, makeFrame, rotateOffset, ladderOnPost, turnFacing} from "../structures/kit.js";
import {HULL, SANDBAG} from "./blockdefs.js";

/**
 * Region palettes. Every block of a place comes from here, so the same plan is olive concrete in the woods, sandstone in the dunes and white brick on
 * the frost shelf. Keys are block keys.
 */
export const PALETTES = {
  forest: {wall: "concrete", wall2: "concrete_dark", floor: "concrete_panel", roof: "iron_plate", yard: "gravel", tent: "fluff_green", bags: SANDBAG.forest, hull: HULL.forest, trim: "plaster_green"},
  desert: {wall: "sandstone_brick", wall2: "sandstone", floor: "sandstone", roof: "sandstone", yard: "sand", tent: "fluff_orange", bags: SANDBAG.desert, hull: HULL.desert, trim: "plaster_orange"},
  snow: {wall: "snow_brick", wall2: "concrete_dark", floor: "concrete_panel", roof: "iron_plate", yard: "packedsnow", tent: "fluff_white", bags: SANDBAG.snow, hull: HULL.snow, trim: "plaster_gray"},
};

/** Biomes that switch the palette to the desert or the snow set; every other biome is forest. */
const DESERT_BIOMES = [BIOME.MESA, BIOME.DUNES, BIOME.SAVANNA, BIOME.OASIS], SNOW_BIOMES = [BIOME.FROST, BIOME.TAIGA, BIOME.PEAKS];

/**
 * Pure function. The palette name of a biome id.
 *
 * @example paletteOfBiome(BIOME.DUNES) // "desert"
 * @example paletteOfBiome(BIOME.FROST) // "snow"
 * @example paletteOfBiome(BIOME.WOODS) // "forest"
 */
export const paletteOfBiome = biome => DESERT_BIOMES.includes(biome) ? "desert" : SNOW_BIOMES.includes(biome) ? "snow" : "forest";

/** Query. Block id of a key. Throws for a key that is not a block. */
export function idOf(key) {
  const id = ID[key];
  if (id === undefined) throw new Error(`military: unknown block "${key}"`);
  return id;
}

/** Query. Block id of a furniture piece facing a local facing in a frame (0 n, 1 e, 2 s, 3 w). */
export const furn = (f, key, localFacing = 0) => idOf(furnKey(key, f.face(localFacing)));

/** Local facing (0 n, 1 e, 2 s, 3 w) that points away from a wall: the outward direction of each side of a rectangle. */
export const OUT = {n: 0, e: 1, s: 2, w: 3};

/**
 * Command. A rectangular building: floor, four walls with windows, a flat roof and a door, interior cleared.
 *
 * @param {object} f - frame
 * @param {number} L - ground level (the floor is at L, walls start at L + 1)
 * @param {object} o
 * @param {number} o.u0 @param {number} o.v0 @param {number} o.u1 @param {number} o.v1 - outer corners, inclusive
 * @param {number} [o.h] - wall height
 * @param {string} o.wall @param {string} o.floor @param {string} o.roof - block keys
 * @param {{side: string, at: number, key?: string}[]} [o.doors] - side "n"|"e"|"s"|"w", `at` the cell along that wall
 * @param {boolean} [o.windows] - glass panes every third cell
 */
export function building(f, L, {u0, v0, u1, v1, h = 4, wall, floor, roof, doors = [], windows = true, glass = "glass"}) {
  f.fill(u0, L, v0, u1, L, v1, idOf(floor));
  f.fill(u0, L + 1, v0, u1, L + h, v1, 0, id => id !== 0);
  for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
    const edge = u === u0 || u === u1 || v === v0 || v === v1;
    if (!edge) continue;
    const along = u === u0 || u === u1 ? v - v0 : u - u0, corner = (u === u0 || u === u1) && (v === v0 || v === v1);
    const lit = windows && !corner && along % 3 === 1;
    for (let y = L + 1; y <= L + h; y++) f.set(u, y, v, idOf(lit && (y === L + 2 || y === L + 3) ? glass : wall));
  }
  f.fill(u0, L + h + 1, v0, u1, L + h + 1, v1, idOf(roof));
  for (const d of doors) {
    const [u, v] = d.side === "n" ? [d.at, v0] : d.side === "s" ? [d.at, v1] : d.side === "w" ? [u0, d.at] : [u1, d.at];
    f.fill(u, L + 1, v, u, L + h, v, idOf(wall));
    f.fill(u, L + 1, v, u, L + 2, v, 0);
    f.mb(d.key ?? "door_iron", u, L + 1, v, OUT[d.side]);
  }
}

/** Command. A wall of bars (a fence) along a rectangle's border: cage bars three high, with gaps where `gap(u, v)` says so. */
export function fenceRing(f, L, {u0, v0, u1, v1, height = 3, key = "cage_bars", gap = () => false}) {
  for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
    if ((u !== u0 && u !== u1 && v !== v0 && v !== v1) || gap(u, v)) continue;
    f.set(u, L, v, idOf("gravel"));
    f.fill(u, L + 1, v, u, L + height, v, idOf(key));
  }
}

/** Command. A low wall of sandbags: `height` bags high along a straight line from (u0, v0) to (u1, v1) (one axis). */
export function sandbagWall(f, L, pal, u0, v0, u1, v1, height = 2) {
  f.fill(Math.min(u0, u1), L + 1, Math.min(v0, v1), Math.max(u0, u1), L + height, Math.max(v0, v1), idOf(pal.bags));
}

/** Command. A watch tower: four legs, a platform with rails, a roof on posts, a ladder on its own post and a lamp. `face` is the local facing of the ladder side. */
export function watchTower(f, L, pal, u, v, face = 0) {
  const top = L + 6;
  for (const [du, dv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.fill(u + du, L + 1, v + dv, u + du, top, v + dv, idOf("iron_plate"));
  f.fill(u - 1, top, v - 1, u + 1, top, v + 1, idOf("iron_grating"));
  for (let du = -1; du <= 1; du++) for (let dv = -1; dv <= 1; dv++) {
    if (du === 0 && dv === 0) continue;
    if (Math.abs(du) + Math.abs(dv) === 1) f.set(u + du, top + 1, v + dv, idOf("cage_bars"));
  }
  for (const [du, dv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.fill(u + du, top + 1, v + dv, u + du, top + 3, v + dv, idOf("iron_plate"));
  f.fill(u - 1, top + 4, v - 1, u + 1, top + 4, v + 1, idOf(pal.roof));
  f.set(u, top + 3, v, idOf("lantern"));
  f.set(u, top + 1, v, idOf("ammo_crate"));
  const [du, dv] = [[0, -2], [2, 0], [0, 2], [-2, 0]][face];
  ladderOnPost(f, u + du, v + dv, L + 1, top, face, idOf("iron_plate"));
}

/** Blocks inside the pad edge where the Places menu puts a visitor, and how far down (radians) the visitor looks. */
const VIEW_INSET = 2, VIEW_PITCH = -0.08;

/** Pure function. Heading (radians, 0 faces -z) of a local facing in a frame turned `rot` quarter turns. @example headingOf(0, 0) // 0 */
export const headingOf = (localFacing, rot) => -turnFacing(localFacing, rot) * Math.PI / 2;

/**
 * Query. A structure plan of one military place.
 *
 * @param {object} gen
 * @param {object} o
 * @param {string} o.kind - plan kind ("army_camp", ...) @param {string} o.name - label
 * @param {number} o.x @param {number} o.z @param {number} o.L @param {number} o.rot
 * @param {number} o.reach - blocks from the middle to the farthest edge of the pad (rect half size) @param {number} o.pad - radius of the flat pad
 * @param {string} o.palette
 * @param {(f: object, b: object, ctx: {L: number, pal: object, rot: number, x: number, z: number}) => void} o.draw - draws the place in a frame
 * @param {{kind: string, u: number, v: number, face: number, crew?: object}[]} [o.vehicles] - local positions of vehicles (middle of the footprint, face 0 n 1 e 2 s 3 w); `crew` ({kind, size}) puts enemies at the controls (vehicles/crew.js)
 * @param {number} [o.viewV] - local v where a visitor from the Places menu stands, looking south at the place (default 2 blocks inside the pad's north edge)
 * @returns {object} plan {kind, name, rect, centre, radius, palette, vehicles, view, parts}
 */
export function makePlan(gen, {kind, name, x, z, L, rot, reach, pad, palette, draw, vehicles = [], viewV = -(pad - VIEW_INSET)}) {
  const pal = PALETTES[palette], blend = reach - pad, rect = [x - reach, z - reach, x + reach, z + reach];
  const world = vehicles.map(({kind: vk, u, v, face, crew}) => {
    const [dx, dz] = rotateOffset(u, v, rot);
    return {kind: vk, x: x + dx + 0.5, y: L + 1, z: z + dz + 0.5, yaw: headingOf(face, rot), palette, crew};
  });
  const [vx, vz] = rotateOffset(0, viewV, rot);
  return {
    kind, name, rect, centre: [x, z], radius: reach, palette, L, rot, vehicles: world,
    view: {x: x + vx + 0.5, y: L + 1, z: z + vz + 0.5, yaw: headingOf(2, rot), pitch: VIEW_PITCH},
    parts: [{rect, draw: b => {
      levelTerrain(b, discTarget(x, z, L, pad, blend), 14);
      draw(makeFrame(b, x, z, rot), b, {L, pal, rot, x, z});
    }}],
  };
}

