<!--
  Top bar: back to the hub, the app name, the three modes, File and Demos menus, undo and redo, then (at the far end)
  settings, shortcuts, colour mode and colour family. Every control is whole squares wide.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import MenuButton from "./MenuButton.svelte";
  import {studio} from "../studio-instance.js";
  import {DEMOS} from "../app/demos.js";

  const FAMILIES = ["nocturne", "whiteboard", "graphite", "tide", "sandstone", "loam"].map(value => ({value, label: value}));
  const MODES = [{id: "build", label: "Build"}, {id: "play", label: "Play"}, {id: "replay", label: "Replay"}];
  const FILE_ITEMS = [
    {value: "new", label: "New layout"}, {value: "open", label: "Open file"}, {value: "save", label: "Save file"},
    {value: "shot", label: "Save picture"}, {value: "video", label: "Record video"},
  ];
  const FILE_ACTIONS = {
    new: () => studio.replaceAll([]),
    open: () => studio.openLayout(),
    save: () => studio.saveLayout(),
    shot: () => studio.screenshot(),
    video: () => studio.toggleVideo(),
  };
  const demoItems = DEMOS.map(d => ({value: d.id, label: d.name}));
  const dark = $derived(studio.settings.mode === "dark");
  const modeDisabled = id => id === "replay" && !studio.hasRecording;
</script>

<div class="theme-toolbar" aria-label="App bar">
  <a class="joined-control icon-button hub-link" href="../" title="Penguin Suite" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
  <span class="bar-label joined-control" use:squares={{min: 4}}>Penguin Dominoes</span>
  {#each MODES as mode}
    <button class="theme-control theme-tab sq-3" class:active={studio.mode === mode.id} type="button" aria-pressed={studio.mode === mode.id} disabled={modeDisabled(mode.id)}
      onclick={() => studio.setMode(mode.id)}>{mode.label}</button>
  {/each}
  <div class="bar-slot sq-4"><MenuButton label="File" items={FILE_ITEMS} onpick={value => FILE_ACTIONS[value]()} /></div>
  <div class="bar-slot sq-4"><MenuButton label="Demos" items={demoItems} onpick={id => studio.loadDemo(id)} /></div>
  <button class="icon-button theme-control" type="button" aria-label="Undo (Ctrl+Z)" disabled={!studio.canUndo || studio.phase !== "edit"} onclick={() => studio.undo()}><iconify-icon icon="mdi:undo"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Redo (Ctrl+Y)" disabled={!studio.canRedo || studio.phase !== "edit"} onclick={() => studio.redo()}><iconify-icon icon="mdi:redo"></iconify-icon></button>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="Commands (Ctrl+K)" onclick={() => studio.paletteOpen = true}><iconify-icon icon="mdi:magnify"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Settings" onclick={() => studio.settingsOpen = true}><iconify-icon icon="mdi:cog"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Shortcuts (?)" onclick={() => studio.helpOpen = true}><iconify-icon icon="mdi:help"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label={dark ? "Light mode" : "Dark mode"} onclick={() => studio.set("mode", dark ? "light" : "dark")}><iconify-icon icon={dark ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
  <div class="bar-slot sq-4"><Dropdown items={FAMILIES} value={studio.settings.family} ariaLabel="Colour family" onchange={value => studio.set("family", value)} /></div>
</div>

<style>
  .hub-link { color: var(--text); background: var(--panel); text-decoration: none; cursor: pointer; }
  .hub-link:hover { background: var(--hover); }
  .hub-link:focus { outline: none; }
</style>
