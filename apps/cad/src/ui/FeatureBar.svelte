<!--
  FeatureBar: the second bar. Part mode: the feature buttons (Sketch, Extrude, …) and the last rebuild time. Sketch
  mode: the drawing tools, then Cancel and Finish. Below a window width where nine labelled squares no longer fit,
  the labels fold away and each button stays one square.
-->
<script>
  import {cad} from "./store.svelte.js";
  import {ui} from "./ui.svelte.js";
  import {FEATURE_TYPES, canAddFeature} from "../cad/features.js";
  import {SKETCH_TOOLS} from "./tools.js";
  import {tip} from "./registry.svelte.js";

  let {onstart, onfinish, oncancel} = $props();  // onstart(featureType); onfinish() / oncancel() end the sketch

  const bodyCount = $derived(cad.result?.bodies.length ?? 0);
  const buildText = $derived(cad.kernelState === "error" ? "Kernel failed" : cad.kernelState === "loading" ? "Loading" : cad.rebuilding ? "Building" : cad.result ? `${Math.round(cad.result.ms)} ms` : "Ready");
</script>

<div class="theme-toolbar" aria-label={cad.mode === "sketch" ? "Sketch tools" : "Feature tools"}>
  {#if cad.mode === "sketch"}
    {#each SKETCH_TOOLS as tool (tool.id)}
      <button class="icon-button theme-control" class:active={ui.tool === tool.id} type="button" aria-label={tool.label} aria-pressed={ui.tool === tool.id}
        title={tip(tool.label, `sketch-tool-${tool.id}`)} onclick={() => ui.tool = tool.id}><iconify-icon icon={tool.icon}></iconify-icon></button>
    {/each}
    <div class="bar-fill"></div>
    <button class="theme-control sq-3" type="button" onclick={oncancel}>Cancel</button>
    <button class="theme-control bar-primary sq-4" type="button" title={tip("Finish", "finish-sketch")} onclick={onfinish}><iconify-icon icon="mdi:check"></iconify-icon>Finish</button>
  {:else}
    {#each Object.entries(FEATURE_TYPES) as [type, info] (type)}
      <button class="theme-control sq-3 feature" class:active={cad.editFeature?.type === type || (type === "sketch" && cad.mode === "pickPlane")} type="button" disabled={!canAddFeature(type, cad.doc.features, bodyCount)}
        aria-label={info.label} title={tip(info.label, `feature-${type}`)} onclick={() => onstart(type)}><iconify-icon icon={info.icon}></iconify-icon><span class="text">{info.label}</span></button>
    {/each}
    <div class="bar-fill"></div>
    <span class="joined-control bar-readout sq-4" role="status" aria-label="Last rebuild">{buildText}</span>
  {/if}
</div>

<style>
  .feature .text { overflow: hidden; }
  @media (max-width: 1350px) {  /* nine labelled buttons no longer fit: icons only, each still one whole square */
    .feature { width: var(--toolbar-height); min-width: var(--toolbar-height); padding: var(--zero); justify-content: center; }
    .feature .text { display: none; }
  }
</style>
