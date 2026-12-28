<!--
  One expression row: the input bar (colour toggle, text, settings, delete), the rendered formula with its kind or error,
  "add slider" buttons for undefined names, the slider of a parameter, and the settings drawer.
-->
<script>
  import katex from "katex";
  import RowSettings from "./RowSettings.svelte";
  import {kindLabel, formatNumber} from "../lib/doc/labels.js";

  let {row, desc, index, live, sliderRange, settingsOpen, onedit, ontoggle, ondelete, onsettings, onslider, onvalue, onplay, onaddslider, onenter, onremoveempty, onfocusrow, onopensettings} = $props();

  const html = $derived(desc?.latex ? katex.renderToString(desc.latex, {throwOnError: false, displayMode: false}) : "");
  const isParam = $derived(desc?.kind === "param");
  const value = $derived(live ?? desc?.value ?? 0);
  const hasSettings = $derived(["surface", "implicit", "curve", "point", "points", "field", "ode", "param"].includes(desc?.kind));

  /** Command. Enter adds a row below; Backspace in an empty row removes it; arrows move between rows. */
  function keydown(event) {
    const input = event.currentTarget;
    if (event.key === "Enter") { event.preventDefault(); onenter(); }
    else if (event.key === "Backspace" && input.value === "") { event.preventDefault(); onremoveempty(); }
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const inputs = [...document.querySelectorAll(".row-input")], at = inputs.indexOf(input) + (event.key === "ArrowUp" ? -1 : 1);
      if (inputs[at]) { event.preventDefault(); inputs[at].focus(); }
    }
  }
</script>

<div class="row" class:hidden-row={row.hidden} data-row={row.id}>
  <div class="theme-toolbar row-bar" aria-label="Expression {index + 1}">
    <button class="theme-control icon-button swatch" type="button" aria-label={row.hidden ? "Show" : "Hide"} aria-pressed={!row.hidden} style="--swatch: {row.color}" onclick={ontoggle}>
      <span class="dot" class:ring={row.hidden || !desc || ["param", "define", "empty", "error"].includes(desc.kind)}></span>
    </button>
    <label class="bar-field row-field">
      <span class="index" aria-hidden="true">{index + 1}</span>
      <input class="row-input" type="text" spellcheck="false" autocomplete="off" value={row.text} aria-label="Expression {index + 1}" placeholder="z = sin(x) cos(y)"
        oninput={event => onedit(event.currentTarget.value)} onkeydown={keydown} onfocus={onfocusrow} />
    </label>
    <button class="theme-control icon-button" type="button" aria-label="Row settings" aria-pressed={settingsOpen} disabled={!hasSettings} onclick={onopensettings}><iconify-icon icon="mdi:tune-variant"></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Delete row" onclick={ondelete}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  {#if !isParam}  <!-- a slider's own bar shows its name and value: no second rendering of "a = 1" -->
    <div class="row-body">
      <div class="g3d-math" class:empty={!html}>{@html html}</div>
      <div class="status" class:error={desc?.error} role={desc?.error ? "alert" : undefined}>{desc?.error ?? kindLabel(desc)}</div>
    </div>
  {/if}
  {#if desc?.missing?.length}
    <div class="theme-toolbar" aria-label="Add sliders">
      <span class="bar-label joined-control sq-3">Add slider</span>
      {#each desc.missing as name (name)}<button class="theme-control sq-1" type="button" aria-label="Add slider {name}" onclick={() => onaddslider(name)}><span class="name">{name}</span></button>{/each}
      <div class="bar-fill"></div>
    </div>
  {/if}
  {#if isParam}
    <div class="theme-toolbar slider-bar" aria-label="Slider {desc.name}">
      <button class="theme-control icon-button" type="button" aria-label={row.slider.playing ? "Pause" : "Play"} aria-pressed={row.slider.playing} onclick={onplay}><iconify-icon icon={row.slider.playing ? "mdi:pause" : "mdi:play"}></iconify-icon></button>
      <label class="joined-control bar-input sq-2"><input type="text" aria-label="Slider minimum" value={row.slider.min} oninput={event => onslider({min: event.currentTarget.value})} /></label>
      <input class="g3d-slider" type="range" aria-label="Value of {desc.name}" min={sliderRange.min} max={sliderRange.max} step={sliderRange.step > 0 ? sliderRange.step : "any"} value={value} oninput={event => onvalue(Number(event.currentTarget.value))} />
      <label class="joined-control bar-input sq-2"><input type="text" aria-label="Slider maximum" value={row.slider.max} oninput={event => onslider({max: event.currentTarget.value})} /></label>
      <span class="joined-control bar-readout sq-3" role="status" aria-label="Current value">{formatNumber(value)}</span>
    </div>
  {/if}
  {#if settingsOpen && hasSettings}
    <RowSettings {row} {desc} {onsettings} {onslider} />
  {/if}
</div>

<style>
  .row { position: relative; display: flex; flex-direction: column; border-bottom: var(--line-width) solid var(--line); background: var(--panel); }
  .row > :global(.theme-toolbar:first-child) { margin-top: calc(-1 * var(--line-width)); }  /* the row's top line is the previous row's bottom line */
  .row-bar { box-shadow: inset var(--zero) var(--line-width) var(--line); }  /* no bottom line: the input and its rendered formula are one cell */
  .row > :global(.theme-toolbar:not(:first-child)) { margin-top: var(--zero); }
  .row > :global(.theme-toolbar:last-child), .row > :global(.drawer:last-child > .theme-toolbar:last-child) { margin-bottom: calc(-1 * var(--line-width)); }  /* a closing bar's bottom line is the row's bottom line */
  .swatch { --dot: var(--swatch-dot); }
  .dot { width: var(--dot); height: var(--dot); border-radius: var(--full); background: var(--swatch); }
  .dot.ring { background: transparent; box-shadow: inset var(--zero) var(--zero) var(--zero) var(--swatch-ring) var(--swatch); }
  .row-field { gap: var(--zero); }
  .row-field input { font-family: var(--font-code); font-size: var(--font-size-normal); letter-spacing: normal; padding-left: var(--zero); }
  .index { width: var(--toolbar-height); flex: none; text-align: center; font-family: var(--font-code); font-size: var(--font-size-small); color: var(--muted); }
  .row-body { display: flex; flex-direction: column; justify-content: center; gap: var(--space-small); padding: var(--space-small) var(--space-medium) var(--space-medium) calc(var(--list-gutter) * 2 - var(--line-width)); min-height: var(--math-block-min); overflow-x: auto; }  /* text starts in the input's text column, under the index */
  .g3d-math { min-height: var(--math-block-min); display: flex; align-items: center; white-space: nowrap; }
  .status { font-size: var(--status-size); color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-family: var(--font-label); }
  .status.error { color: var(--error-ink); text-transform: none; letter-spacing: normal; font-family: var(--font-interface); }
  .name { font-family: var(--font-code); text-transform: none; font-size: var(--font-size-normal); }
  .hidden-row .g3d-math { opacity: var(--disabled-ink); }
</style>
