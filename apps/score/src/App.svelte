<!--
  App: the window. Three bars (menus, note entry, transport), then the score beside its side panel, then the shortcut bar.
  Every button runs a registered command (commands.js), so a button, a menu row, a key and a palette row always agree.
  Address options (for links and checks): ?demo=<id|none> ?theme=light|dark ?family=<name> ?panel=palette|mixer|parts|score ?focus=1 (page only)
  ?side=0 ?view=page|continuous ?paper=a4|letter ... ?dialog=new|help|prompt ?palette=1 ?mode=input ?part=<index> ?debug=1 (exposes window.penguinScore for checks)
-->
<script>
  import {onMount} from 'svelte';
  import Dropdown from './aviary/svelte/Dropdown.svelte';
  import SplitPane from './aviary/svelte/SplitPane.svelte';
  import CommandPalette from './aviary/svelte/CommandPalette.svelte';
  import ShortcutBar from './aviary/svelte/ShortcutBar.svelte';
  import Ask from './aviary/svelte/Ask.svelte';
  import {store} from './store.svelte.js';
  import {commands} from './commands.js';
  import {loadDemo} from './demos.js';
  import {dialogs} from './ui.js';
  import {importFile} from './files.js';
  import {cursorTarget, MIN_PERCENT} from './player.js';
  import * as act from './actions.js';
  import {pitchName} from './model/pitch.js';
  import {beatTicks, durLabel} from './model/duration.js';
  import {timeAt} from './model/score.js';
  import CommandButton from './CommandButton.svelte';
  import MenuDropdown from './MenuDropdown.svelte';
  import ScoreView from './ScoreView.svelte';
  import Slider from './Slider.svelte';
  import Palette from './Palette.svelte';
  import Mixer from './Mixer.svelte';
  import PartsPanel from './PartsPanel.svelte';
  import ScorePanel from './ScorePanel.svelte';
  import Prompt from './Prompt.svelte';
  import NewScoreDialog from './NewScoreDialog.svelte';
  import HelpDialog from './HelpDialog.svelte';

  const FAMILIES = ['nocturne', 'whiteboard', 'graphite', 'tide', 'sandstone', 'loam'].map(value => ({value, label: value}));
  const SIDE_TABS = [['palette', 'Palette', 3], ['mixer', 'Mixer', 2], ['parts', 'Parts', 2], ['score', 'Score', 2]];
  const SIDE_SQUARES = 10;  // the side panel starts this many squares wide
  const DEFAULT_DEMO = 'chorale';
  const FLAT_TO_SHARP_KEYS = Array.from({length: 15}, (_, i) => `key-${i - 7}`);
  const SPEED_MIN = 25;  // percent of the written tempo: the track's range; a typed speed may be anything above 0
  const SPEED_MAX = 200;
  const SPEED_STEP = 5;
  const params = new URLSearchParams(location.search);

  /** Query. Ids of the registered commands whose id starts with a prefix, in registration order (palette-visible ones). */
  const idsWith = prefix => commands.palette().filter(command => command.id.startsWith(prefix)).map(command => command.id);
  const header = text => ({header: text});

  const MENUS = [
    {label: 'File', squares: 9, entries: ['new', 'open', 'save', 'save-as', header('Export'), 'export-pdf', 'export-png', 'export-svg', 'export-musicxml', 'export-mxl', 'export-midi', 'export-wav', 'export-parts', header('Help'), 'help']},
    {label: 'Edit', squares: 8, tier: 'tier-mini', entries: ['undo', 'redo', header('Clipboard'), 'cut', 'copy', 'paste', 'select-all', 'delete', header('Pitch'), 'transpose-up', 'transpose-down', 'octave-up', 'octave-down', 'step-up', 'step-down', 'transpose-interval', header('Bars'), 'insert-measure', 'append-measure', 'delete-measure']},
    {label: 'Notes', squares: 7, tier: 'tier-mid', entries: ['note-input', 'rest', 'dot', header('Length'), ...idsWith('duration-').reverse(), header('Accidental'), 'sharp', 'flat', 'natural', header('Voice'), ...idsWith('voice-'), header('Caret'), 'staff-up', 'staff-down', 'next-bar', 'previous-bar']},
    {label: 'Add', squares: 7, tier: 'tier-narrow', entries: ['tie', 'slur', 'crescendo', 'diminuendo', 'fermata', 'arpeggio', 'grace', header('Text'), 'chord-symbol', 'lyrics', 'lyrics-verse-2', 'expression', 'fingering', 'rehearsal',
      header('Tuplets'), ...idsWith('tuplet-'), header('Dynamics'), ...idsWith('dynamic-'), header('Articulation'), ...idsWith('artic-'), header('Ornaments'), ...idsWith('orn-')]},
    {label: 'Format', squares: 7, tier: 'tier-mid', entries: [header('Key signature'), ...FLAT_TO_SHARP_KEYS, header('Time signature'), ...idsWith('time-'), header('Clef'), ...idsWith('clef-'),
      header('Tempo'), 'tempo-custom', ...idsWith('tempo-').filter(id => id !== 'tempo-custom'), header('Bars'), 'repeat-start', 'repeat-end', 'ending-1', 'ending-2', 'barline-double', 'barline-final', 'barline-normal']},
    {label: 'View', squares: 7, tier: 'tier-narrow', entries: ['view-page', 'view-continuous', header('Zoom'), 'zoom-in', 'zoom-out', 'zoom-fit', header('Panels'), 'focus-page', 'side-panel', 'panel-palette', 'panel-mixer', 'panel-parts', 'panel-score',
      header('Page'), ...idsWith('paper-'), 'night-paper', header('Music font'), ...idsWith('font-'), header('Parts'), 'full-score', header('Colour'), 'theme']},
    {label: 'Play', squares: 7, entries: ['play', 'stop', 'rewind', 'play-from-selection', 'loop', 'metronome', 'count-in', 'midi-input']},
    {label: 'Demos', squares: 8, entries: idsWith('demo-')},
  ];

  let paletteOpen = $state(Boolean(params.get('palette')));
  let sideSplits = $state([1 - SIDE_SQUARES * 40 / Math.max(innerWidth, 1)]);  // 40: the unit's default; the pane then snaps to whole squares
  const where = $derived(cursorTarget(store.position));
  const barText = $derived(`Bar ${(where?.measure ?? 0) + 1} / ${store.score.measures.length}`);
  const selectionText = $derived.by(() => {
    const [first, ...others] = store.selectedEvents;
    if (!first) return '';
    const {event} = first;
    const what = event.kind === 'rest' ? 'Rest' : event.notes.length > 1 ? 'Chord' : pitchName(event.notes[0].pitch);
    const beat = Math.floor(first.start / beatTicks(timeAt(store.score, first.measure))) + 1;
    return `${what}${others.length ? ` +${others.length}` : ''} · ${durLabel(event.dur)} · bar ${first.measure + 1} · beat ${beat}`;
  });

  $effect(() => { document.documentElement.dataset.theme = store.theme; document.documentElement.dataset.family = store.family; });
  $effect(() => { document.title = `${store.dirty ? '* ' : ''}${store.fileName} - Penguin Score`; });

  /** Command. Open the file dropped on the window. */
  function onDrop(event) {
    event.preventDefault();
    const [file] = event.dataTransfer.files;
    if (file) importFile(file);
  }

  /**
   * Command. After a mouse click, take the focus off the button that holds it, so the next Space reaches the shortcuts (Play)
   * instead of pressing that button or opening that menu again. Covers plain buttons and a menu row picked with the mouse (the
   * menu hands focus back to its trigger). Keyboard activation (click detail 0), a menu trigger just opened and anything inside
   * a dialog keep their focus.
   */
  function releaseButtonFocus(event) {
    if (event.detail === 0 || event.target.closest?.('dialog')) return;
    const holder = event.target.closest?.('.dd-item') ? document.activeElement?.closest?.('.dd-trigger') : event.target.closest?.('button:not([aria-haspopup])');
    if (holder && holder === document.activeElement) holder.blur();
  }

  /** Command. Warn before closing a window that holds unsaved changes. */
  function onBeforeUnload(event) {
    if (store.dirty) event.preventDefault();
  }

  onMount(() => {
    if (params.has('debug')) window.penguinScore = {store, commands};  // lets browser checks read the state
    const stop = commands.listen();
    const demo = params.get('demo') ?? DEFAULT_DEMO;
    const start = demo === 'none' ? Promise.resolve() : loadDemo(demo);
    start.then(() => {
      if (params.has('part')) store.partView = Number(params.get('part'));
      if (params.get('mode') === 'input') act.toggleNoteInput();
      if (params.get('dialog') === 'new') dialogs.newScore();
      if (params.get('dialog') === 'help') dialogs.help();
      if (params.get('dialog') === 'prompt') { act.selectAll(); commands.run('chord-symbol'); }
    });
    return stop;
  });
</script>

<svelte:window ondragover={event => event.preventDefault()} ondrop={onDrop} onbeforeunload={onBeforeUnload} onclick={releaseButtonFocus} />

<div class="app">
  <div class="theme-toolbar" aria-label="Menu bar">
    <a class="theme-control icon-button joined-control sq-1" href="../" aria-label="Penguin Suite" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control sq-3 brand-name tier-tiny">Score</span>
    {#each MENUS as menu (menu.label)}
      <div class="bar-slot sq-3 {menu.tier ?? ''}"><MenuDropdown label={menu.label} entries={menu.entries} menuSquares={menu.squares} /></div>
    {/each}
    <div class="bar-fill"></div>
    <span class="joined-control bar-readout score-name sq-6 tier-wide" role="status">{store.fileName}{store.dirty ? ' *' : ''}</span>
    <div class="bar-slot sq-4 tier-wide"><Dropdown items={FAMILIES} value={store.family} ariaLabel="Colour family" onchange={value => { store.family = value; }} /></div>
    <button class="icon-button theme-control" type="button" aria-label={store.theme === 'dark' ? 'Light mode' : 'Dark mode'} title={store.theme === 'dark' ? 'Light mode' : 'Dark mode'} onclick={() => commands.run('theme')}>
      <iconify-icon icon={store.theme === 'dark' ? 'mdi:weather-sunny' : 'mdi:weather-night'}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Command palette" title="Command palette (Ctrl+K)" onclick={() => { paletteOpen = true; }}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
  </div>

  {#if !store.focus}
  <div class="theme-toolbar" aria-label="Note entry bar">
    <CommandButton id="note-input" icon="mdi:pencil-outline" />
    {#each idsWith('duration-').reverse() as id (id)}<CommandButton {id} icon={commands.get(id).icon} badge={id.at(-1)} />{/each}
    <CommandButton id="dot" icon="mdi:circle-small" />
    <CommandButton id="rest" icon="mdi:music-rest-quarter" />
    <span class="tier-mini contents"><CommandButton id="sharp" icon="mdi:music-accidental-sharp" /><CommandButton id="flat" icon="mdi:music-accidental-flat" /><CommandButton id="natural" icon="mdi:music-accidental-natural" /></span>
    {#each [1, 2, 3, 4] as voice (voice)}<span class="tier-narrow contents"><CommandButton id="voice-{voice}" text={String(voice)} squares={1} /></span>{/each}
    <span class="tier-narrow contents"><CommandButton id="tie" text="Tie" squares={2} /><CommandButton id="slur" text="Slur" squares={2} /></span>
    <CommandButton id="undo" icon="mdi:undo" />
    <CommandButton id="redo" icon="mdi:redo" />
    <div class="bar-fill"></div>
    <span class="tier-mid contents">
      <CommandButton id="zoom-out" icon="mdi:magnify-minus-outline" />
      <span class="joined-control bar-readout sq-2" role="status" aria-label="Zoom">{Math.round(store.zoom * 100)}%</span>
      <CommandButton id="zoom-in" icon="mdi:magnify-plus-outline" />
      <CommandButton id="zoom-fit" icon="mdi:fit-to-page-outline" />
      <CommandButton id="view-page" icon="mdi:file-document-outline" />
      <CommandButton id="view-continuous" icon="mdi:view-sequential-outline" />
    </span>
    <CommandButton id="side-panel" icon="mdi:dock-right" />
  </div>

  {/if}

  <div class="theme-toolbar" aria-label="Transport bar">
    <CommandButton id="rewind" icon="mdi:skip-previous" />
    <CommandButton id="play" icon={store.playing ? 'mdi:pause' : 'mdi:play'} label={store.playing ? 'Pause' : 'Play'} pressed={store.playing} />
    <CommandButton id="stop" icon="mdi:stop" />
    <CommandButton id="loop" icon="mdi:repeat" />
    <CommandButton id="metronome" icon="mdi:metronome" />
    <CommandButton id="count-in" icon="mdi:counter" />
    <span class="joined-control bar-readout sq-3" role="status" aria-label="Position">{barText}</span>
    <span class="joined-control bar-readout sq-7 tier-mid" role="status" aria-label="Selection">{selectionText}</span>
    <span class="tier-mid contents"><Slider class="sq-5" label="Speed" value={store.tempoPercent} min={SPEED_MIN} max={SPEED_MAX} step={SPEED_STEP} typed lowest={MIN_PERCENT} highest={Infinity} format={value => `${Math.round(value)}%`} onchange={value => { store.tempoPercent = value; }} /></span>
    <CommandButton id="midi-input" icon="mdi:piano" />
    <CommandButton id="focus-page" icon="mdi:fullscreen" />
    <span class="bar-text bar-fill status-text" class:error={store.messageIsError} role="status" aria-live="polite">{store.busy || store.message}</span>
  </div>

  <div class="panes">
    {#if store.sideOpen && !store.focus}
      <SplitPane orientation="horizontal" bind:splits={sideSplits} snapFrom="end">
        {#snippet children(pane)}
          {#if pane === 0}
            <section class="pane" aria-label="Score"><ScoreView /></section>
          {:else}
            <section class="pane side" aria-label="Side panel">
              <div class="theme-toolbar" aria-label="Side panel tabs">
                {#each SIDE_TABS as [id, label, squares] (id)}
                  <button type="button" class="theme-control theme-tab sq-{squares}" class:active={store.sidePanel === id} aria-pressed={store.sidePanel === id} onclick={() => { store.sidePanel = id; }}>{label}</button>
                {/each}
                <div class="bar-fill"></div>
                <button type="button" class="icon-button theme-control" aria-label="Hide side panel" title="Hide side panel" onclick={() => { store.sideOpen = false; }}><iconify-icon icon="mdi:chevron-right"></iconify-icon></button>
              </div>
              {#if store.sidePanel === 'palette'}<Palette />{:else if store.sidePanel === 'mixer'}<Mixer />{:else if store.sidePanel === 'parts'}<PartsPanel />{:else}<ScorePanel />{/if}
            </section>
          {/if}
        {/snippet}
      </SplitPane>
    {:else}
      <section class="pane" aria-label="Score"><ScoreView /></section>
    {/if}
  </div>

  {#if !store.focus}<ShortcutBar {commands} />{/if}
</div>

<CommandPalette {commands} bind:open={paletteOpen} />
<Prompt />
<NewScoreDialog />
<HelpDialog />
<Ask />

<style>
  .contents { display: contents; }  /* a wrapper that only carries a responsive tier: its buttons stay direct bar items */
</style>
