<!--
  FeaturesTab: the OpenType features the font file has. Each row has a switch and a sample drawn with that feature on or off, so the effect is visible.
  Props: entry, inspection (null while loading).
-->
<script>
  import {cssStack} from "../../lib/fontload.js";
  import {featureInfo} from "../../lib/inspect.js";

  let {entry, inspection} = $props();
  const ON_BY_DEFAULT = ["kern", "liga", "clig", "calt", "ccmp", "locl", "mark", "mkmk", "rlig", "rvrn"];  // browsers switch these on for every font
  const DEFAULT_TEXT = "Office affairs: 1/2 of 2026, AV To Ty. Agile gypsy — 0123456789";
  let overrides = $state({}), text = $state("");
  const features = $derived((inspection?.features ?? []).slice().sort((a, b) => ON_BY_DEFAULT.includes(b) - ON_BY_DEFAULT.includes(a) || a.localeCompare(b)));
  const isOn = tag => overrides[tag] ?? ON_BY_DEFAULT.includes(tag);
  const enabled = $derived(features.filter(isOn));
  /** Pure function. CSS font-feature-settings for the on/off state of every listed feature. */
  const settings = tags => tags.map(tag => `"${tag}" ${isOn(tag) ? 1 : 0}`).join(", ") || "normal";
</script>

<div class="features">
  {#if !inspection}<p class="hint">Reading the font file…</p>
  {:else if !features.length}<p class="hint">This file has no OpenType layout features.</p>
  {:else}
    <div class="theme-toolbar framed" aria-label="Features bar"><span class="bar-text">{features.length} features · {enabled.length} on</span>
      <label class="bar-field"><iconify-icon icon="mdi:format-text"></iconify-icon><input bind:value={text} placeholder="Type your own text" aria-label="Features text" autocomplete="off" /></label></div>
    <p class="preview" style:font-family={cssStack(entry)} style:font-feature-settings={settings(features)}>{text || DEFAULT_TEXT}</p>
    <div class="rows" style:font-family={cssStack(entry)}>
      {#each features as tag (tag)}
        {@const [name, sample] = featureInfo(tag)}
        <div class="row">
          <button class="theme-control switch" class:active={isOn(tag)} type="button" aria-pressed={isOn(tag)} aria-label="{name} ({tag})" onclick={() => { overrides[tag] = !isOn(tag); }}>{tag}</button>
          <span class="name">{name}</span>
          <span class="sample" style:font-feature-settings={`"${tag}" 1`}>{sample}</span>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .features { display: flex; flex-direction: column; height: var(--full); }
  .preview { margin: var(--zero); padding: var(--space-medium) var(--text-inset); font-size: var(--feature-preview-size); line-height: 1.2; border-bottom: var(--line-width) solid var(--line); }
  .rows { flex: 1; overflow: auto; }
  .row { display: grid; grid-template-columns: calc(3 * var(--toolbar-step) + var(--line-width)) calc(8 * var(--toolbar-step)) 1fr; align-items: center; min-height: var(--toolbar-height); border-bottom: var(--line-width) solid var(--line); }
  .switch { height: var(--toolbar-height); border: var(--zero); border-right: var(--line-width) solid var(--line); font-family: var(--font-code); text-transform: none; justify-content: center; }
  .switch.active { background: var(--selection); }
  .name { padding: var(--zero) var(--text-inset); color: var(--muted); font: var(--font-size-small) var(--font-interface); text-transform: uppercase; }
  .sample { padding: var(--zero) var(--text-inset); font-size: var(--detail-sample-size); white-space: nowrap; overflow: hidden; }
  .hint { margin: var(--space-large); color: var(--muted); }
</style>
