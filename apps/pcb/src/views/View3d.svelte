<!--
  3D view: the finished board with a realistic mask, copper, silkscreen and 3D parts. Hover anything for a plain-words explanation;
  the right pane keeps the last thing you pointed at. Drag to turn, wheel to zoom, right drag to move.
-->
<script>
  import {onMount} from "svelte";
  import Workspace from "../components/Workspace.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import Board3D from "../view3d/Board3D.svelte";
  import {MASK_COLORS} from "../view3d/boardTexture.js";
  import {app, fillsNow, notify} from "../state/store.svelte.js";
  import {calc} from "../state/derived.svelte.js";
  import {commands} from "../state/commands.js";
  import {saveFile} from "../lib/files.js";
  import {naturalCompare} from "../core/model.js";
  import {fileStem} from "../state/actions.js";

  const PART_FLY_DISTANCE_MM = 40;  // camera distance when flying to a part
  const TOOLTIP_OFFSET_PX = 14;  // gap between the pointer and its tooltip
  const VIEWS = [["iso", "Angled", "mdi:cube-outline"], ["top", "Top", "mdi:arrow-collapse-down"], ["bottom", "Bottom", "mdi:arrow-collapse-up"]];

  let host = $state(null), board3d = $state(null);
  let info = $state(null), tip = $state(null);
  let options = $state({maskColor: "green", finish: "hasl", silkColor: "white", showParts: true, exploded: false, xray: false, view: "iso", autoRotate: false});
  let tab = $state("parts");

  const board = $derived($state.snapshot(app.project.board));
  const custom = $derived($state.snapshot(app.project.library.footprints));
  const fills = $derived(fillsNow());
  const parts = $derived([...board.footprints].sort((a, b) => naturalCompare(a.ref, b.ref)));
  const nets = $derived([...calc.netCounts].sort((a, b) => naturalCompare(a[0], b[0])));

  /** Command. Change one viewer option. */
  const set = (key, value) => { options = {...options, [key]: value}; };

  /** Command. Remember what was hovered and where, for the tooltip. */
  function hovered(item, at) {
    info = item ?? info;
    if (!item || !at || !host) { tip = null; return; }
    const rect = host.getBoundingClientRect();
    tip = {x: at.x - rect.left + TOOLTIP_OFFSET_PX, y: at.y - rect.top + TOOLTIP_OFFSET_PX, item, flipX: at.x - rect.left > rect.width / 2, flipY: at.y - rect.top > rect.height / 2};
  }

  /** Command. Fly the camera to a part. */
  function flyTo(fpi) {
    app.selection = [fpi.uid];
    board3d?.getViewer()?.focusPoint(fpi.x, fpi.y, PART_FLY_DISTANCE_MM);
  }

  /** Command. Save the current picture as a PNG. */
  async function picture() {
    const url = board3d.screenshot();
    const blob = await (await fetch(url)).blob();
    const saved = await saveFile(`${fileStem(app.project.name)}-3d.png`, blob, "image/png");
    if (saved) notify(`Saved ${saved}`);
  }

  onMount(() => commands.register(
    {id: "3d.reset", label: "Reset 3D view", group: "3D", icon: "mdi:crosshairs-gps", keys: ["Home"], when: ctx => ctx.view === "3d", run: () => board3d?.resetView()},
    {id: "3d.explode", label: "Exploded layers", group: "3D", icon: "mdi:layers-triple-outline", keys: ["E"], when: ctx => ctx.view === "3d", state: () => options.exploded, run: () => set("exploded", !options.exploded)},
    {id: "3d.xray", label: "X-ray", group: "3D", icon: "mdi:eye-outline", keys: ["X"], when: ctx => ctx.view === "3d", state: () => options.xray, run: () => set("xray", !options.xray)},
    {id: "3d.parts", label: "Show 3D parts", group: "3D", icon: "mdi:chip", keys: ["P"], when: ctx => ctx.view === "3d", state: () => options.showParts, run: () => set("showParts", !options.showParts)},
    {id: "3d.spin", label: "Turntable", group: "3D", icon: "mdi:rotate-360", keys: ["A"], when: ctx => ctx.view === "3d", state: () => options.autoRotate, run: () => set("autoRotate", !options.autoRotate)},
  ));
</script>

{#snippet tools()}
  {#each VIEWS as [id, label, icon] (id)}
    <button class="icon-button theme-control" class:toggled={options.view === id} type="button" aria-label={`${label} view`} aria-pressed={options.view === id} onclick={() => { set("view", id); board3d?.resetView(); }}><iconify-icon icon={icon}></iconify-icon></button>
  {/each}
  <button class="icon-button theme-control" type="button" aria-label="Reset view (Home)" onclick={() => board3d?.resetView()}><iconify-icon icon="mdi:crosshairs-gps"></iconify-icon></button>
  <div class="bar-slot sq-3"><Dropdown items={Object.keys(MASK_COLORS).map(value => ({value, label: `Mask ${value}`}))} value={options.maskColor} ariaLabel="Solder mask colour" onchange={v => set("maskColor", v)} /></div>
  <div class="bar-slot sq-3"><Dropdown items={[{value: "hasl", label: "HASL tin"}, {value: "enig", label: "ENIG gold"}]} value={options.finish} ariaLabel="Surface finish" onchange={v => set("finish", v)} /></div>
  <div class="bar-slot sq-3"><Dropdown items={[{value: "white", label: "White ink"}, {value: "black", label: "Black ink"}]} value={options.silkColor} ariaLabel="Silkscreen colour" onchange={v => set("silkColor", v)} /></div>
  <button class="theme-control sq-3" class:toggled={options.showParts} type="button" aria-pressed={options.showParts} onclick={() => set("showParts", !options.showParts)}>Parts</button>
  <button class="theme-control sq-3" class:toggled={options.exploded} type="button" aria-pressed={options.exploded} onclick={() => set("exploded", !options.exploded)}>Layers</button>
  <button class="theme-control sq-3" class:toggled={options.xray} type="button" aria-pressed={options.xray} onclick={() => set("xray", !options.xray)}>X-ray</button>
  <button class="icon-button theme-control" class:toggled={options.autoRotate} type="button" aria-label="Turntable (A)" aria-pressed={options.autoRotate} onclick={() => set("autoRotate", !options.autoRotate)}><iconify-icon icon="mdi:rotate-360"></iconify-icon></button>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" class:toggled={app.panels.left} type="button" aria-label="Parts and nets list (Alt+1)" aria-pressed={app.panels.left} onclick={() => { app.panels.left = !app.panels.left; }}><iconify-icon icon="mdi:dock-left"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={app.panels.right} type="button" aria-label="Explanations (Alt+2)" aria-pressed={app.panels.right} onclick={() => { app.panels.right = !app.panels.right; }}><iconify-icon icon="mdi:dock-right"></iconify-icon></button>
  <button class="theme-control sq-4" type="button" onclick={picture}><iconify-icon icon="mdi:camera-outline"></iconify-icon>Picture</button>
{/snippet}

{#snippet left()}
  <div class="theme-toolbar" aria-label="3D lists">
    {#each [["parts", "Parts"], ["nets", "Nets"]] as [id, label] (id)}
      <button class="theme-control theme-tab" class:active={tab === id} type="button" aria-pressed={tab === id} use:squares={{min: 2}} onclick={() => { tab = id; }}>{label}</button>
    {/each}
    <div class="bar-fill"></div>
  </div>
  <div class="scroll">
    <ul class="list">
      {#if tab === "parts"}
        {#each parts as part (part.uid)}<li><button class="list-row full" class:active={app.selection.includes(part.uid)} type="button" onclick={() => flyTo(part)}><span class="grow">{part.ref}</span><span class="code">{part.value || part.fp}</span></button></li>{/each}
      {:else}
        {#each nets as [name, count] (name)}<li><button class="list-row full" class:active={app.pcb.highlightNet === name} type="button" onclick={() => { app.pcb.highlightNet = app.pcb.highlightNet === name ? null : name; }}><span class="grow">{name}</span><span class="code">{count} pads</span></button></li>{/each}
      {/if}
    </ul>
  </div>
{/snippet}

{#snippet center()}
  <div class="host3d" bind:this={host}>
    <Board3D bind:this={board3d} {board} {custom} {fills} pads={calc.pads} {options} highlightNet={app.pcb.highlightNet} onhover={hovered} />
    {#if tip}
      <div class="tooltip-3d" style:left={tip.flipX ? undefined : `${tip.x}px`} style:right={tip.flipX ? `calc(${host.clientWidth}px - ${tip.x - 2 * TOOLTIP_OFFSET_PX}px)` : undefined} style:top={tip.flipY ? undefined : `${tip.y}px`} style:bottom={tip.flipY ? `calc(${host.clientHeight}px - ${tip.y - 2 * TOOLTIP_OFFSET_PX}px)` : undefined}><b>{tip.item.title}</b>{tip.item.text}</div>
    {/if}
  </div>
{/snippet}

{#snippet inspector()}
  {#if info}
    <div class="card"><h4>{info.title}</h4><p>{info.text}</p></div>
  {:else}
    <div class="card"><h4>What you are looking at</h4><p>This is your board as the factory would make it. Point at a part, a pad, a trace, the green coating or the silkscreen text and it says what it is. Turn the board by dragging; use Layers to pull the stack apart.</p></div>
  {/if}
  <div class="card"><h4>Layers, top to bottom</h4><p>Silkscreen ink, solder mask, top copper, the fibreglass core, then bottom copper, mask and ink. A 4 layer board has two more copper layers inside the core.</p></div>
  {#if app.pcb.highlightNet}<div class="card"><h4>Net {app.pcb.highlightNet}</h4><p>Every pad, trace and pour on this net is lit. Click it again in the Nets list to turn it off.</p></div>{/if}
{/snippet}

<Workspace {tools} {left} {center} {inspector} checks="pcb" leftLabel="Parts and nets" />

<style>
  .host3d { position: absolute; inset: var(--zero); }
  .list-row.full { width: var(--full); border: var(--zero); background: transparent; text-align: left; font: inherit; color: inherit; }
</style>
