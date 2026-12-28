/**
 * Every tile the furniture blocks use: name, base colour, painter and alpha class. `FURN_TILES` is the one table; `furnitureTileRecipes()` turns it
 * into painters for textures/recipes.js, `FURN_CUTOUT` and `FURN_BLEND` are the alpha sets textures.js adds to its own, and `familyOfFurniture(name)`
 * says which texture family (textures/families.js) a tile is held to.
 *
 * Name prefixes: fw wood, fp painted board, fab fabric, fm metal, fc ceramic, fs stone worktop, rug, cur curtain, art picture, fr cabinet front,
 * ap appliance, lf leaves and plants, st store (signs, boxes, racks). The colours follow one calm palette: light woods, soft paints, quiet fabrics,
 * and the store's own teal and coral.
 */
import * as P from "./paint.js";

/** Wood species: [key, colour]. */
export const WOODS = {oak: "#c4995f", birch: "#e2d3ae", walnut: "#7a5638", pine: "#d4b07a", ash: "#d6c3a2", dark: "#54433a"};
/** Painted board colours. */
export const PAINTS = {white: "#e8e4dc", cream: "#eadfc4", black: "#4a4a52", gray: "#8a8e96", red: "#c0504a", blue: "#4f78b8", green: "#5f9a66", yellow: "#e2bd4a", teal: "#3f9a98", coral: "#e07a58"};
/** Fabric colours (the first eleven match the dye names of the game, so a recipe can use the fluff of that colour). */
export const FABRICS = {white: "#dedbd2", gray: "#8a8c92", black: "#5a5b66", red: "#bf5a4e", orange: "#d98c4c", yellow: "#dcc058", green: "#68a052", teal: "#4a9e9a", blue: "#5a7cc0", purple: "#8a68b4", pink: "#df98b8", cream: "#e4d8bc"};
/** Metals. */
export const METALS = {steel: "#aab0b8", black: "#44464e", brass: "#c9a24a", white: "#dcdcd8", copper: "#c4825a"};
/** Rug patterns: [name, pattern, colour, second colour, third colour]. */
export const RUGS = [
  ["rug_red", "diamond", "#a84a46", "#e4d2b0", "#d9a04a"], ["rug_blue", "diamond", "#47689c", "#e4d2b0", "#8aa6c8"], ["rug_green", "stripes", "#5a8a60", "#e4d8bc", "#c9b46a"],
  ["rug_stripe", "stripes", "#d9694a", "#4f86b8", "#e3b64c"], ["rug_check", "check", "#e4dcc8", "#6a7a8a", null], ["rug_persian", "persian", "#8a3a3a", "#d9b46a", "#2f4a6a"],
  ["rug_gray", "plain", "#7a7e86", null, null], ["rug_cream", "shag", "#e0d4b8", null, null], ["rug_kids", "kids", "#e3b64c", "#5a8ac8", "#d9694a"], ["rug_dots", "dots", "#e8dcc4", "#d9694a", null],
];
/** Curtain colours. */
export const CURTAINS = {white: "#e6e2d8", red: "#b0504a", blue: "#56709c", green: "#6a9468", yellow: "#d9b858", gray: "#8a8c92"};
/** Pictures: [kind, frame colour]. */
export const PICTURES = [["hills", "#b08a5a"], ["sea", "#e8e4dc"], ["abstract", "#44444c"], ["stripes", "#7a5638"], ["portrait", "#b08a5a"], ["flowers", "#e8e4dc"], ["square", "#44444c"]];
/** Cabinet fronts: [kind, materials of the kinds]. */
const FRONT_KINDS = {wall: ["oak", "white", "black", "birch"], doors: ["oak", "birch", "white", "black", "green", "teal", "coral", "gray", "walnut"], drawers: ["oak", "birch", "white", "pine", "black", "walnut"], wardrobe: ["oak", "birch", "white", "pine", "black"],
  bookcase: ["oak", "white", "black", "birch"], cubes: ["white", "oak", "black", "birch"], glass: ["white", "oak"]};

const T = {};
/** Command. Adds one tile to the table. */
const add = (name, color, paint, alpha = "opaque") => { if (T[name]) throw new Error(`furniture/tiles.js: duplicate tile ${name}`); T[name] = {color, paint, alpha}; };
const woodOrPaint = k => WOODS[k] ?? PAINTS[k];

for (const [k, c] of Object.entries(WOODS)) add(`fw_${k}`, c, P.wood);
for (const [k, c] of Object.entries(PAINTS)) add(`fp_${k}`, c, P.painted);
for (const [k, c] of Object.entries(FABRICS)) { add(`fab_${k}`, c, P.fabric); add(`fabtop_${k}`, c, P.cushionTop); }
for (const [k, c] of Object.entries(METALS)) add(`fm_${k}`, c, P.metal);
add("fc_white", "#e6e6e0", P.ceramic); add("fc_cream", "#e8dcc0", P.ceramic);
add("fc_tile_white", "#e4e4de", P.wallTile); add("fc_tile_blue", "#8ab4d0", P.wallTile); add("fc_tile_green", "#9cc4a8", P.wallTile); add("fc_tile_gray", "#aaaeb4", P.wallTile);
add("fs_marble", "#e6e4de", P.marble); add("fs_granite", "#6a6c74", P.granite); add("fs_slate", "#565a66", P.granite);
for (const [name, pattern, c, c2, c3] of RUGS) add(name, c, (t, col, r) => P.rug(t, col, r, pattern, P.col(c2 ?? c), c3 ? P.col(c3) : null));
for (const [k, c] of Object.entries(CURTAINS)) add(`cur_${k}`, c, P.curtain);
PICTURES.forEach(([kind, frame]) => add(`art_${kind}`, frame, (t, c, r) => P.picture(t, c, r, kind, frame)));
for (const [kind, c] of [["sun", "#d9694a"], ["mountain", "#4f78b8"], ["lines", "#5f9a66"]]) add(`art_poster_${kind}`, c, (t, col, r) => P.poster(t, col, r, kind));
add("art_clock_dark", "#44444c", (t, c, r) => P.clockFace(t, c, r, "dark")); add("art_clock_light", "#c4995f", (t, c, r) => P.clockFace(t, c, r, "light"));
add("art_mirror", "#9a8a72", P.mirror); add("art_mirror_black", "#44444c", P.mirror); add("art_mirror_white", "#e8e4dc", P.mirror);
for (const [kind, mats] of Object.entries(FRONT_KINDS)) for (const m of mats) add(`fr_${kind}_${m}`, woodOrPaint(m), (t, c, r) => P.front(t, c, r, kind, "#c9a24a"));
for (const theme of ["mugs", "towels", "plants", "candles", "pans", "toys"]) add(`fr_goods_${theme}`, "#c4995f", (t, c, r) => P.goods(t, c, r, theme));
add("ap_fridge", "#cfd2d4", P.fridge); add("ap_fridge_black", "#4a4c54", P.fridge); add("ap_oven", "#b8bcc2", P.oven); add("ap_hob", "#3a3c44", (t, c, r) => P.hob(t, c, r, false));
add("ap_hob_lit", "#3a3c44", (t, c, r) => P.hob(t, c, r, true)); add("ap_sink_top", "#e6e4de", P.sinkTop); add("ap_washer", "#e6e6e0", P.washer);
add("ap_tv_on", "#3a3a42", (t, c, r) => P.tvScreen(t, c, r, true)); add("ap_tv_off", "#3a3a42", (t, c, r) => P.tvScreen(t, c, r, false));
add("ap_monitor", "#3a3a42", P.monitor); add("ap_speaker", "#6a5a4a", P.speaker); add("ap_basin", "#e6e6e0", P.basin); add("ap_tubside", "#e6e6e0", P.tubSide);
add("ap_belt", "#3c3e46", P.belt); add("ap_till", "#b8bcc2", P.till);
for (const [k, c] of [["ficus", "#4f8a48"], ["fern", "#4c8c4c"], ["jade", "#5a9a5a"], ["autumn", "#c8783a"]]) add(`lf_${k}`, c, (t, col, r) => P.foliage(t, col, r, k === "ficus" ? "ficus" : "plain"), "cutout");
add("lf_airy", "#6aa05a", (t, c, r) => P.foliage(t, c, r, "airy"), "cutout");
for (const k of ["fern", "palm", "monstera", "bamboo", "succulent", "orchid", "snake"]) add(`lf_s_${k}`, k === "snake" ? "#4f7a50" : k === "succulent" ? "#7ab08a" : "#4c8c4c", (t, c, r) => P.sprite(t, c, r, k), "cutout");
for (const [k, c] of [["red", "#d9534a"], ["yellow", "#e8c24a"], ["white", "#eee8da"], ["purple", "#9a6ac8"], ["pink", "#e07aa8"]]) add(`lf_bloom_${k}`, c, P.blooms, "cutout");
add("lf_cactus", "#5a8a58", P.cactus); add("lf_soil", "#5a4636", P.soil); add("pot_terra", "#c0704a", P.pot); add("pot_white", "#e0dcd2", P.pot); add("pot_teal", "#3f9a98", P.pot); add("pot_black", "#4a4a52", P.pot);
add("lamp_warm", "#f0d890", P.shadeTile); add("lamp_white", "#eee8d6", P.shadeTile); add("lamp_teal", "#8ac8c0", P.shadeTile); add("lamp_coral", "#f0a888", P.shadeTile);
add("lamp_paper", "#f0e8d0", P.paperLantern); add("lamp_glow", "#fff0b8", P.glow);
add("fab_weave", "#c8a468", P.weave); add("fw_banded", "#a8784a", P.banded);
add("st_pane", "#cfe4ec", P.pane, "blend"); add("st_tank", "#7ac0d0", P.tank, "blend");
add("st_box_top", "#c49a62", (t, c, r) => P.cardboard(t, c, r, "top")); add("st_box_side", "#c49a62", (t, c, r) => P.cardboard(t, c, r, "side")); add("st_box_art", "#c49a62", (t, c, r) => P.cardboard(t, c, r, "art"));
add("st_box_plain", "#c49a62", (t, c, r) => P.cardboard(t, c, r, "top"));
add("st_rack", "#d9694a", P.rack); add("st_pallet", "#b89058", P.pallet); add("st_wire", "#a8aeb6", P.wire, "cutout");
for (let n = 1; n <= 9; n++) { add(`st_sign_${n}`, "#2f8a88", (t, c, r) => P.numberSign(t, c, r, String(n))); add(`st_bin_${n}`, "#d9694a", (t, c, r) => P.numberSign(t, c, r, String(n))); }
for (const text of ["9", "29", "49", "99"]) add(`st_price_${text}`, "#d9694a", (t, c, r) => P.priceTag(t, c, r, text));
for (let f = 0; f < 4; f++) add(`st_arrow_${f}`, "#d9694a", (t, c, r) => P.floorArrow(t, c, r, f));

/** Name suffix of the mirrored twin of a tile with text or a picture (see `mirrorTwin`). */
export const MIRROR_SUFFIX = "_m";
/** Tiles that read differently mirrored: shop numbers and prices, pictures, posters and clocks (mirrors are excluded: they look the same). */
const READS_ONE_WAY = /^(st_sign_|st_bin_|st_price_|art_(?!mirror))/;
// a twin per such tile, painted and then mirrored: blockdefs.js puts it on the faces the mesher draws right to left (+x, -z)
for (const [name, s] of Object.entries(T)) if (READS_ONE_WAY.test(name)) add(name + MIRROR_SUFFIX, s.color, (t, c, r) => { s.paint(t, c, r, name); t.mirrorX(); }, s.alpha);

/**
 * Pure function. The tile a face shows so it reads the right way round: faces +x (index 0) and -z (index 5) take the mirrored twin when the
 * tile has one, because the mesher runs texture u along +z on x faces and along +x on z faces.
 *
 * @param {string[]} names - tile names in face order +x -x +y -y +z -z
 * @returns {string[]}
 *
 * @example readableFaces(["st_bin_3", "fm_steel", "fm_steel", "fm_steel", "fm_steel", "st_bin_3"]) // ["st_bin_3_m", "fm_steel", "fm_steel", "fm_steel", "fm_steel", "st_bin_3_m"]
 * @example readableFaces(["fw_oak", "fw_oak", "fw_oak", "fw_oak", "fw_oak", "fw_oak"])[0] // "fw_oak" (no twin)
 */
export const readableFaces = names => names.map((name, face) => ((face === 0 || face === 5) && T[name + MIRROR_SUFFIX] ? name + MIRROR_SUFFIX : name));

/** Query. The table: tile name to {color, paint, alpha}. */
export const FURN_TILES = T;
/** Tile names that are cutouts (alpha exactly 0 or 255) and tiles that blend; textures.js adds these to its sets. */
export const FURN_CUTOUT = new Set(Object.keys(T).filter(k => T[k].alpha === "cutout"));
export const FURN_BLEND = new Set(Object.keys(T).filter(k => T[k].alpha === "blend"));

/** Query. Tile name to painter, for textures/recipes.js (every painter takes tile, colour, rng, name). */
export const furnitureTileRecipes = () => Object.fromEntries(Object.entries(T).map(([name, s]) => [name, s.paint]));

/**
 * Pure function. The texture family (textures/families.js) of a furniture tile, or null when it is not one: woods are planks, painted boards
 * are grain (plaster), fabric is wool (the straw weave is free), everything else is held only to the free limits.
 *
 * @example familyOfFurniture("fw_oak") // "planks"
 * @example familyOfFurniture("fab_blue") // "wool"
 * @example familyOfFurniture("stone") // null
 */
export function familyOfFurniture(name) {
  if (!T[name]) return null;
  if (/^fw_/.test(name) && name !== "fw_banded") return "planks";
  if (/^fp_/.test(name)) return "grain";
  if (/^fab_/.test(name) && name !== "fab_weave") return "wool";
  return "free";
}
