<!--
  Mixer: one strip per staff (three bars each): name with mute and solo, then instrument, volume and pan. A master volume closes
  the list. Changes are heard at once while playing and are saved with the project.
-->
<script>
  import {store} from './store.svelte.js';
  import {applyMixer} from './player.js';
  import {INSTRUMENTS} from './audio/synth.js';
  import SearchableDropdown from './aviary/svelte/SearchableDropdown.svelte';
  import Slider from './Slider.svelte';

  const instruments = INSTRUMENTS.map(({id, label}) => ({value: id, label}));
  const rows = $derived.by(() => {
    void store.mixerRevision;
    return store.score.staves.map((staff, i) => {
      const part = store.score.parts[staff.partIndex];
      const first = store.score.staves.findIndex(other => other.partIndex === staff.partIndex);
      return {i, name: part.staffCount > 1 ? `${part.name} ${i - first + 1}` : part.name, ...staff};
    });
  });

  /** Command. Change one staff and apply it to the running player. */
  function change(i, patch) {
    store.setStaff(i, patch);
    applyMixer();
  }
  const percent = value => `${Math.round(value * 100)}`;
  const panText = value => (value === 0 ? 'C' : value < 0 ? `L${Math.round(-value * 100)}` : `R${Math.round(value * 100)}`);
</script>

<div class="mixer">
  {#each rows as row (row.i)}
    <div class="theme-toolbar">
      <span class="bar-label joined-control sq-1 index">{row.i + 1}</span>
      <span class="bar-text name bar-fill">{row.name}</span>
      <button type="button" class="theme-control icon-button" class:active={row.mute} aria-pressed={row.mute} aria-label="Mute {row.name}" title="Mute" onclick={() => change(row.i, {mute: !row.mute})}><iconify-icon icon="mdi:volume-off"></iconify-icon></button>
      <button type="button" class="theme-control icon-button" class:active={row.solo} aria-pressed={row.solo} aria-label="Solo {row.name}" title="Solo" onclick={() => change(row.i, {solo: !row.solo})}><iconify-icon icon="mdi:headphones"></iconify-icon></button>
    </div>
    <div class="theme-toolbar"><div class="bar-slot bar-fill"><SearchableDropdown label="Instrument of {row.name}" items={instruments} value={row.instrument} searchPlaceholder="Find instrument" widen={1.5} onchange={value => change(row.i, {instrument: value})} /></div></div>
    <div class="theme-toolbar">
      <Slider class="bar-fill" label="Volume" value={row.volume} min={0} max={1} format={percent} onchange={value => change(row.i, {volume: value})} />
      <Slider class="sq-5" label="Pan" value={row.pan} min={-1} max={1} step={0.1} center format={panText} onchange={value => change(row.i, {pan: value})} />
    </div>
  {/each}
  <div class="theme-toolbar">
    <span class="bar-label joined-control sq-3">Master</span>
    <Slider class="bar-fill" label="Volume" value={store.masterVolume} min={0} max={1} format={percent} onchange={value => { store.masterVolume = value; applyMixer(); }} />
  </div>
</div>

<style>
  .mixer { overflow-y: auto; flex: 1; min-height: var(--zero); }
  .index { color: var(--text); }
  .name { color: var(--text); }
</style>
