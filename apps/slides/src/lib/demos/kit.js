/**
 * Building blocks for the demo decks: a deck with the demo's own colours, fonts and master art, placeholders filled the
 * way the editor fills them, positioned text, icons, cropped photos, animations and transitions. Each demo module
 * composes its slides from these and the model factories (deck.js), so every demo is an ordinary, editable deck.
 *
 * Slide units: 1280 x 720 (see deck.js).
 */
import {newDeck, newSlide, paraStyle, para, run, textBody, shape, image, connector, newId} from "../model/deck.js";
import {iconPath} from "../../elements/insert.svelte.js";
import {connectionSites} from "../model/shapes.js";

export {para, run, textBody, shape, image, table, chart, connector, newId} from "../model/deck.js";

export const W = 1280, H = 720;  // the slide, in slide units
export const PHOTO = {w: 1600, h: 900};  // every generated demo photo's size in pixels (scripts/gen_photos.py)

/**
 * Near-pure function (new ids). A deck in a built-in theme, recoloured and re-typeset for a demo, with the theme's
 * decorations taken off its master and layouts (the demo draws its own art, so a change to the built-in designs never
 * clashes with a demo). Placeholders keep the layout geometry. The demo's art carries `themeDecor: true`, so applying
 * another theme from the Design tab replaces it like any theme art.
 *
 * @param {object} spec
 * @param {string} spec.title - deck title
 * @param {string} spec.themeId - built-in theme the deck starts from (aurora, paper, studio, …)
 * @param {string} spec.name - the demo's theme name, shown in the Design tab
 * @param {object} spec.colors - the ten theme slots (background, surface, text, muted, accent1…accent6)
 * @param {{heading: string, body: string}} spec.fonts
 * @param {object[]} [spec.masterArt] - decorations on every slide
 * @param {Object<string, {art?: object[], background?: object, hideMaster?: boolean}>} [spec.layoutArt] - per layout name
 * @returns {{deck: object, layout: (name: string) => object}}
 *
 * @example // demoDeck({title: "Launch", themeId: "studio", name: "Ember", colors, fonts}).layout("Title").name === "Title"
 */
export function demoDeck({title, themeId, name, colors, fonts, masterArt = [], layoutArt = {}}) {
  const deck = newDeck(themeId);
  deck.title = title;
  deck.theme = {...deck.theme, name, colors: {...colors}, fonts: {...fonts}, variant: "custom"};
  const master = deck.masters[0];
  master.name = `${name} master`;
  master.background = {type: "solid", color: "background"};
  master.elements = masterArt.map(decor);
  for (const layout of master.layouts) {
    const extra = layoutArt[layout.name] ?? {};
    layout.elements = [...(extra.art ?? []).map(decor), ...layout.elements.filter(el => el.placeholder)];
    layout.background = extra.background ?? null;
    if (extra.hideMaster) layout.hideMaster = true; else delete layout.hideMaster;
  }
  deck.slides = [];
  const layout = layoutName => {
    const found = master.layouts.find(item => item.name === layoutName);
    if (!found) throw new Error(`The master has no layout "${layoutName}"`);
    return found;
  };
  return {deck, layout};
}

/**
 * Pure function. Mark an element as theme art (fixed decoration of a master or layout).
 *
 * @param {object} el
 * @returns {object}
 *
 * @example decor({id: "a"}).themeDecor // true
 */
export function decor(el) {
  return {...el, themeDecor: true};
}

/**
 * Near-pure function (new ids). A slide on a layout with its placeholders filled. Content per placeholder kind is a
 * string (one paragraph per line), an array of paragraphs, or {paragraphs, ...geometry/text overrides}. Paragraphs
 * take the layout placeholder's paragraph style (alignment, bullets) unless they set their own.
 *
 * @param {object} layout - from demoDeck().layout(name)
 * @param {object} spec
 * @param {Object<string, string|object[]|object>} [spec.fill] - content by placeholder kind ("title", "body"…)
 * @param {object[]} [spec.elements] - further elements, drawn above the placeholders
 * @param {object[]} [spec.under] - elements drawn below the placeholders (backdrops, photos)
 * @param {string} spec.notes - speaker notes
 * @param {object} [spec.transition] - {effect, duration, direction}
 * @param {object[]} [spec.animations] - from anim()
 * @param {object} [spec.background] - a fill for this slide only
 * @returns {object}
 *
 * @example // slide(layout("Title Only"), {fill: {title: "Specs"}, notes: "…"}).elements[0].placeholder === "title"
 */
export function slide(layout, {fill = {}, elements = [], under = [], notes, transition, animations = [], background = null}) {
  if (!notes) throw new Error("Every demo slide has speaker notes");
  const base = newSlide(layout);
  const placeholders = base.elements.flatMap(el => {
    if (!(el.placeholder in fill)) return [];
    const source = layout.elements.find(item => item.placeholder === el.placeholder);
    return [placeholderWith(el, source, fill[el.placeholder])];
  });
  const unknown = Object.keys(fill).filter(kind => !base.elements.some(el => el.placeholder === kind));
  if (unknown.length) throw new Error(`Layout "${layout.name}" has no placeholder ${unknown.join(", ")}`);
  return {...base, background, elements: [...under, ...placeholders, ...elements], notes,
    transition: {effect: "fade", duration: 0.7, direction: "right", ...transition}, animations};
}

/**
 * Pure function. A slide placeholder holding content, styled like its layout placeholder.
 *
 * @param {object} el - the empty slide placeholder (newSlide)
 * @param {object} source - the layout placeholder
 * @param {string|object[]|object} content
 * @returns {object}
 *
 * @example placeholderWith({placeholder: "title"}, {text: {paragraphs: [{align: "center", runs: []}]}}, "Hi").text.paragraphs[0].align // "center"
 */
export function placeholderWith(el, source, content) {
  const {paragraphs: given, text: textProps = {}, ...overrides} = typeof content === "string" || Array.isArray(content) ? {paragraphs: content} : content;
  const style = paraStyle(source?.text?.paragraphs?.[0]);
  const list = typeof given === "string" ? given.split("\n").map(line => para(line)) : given;
  const paragraphs = list.map(p => ({...p, ...style, ...ownStyle(p)}));
  return {...el, ...overrides, text: {paragraphs, ...textProps}};
}

/**
 * Pure function. The paragraph keys a demo set on purpose (para() fills align, list and level with defaults, which
 * must not hide the layout's style): align/list only when not the defaults, every other key as given.
 *
 * @param {object} p
 * @returns {object}
 *
 * @example ownStyle({align: "left", list: null, level: 0, spaceAfter: 6, runs: []}) // {spaceAfter: 6}
 * @example ownStyle({align: "center", list: "bullet", level: 1, runs: []}) // {align: "center", list: "bullet", level: 1}
 */
export function ownStyle(p) {
  const {runs, align, list, level, ...rest} = p;
  return {...(align !== "left" ? {align} : {}), ...(list !== null ? {list} : {}), ...(level ? {level} : {}), ...rest};
}

/**
 * Near-pure function (new id). A positioned, fixed-size text frame (a shape with no fill) holding styled paragraphs.
 *
 * @param {string|object[]} content - text (lines become paragraphs) or paragraphs
 * @param {{x: number, y: number, w: number, h: number}} box
 * @param {object} [style] - text defaults (font, size, color, b, i) plus align, vAlign, padding, lineHeight, spacing, caps, name
 * @returns {object}
 *
 * @example text("Hello", {x: 0, y: 0, w: 200, h: 40}, {size: 30}).text.defaults.size // 30
 */
export function text(content, box, style = {}) {
  const {align = "left", vAlign = "top", padding = [0, 0, 0, 0], lineHeight, spacing, caps, name, autofit = "none", spaceAfter, ...defaults} = style;
  const runStyle = {...(spacing ? {spacing} : {}), ...(caps ? {caps} : {})};
  const lines = typeof content === "string" ? content.split("\n").map(line => para([run(line, runStyle)])) : content;
  const paragraphs = lines.map(p => ({...p, align: p.align !== "left" ? p.align : align, ...(lineHeight && !p.lineHeight ? {lineHeight} : {}), ...(spaceAfter !== undefined && p.spaceAfter === undefined ? {spaceAfter} : {})}));
  return shape({...box, ...(name ? {name} : {}), fill: {type: "none"}, stroke: null,
    text: textBody(paragraphs, {vAlign, padding, autofit, defaults})});
}

/**
 * Near-pure function (new id). A filled shape with optional stroke, shadow, rotation and text.
 *
 * @param {string} geom - a GEOMS key (shapes.js)
 * @param {{x: number, y: number, w: number, h: number}} box
 * @param {object|string} fill - a fill object, or a colour (solid fill)
 * @param {object} [props] - stroke, shadow, rot, adj, name, opacity, text…
 * @returns {object}
 *
 * @example box("ellipse", {x: 0, y: 0, w: 10, h: 10}, "accent1").fill // {type: "solid", color: "accent1"}
 */
export function box(geom, rect, fill, props = {}) {
  return shape({geom, ...rect, fill: typeof fill === "string" ? solid(fill) : fill, stroke: null, ...props});
}

/**
 * Pure function. A solid fill.
 *
 * @example solid("accent2") // {type: "solid", color: "accent2"}
 */
export function solid(color) {
  return {type: "solid", color};
}

/**
 * Pure function. A linear gradient through evenly spaced colours (CSS angle: 90 runs left to right, 180 top to bottom).
 *
 * @param {number} angle
 * @param {string[]} colors
 * @returns {object}
 *
 * @example linear(90, ["accent1", "accent2"]).stops[1] // {pos: 1, color: "accent2"}
 */
export function linear(angle, colors) {
  return {type: "gradient", angle, stops: colors.map((color, i) => ({pos: i / (colors.length - 1), color}))};
}

/**
 * Pure function. A radial gradient: a colour at the centre fading to another (default: the same colour, transparent).
 *
 * @param {string} color - e.g. "accent1/60"
 * @param {string} [outer]
 * @param {number} [cx] - centre, percent of the box
 * @param {number} [cy]
 * @returns {object}
 *
 * @example radial("accent1/60").stops[1].color // "accent1/0"
 */
export function radial(color, outer = `${color.split("/")[0]}/0`, cx = 50, cy = 50) {
  return {type: "radial", cx, cy, stops: [{pos: 0, color}, {pos: 1, color: outer}]};
}

/**
 * Pure function. A stroke.
 *
 * @example stroke("text", 2) // {color: "text", width: 2, dash: "solid"}
 */
export function stroke(color, width, dash = "solid") {
  return {color, width, dash};
}

/**
 * Pure function. A soft drop shadow.
 *
 * @example shadow(30, 12) // {color: "#000000/35", blur: 30, dx: 0, dy: 12}
 */
export function shadow(blur, dy, color = "#000000/35") {
  return {color, blur, dx: 0, dy};
}

/**
 * Query (reads the bundled icon set). A vector icon shape from the mdi set, as the Insert > Icon command makes.
 *
 * @param {string} name - mdi icon name, e.g. "weather-sunny"
 * @param {{x: number, y: number, w: number, h: number}} rect
 * @param {string} color
 * @returns {object}
 *
 * @example // icon("leaf", {x: 0, y: 0, w: 48, h: 48}, "accent3").geom === "icon"
 */
export function icon(name, rect, color) {
  return shape({geom: "icon", icon: name, iconPath: iconPath(name), name: name.replaceAll("-", " "), ...rect, fill: solid(color), stroke: null});
}

/**
 * Pure function. The crop that shows a photo in a box without stretching it: the box's aspect cut from the photo,
 * scaled by `zoom` (1 = as large as fits), centred on a focus point (fractions of the photo, clamped inside it).
 *
 * @param {{w: number, h: number}} natural - photo size
 * @param {{w: number, h: number}} rect - the box
 * @param {{x?: number, y?: number, zoom?: number}} [focus]
 * @returns {{l: number, t: number, r: number, b: number}}
 *
 * @example coverCrop({w: 1600, h: 900}, {w: 1280, h: 720}) // {l: 0, t: 0, r: 0, b: 0}
 * @example coverCrop({w: 1600, h: 900}, {w: 450, h: 900}, {x: 0.5}) // {l: 0.375, t: 0, r: 0.375, b: 0}
 * @example coverCrop({w: 1600, h: 900}, {w: 1600, h: 900}, {x: 1, y: 1, zoom: 2}) // {l: 0.5, t: 0.5, r: 0, b: 0}
 */
export function coverCrop(natural, rect, {x = 0.5, y = 0.5, zoom = 1} = {}) {
  const aspect = rect.w / rect.h, photoAspect = natural.w / natural.h;
  let fw = aspect > photoAspect ? 1 : aspect / photoAspect, fh = aspect > photoAspect ? photoAspect / aspect : 1;
  fw /= zoom; fh /= zoom;
  const l = Math.min(1 - fw, Math.max(0, x - fw / 2)), t = Math.min(1 - fh, Math.max(0, y - fh / 2));
  const r4 = v => Math.round(v * 10000) / 10000;
  return {l: r4(l), t: r4(t), r: r4(1 - fw - l), b: r4(1 - fh - t)};
}

/**
 * Near-pure function (new id). A photo element cropped to fill its box (see coverCrop).
 *
 * @param {string} assetId
 * @param {{x: number, y: number, w: number, h: number}} rect
 * @param {object} [props] - focus {x, y, zoom}, radius, stroke, shadow, rot, alt, name
 * @returns {object}
 *
 * @example photo("p1", {x: 0, y: 0, w: 1280, h: 720}).crop // {l: 0, t: 0, r: 0, b: 0}
 */
export function photo(assetId, rect, {focus, ...props} = {}) {
  return image(assetId, {...rect, crop: coverCrop(PHOTO, rect, focus), lockAspect: true, ...props});
}

/**
 * Near-pure function (new id). An animation of an element.
 *
 * @param {object} el - the element (its id is used)
 * @param {"entrance"|"emphasis"|"exit"} kind
 * @param {string} effect - see effects.js
 * @param {object} [props] - trigger ("click"|"with"|"after", default "click"), delay, duration, direction, byParagraph, repeat
 * @returns {object}
 *
 * @example anim({id: "e"}, "entrance", "fade").trigger // "click"
 */
export function anim(el, kind, effect, props = {}) {
  return {id: newId("anim"), elementId: el.id, kind, effect, trigger: "click", delay: 0, duration: 0.6, ...props};
}

/**
 * Query (network: fetches bundled files). Load demo images and return deck assets keyed by the given ids: each image
 * becomes a data URL so a saved deck is self-contained.
 *
 * @param {Object<string, string>} urls - {assetId: url from a Vite asset import}
 * @returns {Promise<Object<string, {mime: string, name: string, data: string}>>}
 */
export async function loadAssets(urls) {
  const entries = await Promise.all(Object.entries(urls).map(async ([id, url]) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Demo image ${url} failed to load (${response.status})`);
    const blob = await response.blob();
    return [id, {mime: blob.type || "image/jpeg", name: `${id}.jpg`, data: await blobToDataURL(blob)}];
  }));
  return Object.fromEntries(entries);
}

/**
 * Query. A Blob as a data URL.
 *
 * @param {Blob} blob
 * @returns {Promise<string>}
 */
function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Could not read a demo image: ${reader.error?.message}`));
    reader.readAsDataURL(blob);
  });
}

/**
 * Near-pure function (new id). A connector attached to two shapes' connection sites (0 top, 1 right, 2 bottom,
 * 3 left for most shapes), so it follows them when they move.
 *
 * @param {object} a - start shape
 * @param {number} siteA
 * @param {object} b - end shape
 * @param {number} siteB
 * @param {object} [props] - route, stroke, headEnd, tailEnd, name
 * @returns {object}
 *
 * @example link(box("rect", {x: 0, y: 0, w: 10, h: 10}, "accent1"), 1, box("rect", {x: 50, y: 0, w: 10, h: 10}, "accent1"), 3).start.x // 10
 */
export function link(a, siteA, b, siteB, props = {}) {
  const pa = connectionSites(a)[siteA], pb = connectionSites(b)[siteB];
  return connector({x: pa.x, y: pa.y, elementId: a.id, site: siteA}, {x: pb.x, y: pb.y, elementId: b.id, site: siteB}, props);
}
