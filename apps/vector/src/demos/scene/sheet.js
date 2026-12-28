/**
 * The "Character sheet" artboard of the Illustrated scene demo: Pebble, the Penguin Suite mascot, laid out like a studio
 * model sheet on warm paper. Front, three-quarter and back views at one scale; a row of expressions; the chick and a
 * height comparison; the construction (head circle, body ellipse, guides); and the palette with its hex values.
 */
import {rect, ellipse, text, solid, linear, NONE} from "../../doc/model.js";
import {P, G} from "./kit.js";
import {penguin, penguinBack, chick, HEAD, HEIGHT} from "./penguin.js";
import {PAPER, PENGUIN} from "./palette.js";

const MARGIN = 96;  // paper margin: the sheet's frame sits this far inside the artboard
const HERO_SCALE = 1.9;  // the three big views are drawn at this scale (196 units tall × 1.9 ≈ 372 px)
const HERO_BASELINE = 650;  // y of the heroes' feet
const FACE_SCALE = 0.95;  // scale of the expression row
const RULE_WIDTH = 1.5;  // thin rules and construction lines
const DISPLAY = "Fraunces", GROTESK = "Space Grotesk", MONO = "JetBrains Mono";
const PALETTE = [["Ink", PENGUIN.ink], ["Ink light", PENGUIN.inkLight], ["Cream", PENGUIN.cream], ["Cream shade", PENGUIN.creamShade], ["Gold", PENGUIN.gold], ["Gold deep", PENGUIN.goldDeep]];
const EXPRESSIONS = [["Curious", {expression: "open", lookX: 6, lookY: -8}], ["Delighted", {expression: "happy", beakOpen: true, tilt: -5}], ["Sleepy", {expression: "closed", tilt: 7}], ["Chirping", {expression: "open", beakOpen: true, lookY: -10}]];

/** Near-pure function (new id). A text label in the sheet's type scale. Examples: >>> label(0, 0, "Front").text → "Front" */
const label = (x, y, content, o = {}) => text(x, y, content, {name: o.name ?? content, font: GROTESK, weight: 500, size: 15, spacing: 180, fill: solid(PAPER.muted), ...o});

/** Near-pure function (new ids). A thin horizontal rule. Examples: >>> rule(0, 0, 100).h → 1.5 */
const rule = (x, y, w) => rect(x, y, w, RULE_WIDTH, {name: "Rule", fill: solid(PAPER.rule), stroke: NONE});

/**
 * Near-pure function (new ids). The construction overlay for the front view: head circle, body ellipse, the centre
 * line and the eye line, in dashed accent lines, placed to match a penguin standing at (x, y) at scale s.
 *
 * Examples:
 *     >>> construction(0, 0, 2).name
 *     "Construction"
 */
function construction(x, y, s) {
  const line = {fill: NONE, stroke: solid(PAPER.accent, 0.8), strokeWidth: RULE_WIDTH, dash: [6, 5]};
  const top = y - HEIGHT * s, eyeY = y + (HEAD.cy - 6) * s, half = 84 * s;
  return G("Construction", [
    ellipse(x + HEAD.cx * s, y + HEAD.cy * s, HEAD.r * s, HEAD.r * s, {name: "Head circle", ...line}),
    ellipse(x, y - 60 * s, 70 * s, 62 * s, {name: "Body ellipse", ...line}),
    P(`M${x} ${top - 20}V${y + 14}`, {name: "Centre line", ...line}),
    P(`M${x - half} ${eyeY}H${x + half}`, {name: "Eye line", ...line}),
    P(`M${x - half} ${y}H${x + half}`, {name: "Ground line", ...line}),
  ]);
}

/**
 * Near-pure function (new ids). Pebble's sheet: three views, expressions, size comparison, construction and palette.
 *
 * Args:
 *     w, h (number): the artboard size
 *
 * Returns:
 *     Node[]
 *
 * Examples:
 *     >>> characterSheet(1920, 1080).length > 5
 *     true
 */
export function characterSheet(w, h) {
  const colW = (w - 2 * MARGIN) / 4, centre = i => MARGIN + colW * (i + 0.5);
  const title = G("Title", [
    text(MARGIN, 132, "Pebble", {name: "Title", font: DISPLAY, weight: 700, size: 76, fill: solid(PAPER.ink)}),
    label(MARGIN + 300, 128, "CHARACTER SHEET  ·  PENGUIN SUITE MASCOT", {name: "Subtitle", size: 17}),
    text(w - MARGIN, 128, "v1.0  ·  front, three-quarter, back", {name: "Meta", font: MONO, size: 15, align: "end", fill: solid(PAPER.muted)}),
    rule(MARGIN, 160, w - 2 * MARGIN),
  ]);
  const views = G("Views", [
    G("Front", [construction(centre(0), HERO_BASELINE, HERO_SCALE), penguin({x: centre(0), y: HERO_BASELINE, s: HERO_SCALE, name: "Pebble front", rim: 0.35})]),
    G("Three-quarter", [penguin({x: centre(1), y: HERO_BASELINE, s: HERO_SCALE, name: "Pebble three-quarter", lookX: -10, lookY: -4, tilt: 4, flipR: -28, rim: 0.35})]),
    G("Back", [penguinBack({x: centre(2), y: HERO_BASELINE, s: HERO_SCALE, name: "Pebble back", flipL: -8, flipR: 8, rim: 0.35})]),
    label(centre(0), HERO_BASELINE + 44, "FRONT", {align: "middle"}),
    label(centre(1), HERO_BASELINE + 44, "THREE-QUARTER", {align: "middle"}),
    label(centre(2), HERO_BASELINE + 44, "BACK", {align: "middle"}),
  ]);
  const compareX = MARGIN + colW * 3 + 30;
  const comparison = G("Size comparison", [
    penguin({x: compareX + 50, y: HERO_BASELINE, s: 1.35, name: "Pebble", expression: "happy", rim: 0.3}),
    chick({x: compareX + 165, y: HERO_BASELINE, s: 1.35, name: "Chick", rim: 0.3}),
    P(`M${compareX - 20} ${HERO_BASELINE - HEIGHT * 1.35}H${compareX + 280}`, {name: "Pebble height", fill: NONE, stroke: solid(PAPER.accent), strokeWidth: RULE_WIDTH, dash: [3, 4]}),
    label(compareX + 280, HERO_BASELINE - HEIGHT * 1.35 - 10, "196 UNITS", {align: "end", fill: solid(PAPER.accent)}),
    label(compareX + 125, HERO_BASELINE + 44, "WITH A CHICK", {align: "middle"}),
  ]);
  const faces = G("Expressions", EXPRESSIONS.flatMap(([name, o], i) => {
    const cx = MARGIN + 100 + i * 200;
    return [
      G(name, [rect(cx - 88, 736, 176, 250, {name: "Frame", r: 8, fill: solid("#fffaf0"), stroke: solid(PAPER.rule), strokeWidth: RULE_WIDTH}),
        penguin({x: cx, y: 944, s: FACE_SCALE, name: "Pebble " + name.toLowerCase(), rim: 0.3, shadow: false, ...o})]),
      label(cx, 972, name.toUpperCase(), {align: "middle", size: 13}),
    ];
  }));
  const swatches = G("Palette", PALETTE.flatMap(([name, hex], i) => {
    const x = MARGIN + 860 + (i % 3) * 330, y = 780 + Math.floor(i / 3) * 100;
    return [
      rect(x, y, 66, 66, {name: name + " swatch", r: 8, fill: solid(hex), stroke: solid(PAPER.rule), strokeWidth: RULE_WIDTH}),
      text(x + 82, y + 28, name, {name: name + " name", font: GROTESK, weight: 700, size: 19, fill: solid(PAPER.ink)}),
      text(x + 82, y + 54, hex.toUpperCase(), {name: name + " hex", font: MONO, size: 15, fill: solid(PAPER.muted)}),
    ];
  }));
  const notes = G("Notes", [
    label(MARGIN + 860, 750, "PALETTE", {size: 13}),
    text(MARGIN + 860 + 660, 756, "Round shapes, one warm accent, rim light from the left.", {name: "Note", font: DISPLAY, italic: true, size: 17, fill: solid(PAPER.muted), align: "end"}),
  ]);
  const frame = rect(MARGIN / 2, MARGIN / 2, w - MARGIN, h - MARGIN, {name: "Sheet frame", r: 14, fill: NONE, stroke: solid(PAPER.rule), strokeWidth: RULE_WIDTH * 1.4});
  const ground = rect(MARGIN, HERO_BASELINE - 2, w - 2 * MARGIN, 4, {name: "Ground", fill: linear([[0, PAPER.rule, 0], [0.5, PAPER.rule], [1, PAPER.rule, 0]], 0), stroke: NONE});
  return [frame, title, ground, views, comparison, faces, notes, swatches];
}
