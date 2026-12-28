<!--
  PropertiesPanel: the controls of the active adjustment layer (sliders from adjustments.js; Levels and Curves have their
  own editors). Changes show live and become one history step when the drag ends. For other layers it lists what the layer is.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Slider from "./Slider.svelte";
  import CurvesEditor from "./CurvesEditor.svelte";
  import {activeEditor} from "../state/app.svelte.js";
  import {ADJUSTMENTS, CHANNEL_KEYS} from "../engine/adjustments.js";
  import {selectTool} from "../tools/registry.js";
  import {runCommand} from "../commands/registry.js";

  const CHANNEL_LABELS = {rgb: "RGB", r: "Red", g: "Green", b: "Blue"};
  const LEVEL_CONTROLS = [
    {key: "inBlack", label: "Input black", min: 0, max: 255, step: 1}, {key: "gamma", label: "Gamma", min: 0.01, max: 9.99, step: 0.01, beyond: true},
    {key: "inWhite", label: "Input white", min: 0, max: 255, step: 1}, {key: "outBlack", label: "Output black", min: 0, max: 255, step: 1}, {key: "outWhite", label: "Output white", min: 0, max: 255, step: 1},
  ];
  let editor = $derived(activeEditor());
  let node = $derived(editor?.active ?? null);
  let spec = $derived(node?.kind === "adjust" ? ADJUSTMENTS[node.adjust.type] : null);
  let params = $derived(node?.adjust?.params);
  let channel = $derived(params?.channel);
  let before = null;
  let groups = $derived.by(() => {
    const out = [];
    for (const control of spec?.controls ?? []) {
      const name = control.group ?? "";
      (out.at(-1)?.name === name ? out.at(-1) : out[out.push({name, controls: []}) - 1]).controls.push(control);
    }
    return out;
  });

  /** Command. Change the layer's params live; the first change of a drag remembers where it started. */
  function change(update) {
    before ??= editor.doc;
    editor.setNode(node.id, n => ({...n, adjust: {...n.adjust, params: update(n.adjust.params)}}));
  }
  /** Command. One history step for a finished drag. */
  function commit() {
    if (!before) return;
    editor.commit(`${spec.label} change`, editor.doc, {before, icon: spec.icon});
    before = null;
  }
  const setValue = (key, value) => change(p => ({...p, [key]: value}));
  const setLevel = (key, value) => change(p => ({...p, [p.channel]: {...p[p.channel], [key]: value}}));
  const setChannel = value => change(p => ({...p, channel: value}));
  const setPoints = points => change(p => ({...p, [p.channel]: points}));
</script>

<div class="panel">
  {#if !node}
    <p class="note">No layer is selected.</p>
  {:else if spec}
    <div class="theme-toolbar attached"><span class="bar-label joined-control sq-5 title"><iconify-icon icon={spec.icon}></iconify-icon>{spec.label}</span>
      {#if spec.editor}<div class="bar-slot sq-5"><Dropdown items={CHANNEL_KEYS.map(value => ({value, label: CHANNEL_LABELS[value]}))} value={channel} ariaLabel="Channel" onchange={value => { setChannel(value); commit(); }} /></div>{/if}
    </div>
    <div class="controls">
      {#if spec.editor === "levels"}
        {#each LEVEL_CONTROLS as control (control.key)}
          <div class="theme-toolbar"><Slider label={control.label} value={params[channel][control.key]} min={control.min} max={control.max} step={control.step} beyond={control.beyond} class="bar-fill" oninput={value => setLevel(control.key, value)} oncommit={commit} /></div>
        {/each}
      {:else if spec.editor === "curves"}
        <CurvesEditor points={params[channel]} {channel} onchange={setPoints} oncommit={commit} />
      {:else}
        {#each groups as group (group.name)}
          {#if group.name}<div class="theme-toolbar"><span class="bar-label bar-fill">{group.name}</span></div>{/if}
          {#each group.controls as control (control.key)}
            <div class="theme-toolbar"><Slider label={control.label} value={params[control.key]} min={control.min} max={control.max} step={control.step} beyond={control.beyond} below={control.below} class="bar-fill" oninput={value => setValue(control.key, value)} oncommit={commit} /></div>
          {/each}
        {/each}
        {#each spec.toggles ?? [] as toggle (toggle.key)}
          <div class="theme-toolbar"><button class="theme-control bar-fill switch" class:active={params[toggle.key]} type="button" aria-pressed={Boolean(params[toggle.key])} onclick={() => { setValue(toggle.key, params[toggle.key] ? 0 : 1); commit(); }}><iconify-icon icon={params[toggle.key] ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon>{toggle.label}</button></div>
        {/each}
      {/if}
      <div class="theme-toolbar"><button class="theme-control bar-fill" type="button" onclick={() => { change(() => spec.defaults()); commit(); }}><iconify-icon icon="mdi:restore"></iconify-icon>Reset</button></div>
    </div>
  {:else}
    <div class="theme-toolbar attached"><span class="bar-label joined-control bar-fill title">{node.name}</span></div>
    <dl class="facts">
      <dt>Kind</dt><dd>{node.kind}</dd>
      {#if node.surface}<dt>Size</dt><dd>{node.surface.width} × {node.surface.height} px</dd><dt>Position</dt><dd>{node.surface.x}, {node.surface.y}</dd>{/if}
      <dt>Mask</dt><dd>{node.mask ? (node.maskEnabled ? "On" : "Off") : "None"}</dd>
      <dt>Clipped</dt><dd>{node.clip ? "Yes" : "No"}</dd>
    </dl>
    <div class="controls">
      {#if node.kind === "text"}<div class="theme-toolbar"><button class="theme-control bar-fill" type="button" onclick={() => selectTool("text")}><iconify-icon icon="mdi:format-text"></iconify-icon>Edit text</button></div>{/if}
      {#if node.kind === "text" || node.kind === "group" || node.kind === "fill"}<div class="theme-toolbar"><button class="theme-control bar-fill" type="button" onclick={() => runCommand("layer.rasterize")}><iconify-icon icon="mdi:checkerboard"></iconify-icon>Rasterize</button></div>{/if}
      <div class="theme-toolbar"><button class="theme-control bar-fill" type="button" onclick={() => runCommand("layer.maskReveal")} disabled={Boolean(node.mask)}><iconify-icon icon="mdi:circle-half-full"></iconify-icon>Add layer mask</button></div>
    </div>
  {/if}
</div>

<style>
  .panel { display: flex; flex-direction: column; height: var(--full); min-height: var(--zero); background: var(--panel); overflow-y: auto; }
  .attached { margin-bottom: calc(-1 * var(--line-width)); }
  .title { gap: var(--space-small); color: var(--text); justify-content: flex-start; }
  .controls { display: flex; flex-direction: column; }
  .switch { justify-content: flex-start; }
  .note { margin: var(--space-large); color: var(--muted); }
  .facts { display: grid; grid-template-columns: max-content 1fr; gap: var(--space-small) var(--space-large); margin: var(--zero); padding: var(--space-medium) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
  .facts dt { text-transform: uppercase; }
  .facts dd { margin: var(--zero); color: var(--text); font-family: var(--font-code); }
</style>
