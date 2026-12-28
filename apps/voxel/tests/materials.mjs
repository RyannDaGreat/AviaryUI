// Per-texel materials (textures/materials.js, Pixmap.material) without a browser: the name defaults, and the painted material array of the real
// tile atlas. Hay, grass, leaves, dirt, wood and stone must be matt in every texel; iron and gold plates metallic; an ore has glinting flecks in matt rock.
// Run: node tests/materials.mjs     Exit code 1 when a check fails.
const {blocks, TILES} = await import("../src/game/blocks.js"); // blocks first: the tile files import it in a cycle
const {paintTileArray} = await import("../src/game/textures.js");
const {PX, Pixmap} = await import("../src/game/textures/core.js");
const M = await import("../src/game/textures/materials.js");
const {buildLayerInfo, MATERIAL_SHINE} = await import("../src/game/shaders/layers.js");

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

check("tileMaterial: metal, polish, matt", M.tileMaterial("age_iron")[0] === 1 && M.tileMaterial("polished")[0] === 0 && M.tileMaterial("polished")[1] > 0 && M.tileMaterial("hay_side").every(v => v === 0));
check("tileMaterial: ore and leaf tiles are not whole-tile metal", M.tileMaterial("iron_ore").every(v => v === 0) && M.tileMaterial("leaves_gold").every(v => v === 0));
check("resolveMaterial: painter wins", M.resolveMaterial(Uint8Array.from({length: 512}, () => 7), [1, 1])[0] === 7 && M.resolveMaterial(null, [1, 0.5])[0] === 255);

const t = new Pixmap();
t.material(3, 4, 1, 0.5);
check("Pixmap.material writes metal and smooth of one texel", t.m[(4 * 16 + 3) * 2] === 255 && t.m[(4 * 16 + 3) * 2 + 1] === 128 && t.m.reduce((a, v) => a + (v > 0), 0) === 2);

const {data, materials, layout} = paintTileArray();
check("one material layer per colour layer", materials.length === layout.total * PX * M.MATERIAL_CHANNELS, `${layout.total} layers, ${materials.length} bytes`);
const layerOf = name => materials.subarray(TILES.indexOf(name) * PX * 2, (TILES.indexOf(name) + 1) * PX * 2);
const stats = name => { const l = layerOf(name); let metal = 0, smooth = 0; for (let i = 0; i < PX; i++) { metal += l[i * 2] > 0; smooth += l[i * 2 + 1] > 0; } return {metal, smooth}; };
const tilesOf = key => blocks.find(b => b?.key === key).tileNames;
const matt = key => tilesOf(key).every(n => { const s = stats(n); return s.metal === 0 && s.smooth === 0; });
for (const key of ["hay_bale", "hay_bale_x", "hay_bale_z", "thatch", "grass", "dirt", "oak_leaves", "oak_planks", "stone", "sandstone", "snow"]) check(`${key} is matt in every texel`, matt(key));
check("iron_plate is metal in every texel", tilesOf("iron_plate").every(n => stats(n).metal === PX));
check("gold_plate and brass_plate are metal", ["gold_plate", "brass_plate"].every(k => tilesOf(k).every(n => stats(n).metal === PX)));
const ore = stats("iron_ore");
check("iron_ore: a few metal flecks, the rock around them matt", ore.metal > 3 && ore.metal < PX / 2, `${ore.metal} of ${PX} texels`);
check("coal_ore is matt", stats("coal_ore").metal === 0 && stats("coal_ore").smooth === 0);
check("polished stone is smooth, not metal", stats("polished").smooth === PX && stats("polished").metal === 0);
check("blended tiles (ice, glass) carry no material: their alpha is their own", ["ice", "glass", "water"].every(n => stats(n).metal === 0 && stats(n).smooth === 0));
check("packMaterial and unpackMaterial round trip", M.unpackMaterial(M.packMaterial(1, 0.6))[0] === 1 && Math.abs(M.unpackMaterial(M.packMaterial(1, 0.6))[1] - 0.6) < 0.01 && M.unpackMaterial(M.packMaterial(0, 1))[0] === 0 && M.packMaterial(0, 0) >= 128 && M.packMaterial(1, 1) === 255);
const packed = M.packMaterialAlpha(data, materials, layout, TILES.length), alphaOf = (name, i = 0) => packed.data[TILES.indexOf(name) * 1024 + i * 4 + 3];
check("packed alpha: iron plate carries a metal code, hay and stone stay 255", alphaOf("age_iron") >= 128 && alphaOf("age_iron") < 255 && M.unpackMaterial(alphaOf("age_iron"))[0] === 1 && alphaOf("hay_side") === 255 && alphaOf("stone") === 255);
check("the CPU colour array keeps alpha 255", data[TILES.indexOf("age_iron") * 1024 + 3] === 255);
const flagged = packed.layers, info = buildLayerInfo(flagged);
check("layer info flags exactly the material layers (and not hay)", flagged.includes(TILES.indexOf("age_iron")) && !flagged.includes(TILES.indexOf("hay_side")) && info[TILES.indexOf("age_iron") * 4 + 3] === Math.round(MATERIAL_SHINE * 255) && info[TILES.indexOf("hay_side") * 4 + 3] === 0, `${flagged.length} of ${TILES.length} tile layers flagged`);
process.exit(failed ? 1 : 0);
