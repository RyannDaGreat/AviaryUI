<!--
  Dock: the bottom pane. Its bar switches between channel rack, piano roll and mixer, and holds the pattern picker
  (the pattern the rack and piano roll edit, and the one the playlist paints).
-->
<script>
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import NameDialog from "./NameDialog.svelte";
  import ChannelRack from "./ChannelRack.svelte";
  import PianoRoll from "./PianoRoll.svelte";
  import Mixer from "./Mixer.svelte";
  import {app, edit, selectedPattern} from "../state/app.svelte.js";
  import {createPattern, PALETTE, uid} from "../model/project.js";
  import {barTicks} from "../model/time.js";

  const TABS = [{id: "rack", label: "Channel rack", icon: "mdi:view-grid-outline", key: "Shift+1"}, {id: "piano", label: "Piano roll", icon: "mdi:piano", key: "Shift+2"},
    {id: "mixer", label: "Mixer", icon: "mdi:tune-vertical-variant", key: "Shift+3"}];
  const LENGTH_BARS = [1, 2, 3, 4, 6, 8, 12, 16];  // menu choices; the piano roll lengthens a pattern freely when notes are drawn past its end

  let renameDialog;

  const pattern = $derived(selectedPattern());
  const bar = $derived(barTicks(app.project.timeSig));
  const lengthItems = $derived.by(() => {
    const items = LENGTH_BARS.map(count => ({value: count * bar, label: `${count} bar${count > 1 ? "s" : ""}`}));
    if (pattern && !items.some(item => item.value === pattern.length)) items.push({value: pattern.length, label: `${Math.round(pattern.length / bar * 100) / 100} bars`});
    return items;
  });

  /** Command. Add an empty pattern after the current one and select it. */
  function addPattern() {
    edit(project => {
      const next = createPattern(`Pattern ${project.patterns.length + 1}`, bar, {color: PALETTE[project.patterns.length % PALETTE.length]});
      project.patterns.splice(project.patterns.findIndex(each => each.id === app.patternId) + 1, 0, next);
      app.patternId = next.id;
    });
  }

  /** Command. Copy the current pattern (notes too) and select the copy. */
  function clonePattern() {
    edit(project => {
      const source = project.patterns.find(each => each.id === app.patternId);
      const copy = {...$state.snapshot(source), id: uid(), name: `${source.name} copy`};
      for (const notes of Object.values(copy.notes)) for (const note of notes) note.id = uid();
      project.patterns.splice(project.patterns.indexOf(source) + 1, 0, copy);
      app.patternId = copy.id;
    });
  }

  /** Command. Delete the current pattern and its playlist clips (keeps at least one pattern to edit). */
  function deletePattern() {
    edit(project => {
      const id = app.patternId;
      project.patterns = project.patterns.filter(each => each.id !== id);
      project.clips = project.clips.filter(clip => !(clip.type === "pattern" && clip.ref === id));
      if (!project.patterns.length) project.patterns.push(createPattern("Pattern 1", bar));
      app.patternId = project.patterns[0].id;
    });
  }
</script>

<div class="theme-toolbar" aria-label="Dock bar">
  {#each TABS as tab}
    <button class="theme-control theme-tab sq-4" class:active={app.dock === tab.id} type="button" aria-pressed={app.dock === tab.id} title={tab.key} onclick={() => { app.dock = tab.id; }}>
      <iconify-icon icon={tab.icon}></iconify-icon>{tab.label}
    </button>
  {/each}
  <div class="bar-fill"></div>
  <span class="bar-label joined-control sq-2">Pattern</span>
  <div class="bar-slot sq-6"><SearchableDropdown label="Pattern" items={app.project.patterns.map(each => ({value: each.id, label: each.name}))} value={app.patternId} searchPlaceholder="Find pattern" onchange={value => { app.patternId = value; }} /></div>
  <div class="bar-slot sq-3"><Dropdown items={lengthItems} value={pattern?.length} ariaLabel="Pattern length" onchange={value => edit(() => { pattern.length = value; })} /></div>
  <button class="icon-button theme-control" type="button" aria-label="New pattern" onclick={addPattern}><iconify-icon icon="mdi:plus"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Clone pattern" onclick={clonePattern}><iconify-icon icon="mdi:content-copy"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Rename pattern" onclick={() => renameDialog.open(pattern, ({name, color}) => edit(() => { pattern.name = name; pattern.color = color; }))}><iconify-icon icon="mdi:rename-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Delete pattern" onclick={deletePattern}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
</div>
<div class="view">
  {#if app.dock === "rack"}<ChannelRack />{:else if app.dock === "piano"}<PianoRoll />{:else}<Mixer />{/if}
</div>

<NameDialog bind:this={renameDialog} title="Rename pattern" />

<style>
  .view { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); display: flex; flex-direction: column; }  /* shares the dock bar's bottom line */
</style>
