/**
 * The research hut of the "Illustrated scene" demo: a red field station in two-point-ish flat perspective (front gable
 * and a receding side wall), snow on the roof, warm windows that glow and spill light onto the snow, a chimney with
 * smoke, an antenna mast with a red light and a lamp post. Local coordinates: the front wall's foot is centred on (0, 0).
 */
import {rect, ellipse, solid, linear, radial, NONE} from "../../doc/model.js";
import {P, G, poly, smooth} from "./kit.js";
import {HUT, SNOW} from "./palette.js";

const WINDOW_GLOW_R = 46;  // radius of the halo round each lit window

/**
 * Near-pure function (new ids). A glowing window: halo behind, warm pane, cross bars.
 *
 * Args:
 *     pts ([[x, y]]): the pane's four corners (a parallelogram on the receding wall)
 *
 * Examples:
 *     >>> litWindow([[0, 0], [20, -2], [20, 18], [0, 20]]).name
 *     "Window"
 */
export function litWindow(pts, name = "Window") {
  const cx = pts.reduce((s, p) => s + p[0], 0) / 4, cy = pts.reduce((s, p) => s + p[1], 0) / 4;
  /** Pure function. Midpoint of two [x, y] points. @example mid([0, 0], [10, 4]) // [5, 2] */
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return G(name, [
    ellipse(cx, cy, WINDOW_GLOW_R, WINDOW_GLOW_R, {name: "Glow", stroke: NONE, blend: "screen", blur: 6, fill: radial([[0, HUT.window, 0.75], [0.4, HUT.window, 0.25], [1, HUT.window, 0]])}),
    P(poly(pts), {name: "Pane", fill: radial([[0, HUT.windowHot], [0.7, HUT.window], [1, "#f3a64a"]], 0.5, 0.5, 0.7), stroke: solid(HUT.trim), strokeWidth: 2.5, join: "round"}),
    P(poly([mid(pts[0], pts[1]), mid(pts[3], pts[2])], false) + poly([mid(pts[0], pts[3]), mid(pts[1], pts[2])], false), {name: "Bars", fill: NONE, stroke: solid(HUT.trim), strokeWidth: 1.6}),
  ]);
}

/**
 * Near-pure function (new ids). Smoke puffs drifting up and to the right from (x, y).
 *
 * Examples:
 *     >>> smoke(0, 0).children.length
 *     5
 */
export function smoke(x, y) {
  return G("Smoke", [0, 1, 2, 3, 4].map(i => ellipse(x + i * 9 + i * i * 2.5, y - i * 22, 7 + i * 3.5, 6 + i * 3, {
    name: "Puff", stroke: NONE, blur: 2 + i * 1.5, fill: solid("#e8e4f2", 0.55 - i * 0.09)})));
}

/**
 * Near-pure function (new ids). The research hut.
 *
 * Args:
 *     m (number[]): placement matrix
 *
 * Examples:
 *     >>> hut([1, 0, 0, 1, 0, 0]).name
 *     "Research hut"
 */
export function hut(m) {
  const front = [[-60, 0], [60, 0], [60, -70], [0, -112], [-60, -70]];
  const side = [[60, 0], [176, -12], [176, -80], [60, -70]];
  const roof = [[0, -112], [116, -124], [184, -82], [66, -68]];
  const planks = Array.from({length: 6}, (_, i) => poly([[60, -10 - i * 11], [176, -22 - i * 11.3]], false)).join("");
  return G("Research hut", [
    G("Light spill", [
      ellipse(118, 22, 120, 26, {name: "Spill side", stroke: NONE, blend: "screen", fill: radial([[0, HUT.window, 0.55], [1, HUT.window, 0]])}),
      ellipse(0, 18, 70, 18, {name: "Spill door", stroke: NONE, blend: "screen", fill: radial([[0, HUT.window, 0.5], [1, HUT.window, 0]])}),
    ]),
    G("Mast", [
      P("M150 -96L150 -200M138 -176L162 -176M142 -156L158 -156", {name: "Antenna", fill: NONE, stroke: solid(HUT.metal), strokeWidth: 2.5, cap: "round"}),
      P("M150 -200L96 -118M150 -200L196 -90", {name: "Guy wires", fill: NONE, stroke: solid(HUT.metal, 0.6), strokeWidth: 1}),
      ellipse(150, -202, 14, 14, {name: "Mast light glow", stroke: NONE, blend: "screen", blur: 3, fill: radial([[0, "#ff6b6b", 0.9], [1, "#ff6b6b", 0]])}),
      ellipse(150, -202, 3.2, 3.2, {name: "Mast light", stroke: NONE, fill: solid("#ffd0c8")}),
    ]),
    rect(120, -132, 16, 30, {name: "Chimney", stroke: NONE, fill: linear([HUT.metal, "#2b3050"], 0)}),
    smoke(128, -146),
    P(poly(side), {name: "Side wall", fill: linear([[0, HUT.wallDark], [1, "#7f2634"]], 0)}),
    P(planks, {name: "Planks", fill: NONE, stroke: solid("#5e1c2a", 0.35), strokeWidth: 1.2}),
    P(poly(front), {name: "Front wall", fill: linear([[0, "#e85c48"], [1, HUT.wall]], 90)}),
    P(poly(roof), {name: "Roof", fill: solid(HUT.roof)}),
    P(smooth([[-4, -116], [40, -122], [116, -128], [150, -112], [190, -84], [176, -76], [160, -72], [140, -66], [120, -72], [100, -64], [80, -68], [62, -62]], false) + "L-4 -116Z",
      {name: "Roof snow", fill: linear([[0, SNOW.lit], [0.6, SNOW.light], [1, SNOW.mid]], 60)}),
    P("M-68 -64L0 -120L68 -64L60 -58L0 -108L-60 -58Z", {name: "Gable trim", fill: solid(HUT.trim)}),
    P(smooth([[-70, -62], [-40, -92], [0, -124], [40, -92], [70, -62], [62, -56], [52, -64], [40, -60], [0, -110], [-40, -60], [-52, -64], [-62, -56]], true, 0.6),
      {name: "Gable snow", fill: linear([SNOW.lit, SNOW.light], 90)}),
    litWindow([[-8, -94], [8, -94], [8, -78], [-8, -78]], "Attic window"),
    rect(-17, -52, 34, 52, {name: "Door", r: 3, stroke: NONE, fill: linear([HUT.door, "#5a2030"], 90)}),
    litWindow([[-9, -44], [9, -44], [9, -30], [-9, -30]], "Door window"),
    ellipse(11, -24, 2.4, 2.4, {name: "Handle", stroke: NONE, fill: solid(HUT.window)}),
    litWindow([[82, -54], [108, -57], [108, -30], [82, -27]], "Window 1"),
    litWindow([[128, -59], [154, -62], [154, -35], [128, -32]], "Window 2"),
    G("Lamp post", [
      P("M-92 0L-92 -64M-92 -64L-80 -64", {name: "Pole", fill: NONE, stroke: solid(HUT.metal), strokeWidth: 3, cap: "round"}),
      ellipse(-80, -60, 26, 26, {name: "Lamp glow", stroke: NONE, blend: "screen", blur: 4, fill: radial([[0, HUT.window, 0.85], [1, HUT.window, 0]])}),
      ellipse(-80, -60, 4, 4, {name: "Bulb", stroke: NONE, fill: solid(HUT.windowHot)}),
    ]),
    P(smooth([[-80, 6], [-50, -6], [-20, 2], [20, -4], [60, -8], [110, -16], [150, -14], [196, -6], [200, 10]], false) + "L-80 10Z", {name: "Drift", fill: linear([SNOW.lit, SNOW.mid], 90)}),
  ], {m});
}
