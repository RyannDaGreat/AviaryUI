/**
 * Where everything stands in a funfair. Park coordinates: x east, z south, y up with 0 = the top ground block of the park; the middle is (0, 0). A funfair is a fenced
 * square with a gate in the south fence and a main walk running north from it. Its LAYOUT says how the rest is laid out: `cross` (a cross walk and four big bays), `street`
 * (two cross walks and six shallow bays) or `hub` (a ring walk round a centrepiece with four corner bays and a head bay). Every bay holds one feature (a ride or a
 * show), and its THEME picks which features, which colours, which layouts, the walk, the fence, the gate and the decor. The theme of a natural funfair comes from its
 * town cell (`themeForCell`), so neighbouring towns never get the same one. The generator (plan.js) and the run time (runtime.js) both read this file.
 */
import {hash3, rng} from "../noise.js";

/** Half size of the fenced square, the width of the blend back to the natural ground, and the height cleared above the park (the tallest mast is 52 up). */
export const HALF = 48, BLEND = 9, CLEAR_ABOVE = 58;
/** The gate in the south fence (half width between its towers, height), the main walk (half width) and the cross walk of the `cross` layout (z of its middle, half width). */
export const GATE = {half: 5, height: 9}, MAIN = {half: 2}, CROSS = {z: 0, half: 2};
/** The bays of the `cross` layout: inner edges from the main walk and from the cross walk, and the outer edges (the fence is HALF out; a bay stops short of it). */
export const BAY = {near: 5, far: 45, nearZ: 4, farZ: 45};
/** The `hub` layout: half size of the centre bay, the ring walk's inner and outer half size, and where the corner bays begin. */
export const HUB = {centre: 16, ringIn: 18, ringOut: 20, bayFrom: 23};

/**
 * The themes. `colours`: plaster colour keys for the main walls, the trim, a bright accent and the dark base. `time`: time of day a visit starts at. `layouts`: the layouts
 * it is built in. `pool`: the features its bays are drawn from, `centre`: those that may stand in the middle of a hub. `lamp`: the block of the lamp heads. `name`: the
 * park's name over the gate. `walk`, `fence`, `lawn`: the blocks of the paths, the fence and the grass (a lawn of the ground's own kind is kept where it says "grass").
 * `gate`: the style of the gate (gates.js). `decor`: the small things along the main walk (decor.js). `music`: the music theme that plays inside (music/rules.js).
 * `labels`: what a feature is called here when the name differs from its kind (`cars` are clown cars at a carnival).
 */
export const THEMES = {
  midway: {name: "Midway", colours: {main: "red", trim: "white", accent: "yellow", dark: "teal"}, time: 0.42, lamp: "fairy_warm", layouts: ["cross", "street"], gate: "towers", walk: "pavers", fence: "fence", lawn: "grass", decor: "balloons", music: "town",
    pool: ["tower", "ship", "wheel", "carousel", "cars", "swings", "teacups", "gokarts", "flume"], centre: ["wheel"], labels: {}},
  haunted: {name: "Haunted Park", colours: {main: "purple", trim: "black", accent: "orange", dark: "gray"}, time: 0.72, lamp: "lantern", layouts: ["street", "cross"], gate: "crypt", walk: "slate_tile", fence: "cage_bars", lawn: "grass", decor: "graves", music: "underworld",
    pool: ["ghosttrain", "hauntedhouse", "graveyard", "tower", "wheel", "teacups"], centre: ["hauntedhouse"], labels: {tower: "Tower of Doom", teacups: "Cauldron spin", wheel: "Spooky wheel"}},
  water: {name: "Water Park", colours: {main: "teal", trim: "white", accent: "blue", dark: "blue"}, time: 0.38, lamp: "fairy_blue", layouts: ["cross", "street"], gate: "arch", walk: "chalk_brick", fence: "fence", lawn: "grass", decor: "palms", music: "ocean",
    pool: ["wavepool", "lazyriver", "slides", "flume", "splashpad", "beach"], centre: ["wavepool"], labels: {}},
  medieval: {name: "Medieval Fair", colours: {main: "gray", trim: "white", accent: "red", dark: "gray"}, time: 0.46, lamp: "lantern", layouts: ["hub", "cross"], gate: "castle", walk: "rubble_brick", fence: "stone_wall", lawn: "grass", decor: "banners", music: "castle",
    pool: ["carousel", "swings", "tavern", "jousting", "market", "teacups", "castle"], centre: ["castle"], labels: {carousel: "Knights' carousel", swings: "Flying chairs", teacups: "Spinning shields"}},
  space: {name: "Space Park", colours: {main: "gray", trim: "blue", accent: "purple", dark: "black"}, time: 0.8, lamp: "moonlamp", layouts: ["cross", "street"], gate: "rocket", walk: "iron_plate", fence: "iron_grating", lawn: "grass", decor: "antennas", music: "sky",
    pool: ["rocket", "orbit", "ufo", "startunnel", "wheel", "gokarts", "cars"], centre: ["orbit"], labels: {wheel: "Orbit wheel", gokarts: "Moon buggies", cars: "Asteroid bumpers"}},
  farm: {name: "Harvest Fair", colours: {main: "orange", trim: "yellow", accent: "red", dark: "green"}, time: 0.4, lamp: "lantern", layouts: ["street", "cross"], gate: "barn", walk: "dirt", fence: "fence", lawn: "grass", decor: "scarecrows", music: "meadow",
    pool: ["tractor", "haymaze", "zoo", "wheel", "swings", "carousel"], centre: ["haymaze"], labels: {swings: "Barn swings", carousel: "Pony carousel", wheel: "Harvest wheel"}},
  carnival: {name: "Carnival", colours: {main: "red", trim: "white", accent: "yellow", dark: "blue"}, time: 0.7, lamp: "fairy_red", layouts: ["hub", "cross"], gate: "bigtop", walk: "plaster_stripe", fence: "fence", lawn: "grass", decor: "stilts", music: "town",
    pool: ["bigtop", "funhouse", "cars", "swings", "teacups", "carousel", "ship", "gokarts"], centre: ["bigtop"], labels: {cars: "Clown cars", ship: "Pirate ship", gokarts: "Go-karts"}},
};
/** Theme names in a fixed order (the cell's pattern picks from it). */
export const THEME_NAMES = Object.keys(THEMES);

/**
 * The features and how big each is: `w` across the bay (along the cross walk) and `d` along the main walk, in blocks, and the height it reaches. A feature is centred in its
 * bay. `scene`: whether it is drawn by a module of scenes/ (all but the five first). The `garden` is a filler that fits anywhere.
 */
export const FEATURES = {
  tower: {w: 15, d: 15, h: 48, name: "Drop tower"},
  ship: {w: 34, d: 15, h: 27, name: "Swing ship"},
  wheel: {w: 34, d: 12, h: 36, name: "Observation wheel"},
  carousel: {w: 19, d: 19, h: 9, name: "Carousel"},
  cars: {w: 21, d: 19, h: 9, name: "Bumper cars"},
  rocket: {w: 15, d: 15, h: 52, name: "Rocket drop", scene: true},
  castle: {w: 31, d: 31, h: 46, name: "Castle drop", scene: true},
  orbit: {w: 21, d: 21, h: 16, name: "Orbit ride", scene: true},
  ufo: {w: 21, d: 21, h: 16, name: "Flying saucer", scene: true},
  startunnel: {w: 36, d: 14, h: 9, name: "Star tunnel", scene: true},
  swings: {w: 21, d: 21, h: 26, name: "Swing ride", scene: true},
  teacups: {w: 21, d: 21, h: 7, name: "Teacups", scene: true},
  gokarts: {w: 38, d: 24, h: 5, name: "Go-karts", scene: true},
  flume: {w: 34, d: 24, h: 14, name: "Log flume", scene: true},
  lazyriver: {w: 34, d: 24, h: 8, name: "Lazy river", scene: true},
  slides: {w: 23, d: 23, h: 20, name: "Water slides", scene: true},
  wavepool: {w: 32, d: 24, h: 8, name: "Wave pool", scene: true},
  splashpad: {w: 21, d: 21, h: 9, name: "Splash pad", scene: true},
  beach: {w: 30, d: 20, h: 8, name: "Beach", scene: true},
  ghosttrain: {w: 36, d: 24, h: 14, name: "Ghost train", scene: true},
  hauntedhouse: {w: 21, d: 21, h: 26, name: "Haunted house", scene: true},
  graveyard: {w: 31, d: 22, h: 8, name: "Graveyard maze", scene: true},
  jousting: {w: 32, d: 14, h: 12, name: "Jousting", scene: true},
  tavern: {w: 22, d: 18, h: 13, name: "Tavern", scene: true},
  market: {w: 28, d: 18, h: 8, name: "Market stalls", scene: true},
  haymaze: {w: 31, d: 22, h: 8, name: "Hay maze", scene: true},
  tractor: {w: 36, d: 24, h: 8, name: "Tractor ride", scene: true},
  zoo: {w: 30, d: 21, h: 9, name: "Petting zoo", scene: true},
  bigtop: {w: 31, d: 31, h: 22, name: "Big top", scene: true},
  funhouse: {w: 21, d: 21, h: 21, name: "Funhouse", scene: true},
  garden: {w: 15, d: 15, h: 8, name: "Garden", scene: true},
};

/** Pure function. The name of a feature in a theme (a label of the theme, else the feature's own name). @example featureName("cars", "carnival") // "Clown cars" @example featureName("cars", "midway") // "Bumper cars" */
export const featureName = (kind, theme) => THEMES[theme]?.labels[kind] ?? FEATURES[kind].name;

/** One bay: its rectangle in park coordinates, the side of the main walk it is on, which row, which way it faces and the spur from the feature's middle to the walk. */
const bay = (x0, z0, x1, z1, side, row, spur, role = "bay") => ({x0, z0, x1, z1, side, row, role, spur});

/**
 * Pure function. The bays of a layout, each with its rectangle in park coordinates, `side` (-1 west of the main walk, 1 east, 0 on it), `row` (-1 north, 0 middle, 1 south),
 * `role` ("centre" of a hub, "head" bay of a hub, else "bay") and `spur`, the rectangle of the paved path from its middle toward the walk ([x0, z0, x1, z1] or null).
 *
 * @param {"cross"|"street"|"hub"} [layout]
 * @returns {{x0: number, z0: number, x1: number, z1: number, side: number, row: number, role: string, spur: number[]|null}[]}
 * @example bays().length // 4
 * @example bays()[0] // {x0: -45, z0: -45, x1: -5, z1: -4, side: -1, row: -1, role: "bay", spur: [-25, -26, -3, -24]}
 * @example bays("street").length // 6
 * @example bays("hub").map(b => b.role).join() // "centre,bay,bay,bay,bay,head"
 */
export function bays(layout = "cross") {
  const mid = (a, b) => Math.floor((a + b) / 2), out = [];
  if (layout === "hub") {
    const {centre, bayFrom} = HUB, far = BAY.far;
    out.push(bay(-centre, -centre, centre, centre, 0, 0, null, "centre"));
    for (const side of [-1, 1]) for (const row of [-1, 1]) {
      const x0 = side < 0 ? -far : bayFrom, x1 = side < 0 ? -bayFrom : far, z0 = row < 0 ? -far : bayFrom, z1 = row < 0 ? -bayFrom : far, cz = mid(z0, z1);
      out.push(bay(x0, z0, x1, z1, side, row, [Math.min(mid(x0, x1), side * (HUB.ringOut + 1)), cz - 1, Math.max(mid(x0, x1), side * (HUB.ringOut + 1)), cz + 1]));
    }
    out.push(bay(-centre, -far, centre, -bayFrom, 0, -1, [-1, mid(-far, -bayFrom), 1, -HUB.ringOut - 1], "head"));
    return out;
  }
  const rows = layout === "street" ? [[-45, -20], [-12, 12], [20, 45]] : [[-BAY.farZ, -BAY.nearZ], [BAY.nearZ, BAY.farZ]];
  for (const side of [-1, 1]) rows.forEach(([z0, z1], i) => {
    const row = layout === "street" ? i - 1 : (i ? 1 : -1), x0 = side < 0 ? -BAY.far : BAY.near, x1 = side < 0 ? -BAY.near : BAY.far, cx = mid(x0, x1), cz = mid(z0, z1), edge = side * (MAIN.half + 1);
    out.push(bay(x0, z0, x1, z1, side, row, [Math.min(cx, edge), cz - 1, Math.max(cx, edge), cz + 1]));
  });
  return out;
}

/**
 * Pure function. The paved rectangles of a layout besides the bays' spurs: [x0, z0, x1, z1] in park coordinates (the main walk from the gate, the cross walks, the ring).
 *
 * @example walksOf("cross").length // 2
 * @example walksOf("hub").length // 5
 */
export function walksOf(layout = "cross") {
  const main = [-MAIN.half, -HALF + 3, MAIN.half, HALF];
  if (layout === "hub") {
    const {ringIn, ringOut} = HUB;
    return [[-MAIN.half, ringOut, MAIN.half, HALF], [-ringOut, -ringOut, ringOut, -ringIn], [-ringOut, ringIn, ringOut, ringOut], [-ringOut, -ringIn, -ringIn, ringIn], [ringIn, -ringIn, ringOut, ringIn]];
  }
  if (layout === "street") return [main, ...[-16, 16].map(z => [-HALF + 3, z - 2, HALF - 3, z + 2])];
  return [main, [-HALF + 3, CROSS.z - CROSS.half, HALF - 3, CROSS.z + CROSS.half]];
}

/**
 * Pure function. The middle of a bay and the front: the bay's middle cell in park coordinates and the unit step (x, z) toward the walk. A feature is drawn in a frame whose +u axis
 * is toward the walk (so it faces the walk on both sides), whose +v axis is along the walk to the south. The centre and the head bay of a hub have no walk side: their `front` is set by the park's
 * seed (`bay.front`), so the centrepieces are not all turned the same way.
 *
 * @example bayFrame({x0: -45, z0: -45, x1: -5, z1: -4, side: -1}).front // [1, 0]
 */
export const bayFrame = b => ({centre: [Math.floor((b.x0 + b.x1) / 2), Math.floor((b.z0 + b.z1) / 2)], front: [b.front ?? -b.side, 0]});

/**
 * Pure function. A feature-frame point in park coordinates: `u` blocks toward the walk from the bay's middle, `v` blocks south of it.
 *
 * @example toPark({x0: -45, z0: -45, x1: -5, z1: -4, side: -1}, 3, 2) // [-22, -21]
 */
export function toPark(b, u, v) {
  const {centre, front} = bayFrame(b);
  return [centre[0] + front[0] * u, centre[1] + v];
}

/** Hash salts of the funfair's own random stream and of the theme pattern of the town cells. */
const SALT = 7710, CELL_SALT = 7730;
/** The pattern of themes over town cells: theme index = base + CELL_STEP.x * ix + CELL_STEP.z * iz (mod the number of themes). The steps and their sums and differences are never 0 mod 7, so the eight cells round one never share a theme. */
const CELL_STEP = {x: 2, z: 3};

/**
 * Pure function. The theme of the funfair of a town cell: a pattern over the cells (a Latin square with a seeded shift) so that no two of the eight neighbouring cells have the
 * same theme (there are 7 themes, and the steps 2, 3, 2+3, 2-3 are not 0 mod 7).
 *
 * @param {number} seed @param {number} ix @param {number} iz
 * @example themeForCell(1, 0, 0) !== themeForCell(1, 1, 0) // true
 * @example [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dz => themeForCell(5, 10 + dx, 7 + dz))).length // 9 (all of the nine cells have a theme, the eight neighbours differ from the middle)
 */
export function themeForCell(seed, ix, iz) {
  const n = THEME_NAMES.length, base = Math.floor(rng(hash3(seed, 0, 0, CELL_SALT))() * n);
  return THEME_NAMES[(((base + CELL_STEP.x * ix + CELL_STEP.z * iz) % n) + n) % n];
}

/**
 * Pure function. Whether a feature fits a bay.
 *
 * @example fitsBay("tower", {x0: -45, z0: -45, x1: -5, z1: -4}) // true
 * @example fitsBay("ship", {x0: 23, z0: 23, x1: 45, z1: 45}) // false (34 wide in a 23 wide bay)
 */
export const fitsBay = (kind, b) => FEATURES[kind].w <= b.x1 - b.x0 + 1 && FEATURES[kind].d <= b.z1 - b.z0 + 1;

/**
 * Pure function. The layout of a funfair: its theme, its layout name, and the features in the bays. The seed is the park's own number (a hash of its place), so the same park
 * is always drawn the same way; `request` may name the theme and the layout, or give the town cell `ix, iz` (then the theme comes from the cell's pattern).
 *
 * @param {number} seed - the world seed @param {number} x @param {number} z - the park's middle
 * @param {{theme?: string, layout?: string, ix?: number, iz?: number}} [request]
 * @returns {{theme: string, layout: string, features: {kind: string, bay: object}[]}}
 *
 * @example layoutOf(1, 100, 200, {theme: "haunted"}).theme // "haunted"
 * @example layoutOf(1, 100, 200, {theme: "midway", layout: "cross"}).features.length // 4
 * @example layoutOf(1, 100, 200, {theme: "midway", layout: "street"}).features.length // 6
 * @example new Set(layoutOf(1, 100, 200, {theme: "midway", layout: "cross"}).features.map(f => f.kind)).size // 4 (no ride twice)
 */
export function layoutOf(seed, x, z, request = {}) {
  const r = rng(hash3(seed, x, z, SALT));
  const theme = request.theme ?? (request.ix !== undefined ? themeForCell(seed, request.ix, request.iz) : THEME_NAMES[Math.floor(r() * THEME_NAMES.length)]);
  const look = THEMES[theme];
  if (!look) throw new Error(`funfair: no theme "${theme}"`);
  const layout = request.layout ?? look.layouts[Math.floor(r() * look.layouts.length)], flip = r() < 0.5 ? 1 : -1;
  if (!["cross", "street", "hub"].includes(layout)) throw new Error(`funfair: no layout "${layout}"`);
  const used = new Set(), features = bays(layout).map(b => {
    const from = (b.role === "centre" ? look.centre : look.pool).filter(k => !used.has(k) && fitsBay(k, b));
    const kind = from.length ? from[Math.floor(r() * from.length)] : "garden";
    used.add(kind);
    return {kind, bay: b.role === "centre" || b.role === "head" ? {...b, front: flip} : b};
  });
  return {theme, layout, features};
}

/**
 * Pure function. Whether every feature of the table fits the smallest bay of a layout it is used in (a test of the table above): the cross bays are 40 by 41, the street bays 40 by
 * 24, the hub corners 23 by 23, its centre 33 by 33, its head 33 by 23.
 *
 * @example featuresFit() // true
 */
export const featuresFit = () => Object.entries(THEMES).every(([, look]) => look.layouts.every(l => {
  const list = bays(l);
  return list.every(b => (b.role === "centre" ? look.centre : look.pool).some(k => fitsBay(k, b)) || fitsBay("garden", b));
})) && Object.values(FEATURES).every(f => f.w <= BAY.far - BAY.near && f.d <= BAY.farZ - BAY.nearZ + 1);
