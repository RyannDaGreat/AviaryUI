<!--
  The expression pane: its bar (new row, templates, play all, clear) and the rows.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import ExpressionRow from "./ExpressionRow.svelte";
  import {TEMPLATES} from "../lib/doc/templates.js";

  let {rows, descs, live, sliderRanges, openSettings, anyPlaying, actions} = $props();
  let templatePick = $state(undefined);
</script>

<section class="pane" aria-label="Expressions">
  <div class="theme-toolbar" aria-label="Expression bar">
    <button class="theme-control icon-button" type="button" aria-label="New expression (N)" onclick={() => actions.add("")}><iconify-icon icon="mdi:plus"></iconify-icon></button>
    <div class="bar-slot sq-6">
      <Dropdown items={TEMPLATES.map(t => ({value: t.id, label: t.name}))} bind:value={templatePick} placeholder="Templates" ariaLabel="Add from template"
        onchange={id => { actions.add(TEMPLATES.find(t => t.id === id).text); templatePick = undefined; }} />
    </div>
    <div class="bar-fill"></div>
    <button class="theme-control icon-button" type="button" aria-label={anyPlaying ? "Pause all (Space)" : "Play all (Space)"} aria-pressed={anyPlaying} onclick={actions.playAll}><iconify-icon icon={anyPlaying ? "mdi:pause-circle-outline" : "mdi:play-circle-outline"}></iconify-icon></button>
    <button class="theme-control icon-button" type="button" aria-label="Clear all" disabled={!rows.length} onclick={actions.clear}><iconify-icon icon="mdi:delete-sweep-outline"></iconify-icon></button>
  </div>
  <div class="rows">
    {#each rows as row, index (row.id)}
      <ExpressionRow {row} {index} desc={descs[index]} live={live[row.id]} sliderRange={sliderRanges[row.id]} settingsOpen={openSettings === row.id}
        onedit={text => actions.text(row.id, text)} ontoggle={() => actions.toggle(row.id)} ondelete={() => actions.remove(row.id)}
        onsettings={(patch, rowPatch) => actions.settings(row.id, patch, rowPatch)} onslider={patch => actions.slider(row.id, patch)}
        onvalue={value => actions.value(row.id, value)} onplay={() => actions.play(row.id)} onaddslider={name => actions.addSlider(name, row.id)}
        onenter={() => actions.add("", row.id)} onremoveempty={() => actions.removeEmpty(row.id)} onfocusrow={() => actions.focus(row.id)}
        onopensettings={() => actions.openSettings(row.id)} />
    {/each}
    <button class="add-row" type="button" onclick={() => actions.add("")} aria-label="Add expression"><span class="hint">Type an expression, or pick a template or demo</span></button>
  </div>
</section>

<style>
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); overflow: hidden; }
  .rows { flex: 1; min-height: var(--zero); overflow-y: auto; overflow-x: hidden; display: flex; flex-direction: column; margin-top: calc(-1 * var(--line-width)); padding-top: var(--line-width); }  /* starts on the bar's bottom line; the padding gives the first row's negative top margin room, so its hover outline keeps its top edge */
  .add-row { flex: 1; min-height: calc(2 * var(--toolbar-height)); border: var(--zero); background: transparent; display: flex; align-items: flex-start; padding: var(--space-medium) var(--space-medium) var(--space-medium) calc(var(--list-gutter) * 2 - var(--line-width)); cursor: text; text-align: left; }  /* the empty space below the rows is where a new row goes: a click there adds one */
  .hint { color: var(--muted); font-size: var(--font-size-small); }
</style>
