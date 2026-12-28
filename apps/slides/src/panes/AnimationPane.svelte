<!--
  AnimationPane — the animation timing pane: the slide's animations in order, one bar each: its click number (where a
  click starts it), its kind (coloured icon), the element it moves, its start trigger, a timing bar (delay, then
  duration, on the seconds scale of the header) and Remove. Click a row to pick it (and select its element); drag to
  reorder; Alt+↑/↓ moves the picked row, Delete removes it. Below, the picked animation's effect, direction, start,
  duration, delay, repeat and by-paragraph. Play plays the slide on the canvas; Play from starts at the picked row.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {reorder} from "../aviary/javascript/reorder.js";
  import NumberField from "../components/ui/NumberField.svelte";
  import {app, beginGesture, endGesture, resolvedCurrent} from "../lib/state/app.svelte.js";
  import {EFFECTS, KINDS, DIRECTIONS, TRIGGERS, effectInfo} from "../show/effects.js";
  import {slideTimeline, textParagraphs} from "../show/timeline.js";
  import {animPick, slideAnimations, currentAnimations, sharedValue, updateAnimations, removeAnimations, reorderAnimations, nudgeAnimation, pickAnimation} from "../show/anim-commands.svelte.js";
  import {preview, playAnimations, stopPreview} from "../show/preview.svelte.js";

  const SCALE_TICKS = 2;  // second marks across the timing column's header: start, middle, end fit its three squares
  const animations = $derived(slideAnimations());
  const elements = $derived(resolvedCurrent().elements);
  const byId = $derived(new Map(elements.map(el => [el.id, el])));
  const timeline = $derived(slideTimeline(animations, elements));
  const spans = $derived(spansOf(timeline));
  const scale = $derived(Math.max(1, Math.ceil(Math.max(0, ...[...spans.values()].map(s => s.end)))));
  const edited = $derived(currentAnimations());
  const one = $derived(edited.length === 1 ? edited[0] : null);
  const playing = $derived(preview.kind === "animations");
  let list = $state();

  /**
   * Pure function. Each animation's timing on its step (its paragraphs merged): {step, trigger, start, end, first}
   * where `first` marks the row that starts its step.
   *
   * @param {{items: object[], steps: object[]}} tl
   * @returns {Map<string, object>}
   *
   * @example // spansOf(slideTimeline([{id: "a", trigger: "click", delay: 1, duration: 2, elementId: "e"}], [{id: "e"}])).get("a") -> {step: 0, trigger: 0, start: 1, end: 3, first: true, label: "1"}
   */
  function spansOf(tl) {
    const out = new Map();
    const offset = tl.steps[0]?.auto ? 0 : 1;  // an automatic first step is step 0; clicks count from 1
    for (const item of tl.items) {
      const span = out.get(item.anim);
      if (span) { span.end = Math.max(span.end, item.end); continue; }
      const first = tl.steps[item.step].items[0] === item;
      out.set(item.anim, {step: item.step, trigger: item.trigger, start: item.start, end: item.end, first, label: first ? String(item.step + offset) : ""});
    }
    return out;
  }

  /** Query. A row's name: the element's name, its text, or its type. @param {object} anim @returns {string} */
  function targetName(anim) {
    const el = byId.get(anim.elementId);
    if (!el) return "(missing)";
    const text = el.text?.paragraphs?.map(p => p.runs.map(r => r.text).join("")).join(" ").trim();
    return el.name || text || (el.type === "shape" ? el.geom : el.type);
  }

  /** Command. Scrubbing a number field is one undo step. @param {"start"|"end"} phase */
  function gesture(phase) {
    if (phase === "start") beginGesture("Animation timing"); else endGesture();
  }

  /** Command. Row keys: Enter picks, Delete removes, Alt+↑/↓ moves. @param {KeyboardEvent} e @param {object} anim */
  function rowKey(e, anim) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickAnimation(anim.id); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); e.stopPropagation(); removeAnimations([anim.id]); }
    else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); nudgeAnimation(anim.id, e.key === "ArrowUp" ? -1 : 1); }
  }

  /** Pure function. The reorder action's options for one row. */
  const lift = anim => ({id: anim.id, axis: "y", items: () => new Map(animations.map((a, i) => [a.id, list.children[i]])), onorder: reorderAnimations});

  /** Pure function. A percentage of the timing scale. @example // pct(1, 4) -> "25%" */
  const pct = (seconds, of) => `${seconds / of * 100}%`;
</script>

<div class="theme-toolbar pane-title">
  <span class="bar-label">Animations</span>
  <div class="bar-fill"></div>
  <button class="theme-control labelled" type="button" use:squares={{min: 3}} disabled={!one} onclick={() => playAnimations(one.id)}><iconify-icon icon="mdi:play-outline"></iconify-icon>Play from</button>
  <button class="icon-button theme-control" class:active={playing} type="button" aria-label={playing ? "Stop" : "Play all"} disabled={!animations.length && !playing}
    onclick={() => playing ? stopPreview() : playAnimations()}><iconify-icon icon={playing ? "mdi:stop" : "mdi:play"}></iconify-icon></button>
</div>

{#if app.view !== "normal"}
  <div class="theme-toolbar"><span class="bar-text">Animations belong to slides: open the slide view</span></div>
{:else if !animations.length}
  <div class="theme-toolbar"><span class="bar-text">Select an element, then pick an effect on the Animations tab</span></div>
{:else}
  <div class="theme-toolbar scale-row" aria-hidden="true">
    <span class="bar-label">Order</span>
    <div class="bar-fill"></div>
    <span class="scale sq-3">{#each Array.from({length: SCALE_TICKS + 1}, (_, i) => i * scale / SCALE_TICKS) as tick, i}<span class="tick" style:left={pct(tick, scale)} class:last={i === SCALE_TICKS}>{Math.round(tick * 10) / 10}s</span>{/each}</span>
    <span class="sq-1"></span>
  </div>
  <div class="rows" bind:this={list} role="listbox" aria-label="Slide animations">
    {#each animations as anim (anim.id)}
      {@const span = spans.get(anim.id)}
      {@const kind = KINDS.find(k => k.id === anim.kind)}
      <div class="theme-toolbar row {anim.kind}" class:picked={anim.id === animPick.id && edited.includes(anim)} role="option" tabindex="0" aria-selected={anim.id === animPick.id}
        aria-label="{effectInfo(anim.kind, anim.effect).label}: {targetName(anim)}" use:reorder={lift(anim)} onclick={() => pickAnimation(anim.id)} onkeydown={e => rowKey(e, anim)}>
        <span class="bar-readout sq-1 step">{span?.label ?? ""}</span>
        <span class="kind sq-1" title={kind.label}><iconify-icon icon={effectInfo(anim.kind, anim.effect).icon}></iconify-icon></span>
        <span class="bar-text name"><span class="cut">{targetName(anim)}</span></span>
        <span class="sq-1 trigger" title={TRIGGERS.find(t => t.value === anim.trigger)?.label}><iconify-icon icon={TRIGGERS.find(t => t.value === anim.trigger)?.icon}></iconify-icon></span>
        <span class="timing sq-3">
          {#if span}
            <span class="wait" style:left={pct(span.trigger, scale)} style:width={pct(span.start - span.trigger, scale)}></span>
            <span class="run" style:left={pct(span.start, scale)} style:width="max(var(--line-width), {pct(span.end - span.start, scale)})"></span>
          {/if}
        </span>
        <button class="icon-button theme-control" type="button" aria-label="Remove animation" onclick={e => { e.stopPropagation(); removeAnimations([anim.id]); }}><iconify-icon icon="mdi:close"></iconify-icon></button>
      </div>
    {/each}
  </div>

  {#if edited.length}
    {@const kind = sharedValue(edited, "kind")}
    {@const el = one ? byId.get(one.elementId) : null}
    <div class="theme-toolbar pane-title section"><span class="bar-label">{one ? `${KINDS.find(k => k.id === one.kind).label} effect` : `${edited.length} animations`}</span></div>
    {#if kind}
      <div class="theme-toolbar">
        <span class="bar-label sq-3">Effect</span>
        <div class="bar-slot sq-5">
          <Dropdown items={EFFECTS[kind].map(e => ({value: e.id, label: e.label, icon: e.icon}))} value={sharedValue(edited, "effect")} placeholder="" ariaLabel="Effect"
            onchange={effect => updateAnimations(edited.map(a => a.id), {effect}, "Effect")}>
            {#snippet item(it)}<span class="icon-row"><iconify-icon icon={it.icon}></iconify-icon>{it.label}</span>{/snippet}
          </Dropdown>
        </div>
      </div>
    {/if}
    {#if edited.every(a => effectInfo(a.kind, a.effect).directional)}
      <div class="theme-toolbar">
        <span class="bar-label sq-3">Direction</span>
        <div class="bar-slot sq-5">
          <Dropdown items={DIRECTIONS} value={sharedValue(edited, "direction")} placeholder="" ariaLabel="Direction" onchange={direction => updateAnimations(edited.map(a => a.id), {direction}, "Direction")}>
            {#snippet item(it)}<span class="icon-row"><iconify-icon icon={it.icon}></iconify-icon>{it.label}</span>{/snippet}
          </Dropdown>
        </div>
      </div>
    {/if}
    <div class="theme-toolbar">
      <span class="bar-label sq-3">Start</span>
      <div class="bar-slot sq-5">
        <Dropdown items={TRIGGERS} value={sharedValue(edited, "trigger")} placeholder="" ariaLabel="Start" onchange={trigger => updateAnimations(edited.map(a => a.id), {trigger}, "Start")}>
          {#snippet item(it)}<span class="icon-row"><iconify-icon icon={it.icon}></iconify-icon>{it.label}</span>{/snippet}
        </Dropdown>
      </div>
    </div>
    <!-- min 0: a negative length, delay or count has no meaning on a timeline -->
    <div class="theme-toolbar">
      <span class="bar-label sq-3">Duration</span>
      <NumberField class="sq-2" name="Duration" unit="s" step={0.1} decimals={2} min={0} value={sharedValue(edited, "duration")} ongesture={gesture} onchange={duration => updateAnimations(edited.map(a => a.id), {duration}, "Duration")} />
    </div>
    <div class="theme-toolbar">
      <span class="bar-label sq-3">Delay</span>
      <NumberField class="sq-2" name="Delay" unit="s" step={0.1} decimals={2} min={0} value={sharedValue(edited, "delay")} ongesture={gesture} onchange={delay => updateAnimations(edited.map(a => a.id), {delay}, "Delay")} />
    </div>
    <div class="theme-toolbar">
      <span class="bar-label sq-3">Repeat</span>
      <!-- min 1: an animation plays at least once; whole numbers, as each repeat is one full play -->
      <NumberField class="sq-2" name="Repeat" unit="×" step={1} min={1} value={sharedValue(edited, "repeat") ?? (edited.every(a => !a.repeat) ? 1 : undefined)} ongesture={gesture} onchange={repeat => updateAnimations(edited.map(a => a.id), {repeat: Math.round(repeat)}, "Repeat")} />
    </div>
    {#if one && textParagraphs(el?.text).length > 1}
      <div class="theme-toolbar">
        <span class="bar-label sq-3">By paragraph</span>
        <button class="icon-button theme-control" class:active={one.byParagraph} type="button" aria-label="By paragraph" aria-pressed={Boolean(one.byParagraph)}
          onclick={() => updateAnimations([one.id], {byParagraph: !one.byParagraph}, "By paragraph")}><iconify-icon icon="mdi:format-list-text"></iconify-icon></button>
      </div>
    {/if}
  {/if}
{/if}

<style>
  .labelled { gap: var(--space-small); }
  .rows { display: flex; flex-direction: column; margin-top: calc(-1 * var(--line-width)); }
  .row { cursor: pointer; outline: none; }
  .row:hover { background: var(--hover); }
  .row.picked, .row:focus { background: var(--selection); }
  .row :is(.step, .kind, .trigger) { display: flex; align-items: center; justify-content: center; }
  .step { color: var(--text); }
  .kind iconify-icon, .trigger iconify-icon { width: var(--icon-size); height: var(--icon-size); }
  .entrance .kind { color: var(--anim-entrance); }
  .emphasis .kind { color: var(--anim-emphasis); }
  .exit .kind { color: var(--anim-exit); }
  .trigger { color: var(--muted); }
  .name { flex: 1; color: var(--text); }
  .cut { min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }  /* (agent-audit2) the flex .bar-text cannot draw an ellipsis itself: a long name was cut mid-letter */
  .timing, .scale { position: relative; align-self: stretch; margin: var(--zero) var(--space-small); }
  .timing.sq-3, .scale.sq-3 { width: calc(3 * var(--toolbar-step) + var(--line-width) - 2 * var(--space-small)); }  /* three squares minus the side room that keeps the bar off the neighbours */
  .wait, .run { position: absolute; top: calc(50% - var(--timing-bar-height) / 2); height: var(--timing-bar-height); }
  .wait { border-bottom: var(--line-width) dashed var(--muted); height: calc(var(--timing-bar-height) / 2); }
  .entrance .run { background: var(--anim-entrance); }
  .emphasis .run { background: var(--anim-emphasis); }
  .exit .run { background: var(--anim-exit); }
  .scale-row .bar-label { color: var(--muted); }
  .tick { position: absolute; top: var(--zero); bottom: var(--zero); display: flex; align-items: center; transform: translateX(-50%); font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); }
  .tick:first-child { transform: none; }
  .tick.last { transform: translateX(-100%); }
  .section { margin-top: calc(-1 * var(--line-width)); }
  .icon-row { display: flex; align-items: center; gap: var(--space-small); height: var(--full); }
</style>
