/**
 * The deck data model: plain JSON, saved as-is in a .pslides file. Every function here is pure except newId.
 * The full schema is documented in apps/slides/README.md ("Deck format"); keep the two in step.
 *
 * Coordinates are slide units: a 16:9 slide is 1280 x 720 units (96 units per inch, so 13.333 x 7.5 in, the wide
 * slide size of presentation files). Angles are degrees clockwise.
 */
import {themeById} from "./themes.js";
import {buildMaster} from "./masters.js";

export const SLIDE_W = 1280;
export const SLIDE_H = 720;
export const FORMAT = "penguin-slides";
export const FORMAT_VERSION = 1;

let counter = 0;
/**
 * Near-pure function (advances a module counter and reads the clock). A short id unique within this session and,
 * by its time prefix, very likely across decks.
 *
 * @param {string} [prefix] - e.g. "el"
 * @returns {string}
 *
 * @example newId("el") // "el-lq3k9x-1"
 */
export function newId(prefix = "id") {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

/**
 * Pure function. A text run: a stretch of text with one formatting. Unset keys inherit from the body defaults.
 *
 * @param {string} text
 * @param {object} [style] - b, i, u, s (booleans), color, size (slide units), font, highlight, baseline ("sup"|"sub"), link
 * @returns {{text: string}}
 *
 * @example run("Hi", {b: true}) // {text: "Hi", b: true}
 */
export function run(text, style = {}) {
  return {text, ...style};
}

/**
 * Pure function. A paragraph of runs. `list` is null, "bullet" or "number"; `level` is the indent level 0–8 (MAX_LEVEL).
 *
 * @param {Array<object>|string} runs - runs, or a string for one plain run
 * @param {object} [props] - align, list, level, lineHeight, spaceBefore, spaceAfter
 * @returns {object}
 *
 * @example para("Point", {list: "bullet"}).runs[0].text // "Point"
 */
export function para(runs, props = {}) {
  return {align: "left", list: null, level: 0, ...props, runs: typeof runs === "string" ? [run(runs)] : runs};
}

/**
 * Pure function. A text body: paragraphs plus defaults every run inherits.
 *
 * @param {Array<object>|string} paragraphs - paragraphs, or a string split on newlines into plain paragraphs
 * @param {object} [props] - vAlign ("top"|"middle"|"bottom"), padding [t, r, b, l], autofit ("none"|"shrink"|"resize"), defaults {font, size, color, b, i}
 * @returns {object}
 *
 * @example textBody("a\nb").paragraphs.length // 2
 * @example textBody("x", {defaults: {size: 40}}).defaults.size // 40
 */
export function textBody(paragraphs = "", props = {}) {
  const list = typeof paragraphs === "string" ? paragraphs.split("\n").map(line => para(line)) : paragraphs;
  return {vAlign: "top", padding: [8, 12, 8, 12], autofit: "none", ...props,
    defaults: {font: "body", size: 24, color: "text", ...props.defaults}, paragraphs: list};
}

/**
 * Pure function. The plain text of a text body, paragraphs joined by newlines.
 *
 * @param {object|undefined} body
 * @returns {string}
 *
 * @example plainText(textBody("a\nb")) // "a\nb"
 * @example plainText(undefined) // ""
 */
export function plainText(body) {
  return body ? body.paragraphs.map(p => p.runs.map(r => r.text).join("")).join("\n") : "";
}

/**
 * Near-pure function (new id). A shape element. A text box is a "rect" shape with no fill and no stroke and
 * `textbox: true` (it grows to fit its text). Every shape may hold text.
 *
 * @param {object} props - geom (see shapes.js), x, y, w, h, fill, stroke, shadow, text…
 * @returns {object}
 *
 * @example shape({geom: "ellipse", x: 0, y: 0, w: 100, h: 100}).type // "shape"
 */
export function shape(props) {
  return {id: newId("el"), type: "shape", geom: "rect", x: 100, y: 100, w: 320, h: 180, rot: 0, flipH: false, flipV: false, opacity: 1,
    fill: {type: "solid", color: "accent1"}, stroke: null, shadow: null, ...props};
}

/**
 * Near-pure function (new id). A text box: a transparent rect that grows to fit its text.
 *
 * @param {object|string} text - text body or plain string
 * @param {object} [props] - geometry and other shape props
 * @returns {object}
 *
 * @example textBox("Hello", {x: 10}).textbox // true
 */
export function textBox(text, props = {}) {
  return shape({geom: "rect", textbox: true, fill: {type: "none"}, stroke: null, w: 480, h: 60,
    text: typeof text === "string" ? textBody(text, {autofit: "resize"}) : text, ...props});
}

/**
 * Near-pure function (new id). An image element showing an asset of the deck. `crop` trims each side by a fraction
 * of the image (0–1), so the element shows the rest scaled to its box.
 *
 * @param {string} assetId - key into deck.assets
 * @param {object} [props]
 * @returns {object}
 *
 * @example image("a1").crop // {l: 0, t: 0, r: 0, b: 0}
 */
export function image(assetId, props = {}) {
  return {id: newId("el"), type: "image", assetId, x: 200, y: 120, w: 480, h: 320, rot: 0, flipH: false, flipV: false, opacity: 1,
    crop: {l: 0, t: 0, r: 0, b: 0}, radius: 0, stroke: null, shadow: null, ...props};
}

/**
 * Near-pure function (new id). A table: column widths (slide units) and rows of cells, each cell a text body.
 *
 * @param {string[][]} grid - cell texts, row by row; the first row is the header when style.header
 * @param {object} [props]
 * @returns {object}
 *
 * @example table([["A", "B"], ["1", "2"]]).rows.length // 2
 */
export function table(grid, props = {}) {
  const w = props.w ?? 640, h = props.h ?? grid.length * 48;
  const cols = grid[0].map(() => w / grid[0].length);
  const rows = grid.map(cells => ({h: h / grid.length, cells: cells.map(text => ({text: textBody(text, {padding: [6, 10, 6, 10], vAlign: "middle", defaults: {size: 18}}), fill: null}))}));
  return {id: newId("el"), type: "table", x: 320, y: 200, w, h, rot: 0, opacity: 1, cols, rows,
    style: {header: true, banded: true, firstCol: false, accent: "accent1", border: "muted/40"}, ...props};
}

/**
 * Near-pure function (new id). A chart drawn from its own data: categories along one axis, one or more series.
 *
 * @param {"bar"|"column"|"line"|"area"|"pie"|"donut"} chartType - "bar" is horizontal, "column" vertical
 * @param {{categories: string[], series: Array<{name: string, values: number[], color?: string}>}} data
 * @param {object} [props]
 * @returns {object}
 *
 * @example chart("pie", {categories: ["a"], series: [{name: "s", values: [1]}]}).chartType // "pie"
 */
export function chart(chartType, data, props = {}) {
  return {id: newId("el"), type: "chart", chartType, x: 240, y: 140, w: 800, h: 460, rot: 0, opacity: 1, data,
    options: {title: "", legend: "bottom", labels: false, gridlines: true, stacked: false, smooth: false, axisMin: null, axisMax: null, numberFormat: "", fontSize: 16}, ...props};
}

/**
 * Near-pure function (new id). A connector line between two points; an end attached to a shape names it and one of
 * its connection sites (shapes.js), and follows the shape when it moves.
 *
 * @param {{x: number, y: number, elementId?: string, site?: number}} start
 * @param {{x: number, y: number, elementId?: string, site?: number}} end
 * @param {object} [props] - route ("straight"|"elbow"|"curved"), stroke, headEnd/tailEnd ("none"|"arrow"|"triangle"|"oval"|"diamond")
 * @returns {object}
 *
 * @example connector({x: 0, y: 0}, {x: 10, y: 0}).route // "straight"
 */
export function connector(start, end, props = {}) {
  return {id: newId("el"), type: "connector", start, end, route: "straight", rot: 0, opacity: 1,
    stroke: {color: "text", width: 3, dash: "solid"}, headEnd: "none", tailEnd: "triangle", ...props};
}

/**
 * Near-pure function (new id). A group: its children keep absolute slide coordinates; its box is their bounds.
 *
 * @param {object[]} children
 * @returns {object}
 *
 * @example group([shape({x: 0, y: 0, w: 10, h: 10}), shape({x: 20, y: 5, w: 10, h: 10})]).w // 30
 */
export function group(children) {
  return {id: newId("el"), type: "group", rot: 0, opacity: 1, children, ...boundsOf(children)};
}

/**
 * Pure function. The axis-aligned bounds of elements (rotation ignored; connectors use their end points).
 *
 * @param {object[]} elements
 * @returns {{x: number, y: number, w: number, h: number}}
 *
 * @example boundsOf([{x: 0, y: 0, w: 10, h: 10}, {x: 20, y: 5, w: 10, h: 10}]) // {x: 0, y: 0, w: 30, h: 15}
 */
export function boundsOf(elements) {
  const boxes = elements.map(boxOf);
  const x = Math.min(...boxes.map(b => b.x)), y = Math.min(...boxes.map(b => b.y));
  return {x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y};
}

/**
 * Pure function. An element's box; a connector's box spans its two end points.
 *
 * @param {object} el
 * @returns {{x: number, y: number, w: number, h: number}}
 *
 * @example boxOf({type: "connector", start: {x: 10, y: 50}, end: {x: 0, y: 0}}) // {x: 0, y: 0, w: 10, h: 50}
 */
export function boxOf(el) {
  if (el.type !== "connector") return {x: el.x, y: el.y, w: el.w, h: el.h};
  const x = Math.min(el.start.x, el.end.x), y = Math.min(el.start.y, el.end.y);
  return {x, y, w: Math.abs(el.end.x - el.start.x), h: Math.abs(el.end.y - el.start.y)};
}

/**
 * Near-pure function (new ids). A slide from one of the master's layouts: a copy of each placeholder, empty, so it
 * shows its prompt in the editor. Placeholders without their own x/y/w/h follow the layout (resolveSlide).
 *
 * @param {object} layout - a layout of a master
 * @returns {object}
 *
 * @example // newSlide(deck.masters[0].layouts[1]).layoutId === deck.masters[0].layouts[1].id
 */
export function newSlide(layout) {
  const elements = layout.elements.filter(el => el.placeholder).map(el => ({
    id: newId("el"), type: el.type, geom: el.geom ?? "rect", placeholder: el.placeholder, rot: 0, opacity: 1,
    ...(el.type === "shape" ? {fill: {type: "none"}, stroke: null, shadow: null, text: {paragraphs: [para("", paraStyle(el.text?.paragraphs?.[0]))]}} : {}),
  }));
  return {id: newId("slide"), layoutId: layout.id, background: null, elements, notes: "", hidden: false,
    transition: {effect: "none", duration: 0.6, direction: "left"}, animations: [], advance: {onClick: true, after: null}};
}

/**
 * Pure function. A paragraph's style without its runs (what a new paragraph copies).
 *
 * @param {object|undefined} p
 * @returns {object}
 *
 * @example paraStyle({align: "center", runs: [{text: "x"}]}) // {align: "center"}
 */
export function paraStyle(p) {
  const {runs, ...style} = p ?? {};
  return style;
}

/**
 * Near-pure function (new ids). A new deck with one title slide, in a built-in theme.
 *
 * @param {string} [themeId]
 * @returns {object}
 *
 * @example newDeck("paper").slides.length // 1
 */
export function newDeck(themeId = "aurora") {
  const theme = themeById(themeId);
  const master = buildMaster(theme);
  return {format: FORMAT, version: FORMAT_VERSION, title: "Untitled deck", size: {w: SLIDE_W, h: SLIDE_H}, theme, masters: [master],
    slides: [newSlide(master.layouts[0])], assets: {}};
}

/**
 * Pure function. The master and layout a slide uses (the first master's first layout if its id is gone).
 *
 * @param {object} deck
 * @param {object} slide
 * @returns {{master: object, layout: object}}
 *
 * @example // layoutOf(deck, deck.slides[0]).layout.name === "Title"
 */
export function layoutOf(deck, slide) {
  for (const master of deck.masters) {
    const layout = master.layouts.find(item => item.id === slide.layoutId);
    if (layout) return {master, layout};
  }
  return {master: deck.masters[0], layout: deck.masters[0].layouts[0]};
}

/**
 * Pure function. A slide placeholder merged with the layout placeholder of the same kind: geometry it lacks and the
 * layout's text defaults (with the formatting of its empty prompt run) and paragraph style. Other elements pass through unchanged.
 *
 * @param {object} el - slide element
 * @param {object} layout
 * @returns {object}
 *
 * @example // resolveElement({placeholder: "title", text: {...}}, layout).x === layoutTitle.x
 */
export function resolveElement(el, layout) {
  if (!el.placeholder) return el;
  const source = layout.elements.find(item => item.placeholder === el.placeholder);
  if (!source) return {x: 100, y: 100, w: 400, h: 100, ...el};
  const merged = {...el};
  for (const key of ["x", "y", "w", "h"]) merged[key] ??= source[key];
  const {text: _, ...prompt} = source.text?.paragraphs?.[0]?.runs?.[0] ?? {};  // (agent-design2) formatting given to the layout placeholder's (empty) text in master view is its slides' default too
  const promptStyle = Object.fromEntries(Object.entries(prompt).filter(([, v]) => v !== undefined && v !== null));
  if (el.text && source.text) merged.text = {...source.text, ...el.text, defaults: {...source.text.defaults, ...promptStyle, ...el.text.defaults}, padding: el.text.padding ?? source.text.padding};
  merged.prompt = source.prompt;
  return merged;
}

/**
 * Pure function. Everything to draw for a slide, back to front: the background fill, the master's and the layout's
 * fixed elements (not selectable on the slide), and the slide's own elements with placeholders resolved.
 *
 * @param {object} deck
 * @param {object} slide
 * @returns {{background: object, under: object[], elements: object[]}}
 *
 * @example // resolveSlide(deck, slide).elements.length === slide.elements.length
 */
export function resolveSlide(deck, slide) {
  const {master, layout} = layoutOf(deck, slide);
  const under = layout.hideMaster || slide.hideMasterGraphics ? [] : [...master.elements];
  if (!slide.hideMasterGraphics) under.push(...layout.elements.filter(el => !el.placeholder));  // (agent-design) a slide may hide the master's and layout's graphics
  return {background: slide.background ?? layout.background ?? master.background, under, elements: slide.elements.map(el => resolveElement(el, layout))};
}

/**
 * Pure function. Find an element by id, searching inside groups too.
 *
 * @param {object[]} elements
 * @param {string} id
 * @returns {object|undefined}
 *
 * @example findElement([{id: "g", type: "group", children: [{id: "a"}]}], "a") // {id: "a"}
 */
export function findElement(elements, id) {
  for (const el of elements) {
    if (el.id === id) return el;
    if (el.type === "group") { const found = findElement(el.children, id); if (found) return found; }
  }
  return undefined;
}
