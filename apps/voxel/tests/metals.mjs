// Kinds of metal (textures/metals.js), the metal row of the layer info, the creature skin material byte, the reflection governor.
// Also: every block with the metal sound shows some metal, except the documented ones (lamps, glass lanterns, stone steps ...).
// Run: node tests/metals.mjs     Exit code 1 when a check fails.
const {blocks, TILES} = await import("../src/game/blocks.js"); // blocks first: the tile files import it in a cycle
const K = await import("../src/game/textures/metals.js");
const M = await import("../src/game/textures/materials.js");
const {buildLayerInfo, INFO_ROWS} = await import("../src/game/shaders/layers.js");
const Q = await import("../src/game/shaders/metalquality.js");
const {paintBox, COAT_ALPHA} = await import("../src/game/skins/paint.js");

let failed = 0;
const check = (name, ok, info = "") => { console.log(ok ? "ok  " : "FAIL", name, info); if (!ok) failed++; };

// the doctests of metals.js
check("metalKindOf: elevator, gold, rust, verdigris, iron", ["elev_plate:steel", "age_gold:gold", "lt_rust_plate:rusty", "copper_verdigris:verdigris", "age_iron:iron", "organ_pipe:chrome", "elev_mirror:chrome"].every(x => K.metalKindOf(x.split(":")[0]) === x.split(":")[1]));
check("metalKindOf: ore, hay, crust and thruster-free names are not metal", [K.metalKindOf("iron_ore"), K.metalKindOf("hay_side"), K.metalKindOf("salt_crust"), K.metalKindOf("rustrock"), K.metalKindOf("leaves_gold")].every(k => k === null));
check("metalBytes: chrome, iron, none", JSON.stringify(K.metalBytes("chrome")) === "[0,0,255,13]" && JSON.stringify(K.metalBytes("iron")) === "[77,48,31,89]" && JSON.stringify(K.metalBytes(null)) === "[0,0,0,0]");
const un = kind => K.unpackMetal(K.metalBytes(kind));
check("unpackMetal inverts metalBytes", un("chrome").mirror === 1 && un("rusty").weather.toFixed(2) === "0.30" && un("verdigris").type === K.WEATHER.verdigris && un("steel").brush.toFixed(2) === "0.71" && un("rusty").type === K.WEATHER.scrape);
check("kindMaterial: gold, painted, none", JSON.stringify(K.kindMaterial("gold")) === "[1,0.7]" && JSON.stringify(K.kindMaterial("painted")) === "[1,0.5]" && JSON.stringify(K.kindMaterial(null)) === "[0,0]");
check("showsMetal", K.showsMetal(["age_iron", "age_rail_x"]) && !K.showsMetal(["oak_planks"]));
check("every kind has smooth, weather, brush, mirror and scratch in 0..1 and a weather type of 0..7", Object.entries(K.KINDS).every(([, k]) => [k.smooth, k.weather, k.brush, k.mirror, k.scratch].every(v => v >= 0 && v <= 1) && Number.isInteger(k.type) && k.type >= 0 && k.type < K.TYPE_SLOTS));
check("chrome mirrors fully, brushed steel is not a mirror, gold does not rust", K.KINDS.chrome.mirror === 1 && K.KINDS.steel.mirror < 0.5 && K.KINDS.gold.type === K.WEATHER.tarnish);

// tile materials follow the kinds
check("tileMaterial: gold smoother than iron, stone matt, polish stays dielectric", M.tileMaterial("age_gold")[1] > M.tileMaterial("age_iron")[1] && M.tileMaterial("stone").every(v => v === 0) && M.tileMaterial("polished")[0] === 0);

// the skin atlas material byte
check("skinMaterialByte: matt is 255 (the old alpha), a metal is lower, the round trip holds", M.skinMaterialByte(0, 0) === 255 && M.skinMaterialByte(1, 0.6) === 153 && JSON.stringify(M.unpackSkinMaterial(M.skinMaterialByte(1, 1))) === "[1,1]" && JSON.stringify(M.unpackSkinMaterial(255)) === "[0,0]");
const box = paintBox([160, 165, 175], [4, 4, 4], {coat: "metal", amount: 1, marks: []}, 1), fur = paintBox([160, 120, 90], [4, 4, 4], {coat: "fur", amount: 1, marks: []}, 1);
check("a metal coat paints the material byte, a fur coat leaves alpha 255", box.every(f => f.rgba.every((v, i) => i % 4 !== 3 || v === COAT_ALPHA.metal)) && fur.every(f => f.rgba.every((v, i) => i % 4 !== 3 || v === 255)));

// layer info: the metal row
const info = buildLayerInfo(TILES.map((_, i) => i).filter(i => K.metalKindOf(TILES[i])));
const row = name => Array.from(info.subarray((K.METAL_ROW * TILES.length + TILES.indexOf(name)) * 4, (K.METAL_ROW * TILES.length + TILES.indexOf(name)) * 4 + 4));
check("layer info has three rows and the metal row is the third", INFO_ROWS === 3 && K.METAL_ROW === 2 && info.length === TILES.length * 4 * INFO_ROWS);
check("the gold tile's metal bytes are its kind's; hay's are zero", JSON.stringify(row("age_gold")) === JSON.stringify(K.metalBytes("gold")) && row("hay_side").every(v => v === 0));

// items and worn armour
check("metalKindOfItem: tools, armour, ingots; wood and a goldfish are not metal", ["iron_pickaxe:iron", "gold_cap:gold", "steel_sword:steel", "iron_ingot:iron", "copper_ingot:copper"].every(x => K.metalKindOfItem(x.split(":")[0]) === x.split(":")[1]) && K.metalKindOfItem("wooden_pickaxe") === null && K.metalKindOfItem("goldfish") === null);
const {wornLook} = await import("../src/game/armor/look.js");
const look = wornLook({head: {key: "iron_cap", icon: {c1: "#d4d8dc"}}, chest: {key: "leather_vest", icon: {c1: "#a8794c"}}, legs: null, feet: null});
check("wornLook carries the metal of each piece", look[0].metal === "iron" && look[1].metal === null && look[2] === null);

// the governor
check("nextQuality: slow steps down, fast steps up, the middle stays, the ends hold", Q.nextQuality(3, 40) === 2 && Q.nextQuality(0, 40) === 0 && Q.nextQuality(1, 12) === 2 && Q.nextQuality(3, 12) === 3 && Q.nextQuality(2, 20) === 2);
const gov = new Q.MetalQuality(3);
for (let i = 0; i < 20; i++) gov.frame(0.05); // 50 ms frames for a second: down one level
check("MetalQuality drops one level after a slow second", gov.quality === 2, `quality ${gov.quality}`);
for (let i = 0; i < 130; i++) gov.frame(0.008);
check("MetalQuality climbs back after a fast second", gov.quality === 3, `quality ${gov.quality}`);
gov.fixed = 1;
check("a fixed quality overrides the governor", gov.frame(0.5) === 1 && gov.frame(0.001) === 1);
const stall = new Q.MetalQuality(2); stall.frame(2);
check("a stalled frame (hidden tab) is not counted", stall.count === 0);

// every block with the metal sound shows some metal, except these (why: the visible tiles are not metal, or they glow)
const EXEMPT_TILES = [
  [/lumen|lantern|lamp|_lit$|glow|^siren|^lab_(light|field)|heart_lit|ember_lamp/, "glass lanterns and lit tiles: they give light, a reflection on top would look wrong"],
  [/console/, "screens"],
  [/^lab_(num|players)_/, "printed number plates"],
  [/^(basalt_brick|deep_brick|slate_tile|oak_planks|lava|sig_.*(stone|wood)|sig_daylight|gunsmith|beam_(millstone|oven|water_wheel|great_water_wheel|windmill_sails))/, "stone, wood, lava and cloth: the block borrows another material's tiles"],
  [/spike/, "spike cut-outs"],
];
const exempt = names => names.every(n => EXEMPT_TILES.some(([re]) => re.test(n)));
const bad = blocks.filter(b => b && b.sound === "metal" && !K.showsMetal(b.tileNames ?? []) && !exempt(b.tileNames ?? []));
check("every block with the metal sound shows a metal tile or is documented", bad.length === 0, bad.length ? `first: ${bad.slice(0, 6).map(b => `${b.key} [${(b.tileNames ?? []).join(",")}]`).join("; ")}` : `${blocks.filter(b => b && b.sound === "metal").length} blocks`);
const unused = Object.keys(K.KINDS).filter(kind => !TILES.some(n => K.metalKindOf(n) === kind));
check("every kind is used by a tile of the registry", unused.length === 0, `unused: ${unused.join(" ") || "none"}`);

console.log(failed ? `${failed} FAILED` : "all passed");
process.exit(failed ? 1 : 0);
