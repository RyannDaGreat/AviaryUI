<!--
  PartsPanel: the parts of the score. "Full score" shows everything; a part's name shows just that part (part extraction:
  the drawing, the exports and the player's menu follow). The bottom bar adds an instrument; a part can be removed.
-->
<script>
  import {store} from './store.svelte.js';
  import {attempt, clearSelection} from './actions.js';
  import {addPart, removePart} from './model/edit.js';
  import {PART_TEMPLATES, resolveClefs} from './model/templates.js';
  import {exportPdf} from './files.js';
  import SearchableDropdown from './aviary/svelte/SearchableDropdown.svelte';
  import {ask} from './aviary/javascript/ask.svelte.js';

  const templates = PART_TEMPLATES.map(({id, name}) => ({value: id, label: name}));
  let chosen = $state('violin');

  /** Command. Add the chosen instrument below the last part. */
  function add() {
    const template = PART_TEMPLATES.find(item => item.id === chosen);
    attempt('Add instrument', () => store.commit('Add instrument', draft => addPart(draft, {name: template.name, abbr: template.abbr, instrument: template.instrument, clefs: resolveClefs(template.clefs)})));
  }

  /** Command. Remove a part after asking. */
  async function remove(index) {
    const answer = await ask('Remove part', `Remove ${store.score.parts[index].name} and all its notes?`, [{value: 'cancel', label: 'Keep it'}, {value: 'remove', label: 'Remove'}]);
    if (answer !== 'remove') return;
    attempt('Remove part', () => { store.commit('Remove part', draft => removePart(draft, index)); store.partView = null; clearSelection(); });
  }

  /** Command. Show one part (or null for the full score) and clear the selection that may belong to another part. */
  function show(index) { store.partView = index; clearSelection(); }
</script>

<div class="parts">
  <div class="theme-toolbar"><button type="button" class="theme-control bar-fill row" class:active={store.partView === null} aria-pressed={store.partView === null} onclick={() => show(null)}>Full score</button></div>
  {#each store.score.parts as part, i (part.id)}
    <div class="theme-toolbar">
      <button type="button" class="theme-control bar-fill row" class:active={store.partView === i} aria-pressed={store.partView === i} onclick={() => show(i)}>{part.name}</button>
      <button type="button" class="theme-control sq-2" onclick={() => { show(i); exportPdf(); }}>PDF</button>
      <button type="button" class="theme-control icon-button" aria-label="Remove {part.name}" title="Remove" disabled={store.score.parts.length < 2} onclick={() => remove(i)}><iconify-icon icon="mdi:close"></iconify-icon></button>
    </div>
  {/each}
  <div class="theme-toolbar">
    <div class="bar-slot bar-fill"><SearchableDropdown label="Instrument to add" items={templates} value={chosen} searchPlaceholder="Find instrument" onchange={value => { chosen = value; }} /></div>
    <button type="button" class="theme-control sq-3" onclick={add}><iconify-icon icon="mdi:plus"></iconify-icon>Add</button>
  </div>
</div>

<style>
  .parts { overflow-y: auto; flex: 1; min-height: var(--zero); }
  .row { justify-content: flex-start; }
</style>
