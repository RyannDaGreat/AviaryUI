// Tile arrays (textures/tilearrays.js): the pure helpers, the GLSL they write, and the real registry laid out over the arrays. No GPU.
// Usage: node apps/voxel/tests/tile_arrays.mjs   (exit code 1 when a check fails)
const {TILES} = await import("../src/game/blocks.js");
const T = await import("../src/game/textures/tilearrays.js");
const {variantLayout} = await import("../src/game/textures/variants.js");
const {TILE_ARRAYS, INFO_GLSL} = await import("../src/game/shaders/layers.js");
const {CHUNK_FRAG, CHUNK_VERT} = await import("../src/game/shaders/chunk.js");

let failed = 0;
const check = (name, ok, detail = "") => { console.log(ok ? "ok  " : "FAIL", name, detail); if (!ok) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// counting
check("tileArrayCount", T.tileArrayCount(1) === 1 && T.tileArrayCount(2048) === 1 && T.tileArrayCount(2049) === 2 && T.tileArrayCount(5000) === 3 && T.tileArrayCount(8192) === 4);
check("tileArrayOf", same(T.tileArrayOf(5), {array: 0, local: 5}) && same(T.tileArrayOf(2048), {array: 1, local: 0}) && same(T.tileArrayOf(4100), {array: 2, local: 4}) && same(T.tileArrayOf(2047), {array: 0, local: 2047}));
check("tileUniformName", T.tileUniformName("uTiles", 0) === "uTiles" && T.tileUniformName("uReliefTiles", 2) === "uReliefTiles2" && same(T.tileUniformNames("uTiles", 3), ["uTiles", "uTiles1", "uTiles2"]));

// splitting: a byte per layer so each layer is its own number
const bytes = Uint8Array.from({length: 11}, (_, i) => i);
const parts = T.splitTileArrays(bytes, 1, 11, 4);
check("splitTileArrays sizes", same(parts.map(p => p.layers), [4, 4, 3]) && same(Array.from(parts[2].data), [8, 9, 10]));
check("splitTileArrays are views, no copy", parts[1].data.buffer === bytes.buffer);
const wide = T.splitTileArrays(new Uint8Array(3 * 1024), 1024, 3, 2);
check("splitTileArrays with real layer bytes", wide.length === 2 && wide[0].data.length === 2048 && wide[1].data.length === 1024);
let threw = false; try { T.splitTileArrays(new Uint8Array(5), 2, 3); } catch { threw = true; }
check("splitTileArrays throws when the data is not total layers", threw);

// wrapping of the per layer tables: texel (layer, row) of the logical table is at layerCell's place
{
  const per = 4, width = 11, rows = 2;
  const table = new Uint8Array(width * rows * 4);
  for (let r = 0; r < rows; r++) for (let x = 0; x < width; x++) table.set([x, r, 7, 255], (r * width + x) * 4);
  const w = T.wrapTable(table, width, rows, per);
  let ok = w.width === per && w.height === rows * 3 && w.data.length === per * rows * 3 * 4;
  for (let layer = 0; layer < width; layer++) for (let r = 0; r < rows; r++) {
    const a = Math.floor(layer / per), x = layer - a * per, y = r + rows * a; // what layerCell does
    ok &&= same(Array.from(w.data.subarray((y * w.width + x) * 4, (y * w.width + x) * 4 + 4)), [layer, r, 7, 255]);
  }
  check("wrapTable puts every texel where layerCell reads it", ok);
  const small = T.wrapTable(table, width, rows, 64);
  check("wrapTable keeps a table that is narrow enough as it is", small.width === width && small.height === rows && same(Array.from(small.data), Array.from(table)));
}

// GLSL
const one = T.tileArrayGlsl(1, "uTiles", "tileTexel"), three = T.tileArrayGlsl(3, "uTiles", "tileTexel");
check("one array is the plain lookup", one.includes("return texture(uTiles, uvl);") && one.includes("return textureGrad(uTiles, uvl, dx, dy);") && !one.includes("uTiles1"));
check("three arrays declare three samplers and a chain", three.includes("uniform sampler2DArray uTiles, uTiles1, uTiles2;") && three.includes("if (a == 0)") && three.includes("if (a == 1)") && three.includes("  return textureGrad(uTiles2, p, dx, dy);") && three.includes("a = g / 2048"));
threw = false; try { T.tileArrayGlsl(0, "uTiles", "f"); } catch { threw = true; }
check("tileArrayGlsl throws for no arrays", threw);
check("pickTileUniforms picks the arrays and shares the objects", (() => { const u = {uTiles: {value: 1}, uTiles1: {value: 2}, uInfo: {}}; const p = T.pickTileUniforms(u, 2); return Object.keys(p).join() === "uTiles,uTiles1" && p.uTiles1 === u.uTiles1; })());
threw = false; try { T.pickTileUniforms({uTiles: {}}, 2); } catch { threw = true; }
check("pickTileUniforms throws for a missing array", threw);

// the real registry
const layout = variantLayout(TILES);
check("the shaders are written for the registry's arrays", TILE_ARRAYS === T.tileArrayCount(layout.total), `${layout.total} layers, ${TILE_ARRAYS} array(s)`);
check("no array is deeper than TILE_ARRAY_LAYERS", T.splitTileArrays(new Uint8Array(layout.total), 1, layout.total).every(p => p.layers <= T.TILE_ARRAY_LAYERS));
check("every shader table read goes through layerCell (no raw texelFetch of uInfo or uVariants)", !/texelFetch\(u(Info|Variants), ivec2/.test(CHUNK_FRAG + CHUNK_VERT));
check("INFO_GLSL declares uInfo once and the chunk shaders include it", (INFO_GLSL.match(/uniform sampler2D uInfo/g) ?? []).length === 1 && (CHUNK_FRAG.match(/uniform sampler2D uInfo/g) ?? []).length === 1 && (CHUNK_VERT.match(/uniform sampler2D uInfo/g) ?? []).length === 1);

if (failed) { console.log(`${failed} check(s) FAILED`); process.exit(1); }
console.log("all checks passed");
