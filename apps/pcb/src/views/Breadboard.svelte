<!--
  Breadboard view: a 3D solderless breadboard for beginners. Pick a part in the tray, click a hole to plug it in, use the wire tool for jumpers.
  Whatever is joined underneath the board becomes the circuit: "Build schematic from breadboard" draws it, "Lay out from schematic" does the reverse.
-->
<script>
  import {onMount} from "svelte";
  import Workspace from "../components/Workspace.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import Breadboard3D from "../breadboard/Breadboard3D.svelte";
  import BbTray from "../breadboard/BbTray.svelte";
  import BbInspector from "../breadboard/BbInspector.svelte";
  import {bbui, setTool, armPart} from "../breadboard/bbUi.svelte.js";
  import {placePart, movePart, addWire, deleteSelected, turnSelected, selectedHere} from "../breadboard/bbActions.js";
  import {makeSchematicFromBreadboard, layoutBreadboard} from "../breadboard/bridge.js";
  import {analyzeBreadboard, breadboardStatus, WIRE_COLOURS, allowedRotations} from "../breadboard/bbModel.js";
  import {turnsAfter} from "../breadboard/bbEdit.js";
  import {symbolById} from "../core/symbols.js";
  import {app, notify} from "../state/store.svelte.js";
  import {commands} from "../state/commands.js";

  const WIRE_ITEMS = WIRE_COLOURS.map(value => ({value, label: value}));

  let stage = $state(null);

  const breadboard = $derived($state.snapshot(app.project.breadboard));
  const schematic = $derived($state.snapshot(app.project.schematic));
  const analysis = $derived(analyzeBreadboard(breadboard));
  const status = $derived(breadboardStatus({schematic, breadboard}));
  const selected = $derived(selectedHere());
  const pinned = $derived(analysis.nets.find(n => n.name === bbui.pinnedNet)?.strips ?? []);
  const empty = $derived(!breadboard.parts.length && !breadboard.wires.length);
  const chip = $derived(status.empty ? "Nothing to compare yet" : status.inSync ? "In sync with the schematic" : `${status.notes.length} difference${status.notes.length === 1 ? "" : "s"}`);
  const hint = $derived(bbui.tool === "place" ? `Placing ${symbolById(bbui.armed.symbol).name}: click a hole.` : bbui.tool === "wire" ? "Click a hole, then a second hole." : "Click a part to inspect it. Drag to move.");

  /** Command. Run an async action; its error is shown in the status line and also re-thrown to the console (like App.svelte's guarded). */
  async function guarded(work) {
    try { notify(await work()); } catch (error) { notify(error.message); throw error; }
  }

  /** Command. Turn the part in hand (place tool) or the selected part. */
  function rotate() {
    if (bbui.tool === "place" && bbui.armed) {
      const next = turnsAfter(allowedRotations(bbui.armed.symbol), bbui.armed.rot)[0];
      if (next === undefined) return notify("This part has only one way to sit on the board.");
      bbui.armed = {...bbui.armed, rot: next};
      return undefined;
    }
    return turnSelected();
  }

  /** Command. Escape: put the part down or drop the wire, else clear the selection. */
  function escape() {
    if (bbui.tool !== "select") { stage?.cancelWire(); setTool("select"); return; }
    app.selection = [];
  }

  /** Command. Select what the 3D view clicked (a uid) or clear the selection. */
  const select = uid => { app.selection = uid ? [uid] : []; };

  onMount(() => {
    const inView = context => context.view === "breadboard";
    const tool = (id, label, key, icon, name) => ({id: `bb.${id}`, label, group: "Breadboard", icon, keys: [key], when: inView, state: () => bbui.tool === name, run: () => setTool(name)});
    const view = (id, label, key, icon, name) => ({id: `bb.${id}`, label, group: "Breadboard", icon, keys: [key], when: inView, state: () => bbui.view === name, run: () => { bbui.view = name; }});
    const unregister = commands.register(
      tool("select", "Select tool", "V", "mdi:cursor-default-outline", "select"),
      tool("wire", "Jumper wire tool", "J", "mdi:cable-data", "wire"),
      {id: "bb.rotate", label: "Turn part", group: "Breadboard", icon: "mdi:rotate-left", keys: ["R"], when: inView, run: rotate},
      {id: "bb.delete", label: "Delete from breadboard", group: "Breadboard", icon: "mdi:delete-outline", keys: ["Delete"], aliases: [["Backspace"]], when: inView, enabled: ctx => ctx.selection > 0, run: deleteSelected},
      {id: "bb.escape", label: "Cancel", group: "Breadboard", keys: ["Escape"], when: inView, palette: false, run: escape},
      view("top", "Top view", "T", "mdi:view-dashboard-outline", "top"),
      view("angled", "Angled view", "A", "mdi:cube-outline", "angled"),
      {id: "bb.build", label: "Build schematic from breadboard", group: "Breadboard", icon: "mdi:arrow-right-bold", keys: ["Alt", "B"], when: inView, run: () => guarded(makeSchematicFromBreadboard)},
      {id: "bb.layout", label: "Lay out breadboard from schematic", group: "Breadboard", icon: "mdi:arrow-left-bold", keys: ["Alt", "G"], when: inView, run: () => guarded(layoutBreadboard)},
    );
    return () => {
      unregister();
      const here = new Set([...app.project.breadboard.parts, ...app.project.breadboard.wires].map(item => item.uid));
      app.selection = app.selection.filter(uid => !here.has(uid));
    };
  });

  $effect(() => { stage?.setView(bbui.view); });
</script>

{#snippet tools()}
  <button class="icon-button theme-control" class:toggled={bbui.tool === "select"} type="button" aria-label="Select (V)" aria-pressed={bbui.tool === "select"} onclick={() => setTool("select")}><iconify-icon icon="mdi:cursor-default-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={bbui.tool === "wire"} type="button" aria-label="Jumper wire (J)" aria-pressed={bbui.tool === "wire"} onclick={() => setTool("wire")}><iconify-icon icon="mdi:cable-data"></iconify-icon></button>
  <div class="bar-slot sq-3" title="Colour of the next jumper wire"><Dropdown items={WIRE_ITEMS} bind:value={bbui.wireColor} ariaLabel="Wire colour" /></div>
  <button class="icon-button theme-control" type="button" aria-label="Turn (R)" onclick={rotate}><iconify-icon icon="mdi:rotate-left"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete (Del)" disabled={!selected.length} onclick={deleteSelected}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={bbui.view === "top"} type="button" aria-label="Top view (T)" aria-pressed={bbui.view === "top"} onclick={() => { bbui.view = "top"; }}><iconify-icon icon="mdi:view-dashboard-outline"></iconify-icon></button>
  <button class="icon-button theme-control" class:toggled={bbui.view === "angled"} type="button" aria-label="Angled view (A)" aria-pressed={bbui.view === "angled"} onclick={() => { bbui.view = "angled"; }}><iconify-icon icon="mdi:cube-outline"></iconify-icon></button>
  <span class="joined-control bar-readout hint" title={hint} role="status">{hint}</span>
  <div class="bar-fill"></div>
  <span class="joined-control bar-readout" class:warn={!status.inSync} role="status" use:squares={{min: 5}}>{chip}</span>
  <button class="theme-control" type="button" use:squares={{min: 3}} title="Draw the circuit as a schematic (Alt+B)" onclick={() => guarded(makeSchematicFromBreadboard)}><iconify-icon icon="mdi:arrow-right-bold"></iconify-icon>Build schematic from breadboard</button>
  <button class="theme-control" type="button" use:squares={{min: 3}} title="Place the schematic's parts on the breadboard (Alt+G)" onclick={() => guarded(layoutBreadboard)}><iconify-icon icon="mdi:arrow-left-bold"></iconify-icon>Lay out from schematic</button>
{/snippet}

{#snippet left()}<BbTray onarm={symbol => armPart(symbol)} armed={bbui.armed?.symbol} />{/snippet}

{#snippet center()}
  <Breadboard3D bind:this={stage} {breadboard} {selected} tool={bbui.tool} armed={bbui.armed} wireColor={bbui.wireColor} {analysis} {pinned}
    onplace={(symbol, placement) => placePart(symbol, placement, bbui.armed?.value ? {value: bbui.armed.value} : {})} onmove={movePart} onwire={(a, b) => addWire(a, b, bbui.wireColor)} onselect={select} onnotice={notify} />
  {#if empty}
    <div class="empty-card" role="note">
      <h4>An empty breadboard</h4>
      <ol>
        <li>Pick a part in the tray on the left, then click a hole.</li>
        <li>Use the wire tool to join two holes with a jumper wire.</li>
        <li>Then build the schematic from what you wired.</li>
      </ol>
      {#if schematic.parts.length}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => guarded(layoutBreadboard)}><iconify-icon icon="mdi:arrow-left-bold"></iconify-icon>Lay out from schematic</button>{/if}
    </div>
  {/if}
{/snippet}

{#snippet inspector()}<BbInspector {breadboard} {analysis} {status} {selected} />{/snippet}

<Workspace {tools} {left} {center} {inspector} checks="sch" leftLabel="Parts" />

<style>
  .hint { flex: none; width: calc(8 * var(--toolbar-step) + var(--line-width)); justify-content: flex-start; }
  .warn { color: var(--color-error); }
  .empty-card { position: absolute; left: var(--space-medium); top: var(--space-medium); max-width: calc(12 * var(--toolbar-height)); padding: var(--space-medium) var(--text-inset); background: var(--panel); border: var(--line-width) solid var(--line); display: flex; flex-direction: column; gap: var(--space-medium); }
  .empty-card h4 { margin: var(--zero); font-family: var(--font-label); font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); text-transform: uppercase; color: var(--muted); font-weight: normal; }
  .empty-card ol { margin: var(--zero); padding-left: var(--space-large); line-height: 1.45; font-size: var(--font-size-normal); }
</style>
