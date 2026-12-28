/**
 * Tile arrays: the block tile texture is not one array texture but N, filled in order. Layer `g` of the tile layout (textures/variants.js:
 * base tiles, then the block-variety variants) lives in array `floor(g / TILE_ARRAY_LAYERS)` at layer `g mod TILE_ARRAY_LAYERS`. Nothing else
 * changes: the mesher, the block registry and the shaders keep using the one global layer number `g`.
 *
 * The hard limit this works around is per array texture (WebGL2 MAX_ARRAY_TEXTURE_LAYERS, 2048 on every desktop and Apple GPU), not in
 * total. An array is made only when a layer of it exists, and the last array holds only the layers left (no empty layers uploaded).
 *
 * Shaders: uniforms `uTiles` (array 0), `uTiles1`, `uTiles2`, ... and the same for the surface detail arrays (`uReliefTiles`, `uReliefTiles1`, ...).
 * GLSL ES 3.00 cannot index an array of samplers with a variable, so `tileArrayGlsl` writes a short if chain; with one array it is the plain
 * lookup, byte for byte what the shaders did before this file existed. The per layer tables (`uInfo`, `uVariants`) are one texel per layer,
 * so they are wrapped to TILE_ARRAY_LAYERS texels wide too (MAX_TEXTURE_SIZE is only promised to be 2048): see `wrapTable`, `TILE_CELL_GLSL`.
 *
 * HOW A BLOCK AUTHOR ADDS TILES: nothing to do. Name the tile in the block definition (blocks.js `def`, or `registerTile`), give the name a
 * recipe (textures/recipes.js and friends), and append the block at the END of its registry (ids never move). The tile gets the next free
 * layer; when the layers pass TILE_ARRAY_LAYERS the next array is made by itself. The ceilings (tests/capacity.mjs checks them):
 *   - per array: TILE_ARRAY_LAYERS (2048), the GPU's own limit.
 *   - texture units: the chunk fragment shader reads CHUNK_OTHER_SAMPLERS other textures and every array costs 2 units (colour and surface
 *     detail), and WebGL2 only promises 16 units in a shader, so MAX_TILE_ARRAYS = 4 arrays (8192 layers) fit on every GPU. render.js
 *     throws at start-up if the registry needs more arrays than this GPU has units for (a 32 unit GPU fits 12).
 *   - mesher: the tile layer of a block face is 14 bits (mesher.js), so base tiles stop at 16384 (capacity.mjs MESH_LAYER_LIMIT).
 * Memory is not a limit: one layer is 16 x 16 x 4 bytes with its mip levels, about 1.3 KB, so a full array is 2.7 MB (and the same again for surface detail).
 */

/** Layers in one tile array: the WebGL2 per array limit that every desktop and Apple GPU reports (render.js throws at start-up on a GPU that reports less). */
export const TILE_ARRAY_LAYERS = 2048;

/**
 * Pure function. How many tile arrays hold `total` layers.
 *
 * @param {number} total - layers in the layout (variantLayout(TILES).total)
 * @param {number} [per] - layers per array
 * @returns {number}
 *
 * @example tileArrayCount(1999) // 1
 * @example tileArrayCount(2048) // 1
 * @example tileArrayCount(2049) // 2
 * @example tileArrayCount(5000) // 3
 */
export const tileArrayCount = (total, per = TILE_ARRAY_LAYERS) => Math.ceil(total / per);

/**
 * Pure function. Where a global layer lives.
 *
 * @param {number} layer - global layer number
 * @param {number} [per] - layers per array
 * @returns {{array: number, local: number}}
 *
 * @example tileArrayOf(5) // {array: 0, local: 5}
 * @example tileArrayOf(2048) // {array: 1, local: 0}
 * @example tileArrayOf(4100) // {array: 2, local: 4}
 */
export const tileArrayOf = (layer, per = TILE_ARRAY_LAYERS) => ({array: Math.floor(layer / per), local: layer % per});

/**
 * Pure function (views, no copy). Cuts per-layer data into the data of each array.
 *
 * @param {Uint8Array} data - `total` layers of `bytesPerLayer` bytes, layer-major
 * @param {number} bytesPerLayer - 16 x 16 x 4 for a colour or surface detail tile
 * @param {number} total - layers in `data`
 * @param {number} [per] - layers per array
 * @returns {Array<{data: Uint8Array, layers: number}>} one entry per array: its bytes and its layer count
 *
 * @example splitTileArrays(new Uint8Array(10), 1, 10, 4).map(a => a.layers) // [4, 4, 2]
 * @example splitTileArrays(new Uint8Array([0, 1, 2, 3, 4]), 1, 5, 3)[1].data // Uint8Array [3, 4]
 */
export function splitTileArrays(data, bytesPerLayer, total, per = TILE_ARRAY_LAYERS) {
  if (data.length !== total * bytesPerLayer) throw new Error(`tilearrays: ${data.length} bytes for ${total} layers of ${bytesPerLayer}`);
  return Array.from({length: tileArrayCount(total, per)}, (_, a) => {
    const layers = Math.min(per, total - a * per);
    return {data: data.subarray(a * per * bytesPerLayer, (a * per + layers) * bytesPerLayer), layers};
  });
}

/**
 * Pure function. The uniform name of array `a` of a family: the plain name for array 0 (what every shader used before), then `name1`, `name2`, ...
 *
 * @example tileUniformName("uTiles", 0) // "uTiles"
 * @example tileUniformName("uReliefTiles", 2) // "uReliefTiles2"
 */
export const tileUniformName = (name, a) => (a === 0 ? name : `${name}${a}`);

/**
 * Pure function. The names of the uniforms of `arrays` arrays of a family.
 *
 * @example tileUniformNames("uTiles", 3) // ["uTiles", "uTiles1", "uTiles2"]
 */
export const tileUniformNames = (name, arrays) => Array.from({length: arrays}, (_, a) => tileUniformName(name, a));

/**
 * Pure function. The tile array uniforms out of a shared uniform object, for a material that is not built from the whole object (piece skins).
 *
 * @param {Record<string, {value: any}>} uniforms - the renderer's uniforms
 * @param {number} arrays - how many tile arrays there are
 * @returns {Record<string, {value: any}>} `uTiles`, `uTiles1`, ... (the same value objects, so they stay live)
 * @throws {Error} when one is missing
 *
 * @example pickTileUniforms({uTiles: {value: 1}, uTiles1: {value: 2}, uInfo: {value: 3}}, 2) // {uTiles: {value: 1}, uTiles1: {value: 2}}
 */
export function pickTileUniforms(uniforms, arrays) {
  return Object.fromEntries(tileUniformNames("uTiles", arrays).map(n => {
    if (!uniforms[n]) throw new Error(`tilearrays: the uniforms have no ${n} (${arrays} tile arrays)`);
    return [n, uniforms[n]];
  }));
}

/**
 * Pure function. GLSL that reads `arrays` tile arrays as one: declares the samplers and a function
 * `vec4 <fn>Grad(vec3 uvl, vec2 dx, vec2 dy)` (uvl = tile coordinates and global layer; dx, dy the derivatives of the coordinates) and
 * `vec4 <fn>(vec3 uvl)` (the derivatives are taken inside: call it in uniform control flow, like texture()). With one array they are
 * textureGrad() and texture() of the sampler, exactly as before; with more, the layer picks the sampler by a chain of constant indexed lookups
 * (a variable index into samplers is not allowed in GLSL ES 3.00; the layer is the same over a whole face, so the branch is coherent).
 *
 * @param {number} arrays - number of arrays (>= 1)
 * @param {string} sampler - uniform name of array 0 (`uTiles`); the others are `sampler1`, `sampler2`, ...
 * @param {string} fn - function name
 * @param {number} [per] - layers per array
 * @returns {string}
 *
 * @example tileArrayGlsl(1, "uTiles", "tileTexel").includes("return texture(uTiles, uvl);") // true
 * @example tileArrayGlsl(2, "uTiles", "tileTexel").includes("if (a == 0) return textureGrad(uTiles, p, dx, dy);") // true
 * @example tileArrayGlsl(3, "uTiles", "tileTexel").includes("return textureGrad(uTiles2, p, dx, dy);") // true
 */
export function tileArrayGlsl(arrays, sampler, fn, per = TILE_ARRAY_LAYERS) {
  if (!(arrays >= 1)) throw new Error(`tilearrays: ${arrays} tile arrays`);
  const names = tileUniformNames(sampler, arrays);
  if (arrays === 1) return `uniform sampler2DArray ${sampler};
vec4 ${fn}Grad(vec3 uvl, vec2 dx, vec2 dy) { return textureGrad(${sampler}, uvl, dx, dy); }
vec4 ${fn}(vec3 uvl) { return texture(${sampler}, uvl); }
`;
  const chain = names.map((n, a) => (a === arrays - 1 ? `  return textureGrad(${n}, p, dx, dy);` : `  if (a == ${a}) return textureGrad(${n}, p, dx, dy);`)).join("\n");
  return `precision highp int;
uniform sampler2DArray ${names.join(", ")};
vec4 ${fn}Grad(vec3 uvl, vec2 dx, vec2 dy) {
  int g = int(uvl.z + 0.5), a = g / ${per};
  vec3 p = vec3(uvl.xy, float(g - a * ${per}));
${chain}
}
vec4 ${fn}(vec3 uvl) { return ${fn}Grad(uvl, dFdx(uvl.xy), dFdy(uvl.xy)); }
`;
}

/**
 * GLSL. `ivec2 layerCell(float layer, int row, int rows)`: the texel of a per layer table texture (`uInfo`, `uVariants`) for a global layer, see
 * `wrapTable` for the layout. Needs nothing else; include it once per shader stage that reads a table.
 */
export const TILE_CELL_GLSL = `
precision highp int;
ivec2 layerCell(float layer, int row, int rows) {
  int g = int(layer + 0.5), a = g / ${TILE_ARRAY_LAYERS};
  return ivec2(g - a * ${TILE_ARRAY_LAYERS}, row + rows * a);
}
`;

/**
 * Pure function. Wraps a per layer table (one texel per layer, `rows` rows) so it is never wider than `per` texels: the texels of layers
 * `a * per ..` go to rows `a * rows ..`. A table of up to `per` layers keeps its shape. Texel (x, y) of the result is read with `layerCell`.
 *
 * @param {Uint8Array} data - RGBA bytes, row-major: `rows` rows of `width` texels
 * @param {number} width - texels per row (layers)
 * @param {number} rows - rows
 * @param {number} [per] - table width limit
 * @returns {{data: Uint8Array, width: number, height: number}}
 *
 * @example wrapTable(Uint8Array.of(1,1,1,1, 2,2,2,2, 3,3,3,3), 3, 1, 2) // {data: [1,1,1,1, 2,2,2,2, 3,3,3,3, 0,0,0,0], width: 2, height: 2}: layer 2 is texel (0, 1)
 * @example wrapTable(Uint8Array.of(1,1,1,1, 2,2,2,2), 2, 1, 2) // {data: [1,1,1,1, 2,2,2,2], width: 2, height: 1} (unchanged)
 */
export function wrapTable(data, width, rows, per = TILE_ARRAY_LAYERS) {
  const arrays = tileArrayCount(width, per), outWidth = Math.min(width, per), out = new Uint8Array(outWidth * rows * arrays * 4);
  for (let a = 0; a < arrays; a++) {
    const take = Math.min(per, width - a * per);
    for (let r = 0; r < rows; r++) out.set(data.subarray((r * width + a * per) * 4, (r * width + a * per + take) * 4), ((a * rows + r) * outWidth) * 4);
  }
  return {data: out, width: outWidth, height: rows * arrays};
}

/**
 * Samplers of the chunk fragment shader that are not tile arrays: uInfo, uVariants, uBeamVol, uShadow0, uShadow1, uSceneCol, uPrintMask, and uTideTop
 * (the Low Tide world's water surface adds it to the blended chunk material). tests/capacity.mjs counts them in the shader source and fails when this is stale.
 */
export const CHUNK_OTHER_SAMPLERS = 8;
/** WebGL2's guaranteed MAX_TEXTURE_IMAGE_UNITS: the number a shader can rely on without asking the GPU. */
export const WEBGL2_TEXTURE_UNITS = 16;

/**
 * Pure function. How many tile arrays fit a GPU's texture units, with CHUNK_OTHER_SAMPLERS taken by the rest of the chunk shader and 2 per array (colour, surface detail).
 *
 * @param {number} units - MAX_TEXTURE_IMAGE_UNITS (WebGL2 promises 16)
 * @param {number} otherSamplers - samplers of the chunk fragment shader that are not tile arrays
 * @returns {number}
 *
 * @example maxTileArrays(16, 8) // 4
 * @example maxTileArrays(32, 8) // 12
 */
export const maxTileArrays = (units, otherSamplers) => Math.floor((units - otherSamplers) / 2);

/** Tile arrays that fit every WebGL2 GPU (4 arrays: 8192 layers). */
export const MAX_TILE_ARRAYS = maxTileArrays(WEBGL2_TEXTURE_UNITS, CHUNK_OTHER_SAMPLERS);
