/**
 * The Front inside the shared world: a vast/ KIND (vast/index.js) with one site at a fixed far place of the home world, so friends online can warp there together
 * (online play has one shared world; a separate Age would make a player leave it). The site holds the whole corridor of gen.js: every home column it covers is replaced
 * by the Front's column of the same cell (blocks, ground heights, biomes, soldiers' posts), and the home land above it is cleared.
 *
 * Local coordinates are the Front's own (x along the campaign, z across it); world = local + ORIGIN. ORIGIN is a multiple of a column (CS), so a home column is one Front column.
 * Nothing reads the home land under the site: `terrainOf(seed)` answers the ground, biome and mission of a world point for the terrain API (terrain.js).
 */
import {CS} from "../constants.js";
import {frontGenerator} from "./gen.js";
import {TOP_Y, SEA_X, END_X} from "./age.js";
import {missionIndexAt} from "./route.js";

/** The site grid cell (blocks) and the one cell (in cells) that holds the Front. Hard reason: a vast/ site must lie inside one grid cell (vast/index.js), and the box is about 6700 blocks long. */
export const CELL = 8192;
export const CELL_IX = 4, CELL_IZ = 4;
/** Where the Front's local (0, 0) lies in the world: 256 blocks into the cell along x (room for the sea end). The same place the Front had in the 4096 cell (x 32768 + 256, z 34816), so a saved world finds it where it was. Multiples of CS. */
export const ORIGIN = {x: CELL_IX * CELL + 256, z: 34816};
/** The Front's box in local coordinates (columns whole): the sea end to the Citadel's back wall, and the width of the cliff massif each side of the road. */
const LOCAL_BOX = [Math.floor((SEA_X - 10) / CS) * CS, -176, Math.ceil((END_X + 20) / CS) * CS - 1, 175];

/** Pure function. A world point in the Front's local coordinates. @example toLocal(ORIGIN.x + 5, ORIGIN.z - 3) // [5, -3] */
export const toLocal = (x, z) => [x - ORIGIN.x, z - ORIGIN.z];
/** Pure function. A Front local point in the world. @example toWorld(5, -3)[0] === ORIGIN.x + 5 // true */
export const toWorld = (x, z) => [x + ORIGIN.x, z + ORIGIN.z];
/** The box of the site in the world: [x0, z0, x1, z1, y0, y1] (made once: `inBox` runs for every ground and biome question of the world). */
const WORLD_BOX = [LOCAL_BOX[0] + ORIGIN.x, LOCAL_BOX[1] + ORIGIN.z, LOCAL_BOX[2] + ORIGIN.x, LOCAL_BOX[3] + ORIGIN.z, 0, TOP_Y];
const [BOX_X0, BOX_Z0, BOX_X1, BOX_Z1] = WORLD_BOX;
/** Pure function. The box of the site in the world. */
export const worldBox = () => WORLD_BOX;
/** Pure function. Whether a world point lies in the site's box. @example inBox(ORIGIN.x + 100, ORIGIN.z) // true */
export const inBox = (x, z) => x >= BOX_X0 && x <= BOX_X1 && z >= BOX_Z0 && z <= BOX_Z1;

/** Generators by world seed (noise tables, made once). */
const GENERATORS = new Map();
/** Query (memoized). The Front's generator for a world seed. */
export const generatorFor = seed => { if (!GENERATORS.has(seed)) GENERATORS.set(seed, frontGenerator(seed)); return GENERATORS.get(seed); };

/**
 * Query. The Front as the terrain API sees it (terrain.js wraps surfaceY, biomeAt, lodSample with these, only inside the box).
 * @param {number} seed - the world's integer seed
 */
export function terrainOf(seed) {
  const gen = generatorFor(seed);
  return {
    inBox,
    surfaceY: (x, z) => gen.surfaceY(...toLocal(x, z)),
    biomeAt: x => gen.biomeAt(x - ORIGIN.x),
    lodSample: (x, z) => gen.lodAt(...toLocal(x, z)),
    /** Query. The mission (0..5) a world x lies in, or null outside the box. */
    mission: (x, z) => inBox(x, z) ? missionIndexAt(x - ORIGIN.x) : null,
  };
}

/** The last Front column made (a column is drawn and then asked for its ground and biomes right after: one cache slot). */
let lastColumn = null;
function columnAt(site, cx, cz) {
  const key = `${site.seed}:${cx}:${cz}`;
  if (lastColumn?.key !== key) lastColumn = {key, col: site.gen.column(cx - ORIGIN.x / CS, cz - ORIGIN.z / CS)};
  return lastColumn.col;
}

/** The kind (vast/index.js KIND contract). */
export const FRONT_SITE = {
  name: "front", cell: CELL, salt: 29010,
  pick: (seed, ix, iz) => ix === CELL_IX && iz === CELL_IZ ? {kind: "front", x: ORIGIN.x, z: ORIGIN.z, seed, gen: generatorFor(seed), box: worldBox()} : null,
  top: () => TOP_Y,
  /** Command. Pastes the Front's column into the writer and clears what the home land left above it. */
  draw(site, w) {
    const col = columnAt(site, w.x0 / CS, w.z0 / CS);
    w.paste(col.blocks);
    w.fill(w.x0, TOP_Y + 1, w.z0, w.x1, w.y1 - 1, w.z1, 0);
  },
  /** Command. The ground heights, biomes and soldier posts of a surface column (terrain.js asks right after the draw). */
  meta(site, cx, cz, m) {
    const col = columnAt(site, cx, cz);
    m.surf.set(col.surf); m.biomes.set(col.biomes);
    for (const s of col.spawns) m.spawns.push({...s, x: s.x + ORIGIN.x, z: s.z + ORIGIN.z});
  },
};

/** Query. The Front as the runtime and the Places rows use it: its generator and where its local (0, 0) lies in the world. @param {number} seed - the world's integer seed */
export const siteOf = seed => ({gen: generatorFor(seed), origin: [ORIGIN.x, ORIGIN.z]});
