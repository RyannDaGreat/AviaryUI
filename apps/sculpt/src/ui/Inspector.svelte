<!--
  Inspector: the panel that slides over the right side of the viewport. Four tabs: Look (material), Mask, Paint, Mesh.
  It is exactly eight squares wide, so each row is whole squares: eight tiles, two buttons of four, or one slider.
-->
<script>
  import {MATCAPS, matcapThumbnailURL} from "../render/matcaps.js";
  import {ENVIRONMENTS} from "../render/environments.js";
  import {selectBrush, look, settings, ui, linearToHex, hexToLinear} from "../lib/state.svelte.js";
  import {tip} from "../lib/commands.js";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import Slider from "./Slider.svelte";

  let {commands, actions} = $props();
  const TABS = [["look", "Look"], ["mask", "Mask"], ["paint", "Paint"], ["mesh", "Mesh"]];
  const TILES_PER_ROW = 8;  // the panel is eight squares wide
  const THUMB_PX = 56;  // a 28 px thumbnail at 2x
  const ENV_ITEMS = ENVIRONMENTS.map(e => ({value: e.id, label: e.name}));
  const MASK_OPS = [["clear", "Clear"], ["fill", "Fill"], ["invert", "Invert"], ["sharpen", "Sharpen"], ["grow", "Grow"], ["shrink", "Shrink"], ["smooth", "Smooth"]];
  const SWATCHES = ["#e63b2e", "#f08a24", "#f2c230", "#8cc63f", "#2e9e5b", "#2bb3b1", "#3a7bd5", "#5b4bc4",
    "#b04bc4", "#e0529a", "#ffffff", "#c8c8c8", "#8a8a8a", "#4a4a4a", "#1a1a1a", "#8b5a2b"].map(hex => ({hex, linear: hexToLinear(hex)}));
  const thumbs = Object.fromEntries(MATCAPS.map(m => [m.id, matcapThumbnailURL(m.id, THUMB_PX)]));
  /**
   * Pure function. Split a list into rows of `size`.
   *
   * @example chunk([1, 2, 3, 4, 5], 2) // [[1, 2], [3, 4], [5]]
   */
  const chunk = (list, size) => Array.from({length: Math.ceil(list.length / size)}, (_, i) => list.slice(i * size, (i + 1) * size));
  const matcapRows = chunk(MATCAPS, TILES_PER_ROW);
  const swatchRows = chunk(SWATCHES, TILES_PER_ROW);
  const maskRows = chunk(MASK_OPS, 2);
  /**
   * Pure function. Whether two linear rgb colours are the same to within rounding.
   *
   * @example sameColor([1, 0, 0], [1, 0, 0.00001]) // true
   */
  const sameColor = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-4);

  /** Command. Choose a paint colour and switch to the paint brush. @param {number[]} linear */
  function pickColor(linear) {
    settings.color = [...linear];
    selectBrush("paint");
  }
</script>

<aside class="inspector" aria-label="Inspector">
  <div class="theme-toolbar" role="tablist" aria-label="Inspector tabs">
    {#each TABS as [id, label] (id)}
      <button class="theme-control theme-tab sq-2" class:active={ui.panel === id} type="button" role="tab" aria-selected={ui.panel === id} onclick={() => { ui.panel = id; }}>{label}</button>
    {/each}
  </div>

  {#if ui.panel === "look"}
    <div class="theme-toolbar">
      <button class="theme-control theme-tab sq-4" class:active={look.kind === "matcap"} type="button" aria-pressed={look.kind === "matcap"} onclick={() => { look.kind = "matcap"; }}>Matcap</button>
      <button class="theme-control theme-tab sq-4" class:active={look.kind === "pbr"} type="button" aria-pressed={look.kind === "pbr"} onclick={() => { look.kind = "pbr"; }}>Lit material</button>
    </div>
    {#if look.kind === "matcap"}
      {#each matcapRows as row, r (r)}
        <div class="theme-toolbar" role="group" aria-label="Matcaps">
          {#each row as m (m.id)}
            <button class="icon-button theme-control tile" class:active={look.matcap === m.id} type="button" aria-pressed={look.matcap === m.id} aria-label={m.name} title={m.name} onclick={() => { look.matcap = m.id; }}><img src={thumbs[m.id]} alt="" /></button>
          {/each}
          <div class="bar-fill"></div>
        </div>
      {/each}
    {:else}
      <div class="theme-toolbar"><div class="bar-slot bar-fill"><SearchableDropdown label="Lighting" search={false} items={ENV_ITEMS} value={look.environment} onchange={value => { look.environment = value; }} /></div></div>
      <!-- hardMin 0: below 0 is no material (GGX takes the square root of the roughness; a negative metalness or sheen is not physical) -->
      <div class="theme-toolbar"><Slider label="Roughness" bind:value={look.roughness} min={0} max={1} step={0.01} scale={100} hardMin={0} class="bar-fill" /></div>
      <div class="theme-toolbar"><Slider label="Metalness" bind:value={look.metalness} min={0} max={1} step={0.01} scale={100} hardMin={0} class="bar-fill" /></div>
      <div class="theme-toolbar"><Slider label="Clearcoat" bind:value={look.clearcoat} min={0} max={1} step={0.01} scale={100} hardMin={0} class="bar-fill" /></div>
      <div class="theme-toolbar"><Slider label="Sheen" bind:value={look.sheen} min={0} max={1} step={0.01} scale={100} hardMin={0} class="bar-fill" /></div>
    {/if}
    <div class="theme-toolbar">
      <label class="joined-control colour-field bar-fill"><span class="swatch" style:background={linearToHex(look.color)}></span><span class="field-name">Base colour</span>
        <input type="color" value={linearToHex(look.color)} aria-label="Base colour" oninput={event => { look.color = hexToLinear(event.currentTarget.value); }} /></label>
    </div>
    <div class="theme-toolbar">
      <button class="theme-control sq-4" class:active={look.vertexColors} type="button" aria-pressed={look.vertexColors} onclick={() => { look.vertexColors = !look.vertexColors; }}>Paint shown</button>
      <button class="theme-control sq-4" class:active={look.flatShading} type="button" aria-pressed={look.flatShading} onclick={() => commands.run("flat")}>Faceted</button>
    </div>
  {:else if ui.panel === "mask"}
    {#each maskRows as row, r (r)}
      <div class="theme-toolbar">
        {#each row as [op, label] (op)}
          <button class="theme-control sq-4" type="button" onclick={() => actions.maskOp(op)}>{label}</button>
        {/each}
        {#if row.length === 1}<div class="bar-fill"></div>{/if}
      </div>
    {/each}
    <!-- hardMin 0: an opacity below 0 is not one -->
    <div class="theme-toolbar"><Slider label="Mask shown" bind:value={look.maskOpacity} min={0} max={1} step={0.01} scale={100} hardMin={0} class="bar-fill" /></div>
    <div class="theme-toolbar"><span class="bar-text">Mask brush: M. Ctrl while painting unmasks.</span></div>
  {:else if ui.panel === "paint"}
    {#each swatchRows as row, r (r)}
      <div class="theme-toolbar" role="group" aria-label="Paint colours">
        {#each row as s (s.hex)}
          <button class="icon-button theme-control tile" class:active={settings.brush === "paint" && sameColor(settings.color, s.linear)} type="button" aria-label="Colour {s.hex}" title={s.hex} onclick={() => pickColor(s.linear)}><span class="swatch" style:background={s.hex}></span></button>
        {/each}
      </div>
    {/each}
    <div class="theme-toolbar">
      <label class="joined-control colour-field bar-fill"><span class="swatch" style:background={linearToHex(settings.color)}></span><span class="field-name">Custom colour</span>
        <input type="color" value={linearToHex(settings.color)} aria-label="Custom paint colour" oninput={event => pickColor(hexToLinear(event.currentTarget.value))} /></label>
    </div>
    <div class="theme-toolbar">
      <button class="theme-control sq-4" type="button" onclick={() => actions.fillColor([...settings.color])}>Fill model</button>
      <button class="theme-control sq-4" type="button" onclick={() => actions.fillColor([1, 1, 1])}>Clear paint</button>
    </div>
    <div class="theme-toolbar"><span class="bar-text">Paint brush: V. Ctrl while painting erases.</span></div>
  {:else}
    <div class="theme-toolbar"><span class="bar-label joined-control sq-3">Triangles</span><span class="joined-control bar-readout bar-fill">{ui.tris.toLocaleString("en-US")}</span></div>
    <div class="theme-toolbar"><span class="bar-label joined-control sq-3">Vertices</span><span class="joined-control bar-readout bar-fill">{ui.verts.toLocaleString("en-US")}</span></div>
    <div class="theme-toolbar">
      <button class="theme-control sq-4" type="button" title={tip(commands.get("subdivide"))} onclick={() => commands.run("subdivide")}>Subdivide</button>
      <button class="theme-control sq-4" type="button" title="Four times the triangles, same shape" onclick={() => commands.run("subdivide-simple")}>Keep shape</button>
    </div>
    <div class="theme-toolbar">
      <button class="theme-control sq-8" class:active={settings.dyntopo} type="button" aria-pressed={settings.dyntopo} title={tip(commands.get("dyntopo"))} onclick={() => commands.run("dyntopo")}>Dynamic detail {settings.dyntopo ? "on" : "off"}</button>
    </div>
    <div class="theme-toolbar"><span class="bar-text">Adds triangles under the brush.</span></div>
  {/if}
</aside>

<style>
  .inspector { display: flex; flex-direction: column; width: calc(8 * var(--toolbar-step) + var(--line-width)); max-height: var(--full); overflow-y: auto; overflow-x: hidden; background: var(--background); }
  .tile img { width: var(--icon-size); height: var(--icon-size); border-radius: 50%; display: block; }
  .swatch { width: var(--icon-size); height: var(--icon-size); display: block; flex: none; border: var(--line-width) solid var(--strong-line); }
  .colour-field { position: relative; display: flex; align-items: center; gap: var(--space-small); padding: var(--zero) var(--text-inset); cursor: pointer; background: var(--panel); }
  .colour-field:hover { background: var(--hover); }
  .field-name { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .colour-field input { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); opacity: 0; cursor: pointer; }
</style>
