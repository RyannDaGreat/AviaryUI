/**
 * Editing a slide's animations and transition, shared by the Animations tab, the animation pane, the canvas badges and
 * the Transitions tab. Every change is one undoable edit.
 *
 * The "current" animations are what the tab's direction/trigger/duration/delay fields edit: the animation picked in
 * the pane (while its element is selected, or nothing is), else every animation of the selected elements.
 */
import {app, edit, currentSlide, beginGesture, endGesture} from "../lib/state/app.svelte.js";
import {newId} from "../lib/model/deck.js";
import {defaultDuration, defaultDirection, effectInfo} from "./effects.js";
import {DEFAULT_TRANSITION_SECONDS} from "./transitions.js";

export const DEFAULT_AFTER = 5;  // seconds a slide stays when timing is first turned on: about one spoken sentence or two

/**
 * Pure function. A slide's advance settings with defaults filled in.
 *
 * @param {object} slide
 * @returns {{onClick: boolean, after: number|null}}
 *
 * @example advanceOf({}) // {onClick: true, after: null}
 * @example advanceOf({advance: {after: 3}}) // {onClick: true, after: 3}
 */
export function advanceOf(slide) {
  return {onClick: true, after: null, ...slide?.advance};
}

/** picked: the animation id picked in the pane or on a badge, or null. */
export const animPick = $state({id: null});

/** Query. The current slide's animations (live). @returns {object[]} */
export function slideAnimations() {
  return app.view === "normal" ? currentSlide()?.animations ?? [] : [];
}

/** Query. The animations the tab fields edit (see the module note). @returns {object[]} */
export function currentAnimations() {
  const all = slideAnimations();
  const picked = all.find(a => a.id === animPick.id);
  if (picked && (!app.selection.length || app.selection.includes(picked.elementId))) return [picked];
  return all.filter(a => app.selection.includes(a.elementId));
}

/**
 * Pure function. The value every animation shares for a key, or undefined when they differ (or there are none).
 *
 * @param {object[]} animations
 * @param {string} key
 * @returns {any}
 *
 * @example sharedValue([{delay: 0}, {delay: 0}], "delay") // 0
 * @example sharedValue([{delay: 0}, {delay: 1}], "delay") // undefined
 */
export function sharedValue(animations, key) {
  return animations.length && animations.every(a => a[key] === animations[0][key]) ? animations[0][key] : undefined;
}

/**
 * Near-pure function (new id). A new animation of an element with the effect's defaults.
 *
 * @param {string} elementId
 * @param {"entrance"|"emphasis"|"exit"} kind
 * @param {string} effect
 * @returns {object}
 *
 * @example newAnimation("el-1", "entrance", "fly-in").direction // "down"
 * @example newAnimation("el-1", "exit", "fade").trigger // "click"
 */
export function newAnimation(elementId, kind, effect) {
  effectInfo(kind, effect);  // throws for an unknown effect
  const direction = defaultDirection(effect);
  return {id: newId("anim"), elementId, kind, effect, trigger: "click", delay: 0, duration: defaultDuration(effect), ...(direction ? {direction} : {}), repeat: 1, byParagraph: false};
}

/** Command. Add an animation of this effect to each selected element (in selection order); the last one is picked. */
export function addAnimation(kind, effect) {
  const ids = app.selection.slice();
  if (!ids.length) return;
  edit(`Add ${effectInfo(kind, effect).label}`, deck => {
    const slide = deck.slides[app.slideIndex];
    slide.animations ??= [];
    for (const id of ids) { const anim = newAnimation(id, kind, effect); slide.animations.push(anim); animPick.id = anim.id; }
  });
}

/**
 * Command. Set keys on animations by id (one undo step).
 *
 * @param {string[]} ids
 * @param {object} patch - e.g. {trigger: "after"}
 * @param {string} label - undo label
 */
export function updateAnimations(ids, patch, label) {
  if (!ids.length) return;
  edit(label, deck => {
    for (const anim of deck.slides[app.slideIndex].animations) {
      if (!ids.includes(anim.id)) continue;
      Object.assign(anim, patch);
      if ("effect" in patch) {  // a new effect brings its own direction (or none) when the old one does not apply
        effectInfo(anim.kind, anim.effect);
        const direction = defaultDirection(anim.effect);
        if (!direction) delete anim.direction; else if (!anim.direction) anim.direction = direction;
      }
    }
  });
}

/** Command. Delete animations by id. @param {string[]} ids */
export function removeAnimations(ids) {
  if (!ids.length) return;
  edit(ids.length === 1 ? "Remove animation" : "Remove animations", deck => {
    const slide = deck.slides[app.slideIndex];
    slide.animations = slide.animations.filter(a => !ids.includes(a.id));
  });
  if (ids.includes(animPick.id)) animPick.id = null;
}

/** Command. Reorder the slide's animations live while dragging (kit reorder action); one undo step per drag. @param {string[]} ids @param {boolean} done */
export function reorderAnimations(ids, done) {
  beginGesture("Reorder animations");
  const slide = app.deck.slides[app.slideIndex];
  const byId = new Map(slide.animations.map(a => [a.id, a]));
  slide.animations = ids.map(id => byId.get(id));
  if (done) endGesture();
}

/** Command. Move an animation one place earlier (-1) or later (+1). @param {string} id @param {number} delta */
export function nudgeAnimation(id, delta) {
  edit("Reorder animations", deck => {
    const list = deck.slides[app.slideIndex].animations, i = list.findIndex(a => a.id === id), j = i + delta;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
  });
}

/** Command. Pick an animation and select its element on the canvas. @param {string} id */
export function pickAnimation(id) {
  const anim = slideAnimations().find(a => a.id === id);
  if (!anim) throw new Error(`No animation ${id} on this slide`);
  animPick.id = id;
  app.selection = [anim.elementId];
}

/**
 * Pure function. A slide's transition with defaults filled in.
 *
 * @param {object} slide
 * @returns {{effect: string, duration: number, direction: string}}
 *
 * @example transitionOf({transition: {effect: "push"}}) // {effect: "push", duration: 0.7, direction: "right"}
 * @example transitionOf({}).effect // "none"
 */
export function transitionOf(slide) {
  return {effect: "none", duration: DEFAULT_TRANSITION_SECONDS, direction: "right", ...slide?.transition};
}

/**
 * Command. Set transition keys on the picked slides (the current one when the rail picks none), or on all slides.
 *
 * @param {object} patch - effect, duration, direction
 * @param {string} label
 * @param {number[]} indexes - slide indexes
 */
export function setTransition(patch, label, indexes) {
  edit(label, deck => { for (const i of indexes) deck.slides[i].transition = {...transitionOf(deck.slides[i]), ...patch}; });
}

/**
 * Command. Set advance keys (onClick, after) on slides.
 *
 * @param {object} patch
 * @param {string} label
 * @param {number[]} indexes
 */
export function setAdvance(patch, label, indexes) {
  edit(label, deck => { for (const i of indexes) deck.slides[i].advance = {onClick: true, after: null, ...deck.slides[i].advance, ...patch}; });
}
