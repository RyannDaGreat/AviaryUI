<!--
  SlideSection — the Format pane with nothing selected: the background of the slide (or, in master view, of the master
  or layout on the canvas): follow the layout/master, solid, linear or radial gradient, or a picture (fill or fit);
  hide the background graphics; apply the slide's background to every slide; hide the slide in the show; and the
  layout picker (thumbnails of the master's layouts; a click applies one to the picked slides).
  Each change is one undo step; scrubbing a field is one step too.
-->
<script>
  import Dropdown from "../../aviary/svelte/Dropdown.svelte";
  import NumberField from "../../components/ui/NumberField.svelte";
  import ColorPicker from "../../components/ui/ColorPicker.svelte";
  import SlideThumb from "../../design/SlideThumb.svelte";
  import {squares} from "../../aviary/bar/squares.js";
  import {app, beginGesture, endGesture} from "../../lib/state/app.svelte.js";
  import {applyLayout, toggleHidden} from "../../components/slide-ops.svelte.js";
  import {pickImageFiles, readAsDataURL, addAsset} from "../../io/assets.js";
  import {fillOfType, withStops} from "../../elements/styles.js";
  import {masterOverride} from "../../design/theme-ops.js";
  import {backgroundTarget, setBackground, setHideGraphics, applyBackgroundToAll} from "../../design/design-commands.svelte.js";

  const t = $derived(backgroundTarget());
  const own = $derived(t?.target.background ?? null);  // null: follows the layout (slide) or master (layout)
  const inherited = $derived(t ? (t.kind === "slide" ? t.layout.background ?? t.master.background : t.master.background) : null);
  const fill = $derived(own ?? inherited);
  const followLabel = $derived(t?.kind === "slide" ? "Follow layout" : "Follow master");
  const typeItems = $derived([
    ...(t?.kind === "master" ? [] : [{value: "follow", label: followLabel}]),
    {value: "solid", label: "Solid"}, {value: "gradient", label: "Gradient"}, {value: "radial", label: "Radial"}, {value: "image", label: "Picture"},
  ]);
  const type = $derived(own || t?.kind === "master" ? fill?.type : "follow");
  const hidden = $derived(t ? Boolean(t.kind === "slide" ? t.target.hideMasterGraphics : t.target.hideMaster) : false);
  const FIT_ITEMS = [{value: "cover", label: "Fill"}, {value: "contain", label: "Fit"}];
  const title = $derived(t?.kind === "slide" ? "Slide" : t?.kind === "layout" ? `Layout: ${t.layout.name}` : "Master");

  /** Command. Scrubbing a field is one undo step. @param {"start"|"end"} phase */
  function gesture(phase) {
    if (phase === "start") beginGesture("Background"); else endGesture();
  }

  /** Command. Change the background type, starting from the colours it shows now (a picture asks for a file). @param {string} next */
  async function setType(next) {
    if (next === "follow") { setBackground(null, followLabel); return; }
    if (next !== "image") { setBackground(fillOfType($state.snapshot(fill), next)); return; }
    const [file] = await pickImageFiles(false);
    if (!file) return;
    const assetId = addAsset({mime: file.type || "image/png", name: file.name ?? "background", data: await readAsDataURL(file)});
    setBackground({type: "image", assetId, fit: "cover"}, "Picture background");
  }

  /** Command. Change keys of the background fill. @param {object} patch @param {string} [label] */
  function patch(patch, label = "Background") {
    setBackground({...$state.snapshot(fill), ...patch}, label);
  }
</script>

<div class="theme-toolbar pane-title"><span class="bar-label">{title}</span></div>
{#if t}
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Background</span>
    <div class="bar-slot sq-5"><Dropdown items={typeItems} value={type} ariaLabel="Background type" onchange={setType} /></div>  <!-- (agent-audit2) 5: "Follow master" was cut in 4 -->

    {#if fill?.type === "solid"}
      <div class="bar-slot sq-1"><ColorPicker value={fill.color} label="Background colour" alignRight onchange={color => patch({color}, "Background colour")} /></div>
    {/if}
  </div>
  {#if type !== "follow" && (fill?.type === "gradient" || fill?.type === "radial")}
    <div class="theme-toolbar">
      <span class="bar-label sq-3">Stops</span>
      {#each fill.stops as stop, i}
        <div class="bar-slot sq-1"><ColorPicker value={stop.color} label="Stop {i + 1} colour" alignRight onchange={color => patch({stops: withStops(fill.stops, "color", i, color)}, "Gradient colour")} /></div>
      {/each}
      {#if fill.stops.length < 3}
        <button class="icon-button theme-control" type="button" aria-label="Add middle stop" onclick={() => patch({stops: withStops(fill.stops, "add")}, "Add stop")}><iconify-icon icon="mdi:plus"></iconify-icon></button>
      {:else}
        <button class="icon-button theme-control" type="button" aria-label="Remove middle stop" onclick={() => patch({stops: withStops(fill.stops, "remove")}, "Remove stop")}><iconify-icon icon="mdi:minus"></iconify-icon></button>
      {/if}
    </div>
    <div class="theme-toolbar">
      {#if fill.type === "gradient"}
        <span class="bar-label sq-3">Angle</span>
        <NumberField class="sq-2" name="Gradient angle" unit="°" value={fill.angle ?? 180} step={5} ongesture={gesture} onchange={angle => patch({angle: ((angle % 360) + 360) % 360}, "Gradient angle")} />
        <button class="icon-button theme-control" type="button" aria-label="Turn gradient 45°" onclick={() => patch({angle: ((fill.angle ?? 180) + 45) % 360}, "Gradient angle")}><iconify-icon icon="mdi:rotate-right-variant"></iconify-icon></button>
      {:else}
        <span class="bar-label sq-3">Centre</span>
        <!-- 0–100: the centre is a percentage of the slide -->
        <NumberField class="sq-2" label="X" name="Gradient centre X" unit="%" value={fill.cx ?? 50} ongesture={gesture} onchange={cx => patch({cx}, "Gradient centre")} />
        <NumberField class="sq-2" label="Y" name="Gradient centre Y" unit="%" value={fill.cy ?? 50} ongesture={gesture} onchange={cy => patch({cy}, "Gradient centre")} />
      {/if}
    </div>
  {/if}
  {#if type === "image"}
    <div class="theme-toolbar">
      <span class="bar-label sq-3">Picture</span>
      <button class="theme-control labelled" type="button" use:squares={{min: 3}} onclick={() => setType("image")}><iconify-icon icon="mdi:image-outline"></iconify-icon>Choose</button>
      <div class="bar-slot sq-2"><Dropdown items={FIT_ITEMS} value={fill.fit ?? "cover"} ariaLabel="Picture fit" onchange={fit => patch({fit}, "Picture fit")} /></div>
    </div>
  {/if}
  {#if t.kind !== "master"}
    <div class="theme-toolbar">
      <span class="bar-label sq-3">Graphics</span>
      <!-- (agent-audit2) "Hide" beside the row label "Graphics", as "Show: Hide slide" below: the full words took 7 squares in
           wide theme fonts and ran past the pane's right edge (a 9-square pane leaves 6 after the label); the tooltip says which graphics -->
      <button class="theme-control labelled" class:active={hidden} type="button" use:squares={{min: 4}} aria-pressed={hidden} aria-label="Hide background graphics" title="Background graphics" onclick={() => setHideGraphics(!hidden)}>
        <iconify-icon icon="mdi:layers-off-outline"></iconify-icon>Hide</button>
    </div>
  {/if}
  {#if t.kind === "slide"}
    <div class="theme-toolbar">
      <span class="bar-label sq-3">All slides</span>
      <button class="theme-control labelled" type="button" use:squares={{min: 4}} onclick={applyBackgroundToAll}><iconify-icon icon="mdi:checkbox-multiple-marked-outline"></iconify-icon>Apply to all</button>
    </div>
    <div class="theme-toolbar">
      <span class="bar-label sq-3">Show</span>
      <button class="theme-control labelled" class:active={t.target.hidden} type="button" use:squares={{min: 4}} aria-pressed={Boolean(t.target.hidden)} onclick={toggleHidden}>
        <iconify-icon icon="mdi:eye-off-outline"></iconify-icon>Hide slide</button>
    </div>
    <div class="theme-toolbar pane-title"><span class="bar-label">Layout</span></div>
    <div class="layouts" role="listbox" aria-label="Layouts">
      {#each t.master.layouts as layout (layout.id)}
        {@const on = layout.id === t.target.layoutId}
        <button class="layout" class:on type="button" role="option" aria-selected={on} aria-label={layout.name} onclick={() => applyLayout(layout)}>
          <span class="frame"><SlideThumb deck={app.deck} override={masterOverride(t.master, layout)} mode="edit" /></span>
          <span class="name">{layout.name}</span>
        </button>
      {/each}
    </div>
  {/if}
{/if}

<style>
  .labelled { gap: var(--space-small); }
  .layouts { display: grid; grid-template-columns: repeat(2, 1fr); gap: var(--space-medium); padding: var(--space-medium); margin-top: calc(-1 * var(--line-width)); }
  .layout { display: flex; flex-direction: column; gap: var(--space-small); min-width: var(--zero); padding: var(--zero); border: 0; background: none; color: var(--muted); text-align: left; cursor: pointer; font-size: var(--layout-tile-label); }
  .frame { display: block; line-height: 0; box-shadow: 0 0 0 var(--line-width) var(--line); }
  .layout:hover .frame { box-shadow: 0 0 0 var(--line-width) var(--strong-line); }
  .layout.on .frame { box-shadow: 0 0 0 calc(2 * var(--line-width)) var(--accent); }
  .layout.on .name { color: var(--accent); }
  .name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
