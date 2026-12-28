<script>
  /**
   * The top bar: back to the Penguin Suite hub, the app name, the menus (File to Demos), the project name, then the
   * colour family, light/dark and Help at the right.
   */
  import {session} from "../state.svelte.js";
  import {menuRow, effectMenu, generatorMenu, demoMenu, colormapMenu, command} from "../commands.js";
  import {squares} from "../aviary/bar/squares.js";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import Menu from "./Menu.svelte";
  import {savePrefs} from "../prefs.js";

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"].map(value => ({value, label: value}));

  const file = $derived(["new", "open", "save", "import", "export", "exportLabels", "importLabels", "about"].map(id => menuRow(id, {group: id === "import" || id === "exportLabels" || id === "about"})));
  const edit = $derived(["undo", "redo", "cut", "copy", "paste", "delete", "silence", "trim", "split", "duplicate", "selectAll", "selectNone", "selectToStart", "selectToEnd"]
    .map(id => menuRow(id, {group: ["undo", "cut", "silence", "selectAll"].includes(id)})));
  const view = $derived([...["zoomIn", "zoomOut", "zoomFit", "zoomSel"].map(id => menuRow(id)),
    ...["viewWave", "viewSpectrum", "viewBoth"].map((id, i) => menuRow(id, {group: i === 0})),
    ...colormapMenu().map((row, i) => ({...row, group: i === 0})),
    {...menuRow("follow"), group: true, icon: session.followPlayhead ? "mdi:check" : "mdi:target"},
    ...["toolSelect", "toolShift", "toolEnvelope"].map((id, i) => menuRow(id, {group: i === 0}))]);
  const tracks = $derived(["newTrack", "removeTracks", "label"].map(id => menuRow(id, {group: id === "label"})));

  /** Command. Renames the project from the name field. */
  function rename(event) {
    const name = event.currentTarget.value.trim();
    if (name && name !== session.project.name) session.commit({...session.project, name}, "Rename project");
    else event.currentTarget.value = session.project.name;
  }
  /** Command. Switches the colour family and remembers it. */
  function setFamily(family) { session.family = family; savePrefs({family}); }
  /** Command. Switches light and dark and remembers it. */
  function toggleMode() { session.mode = session.mode === "dark" ? "light" : "dark"; savePrefs({mode: session.mode}); }
</script>

<div class="theme-toolbar" aria-label="App bar">
  <a class="joined-control icon-button hub" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
  <span class="joined-control bar-label app" use:squares={{min: 3}}>Penguin Audio</span>
  <Menu label="File" items={file} width={2} />
  <Menu label="Edit" items={edit} width={2} />
  <Menu label="View" items={view} width={2} />
  <Menu label="Tracks" items={tracks} width={2} />
  <Menu label="Effect" items={effectMenu()} width={2} squares={8} />
  <Menu label="Generate" items={generatorMenu()} width={3} />
  <Menu label="Demos" items={demoMenu()} width={2} squares={8} />
  <input class="theme-control name bar-fill" value={session.project.name} aria-label="Project name" onchange={rename}
    onkeydown={event => { event.stopPropagation(); if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur(); }} />
  <span class="joined-control bar-readout sq-2" title={session.dirty ? "Unsaved changes" : "Saved"} role="status">{session.dirty ? "Unsaved" : "Saved"}</span>
  <div class="bar-slot sq-4"><Dropdown items={FAMILIES} value={session.family} ariaLabel="Colour family" onchange={setFamily} /></div>
  <button class="theme-control icon-button" type="button" aria-label={session.mode === "dark" ? "Light mode" : "Dark mode"} title={session.mode === "dark" ? "Light mode" : "Dark mode"} onclick={toggleMode}><iconify-icon icon={session.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
  <button class="theme-control icon-button" type="button" aria-label="Keyboard shortcuts" title="Shortcuts (?)" onclick={command("help").run}><iconify-icon icon="mdi:keyboard-outline"></iconify-icon></button>
</div>

<style>
  .hub { color: var(--accent); }
  .hub:hover { background: var(--hover); }
  .app { color: var(--text); font-family: var(--font-label); }
  .name { min-width: calc(3 * var(--toolbar-step)); padding: var(--zero) var(--text-inset); background: var(--panel); font-family: var(--font-interface); font-size: var(--font-size-normal); text-align: center; }
  .bar-readout { text-transform: uppercase; font-family: var(--font-label); letter-spacing: var(--letter-spacing); }
</style>
