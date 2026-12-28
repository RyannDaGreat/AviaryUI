<!--
  OptionsBar: the current tool's options, one bar the width of the tool dock under which it sits. The controls come from
  optionSpecs.js; every value lives in app.options[tool]. A tool may react to a change with impl.optionChanged(editor, key)
  (the text tool restyles the text layer being edited). Crop and free transform add Apply and Cancel at the right end.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Slider from "./Slider.svelte";
  import {app, activeEditor} from "../state/app.svelte.js";
  import {toolById} from "../tools/registry.js";
  import {optionSpecs} from "./optionSpecs.js";
  import {runCommand} from "../commands/registry.js";

  const PERCENT = 100;  // percent sliders show 0..1 as 0..100
  let tool = $derived(toolById(app.tool));
  let specs = $derived(optionSpecs(app.tool));
  let options = $derived(app.options[app.tool]);
  let applies = $derived(app.tool === "crop" || app.tool === "transform");

  /** Command. Store an option and let the tool react. */
  function set(key, value) {
    options[key] = value;
    const editor = activeEditor();
    if (editor) tool.impl.optionChanged?.(editor, key);
  }
</script>

<div class="theme-toolbar framed options" role="toolbar" aria-label="{tool.label} options">
  <span class="bar-label joined-control sq-3 title">{tool.label}</span>
  {#each specs as spec (spec.key)}
    {#if spec.kind === "slider"}
      {@const scale = spec.percent ? PERCENT : 1}
      <Slider label={spec.label} value={options[spec.key] * scale} min={spec.min * scale} max={spec.max * scale} step={spec.step * scale} unit={spec.unit ?? ""} beyond={spec.beyond} below={spec.below} class="sq-{spec.squares}"
        oninput={value => set(spec.key, value / scale)} />
    {:else if spec.kind === "toggle"}
      <button class="icon-button theme-control" class:active={options[spec.key]} type="button" aria-pressed={options[spec.key]} aria-label={spec.label} title={spec.label} onclick={() => set(spec.key, !options[spec.key])}><iconify-icon icon={spec.icon}></iconify-icon></button>
    {:else if spec.kind === "modes"}
      {#each spec.choices as choice (choice.value)}
        <button class="icon-button theme-control" class:active={options[spec.key] === choice.value} type="button" aria-pressed={options[spec.key] === choice.value} aria-label={choice.label} title={choice.label} onclick={() => set(spec.key, choice.value)}><iconify-icon icon={choice.icon}></iconify-icon></button>
      {/each}
    {:else if spec.kind === "choice"}
      <div class="bar-slot sq-{spec.squares}"><Dropdown up items={spec.choices} value={options[spec.key]} ariaLabel={spec.label} onchange={value => set(spec.key, value)} /></div>
    {/if}
  {/each}
  <div class="bar-fill"></div>
  {#if applies}
    <button class="theme-control sq-2" type="button" onclick={() => runCommand("tool.cancel")}>Cancel</button>
    <button class="theme-control bar-primary sq-2" type="button" onclick={() => runCommand("tool.apply")}>Apply</button>
  {/if}
</div>

<style>
  .options { min-width: var(--zero); }  /* no scroller: it would clip the open dropdowns */
  .title { flex: none; color: var(--text); }
</style>
