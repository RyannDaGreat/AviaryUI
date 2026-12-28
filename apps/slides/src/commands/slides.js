/**
 * Slide commands: add, duplicate, delete, move, hide, layouts, and going from slide to slide. Keys work in the editing
 * views (slides and sorter); Delete and the slide-move keys act on the slide list, so they need focus there.
 */
import {app, goToSlide, currentSlide} from "../lib/state/app.svelte.js";
import {layoutOf} from "../lib/model/deck.js";
import {standardLayouts} from "../lib/model/masters.js";
import {addSlide, duplicateSlides, deleteSlides, nudgeSlides, toggleHidden, resetLayout, applyLayout} from "../components/slide-ops.svelte.js";
import {onSlides, inEditView, slideView, when, slug} from "./predicates.js";

/** Query. The layout with this name in the current slide's master, or undefined (a renamed layout). @param {string} name */
const layoutNamed = name => currentSlide() && layoutOf(app.deck, currentSlide()).master.layouts.find(layout => layout.name === name);

const LAYOUT_NAMES = standardLayouts().map(layout => layout.name);  // the layouts every master starts with

const idle = c => onSlides(c) && c.selected === 0 && !c.editingText;  // nothing but the slide itself is in play

export const SLIDE = [
  {id: "new-slide", label: "New slide", icon: "mdi:plus-box-multiple-outline", keys: ["Mod", "M"], when: onSlides, hint: when(idle, "New slide"), run: () => addSlide()},
  {id: "reset-layout", label: "Reset layout", icon: "mdi:restore", when: slideView, run: resetLayout},
  {id: "duplicate-slide", label: "Duplicate slide", icon: "mdi:content-duplicate", keys: ["Mod", "Shift", "D"], when: onSlides, hint: when(c => c.slideList, "Duplicate slide"), run: duplicateSlides},
  {id: "delete-slide", label: "Delete slide", icon: "mdi:trash-can-outline", keys: ["Delete"], aliases: [["Backspace"]], when: onSlides, enabled: c => c.slides > 1,
    keyWhen: c => c.slideList && c.selected === 0 && !c.editingText, hint: when(c => c.slideList && c.slides > 1, "Delete slide"), run: deleteSlides},
  {id: "move-slide-up", label: "Move slide up", icon: "mdi:arrow-up", keys: ["Mod", "Shift", "ArrowUp"], repeat: true, when: onSlides, hint: when(c => c.slideList, "Move slide"), run: () => nudgeSlides(-1)},
  {id: "move-slide-down", label: "Move slide down", icon: "mdi:arrow-down", keys: ["Mod", "Shift", "ArrowDown"], repeat: true, when: onSlides, hint: false, run: () => nudgeSlides(1)},
  {id: "hide-slide", label: "Hide slide in the show", icon: "mdi:eye-off-outline", when: onSlides, state: () => Boolean(currentSlide()?.hidden), run: toggleHidden},
  {id: "next-slide", label: "Next slide", icon: "mdi:chevron-down", keys: ["PageDown"], repeat: true, when: inEditView, hint: false, run: () => goToSlide(app.slideIndex + 1)},
  {id: "previous-slide", label: "Previous slide", icon: "mdi:chevron-up", keys: ["PageUp"], repeat: true, when: inEditView, hint: false, run: () => goToSlide(app.slideIndex - 1)},
  {id: "first-slide", label: "Go to first slide", icon: "mdi:page-first", when: slideView, run: () => goToSlide(0)},
  {id: "last-slide", label: "Go to last slide", icon: "mdi:page-last", when: slideView, run: () => goToSlide(app.deck.slides.length - 1)},
  ...LAYOUT_NAMES.map(name => ({id: `new-slide-${slug(name)}`, label: `New slide with ${name} layout`, icon: "mdi:plus-box-outline", when: c => slideView(c) && Boolean(layoutNamed(name)),
    run: () => addSlide(layoutNamed(name))})),
  ...LAYOUT_NAMES.map(name => ({id: `layout-${slug(name)}`, label: `Change layout to ${name}`, icon: "mdi:view-dashboard-outline", when: c => slideView(c) && Boolean(layoutNamed(name)),
    state: () => currentSlide() && layoutOf(app.deck, currentSlide()).layout.name === name ? "Active" : undefined, run: () => applyLayout(layoutNamed(name))})),
];
