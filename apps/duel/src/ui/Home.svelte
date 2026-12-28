<!--
  Home: the new-match form. Pick a mode, the decks and the AI level, then Start. Also the way into saved matches and the demos.
  Usage: <Home onstart={config => ...} onload={...} ondemo={id => ...} />
-->
<script>
  import {app} from '../app.svelte.js';
  import Dropdown from '../aviary/svelte/Dropdown.svelte';
  import SearchableDropdown from '../aviary/svelte/SearchableDropdown.svelte';
  import DeckStats from './DeckStats.svelte';
  import {MODES, configFromForm} from '../game/config.js';
  import {AI_LEVELS} from '../ai/describe.js';
  import {allDecks, deckById, deckItems} from '../decks/library.js';
  import {STARTER} from '../decks/decks.js';
  import {squares} from '../aviary/bar/squares.js';
  import {DEMOS} from '../demos/index.js';

  let {onstart, onload, ondemo} = $props();

  const decks = $derived(allDecks(app.decks));
  const items = $derived(deckItems(decks));
  const form = app.setup;
  const mode = $derived(MODES.find((m) => m.value === form.mode));
  const seats = $derived(form.mode === 'ai' ? ['Your deck', 'AI deck'] : form.mode === 'hotseat' ? ['Player 1 deck', 'Player 2 deck'] : ['Deck A', 'Deck B']);
  const levelItems = Object.entries(AI_LEVELS).map(([value, l]) => ({value, label: l.name}));
  const firstItems = $derived([{value: 'random', label: 'Random'}, {value: 'you', label: form.mode === 'ai' ? 'You' : 'Seat 1'}, {value: 'them', label: form.mode === 'ai' ? 'The AI' : 'Seat 2'}]);
  const chosen = $derived(form.decks.map((id) => deckById(decks, id)));
  const levelSeats = $derived(form.mode === 'ai' ? [1] : form.mode === 'spectate' ? [0, 1] : []);

  $effect(() => {
    if (!deckById(decks, form.decks[0])) form.decks[0] = STARTER;
    if (!deckById(decks, form.decks[1])) form.decks[1] = decks.find((d) => d.id !== STARTER)?.id ?? STARTER;
  });

  /** Command. Builds the config from the form and starts the match. The seed comes from the clock: replays and saves hold it. */
  function start() {
    onstart(configFromForm(form, (id) => deckById(decks, id), Math.floor(Math.random() * 2 ** 31)));
  }
</script>

<main class="home" aria-label="New match">
  <div class="theme-toolbar" aria-label="Mode bar">
    <span class="bar-label joined-control sq-3">Mode</span>
    {#each MODES as m (m.value)}
      <button type="button" class="theme-control theme-tab sq-4" class:active={form.mode === m.value} aria-pressed={form.mode === m.value} onclick={() => (form.mode = m.value)}><iconify-icon icon={m.icon}></iconify-icon>{m.label}</button>
    {/each}
    <div class="bar-fill"></div>
    <button type="button" class="theme-control sq-4" onclick={onload}><iconify-icon icon="mdi:folder-open"></iconify-icon>Load match</button>
  </div>
  <p class="blurb">{mode.blurb}</p>
  <div class="grid">
    {#each [0, 1] as seat (seat)}
      <section class="seat" aria-label={seats[seat]}>
        <div class="theme-toolbar framed" aria-label="{seats[seat]} bar">
          <span class="bar-label joined-control sq-4">{seats[seat]}</span>
          <div class="bar-slot bar-fill"><SearchableDropdown label={seats[seat]} {items} value={form.decks[seat]} searchPlaceholder="Find a deck" onchange={(v) => (form.decks[seat] = v)} /></div>
          {#if levelSeats.includes(seat)}<div class="bar-slot sq-3"><Dropdown items={levelItems} value={form.levels[seat]} ariaLabel="{seats[seat]} AI level" onchange={(v) => (form.levels[seat] = v)} /></div>{/if}
        </div>
        {#if chosen[seat]}
          <div class="deck">
            <h2>{chosen[seat].name}</h2>
            {#if chosen[seat].blurb}<p class="deck-blurb">{chosen[seat].blurb}</p>{/if}
            <DeckStats cards={chosen[seat].cards} />
          </div>
        {/if}
      </section>
    {/each}
  </div>
  <section class="gallery" aria-label="Demos">
    <div class="theme-toolbar" aria-label="Demos bar">
      <span class="bar-label joined-control sq-3">Demos</span>
      <span class="bar-text">Ready-made games, a puzzle and tours. Each one opens at once.</span>
    </div>
    <div class="tiles">
      {#each DEMOS as d (d.id)}
        <button type="button" class="tile" onclick={() => ondemo(d.id)}>
          <iconify-icon icon={d.icon}></iconify-icon>
          <span class="tile-name">{d.name}</span>
          <span class="tile-blurb">{d.blurb}</span>
        </button>
      {/each}
    </div>
  </section>
  <div class="theme-toolbar" aria-label="Start bar">
    <span class="bar-label joined-control sq-4">First player</span>
    <div class="bar-slot sq-3"><Dropdown items={firstItems} value={form.first} ariaLabel="First player" onchange={(v) => (form.first = v)} /></div>
    {#if form.mode !== 'hotseat'}<span class="bar-text level-text">{levelSeats.map((s) => AI_LEVELS[form.levels[s]].blurb).join(' ')}</span>{/if}
    <div class="bar-fill"></div>
    <button type="button" class="theme-control bar-primary sq-4" onclick={start}><iconify-icon icon="mdi:play"></iconify-icon>Start</button>
  </div>
</main>

<style>
  .home { flex: 1; min-height: var(--zero); display: flex; flex-direction: column; overflow: auto; background: var(--background); margin-top: calc(-1 * var(--line-width)); }
  .blurb { margin: var(--space-large); color: var(--muted); font-size: var(--font-size-normal); }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-large); padding: var(--zero) var(--space-large) var(--space-large); flex: none; align-content: start; }
  .seat { min-width: var(--zero); display: flex; flex-direction: column; }
  .deck { padding: var(--space-large); border: var(--line-width) solid var(--line); border-top: var(--zero); background: var(--panel); }
  h2 { margin: var(--zero) var(--zero) var(--space-small); font-size: var(--font-size-normal); }
  .deck-blurb { margin: var(--zero) var(--zero) var(--space-medium); color: var(--muted); font-size: var(--font-size-small); }
  .gallery { flex: 1; min-height: var(--zero); display: flex; flex-direction: column; }
  .gallery .theme-toolbar { margin-top: var(--zero); }
  .tiles { display: grid; grid-template-columns: repeat(var(--demo-columns), 1fr); border-left: var(--line-width) solid var(--line); flex: none; }
  .tile { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-small); padding: var(--space-large); border: var(--zero); border-right: var(--line-width) solid var(--line); border-bottom: var(--line-width) solid var(--line); background: var(--panel); color: var(--text); font: inherit; text-align: left; cursor: pointer; }
  .tile:hover, .tile:focus { background: var(--hover); outline: var(--line-width) solid var(--strong-line); outline-offset: calc(-1 * var(--line-width)); }
  .tile iconify-icon { font-size: var(--demo-tile-icon); color: var(--accent); }
  .tile-name { font-size: var(--font-size-normal); font-weight: var(--weight-strong); }
  .tile-blurb { font-size: var(--font-size-small); color: var(--muted); }
  .level-text { flex: 0 1 auto; }
  /* A media query cannot read a token: below this width two deck panels no longer fit side by side. */
  @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } .tiles { --demo-columns: 2; } }
</style>
