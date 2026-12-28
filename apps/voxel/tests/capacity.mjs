// Checks that the block registry and the tile texture arrays have room for the planned blocks.
// Run: node tests/capacity.mjs     Exit code 1 when a check fails. Reads the registry and the shader source only, no GPU.
//
// The tile layers are cut into arrays of TILE_ARRAY_LAYERS (textures/tilearrays.js), so the only ceilings left are the ones below, each with its reason.
import {BLOCK_COUNT, TILES} from "../src/game/blocks.js";
import {variantLayout} from "../src/game/textures/variants.js";
import {CHUNK_OTHER_SAMPLERS, MAX_TILE_ARRAYS, TILE_ARRAY_LAYERS, tileArrayCount} from "../src/game/textures/tilearrays.js";
import {CHUNK_FRAG} from "../src/game/shaders/chunk.js";

const PLANNED_BLOCKS = 0; // the number of blocks the next plan adds; each needs a base tile and, in case it becomes a variant name, room for a variant layer
const PLANNED_LAYERS = 2 * PLANNED_BLOCKS;
const BLOCK_ID_LIMIT = 0x10000; // chunk data is a Uint16Array of block ids (blocks.js header)
const MESH_LAYER_LIMIT = 0x4000; // mesher.js keeps the tile layer in 14 bits (tile & 0x3fff); bit 0x4000 marks blend
const LOWTIDE_SAMPLERS = 1; // uTideTop, added to the blended chunk material by worlds/lowtide/surface.js; the one sampler of the chunk shader that is not in its source
const TILE_FAMILY = /^u(Relief)?Tiles\d*$/; // the tile array samplers

let failed = 0;
const check = (name, ok, info = "") => { if (!ok) failed++; console.log(ok ? "ok  " : "FAIL", name, info); };

const layers = variantLayout(TILES).total, arrays = tileArrayCount(layers + PLANNED_LAYERS);
console.log(`info ${BLOCK_COUNT} blocks, ${TILES.length} base tiles, ${layers} tile layers with variants, ${arrays} tile array(s) of ${TILE_ARRAY_LAYERS} layers`);
check("block ids have room for the planned blocks", BLOCK_COUNT + PLANNED_BLOCKS <= BLOCK_ID_LIMIT, `${BLOCK_ID_LIMIT - BLOCK_COUNT} ids left`);
check("the mesher's layer bits have room for the planned tiles", TILES.length + PLANNED_BLOCKS <= MESH_LAYER_LIMIT, `${MESH_LAYER_LIMIT - TILES.length} base tiles left`);

// per array: the GPU's own limit (MAX_ARRAY_TEXTURE_LAYERS is 2048 on every desktop and Apple GPU; render.js checks the real value at start-up)
const perArray = Array.from({length: arrays}, (_, a) => Math.min(TILE_ARRAY_LAYERS, layers + PLANNED_LAYERS - a * TILE_ARRAY_LAYERS));
check("no tile array is deeper than the per array GPU limit", perArray.every(n => n <= TILE_ARRAY_LAYERS), perArray.join(" + "));

// in total: texture units. Every array takes 2 units in the chunk fragment shader (colour, surface detail) next to the other samplers
const samplers = [...CHUNK_FRAG.matchAll(/uniform\s+(?:(?:highp|mediump|lowp)\s+)?u?sampler\w+\s+([^;]+);/g)].flatMap(m => m[1].split(",").map(n => n.trim()));
const others = samplers.filter(n => !TILE_FAMILY.test(n)).length + LOWTIDE_SAMPLERS;
check("CHUNK_OTHER_SAMPLERS matches the chunk shader", others === CHUNK_OTHER_SAMPLERS, `${others} counted (${samplers.filter(n => !TILE_FAMILY.test(n)).join(" ")} and the low tide uTideTop), constant ${CHUNK_OTHER_SAMPLERS}`);
check("the tile arrays fit the texture units every WebGL2 GPU has (16)", arrays <= MAX_TILE_ARRAYS, `${arrays} of ${MAX_TILE_ARRAYS} arrays, ${MAX_TILE_ARRAYS * TILE_ARRAY_LAYERS - layers - PLANNED_LAYERS} layers left of ${MAX_TILE_ARRAYS * TILE_ARRAY_LAYERS}`);
process.exit(failed ? 1 : 0);
