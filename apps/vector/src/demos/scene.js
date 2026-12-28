/**
 * Demo document "Illustrated scene": an Antarctic coast in polar twilight. The sun has just set behind the mountains,
 * an aurora unrolls over a crescent moon, icebergs drift on a sea that mirrors the afterglow, a red research hut
 * glows on the ice shelf, and a colony of Pebble penguins (the Penguin Suite mascot) gathers in the snow.
 *
 * Artboards: the wide scene (1920 × 1080), a phone wallpaper re-composition (1080 × 1920) and Pebble's character
 * sheet. Layers run back to front (Sky, Aurora, Far hills, Water, Ice, Hut, Characters, Foreground, Snow, Atmosphere)
 * and each holds one named group per artboard, so the Layers panel reads like the painting order of the scene.
 */
import {doc, artboard, layer, rect, ellipse, star, solid, linear, NONE} from "../doc/model.js";
import {translate} from "../doc/geom.js";
import {mulberry32, P, G, place, poly, smooth} from "./scene/kit.js";
import {sky, afterglow, stars, auroraRibbon, moon, ridge, mountainRange, haze, water, shimmer, iceberg, icebergWaterParts, snowBank, snowfall, vignette} from "./scene/landscape.js";
import {hut} from "./scene/hut.js";
import {penguin, penguinBack, chick} from "./scene/penguin.js";
import {characterSheet} from "./scene/sheet.js";
import {SKY, RANGE, ICE, SNOW, SHADOW, PAPER} from "./scene/palette.js";

const SCENE = {x: 0, y: 0, w: 1920, h: 1080, horizon: 610, sunX: 760};
const PHONE = {x: 2240, y: 0, w: 1080, h: 1920, horizon: 1235, sunX: 380};
const SHEET = {x: 0, y: 1320, w: 1920, h: 1080};
const SEED = 20261221;
const SWATCHES = ["#0a1230", "#3a3f7e", "#e08c8c", "#f7b98e", "#7dffd2", "#fff4dc", "#a9cbe6", "#557bb0", "#d9483b", "#ffd27a", "#1c2438", "#fbf4e6", "#ffc04d", "#ff9f43"];

/**
 * Pure function. The mirror image matrix about a horizontal line y = h (for reflections in the water).
 *
 * Examples:
 *     >>> mirrorY(100)
 *     [1, 0, 0, -1, 0, 200]
 */
const mirrorY = h => [1, 0, 0, -1, 0, 2 * h];

/**
 * Near-pure function (new ids; draws from rng). Three mountain ranges receding into the afterglow, haze between them,
 * and the nearest range's silhouette reused for its reflection.
 *
 * Args:
 *     f ({w, horizon, sunX}): frame;  rng (function);  heights ([[min, max]] per range, far → near)
 *
 * Returns:
 *     {ranges: Node, reflection: Node}
 *
 * Examples:
 *     >>> mountains(SCENE, mulberry32(1), [[60, 170], [40, 120], [20, 70]]).ranges.name
 *     "Mountains"
 */
function mountains(f, rng, heights) {
  /** Pure function. Ridge height scale at x (fraction of the width): 0.35 at the sun, up to 1 away from it. @example // sunX / w = 0.5: dip(0.5) // 0.35 */
  const dip = x => 0.35 + 0.65 * Math.min(1, Math.abs(x - f.sunX / f.w) * 2.6);  // ranges dip where the sun went down
  const ridges = heights.map(([lo, hi], i) => ridge(rng, f.w, f.horizon + 2, lo, hi, dip, 150 - i * 25));
  const names = ["Far range", "Middle range", "Near range"];
  const hazeColors = [SKY.peach, SKY.rose, SKY.low];
  const children = [];
  ridges.forEach((pts, i) => {
    children.push(mountainRange(pts, f.horizon + 2, RANGE[i], names[i]));
    children.push(haze(f.w, f.horizon - heights[i][1] * 0.6, f.horizon + 2, hazeColors[i], 0.55 - i * 0.12));
  });
  const reflectRidge = ridges[ridges.length - 1];
  const reflection = G("Range reflection", [
    P(poly(reflectRidge), {name: "Mirrored range", fill: linear([[0, RANGE[2].shade, 0.5], [1, RANGE[2].shade, 0.15]], 270), m: mirrorY(f.horizon + 2), blur: 2.5}),
  ]);
  return {ranges: G("Mountains", children), reflection};
}

/**
 * Near-pure function (new ids; draws from rng). The ice shelf the hut stands on: a snowy top with a drooping cornice
 * over a cliff of alternating blue facets that drops to the water, plus the cliff's reflection.
 *
 * Args:
 *     rng (function);  x0, x1 (number): shelf extent;  top (number): cliff top y;  waterY (number): cliff foot
 *
 * Returns:
 *     {shelf: Node, reflection: Node}
 *
 * Examples:
 *     >>> iceShelf(mulberry32(1), 1300, 1920, 760, 800).shelf.name
 *     "Ice shelf"
 */
function iceShelf(rng, x0, x1, top, waterY) {
  const xs = [x0 + 6];
  while (xs[xs.length - 1] < x1) xs.push(xs[xs.length - 1] + 50 + rng() * 50);
  /** Pure function. The shelf's top edge y at x: slopes up by 16 over the first 260 px. @example // x0=1300, top=760: topAt(1300) // 774; topAt(1560) // 758 */
  const topAt = x => top + 14 - Math.min(1, (x - x0) / 260) * 16;
  const tones = [[ICE.lit, ICE.mid], [ICE.light, ICE.shade], [ICE.mid, ICE.deep]];
  const facets = xs.slice(0, -1).map((xa, i) => {
    const xb = xs[i + 1], lean = (rng() - 0.5) * 10, [c1, c2] = tones[i === 0 ? 0 : 1 + (i % 2)];
    return P(poly([[xa, topAt(xa)], [xb, topAt(xb)], [xb + lean, waterY], [xa + (i === 0 ? -8 : 0), waterY]]), {name: "Cliff facet", fill: linear([c1, c2], 90)});
  });
  const outline = poly([[x0 + 6, topAt(x0)], ...xs.slice(1).map(x => [x, topAt(x)]), [xs[xs.length - 1], waterY], [x0 - 2, waterY]]);
  const lip = [];
  for (let x = x0; x < x1 + 40; x += 22 + rng() * 26) lip.push([x, topAt(x) + 4 + rng() * 9]);
  const snowTop = smooth([[x0 - 4, topAt(x0) + 4], [x0 + 60, top - 20], [x0 + 220, top - 30], [x0 + 420, top - 34], [x1 + 20, top - 44]]);
  const cornice = snowTop + `L${x1 + 20} ${lip[lip.length - 1][1]}` + smooth(lip.slice().reverse()).replace(/^M/, "L") + "Z";
  return {
    shelf: G("Ice shelf", [
      G("Cliff", facets),
      P(`M${x0 - 4} ${waterY}L${x1 + 10} ${waterY}`, {name: "Waterline foam", fill: NONE, stroke: solid("#e8f6ff", 0.75), strokeWidth: 3, cap: "round", blur: 1}),
      P(cornice, {name: "Shelf snow", fill: linear([[0, SNOW.warm], [0.4, SNOW.lit], [1, SNOW.light]], 90)}),
    ]),
    reflection: P(outline, {name: "Shelf reflection", fill: linear([[0, ICE.shade, 0.5], [1, ICE.shade, 0.05]], 270), m: mirrorY(waterY), blur: 2}),
  };
}

/**
 * Near-pure function (new ids; draws from rng). Little sparkles where the snow catches the light.
 *
 * Examples:
 *     >>> sparkles(mulberry32(9), [[0, 900], [500, 950]], 6).children.length
 *     6
 */
function sparkles(rng, area, count) {
  const [[x0, y0], [x1, y1]] = area;
  return G("Snow sparkles", Array.from({length: count}, () => star(x0 + rng() * (x1 - x0), y0 + rng() * (y1 - y0), 3 + rng() * 5, 4, 0.2,
    {name: "Sparkle", stroke: NONE, fill: solid("#ffffff", 0.7 + rng() * 0.3), blend: "screen"})));
}

/**
 * Near-pure function (new ids). A trail of paired footprints between two points.
 *
 * Examples:
 *     >>> footprints([0, 0], [100, 0], 5, 1).children.length
 *     10
 */
function footprints(from, to, steps, s) {
  const prints = [];
  for (let i = 0; i < steps; i++) {
    const t = i / steps, x = from[0] + (to[0] - from[0]) * t, y = from[1] + (to[1] - from[1]) * t, k = s * (0.6 + 0.4 * t);
    for (const side of [-1, 1]) prints.push(ellipse(x + side * 5 * k + (i % 2) * 6 * k, y, 3.2 * k, 1.6 * k, {name: "Print", stroke: NONE, fill: solid(SHADOW, 0.28), blend: "multiply"}));
  }
  return G("Footprints", prints);
}

/**
 * Near-pure function (new ids). Every layer's content for the wide scene, keyed by layer name, in scene coordinates.
 *
 * Returns:
 *     {[layerName]: Node[]}
 *
 * Examples:
 *     >>> Object.keys(wideScene()).includes("Characters")
 *     true
 */
function wideScene() {
  const f = SCENE, rng = mulberry32(SEED);
  const {ranges, reflection} = mountains(f, rng, [[90, 200], [50, 130], [24, 70]]);
  const big = place(1020, 742, 1.05), small = place(430, 650, 0.42), far = place(1240, 632, 0.26, true);
  const shelf = iceShelf(rng, 1330, f.w, 772, 806);
  const bankFront = [[-10, 1046], [300, 1062], [700, 1078], [1100, 1070], [1500, 1066], [1930, 1050]];
  return {
    "Sky": [sky(f.w, f.horizon), afterglow(f.w, f.horizon, f.sunX), stars(rng, f.w, f.horizon - 170), moon(1590, 150, 40)],
    "Aurora": [
      auroraRibbon(rng, [[-40, 330], [260, 250], [560, 290], [860, 200], [1160, 170], [1400, 230], [1960, 120]], 190, "Main ribbon"),
      auroraRibbon(rng, [[120, 140], [420, 110], [760, 150], [1060, 90], [1360, 60]], 110, "High ribbon"),
    ],
    "Far hills": [ranges],
    "Water": [
      water(f.w, f.horizon, f.h, f.sunX),
      G("Reflections", [
        P(`M0 ${f.horizon}H${f.w}V${f.h}H0Z`, {name: "Water mask"}),
        reflection, shelf.reflection,
        ...icebergWaterParts(big, "Big berg"), ...icebergWaterParts(small, "Small berg"), ...icebergWaterParts(far, "Far berg"),
      ], {clip: true}),
      shimmer(rng, f.w, f.horizon, f.h - 120, f.sunX, 46),
    ],
    "Ice": [iceberg(far, "Far berg"), iceberg(small, "Small berg"), iceberg(big, "Big berg"), shelf.shelf],
    "Hut": [hut(place(1640, 742, 0.92)), footprints([1560, 752], [1420, 780], 8, 0.8),
      penguin({x: 1500, y: 770, s: 0.3, name: "Visitor", lookX: 4, light: "left"}),
      penguin({x: 1462, y: 776, s: 0.27, name: "Visitor 2", flip: true, tilt: -8, light: "left"})],
    "Characters": [
      snowBank([[-10, 880], [180, 846], [420, 872], [700, 902], [1000, 918], [1260, 900], [1520, 906], [1930, 884]], f.h, "Colony bank", {},
        [[620, 1010, 260, 40], [1100, 980, 220, 30], [1700, 960, 260, 34], [80, 960, 160, 40]]),
      footprints([840, 930], [560, 968], 9, 1), sparkles(rng, [[40, 880], [1900, 1040]], 22),
      penguinBack({x: 860, y: 930, s: 0.5, name: "Lookout", flipR: -20, light: "left"}),
      penguin({x: 760, y: 936, s: 0.55, name: "Stargazer", lookY: -14, lookX: 4, tilt: -6, light: "left"}),
      penguin({x: 560, y: 950, s: 0.72, name: "Waver", tilt: 8, expression: "happy", flipL: -110, light: "right"}),
      penguin({x: 330, y: 972, s: 0.82, name: "Pebble", lookX: 3, flipR: -14, light: "right"}),
      chick({x: 420, y: 990, s: 0.78, name: "Chick", lookY: -8, lookX: -6, light: "right"}),
      penguin({x: 170, y: 1036, s: 1.02, name: "Singer", tilt: -7, expression: "happy", beakOpen: true, flipL: -28, flipR: -28, light: "right"}),
      penguinBack({x: 1350, y: 1092, s: 1.2, name: "Couple (left)", lean: 4, flipR: -38, light: "left"}),
      penguinBack({x: 1520, y: 1100, s: 1.05, name: "Couple (right)", lean: -3, flipL: -8, light: "left"}),
    ],
    "Foreground": [snowBank(bankFront, f.h + 10, "Front drift", {from: SNOW.light, mid: SNOW.mid, to: SNOW.shade})],
    "Snow": [snowfall(rng, f.w, f.h)],
    "Atmosphere": [vignette(f.w, f.h)],
  };
}

/**
 * Near-pure function (new ids). Every layer's content for the phone wallpaper, keyed by layer name: a tall sky with
 * the aurora swirling overhead and Pebble with a chick on an ice floe, looking up.
 *
 * Examples:
 *     >>> Object.keys(phoneScene()).includes("Sky")
 *     true
 */
function phoneScene() {
  const f = PHONE, rng = mulberry32(SEED + 1);
  const {ranges, reflection} = mountains(f, rng, [[80, 210], [50, 140], [20, 70]]);
  const berg = place(700, 1330, 0.8, true);
  return {
    "Sky": [sky(f.w, f.horizon), afterglow(f.w, f.horizon, f.sunX, 7), stars(rng, f.w, f.horizon - 380, 210, 30), moon(820, 250, 46)],
    "Aurora": [
      auroraRibbon(rng, [[-40, 900], [200, 760], [420, 820], [640, 620], [860, 560], [1120, 380]], 260, "Main ribbon"),
      auroraRibbon(rng, [[-40, 560], [240, 460], [520, 500], [800, 330], [1120, 260]], 150, "High ribbon"),
    ],
    "Far hills": [ranges],
    "Water": [
      water(f.w, f.horizon, f.h, f.sunX),
      G("Reflections", [P(`M0 ${f.horizon}H${f.w}V${f.h}H0Z`, {name: "Water mask"}), reflection, ...icebergWaterParts(berg, "Berg")], {clip: true}),
      shimmer(rng, f.w, f.horizon, f.h - 200, f.sunX, 40),
    ],
    "Ice": [iceberg(berg, "Berg")],
    "Characters": [
      snowBank([[-10, 1600], [200, 1570], [520, 1596], [820, 1580], [1090, 1610]], f.h, "Floe", {}, [[540, 1800, 380, 50], [900, 1700, 220, 40]]),
      sparkles(rng, [[40, 1600], [1040, 1880]], 14),
      penguin({x: 430, y: 1770, s: 1.5, name: "Pebble", lookY: -16, lookX: 5, tilt: -8, flipR: -30, light: "left"}),
      chick({x: 640, y: 1790, s: 1.25, name: "Chick", lookY: -14, lookX: -3, light: "left"}),
    ],
    "Snow": [snowfall(rng, f.w, f.h, 220, 50, 10)],
    "Atmosphere": [vignette(f.w, f.h)],
  };
}

/**
 * Near-pure function (new ids). The demo document: three artboards, layers back to front.
 *
 * Examples:
 *     >>> build().artboards.map(a => a.name)
 *     ["Polar twilight", "Phone wallpaper", "Character sheet"]
 */
export default function build() {
  const wide = wideScene(), phone = phoneScene();
  const order = ["Sky", "Aurora", "Far hills", "Water", "Ice", "Hut", "Characters", "Foreground", "Snow", "Atmosphere"];
  // Plain translated groups, not clipping groups: a clip isolates its children, and their blend modes would stop
  // reaching the art beneath. The artboards are spaced far enough apart that glows never spill onto a neighbour.
  /** Near-pure function (new node id). Wraps kids in a group named label, moved to the artboard frame f's origin. */
  const framed = (label, f, kids) => G(label, kids, f.x || f.y ? {m: translate(f.x, f.y)} : {});
  const layers = order.map(name => layer(name, [
    ...(wide[name] ? [framed("Scene · " + name, SCENE, wide[name])] : []),
    ...(phone[name] ? [framed("Wallpaper · " + name, PHONE, phone[name])] : []),
  ]));
  layers.push(layer("Character sheet", [G("Sheet", characterSheet(SHEET.w, SHEET.h), {m: translate(SHEET.x, SHEET.y)})]));
  return doc("Illustrated scene", [
    artboard("Polar twilight", SCENE.x, SCENE.y, SCENE.w, SCENE.h, SKY.top),
    artboard("Phone wallpaper", PHONE.x, PHONE.y, PHONE.w, PHONE.h, SKY.top),
    artboard("Character sheet", SHEET.x, SHEET.y, SHEET.w, SHEET.h, PAPER.bg),
  ], layers, SWATCHES);
}
