/**
 * Slide operations shared by the slide rail, the sorter, the Home tab and the commands (commands/slides.js). Each is one undo step.
 */
import {app, edit, goToSlide, currentLayout, beginGesture, endGesture} from "../lib/state/app.svelte.js";
import {newSlide, newId, layoutOf} from "../lib/model/deck.js";

/** Query. Slide indexes the rail/sorter has selected (always includes the current slide). */
export const slidePick = $state({indexes: [], anchor: 0});

/** Query. The picked slide indexes, sorted, defaulting to the current slide. @returns {number[]} */
export function pickedSlides() {
  const valid = slidePick.indexes.filter(i => i < app.deck.slides.length);
  return (valid.length ? valid : [app.slideIndex]).toSorted((a, b) => a - b);
}

/**
 * Command. Click on a slide thumbnail: plain click picks it, Ctrl toggles it, Shift picks the range from the anchor.
 *
 * @param {number} index
 * @param {{ctrlKey?: boolean, metaKey?: boolean, shiftKey?: boolean}} event
 */
export function pickSlide(index, event = {}) {
  if (event.shiftKey) {
    const [a, b] = [slidePick.anchor, index].toSorted((x, y) => x - y);
    slidePick.indexes = Array.from({length: b - a + 1}, (_, i) => a + i);
  } else if (event.ctrlKey || event.metaKey) {
    const set = new Set(pickedSlides());
    set.has(index) && set.size > 1 ? set.delete(index) : set.add(index);
    slidePick.indexes = [...set];
    slidePick.anchor = index;
  } else {
    slidePick.indexes = [index];
    slidePick.anchor = index;
  }
  goToSlide(index);
}

/**
 * Command. Insert a new slide from a layout after a slide, and go to it.
 *
 * @param {object} [layout] - default: the current slide's layout (a title slide is followed by "Title and Content")
 * @param {number} [after] - index to insert after (default the current slide)
 */
export function addSlide(layout, after = app.slideIndex) {
  const master = app.deck.masters[0];
  const fallback = currentLayout()?.name === "Title" ? master.layouts.find(l => l.name === "Title and Content") ?? currentLayout() : currentLayout();
  const slide = newSlide(layout ?? fallback ?? master.layouts[0]);
  edit("New slide", deck => deck.slides.splice(after + 1, 0, slide));
  slidePick.indexes = [after + 1];
  goToSlide(after + 1);
}

/**
 * Pure function. A deep copy of a slide with fresh ids for it, its elements and its animations (animation targets
 * and connector attachments follow the new element ids).
 *
 * @param {object} slide
 * @param {() => string} [makeId]
 * @returns {object}
 *
 * @example cloneSlide({id: "s", elements: [{id: "a"}], animations: [{id: "n", elementId: "a"}]}, () => "x").animations[0].elementId // "x"
 */
export function cloneSlide(slide, makeId = () => newId("el")) {
  const copy = structuredClone(slide);
  const ids = new Map();
  const renumber = el => { const id = makeId(); ids.set(el.id, id); el.id = id; el.children?.forEach(renumber); };
  copy.elements.forEach(renumber);
  const relink = el => {
    for (const end of [el.start, el.end]) if (end?.elementId && ids.has(end.elementId)) end.elementId = ids.get(end.elementId);
    el.children?.forEach(relink);
  };
  copy.elements.forEach(relink);
  copy.animations = (copy.animations ?? []).map(a => ({...a, id: makeId(), elementId: ids.get(a.elementId) ?? a.elementId}));
  copy.id = makeId();
  return copy;
}

/** Command. Duplicate the picked slides; the copies follow the last picked slide. */
export function duplicateSlides() {
  const picked = pickedSlides();
  const copies = picked.map(i => cloneSlide($state.snapshot(app.deck.slides[i])));
  const at = picked.at(-1) + 1;
  edit("Duplicate slide", deck => deck.slides.splice(at, 0, ...copies));
  slidePick.indexes = copies.map((_, i) => at + i);
  goToSlide(at);
}

/** Command. Delete the picked slides (a deck keeps at least one slide: an empty deck has nothing to show or edit). */
export function deleteSlides() {
  const picked = new Set(pickedSlides());
  if (picked.size >= app.deck.slides.length) picked.delete(app.deck.slides.length - 1);
  if (!picked.size) return;
  const first = Math.min(...picked);
  edit("Delete slide", deck => { deck.slides = deck.slides.filter((_, i) => !picked.has(i)); });
  slidePick.indexes = [];
  goToSlide(Math.min(first, app.deck.slides.length - 1));
}

/** Command. Hide or show the picked slides in the slideshow. */
export function toggleHidden() {
  const picked = pickedSlides();
  const hide = !app.deck.slides[picked[0]].hidden;
  edit(hide ? "Hide slide" : "Show slide", deck => picked.forEach(i => deck.slides[i].hidden = hide));
}

/**
 * Pure function. The slides reordered so the picked ones (in order) sit together at a target index of the remaining list.
 *
 * @param {any[]} items
 * @param {number[]} picked - sorted indexes to move
 * @param {number} target - insert position among the items that are not picked
 * @returns {any[]}
 *
 * @example moveBlock(["a", "b", "c", "d"], [0, 1], 2) // ["c", "d", "a", "b"]
 * @example moveBlock(["a", "b", "c", "d"], [3], 0) // ["d", "a", "b", "c"]
 */
export function moveBlock(items, picked, target) {
  const set = new Set(picked);
  const rest = items.filter((_, i) => !set.has(i));
  return [...rest.slice(0, target), ...picked.map(i => items[i]), ...rest.slice(target)];
}

/**
 * Command. Move the picked slides by one place up (-1) or down (+1).
 *
 * @param {number} delta
 */
export function nudgeSlides(delta) {
  const picked = pickedSlides();
  const target = Math.max(0, Math.min(app.deck.slides.length - picked.length, picked[0] + delta));
  if (target === picked[0]) return;
  const currentId = app.deck.slides[app.slideIndex].id;
  edit("Move slide", deck => { deck.slides = moveBlock(deck.slides, picked, target); });
  slidePick.indexes = picked.map((_, i) => target + i);
  app.slideIndex = app.deck.slides.findIndex(s => s.id === currentId);
}

/**
 * Command. Live reorder during a drag: put the slides in the given id order (inside one gesture), ending the gesture
 * when the drag is done.
 *
 * @param {string[]} ids
 * @param {boolean} done
 */
export function reorderSlides(ids, done) {
  beginGesture("Move slide");
  const currentId = app.deck.slides[app.slideIndex].id;
  const pickedIds = pickedSlides().map(i => app.deck.slides[i]?.id);
  const byId = new Map(app.deck.slides.map(s => [s.id, s]));
  app.deck.slides = ids.map(id => byId.get(id));
  app.slideIndex = app.deck.slides.findIndex(s => s.id === currentId);
  slidePick.indexes = pickedIds.map(id => app.deck.slides.findIndex(s => s.id === id)).filter(i => i >= 0);
  if (done) endGesture();
}

/** Command. Re-apply the current slide's layout: placeholders go back to the layout's position and size. */
export function resetLayout() {
  edit("Reset layout", deck => {
    const slide = deck.slides[app.slideIndex];
    const {layout} = layoutOf(deck, slide);
    for (const el of slide.elements) if (el.placeholder) { delete el.x; delete el.y; delete el.w; delete el.h; el.rot = 0; }
    for (const ph of layout.elements.filter(e => e.placeholder)) {
      if (!slide.elements.some(el => el.placeholder === ph.placeholder)) slide.elements.push(newSlide(layout).elements.find(el => el.placeholder === ph.placeholder));
    }
  });
}

/**
 * Command. Change the layout of the picked slides: placeholders of kinds the new layout has follow it; content in
 * kinds it lacks stays where it was.
 *
 * @param {object} layout
 */
export function applyLayout(layout) {
  const picked = pickedSlides();
  edit("Change layout", deck => {
    for (const i of picked) {
      const slide = deck.slides[i];
      const kinds = new Set(layout.elements.filter(e => e.placeholder).map(e => e.placeholder));
      const {layout: old} = layoutOf(deck, slide);
      for (const el of slide.elements) {
        if (!el.placeholder || kinds.has(el.placeholder)) continue;
        const src = old.elements.find(e => e.placeholder === el.placeholder);  // freeze its old position: the new layout has no such placeholder
        for (const key of ["x", "y", "w", "h"]) el[key] ??= src?.[key] ?? 100;
      }
      slide.layoutId = layout.id;
      for (const kind of kinds) if (!slide.elements.some(el => el.placeholder === kind)) slide.elements.push(newSlide(layout).elements.find(el => el.placeholder === kind));
      slide.elements = slide.elements.filter(el => !el.placeholder || kinds.has(el.placeholder) || el.text?.paragraphs.some(p => p.runs.some(r => r.text)));
    }
  });
}
