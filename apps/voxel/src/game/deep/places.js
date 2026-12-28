/**
 * Places of the deep (rows for biomes2/places.js PLACES): a standing spot in the Flooded Deep and the Underworld, the old mine levels and a shaft down, and one row
 * for every region biome (the crystal, fungus and lava looks are regions now, not layers), found
 * in the real generated blocks (genworld.js) near the search start. A spot has a floor of rock (no liquid), room to stand, open air around
 * it, lies well inside its layer, and passes the arrival checks (arrival.js) facing its most open side.
 */
import {blocks} from "../blocks.js";
import {CS} from "../constants.js";
import {GenWorld} from "../genworld.js";
import {arrivalProblems, strictStartProblems, viewProblems, turnToward} from "../arrival.js";
import {PLAYER} from "../player.js";
import {LAYERS, layerIndex} from "./layers.js";
import {layerAt, layerBounds} from "./index.js";
import {provinceAt, pickCharacter, CHARACTERS, PROVINCE_CELL, provinceCentre} from "./provinces.js";
import {shaftsNear, shaftCell, SHAFT_AIR, SHAFT_CELL, SHAFT_REACH} from "./shafts.js";
import {floorOf, MINE_LEVELS, galleryAxis, lineOffset} from "./mine.js";
import {SEA_Y} from "./underworld.js";
import {BIOMES, biomeAt, blobsOfBiome} from "./biomes/index.js";
import {CAMPS} from "./folk/camps.js";

/** Columns searched outward from the start (rings of columns), and the step between probe cells inside a column (blocks). A search has to end somewhere. */
const SEARCH_COLUMNS = 40, PROBE_STEP = 3;
/** A spot keeps this far (blocks) from the boundaries of its layer, has this much head room, this much open air to this many of the 8 sides at head height, and no liquid within LIQUID_NEAR blocks. */
const BOUNDARY_MARGIN = 12, HEADROOM = 4, ROOM_REACH = 5, ROOM_SIDES = 5, LIQUID_NEAR = 2;
/** Probe heights: every PROBE_DY blocks through the layer. */
const PROBE_DY = 2;
/** The underworld spot stands on an island at least this high over the lava sea (blocks). */
const ISLAND_LIFT = 3;
/** The eight compass steps and the yaw that faces each (yaw 0 looks toward -z, positive turns left). */
const SIDES = [[0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1]].map(([dx, dz]) => ({dx, dz, yaw: Math.atan2(-dx, -dz)}));
/** The mine search: province cells out from the start, blocks around a mine province's middle, and the gallery grid (mine.js). */
const MINE_SEARCH_CELLS = 3, MINE_REACH = 96, GALLERY_GRID = 16;
/**
 * The biome search: rings of placement cells round the start, lenses tried (nearest first, all of them), the shares of a lens's radius probed (the middle, then
 * rings) and the compass steps of each ring. The rings bound the search (every lens in them is tried; the underworld regions have few standing spots).
 */
const BLOB_RINGS = 4, BLOB_PROBE_RADII = [0, 0.25, 0.5, 0.75, 0.84, 0.9], BLOB_PROBE_ANGLES = 12;
/** The pitch (radians) a biome demo starts with (biomes/demos.js): a biome spot must pass the strict start checks at it. */
const START_PITCH = 0.1;
/** The shaft spot: how far from the mouth it stands (blocks), and the tallest cave looked at over the mouth. */
const MOUTH_NEAR = 4, MOUTH_FAR = 12, MOUTH_RISE = 60;
/** How far (blocks) the open side is measured to pick the facing. */
const FACE_REACH = 24;

/** Query (memoized per terrain). A generated-block reader for a terrain. */
const worldFor = (() => { const memo = new WeakMap(); return gen => { if (!memo.has(gen)) memo.set(gen, new GenWorld(gen)); return memo.get(gen); }; })();

/**
 * Query. Whether a cell is a standing spot: rock floor, air at the feet and HEADROOM above, no liquid near, open to ROOM_SIDES of 8 sides.
 *
 * @param {GenWorld} w @param {number} x @param {number} y - feet @param {number} z
 * @returns {boolean}
 */
export function isStandingSpot(w, x, y, z) {
  const b = (dx, dy, dz) => blocks[w.getBlock(x + dx, y + dy, z + dz)];
  const floor = b(0, -1, 0);
  if (!floor.solid || floor.liquid || !floor.opaque) return false;
  for (let k = 0; k < HEADROOM; k++) { const c = b(0, k, 0); if (c.solid || c.liquid) return false; }
  for (let dz = -LIQUID_NEAR; dz <= LIQUID_NEAR; dz++) for (let dx = -LIQUID_NEAR; dx <= LIQUID_NEAR; dx++) for (let dy = -1; dy <= 1; dy++) if (b(dx, dy, dz).liquid) return false;
  let open = 0;
  for (const s of SIDES) { let k = 1; while (k <= ROOM_REACH && !b(s.dx * k, 1, s.dz * k).solid) k++; if (k > ROOM_REACH) open++; }
  return open >= ROOM_SIDES;
}

/**
 * Query. The yaw that faces the most open side of a spot (the longest run of air at eye height), and the arrival problems facing it.
 *
 * @returns {{yaw: number, problems: string[]}}
 */
export function bestFacing(w, x, y, z) {
  let best = SIDES[0], run = -1;
  for (const s of SIDES) {
    let k = 1;
    while (k <= FACE_REACH && !blocks[w.getBlock(x + s.dx * k, y + 1, z + s.dz * k)].solid) k++;
    if (k > run) { run = k; best = s; }
  }
  return {yaw: best.yaw, problems: arrivalProblems(w, [x + 0.5, y, z + 0.5], best.yaw, 0)};
}

/**
 * Query. Like bestFacing, but turned toward a point (a biome's `lookAt`: the Silk Warren's Great Web).
 *
 * @param {GenWorld} w @param {number} x @param {number} y @param {number} z - the standing cell @param {{x: number, z: number}} at - where to look (horizontally)
 * @returns {{yaw: number, problems: string[]}}
 */
export function facingToward(w, x, y, z, at) {
  const yaw = turnToward([at.x, y + PLAYER.eye, at.z], [x + 0.5, y + PLAYER.eye, z + 0.5]).yaw;
  return {yaw, problems: arrivalProblems(w, [x + 0.5, y, z + 0.5], yaw, 0)};
}

/**
 * Query. Column coordinates on the square ring of radius r around (cx, cz).
 *
 * @example ringColumns(0, 0, 0) // [[0, 0]]
 * @example ringColumns(0, 0, 1).length // 8
 */
export function ringColumns(cx, cz, r) {
  if (r === 0) return [[cx, cz]];
  const out = [];
  for (let d = -r; d <= r; d++) out.push([cx + d, cz - r], [cx + d, cz + r]);
  for (let d = -r + 1; d < r; d++) out.push([cx - r, cz + d], [cx + r, cz + d]);
  return out;
}

/**
 * Query (generates blocks). The nearest standing spot of a layer from (fromX, fromZ), searching columns outward; `accept(w, x, y, z)` may
 * add a test. Probes run from the top of the layer down.
 *
 * @param {object} gen - terrain @param {number} fromX @param {number} fromZ @param {string} layerId
 * @param {(w: GenWorld, x: number, y: number, z: number) => boolean} [accept]
 * @returns {{x: number, y: number, z: number, yaw: number}|null}
 */
export function findLayerSpot(gen, fromX, fromZ, layerId, accept = () => true) {
  const w = worldFor(gen), l = layerIndex(layerId), cx0 = Math.floor(fromX / CS), cz0 = Math.floor(fromZ / CS);
  for (let r = 0; r <= SEARCH_COLUMNS; r++) for (const [cx, cz] of ringColumns(cx0, cz0, r)) {
    for (let lz = 1; lz < CS; lz += PROBE_STEP) for (let lx = 1; lx < CS; lx += PROBE_STEP) {
      const x = cx * CS + lx, z = cz * CS + lz, bounds = layerBounds(gen.seed, x, z);
      const top = (l === 0 ? 0 : bounds[l - 1]) - BOUNDARY_MARGIN, bottom = bounds[l] + BOUNDARY_MARGIN;
      for (let y = top; y > bottom; y -= PROBE_DY) {
        if (!isStandingSpot(w, x, y, z) || !accept(w, x, y, z)) continue;
        const face = bestFacing(w, x, y, z);
        if (face.problems.length) continue;
        return {x: x + 0.5, y, z: z + 0.5, yaw: face.yaw};
      }
    }
  }
  return null;
}

/** Query. The underworld: a spot on an island over the lava sea. */
export const findUnderworld = (gen, x, z) => findLayerSpot(gen, x, z, "underworld", (w, px, py) => py >= SEA_Y + ISLAND_LIFT);

/**
 * Query (generates blocks). A spot in a gallery of the nearest mine province of the Flooded Deep, on the rail, looking along the gallery: the
 * highest level whose gallery is dry there.
 *
 * @returns {{x: number, y: number, z: number, yaw: number}|null}
 */
export function findMine(gen, fromX, fromZ) {
  const w = worldFor(gen), seed = gen.seed, l = layerIndex("flooded"), ix0 = Math.floor(fromX / PROVINCE_CELL), iz0 = Math.floor(fromZ / PROVINCE_CELL);
  const isMine = (x, z) => pickCharacter(CHARACTERS.flooded, provinceAt(seed, x, z).a, l)[0] === "mine";
  const centres = [];
  for (let iz = iz0 - MINE_SEARCH_CELLS; iz <= iz0 + MINE_SEARCH_CELLS; iz++) for (let ix = ix0 - MINE_SEARCH_CELLS; ix <= ix0 + MINE_SEARCH_CELLS; ix++) {
    const [px, pz] = provinceCentre(seed, ix, iz);
    if (isMine(px, pz)) centres.push([Math.round(px), Math.round(pz)]);
  }
  centres.sort((a, b) => Math.hypot(a[0] - fromX, a[1] - fromZ) - Math.hypot(b[0] - fromX, b[1] - fromZ));
  for (const [px, pz] of centres) for (let n = 0; n < MINE_LEVELS; n++) {
    const y = floorOf(n);
    for (let dz = -MINE_REACH; dz <= MINE_REACH; dz += GALLERY_GRID) for (let dx = -MINE_REACH; dx <= MINE_REACH; dx += PROBE_STEP) {
      const x = px + dx, z = pz + dz - lineOffset(pz + dz); // on a gallery line along x
      if (galleryAxis(seed, n, x, z) !== "x" || !isMine(x, z) || layerAt(seed, x, y, z) !== LAYERS[l]) continue;
      const b = k => blocks[w.getBlock(x, y + k, z)];
      if (b(0).liquid || b(1).liquid || b(0).solid || b(1).solid || !b(-1).solid) continue;
      for (const yaw of [Math.PI / 2, -Math.PI / 2]) if (!arrivalProblems(w, [x + 0.5, y, z + 0.5], yaw, 0).length) return {x: x + 0.5, y, z: z + 0.5, yaw};
    }
  }
  return null;
}

/**
 * Query (generates blocks). The mouth of a shaft: a cell of its footprint that is open at y 0 and y -1 (carved through the surface band's
 * floor), or null when the shaft does not open into a cave.
 *
 * @returns {number[]|null} [x, z]
 */
export function shaftMouth(w, s) {
  for (let dz = -SHAFT_REACH; dz <= SHAFT_REACH; dz++) for (let dx = -SHAFT_REACH; dx <= SHAFT_REACH; dx++) {
    const x = Math.floor(s.x) + dx, z = Math.floor(s.z) + dz;
    if (shaftCell(s, x, -1, z) === SHAFT_AIR && w.getBlock(x, 0, z) === 0 && w.getBlock(x, -1, z) === 0) return [x, z];
  }
  return null;
}

/**
 * Query (generates blocks). A spot on the floor of the cave a shaft opens from, MOUTH_NEAR to MOUTH_FAR blocks from its mouth, looking down
 * at it (the drop stays beyond the first steps the arrival checks), from the lowest such floor up.
 *
 * @returns {{x: number, y: number, z: number, yaw: number, pitch: number}|null}
 */
export function findShaft(gen, fromX, fromZ) {
  const w = worldFor(gen), seed = gen.seed;
  for (let r = SHAFT_CELL; r <= SEARCH_COLUMNS * CS; r += SHAFT_CELL) {
    const shafts = shaftsNear(seed, fromX - r, fromZ - r, fromX + r, fromZ + r).sort((a, b) => Math.hypot(a.x - fromX, a.z - fromZ) - Math.hypot(b.x - fromX, b.z - fromZ));
    for (const s of shafts) {
      const mouth = shaftMouth(w, s);
      if (!mouth) continue;
      const [mx, mz] = mouth;
      let top = 0;
      while (top < MOUTH_RISE && w.getBlock(mx, top + 1, mz) === 0) top++; // the cave over the carved part
      for (let y = 1; y <= top; y++) for (let d = MOUTH_NEAR; d <= MOUTH_FAR; d++) for (const side of SIDES) {
        const x = mx + side.dx * d, z = mz + side.dz * d, b = k => blocks[w.getBlock(x, y + k, z)];
        if (!b(-1).solid || b(-1).liquid || b(0).solid || b(1).solid || b(0).liquid || b(1).liquid) continue;
        const focus = {at: [mx + 0.5, y - 1, mz + 0.5], size: 1}, {yaw, pitch} = turnToward(focus.at, [x + 0.5, y + PLAYER.eye, z + 0.5]);
        if (!viewProblems(w, [x + 0.5, y, z + 0.5], yaw, pitch, focus).length) return {x: x + 0.5, y, z: z + 0.5, yaw, pitch};
      }
    }
  }
  return null;
}

/**
 * Pure function. The probe heights of a biome span, from its middle outward: a hall lies at the middle of its lens, and a lens thicker than its hall
 * also holds the province's own caves above and below it.
 *
 * @param {{lo: number, hi: number, mid: number}} span - a biomeAt answer
 * @returns {number[]} every height in [lo, hi] (a hall floor lies on any parity), nearest to the middle first
 * @example heightsFromMiddle({lo: -10, hi: 0, mid: -6}).slice(0, 3) // [-6, -5, -7]
 * @example heightsFromMiddle({lo: 0, hi: 0, mid: 0}) // [0]
 */
export const heightsFromMiddle = ({lo, hi, mid}) => {
  const ys = [];
  for (let y = hi; y >= lo; y--) ys.push(y);
  return ys.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || b - a);
};

/**
 * Query (generates blocks). A standing spot inside a biome, nearest lens first: probes columns on rings round the middle of each of the nearest lenses
 * (the lens is warped, so a probe must also test the biome there), from the top of the span down, and takes the first spot that passes the arrival
 * checks facing its most open side.
 *
 * @param {object} gen - terrain @param {number} fromX @param {number} fromZ @param {object} biome - a record of BIOMES (its optional `spot(w, x, y, z, {blob, seed, biomeAt})` adds a test to the standing spot: Still Cenote wants the shore; its optional `probes({blob, seed})` lists [x, z] columns tried before the rings: the Sunken Library's dry galleries)
 * @returns {{x: number, y: number, z: number, yaw: number}|null}
 */
export function findBiomeSpot(gen, fromX, fromZ, biome) {
  const w = worldFor(gen), seed = gen.seed, code = BIOMES.indexOf(biome) + 1;
  if (!code) throw new Error(`findBiomeSpot: ${biome?.id} is not a registered biome`);
  for (const b of blobsOfBiome(seed, code, fromX, fromZ, BLOB_RINGS)) {
    const columns = [...(biome.probes?.({blob: b, seed}) ?? [])];
    for (const share of BLOB_PROBE_RADII) for (let k = 0; k < (share ? BLOB_PROBE_ANGLES : 1); k++) {
      const a = (2 * Math.PI * k) / BLOB_PROBE_ANGLES;
      columns.push([Math.round(b.x + Math.cos(a) * share * b.r), Math.round(b.z + Math.sin(a) * share * b.r)]);
    }
    for (const [x, z] of columns) {
      const hit = biomeAt(seed, x, Math.round(b.y), z);
      if (hit?.code !== code) continue;
      for (const y of heightsFromMiddle(hit)) {
        if (!isStandingSpot(w, x, y, z) || biomeAt(seed, x, y, z)?.code !== code || biomeAt(seed, x, y + PLAYER.eye, z)?.code !== code || (biome.spot && !biome.spot(w, x, y, z, {blob: b, seed, biomeAt}))) continue;
        const look = biome.lookAt?.({blob: b, seed}), face = look ? facingToward(w, x, y, z, look) : bestFacing(w, x, y, z);
        if (!face.problems.length && !strictStartProblems(w, [x + 0.5, y, z + 0.5], face.yaw, START_PITCH).length) return {x: x + 0.5, y, z: z + 0.5, yaw: face.yaw};
      }
    }
  }
  return null;
}

/** The camp search: lenses tried (nearest first), and the most columns of a lens looked at (nearest the middle first). A column costs a deep generation, so the search has to end. */
const CAMP_LENSES = 3, CAMP_COLUMNS = 400;
/** A camp's standing spot: the distance (blocks) from the trader it is looked for at first, how far out the search goes, and the heights tried (relative to the trader's feet). */
const CAMP_STAND_AT = 4, CAMP_STAND_NEAR = 6, CAMP_STAND_HEIGHTS = [0, 1, -1];

/**
 * Query (generates blocks). A standing spot near the trader of a camp, looking at the trader, or null: a cell round the trader (the ones CAMP_STAND_AT blocks away first)
 * that passes the standing checks, has a clear view of the camp (arrival.js viewProblems) and the arrival check of every Places spot (arrivalProblems).
 *
 * @param {GenWorld} w @param {{x: number, y: number, z: number}} trader - a camp's spawn record
 * @returns {{x: number, y: number, z: number, yaw: number, pitch: number}|null}
 */
export function campSpot(w, trader) {
  const cells = [];
  for (let dz = -CAMP_STAND_NEAR; dz <= CAMP_STAND_NEAR; dz++) for (let dx = -CAMP_STAND_NEAR; dx <= CAMP_STAND_NEAR; dx++) cells.push([dx, dz]);
  cells.sort((a, b) => Math.abs(Math.hypot(...a) - CAMP_STAND_AT) - Math.abs(Math.hypot(...b) - CAMP_STAND_AT));
  for (const [dx, dz] of cells) for (const dy of CAMP_STAND_HEIGHTS) {
    const x = trader.x + dx, y = trader.y + dy, z = trader.z + dz;
    if (!isStandingSpot(w, x, y, z)) continue;
    const focus = {at: [trader.x + 0.5, trader.y + 1, trader.z + 0.5], size: 1}, {yaw, pitch} = turnToward(focus.at, [x + 0.5, y + PLAYER.eye, z + 0.5]);
    const feet = [x + 0.5, y, z + 0.5];
    if (!viewProblems(w, feet, yaw, pitch, focus).length && !arrivalProblems(w, feet, yaw, 0).length) return {x: x + 0.5, y, z: z + 0.5, yaw, pitch}; // both: the trader in view, and the arrival check every Places spot meets (an open view at eye level)
  }
  return null;
}

/**
 * Query (generates blocks). A camp of the cave folk in a nook: the lenses of the nook nearest the start, each searched column by column from its middle outward (the
 * generator reports the camp's people, deep/index.js), taking the first camp that has a standing spot by its trader.
 *
 * @param {object} gen - terrain @param {number} fromX @param {number} fromZ @param {object} biome - a record of BIOMES that has a camp (folk/camps.js CAMPS)
 * @returns {{x: number, y: number, z: number, yaw: number, pitch: number}|null}
 */
export function findCamp(gen, fromX, fromZ, biome) {
  const w = worldFor(gen), code = BIOMES.indexOf(biome) + 1;
  if (!code || !CAMPS[biome.id]) throw new Error(`findCamp: ${biome?.id} has no camp`);
  for (const b of blobsOfBiome(gen.seed, code, fromX, fromZ, BLOB_RINGS).slice(0, CAMP_LENSES)) {
    const y0 = Math.max(-1024, Math.floor((b.y - b.half) / CS) * CS), y1 = Math.min(0, Math.ceil((b.y + b.half) / CS) * CS), columns = [];
    for (let cz = Math.floor((b.z - b.r) / CS); cz <= Math.floor((b.z + b.r) / CS); cz++) for (let cx = Math.floor((b.x - b.r) / CS); cx <= Math.floor((b.x + b.r) / CS); cx++) columns.push([cx, cz]);
    columns.sort((p, q) => Math.hypot(p[0] * CS + CS / 2 - b.x, p[1] * CS + CS / 2 - b.z) - Math.hypot(q[0] * CS + CS / 2 - b.x, q[1] * CS + CS / 2 - b.z));
    for (const [cx, cz] of columns.slice(0, CAMP_COLUMNS)) {
      for (const t of gen.generateDeep(cx, cz, y0, y1).spawns.filter(s => s.shop && s.folk.nook === biome.id)) { const spot = campSpot(w, t); if (spot) return spot; }
    }
  }
  return null;
}

/** The rows for biomes2/places.js PLACES (`kind: "deep"` groups them as "The deep" in the Places menu). */
export const DEEP_PLACES = [
  {id: "deep_shaft", name: "Shaft Down", kind: "deep", time: 0.25, blurb: "A shaft from the caves into the deep, with a ramp of rock that winds down its wall.", find: findShaft},
  {id: "deep_flooded", name: "Flooded Deep", kind: "deep", time: 0.25, blurb: "Plain stone caves under a level water table, with still lakes, stone drips and teal crystal on the lake beds.", find: (g, x, z) => findLayerSpot(g, x, z, "flooded")},
  {id: "deep_mine", name: "Drowned Mine Levels", kind: "deep", time: 0.25, blurb: "Old mine galleries far under the hills: oak frames, rails and lanterns. The lower levels are under water.", find: findMine},
  {id: "deep_underworld", name: "The Underworld", kind: "deep", time: 0.25, blurb: "The bottom of the world: a sea of lava, islands of black glass and ash, basalt ribs arching overhead, lava falling from the roof.", find: findUnderworld},
  ...BIOMES.map(b => {
    if (!b.blurb) throw new Error(`deep/places.js: the biome ${b.id} needs a \`blurb\` for its Places row`);
    return {id: `deep_${b.id}`, name: b.name, kind: "deep", time: b.time ?? 0.25, blurb: b.blurb, find: (g, x, z) => findBiomeSpot(g, x, z, b)};
  }),
  ...BIOMES.filter(b => CAMPS[b.id]).map(b => ({id: `deep_camp_${b.id}`, name: `${b.name} camp`, kind: "deep", time: b.time ?? 0.25, blurb: `A camp of cave folk in the ${b.name}: a lamp post, a stall with a ${CAMPS[b.id].role.replace("_", "-")} trading, and guards. Camps are rare, and not every ${b.name} has one.`, find: (g, x, z) => findCamp(g, x, z, b)})),
];
