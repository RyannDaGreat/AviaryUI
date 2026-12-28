<!--
  KeyCluster — the key column of an animatable row, four cells: the ease at the key under the playhead (a curve glyph
  that opens the ease menu: the segment leaving the key, or for the last key the segment arriving at it), previous key,
  the diamond (hollow = static, filled = key here, half = animated, no key here), next key. `compact` shows only the
  diamond (the colour wheels; the inspector and graph editor hold the rest).
-->
<script>
  import {EASES} from "../../model/anim.js";
  import {storedParam, targetTime, toggleKey, jumpToKey, setKeyEase, selectParam} from "./edit.js";
  import {keyState, adjacentKeyTime, easeGlyphPath, easeKeyTime} from "./params.js";
  import {keyAt} from "../../model/anim.js";
  import FloatSelect from "./FloatSelect.svelte";

  let {target, compact = false} = $props();

  const stored = $derived(storedParam(target));
  const t = $derived(targetTime(target));
  const state = $derived(keyState(stored, t));
  const easeTime = $derived(easeKeyTime(stored, t));
  const key = $derived(easeTime === null ? undefined : keyAt(stored, easeTime));  // the key whose ease the cell shows
  const previous = $derived(adjacentKeyTime(stored, t, -1));
  const next = $derived(adjacentKeyTime(stored, t, 1));
  const CUSTOM = "custom";  // menu value standing for a bezier ease edited in the graph editor
  const easeItems = $derived([...EASES, ...(Array.isArray(key?.ease) ? [{value: CUSTOM, label: "Custom"}] : [])]);
  const easeValue = $derived(Array.isArray(key?.ease) ? CUSTOM : key?.ease);
  const MENU_WIDTH = "calc(5 * var(--toolbar-step) + var(--line-width))";  // five squares: the longest ease name and its glyph
</script>

{#snippet glyph(ease)}
  <svg class="ease-glyph" viewBox="0 0 1 1" aria-hidden="true"><path d={easeGlyphPath(ease)} /></svg>
{/snippet}
{#if !compact}
  {#if key}
    <div class="pselect glyph" title={easeTime < t ? "Ease in" : "Ease"}>
      <FloatSelect label="Ease" items={easeItems} value={easeValue} menuWidth={MENU_WIDTH}
        onchange={value => value !== CUSTOM && setKeyEase(target, value, easeTime)}>
        {#snippet trigger()}{@render glyph(Array.isArray(key.ease) ? key.ease : key.ease ?? "linear")}{/snippet}
        {#snippet item(option)}
          <span class="ease-row">{@render glyph(option.value === CUSTOM ? key.ease : option.value)}<span>{option.label}</span></span>
        {/snippet}
      </FloatSelect>
    </div>
  {:else}
    <button class="pcell hot" type="button" aria-label="Ease" title="No key here" disabled></button>
  {/if}
  <button class="pcell hot" type="button" aria-label="Previous key" disabled={previous === null} onclick={() => jumpToKey(target, -1)}>
    <iconify-icon icon="mdi:menu-left"></iconify-icon>
  </button>
{/if}
<button class="pcell hot" type="button" aria-label={state === "key" ? "Remove key" : "Add key"} aria-pressed={state === "key"} onclick={() => { selectParam(target); toggleKey(target); }}>
  <svg class="diamond {state}" viewBox="-1 -1 2 2" aria-hidden="true">
    {#if state === "key"}<path class="fill" d="M0 -1L1 0L0 1L-1 0Z" />{:else if state === "animated"}<path class="fill" d="M0 -1L0 1L-1 0Z" />{/if}
    <path class="edge" d="M0 -1L1 0L0 1L-1 0Z" />
  </svg>
</button>
{#if !compact}
  <button class="pcell hot" type="button" aria-label="Next key" disabled={next === null} onclick={() => jumpToKey(target, 1)}>
    <iconify-icon icon="mdi:menu-right"></iconify-icon>
  </button>
{/if}

<style>
  .ease-row { display: flex; align-items: center; gap: var(--space-small); }
  .ease-row :global(.ease-glyph) { width: var(--icon-size); height: var(--icon-size); flex: none; overflow: visible; }
  .ease-row :global(.ease-glyph path) { fill: none; stroke: currentColor; stroke-width: var(--line-width); vector-effect: non-scaling-stroke; }
</style>
