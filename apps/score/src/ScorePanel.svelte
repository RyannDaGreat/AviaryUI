<!--
  ScorePanel: the score's own details (title, composer ...) and how it is engraved (paper, music font, size). Text edits
  are one undo step each, applied when the field loses focus or Enter is pressed.
-->
<script>
  import {store} from './store.svelte.js';
  import {attempt} from './actions.js';
  import {FONTS, PAPER} from './render/engraver.js';
  import Dropdown from './aviary/svelte/Dropdown.svelte';
  import Slider from './Slider.svelte';

  const FIELDS = [['title', 'Title'], ['subtitle', 'Subtitle'], ['composer', 'Composer'], ['lyricist', 'Words'], ['copyright', 'Rights']];
  const papers = Object.entries(PAPER).map(([value, {label}]) => ({value, label}));
  const fonts = FONTS.map(value => ({value, label: value}));
  const SCALE_MIN = 10;  // the slider's range; a typed size may go to the engraver's own hard limits
  const SCALE_MAX = 200;
  const ENGRAVER_SCALE_MIN = 1, ENGRAVER_SCALE_MAX = 1000;  // Verovio's scale option accepts 1 to 1000 percent

  /** Command. Write a meta field when it changed. */
  function commitField(key, value) {
    if (store.score.meta[key] === value) return;
    attempt('Edit details', () => store.commit('Edit details', draft => { draft.meta[key] = value; }));
    if (key === 'title') store.fileName = value || store.fileName;
  }
</script>

<div class="settings">
  {#each FIELDS as [key, label] (key)}
    <div class="theme-toolbar">
      <label class="joined-control bar-input bar-fill"><span class="field-label">{label}</span>
        <input type="text" aria-label={label} value={store.score.meta[key] ?? ''} onchange={event => commitField(key, event.currentTarget.value)} onkeydown={event => event.key === 'Enter' && event.currentTarget.blur()} /></label>
    </div>
  {/each}
  <div class="theme-toolbar">
    <span class="bar-label joined-control sq-3">Paper</span>
    <div class="bar-slot sq-4"><Dropdown items={papers} value={store.paper} ariaLabel="Paper size" onchange={value => { store.paper = value; }} /></div>
  </div>
  <div class="theme-toolbar">
    <span class="bar-label joined-control sq-3">Font</span>
    <div class="bar-slot sq-4"><Dropdown items={fonts} value={store.font} ariaLabel="Music font" onchange={value => { store.font = value; }} /></div>
  </div>
  <div class="theme-toolbar">
    <Slider class="bar-fill" label="Staff size" value={store.scale} min={SCALE_MIN} max={SCALE_MAX} step={1} typed lowest={ENGRAVER_SCALE_MIN} highest={ENGRAVER_SCALE_MAX} format={value => `${Math.round(value)}%`} onchange={value => { store.scale = value; }} />
  </div>
</div>

<style>
  .settings { overflow-y: auto; flex: 1; min-height: var(--zero); }
  .field-label { flex: none; width: calc(2 * var(--toolbar-step)); text-align: left; }
  .settings :global(.bar-input input) { text-align: left; font-family: var(--font-interface); }
</style>
