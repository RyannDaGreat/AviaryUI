<!--
  AnimationBadges — while the animation pane is open, a small numbered badge beside each animated element on the canvas
  (its click number; one badge per animation, coloured by kind). Clicking a badge picks that animation. Drawn in screen
  pixels over the canvas (mounted by Canvas.svelte), so badges stay the same size at any zoom.
-->
<script>
  import {app, resolvedCurrent} from "../lib/state/app.svelte.js";
  import {viewport} from "../canvas/view.svelte.js";
  import {boxOf} from "../lib/model/deck.js";
  import {slideTimeline} from "./timeline.js";
  import {animPick, slideAnimations, pickAnimation} from "./anim-commands.svelte.js";

  const shown = $derived(app.pane === "animations" && app.view === "normal");
  const elements = $derived(shown ? resolvedCurrent().elements : []);
  const badges = $derived(shown ? badgesOf(slideAnimations(), elements) : []);

  /**
   * Query (reads the viewport). Badge positions: each animated element's top-left corner in screen pixels, its
   * animations side by side to the left of it.
   */
  function badgesOf(animations, els) {
    const boxes = new Map(els.map(el => [el.id, boxOf(el)]));
    const timeline = slideTimeline(animations, els);
    const offset = timeline.steps[0]?.auto ? 0 : 1;  // an automatic first step is 0; clicks count from 1
    const stepOf = new Map(timeline.items.toReversed().map(item => [item.anim, item.step + offset]));  // reversed: a by-paragraph animation keeps its first paragraph's step
    const count = new Map();
    return animations.filter(a => boxes.has(a.elementId)).map(a => {
      const box = boxes.get(a.elementId), n = count.get(a.elementId) ?? 0;
      count.set(a.elementId, n + 1);
      return {anim: a, label: stepOf.get(a.id) ?? "", x: Math.round(box.x * viewport.zoom + viewport.panX), y: Math.round(box.y * viewport.zoom + viewport.panY), n};
    });
  }
</script>

{#each badges as b (b.anim.id)}
  <button class="badge {b.anim.kind}" class:picked={b.anim.id === animPick.id} type="button" aria-label="Animation {b.label}" style:left="{b.x}px" style:top="{b.y}px" style:--n={b.n}
    onpointerdown={e => e.stopPropagation()} onclick={() => pickAnimation(b.anim.id)}>{b.label}</button>
{/each}

<style>
  .badge { position: absolute; z-index: 1; width: var(--anim-badge-size); height: var(--anim-badge-size); padding: var(--zero); border: var(--line-width) solid var(--line);
    transform: translate(calc(-100% * (var(--n) + 1)), var(--zero)); background: var(--raised); color: var(--text); font-family: var(--font-code); font-size: var(--font-size-small);
    line-height: 1; display: grid; place-items: center; cursor: pointer; }
  .entrance { border-color: var(--anim-entrance); }
  .emphasis { border-color: var(--anim-emphasis); }
  .exit { border-color: var(--anim-exit); }
  .badge:hover { background: var(--hover); }
  .picked { background: var(--accent); color: var(--accent-contrast); }
</style>
