/**
 * Design, Transitions and Animations commands: deck themes and their colour variants, fonts, background, slide size,
 * slide master view and its layouts; slide transitions and advance timing; entrance, emphasis and exit animations.
 * None has a key of its own.
 */
import {app, currentSlide} from "../lib/state/app.svelte.js";
import {THEMES, variantsOf, FONT_PAIRS} from "../lib/model/themes.js";
import {FONTS} from "../lib/model/fonts.js";
import {SLIDE_SIZES, sizePreset, layoutUse} from "../design/theme-ops.js";
import {applyTheme, applyVariant, setThemeFonts, setSlideSize, formatBackground, applyBackgroundToAll, openMasterView, insertLayout, deleteLayout,
  setHideGraphics, viewedMaster} from "../design/design-commands.svelte.js";
import {designDialogs} from "../design/dialogs.svelte.js";
import {TRANSITIONS, TRANSITION_DIRECTIONS} from "../show/transitions.js";
import {EFFECTS, KINDS, DIRECTIONS, TRIGGERS, effectInfo} from "../show/effects.js";
import {transitionOf, setTransition, setAdvance, advanceOf, DEFAULT_AFTER, currentAnimations, slideAnimations, addAnimation, updateAnimations,
  removeAnimations} from "../show/anim-commands.svelte.js";
import {preview, playTransition, playAnimations, stopPreview, changeTransition} from "../show/preview.svelte.js";
import {pickedSlides} from "../components/slide-ops.svelte.js";
import {inEditView, slideView, slug} from "./predicates.js";

/** Query. The layout being edited in master view, or null. */
const masterLayout = () => viewedMaster()?.layouts.find(layout => layout.id === app.masterTarget?.layoutId) ?? null;
const slideTransition = () => transitionOf(currentSlide());
const slideAdvance = () => advanceOf(currentSlide());
const directionalTransition = () => Boolean(TRANSITIONS.find(t => t.id === slideTransition().effect)?.directional);
const addable = c => slideView(c) && c.selected > 0;
/** Query. Whether every current animation takes a direction (and there is one). */
const directionalAnimations = () => currentAnimations().length > 0 && currentAnimations().every(a => effectInfo(a.kind, a.effect).directional);
const ids = () => currentAnimations().map(a => a.id);

export const DESIGN = [
  ...THEMES.map(theme => ({id: `deck-theme-${theme.id}`, label: `Theme: ${theme.name}`, icon: "mdi:palette-swatch-variant", when: inEditView,
    state: c => c.themeId === theme.id ? "Active" : undefined, run: () => applyTheme(theme.id)})),
  ...THEMES.flatMap(theme => variantsOf(theme.id).map(variant => ({id: `deck-variant-${theme.id}-${variant.id}`, label: `Colour variant: ${variant.name}`, icon: "mdi:palette-swatch-outline",
    when: c => inEditView(c) && c.themeId === theme.id, state: () => app.deck.theme.variant === variant.id ? "Active" : undefined, run: () => applyVariant(variant.id)}))),
  {id: "theme-colours", label: "Theme colours…", icon: "mdi:palette-outline", when: inEditView, run: () => { designDialogs.colors = true; }},
  ...FONT_PAIRS.map(pair => ({id: `font-pair-${pair.id}`, label: `Font pair: ${pair.name}`, icon: "mdi:format-font", when: inEditView, run: () => setThemeFonts({heading: pair.heading, body: pair.body})})),
  ...FONTS.map(font => ({id: `heading-font-${slug(font.family)}`, label: `Heading font: ${font.family}`, icon: "mdi:format-header-pound", when: inEditView,
    state: () => app.deck.theme.fonts.heading === font.family ? "Active" : undefined, run: () => setThemeFonts({heading: font.family})})),
  ...FONTS.map(font => ({id: `body-font-${slug(font.family)}`, label: `Body font: ${font.family}`, icon: "mdi:format-text", when: inEditView,
    state: () => app.deck.theme.fonts.body === font.family ? "Active" : undefined, run: () => setThemeFonts({body: font.family})})),
  {id: "slide-background", label: "Slide background", icon: "mdi:format-paint", when: inEditView, run: formatBackground},
  {id: "background-to-all", label: "Apply background to all slides", icon: "mdi:checkbox-multiple-marked-outline", when: inEditView, enabled: c => c.view !== "master", run: applyBackgroundToAll},
  ...SLIDE_SIZES.map(size => ({id: `slide-size-${slug(size.value)}`, label: `Slide size: ${size.label}`, icon: "mdi:aspect-ratio", when: inEditView,
    state: () => sizePreset(app.deck.size) === size.value ? "Active" : undefined, run: () => setSlideSize({w: size.w, h: size.h})})),
  {id: "slide-size-custom", label: "Slide size: Custom…", icon: "mdi:aspect-ratio", when: inEditView, state: () => sizePreset(app.deck.size) === "custom" ? "Active" : undefined, run: () => { designDialogs.size = true; }},
  {id: "open-master", label: "Slide master view", icon: "mdi:view-quilt-outline", when: inEditView, enabled: slideView, state: c => c.view === "master" ? "Active" : undefined, run: openMasterView},
  {id: "hide-master-graphics", label: "Hide master graphics on this layout", icon: "mdi:layers-off-outline", when: c => c.view === "master", enabled: () => Boolean(masterLayout()),
    state: () => Boolean(masterLayout()?.hideMaster), run: () => setHideGraphics(!masterLayout().hideMaster)},
  {id: "insert-layout", label: "Insert layout", icon: "mdi:view-grid-plus-outline", when: c => c.view === "master", run: insertLayout},
  {id: "rename-layout", label: "Rename layout…", icon: "mdi:rename-outline", when: c => c.view === "master", enabled: () => Boolean(masterLayout()), run: () => { designDialogs.rename = masterLayout().id; }},
  {id: "delete-layout", label: "Delete layout", icon: "mdi:trash-can-outline", when: c => c.view === "master", enabled: () => Boolean(masterLayout()) && !(layoutUse(app.deck.slides).get(masterLayout().id) ?? 0),
    run: () => deleteLayout(masterLayout().id)},
];

export const TRANSITION = [
  {id: "preview-transition", label: "Preview transition", icon: "mdi:play", when: slideView, enabled: () => slideTransition().effect !== "none" || preview.kind === "transition",
    state: () => preview.kind === "transition" ? "Playing" : undefined, run: () => preview.kind === "transition" ? stopPreview() : playTransition()},
  ...TRANSITIONS.map(info => ({id: `transition-${info.id}`, label: info.label, icon: info.icon, when: slideView,
    state: () => slideTransition().effect === info.id ? "Active" : undefined, run: () => changeTransition({effect: info.id}, "Transition")})),
  ...TRANSITION_DIRECTIONS.map(direction => ({id: `transition-direction-${direction.value}`, label: `Transition direction: ${direction.label}`, icon: direction.icon, when: slideView,
    enabled: directionalTransition, state: () => slideTransition().direction === direction.value ? "Active" : undefined, run: () => changeTransition({direction: direction.value}, "Transition direction")})),
  {id: "transition-to-all", label: "Apply transition to all slides", icon: "mdi:checkbox-multiple-marked-outline", when: slideView,
    run: () => setTransition({...slideTransition()}, "Apply transition to all", app.deck.slides.map((_, i) => i))},
  {id: "advance-on-click", label: "Advance on click", icon: "mdi:cursor-default-click-outline", when: slideView, state: () => slideAdvance().onClick,
    run: () => setAdvance({onClick: !slideAdvance().onClick}, "Advance on click", pickedSlides())},
  {id: "advance-after-time", label: "Advance after a time", icon: "mdi:timer-outline", when: slideView, state: () => slideAdvance().after !== null,
    run: () => setAdvance({after: slideAdvance().after === null ? DEFAULT_AFTER : null}, "Advance after time", pickedSlides())},
];

export const ANIMATION = [
  {id: "preview-animations", label: "Preview animations", icon: "mdi:play", when: slideView, enabled: () => slideAnimations().length > 0 || preview.kind === "animations",
    state: () => preview.kind === "animations" ? "Playing" : undefined, run: () => preview.kind === "animations" ? stopPreview() : playAnimations()},
  ...KINDS.flatMap(kind => EFFECTS[kind.id].map(effect => ({id: `animation-${kind.id}-${effect.id}`, label: `Add ${kind.label.toLowerCase()} effect: ${effect.label}`, icon: effect.icon,
    when: slideView, enabled: addable, run: () => addAnimation(kind.id, effect.id)}))),
  ...DIRECTIONS.map(direction => ({id: `animation-direction-${direction.value}`, label: `Animation direction: ${direction.label}`, icon: direction.icon, when: slideView, enabled: directionalAnimations,
    run: () => updateAnimations(ids(), {direction: direction.value}, "Direction")})),
  ...TRIGGERS.map(trigger => ({id: `animation-start-${trigger.value}`, label: `Animation start: ${trigger.label}`, icon: trigger.icon, when: slideView, enabled: () => currentAnimations().length > 0,
    run: () => updateAnimations(ids(), {trigger: trigger.value}, "Start")})),
  {id: "animation-remove", label: "Remove animation", icon: "mdi:trash-can-outline", when: slideView, enabled: () => currentAnimations().length > 0, run: () => removeAnimations(ids())},
  {id: "animation-pane", label: "Animation pane", icon: "mdi:timeline-clock-outline", when: inEditView, state: c => c.pane === "animations", run: () => { app.pane = app.pane === "animations" ? "format" : "animations"; }},
];
