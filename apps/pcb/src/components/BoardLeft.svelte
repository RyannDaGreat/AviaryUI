<!--
  BoardLeft: three lists for the board view. Layers (show, hide, pick the one to edit), Nets (click one to light it up, with how many
  connections are still unrouted) and Parts (click one to select it and zoom to it).
-->
<script>
  import {app} from "../state/store.svelte.js";
  import {calc} from "../state/derived.svelte.js";
  import {squares} from "../aviary/bar/squares.js";
  import {LAYER_STYLE} from "../core/boardSvg.js";
  import {naturalCompare} from "../core/model.js";

  let {layers, nets, onlayer, ontoggle, onfocus} = $props();
  const TABS = [["layers", "Layers"], ["nets", "Nets"], ["parts", "Parts"]];
  let tab = $state("layers");

  const SILK = ["F.SilkS", "B.SilkS"];
  const LAYER_WORDS = {"F.Cu": "Top copper", "In1.Cu": "Inner copper 1", "In2.Cu": "Inner copper 2", "B.Cu": "Bottom copper", "F.SilkS": "Top silkscreen", "B.SilkS": "Bottom silkscreen"};
  const unrouted = $derived.by(() => { const m = new Map(); for (const r of calc.connectivity.ratsnest) m.set(r.net, (m.get(r.net) ?? 0) + 1); return m; });
  const parts = $derived([...app.project.board.footprints].sort((a, b) => naturalCompare(a.ref, b.ref)));
  const rows = $derived([...nets].sort(naturalCompare));
</script>

<div class="theme-toolbar" aria-label="Board lists">
  {#each TABS as [id, label] (id)}
    <button class="theme-control theme-tab" class:active={tab === id} type="button" aria-pressed={tab === id} use:squares={{min: 2}} onclick={() => { tab = id; }}>{label}</button>
  {/each}
  <div class="bar-fill"></div>
</div>
<div class="scroll">
  {#if tab === "layers"}
    <ul class="list" aria-label="Layers">
      {#each [...layers, ...SILK] as layer (layer)}
        {@const copper = layers.includes(layer)}
        <li class="layer-row" class:active={layer === app.pcb.activeLayer}>
          <button class="icon-button theme-control eye" type="button" aria-label={`${app.pcb.visible[layer] === false ? "Show" : "Hide"} ${LAYER_WORDS[layer]}`} onclick={() => ontoggle(layer)}><iconify-icon icon={app.pcb.visible[layer] === false ? "mdi:eye-off-outline" : "mdi:eye-outline"}></iconify-icon></button>
          <button class="list-row" class:active={layer === app.pcb.activeLayer} type="button" disabled={!copper} onclick={() => onlayer(layer)}>
            <span class="swatch" style:background={LAYER_STYLE[layer].color}></span><span class="grow">{LAYER_WORDS[layer]}</span><span class="code">{layer}</span>
          </button>
        </li>
      {/each}
    </ul>
    <div class="card"><p>Tracks you draw go on the layer marked in blue. Press PgDn to change layer, or V while routing to jump to the other side with a via.</p></div>
    <div class="form-bar"><label class="bar-label sq-5" for="show-fills">Copper pours</label><button id="show-fills" class="theme-control sq-2" class:toggled={app.pcb.showFills} type="button" aria-pressed={app.pcb.showFills} onclick={() => { app.pcb.showFills = !app.pcb.showFills; }}>{app.pcb.showFills ? "On" : "Off"}</button><div class="bar-fill"></div></div>
    <div class="form-bar"><label class="bar-label sq-5" for="show-padnum">Pad numbers</label><button id="show-padnum" class="theme-control sq-2" class:toggled={app.pcb.showPadNumbers} type="button" aria-pressed={app.pcb.showPadNumbers} onclick={() => { app.pcb.showPadNumbers = !app.pcb.showPadNumbers; }}>{app.pcb.showPadNumbers ? "On" : "Off"}</button><div class="bar-fill"></div></div>
  {:else if tab === "nets"}
    <ul class="list" aria-label="Nets">
      {#each rows as net (net)}
        <li><button class="list-row" class:active={app.pcb.highlightNet === net} type="button" onclick={() => { app.pcb.highlightNet = app.pcb.highlightNet === net ? null : net; }}>
          <span class="grow">{net}</span>
          {#if unrouted.get(net)}<span class="code todo" title="Connections still to route">{unrouted.get(net)} open</span>{:else}<span class="code done">routed</span>{/if}
          <span class="code">{calc.netCounts.get(net) ?? 0}</span>
        </button></li>
      {/each}
      {#if !rows.length}<li class="list-row muted">No nets yet. Press Update PCB in the toolbar to bring in the schematic.</li>{/if}
    </ul>
  {:else}
    <ul class="list" aria-label="Parts">
      {#each parts as part (part.uid)}
        <li><button class="list-row" class:active={app.selection.includes(part.uid)} type="button" onclick={() => onfocus(part.uid)}>
          <span class="code">{part.side === "bottom" ? "B" : "T"}</span><span class="grow">{part.ref}</span><span class="code">{part.value || part.fp}</span>
        </button></li>
      {/each}
      {#if !parts.length}<li class="list-row muted">No parts on the board. Press Update PCB.</li>{/if}
    </ul>
  {/if}
</div>

<style>
  .layer-row { display: flex; height: var(--list-row); align-items: stretch; }
  .layer-row .eye { width: var(--list-row); height: var(--list-row); min-width: var(--list-row); border: var(--zero); background: transparent; }
  .layer-row .list-row { flex: 1; min-width: var(--zero); border: var(--zero); background: transparent; font: inherit; color: inherit; text-align: left; }
  .layer-row .list-row:disabled { opacity: 1; cursor: default; }
  .layer-row.active { background: var(--selection); }
  .list-row { width: var(--full); border: var(--zero); background: transparent; text-align: left; font: inherit; color: inherit; }
  .todo { color: var(--overlay-warn); }
  .done { color: var(--accent); }
</style>
