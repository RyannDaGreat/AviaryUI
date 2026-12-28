/**
 * Theme, slide size and master operations on plain deck data. Pure functions, except that rebuilt masters get new
 * element ids (near-pure). The commands that apply them inside edit() are in design-commands.svelte.js.
 *
 * Theme decorations are the elements a master or layout gets from its theme (`themeDecor: true`; decks saved before
 * that flag existed name them "deco-…"). Applying a theme swaps them and keeps everything the user added.
 */
import {buildMaster, standardLayouts} from "../lib/model/masters.js";
import {newId, newSlide} from "../lib/model/deck.js";
import {mapElement} from "../lib/model/geometry.js";

/**
 * Pure function. Whether an element is theme art (swapped when the theme changes) rather than the user's own.
 *
 * @param {object} el
 * @returns {boolean}
 *
 * @example isThemeDecor({id: "deco-x-1"}) // true
 * @example isThemeDecor({id: "el-1", themeDecor: true}) // true
 * @example isThemeDecor({id: "el-1"}) // false
 */
export function isThemeDecor(el) {
  return Boolean(el.themeDecor || el.id?.startsWith("deco-"));
}

/**
 * Near-pure function (new ids). The deck's masters redrawn in a theme: each master's background and decorations, and
 * every standard layout's background, decorations and placeholders, come from the theme. Layouts keep their ids and
 * names (so slides keep their layouts), the prompts the user typed, and every element the user added. Layouts with no
 * standard base (none of the built-in names) keep their own content and lose only theme art.
 *
 * @param {object[]} masters - deck.masters (plain data)
 * @param {object} theme - {decor, name, …}
 * @param {{w: number, h: number}} size - slide size
 * @returns {object[]}
 *
 * @example // themedMasters(deck.masters, themeById("noir"), deck.size)[0].layouts[0].id === deck.masters[0].layouts[0].id
 */
export function themedMasters(masters, theme, size) {
  const user = el => !isThemeDecor(el);
  return masters.map(master => {
    const fresh = buildMaster(theme, size);
    const layouts = master.layouts.map(layout => {
      const base = fresh.layouts.find(l => l.name === (layout.base ?? layout.name));
      if (!base) return {...layout, elements: layout.elements.filter(user)};
      const art = base.elements.filter(el => !el.placeholder);
      const mine = layout.elements.filter(el => user(el) && !el.placeholder);
      const placeholders = base.elements.filter(el => el.placeholder).map(ph => ({...ph, prompt: layout.elements.find(old => old.placeholder === ph.placeholder)?.prompt ?? ph.prompt}));
      const {hideMaster, ...rest} = base;
      return {...rest, ...(hideMaster ? {hideMaster} : {}), id: layout.id, name: layout.name, elements: [...art, ...mine, ...placeholders]};
    });
    return {...master, name: fresh.name, background: fresh.background, elements: [...fresh.elements, ...master.elements.filter(user)], layouts};
  });
}

/**
 * Pure function. A text body with every explicit size (body defaults, runs, paragraph spacing, padding) scaled.
 *
 * @param {object} body
 * @param {number} s - scale factor
 * @returns {object}
 *
 * @example scaleBody({defaults: {size: 20}, padding: [8, 12, 8, 12], paragraphs: [{runs: [{text: "a", size: 40}]}]}, 0.5).paragraphs[0].runs[0].size // 20
 * @example scaleBody({defaults: {size: 20}, paragraphs: []}, 0.5).defaults.size // 10
 */
export function scaleBody(body, s) {
  const k = v => (typeof v === "number" ? Math.round(v * s * 100) / 100 : v);
  return {...body, defaults: body.defaults && {...body.defaults, size: k(body.defaults.size)}, padding: body.padding?.map(k),
    paragraphs: body.paragraphs.map(p => ({...p, spaceBefore: k(p.spaceBefore), spaceAfter: k(p.spaceAfter), runs: p.runs.map(r => ({...r, size: k(r.size)}))}))};
}

/**
 * Pure function. An element's text scaled (its text body, a table's cells, a chart's font size, a group's children).
 *
 * @param {object} el
 * @param {number} s
 * @returns {object}
 *
 * @example scaleText({type: "chart", options: {fontSize: 16}}, 0.5).options.fontSize // 8
 */
export function scaleText(el, s) {
  const out = {...el};
  if (el.text) out.text = scaleBody(el.text, s);
  if (el.rows) out.rows = el.rows.map(row => ({...row, cells: row.cells.map(cell => (cell.text ? {...cell, text: scaleBody(cell.text, s)} : cell))}));
  if (el.options?.fontSize) out.options = {...el.options, fontSize: Math.round(el.options.fontSize * s * 100) / 100};
  if (el.children) out.children = el.children.map(child => scaleText(child, s));
  return out;
}

/**
 * Pure function. The box a slide's content goes to when the slide changes size and its content scales: the old slide
 * scaled uniformly to fit the new one, centred (shapes keep their proportions).
 *
 * @param {{w: number, h: number}} from - old size
 * @param {{w: number, h: number}} to - new size
 * @returns {{x: number, y: number, w: number, h: number, s: number}}
 *
 * @example fitBox2({w: 1280, h: 720}, {w: 960, h: 720}) // {x: 0, y: 90, w: 960, h: 540, s: 0.75}
 */
export function fitBox2(from, to) {
  const s = Math.min(to.w / from.w, to.h / from.h);
  return {x: (to.w - from.w * s) / 2, y: (to.h - from.h * s) / 2, w: from.w * s, h: from.h * s, s};
}

/**
 * Pure function. A master's or layout's theme art and placeholders as text without ids and prompts, to tell whether
 * they are still exactly as the theme drew them.
 *
 * @param {object[]} elements
 * @returns {string}
 *
 * @example artKey([{id: "a", placeholder: "title", x: 1, prompt: "Title"}]) === artKey([{id: "b", placeholder: "title", x: 1, prompt: "Heading"}]) // true
 * @example artKey([{id: "a", themeDecor: true, x: 1}]) === artKey([{id: "a", themeDecor: true, x: 2}]) // false
 * @example artKey([{id: "u", x: 1}]) // "[]" (the user's own elements do not count)
 */
export function artKey(elements) {
  return JSON.stringify(elements.filter(el => isThemeDecor(el) || el.placeholder), (key, value) => (key === "id" || key === "prompt" ? undefined : value));
}

/**
 * Near-pure function (new ids). The deck at a new slide size. A master or layout whose theme art and placeholders are
 * still exactly as its theme draws them at the old size is redrawn by the theme at the new size; one the user or a demo
 * changed (own art, moved or restyled placeholders) is stretched with the slide, so its design is kept. The user's own
 * elements always stretch. Slide content either scales to fit (uniformly, centred, text too) or keeps its positions
 * and sizes.
 *
 * @param {object} deck - plain data
 * @param {{w: number, h: number}} size - new size in slide units
 * @param {"scale"|"keep"} mode
 * @returns {object} the new deck
 *
 * @example // resizedDeck(deck, {w: 960, h: 720}, "scale").size // {w: 960, h: 720}
 */
export function resizedDeck(deck, size, mode) {
  // (agent-usertest) every master used to be redrawn from deck.theme, which replaced a demo's own art with the theme's and
  // dropped placeholder formatting set in master view
  const from = {x: 0, y: 0, w: deck.size.w, h: deck.size.h}, to = {x: 0, y: 0, w: size.w, h: size.h};
  const stretch = el => mapElement(el, from, to);
  const before = buildMaster(deck.theme, deck.size), after = buildMaster(deck.theme, size);
  const user = el => !isThemeDecor(el) && !el.placeholder;
  const masters = deck.masters.map(master => {
    const elements = artKey(master.elements) === artKey(before.elements)
      ? [...after.elements, ...master.elements.filter(user).map(stretch)] : master.elements.map(stretch);
    const layouts = master.layouts.map(layout => {
      const name = layout.base ?? layout.name;
      const old = before.layouts.find(l => l.name === name), fresh = after.layouts.find(l => l.name === name);
      if (!old || artKey(layout.elements) !== artKey(old.elements)) return {...layout, elements: layout.elements.map(stretch)};
      const prompt = ph => layout.elements.find(el => el.placeholder === ph.placeholder)?.prompt ?? ph.prompt;
      const art = fresh.elements.filter(el => !el.placeholder), placeholders = fresh.elements.filter(el => el.placeholder).map(ph => ({...ph, prompt: prompt(ph)}));
      return {...layout, elements: [...art, ...layout.elements.filter(user).map(stretch), ...placeholders]};
    });
    return {...master, elements, layouts};
  });
  const fit = fitBox2(deck.size, size);
  const slides = mode === "keep" ? deck.slides : deck.slides.map(slide => ({...slide,
    elements: slide.elements.map(el => scaleText(el.x === undefined && el.type !== "connector" ? el : mapElement(el, from, fit), fit.s))}));
  return {...deck, size: {w: size.w, h: size.h}, masters, slides};
}

/**
 * Near-pure function (new ids). A copy of a layout under a new id and name (its elements get new ids too).
 *
 * @param {object} layout
 * @param {string} name
 * @returns {object}
 *
 * @example // duplicateLayout(layout, "Title 2").name === "Title 2"
 */
export function duplicateLayout(layout, name) {
  const copy = structuredClone(layout);
  return {...copy, id: newId("layout"), name, elements: copy.elements.map(el => ({...el, id: newId(isThemeDecor(el) ? "deco" : el.placeholder ? "ph" : "el")}))};
}

/**
 * Pure function. A name not yet used in a list, adding " 2", " 3"… to the wish when it is taken.
 *
 * @param {string} wish
 * @param {string[]} taken
 * @returns {string}
 *
 * @example uniqueName("Title", ["Title", "Title 2"]) // "Title 3"
 * @example uniqueName("Quote", ["Title"]) // "Quote"
 */
export function uniqueName(wish, taken) {
  if (!taken.includes(wish)) return wish;
  let n = 2;
  while (taken.includes(`${wish} ${n}`)) n += 1;
  return `${wish} ${n}`;
}

/**
 * Pure function. How many slides use each layout id.
 *
 * @param {object[]} slides
 * @returns {Map<string, number>}
 *
 * @example layoutUse([{layoutId: "a"}, {layoutId: "a"}, {layoutId: "b"}]).get("a") // 2
 */
export function layoutUse(slides) {
  const use = new Map();
  for (const slide of slides) use.set(slide.layoutId, (use.get(slide.layoutId) ?? 0) + 1);
  return use;
}

/**
 * Pure function. What the editor draws for a master or one of its layouts (SlideView's `override`): the background,
 * the master's elements under a layout (unless it hides them), and the target's own elements.
 *
 * @param {object} master
 * @param {object|null} layout - null for the master itself
 * @returns {{background: object, under: object[], elements: object[]}}
 *
 * @example masterOverride({background: {type: "none"}, elements: [{id: "d"}]}, null).elements.length // 1
 * @example masterOverride({background: {type: "none"}, elements: [{id: "d"}]}, {background: null, elements: []}).under.length // 1
 */
export function masterOverride(master, layout) {
  if (!layout) return {background: master.background, under: [], elements: master.elements};
  return {background: layout.background ?? master.background, under: layout.hideMaster ? [] : master.elements, elements: layout.elements};
}

/** The slide sizes offered by the Design tab: slide units (96 per inch), as presentation files size them. */
export const SLIDE_SIZES = [
  {value: "16:9", label: "Widescreen 16:9", w: 1280, h: 720},
  {value: "4:3", label: "Standard 4:3", w: 960, h: 720},
  {value: "16:10", label: "Wide 16:10", w: 1152, h: 720},
  {value: "1:1", label: "Square 1:1", w: 720, h: 720},
  {value: "9:16", label: "Portrait 9:16", w: 720, h: 1280},
];

/**
 * Pure function. The preset value matching a slide size, or "custom".
 *
 * @param {{w: number, h: number}} size
 * @returns {string}
 *
 * @example sizePreset({w: 960, h: 720}) // "4:3"
 * @example sizePreset({w: 1000, h: 700}) // "custom"
 */
export function sizePreset(size) {
  return SLIDE_SIZES.find(s => s.w === size.w && s.h === size.h)?.value ?? "custom";
}

/**
 * Near-pure function (new ids). A small deck that shows a theme on its title slide, for gallery thumbnails.
 *
 * @param {object} theme - a theme as a deck stores it (themeById)
 * @param {string} title
 * @param {string} subtitle
 * @returns {object}
 *
 * @example // previewDeckFor(themeById("noir"), "Noir", "Gold").slides.length === 1
 */
export function previewDeckFor(theme, title, subtitle) {
  const size = {w: 1280, h: 720};
  const master = {...buildMaster(theme, size), layouts: standardLayouts(size, theme.decor)};
  const slide = newSlide(master.layouts[0]);
  const fill = (kind, text) => { const el = slide.elements.find(e => e.placeholder === kind); el.text.paragraphs[0].runs = [{text}]; };
  fill("title", title);
  fill("subtitle", subtitle);
  return {format: "penguin-slides", version: 1, title, size, theme, masters: [master], slides: [slide], assets: {}};
}

/**
 * Pure function. A colour as an opaque "#rrggbb": a slot reference resolves through the theme, and a translucent one
 * ("accent1/40") is mixed over the theme's background, as it shows on a slide.
 *
 * @param {string} color - "#rrggbb", "accent2" or "accent2/40"
 * @param {{colors: object}} theme
 * @returns {string|null} null when the colour is not a hex colour after resolving
 *
 * @example solidHex("accent1/50", {colors: {accent1: "#ff0000", background: "#ffffff"}}) // "#ff8080"
 * @example solidHex("text", {colors: {text: "#123456"}}) // "#123456"
 * @example solidHex("#ABCDEF", {colors: {}}) // "#abcdef"
 */
export function solidHex(color, theme) {
  const [name, alpha] = color.split("/");
  const base = (theme.colors[name] ?? name).toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(base)) return null;
  if (alpha === undefined) return base;
  const a = Number(alpha) / 100, bg = theme.colors.background ?? "#ffffff";
  const channel = i => Math.round(parseInt(base.slice(1 + 2 * i, 3 + 2 * i), 16) * a + parseInt(bg.slice(1 + 2 * i, 3 + 2 * i), 16) * (1 - a));
  return `#${[0, 1, 2].map(i => channel(i).toString(16).padStart(2, "0")).join("")}`;
}
