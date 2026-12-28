<!--
  ParamRow — one parameter as one row of the parameter grid (grid.css): label, value, and for animatable parameters the
  key column (KeyCluster). Rendered with display: contents, so its cells are cells of the section's grid.
  desc: {label, kind, unit, step, decimals, floor, animatable, toDisplay, fromDisplay, options, components, rows,
         placeholder, choices, action, undoLabel}
  kind: number | vector | color | bool | select | text | textarea | readout | segmented | action
-->
<script>
  import NumberField from "./NumberField.svelte";
  import ColorField from "./ColorField.svelte";
  import FloatSelect from "./FloatSelect.svelte";
  import KeyCluster from "./KeyCluster.svelte";
  import {scrub} from "./scrub.js";
  import {currentValue, setValue, previewValue, selectParam, isSelectedParam} from "./edit.js";
  import {decimalsFor} from "./params.js";

  let {target, desc} = $props();

  const named = $derived({...target, label: target.label ?? desc.label});
  const raw = $derived(currentValue(named));
  const toDisplay = $derived(desc.toDisplay ?? (v => v));
  const fromDisplay = $derived(desc.fromDisplay ?? (v => v));
  const step = $derived(desc.step ?? 0.01);
  const decimals = $derived(desc.decimals ?? decimalsFor(step));
  const animatable = $derived(Boolean(desc.animatable && target.clipId));
  const selected = $derived(animatable && isSelectedParam(named));
  const width = $derived(animatable ? "" : "wide");
  const label = $derived(desc.label);

  /** Command. Writes a display-unit number transiently / as one undo step. */
  const previewNumber = v => previewValue(named, fromDisplay(v));
  const commitNumber = v => setValue(named, fromDisplay(v), desc.undoLabel);

  /** Command. Writes one component of a vector. */
  const withComponent = (i, v) => raw.map((old, j) => j === i ? v : old);

  /** Command. Picks this row for the graph editor. */
  const pick = () => { if (animatable) selectParam(named); };
</script>

<div class="row" style:display="contents">
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (the label is a pointer shortcut: the value field next to it takes the keyboard) -->
  <div class="pcell lead plabel" class:selected class:scrubbable={desc.kind === "number"} title={desc.hint} class:tall={desc.kind === "textarea"} style:grid-row={desc.kind === "textarea" ? `span ${desc.rows ?? 3}` : null}
    use:scrub={{get: () => desc.kind === "number" ? toDisplay(raw) : NaN, step, floor: desc.floor, onpreview: previewNumber, oncommit: commitNumber, onclick: pick}}>
    {label}
  </div>

  {#if desc.kind === "number"}
    <NumberField value={toDisplay(raw)} {step} {decimals} unit={desc.unit ?? ""} floor={desc.floor ?? -Infinity} {label} extraClass={width}
      onpreview={previewNumber} oncommit={commitNumber} onfocus={pick} />
  {:else if desc.kind === "vector"}
    <div class="psplit {width}">
      {#each raw as component, i}
        <NumberField value={component} {step} {decimals} prefix={desc.components?.[i] ?? ""} label="{label} {desc.components?.[i] ?? i}"
          onpreview={v => previewValue(named, withComponent(i, v))} oncommit={v => setValue(named, withComponent(i, v), desc.undoLabel)} onfocus={pick} />
      {/each}
    </div>
  {:else if desc.kind === "color"}
    <ColorField value={raw} {label} extraClass={width} onpreview={v => { pick(); previewValue(named, v); }} oncommit={v => setValue(named, v, desc.undoLabel)} />
  {:else if desc.kind === "bool"}
    <button class="pcell hot wide toggle" type="button" role="switch" aria-checked={Boolean(raw)} aria-label={label} onclick={() => setValue(named, !raw, desc.undoLabel)}>
      <iconify-icon icon={raw ? "mdi:toggle-switch" : "mdi:toggle-switch-off-outline"}></iconify-icon><span>{raw ? "On" : "Off"}</span>
    </button>
  {:else if desc.kind === "select"}
    <div class="pselect wide">
      <FloatSelect {label} items={desc.options} value={toDisplay(raw)} onchange={v => desc.onchange ? desc.onchange(v) : setValue(named, v, desc.undoLabel)} />
    </div>
  {:else if desc.kind === "segmented"}
    <div class="psplit wide" role="radiogroup" aria-label={label}>
      {#each desc.options as option}
        <button class="pcell hot" class:active={raw === option.value} type="button" role="radio" aria-checked={raw === option.value} aria-label={option.label} onclick={() => setValue(named, option.value, desc.undoLabel)}>
          <iconify-icon icon={option.icon}></iconify-icon>
        </button>
      {/each}
    </div>
  {:else if desc.kind === "text"}
    <label class="pcell hot ptext wide">
      <input value={raw ?? ""} placeholder={desc.placeholder} aria-label={label} spellcheck="false"
        onkeydown={event => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") { event.currentTarget.value = raw ?? ""; event.currentTarget.blur(); } }}
        onchange={event => setValue(named, event.currentTarget.value, desc.undoLabel)} />
    </label>
  {:else if desc.kind === "textarea"}
    <label class="pcell hot ptext wide" style:grid-row="span {desc.rows ?? 3}">
      <textarea value={raw ?? ""} placeholder={desc.placeholder} aria-label={label} oninput={event => previewValue(named, event.currentTarget.value)}
        onchange={event => setValue(named, event.currentTarget.value, desc.undoLabel)}></textarea>
    </label>
  {:else if desc.kind === "action"}
    <button class="pcell hot wide action" type="button" onclick={desc.action}>
      {#if desc.icon}<iconify-icon icon={desc.icon}></iconify-icon>{/if}<span>{desc.actionLabel}</span>
    </button>
  {:else}
    <div class="pcell wide preadout">{desc.format ? desc.format(raw) : raw}</div>
  {/if}

  {#if animatable}<KeyCluster target={named} />{/if}
</div>

<style>
  .toggle, .action { justify-content: flex-start; gap: var(--space-small); padding: var(--zero) var(--text-inset); font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; }
  .toggle[aria-checked="true"] iconify-icon { color: var(--accent); }
</style>
