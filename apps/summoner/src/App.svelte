<!--
  App: the shell. Top bar (hub link, name, views, Demos, Files, colours, help), the current view, the shortcut bar and the
  command palette. The address (hash) says which view and duel is open, so a link can open a view or a demo directly:
    #/home   #/decks   #/decks?tour=1   #/cards
    #/duel?mode=vsai&a=tidecallers&b=cinderkin&level=veteran&seed=7&first=0     #/duel?demo=quick|spectate|tutorial|puzzle
-->
<script>
  import {onMount} from 'svelte';
  import Dropdown from './aviary/svelte/Dropdown.svelte';
  import Modal from './aviary/svelte/Modal.svelte';
  import Ask from './aviary/svelte/Ask.svelte';
  import CommandPalette from './aviary/svelte/CommandPalette.svelte';
  import ShortcutBar from './aviary/svelte/ShortcutBar.svelte';
  import KeyCombo from './aviary/svelte/KeyCombo.svelte';
  import {createRegistry} from './aviary/javascript/commands.js';
  import {ask} from './aviary/javascript/ask.svelte.js';
  import Home from './views/Home.svelte';
  import Builder from './views/Builder.svelte';
  import Library from './views/Library.svelte';
  import NewDuel from './views/NewDuel.svelte';
  import Duel from './duel/Duel.svelte';
  import Tour from './ui/Tour.svelte';
  import {Session} from './duel/session.svelte.js';
  import {makeCfg} from './duel/setup.js';
  import {DEMOS, buildDemo} from './demos/index.js';
  import {TOUR_STEPS} from './demos/tour.js';
  import {prefs, applyPrefs, FAMILIES} from './lib/prefs.svelte.js';
  import {mine, deckById, storeDeck, allDecks} from './lib/decks.svelte.js';
  import {saveText, openText, fileName} from './lib/files.js';

  const commands = createRegistry();
  const VIEWS = [{id: 'home', label: 'Home'}, {id: 'decks', label: 'Decks'}, {id: 'cards', label: 'Cards'}];
  const FAMILY_ITEMS = FAMILIES.map(value => ({value, label: value[0].toUpperCase() + value.slice(1)}));
  const FILE_ITEMS = [{value: 'save-duel', label: 'Save duel'}, {value: 'load-duel', label: 'Load duel'}];
  const DEMO_ITEMS = DEMOS.map(d => ({value: d.id, label: d.short}));
  const SEED_RANGE = 1e9;

  let view = $state('home'), session = $state(null), tourOn = $state(false), paletteOpen = $state(false);
  let newDuel = $state(), help = $state(), routeKey = null;
  let helpOpen = $state(false);

  /** Query. The hash as {view, params}. */
  function readHash() {
    const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
    return {view: path || 'home', params: new URLSearchParams(query)};
  }
  /** Command. Changes the address; the hashchange handler then opens it. */
  function go(next, params = {}) {
    const query = new URLSearchParams(params).toString();
    location.hash = `#/${next}${query ? `?${query}` : ''}`;
  }
  /** Command. Opens what the address says (a view, a duel from its parameters, a demo, the tour). */
  function openRoute() {
    const {view: next, params} = readHash();
    if (params.get('family') && FAMILIES.includes(params.get('family'))) prefs.family = params.get('family');
    if (params.get('theme')) prefs.theme = params.get('theme') === 'light' ? 'light' : 'dark';
    if (next === 'duel') {
      const key = params.toString();
      if (key !== routeKey && !(session && !key)) {
        routeKey = key;
        const fresh = buildSession(params);
        if (!fresh) { go('home'); return; }
        session?.dispose(); session = fresh; session.schedule();
      }
      view = 'duel';
    } else if (VIEWS.some(v => v.id === next)) {
      view = next; tourOn = next === 'decks' && params.get('tour') === '1';
    } else view = 'home';
  }
  /** Query. A session from address parameters: a demo or a configured duel. Null when there is nothing to build. */
  function buildSession(params) {
    if (params.get('demo')) return new Session(buildDemo(params.get('demo'), Number(params.get('seed')) || 1));
    if (!params.get('mode')) return null;
    return new Session(makeCfg({mode: params.get('mode'), deckA: params.get('a'), deckB: params.get('b'), level: params.get('level') ?? 'veteran', levelB: params.get('levelB') ?? params.get('level') ?? 'veteran',
      first: params.has('first') ? Number(params.get('first')) : null, seed: Number(params.get('seed')) || 1}));
  }
  /** Command. Starts a duel from a configuration made by the New duel dialog; the address records how to rebuild it. */
  function startFromDialog(cfg) {
    const [a, b] = cfg.controllers;
    go('duel', {mode: cfg.kind, a: cfg.deckIds[0], b: cfg.deckIds[1], level: a.level ?? b.level ?? 'veteran', levelB: b.level ?? 'veteran', ...(cfg.first === null ? {} : {first: cfg.first}), seed: cfg.seed});
  }
  function runDemo(id) {
    if (id === 'tour') go('decks', {tour: 1});
    else go('duel', {demo: id, seed: Math.floor(Math.random() * SEED_RANGE)});
  }
  function leaveDuel() { session?.dispose(); session = null; routeKey = null; go('home'); }
  function rematch() { go('duel', {...Object.fromEntries(readHash().params), seed: Math.floor(Math.random() * SEED_RANGE)}); }

  async function saveDuel() {
    if (!session?.saveable) { await ask('Cannot save', 'Guided duels (tutorial and puzzle) cannot be saved. Start a normal duel to save it.', [{value: 'ok', label: 'OK'}]); return; }
    await saveText(fileName(session.cfg.title, 'duel'), JSON.stringify(session.toJSON()));
  }
  async function loadDuel() {
    const file = await openText();
    if (!file) return;
    try {
      const loaded = Session.fromJSON(JSON.parse(file.text));
      session?.dispose(); session = loaded; routeKey = ''; view = 'duel'; go('duel'); session.schedule();
    } catch (error) {
      await ask('Cannot open this duel', `${file.name}: ${error.message}`, [{value: 'ok', label: 'OK'}]);
    }
  }
  function fileAction(value) { if (value === 'save-duel') saveDuel(); else loadDuel(); }
  /** Command. Starts a duel with the deck as it is in the editor. The deck is stored first (replacing an older saved copy with the same id), so the duel never plays a stale version. */
  function playDeck(deck) {
    storeDeck(deck);
    go('duel', {mode: 'vsai', a: deck.id, b: allDecks().find(d => d.id !== deck.id).id, level: 'veteran', seed: Math.floor(Math.random() * SEED_RANGE)});
  }

  /**
   * Command. Sends every key press to the command registry, except while a dialog is open (help, a zone viewer, New duel, a question):
   * a digit typed at a dialog must not play a card in the duel behind it. Returns the function that stops listening.
   */
  function listenForKeys() {
    const handler = event => { if (!document.querySelector('dialog[open]')) commands.keydown(event, {view}); };
    addEventListener('keydown', handler);
    return () => removeEventListener('keydown', handler);
  }

  $effect(() => { applyPrefs(); });
  onMount(() => {
    openRoute();
    window.addEventListener('hashchange', openRoute);
    const stop = listenForKeys();
    const remove = commands.register(
      {id: 'go-home', label: 'Go to Home', group: 'Go', icon: 'mdi:home', keys: ['Alt', 'H'], hint: false, run: () => go('home')},
      {id: 'go-decks', label: 'Go to the deck builder', group: 'Go', icon: 'mdi:cards', keys: ['Alt', 'D'], hint: false, run: () => go('decks')},
      {id: 'go-cards', label: 'Go to the card library', group: 'Go', icon: 'mdi:book-open-variant', keys: ['Alt', 'L'], hint: false, run: () => go('cards')},
      {id: 'new-duel', label: 'New duel', group: 'Duel', icon: 'mdi:sword-cross', keys: ['Alt', 'N'], hint: false, run: () => newDuel.open('vsai')},
      {id: 'save-duel', label: 'Save duel to a file', group: 'File', icon: 'mdi:content-save', when: () => view === 'duel', run: saveDuel},
      {id: 'load-duel', label: 'Load duel from a file', group: 'File', icon: 'mdi:folder-open', run: loadDuel},
      {id: 'theme', label: 'Toggle light and dark', group: 'View', icon: 'mdi:theme-light-dark', keys: ['Mod', 'Shift', 'L'], hint: false, state: () => prefs.theme === 'dark' ? 'Dark' : 'Light', run: () => { prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark'; }},
      {id: 'family', label: 'Next colour family', group: 'View', icon: 'mdi:palette', state: () => prefs.family, run: () => { prefs.family = FAMILIES[(FAMILIES.indexOf(prefs.family) + 1) % FAMILIES.length]; }},
      {id: 'help', label: 'Help and shortcuts', group: 'View', icon: 'mdi:help-circle', keys: ['?'], hint: 'Help', run: () => { helpOpen = true; }},
      ...DEMOS.map(d => ({id: `demo-${d.id}`, label: d.title, group: 'Demos', icon: d.icon, run: () => runDemo(d.id)})),
    );
    return () => { window.removeEventListener('hashchange', openRoute); stop(); remove(); };
  });
  $effect(() => { if (helpOpen) help?.open(); });
  const context = $derived({view});
  const helpRows = $derived(commands.palette(context).filter(c => c.keys));
</script>

<div class="app-root">
  <div class="theme-toolbar" aria-label="App bar">
    <a class="icon-button theme-control" href="../" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control sq-5 shrinks">Summoner</span>
    {#each VIEWS as v}
      <button class="theme-control theme-tab sq-3 shrinks" class:active={view === v.id} type="button" aria-pressed={view === v.id} onclick={() => go(v.id)}>{v.label}</button>
    {/each}
    <button class="theme-control theme-tab sq-3 shrinks" class:active={view === 'duel'} type="button" aria-pressed={view === 'duel'} disabled={!session} onclick={() => go('duel')}>Duel</button>
    <div class="bar-fill"></div>
    <button class="theme-control sq-4 shrinks" type="button" aria-label="New duel" onclick={() => newDuel.open('vsai')}><iconify-icon icon="mdi:sword-cross"></iconify-icon><span class="clip">New duel</span></button>
    <div class="bar-slot menu-slot" data-menu="demos"><Dropdown items={DEMO_ITEMS} value={null} ariaLabel="Demos" onchange={runDemo}>
      {#snippet trigger()}<span class="menu-label">Demos</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
    </Dropdown></div>
    <div class="bar-slot menu-slot" data-menu="files"><Dropdown items={FILE_ITEMS} value={null} ariaLabel="Files" onchange={fileAction}>
      {#snippet trigger()}<span class="menu-label">Files</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
    </Dropdown></div>
    <div class="bar-slot menu-slot" data-menu="family"><Dropdown items={FAMILY_ITEMS} value={prefs.family} ariaLabel="Colour family" onchange={value => { prefs.family = value; }} /></div>
    <button class="icon-button theme-control" type="button" aria-label={prefs.theme === 'dark' ? 'Light mode' : 'Dark mode'} onclick={() => { prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark'; }}><iconify-icon icon={prefs.theme === 'dark' ? 'mdi:weather-sunny' : 'mdi:weather-night'}></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Help" onclick={() => { helpOpen = true; }}><iconify-icon icon="mdi:help-circle"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Command palette" onclick={() => { paletteOpen = true; }}><iconify-icon icon="mdi:console-line"></iconify-icon></button>
  </div>
  {#if prefs.notice || mine.notice}<div class="theme-toolbar" role="alert"><span class="bar-text">{prefs.notice ?? mine.notice}</span></div>{/if}
  <main class="app-main">
    {#if view === 'home'}<Home onnew={mode => newDuel.open(mode)} onload={loadDuel} ondemo={runDemo} onview={go} />
    {:else if view === 'decks'}<Builder {commands} onplay={playDeck} />
    {:else if view === 'cards'}<Library />
    {:else if view === 'duel' && session}{#key session.id}<Duel {session} {commands} onexit={leaveDuel} onrematch={rematch} onsave={saveDuel} />{/key}{/if}
    {#if tourOn && view === 'decks'}<Tour steps={TOUR_STEPS} onclose={() => { tourOn = false; go('decks'); }} />{/if}
  </main>
  <ShortcutBar {commands} {context} />
</div>

<CommandPalette {commands} {context} bind:open={paletteOpen} />
<NewDuel bind:this={newDuel} onstart={startFromDialog} />
<Ask />

{#if helpOpen}
  <Modal bind:this={help} title="Help" cancel="Close" onclose={() => { helpOpen = false; }}>
    <h2 class="heading">How a duel works</h2>
    <ul class="rules">
      <li>Each player starts with 8000 life and 5 cards. Bring the other life to 0, or make them draw from an empty deck.</li>
      <li>A turn goes Draw, Upkeep, Main 1, Battle, Main 2, End. You may Normal Summon once per turn; level 5 and 6 creatures need one offer, level 7 and up need two.</li>
      <li>Rites are spells, ambushes are traps you set face down. Activating a card starts a chain; the last card added resolves first.</li>
      <li>The Vault holds merge, stack and chord creatures, which are summoned by their own methods, not from the hand.</li>
    </ul>
    <h2 class="heading">Shortcuts</h2>
    <p class="note">This list changes with the view: the duel and the deck builder add their own keys while they are open.</p>
    <dl class="keys">
      {#if view === 'duel'}
        <dt><KeyCombo keys={['1']} /> to <KeyCombo keys={['9']} /></dt><dd>Choose the numbered action, card or answer</dd>
        <dt><KeyCombo keys={['ArrowUp']} /> <KeyCombo keys={['ArrowDown']} /></dt><dd>Move the highlighted action</dd>
      {/if}
      {#each helpRows as row (row.id)}<dt><KeyCombo keys={row.keys} aliases={row.aliases ?? []} /></dt><dd>{row.label}</dd>{/each}
    </dl>
  </Modal>
{/if}

<style>
  .menu-label { flex: 1; text-align: left; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; }
  .clip { min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* A narrow window: the dropdowns give way first (down to two squares), then the tabs and the name (down to one), as the kit's tab strip does. */
  :global(:root body .theme-toolbar .shrinks) { flex: 0 1 auto; min-width: var(--toolbar-height); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  :global(:root body .theme-toolbar .menu-slot) { flex: 0 1000 calc(4 * var(--toolbar-step) + var(--line-width)); width: auto; min-width: calc(2 * var(--toolbar-step) + var(--line-width)); max-width: calc(4 * var(--toolbar-step) + var(--line-width)); }
  .rules { margin: var(--space-medium) var(--zero); padding-left: var(--space-large); display: flex; flex-direction: column; gap: var(--space-small); }
  .keys { display: grid; grid-template-columns: auto 1fr; gap: var(--space-small) var(--space-large); margin: var(--space-medium) var(--zero) var(--zero); align-items: center; }
  .keys dd { margin: var(--zero); }
  h2 { margin: var(--space-medium) var(--zero) var(--zero); }
</style>
