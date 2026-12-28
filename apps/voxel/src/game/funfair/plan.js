/**
 * Funfair plans (generator side): a fenced square of levelled ground with a gate in the south fence, a main walk and a cross walk, lamp posts, and four bays with one
 * ride in each (drop tower, swing ship, observation wheel, carousel or bumper cars: which four, in which bays, and the colours come from the park's seed and theme,
 * layout.js). This file draws what stands still (mast, legs, pits, walls, walks); the moving parts and the seats come from runtime.js, which reads the same plan
 * (`plan.park`).
 *
 * Palette (PALETTE DISCIPLINE): the theme's main plaster colour for walls and rides, its trim colour for edges, one accent, pavers underfoot and the lamp heads as the
 * one bright thing.
 */
import {ID} from "../blocks.js";
import {levelTerrain} from "../structures/kit.js";
import {frameOf, squareTarget, planNaturalThemePark} from "../themepark/plan.js";
import {lineCells} from "../themepark/rides.js";
import {TOWN_CELL} from "../rails/lines.js";
import {HALF, BLEND, CLEAR_ABOVE, GATE, THEMES, bayFrame, layoutOf, walksOf} from "./layout.js";
import {featureFrame} from "./frame.js";
import {drawGate} from "./gates.js";
import {drawDecor} from "./decor.js";
import {SCENES} from "./scenes/index.js";
import {plasterOf, RING, ARM_HEIGHT, SHIP_BASE} from "./rides.js";
import {TOWER} from "./cycle.js";
import {boothsOf, boothRect} from "./booths.js";
import {makeFrame, growRect} from "../structures/kit.js";
import {frontSpec, drawFront} from "../shops/fronts.js";

/** Blocks between the lamp posts along a walk, how far they stand from the walk's middle, and how tall they are. */
const LAMP_GAP = 8, LAMP_OFFSET = 3, LAMP_HEIGHT = 4;
/** Half width of a spur: the paved path from the main walk to a ride. */
const SPUR_HALF = 1;
/** Tower mast: half width of its square (cells either side of the middle), and blocks between its bands. */
const MAST_HALF = 2, MAST_BAND = 6;
/** Observation wheel: how far the A-frame legs reach from the hub at the ground (blocks), and the platform (cells from the hub: x half width, z from, z to). */
const WHEEL_REACH = 9, WHEEL_PLATFORM = {half: 3, z0: 2, z1: 5};
/** Carousel: half size of the pit (cells either side of the middle; the turning floor's radius is 6) and the lamp posts' distance from the middle. */
const CAROUSEL_PIT = 6, CAROUSEL_LAMPS = 8;
/** Bumper car arena: half size of its walls (cells either side of the middle) in x and z, the gap in the wall (half width), the roof beams' height. */
export const ARENA_HALF = {x: 9, z: 8}, ARENA_GATE = 1, ARENA_ROOF = 8;
/** Hash salt of the natural funfairs and the chance that a town has one. */
const FAIR_SALT = 7720, FAIR_CHANCE = 0.85;
/** The observation wheel: rim radius, hub height over the ground top (the floor of its lowest cabin is then level with the platform at park y 1), spin (radians per second) and cabins. */
export const WHEEL_BIG = {radius: 14.5, hubY: 22, spin: 0.1, cabins: 8};
/** The carousel's spin (radians per second). */
export const FAIR_CAROUSEL_SPIN = 0.55;

/** Pure function. The slab block of a plaster colour key. @example slabOf("red") === ID.plaster_red_slab // true */
export const slabOf = key => ID[`plaster_${key}_slab`];

/**
 * Pure function. A feature's middle in park coordinates.
 *
 * @example featureAt({bay: {x0: -45, z0: -45, x1: -5, z1: -4, side: -1}}) // [-25, -25]
 */
export const featureAt = feature => bayFrame(feature.bay).centre;

/**
 * Pure function. The block of a theme's walk at a park cell: the theme's walk block, or for the carnival a checker of red and white plaster in squares of two.
 *
 * @example walkBlock({walk: "pavers"}, 3, 4) === ID.pavers // true
 * @example walkBlock({walk: "plaster_stripe", colours: {main: "red", trim: "white"}}, 0, 0) === ID.plaster_red // true
 * @example walkBlock({walk: "plaster_stripe", colours: {main: "red", trim: "white"}}, 2, 0) === ID.plaster_white // true
 */
export const walkBlock = (look, x, z) => look.walk === "plaster_stripe" ? plasterOf(((x >> 1) + (z >> 1)) & 1 ? look.colours.trim : look.colours.main) : ID[look.walk];

/** Command. The ground, the fence, the walks of the layout and a spur from every ride to the walk. */
function drawGround(b, O, L, features, layout, look) {
  levelTerrain(b, squareTarget(O[0], O[2], L, HALF, BLEND), CLEAR_ABOVE);
  const f = frameOf(b, O), walk = ([x0, z0, x1, z1]) => {
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) f.set(x, 0, z, walkBlock(look, x, z));
  };
  for (let z = Math.max(b.z0, O[2] - HALF); z <= Math.min(b.z1, O[2] + HALF); z++) for (let x = Math.max(b.x0, O[0] - HALF); x <= Math.min(b.x1, O[0] + HALF); x++) b.set(x, L, z, ID[look.lawn]); // one law
  walksOf(layout).forEach(walk);
  for (const feature of features) if (feature.bay.spur) walk(feature.bay.spur);
  for (let t = -HALF; t <= HALF; t++) { // the fence round the park, open at the gate
    f.set(t, 1, -HALF, ID[look.fence]); f.set(-HALF, 1, t, ID[look.fence]); f.set(HALF, 1, t, ID[look.fence]);
    if (Math.abs(t) > GATE.half) f.set(t, 1, HALF, ID[look.fence]);
  }
}

/**
 * Pure function. Where the lamp posts of a layout stand: along both sides of every walk, LAMP_GAP apart, not on another walk. [[x, z], ...] in park cells.
 *
 * @param {string} layout
 * @example lampSpots("cross").every(([x, z]) => Math.abs(x) <= 48 && Math.abs(z) <= 48) // true
 * @example lampSpots("cross").length > 10 // true
 */
export function lampSpots(layout) {
  const walks = walksOf(layout), onWalk = (x, z) => walks.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1), out = [];
  for (const [x0, z0, x1, z1] of walks) {
    if (x1 - x0 >= z1 - z0) for (let x = x0 + LAMP_GAP; x <= x1 - LAMP_GAP + 1; x += LAMP_GAP) for (const z of [z0 - 1, z1 + 1]) { if (!onWalk(x, z)) out.push([x, z]); }
    else for (let z = z0 + LAMP_GAP; z <= z1 - LAMP_GAP + 1; z += LAMP_GAP) for (const x of [x0 - 1, x1 + 1]) { if (!onWalk(x, z)) out.push([x, z]); }
  }
  return out;
}

/** Command. Lamp posts along the walks, with the theme's lamp heads; a haunted park has a pumpkin at the foot of each. */
function drawLights(b, O, look, layout) {
  const f = frameOf(b, O);
  for (const [x, z] of lampSpots(layout)) {
    f.fill(x, 1, z, x, LAMP_HEIGHT - 1, z, ID[look.fence === "stone_wall" ? "stone_wall" : "fence"]); f.set(x, LAMP_HEIGHT, z, ID[look.lamp]);
    if (look === THEMES.haunted) f.set(x + (x < 0 ? -1 : 1), 1, z, ID.pumpkin);
  }
}

/** Command. The drop tower: its pit, the 5 by 5 lattice mast (four posts with a band every few blocks) and a cap with a lamp. */
function drawTower(b, O, theme, [cx, cz]) {
  const f = frameOf(b, O), {main, trim, accent} = theme.colours, top = TOWER.rise + RING.outer + 2;
  f.fill(cx - RING.outer, 0, cz - RING.outer, cx + RING.outer, 0, cz + RING.outer, 0); // the ring's floor lies level with the walks, in a pit
  f.fill(cx - RING.outer, -1, cz - RING.outer, cx + RING.outer, -1, cz + RING.outer, ID.basalt_brick);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) f.fill(cx + dx * MAST_HALF, 0, cz + dz * MAST_HALF, cx + dx * MAST_HALF, top, cz + dz * MAST_HALF, ID.oak_log);
  for (let y = MAST_BAND; y < top; y += MAST_BAND) {
    const colour = (y / MAST_BAND) & 1 ? plasterOf(main) : plasterOf(trim), lo = -MAST_HALF, hi = MAST_HALF;
    f.fill(cx + lo, y, cz + lo, cx + hi, y, cz + lo, colour); f.fill(cx + lo, y, cz + hi, cx + hi, y, cz + hi, colour);
    f.fill(cx + lo, y, cz + lo, cx + lo, y, cz + hi, colour); f.fill(cx + hi, y, cz + lo, cx + hi, y, cz + hi, colour);
  }
  f.fill(cx - MAST_HALF, top + 1, cz - MAST_HALF, cx + MAST_HALF, top + 1, cz + MAST_HALF, plasterOf(accent));
  f.set(cx, top + 2, cz, ID[theme.lamp]);
}

/** Command. The swing ship's frame: two A-frames either side of the hull and the axle's ends, which the hull's arms (rides.js) turn on. */
function drawShip(b, O, theme, [cx, cz]) {
  const f = frameOf(b, O), {accent} = theme.colours, axle = SHIP_BASE + ARM_HEIGHT + 1, reach = 9;
  for (const z of [cz - 6, cz + 6]) for (const side of [-1, 1]) {
    for (const [x, y] of lineCells([cx + 0.5, axle + 0.5], [cx + side * reach + 0.5, 1.5])) { f.set(x, y, z, ID.oak_log); f.set(x + side, y, z, ID.oak_log); }
  }
  for (const z of [cz - 6, cz - 5, cz + 5, cz + 6]) f.set(cx, axle, z, ID.oak_log);
  for (const z of [cz - 6, cz + 6]) f.set(cx, axle + 1, z, plasterOf(accent));
  f.fill(cx - 4, 0, cz - 8, cx + 4, 0, cz + 8, ID.chalk_brick);
}

/** Command. The observation wheel's two A-frame legs and its boarding platform (fenced, open toward the walk). */
function drawWheel(b, O, theme, [cx, cz], front) {
  const f = frameOf(b, O), {half, z0, z1} = WHEEL_PLATFORM, hubZ = wheelHubZ(cz), {main} = theme.colours;
  for (const z of [hubZ - 3, hubZ + 3]) for (const side of [-1, 1]) {
    for (const [x, y] of lineCells([cx - 0.5, WHEEL_BIG.hubY - 0.5], [cx + side * WHEEL_REACH + 0.5, 1.5])) { f.set(x, y, z, ID.oak_log); f.set(x + side, y, z, ID.oak_log); }
  }
  f.fill(cx - half, 0, hubZ + z0, cx + half, 0, hubZ + z1, ID.pavers);
  f.fill(cx - half, 1, hubZ + z0, cx + half, 1, hubZ + z1, plasterOf(main));
  f.fill(cx - half, 2, hubZ + z1, cx + half, 2, hubZ + z1, ID.fence);
  f.fill(cx - half, 2, hubZ + z0, cx - half, 2, hubZ + z1, ID.fence); f.fill(cx + half, 2, hubZ + z0, cx + half, 2, hubZ + z1, ID.fence);
  f.fill(cx + front * half, 2, hubZ + z0, cx + front * half, 2, hubZ + z1, 0); // open toward the walk
}

/** Pure function. The z of the observation wheel's hub for a bay middle z (the platform is south of the cabins: the wheel stands a little north of the middle). @example wheelHubZ(20) // 18 */
export const wheelHubZ = cz => cz - 2;

/** Command. The carousel's pit: the ground is dug under the turning floor so that its top lies level with the walks, and four lamp posts stand round it. */
function drawCarousel(b, O, theme, [cx, cz]) {
  const f = frameOf(b, O);
  f.fill(cx - CAROUSEL_PIT, 0, cz - CAROUSEL_PIT, cx + CAROUSEL_PIT - 1, 0, cz + CAROUSEL_PIT - 1, 0);
  f.fill(cx - CAROUSEL_PIT, -1, cz - CAROUSEL_PIT, cx + CAROUSEL_PIT - 1, -1, cz + CAROUSEL_PIT - 1, ID.basalt_brick);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = cx + dx * CAROUSEL_LAMPS, z = cz + dz * CAROUSEL_LAMPS; f.fill(x, 1, z, x, LAMP_HEIGHT - 1, z, ID.fence); f.set(x, LAMP_HEIGHT, z, ID[theme.lamp]); }
}

/** Command. The bumper car arena: a flagstone floor, walls with a gap toward the walk, posts, and a roof of beams with lights under it. */
function drawArena(b, O, theme, [cx, cz], front) {
  const f = frameOf(b, O), {main, trim} = theme.colours, x0 = cx - ARENA_HALF.x, x1 = cx + ARENA_HALF.x, z0 = cz - ARENA_HALF.z, z1 = cz + ARENA_HALF.z, gateX = cx + front * ARENA_HALF.x;
  f.fill(x0, 0, z0, x1, 0, z1, ID.flagstone);
  for (let x = x0 + 1; x < x1; x++) f.set(x, 0, cz, ID.chalk_brick);
  const wall = (x, z) => { f.fill(x, 1, z, x, 2, z, plasterOf(main)); f.set(x, 3, z, slabOf(trim)); };
  for (let x = x0; x <= x1; x++) { wall(x, z0); wall(x, z1); }
  for (let z = z0 + 1; z < z1; z++) for (const x of [x0, x1]) if (x !== gateX || Math.abs(z - cz) > ARENA_GATE) wall(x, z);
  for (const x of [x0, cx, x1]) for (const z of [z0, z1]) f.fill(x, 4, z, x, ARENA_ROOF - 1, z, ID.oak_log);
  f.fill(x0, ARENA_ROOF, z0, x1, ARENA_ROOF, z0, ID.oak_planks); f.fill(x0, ARENA_ROOF, z1, x1, ARENA_ROOF, z1, ID.oak_planks);
  for (let x = x0 + 3; x < x1; x += 4) { f.fill(x, ARENA_ROOF, z0, x, ARENA_ROOF, z1, ID.oak_planks); for (let z = z0 + 2; z < z1; z += 2) f.set(x, ARENA_ROOF - 1, z, ID[theme.lamp]); }
}
/** The static draw of the five first feature kinds (the others are scenes, scenes/index.js). */
const DRAW = {tower: drawTower, ship: drawShip, wheel: drawWheel, carousel: drawCarousel, cars: drawArena};

const shift = (r, O) => [r[0] + O[0], r[1] + O[2], r[2] + O[0], r[3] + O[2]];

/** Command. Draws a feature of any kind: the old five by their own functions, the others as scenes in a feature frame. */
function drawFeature(b, O, look, feature, seed) {
  const centre = featureAt(feature), front = bayFrame(feature.bay).front[0];
  if (DRAW[feature.kind]) return DRAW[feature.kind](b, O, look, centre, front);
  return SCENES[feature.kind].draw(featureFrame(b, O, centre, front), look, {seed, O, centre, front});
}

/**
 * Query. The plan of a funfair whose middle is (x, z) on ground level L.
 *
 * @param {object} gen - terrain generator (its seed picks the layout)
 * @param {{x: number, z: number, L: number, theme?: string, layout?: string, ix?: number, iz?: number}} o - the town cell `ix, iz` picks the theme when none is named (layout.js themeForCell)
 * @returns {{kind: string, rect: number[], centre: number[], parts: object[], park: {origin: number[], L: number, theme: string, layout: string, colourKey: string, features: {kind: string, bay: object}[]}, view: object}}
 */
export function planFunfair(gen, {x, z, L, theme: wanted, layout: wantedLayout, ix, iz}) {
  const O = [x, L, z], {theme, layout, features} = layoutOf(gen.seed, x, z, {theme: wanted, layout: wantedLayout, ix, iz}), look = THEMES[theme];
  const parts = [
    {rect: shift([-HALF - BLEND, -HALF - BLEND, HALF + BLEND, HALF + BLEND], O), draw: b => drawGround(b, O, L, features, layout, look)},
    {rect: shift([-HALF, -HALF, HALF, HALF], O), draw: b => drawLights(b, O, look, layout)},
    {rect: shift([-GATE.half - 3, HALF - 2, GATE.half + 3, HALF + 2], O), draw: b => drawGate(frameOf(b, O), look)},
    {rect: shift([-HALF, -HALF, HALF, HALF], O), draw: b => drawDecor(frameOf(b, O), look, layout, gen.seed + x + z)},
    ...features.map(feature => ({
      rect: shift([feature.bay.x0, feature.bay.z0, feature.bay.x1, feature.bay.z1], O),
      draw: b => drawFeature(b, O, look, feature, gen.seed + x * 31 + z),
    })),
  ];
  const booths = boothsOf(gen.seed, x, z, layout, features);
  for (const booth of booths) parts.push({rect: growRect(boothRect(booth, x, z), 1), draw: b => drawFront(makeFrame(b, x + booth.x, z + booth.z, booth.rot), L, frontSpec(booth.role, booth.seed, "fair"))});
  const view = {x: x + 0.5, y: L + 2, z: z + HALF + 9.5, yaw: 0, pitch: 0.05};
  return {kind: "funfair", rect: [x - HALF - BLEND, z - HALF - BLEND, x + HALF + BLEND, z + HALF + BLEND], centre: [x, z], parts, park: {origin: O, L, theme, layout, booths, colourKey: `${look.colours.main}/${look.colours.trim}/${look.colours.accent}`, features}, view};
}

/** Query. A forced funfair at (x, z) (a request may name the `theme` and the `layout`): the ground level is the ground there. */
export const forcedFunfair = (gen, req, L) => planFunfair(gen, {x: req.x, z: req.z, L, theme: req.theme, layout: req.layout});

/** Query. The natural kind of the funfairs, for structures/kinds.js: beside a town, like a theme park, on its own hash and clear of the same blockers. The theme comes from the town cell, so neighbouring towns differ. */
export const funfairKinds = blockers => [
  {name: "funfair", cell: TOWN_CELL, reach: 300, plan: (gen, ix, iz, near, at) => planNaturalThemePark(gen, ix, iz, near, at, blockers, {name: "funfair", salt: FAIR_SALT, half: HALF, chance: FAIR_CHANCE, make: (g, o) => planFunfair(g, {...o, ix, iz})})},
];
