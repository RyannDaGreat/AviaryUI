<!--
  NewScoreDialog: pick a layout (instruments), then title, composer, time signature, key, tempo and length, and create.
-->
<script>
  import {onMount} from 'svelte';
  import Modal from './aviary/svelte/Modal.svelte';
  import SearchableDropdown from './aviary/svelte/SearchableDropdown.svelte';
  import {squares} from './aviary/bar/squares.js';
  import {store} from './store.svelte.js';
  import {attempt} from './actions.js';
  import {dialogs} from './ui.js';
  import {newScore} from './model/score.js';
  import {keyName} from './model/pitch.js';
  import {LAYOUTS, PART_TEMPLATES} from './model/templates.js';
  import {view} from './view.js';

  const TIMES = [[4, 4], [3, 4], [2, 4], [6, 8], [2, 2], [5, 4], [3, 8], [9, 8], [12, 8]];
  const times = TIMES.map(([num, den]) => ({value: `${num}/${den}`, label: `${num}/${den}`}));
  const keys = [...Array.from({length: 15}, (_, i) => ({fifths: i - 7, minor: false})), ...Array.from({length: 15}, (_, i) => ({fifths: i - 7, minor: true}))]
    .map(key => ({value: `${key.fifths}${key.minor ? 'm' : ''}`, label: keyName(key.fifths, key.minor), ...key}));
  const DEFAULT_BPM = 100;
  const DEFAULT_BARS = 16;
  const MIN_BARS = 1;  // a score with no bar has nothing to engrave

  let modal = $state();
  let layout = $state('piano');
  let title = $state('');
  let composer = $state('');
  let time = $state('4/4');
  let key = $state('0');
  let bpm = $state(DEFAULT_BPM);
  let bars = $state(DEFAULT_BARS);

  /** Command. Build the score from the dialog and load it. */
  function create() {
    attempt('New score', () => {
      const chosen = LAYOUTS.find(item => item.id === layout);
      const [num, den] = time.split('/').map(Number);
      const picked = keys.find(item => item.value === key);
      const parts = chosen.parts.map((id, i) => {
        const template = PART_TEMPLATES.find(item => item.id === id);
        return {name: i === 0 && chosen.renameFirst ? chosen.renameFirst : template.name, abbr: template.abbr, instrument: template.instrument, clefs: template.clefs};
      });
      const score = newScore({title: title.trim() || 'Untitled score', composer: composer.trim(), parts, time: {num, den}, fifths: picked.fifths, minor: picked.minor, bpm: Number(bpm) || DEFAULT_BPM, measureCount: Math.max(MIN_BARS, Math.floor(Number(bars)) || MIN_BARS)});
      store.load(score, score.meta.title, true);
      view.fit();
      store.say(`New score: ${score.meta.title}`);
      modal.close();
    });
  }
  onMount(() => { dialogs.newScore = () => modal.open(); });
</script>

<Modal bind:this={modal} title="New score" class="fit">
  <div class="layouts" role="group" aria-label="Layout">
    {#each [LAYOUTS.slice(0, 3), LAYOUTS.slice(3)] as row}
      <div class="theme-toolbar framed">
        {#each row as item (item.id)}
          <button type="button" class="theme-control sq-4 layout" class:active={layout === item.id} aria-pressed={layout === item.id} onclick={() => { layout = item.id; }}><iconify-icon icon={item.icon}></iconify-icon>{item.label}</button>
        {/each}
      </div>
    {/each}
  </div>
  <div class="theme-toolbar framed"><label class="joined-control bar-input bar-fill"><span class="label">Title</span><input type="text" aria-label="Title" bind:value={title} /></label></div>
  <div class="theme-toolbar framed"><label class="joined-control bar-input bar-fill"><span class="label">Composer</span><input type="text" aria-label="Composer" bind:value={composer} /></label></div>
  <div class="theme-toolbar framed">
    <span class="bar-label joined-control sq-3">Time</span>
    <div class="bar-slot sq-3"><SearchableDropdown label="Time signature" items={times} value={time} searchPlaceholder="Find" onchange={value => { time = value; }} /></div>
    <span class="bar-label joined-control sq-3">Key</span>
    <div class="bar-slot bar-fill"><SearchableDropdown label="Key" items={keys} value={key} searchPlaceholder="Find key" onchange={value => { key = value; }} /></div>
  </div>
  <div class="theme-toolbar framed">
    <label class="joined-control bar-input bar-fill"><span class="label">Tempo</span><input type="number" aria-label="Tempo in quarter notes per minute" min="1" bind:value={bpm} /></label>
    <label class="joined-control bar-input bar-fill"><span class="label">Bars</span><input type="number" aria-label="Number of bars" min="1" bind:value={bars} /></label>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={create}>Create</button>{/snippet}
</Modal>

<style>
  .layouts { display: flex; flex-direction: column; }
  .layout { justify-content: center; }
  .label { flex: none; }
  .bar-input input { text-align: left; font-family: var(--font-interface); }
  :global(.modal .theme-toolbar.framed + .theme-toolbar.framed) { margin-top: calc(-1 * var(--line-width)); }
</style>
