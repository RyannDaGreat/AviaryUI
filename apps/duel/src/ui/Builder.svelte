<!--
  Builder: the deck builder. Search and filter the card pool on the left, edit the deck in the middle, read a card and the deck's
  numbers on the right. Decks are kept in this browser and can be saved to and loaded from files.
  Usage: <Builder bind:this={builder} />   (builder.saveDeck(), builder.loadDeck() for the Files menu)
-->
<script>
  import {untrack, onDestroy} from 'svelte';
  import SplitPane from '../aviary/svelte/SplitPane.svelte';
  import Dropdown from '../aviary/svelte/Dropdown.svelte';
  import SearchableDropdown from '../aviary/svelte/SearchableDropdown.svelte';
  import Card from './Card.svelte';
  import Symbols from './Symbols.svelte';
  import DeckStats from './DeckStats.svelte';
  import {app, notify, persistDecks} from '../app.svelte.js';
  import {ALL_CARDS} from '../cards/index.js';
  import {cardDef, hasCard} from '../engine/cards.js';
  import {costTokens, defView} from '../game/view.js';
  import {typeLine} from './cardinfo.js';
  import {countCards, deckProblems, deckStats, colourOrder, plural, MAX_COPIES} from '../decks/stats.js';
  import {autoBuild} from '../decks/autobuild.js';
  import {searchText, passes, browseOrder, searchWords, COST_TOP} from '../decks/filter.js';
  import {allDecks, deckItems, deckById} from '../decks/library.js';
  import {saveTextFile, openTextFile, fileSafe} from './files.js';
  import {symbolSvg, factionPalette} from '../art/index.js';
  import {squares} from '../aviary/bar/squares.js';

  const DECK_FORMAT = 'penguin-duel-deck';
  const FACTION_BUTTONS = ['F', 'T', 'A', 'E', 'K', 'M', 'N'];
  const FACTION_NAMES = {F: 'Frost', T: 'Tide', A: 'Abyss', E: 'Ember', K: 'Kelp', M: 'Gold (two colours)', N: 'Neutral'};
  const TYPE_ITEMS = [{value: '', label: 'Any type'}, ...['creature', 'instant', 'ritual', 'enchantment', 'relic', 'spring'].map((value) => ({value, label: value[0].toUpperCase() + value.slice(1)}))];
  const COST_ITEMS = [{value: '', label: 'Any cost'}, ...Array.from({length: COST_TOP + 1}, (_, i) => ({value: String(i), label: i === COST_TOP ? `${i}+` : `Cost ${i}`}))];
  const RARITY_ITEMS = [{value: '', label: 'Any rarity'}, ...['common', 'uncommon', 'rare', 'mythic'].map((value) => ({value, label: value[0].toUpperCase() + value.slice(1)}))];
  const GROUPS = [['creature', 'Creatures'], ['instant', 'Instants'], ['ritual', 'Rituals'], ['enchantment', 'Enchantments'], ['relic', 'Relics'], ['spring', 'Springs']];

  const pool = ALL_CARDS.map((def) => ({def, text: searchText(def)})).sort((a, b) => browseOrder(a.def, b.def));

  let query = $state('');
  let factions = $state([]);
  let type = $state('');
  let cost = $state('');
  let rarity = $state('');
  let preview = $state(null);

  /** Command. A new empty deck. */
  function blankDraft() {
    return {id: 'deck-' + Date.now().toString(36), name: 'New deck', cards: []};
  }

  if (!app.draft) app.draft = blankDraft();

  // ---- undo and redo of deck edits (snapshots of the draft; leaving the builder forgets them) ------------------------------------

  let past = $state.raw([]);
  let future = $state.raw([]);
  /** Kind of the last edit: typing in the name box is one undo step, every card change is its own. */
  let lastEdit = '';

  /** Command. Changes the draft and remembers the old one for Undo. Clears Redo. */
  function edit(next, kind = 'cards') {
    if (kind !== 'name' || lastEdit !== 'name') past = [...past, app.draft];
    future = [];
    lastEdit = kind;
    app.draft = next;
  }

  /** Command. Replaces the draft without a history entry (the tour's deck, the kept name) and forgets the history. */
  function replaceDraft(next) {
    past = [];
    future = [];
    lastEdit = '';
    app.draft = next;
  }

  /** Query. Whether Undo has something to undo (the Files bar and the command registry read this). */
  export const canUndo = () => past.length > 0;
  /** Query. Whether Redo has something to redo. */
  export const canRedo = () => future.length > 0;

  /** Command. Goes back to the draft before the last edit. */
  export function undo() {
    if (!past.length) return;
    future = [...future, app.draft];
    app.draft = past[past.length - 1];
    past = past.slice(0, -1);
    lastEdit = '';
  }

  /** Command. Redoes the edit that Undo took back. */
  export function redo() {
    if (!future.length) return;
    past = [...past, app.draft];
    app.draft = future[future.length - 1];
    future = future.slice(0, -1);
    lastEdit = '';
  }
  const draft = $derived(app.draft);
  const counts = $derived(countCards(draft.cards));
  const shown = $derived(pool.filter((c) => passes(c.def, c.text, {words: searchWords(query), factions, type, cost, rarity})));
  const problems = $derived(deckProblems(draft.cards));
  const choices = $derived(deckItems(allDecks(app.decks)));
  const grouped = $derived(GROUPS.map(([t, label]) => ({label, rows: [...counts].map(([id, n]) => ({def: cardDef(id), n})).filter((r) => r.def.type === t).sort((a, b) => browseOrder(a.def, b.def))})).filter((g) => g.rows.length));

  /** Command. Adds one copy of a card. */
  function add(id) {
    edit({...draft, cards: [...draft.cards, id]});
  }

  /** Command. Removes one copy of a card. */
  function remove(id) {
    const at = draft.cards.lastIndexOf(id);
    if (at < 0) return;
    edit({...draft, cards: draft.cards.filter((_, i) => i !== at)});
  }

  /** Command. Opens a saved or prebuilt deck for editing (prebuilt decks open as a copy). */
  function openDeck(id) {
    const found = deckById(allDecks(app.decks), id);
    if (!found) return;
    edit(found.prebuilt ? {id: 'deck-' + Date.now().toString(36), name: `${found.name} (copy)`, cards: found.cards.slice()} : {id: found.id, name: found.name, cards: found.cards.slice()}, 'deck');
  }

  /** Command. Stores the deck in this browser's list (replacing the one with the same id). */
  function keep() {
    const entry = {id: draft.id, name: draft.name.trim() || 'Untitled deck', cards: draft.cards.slice()};
    app.decks = [...app.decks.filter((d) => d.id !== entry.id), entry];
    app.draft = {...draft, name: entry.name};
    persistDecks();
    notify(`Kept "${entry.name}" in this browser (${plural(entry.cards.length, 'card')}).`);
  }

  /** Command. Removes the deck from this browser's list and starts a new one. */
  function discard() {
    app.decks = app.decks.filter((d) => d.id !== draft.id);
    persistDecks();
    edit(blankDraft(), 'deck');
    notify('Deleted the deck.');
  }

  /** Command. Fills the deck with a curve-aware selection in the filtered colours (or the deck's own colours). */
  function fill() {
    const picked = factions.filter((f) => 'FTAEK'.includes(f));
    const own = colourOrder(deckStats(draft.cards).colors).slice(0, 2);
    const colors = picked.length ? picked.slice(0, 2) : own.length ? own : ['F', 'T'];
    edit({...draft, cards: autoBuild(ALL_CARDS, {colors})});
    notify(`Filled with ${colors.map((c) => factionPalette(c).name).join(' and ')} cards.`);
  }

  /** Command. Toggles a faction filter. */
  const toggleFaction = (f) => (factions = factions.includes(f) ? factions.filter((x) => x !== f) : [...factions, f]);

  /** Command. Saves the deck to a file. */
  export async function saveDeck() {
    const body = {format: DECK_FORMAT, version: 1, name: draft.name, cards: Object.fromEntries(counts)};
    const name = await saveTextFile(`${fileSafe(draft.name)}.deck.json`, JSON.stringify(body, null, 2));
    if (name) notify(`Saved ${name}.`);
  }

  /** Command. Loads a deck from a file into the builder. Reports (and throws) when the file is not a deck or names unknown cards. */
  export async function loadDeck() {
    const file = await openTextFile('.json');
    if (!file) return;
    let body;
    try {
      body = JSON.parse(file.text);
      if (body.format !== DECK_FORMAT) throw new Error('This file is not a Penguin Duel deck.');
      const unknown = Object.keys(body.cards).filter((id) => !hasCard(id));
      if (unknown.length) throw new Error(`Unknown cards: ${unknown.join(', ')}.`);
    } catch (e) {
      notify(`${file.name}: ${e.message}`, 'error');
      throw e;
    }
    edit({id: 'deck-' + Date.now().toString(36), name: body.name, cards: Object.entries(body.cards).flatMap(([id, n]) => Array(n).fill(id))}, 'deck');
    notify(`Loaded ${file.name}.`);
  }

  /** Command. Keeps the deck, picks it as the player's deck and goes to the match form. */
  function play() {
    keep();
    app.setup.decks[0] = draft.id;
    app.match = null;
    app.view = 'play';
  }

  // ---- the guided tour (Demos > Deck builder tour): each step shows the feature by doing it ------------------------------------------

  /** Cards the tour adds by hand. */
  const TOUR_CARDS = ['ember_brazen_fox', 'ember_brazen_fox', 'ember_hothead_imp', 'ember_dive_skua'];
  const TOUR = [
    {title: 'Search', text: 'Type in the search box to find cards by name, type or rules text. The tour searched for "penguin" for you.', run: () => { setFilters({query: 'penguin'}); }},
    {title: 'Filter by colour', text: 'The colour buttons keep only cards of that colour. Ember is on. Click it again to turn it off.', run: () => { setFilters({factions: ['E']}); }},
    {title: 'Filter by type and cost', text: 'Type, cost and rarity narrow the list further. Here: Ember creatures that cost 2.', run: () => { setFilters({factions: ['E'], type: 'creature', cost: '2'}); }},
    {title: 'Add cards', text: 'Click a card to add a copy; the minus button takes one out. A deck needs at least 40 cards and at most 4 copies of one card (springs excepted).', run: () => { setFilters({factions: ['E']}); replaceDraft({...draft, cards: TOUR_CARDS.slice()}); }},
    {title: 'Fill the rest', text: 'Fill builds a balanced 40-card deck in the colours you filtered. It replaces the list, so use it as a starting point.', run: () => { setFilters({factions: ['E']}); fill(); }},
    {title: 'Read the numbers', text: 'The right pane shows the cost curve, the colours, the card types and whether the deck is legal. Point at any card to read it.', run: () => { setFilters({}); }},
    {title: 'Keep and play', text: 'Keep stores the deck in this browser. Files > Save deck writes it to a file you can share. Play starts a match with it. The tour deck is thrown away when you close the tour.', run: () => {}},
  ];
  /** The deck the user was editing when the tour began; it comes back when the tour ends. */
  let stash = null;

  /** Command. Sets the filters (anything not named is cleared). */
  function setFilters({query: q = '', factions: f = [], type: t = '', cost: c = '', rarity: r = ''}) {
    query = q; factions = f; type = t; cost = c; rarity = r;
  }

  /** Command. Goes to a tour step and runs its demonstration. */
  function tourTo(step) {
    app.tour = step;
    TOUR[step].run();
  }

  /** Command. Ends the tour and gives the user's own deck back. */
  function endTour() {
    if (stash) replaceDraft(stash);
    stash = null;
    app.tour = null;
    setFilters({});
  }

  $effect(() => {
    if (app.tour === null || stash) return;
    untrack(() => {
      stash = app.draft;
      replaceDraft({...blankDraft(), name: 'Tour deck'});
      tourTo(app.tour);
    });
  });
  onDestroy(() => { if (app.tour !== null) endTour(); });

  $effect(() => {
    const last = preview;
    untrack(() => { if (!last) preview = defView(pool[0].def); });
  });
</script>

<main class="builder" aria-label="Deck builder">
  <div class="theme-toolbar" aria-label="Deck bar">
    <span class="bar-label joined-control sq-3">Deck</span>
    <div class="bar-slot sq-8"><SearchableDropdown label="Open a deck" items={choices} value="" placeholder="Open a deck" searchPlaceholder="Find a deck" onchange={openDeck} /></div>
    <label class="joined-control bar-input sq-8"><span>Name</span><input aria-label="Deck name" value={draft.name} oninput={(e) => edit({...draft, name: e.currentTarget.value}, 'name')} /></label>
    <div class="bar-fill"></div>
    <button type="button" class="icon-button theme-control" aria-label="Undo" disabled={!canUndo()} onclick={undo}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button type="button" class="icon-button theme-control" aria-label="Redo" disabled={!canRedo()} onclick={redo}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <button type="button" class="icon-button theme-control" aria-label="New deck" onclick={() => edit(blankDraft(), 'deck')}><iconify-icon icon="mdi:plus"></iconify-icon></button>
    <button type="button" class="theme-control sq-3" onclick={fill}>Fill</button>
    <button type="button" class="theme-control sq-3" onclick={() => edit({...draft, cards: []})} disabled={draft.cards.length === 0}>Clear</button>
    <button type="button" class="theme-control sq-3" onclick={discard} disabled={!app.decks.some((d) => d.id === draft.id)}>Delete</button>
    <button type="button" class="theme-control sq-3" onclick={keep}>Keep</button>
    <button type="button" class="theme-control bar-primary sq-3" onclick={play} disabled={problems.length > 0}><iconify-icon icon="mdi:play"></iconify-icon>Play</button>
  </div>
  <div class="theme-toolbar" aria-label="Filter bar">
    <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input placeholder="Search names, types and rules text" aria-label="Search cards" bind:value={query} /></label>
    {#each FACTION_BUTTONS as f (f)}
      <button type="button" class="theme-control icon-button" class:active={factions.includes(f)} aria-pressed={factions.includes(f)} aria-label={FACTION_NAMES[f]} onclick={() => toggleFaction(f)}>
        <span class="faction">{#if f === 'M'}<iconify-icon icon="mdi:cards-outline"></iconify-icon>{:else}{@html symbolSvg(f === 'N' ? 'C' : f, '100%')}{/if}</span>
      </button>
    {/each}
    <div class="bar-slot sq-3"><Dropdown items={TYPE_ITEMS} value={type} ariaLabel="Card type" onchange={(v) => (type = v)} /></div>
    <div class="bar-slot sq-3"><Dropdown items={COST_ITEMS} value={cost} ariaLabel="Cost" onchange={(v) => (cost = v)} /></div>
    <div class="bar-slot sq-3"><Dropdown items={RARITY_ITEMS} value={rarity} ariaLabel="Rarity" onchange={(v) => (rarity = v)} /></div>
  </div>
  {#if app.tour !== null}
    <section class="tour" aria-label="Tour">
      <div class="theme-toolbar" aria-label="Tour bar">
        <span class="bar-label joined-control sq-3">Tour</span>
        <span class="bar-readout joined-control sq-2" role="status">{app.tour + 1}/{TOUR.length}</span>
        <span class="bar-text step-title">{TOUR[app.tour].title}</span>
        <div class="bar-fill"></div>
        <button type="button" class="theme-control" use:squares={{min: 2}} disabled={app.tour === 0} onclick={() => tourTo(app.tour - 1)}>Back</button>
        {#if app.tour < TOUR.length - 1}
          <button type="button" class="theme-control bar-primary" use:squares={{min: 2}} onclick={() => tourTo(app.tour + 1)}>Next</button>
        {:else}
          <button type="button" class="theme-control bar-primary" use:squares={{min: 2}} onclick={endTour}>Done</button>
        {/if}
        <button type="button" class="theme-control icon-button" aria-label="Close tour" onclick={endTour}><iconify-icon icon="mdi:close"></iconify-icon></button>
      </div>
      <p class="tour-text">{TOUR[app.tour].text}</p>
    </section>
  {/if}
  <div class="panes">
    <SplitPane orientation="horizontal" splits={[0.46, 0.76]} minPanePx={260}>
      {#snippet children(pane)}
        {#if pane === 0}
          <section class="pane" aria-label="Card pool">
            <div class="theme-toolbar" aria-label="Pool bar"><span class="bar-label joined-control sq-4">Cards</span><span class="bar-text">{shown.length} of {pool.length}. Click a card to add it.</span></div>
            <ul class="list">
              {#each shown as c (c.def.id)}
                {@const n = counts.get(c.def.id) || 0}
                <li class="row" class:in-deck={n > 0}>
                  <button type="button" class="add" onclick={() => add(c.def.id)} onmouseenter={() => (preview = defView(c.def))} onfocus={() => (preview = defView(c.def))} aria-label="Add {c.def.name}">
                    <span class="count">{n || ''}</span>
                    <span class="cost"><Symbols text={costTokens(c.def)} /></span>
                    <span class="name">{c.def.name}</span>
                    <span class="kind">{typeLine(c.def)}</span>
                    <span class="pt">{c.def.type === 'creature' ? `${c.def.pow}/${c.def.tou}` : ''}</span>
                  </button>
                  <button type="button" class="minus" aria-label="Remove {c.def.name}" disabled={n === 0} onclick={() => remove(c.def.id)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
                </li>
              {:else}
                <li class="none">No card matches.</li>
              {/each}
            </ul>
          </section>
        {:else if pane === 1}
          <section class="pane" aria-label="Deck list">
            <div class="theme-toolbar" aria-label="Deck list bar"><span class="bar-label joined-control sq-4">List</span><span class="bar-text" class:bad={problems.length > 0}>{plural(draft.cards.length, 'card')}{problems.length ? '. ' + problems[0] : ''}</span></div>
            <div class="list">
              {#each grouped as g (g.label)}
                <h3>{g.label} ({g.rows.reduce((a, r) => a + r.n, 0)})</h3>
                <ul>
                  {#each g.rows as r (r.def.id)}
                    <li class="row" class:over={!r.def.basic && r.n > MAX_COPIES}>
                      <button type="button" class="add" onmouseenter={() => (preview = defView(r.def))} onfocus={() => (preview = defView(r.def))} onclick={() => add(r.def.id)} aria-label="Add another {r.def.name}">
                        <span class="count">{r.n}</span><span class="cost"><Symbols text={costTokens(r.def)} /></span><span class="name">{r.def.name}</span>
                      </button>
                      <button type="button" class="minus" aria-label="Remove {r.def.name}" onclick={() => remove(r.def.id)}><iconify-icon icon="mdi:minus"></iconify-icon></button>
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="none">The deck is empty. Click cards in the pool, or press Fill.</p>
              {/each}
            </div>
          </section>
        {:else}
          <section class="pane side" aria-label="Preview and numbers">
            <div class="preview">{#if preview}<Card view={preview} size="full" />{/if}</div>
            <div class="stats"><DeckStats cards={draft.cards} /></div>
          </section>
        {/if}
      {/snippet}
    </SplitPane>
  </div>
</main>

<style>
  .builder { flex: 1; min-height: var(--zero); display: flex; flex-direction: column; background: var(--background); margin-top: calc(-1 * var(--line-width)); }
  .tour { flex: none; background: var(--panel); border-bottom: var(--line-width) solid var(--line); margin-top: calc(-1 * var(--line-width)); }
  .tour-text { margin: var(--zero); padding: var(--space-medium); font-size: var(--font-size-small); line-height: var(--rules-line); min-height: calc(2 * var(--rules-line) * 1em + 2 * var(--space-medium)); }
  .step-title { font-weight: var(--weight-strong); }
  .faction { display: block; width: var(--icon-size); height: var(--icon-size); }
  .faction :global(svg), .faction :global(iconify-icon) { width: var(--full); height: var(--full); display: block; }
  .panes { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }
  .pane { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); overflow: hidden; }
  .list { flex: 1; min-height: var(--zero); overflow: auto; margin: var(--zero); padding: var(--zero); list-style: none; }
  .list ul { margin: var(--zero); padding: var(--zero); list-style: none; }
  h3 { margin: var(--zero); padding: var(--space-small) var(--space-medium); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); border-bottom: var(--line-width) solid var(--line); background: var(--panel); }
  .row { display: flex; height: var(--row-height); border-bottom: var(--line-width) solid var(--line); }
  .row.in-deck .name { font-weight: var(--weight-strong); }
  .row.over { background: color-mix(in srgb, var(--bad) 15%, var(--background)); }
  .add { flex: 1; min-width: var(--zero); display: flex; align-items: center; gap: var(--space-medium); padding: var(--zero) var(--space-medium); border: var(--zero); background: transparent; color: var(--text); font: inherit; font-size: var(--font-size-small); text-align: left; cursor: pointer; }
  .add:hover, .add:focus { background: var(--hover); outline: none; }
  .minus { flex: none; width: var(--row-height); border: var(--zero); border-left: var(--line-width) solid var(--line); background: transparent; color: var(--muted); cursor: pointer; display: grid; place-items: center; }
  .minus:hover:not(:disabled) { background: var(--hover); color: var(--text); }
  .minus:disabled { opacity: var(--dim-opacity); cursor: default; }
  .count { flex: none; width: calc(var(--u) / 2); text-align: right; color: var(--accent); font-weight: var(--weight-strong); }
  .cost { flex: none; width: calc(2.5 * var(--u)); white-space: nowrap; }
  .name { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kind { flex: none; width: calc(5 * var(--u)); color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pt { flex: none; width: var(--u); color: var(--muted); text-align: right; }
  .none { padding: var(--space-large); color: var(--muted); font-size: var(--font-size-small); }
  .bad { color: var(--bad); }
  .side { overflow: auto; }
  .preview { display: flex; justify-content: center; padding: var(--space-large); border-bottom: var(--line-width) solid var(--line); flex: none; }
  .stats { padding: var(--space-large); }
</style>
