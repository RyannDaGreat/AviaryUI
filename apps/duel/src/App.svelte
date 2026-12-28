<!--
  App: the top bar (hub link, name, views, menus), the current view, the shortcut bar, the command palette, and the toast.
  Query params for checks and links: ?view=play|decks|rules, ?demo=<id>, ?theme=light|dark, ?family=<name>, ?palette=1,
  ?concede=1 (ends the demo match at once, to show the end dialog).
-->
<script>
  import {onMount, tick} from 'svelte';
  import Dropdown from './aviary/svelte/Dropdown.svelte';
  import CommandPalette from './aviary/svelte/CommandPalette.svelte';
  import ShortcutBar from './aviary/svelte/ShortcutBar.svelte';
  import Ask from './aviary/svelte/Ask.svelte';
  import {createRegistry} from './aviary/javascript/commands.js';
  import {ask} from './aviary/javascript/ask.svelte.js';
  import Menu from './ui/Menu.svelte';
  import Home from './ui/Home.svelte';
  import Table from './ui/Table.svelte';
  import Builder from './ui/Builder.svelte';
  import {app, FAMILIES, VIEWS, startMatch, leaveMatch, notify} from './app.svelte.js';
  import {Match} from './game/match.svelte.js';
  import {saveTextFile, openTextFile, fileSafe} from './ui/files.js';
  import {DEMOS, runDemo} from './demos/index.js';

  const params = new URLSearchParams(location.search);
  const VIEW_LABELS = {play: 'Play', decks: 'Decks', rules: 'Rules'};
  const NOTICE_MS = 6000;

  let table = $state();
  let builder = $state();
  let paletteOpen = $state(Boolean(params.get('palette')));
  let RulesView = $state(null);  // loaded on first visit: the rules page carries the markdown parser

  const context = $derived({view: app.view, playing: app.view === 'play' && app.match !== null, over: app.match?.over ?? false, pending: app.match && app.match.waitingFor !== null ? app.match.s.pending.type : null, ai: app.match?.config.seats.includes('ai') ?? false});

  /** Command. Saves the running match to a file. */
  async function saveMatch() {
    if (!app.match) return notify('There is no match to save.', 'error');
    const name = await saveTextFile(`${fileSafe(app.match.config.deckNames?.join(' vs ') ?? 'match')}.match.json`, JSON.stringify(app.match));
    if (name) notify(`Saved ${name}.`);
  }

  /** Command. Loads a saved match from a file and shows it at the position where it was saved. */
  async function loadMatch() {
    const file = await openTextFile('.json');
    if (!file) return;
    let match;
    try {
      match = Match.fromJSON(JSON.parse(file.text));
    } catch (e) {
      notify(`${file.name}: ${e.message}`, 'error');
      throw e;
    }
    if (app.match) app.match.dispose();
    app.match = match;
    app.demo = null;
    app.coach = null;
    app.view = 'play';
    match.start();
    notify(`Loaded ${file.name}.`);
  }

  /** Command. Asks before dropping a match in progress, then runs `then`. */
  async function leaveAfterAsk(then) {
    if (app.match && !app.match.over && app.match.actions.length > 0) {
      const answer = await ask('Leave the match?', 'The match in progress will be lost. Save it first from the Files menu if you want to keep it.', [{value: 'cancel', label: 'Stay'}, {value: 'leave', label: 'Leave'}]);
      if (answer !== 'leave') return;
    }
    then();
  }

  /** Command. Rematch: same decks and seats, new shuffle. */
  function rematch() {
    const {seed, first, ...rest} = app.match.config;
    startMatch({...rest, seed: Math.floor(Math.random() * 2 ** 31)}, app.demo);
  }

  const FILE_ITEMS = [
    {value: 'save-match', label: 'Save match'},
    {value: 'load-match', label: 'Load match'},
    {value: 'save-deck', label: 'Save deck'},
    {value: 'load-deck', label: 'Load deck'},
  ];

  /** Command. Runs a Files menu row. The deck rows open the builder first and wait for it to mount: it owns the deck being saved or loaded. */
  async function file(value) {
    if (value === 'save-match') return saveMatch();
    if (value === 'load-match') return loadMatch();
    app.view = 'decks';
    await tick();
    return value === 'save-deck' ? builder.saveDeck() : builder.loadDeck();
  }

  /** Command. Goes to a view, asking first when it would hide a match in progress is not needed: the match keeps running. */
  const show = (view) => (app.view = view);

  const commands = createRegistry();
  commands.register(
    {id: 'primary', label: 'Main action', group: 'Play', icon: 'mdi:play', keys: ['Space'], aliases: [['Enter']], when: (c) => c.playing && !c.over, hint: 'Pass / confirm', run: () => table?.primary()},
    {id: 'secondary', label: 'Second action', group: 'Play', icon: 'mdi:close', keys: ['Backspace'], when: (c) => c.playing && !c.over, hint: 'No / clear', run: () => table?.secondary()},
    {id: 'cancel', label: 'Cancel choice', group: 'Play', icon: 'mdi:close', keys: ['Escape'], when: (c) => c.playing && !c.over, hint: 'Cancel', run: () => table?.cancel()},
    {id: 'attack-all', label: 'Select all attackers', group: 'Play', icon: 'mdi:sword-cross', keys: ['A'], when: (c) => c.pending === 'attackers', hint: 'All attack', run: () => table?.attackAll()},
    {id: 'undo', label: 'Undo', group: 'Edit', icon: 'mdi:undo', keys: ['Mod', 'Z'], when: (c) => c.playing, enabled: () => app.match?.canUndo ?? false, run: () => app.match.undo()},
    {id: 'redo', label: 'Redo', group: 'Edit', icon: 'mdi:redo', keys: ['Mod', 'Shift', 'Z'], aliases: [['Mod', 'Y']], when: (c) => c.playing, enabled: () => app.match?.canRedo ?? false, run: () => app.match.redo()},
    {id: 'stops', label: 'Priority stops: smart or every step', group: 'Play', icon: 'mdi:layers-outline', when: (c) => c.playing && !c.over, state: () => (app.match?.stops === 'all' ? 'Every step' : 'Smart'), run: () => (app.match.stops = app.match.stops === 'all' ? 'smart' : 'all')},
    {id: 'deck-undo', label: 'Undo deck edit', group: 'Edit', icon: 'mdi:undo', keys: ['Mod', 'Z'], when: (c) => c.view === 'decks', enabled: () => builder?.canUndo() ?? false, run: () => builder.undo()},
    {id: 'deck-redo', label: 'Redo deck edit', group: 'Edit', icon: 'mdi:redo', keys: ['Mod', 'Shift', 'Z'], aliases: [['Mod', 'Y']], when: (c) => c.view === 'decks', enabled: () => builder?.canRedo() ?? false, run: () => builder.redo()},
    {id: 'pause', label: 'Pause or resume the AI', group: 'Play', icon: 'mdi:pause', keys: ['P'], when: (c) => c.playing && c.ai, state: () => app.match?.paused, run: () => app.match.setPaused(!app.match.paused)},
    {id: 'step', label: 'Step the AI once', group: 'Play', icon: 'mdi:step-forward', keys: ['.'], when: (c) => c.playing && c.ai, enabled: () => app.match?.paused ?? false, run: () => app.match.step()},
    ...Array.from({length: 9}, (_, i) => ({id: 'hand-' + (i + 1), label: `Play hand card ${i + 1}`, group: 'Play', keys: [String(i + 1)], when: (c) => c.playing && !c.over, hint: i === 0 ? 'Hand card' : false, palette: false, run: () => table?.handCard(i + 1)})),
    {id: 'view-play', label: 'Play', group: 'View', icon: 'mdi:cards-playing-outline', keys: ['Alt', '1'], hint: false, run: () => show('play')},
    {id: 'view-decks', label: 'Decks', group: 'View', icon: 'mdi:hammer-wrench', keys: ['Alt', '2'], hint: false, run: () => show('decks')},
    {id: 'view-rules', label: 'Rules', group: 'View', icon: 'mdi:book-open-variant', keys: ['Alt', '3'], hint: false, run: () => show('rules')},
    {id: 'theme', label: 'Toggle light and dark', group: 'View', icon: 'mdi:theme-light-dark', keys: ['Mod', 'Shift', 'L'], hint: false, state: () => (app.theme === 'dark' ? 'Dark' : 'Light'), run: () => (app.theme = app.theme === 'dark' ? 'light' : 'dark')},
    {id: 'save-match', label: 'Save match', group: 'File', icon: 'mdi:content-save', keys: ['Mod', 'S'], when: (c) => c.playing, hint: false, run: saveMatch},
    {id: 'load-match', label: 'Load match', group: 'File', icon: 'mdi:folder-open', keys: ['Mod', 'O'], hint: false, run: loadMatch},
    {id: 'new-match', label: 'New match', group: 'Play', icon: 'mdi:plus', keys: ['N'], when: (c) => c.playing, hint: false, run: () => leaveAfterAsk(leaveMatch)},
    ...DEMOS.map((d) => ({id: 'demo-' + d.id, label: d.name, group: 'Demos', icon: d.icon, run: () => leaveAfterAsk(() => runDemo(d.id))})),
    {id: 'click', label: 'Play or choose a card', keys: ['Click'], when: (c) => c.playing && !c.over, native: true},
  );

  $effect(() => { if (app.view === 'rules' && !RulesView) import('./ui/RulesView.svelte').then((m) => (RulesView = m.default)); });
  $effect(() => { Object.assign(document.documentElement.dataset, {theme: app.theme, family: app.family}); });
  $effect(() => { document.title = app.demo ? `Penguin Duel: ${DEMOS.find((d) => d.id === app.demo)?.name ?? ''}` : 'Penguin Duel'; });
  $effect(() => {
    const notice = app.notice;
    if (!notice || notice.kind === 'error') return;
    const timer = setTimeout(() => { if (app.notice === notice) app.notice = null; }, NOTICE_MS);
    return () => clearTimeout(timer);
  });

  onMount(() => {
    const stop = commands.listen(() => context);
    if (params.get('demo')) runDemo(params.get('demo'));
    if (params.get('concede') && app.match) app.match.concede(app.match.humans[0] ?? 0);
    return stop;
  });
</script>

<main class="app">
  <div class="theme-toolbar" aria-label="App bar">
    <button type="button" class="icon-button theme-control" aria-label="Penguin Suite" onclick={() => leaveAfterAsk(() => location.assign('../'))}><iconify-icon icon="mdi:penguin"></iconify-icon></button>
    <span class="bar-label joined-control sq-4 opt-name">Penguin Duel</span>
    {#each VIEWS as v (v)}
      <button type="button" class="theme-control theme-tab sq-3" class:active={app.view === v} aria-pressed={app.view === v} onclick={() => show(v)}>{VIEW_LABELS[v]}</button>
    {/each}
    <div class="bar-fill"></div>
    <div class="bar-slot sq-3"><Menu label="Files" items={FILE_ITEMS} onpick={file} /></div>
    <div class="bar-slot sq-3 opt-demos"><Menu label="Demos" items={DEMOS.map((d) => ({value: d.id, label: d.name}))} onpick={(id) => leaveAfterAsk(() => runDemo(id))} /></div>
    <div class="bar-slot sq-5"><Dropdown items={FAMILIES.map((value) => ({value, label: value}))} value={app.family} ariaLabel="Colour family" onchange={(value) => (app.family = value)} /></div>
    <button type="button" class="icon-button theme-control" aria-label={app.theme === 'dark' ? 'Light mode' : 'Dark mode'} onclick={() => (app.theme = app.theme === 'dark' ? 'light' : 'dark')}><iconify-icon icon={app.theme === 'dark' ? 'mdi:weather-sunny' : 'mdi:weather-night'}></iconify-icon></button>
    <button type="button" class="icon-button theme-control" aria-label="Command palette" onclick={() => (paletteOpen = true)}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
  </div>

  {#if app.view === 'play'}
    {#if app.match}
      {#key app.match}<Table match={app.match} coach={app.coach} bind:this={table} onhome={leaveMatch} onrematch={rematch} oncoachclose={() => (app.coach = null)} />{/key}
    {:else}
      <Home onstart={(config) => startMatch(config)} onload={loadMatch} ondemo={runDemo} />
    {/if}
  {:else if app.view === 'decks'}
    <Builder bind:this={builder} />
  {:else if RulesView}
    <RulesView />
  {/if}

  <ShortcutBar {commands} {context} />
  {#if app.notice}
    <div class="toast" class:error={app.notice.kind === 'error'} role="status"><button type="button" onclick={() => (app.notice = null)}>{app.notice.text}</button></div>
  {/if}
</main>
<CommandPalette {commands} {context} bind:open={paletteOpen} />
<Ask />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); color: var(--text); container: app / inline-size; }
  /* The app bar needs 27 squares of the normal 39px unit. Container queries cannot read custom properties, so the widths are literals (rounded up):
     the name goes first (23 squares left), then the Demos menu (20), which is also on the home view and in the command palette. */
  @container app (max-width: 1070px) { .opt-name { display: none; } }
  @container app (max-width: 900px) { .opt-demos { display: none; } }
  .toast { position: absolute; left: 50%; bottom: calc(2 * var(--toolbar-height)); transform: translateX(-50%); max-width: calc(var(--full) - 4 * var(--space-large)); padding: var(--space-small) var(--space-large); border: var(--line-width) solid var(--strong-line); background: var(--raised); color: var(--text); font: inherit; font-size: var(--font-size-normal); cursor: pointer; z-index: var(--overlay-z-index); text-align: left; }
  .toast.error { border-color: var(--bad); color: var(--bad); }
  .toast button { padding: var(--zero); border: var(--zero); background: transparent; color: inherit; font: inherit; cursor: pointer; text-align: left; }
</style>
