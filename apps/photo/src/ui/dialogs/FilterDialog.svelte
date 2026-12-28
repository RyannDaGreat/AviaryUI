<!--
  FilterDialog: the parameters of one filter with a live preview on the photo. OK applies the filter to the active layer
  (inside the selection, if there is one) as one history step; Cancel, Escape or a click outside leaves the layer untouched.
-->
<script>
  import {onMount, untrack} from "svelte";
  import Dialog from "./Dialog.svelte";
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import Slider from "../Slider.svelte";
  import {app, activeEditor, notify, closeDialog} from "../../state/app.svelte.js";
  import {DISPLACE_MAPS, FILTERS, defaultParams} from "../../engine/filters.js";
  import {FilterSession} from "../../engine/filterSession.js";
  import {walk} from "../../engine/doc.js";

  let {id} = $props();
  const filterId = untrack(() => id), filter = FILTERS[filterId], editor = activeEditor();
  let dialog, session = null, applied = false;
  let params = $state(app.lastFilter?.id === filterId ? {...app.lastFilter.params} : defaultParams(filter));

  /** Query. The choices of a "choice" parameter: the built-in maps, plus every pixel layer for a layer-as-map. */
  function choices(param) {
    if (param.options !== "maps") return param.options;
    const layers = [...walk(editor.doc.layers)].filter(node => node.kind === "raster" && node.id !== editor.doc.activeId).map(node => ({value: node.id, label: `Layer: ${node.name}`}));
    return [...DISPLACE_MAPS, ...layers];
  }

  onMount(() => {
    try { session = new FilterSession(editor, filterId); } catch (error) { notify(error.message, "error"); closeDialog(); return; }
    session.update({...params});
  });
  $effect(() => { const current = {...params}; untrack(() => session?.update(current)); });  // update writes the editor's scene: only the parameters may re-run this

  /** Command. Leave the layer as it was unless the filter was applied. */
  function onclose() { if (!applied) session?.cancel(); }
  /** Command (GPU). Write the previewed filter into the layer as one history step and close. */
  function apply() {
    applied = true;
    session.apply(filter.label);
    app.lastFilter = {id: filterId, params: {...params}};
    dialog.done();
  }
</script>

<Dialog bind:this={dialog} title={filter.label} {onclose}>
  <div class="fields">
    <div class="theme-toolbar framed"><span class="bar-label joined-control bar-fill"><iconify-icon icon={filter.icon}></iconify-icon>{filter.label}</span></div>
    {#each filter.params as param (param.key)}
      <div class="theme-toolbar framed">
        {#if param.type === "number"}<Slider label={param.label} bind:value={params[param.key]} min={param.min} max={param.max} step={param.step} unit={param.unit ?? ""} class="bar-fill" beyond below={param.below} />
        {:else if param.type === "toggle"}<button class="theme-control bar-fill switch" class:active={params[param.key]} type="button" aria-pressed={params[param.key]} onclick={() => { params[param.key] = !params[param.key]; }}><iconify-icon icon={params[param.key] ? "mdi:checkbox-marked-outline" : "mdi:checkbox-blank-outline"}></iconify-icon>{param.label}</button>
        {:else}<span class="bar-label joined-control sq-3">{param.label}</span><div class="bar-slot bar-fill"><Dropdown items={choices(param)} bind:value={params[param.key]} ariaLabel={param.label} /></div>{/if}
      </div>
    {/each}
  </div>
  <p class="note">{editor.doc.selection ? "The filter changes the selected area." : "The filter changes the whole layer."}</p>
  {#snippet actions()}<button class="theme-control primary" type="button" onclick={apply}>Apply</button>{/snippet}
</Dialog>

<style>
  .switch { justify-content: flex-start; }
</style>
