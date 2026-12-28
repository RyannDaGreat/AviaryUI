/**
 * Previews on the editing canvas: the Animations tab and pane play the current slide's animations (Canvas passes
 * `preview.anim` to its SlideView), and the Transitions tab plays the slide's entry transition (TransitionPreview draws
 * `preview.player`'s transition over the slide). Changing slide, editing the slide or pressing Stop ends a preview.
 */
import {app, currentSlide, resolvedCurrent} from "../lib/state/app.svelte.js";
import {slideTimeline, animFrame} from "./timeline.js";
import {ShowPlayer} from "./player.svelte.js";
import {DEFAULT_TRANSITION_SECONDS} from "./transitions.js";
import {setTransition} from "./anim-commands.svelte.js";
import {pickedSlides} from "../components/slide-ops.svelte.js";

const MS = 1000;  // milliseconds per second
const STEP_GAP = 0.35;  // seconds of stillness between click steps in a preview, so each click's group reads as one

/** anim: SlideView looks while animations play; player: a show player holding the transition being previewed; kind: what plays. */
export const preview = $state({anim: null, player: null, kind: null});

let raf = 0;

/** Command. Stop any preview. */
export function stopPreview() {
  cancelAnimationFrame(raf);
  preview.anim = null;
  preview.player = null;
  preview.kind = null;
}

/**
 * Command. Play the current slide's animations on the canvas, every click step in turn, from the step holding
 * `fromId` (earlier steps shown done) or from the start.
 *
 * @param {string|null} [fromId] - animation id to start at
 */
export function playAnimations(fromId = null) {
  stopPreview();
  const slide = currentSlide(), index = app.slideIndex;
  const elements = resolvedCurrent().elements;
  const timeline = slideTimeline(slide.animations, elements);
  if (!timeline.steps.length) return;
  let step = fromId ? Math.max(0, timeline.items.find(item => item.anim === fromId)?.step ?? 0) : 0;
  let begin = performance.now();
  preview.kind = "animations";
  const snapshot = JSON.stringify(slide.animations);
  const tick = now => {
    if (app.slideIndex !== index || app.view !== "normal" || JSON.stringify(currentSlide().animations) !== snapshot) { stopPreview(); return; }
    const t = (now - begin) / MS;
    const length = timeline.steps[step].duration;
    if (t >= length + STEP_GAP) {
      step += 1;
      begin = now;
      if (step >= timeline.steps.length) { stopPreview(); return; }
    }
    preview.anim = animFrame(timeline, elements, app.deck.size, {step, t: Math.min(t, length) || 0});
    raf = requestAnimationFrame(tick);
  };
  preview.anim = animFrame(timeline, elements, app.deck.size, {step, t: 0});
  raf = requestAnimationFrame(tick);
}

/** Command. Play the current slide's entry transition (from the previous slide, or black) over the canvas. */
export function playTransition() {
  stopPreview();
  const index = app.slideIndex, slide = currentSlide();
  const player = new ShowPlayer(app.deck, {follower: true});
  player.slide = index;
  player.transition = {from: index > 0 ? index - 1 : null, p: 0};
  preview.player = player;
  preview.kind = "transition";
  const begin = performance.now(), seconds = slide.transition?.duration ?? DEFAULT_TRANSITION_SECONDS;
  const tick = now => {
    const p = (now - begin) / (seconds * MS);
    if (p >= 1 || app.slideIndex !== index || app.view !== "normal") { stopPreview(); return; }
    player.transition = {from: player.transition.from, p};
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}

/**
 * Command. Set transition keys on the picked slides (the current one when the rail picks none), then preview the result
 * when a new effect was chosen.
 *
 * @param {object} patch - effect, duration, direction
 * @param {string} label - undo label
 */
export function changeTransition(patch, label) {
  setTransition(patch, label, pickedSlides());
  if ("effect" in patch && patch.effect !== "none") playTransition();
}
