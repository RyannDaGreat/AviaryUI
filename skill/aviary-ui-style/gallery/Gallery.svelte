<!--
  Gallery: every kit control and menu, to audit a project's copy of the kit with checks/ (and to see the style at a glance).
  Copy next to the project's library and mount it on a dev-only route. Imports assume the library is at ../aviary/.
  Query params: ?theme=dark|light, ?family=nocturne|whiteboard|graphite|tide|sandstone|loam, ?dialog=1 opens the dialog,
  ?palette=1 opens the command palette.
-->
<script>
  import {onMount} from "svelte";
  import CommandPalette from "../aviary/svelte/CommandPalette.svelte";
  import ShortcutBar from "../aviary/svelte/ShortcutBar.svelte";
  import {createRegistry} from "../aviary/javascript/commands.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import TabStrip from "../aviary/svelte/TabStrip.svelte";
  import Ask from "../aviary/svelte/Ask.svelte";
  import {squares} from "../aviary/bar/squares.js";

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"];
  const NAMESPACES = ["aisi", "content", "dse", "growth", "media", "personalization", "studio", "__system"].map(value => ({value, label: value}));
  const SIZES = [{value: "s", label: "Size S"}, {value: "m", label: "Size M"}, {value: "l", label: "Size L"}];
  const ROWS = Array.from({length: 6}, (_, i) => ({id: i + 1, name: `clip_${1000 + i}`, frames: (i + 1) * 240}));

  const params = new URLSearchParams(location.search);
  let mode = $state(params.get("theme") ?? "light");
  let family = $state(params.get("family") ?? FAMILIES[0]);
  let view = $state("table");
  let namespace = $state("aisi");
  let size = $state("m");
  let pageSize = $state(100);
  let tabs = $state([{id: 1, name: "query_1"}, {id: 2, name: "query_2"}, {id: 3, name: "a longer query name"}]);
  let openTab = $state(1);
  let modal;
  let paletteOpen = $state(Boolean(params.get("palette")));
  let playing = $state(false);

  // Demo commands: groups, icons, keys and aliases, a state badge, disabled rows (Undo, Redo) and a native gesture.
  const commands = createRegistry();
  commands.register(
    {id: "play", label: "Play / pause", group: "Video", icon: "mdi:play", keys: ["Space"], hint: () => playing ? "Pause" : "Play", state: () => playing, run: () => { playing = !playing; }},
    {id: "split", label: "Split clip", group: "Video", icon: "mdi:content-cut", keys: ["S"], hint: "Split", run: () => {}},
    {id: "undo", label: "Undo", group: "Edit", icon: "mdi:undo", keys: ["Mod", "Z"], enabled: () => false, run: () => {}},
    {id: "redo", label: "Redo", group: "Edit", icon: "mdi:redo", keys: ["Mod", "Shift", "Z"], aliases: [["Mod", "Y"]], enabled: () => false, run: () => {}},
    {id: "theme", label: "Toggle light / dark", group: "View", icon: "mdi:theme-light-dark", keys: ["Mod", "Shift", "L"], hint: false, state: () => mode === "dark" ? "Dark" : "Light", run: () => { mode = mode === "dark" ? "light" : "dark"; }},
    {id: "dialog", label: "Open dialog", group: "View", icon: "mdi:dock-window", run: () => modal.open()},
    {id: "cards", label: "Show cards", group: "View", icon: "mdi:view-grid-outline", when: () => view === "table", run: () => { view = "cards"; }},
    {id: "table", label: "Show table", group: "View", icon: "mdi:table", when: () => view === "cards", run: () => { view = "table"; }},
    {id: "pan", label: "Pan", keys: ["Drag"], native: true},
    {id: "zoom", label: "Zoom", keys: ["Ctrl", "Wheel"], native: true},
  );

  $effect(() => { Object.assign(document.documentElement.dataset, {theme: mode, family}); });
  $effect(() => { if (params.get("dialog")) modal.open(); });
  onMount(() => commands.listen());
</script>

<main class="gallery">
  <div class="theme-toolbar" aria-label="App bar">
    <span class="bar-label joined-control sq-4">Gallery</span>
    <button class="theme-control theme-tab sq-3" class:active={view === "table"} type="button" aria-pressed={view === "table"} onclick={() => view = "table"}>Table</button>
    <button class="theme-control theme-tab sq-3" class:active={view === "cards"} type="button" aria-pressed={view === "cards"} onclick={() => view = "cards"}>Cards</button>
    <div class="bar-fill"></div>
    <div class="bar-slot sq-4"><Dropdown items={FAMILIES.map(value => ({value, label: value}))} value={family} ariaLabel="Colour family" onchange={value => family = value} /></div>
    <button class="icon-button theme-control" type="button" aria-label={mode === "dark" ? "Light mode" : "Dark mode"} onclick={() => mode = mode === "dark" ? "light" : "dark"}><iconify-icon icon={mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="theme-control sq-3" type="button" onclick={() => modal.open()}>Dialog</button>
    <button class="icon-button theme-control" type="button" aria-label="Command palette" onclick={() => paletteOpen = true}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
  </div>
  <div class="theme-toolbar" aria-label="Query bar">
    <span class="bar-label joined-control sq-3">Namespace</span>
    <div class="bar-slot sq-6"><SearchableDropdown label="Namespace" items={NAMESPACES} value={namespace} searchPlaceholder="Find namespace" onchange={value => namespace = value} /></div>
    <label class="joined-control bar-input sq-4"><input type="number" min="1" aria-label="Rows per page" bind:value={pageSize} /><span>/ page</span></label>
    <span class="joined-control bar-readout" use:squares={{min: 3}} role="status">97 ms · lance</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Format"><iconify-icon icon="mdi:format-align-left"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Disabled action" disabled><iconify-icon icon="mdi:restore"></iconify-icon></button>
    <div class="bar-slot sq-3"><Dropdown items={SIZES} value={size} ariaLabel="Card size" onchange={value => size = value} /></div>
    <button class="theme-control bar-primary sq-3" type="button"><iconify-icon icon="mdi:play"></iconify-icon>Run</button>
  </div>
  <div class="theme-toolbar" aria-label="Search bar">
    <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input placeholder="Find table" aria-label="Find table" /></label>
  </div>
  <div class="theme-toolbar" aria-label="Tab bar"><TabStrip {tabs} open={openTab} label="Query tabs" onselect={id => openTab = id} onrename={(id, name) => tabs = tabs.map(tab => tab.id === id ? {...tab, name} : tab)}
    onclose={id => tabs = tabs.filter(tab => tab.id !== id)} onadd={() => tabs = [...tabs, {id: Date.now(), name: `query_${tabs.length + 1}`}]} onorder={ids => tabs = ids.map(id => tabs.find(tab => tab.id === id))} /></div>
  <div class="panes">
    <SplitPane orientation="horizontal" splits={[0.3]}>
      {#snippet children(pane)}
        {#if pane === 0}
          <section class="pane" aria-label="Side pane">
            <div class="theme-toolbar"><span class="bar-label">Tables</span><span class="bar-text">prodlance</span><div class="bar-fill"></div><button class="icon-button theme-control" type="button" aria-label="Collapse"><iconify-icon icon="mdi:chevron-left"></iconify-icon></button></div>
            <div class="theme-toolbar"><div class="bar-slot bar-fill"><SearchableDropdown label="Side namespace" items={NAMESPACES} value={namespace} onchange={value => namespace = value} /></div></div>
          </section>
        {:else}
          <section class="pane inset" aria-label="Main pane">
            <div class="theme-toolbar framed attached" aria-label="Table bar">
              <button class="theme-control sq-3" type="button">Select all</button>
              <button class="theme-control sq-3" type="button">Clear</button>
              <div class="bar-fill"></div>
              <button class="theme-control sq-4" type="button">Open in SQL</button>
            </div>
            <table class="grid-table"><thead><tr><th>ID</th><th>Name</th><th>Frames</th></tr></thead>
              <tbody>{#each ROWS as row}<tr><td>{row.id}</td><td>{row.name}</td><td>{row.frames.toLocaleString()}</td></tr>{/each}</tbody></table>
          </section>
        {/if}
      {/snippet}
    </SplitPane>
  </div>
  <ShortcutBar {commands} />
</main>
<CommandPalette {commands} bind:open={paletteOpen} />

<Modal bind:this={modal} title="Gallery dialog" class="fit">
  <div class="theme-toolbar framed" aria-label="Dialog bar"><span class="bar-label joined-control sq-3">Target</span><div class="bar-slot sq-5"><Dropdown items={NAMESPACES} value={namespace} ariaLabel="Target namespace" onchange={value => namespace = value} /></div></div>
  {#snippet actions()}<button class="theme-control" type="button" use:squares={{min: 2}}>Apply</button><button class="theme-control primary" type="button" use:squares={{min: 2}}>Save</button>{/snippet}
</Modal>
<Ask />

<style>
  .gallery { position: fixed; inset: var(--zero); display: flex; flex-direction: column; }  /* fills the window whatever element it is mounted in */
  .panes { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }  /* shares the last bar's bottom line */
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); overflow: hidden; }
  .inset { padding: var(--space-large); }
  .grid-table { border-collapse: collapse; border: var(--line-width) solid var(--line); background: var(--panel); }
  .grid-table :is(th, td) { height: var(--row-height); padding: var(--zero) var(--text-inset); border-bottom: var(--line-width) solid var(--line); text-align: left; }
  .grid-table th { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
</style>
