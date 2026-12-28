/**
 * The animation timeline of a slide: which animations run on which click, when each starts and ends, and what every
 * animated element looks like at any moment. Pure functions only; the player (player.svelte.js) feeds them a clock.
 *
 * A slide's animations become items (one per animation, or one per paragraph with byParagraph), grouped into steps:
 * "click" starts a new step, "with" starts with the previous item, "after" starts when the previous item ends, each
 * plus its own delay. If the first item is not "click", step 0 is automatic: it plays as soon as the slide shows.
 *
 * A frame is {step, t}: steps before `step` are done, step `step` is at time t seconds (-Infinity: not begun,
 * Infinity: finished), later steps have not begun.
 */
import {effectState, composeStates} from "./effects.js";
import {boxOf} from "../lib/model/deck.js";

/**
 * Pure function. The indexes of a text body's paragraphs that hold text (byParagraph animates these one by one).
 *
 * @param {object|undefined} body - text body
 * @returns {number[]}
 *
 * @example textParagraphs({paragraphs: [{runs: [{text: "a"}]}, {runs: [{text: ""}]}, {runs: [{text: "b"}]}]}) // [0, 2]
 * @example textParagraphs(undefined) // []
 */
export function textParagraphs(body) {
  return (body?.paragraphs ?? []).flatMap((p, i) => p.runs.some(run => run.text.trim()) ? [i] : []);
}

/**
 * Pure function. A slide's animations as timeline items: byParagraph on an element with text becomes one item per
 * paragraph (the first keeps the trigger; the rest follow on click when it is "click", else one after another).
 * Animations whose element is gone are dropped.
 *
 * @param {object[]} animations - slide.animations
 * @param {Map<string, object>} elements - drawn elements by id
 * @returns {object[]} items: the animation's keys plus `anim` (its id) and `paragraph` (index or null)
 *
 * @example expandAnimations([{id: "a", elementId: "e", trigger: "click", byParagraph: true}], new Map([["e", {text: {paragraphs: [{runs: [{text: "x"}]}, {runs: [{text: "y"}]}]}}]])).map(i => [i.paragraph, i.trigger]) // [[0, "click"], [1, "click"]]
 * @example expandAnimations([{id: "a", elementId: "gone", trigger: "click"}], new Map()) // []
 */
export function expandAnimations(animations, elements) {
  return (animations ?? []).flatMap(a => {
    const el = elements.get(a.elementId);
    if (!el) return [];
    const paragraphs = a.byParagraph ? textParagraphs(el.text) : [];
    if (!paragraphs.length) return [{...a, anim: a.id, paragraph: null}];
    return paragraphs.map((paragraph, i) => ({...a, anim: a.id, paragraph, trigger: i === 0 ? a.trigger : a.trigger === "click" ? "click" : "after", delay: i === 0 ? a.delay : 0}));
  });
}

/**
 * Pure function. Group items into steps and time them. Each item gains step, start and end (seconds from its step's
 * start); each step is {auto, items, duration}.
 *
 * @param {object[]} items - from expandAnimations
 * @returns {{items: object[], steps: Array<{auto: boolean, items: object[], duration: number}>}}
 *
 * @example buildSteps([{trigger: "click", delay: 0, duration: 1}, {trigger: "with", delay: 0.5, duration: 1}, {trigger: "after", delay: 0, duration: 2}]).items.map(i => [i.step, i.start, i.end]) // [[0, 0, 1], [0, 0.5, 1.5], [0, 1.5, 3.5]]
 * @example buildSteps([{trigger: "after", delay: 1, duration: 1}, {trigger: "click", delay: 0, duration: 1}]).steps.map(s => [s.auto, s.duration]) // [[true, 2], [false, 1]]
 * @example buildSteps([]).steps // []
 */
export function buildSteps(items) {
  const steps = [], timed = [];
  let prev = null;
  for (const item of items) {
    if (item.trigger === "click" || !steps.length) { steps.push({auto: item.trigger !== "click", items: [], duration: 0}); prev = null; }
    const trigger = !prev ? 0 : item.trigger === "with" ? prev.trigger : prev.end;
    const start = trigger + (item.delay ?? 0);
    const end = start + (item.duration ?? 0) * (item.repeat ?? 1);
    const step = steps.length - 1;
    const out = {...item, step, trigger, start, end};
    steps[step].items.push(out);
    steps[step].duration = Math.max(steps[step].duration, end);
    timed.push(out);
    prev = out;
  }
  return {items: timed, steps};
}

/**
 * Pure function. A slide's whole timeline from its animations and drawn elements.
 *
 * @param {object[]} animations
 * @param {object[]} elements - the slide's drawn (resolved) elements
 * @returns {{items: object[], steps: object[]}}
 *
 * @example slideTimeline([{id: "a", elementId: "e", trigger: "click", delay: 0, duration: 1}], [{id: "e"}]).steps.length // 1
 */
export function slideTimeline(animations, elements) {
  return buildSteps(expandAnimations(animations, new Map(elements.map(el => [el.id, el]))));
}

/**
 * Pure function. How far an item has run in a frame: 0 not begun, 1 done, else the progress of its current repeat.
 *
 * @param {{step: number, start: number, duration: number, repeat?: number}} item
 * @param {{step: number, t: number}} frame
 * @returns {number}
 *
 * @example progressOf({step: 0, start: 1, duration: 2}, {step: 0, t: 2}) // 0.5
 * @example progressOf({step: 0, start: 0, duration: 1, repeat: 2}, {step: 0, t: 1.25}) // 0.25
 * @example progressOf({step: 2, start: 0, duration: 1}, {step: 1, t: Infinity}) // 0
 * @example progressOf({step: 0, start: 0, duration: 0}, {step: 0, t: 0}) // 1
 */
export function progressOf(item, frame) {
  if (item.step !== frame.step) return item.step < frame.step ? 1 : 0;
  const t = frame.t - item.start;
  if (t < 0) return 0;
  if (!(item.duration > 0)) return 1;
  const cycles = t / item.duration;
  return cycles >= (item.repeat ?? 1) ? 1 : cycles % 1;
}

/**
 * Pure function. One element's (or one paragraph's) look from its items, in timeline order. It is hidden before its
 * first entrance if that comes before any exit, and after an exit ends; running effects (and a finished grow) apply.
 *
 * @param {object[]} items - this target's items
 * @param {{step: number, t: number}} frame
 * @param {{box, slide}} ctx - for fly distances
 * @returns {{visible: boolean, opacity?: number, transform?: string, clipPath?: string, filter?: string}}
 *
 * @example foldTarget([{kind: "entrance", effect: "fade", step: 0, start: 0, duration: 1}], {step: 0, t: -Infinity}, {}).visible // false
 * @example foldTarget([{kind: "entrance", effect: "fade", step: 0, start: 0, duration: 1}], {step: 0, t: 0.5}, {}) // {visible: true, opacity: 0.75}
 * @example foldTarget([{kind: "exit", effect: "fade", step: 0, start: 0, duration: 1}], {step: 1, t: 0}, {}).visible // false
 */
export function foldTarget(items, frame, ctx) {
  let visible = items.find(item => item.kind !== "emphasis")?.kind !== "entrance";
  const looks = [];
  for (const item of items) {
    const p = progressOf(item, frame);
    if (p <= 0) continue;
    if (item.kind === "entrance") { visible = true; if (p < 1) looks.push(effectState("entrance", item.effect, p, {...ctx, direction: item.direction})); }
    else if (item.kind === "exit") { if (p >= 1) visible = false; else { visible = true; looks.push(effectState("exit", item.effect, p, {...ctx, direction: item.direction})); } }
    else looks.push(effectState("emphasis", item.effect, p, ctx));
  }
  return {visible, ...composeStates(looks)};
}

/**
 * Pure function. Every animated element's look in a frame, for SlideView's `anim` prop: {[elementId]: {visible,
 * opacity, transform, clipPath, filter, paragraphs?}}; `paragraphs` maps a paragraph index to its own look.
 *
 * @param {{items: object[]}} timeline - from slideTimeline
 * @param {object[]} elements - drawn elements (boxes for fly distances)
 * @param {{w: number, h: number}} slide - slide size
 * @param {{step: number, t: number}} frame
 * @returns {object}
 *
 * @example animFrame(slideTimeline([{id: "a", elementId: "e", kind: "entrance", effect: "appear", trigger: "click", delay: 0, duration: 0}], [{id: "e", x: 0, y: 0, w: 1, h: 1}]), [{id: "e", x: 0, y: 0, w: 1, h: 1}], {w: 1280, h: 720}, {step: 0, t: -Infinity}) // {e: {visible: false}}
 */
export function animFrame(timeline, elements, slide, frame) {
  const byElement = new Map();
  for (const item of timeline.items) {
    if (!byElement.has(item.elementId)) byElement.set(item.elementId, {own: [], paragraphs: new Map()});
    const entry = byElement.get(item.elementId);
    if (item.paragraph === null) entry.own.push(item);
    else { if (!entry.paragraphs.has(item.paragraph)) entry.paragraphs.set(item.paragraph, []); entry.paragraphs.get(item.paragraph).push(item); }
  }
  const boxes = new Map(elements.map(el => [el.id, boxOf(el)]));
  const out = {};
  for (const [id, entry] of byElement) {
    const ctx = {box: boxes.get(id) ?? {x: 0, y: 0, w: 0, h: 0}, slide};
    const state = foldTarget(entry.own, frame, ctx);
    if (entry.paragraphs.size) state.paragraphs = Object.fromEntries([...entry.paragraphs].map(([index, items]) => [index, foldTarget(items, frame, ctx)]));
    out[id] = state;
  }
  return out;
}

/**
 * Pure function. The frame where a slide's steps up to `done` are complete and nothing else has begun.
 *
 * @param {number} done - steps completed
 * @returns {{step: number, t: number}}
 *
 * @example restFrame(2) // {step: 2, t: -Infinity}
 */
export function restFrame(done) {
  return {step: done, t: -Infinity};
}

/**
 * Pure function. The steps a slide starts with already played: 1 when step 0 is automatic, else 0.
 *
 * @param {{steps: object[]}} timeline
 * @returns {number}
 *
 * @example firstStep({steps: [{auto: true}]}) // 1
 * @example firstStep({steps: []}) // 0
 */
export function firstStep(timeline) {
  return timeline.steps[0]?.auto ? 1 : 0;
}
