<!--
  Builder: the deck builder. Pool on the left (search and filters), the deck on the right (main and vault, counts, curve, legality).
  Decks are kept in this browser (localStorage) and can be saved to and loaded from files. Undo and redo cover every edit.
-->
<script module>
  /** What the editor held when its view was closed, so going to Home or a duel and back does not throw a half-built deck away. */
  let parked = null;
</script>

<script>
  import {onMount, onDestroy} from 'svelte';
  import SplitPane from '../aviary/svelte/SplitPane.svelte';
  import SearchableDropdown from '../aviary/svelte/SearchableDropdown.svelte';
  import Card from '../ui/Card.svelte';
  import CardPool from './CardPool.svelte';
  import {CARD} from '../engine/registry.js';
  import {allDecks, deckById, storeDeck, removeDeck, mine, problems, total, freshId, deckToFile, deckFromFile, DECK_RULES} from '../lib/decks.svelte.js';
  import {LIMITS, copiesAllowed} from '../data/limits.js';
  import {saveText, openText, fileName} from '../lib/files.js';

  let {commands, onplay} = $props();

  const POOL_SHARE = 0.62;
  const CURVE_LEVELS = Array.from({length: 12}, (_, i) => i + 1);
  const TYPE_ORDER = ['creature', 'rite', 'ambush'];
  const TYPE_NAME = {creature: 'Creatures', rite: 'Rites', ambush: 'Ambushes'};

  const clone = deck => ({id: deck.id, name: deck.name, main: {...deck.main}, vault: {...deck.vault}});
  const blank = () => ({id: freshId(allDecks().map(d => d.id)), name: 'New deck', main: {}, vault: {}});
  let draft = $state(parked?.draft ?? clone(allDecks()[0]));
  let past = $state(parked?.past ?? []), future = $state(parked?.future ?? []);
  let hovered = $state(null), message = $state(parked?.message ?? ''), dirty = $state(parked?.dirty ?? false), picker = $state(parked?.picker ?? allDecks()[0].id);
  onDestroy(() => { parked = $state.snapshot({draft, past, future, message, dirty, picker}); });
  let list = $derived(problems(draft, LIMITS));
  let sizes = $derived({main: total(draft.main), vault: total(draft.vault)});
  let counts = $derived(Object.fromEntries([...Object.entries(draft.main), ...Object.entries(draft.vault)].map(([id, n]) => [id, (draft.main[id] ?? 0) + (draft.vault[id] ?? 0)])));
  let rows = $derived(group(draft.main));
  let vaultRows = $derived(group(draft.vault));
  let curve = $derived(CURVE_LEVELS.map(level => Object.entries(draft.main).reduce((sum, [id, n]) => sum + (CARD(id).level === level ? n : 0), 0)));
  let curveMax = $derived(Math.max(1, ...curve));
  let typeCounts = $derived(Object.fromEntries(TYPE_ORDER.map(type => [type, Object.entries(draft.main).reduce((sum, [id, n]) => sum + (CARD(id).type === type ? n : 0), 0)])));
  let deckItems = $derived(allDecks().map(d => ({value: d.id, label: mine.list.some(m => m.id === d.id) ? `${d.name} (mine)` : d.name})));
  let detail = $derived(hovered ? CARD(hovered) : null);

  /** Pure function. Deck part as rows grouped by type, sorted by level then name. @example group({'x': 2}) // [{type: 'creature', cards: [{card, n: 2}]}] */
  function group(part) {
    const entries = Object.entries(part).map(([id, n]) => ({card: CARD(id), n}));
    return TYPE_ORDER.map(type => ({type, cards: entries.filter(e => e.card.type === type).toSorted((a, b) => (a.card.level ?? 0) - (b.card.level ?? 0) || a.card.name.localeCompare(b.card.name))})).filter(g => g.cards.length);
  }

  /** Command. Applies an edit to the draft, keeping the old version for undo. */
  function edit(change) {
    past = [...past, JSON.stringify(draft)]; future = [];
    change(draft); dirty = true; message = '';
  }
  /** Command. Adds one copy of a card to the part it belongs to (the vault for merge, stack and chord creatures). */
  function add(card) {
    const part = card.vault ? 'vault' : 'main';
    if ((counts[card.id] ?? 0) >= copiesAllowed(card.id)) { message = `${card.name}: ${copiesAllowed(card.id)} ${copiesAllowed(card.id) === 1 ? 'copy is' : 'copies are'} the most${LIMITS[card.id] !== undefined ? ' (limit list)' : ''}.`; return; }
    edit(d => { d[part][card.id] = (d[part][card.id] ?? 0) + 1; });
  }
  /** Command. Removes one copy of a card. */
  function remove(card) {
    const part = card.vault ? 'vault' : 'main';
    if (!draft[part][card.id]) return;
    edit(d => { if (--d[part][card.id] === 0) delete d[part][card.id]; });
  }
  function undo() { if (!past.length) return; future = [JSON.stringify(draft), ...future]; draft = JSON.parse(past.at(-1)); past = past.slice(0, -1); dirty = true; }
  function redo() { if (!future.length) return; past = [...past, JSON.stringify(draft)]; draft = JSON.parse(future[0]); future = future.slice(1); dirty = true; }
  /** Command. Loads a copy of a deck into the editor (own decks keep their id; prebuilt ones become a new own deck on save). */
  function load(id) {
    const deck = deckById(id);
    draft = mine.list.some(d => d.id === id) ? clone(deck) : {...clone(deck), id: freshId(allDecks().map(d => d.id)), name: `${deck.name} copy`};
    past = []; future = []; dirty = false; message = ''; picker = id;
  }
  function fresh() { draft = blank(); past = []; future = []; dirty = true; message = ''; }
  function save() {
    if (!draft.name.trim()) { message = 'Give the deck a name first.'; return; }
    storeDeck(clone(draft)); dirty = false; picker = draft.id;
    message = mine.notice ?? `Saved "${draft.name}" in this browser.`;
  }
  async function saveFile() {
    const done = await saveText(fileName(draft.name, 'deck'), JSON.stringify(deckToFile(draft), null, 2));
    message = done ? `Saved ${fileName(draft.name, 'deck')}.` : 'Save cancelled.';
  }
  async function openFile() {
    const file = await openText();
    if (!file) { message = 'Open cancelled.'; return; }
    try {
      draft = deckFromFile(JSON.parse(file.text)); past = []; future = []; dirty = true; message = `Opened ${file.name}.`;
    } catch (error) { message = `Could not open ${file.name}: ${error.message}`; }
  }
  function play() { if (list.length) { message = 'Fix the problems first.'; return; } onplay(clone(draft)); }
  function del() { removeDeck(draft.id); message = `Deleted "${draft.name}".`; draft = clone(allDecks()[0]); picker = draft.id; past = []; future = []; dirty = false; }

  onMount(() => commands.register(
    {id: 'deck-undo', label: 'Undo deck edit', group: 'Deck', icon: 'mdi:undo', keys: ['Mod', 'Z'], enabled: () => past.length > 0, run: undo},
    {id: 'deck-redo', label: 'Redo deck edit', group: 'Deck', icon: 'mdi:redo', keys: ['Mod', 'Shift', 'Z'], aliases: [['Mod', 'Y']], enabled: () => future.length > 0, run: redo},
    {id: 'deck-save', label: 'Save deck', group: 'Deck', icon: 'mdi:content-save', keys: ['Mod', 'S'], typing: true, run: save},
    {id: 'deck-new', label: 'New deck', group: 'Deck', icon: 'mdi:file-plus', keys: ['Mod', 'Alt', 'N'], hint: false, run: fresh},
    {id: 'deck-file-save', label: 'Save deck to a file', group: 'Deck', icon: 'mdi:file-download', run: saveFile},
    {id: 'deck-file-open', label: 'Open deck from a file', group: 'Deck', icon: 'mdi:file-upload', keys: ['Mod', 'O'], hint: 'Open file', typing: true, run: openFile},
    {id: 'deck-play', label: 'Play a duel with this deck', group: 'Deck', icon: 'mdi:sword-cross', keys: ['Mod', 'Enter'], hint: 'Play', typing: true, run: play},
  ));
</script>

{#snippet deckRows(groups, part)}
  {#each groups as g (g.type)}
    <h3 class="label group">{TYPE_NAME[g.type]} · {g.cards.reduce((a, e) => a + e.n, 0)}</h3>
    {#each g.cards as {card, n} (card.id)}
      <div class="line" data-card={card.id} role="presentation" onpointerenter={() => { hovered = card.id; }}>
        <button class="step" type="button" aria-label={`Remove ${card.name}`} onclick={() => remove(card)}>-</button>
        <span class="count">{n}</span>
        <button class="step" type="button" aria-label={`Add ${card.name}`} disabled={(counts[card.id] ?? 0) >= copiesAllowed(card.id)} onclick={() => add(card)}>+</button>
        <span class="name" data-el={card.element ?? card.type}>{card.name}</span>
        {#if card.type === 'creature'}<span class="note stat">L{card.level} {card.atk}/{card.def}</span>{/if}
      </div>
    {/each}
  {/each}
{/snippet}

<div class="builder view" data-testid="builder">
  <div class="theme-toolbar" aria-label="Deck bar">
    <label class="joined-control bar-input sq-8" data-tour="name"><span>Name</span><input type="text" aria-label="Deck name" value={draft.name} oninput={event => { draft.name = event.currentTarget.value; dirty = true; }} /></label>
    <div class="bar-slot sq-8" data-tour="open"><SearchableDropdown label="Open a deck" items={deckItems} value={picker} searchPlaceholder="Find deck" onchange={load} /></div>
    <button class="icon-button theme-control" type="button" aria-label="New deck" onclick={fresh}><iconify-icon icon="mdi:file-plus"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Undo" disabled={!past.length} onclick={undo}><iconify-icon icon="mdi:undo"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Redo" disabled={!future.length} onclick={redo}><iconify-icon icon="mdi:redo"></iconify-icon></button>
    <span class="bar-text status" role="status">{message || (dirty ? 'Unsaved changes' : '')}</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Open file" onclick={openFile}><iconify-icon icon="mdi:file-upload"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Save file" onclick={saveFile}><iconify-icon icon="mdi:file-download"></iconify-icon></button>
    {#if mine.list.some(d => d.id === draft.id)}<button class="icon-button theme-control" type="button" aria-label="Delete deck" onclick={del}><iconify-icon icon="mdi:delete"></iconify-icon></button>{/if}
    <button class="theme-control sq-3" type="button" onclick={save} data-tour="save"><iconify-icon icon="mdi:content-save"></iconify-icon>Save</button>
    <button class="theme-control bar-primary sq-3" type="button" onclick={play}><iconify-icon icon="mdi:sword-cross"></iconify-icon>Play</button>
  </div>
  <div class="panes">
    <SplitPane orientation="horizontal" splits={[POOL_SHARE]}>
      {#snippet children(pane)}
        {#if pane === 0}
          <CardPool {counts} onadd={add} onremove={remove} onhover={card => { hovered = card.id; }} selected={hovered} />
        {:else}
          <aside class="deck scroll-y" aria-label="Deck" data-tour="deck">
            <div class="detail">
              {#if detail}<div class="detail-card"><Card card={detail} /></div><p class="rules-text">{detail.text}</p>{:else}<p class="note">Point at a card to read it.</p>{/if}
            </div>
            <div class="stats" data-tour="stats">
              <div class="sizes"><span class:bad={sizes.main < DECK_RULES.minMain}>Main {sizes.main}</span><span class:bad={sizes.vault > DECK_RULES.maxVault}>Vault {sizes.vault}</span>
                <span class="note">{TYPE_ORDER.map(t => `${typeCounts[t]} ${t === 'creature' ? 'creatures' : t === 'rite' ? 'rites' : 'ambushes'}`).join(' · ')}</span></div>
              <div class="curve" aria-label="Level curve">
                {#each CURVE_LEVELS as level, i}<span class="bar-col"><span class="bar" style:height={`${(curve[i] / curveMax) * 100}%`}></span><span class="note">{level}</span></span>{/each}
              </div>
              {#if list.length}<ul class="problems" aria-label="Problems">{#each list as line}<li>{line}</li>{/each}</ul>{:else}<p class="legal">The deck is legal.</p>{/if}
            </div>
            <div class="parts">
              <h2 class="heading">Main</h2>
              {@render deckRows(rows, 'main')}
              <h2 class="heading">Vault</h2>
              {#if vaultRows.length}{@render deckRows(vaultRows, 'vault')}{:else}<p class="note">No vault cards. Merge, stack and chord creatures go here.</p>{/if}
            </div>
          </aside>
        {/if}
      {/snippet}
    </SplitPane>
  </div>
</div>

<style>
  .panes { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }
  .deck { position: absolute; inset: var(--zero); background: var(--panel); display: flex; flex-direction: column; }
  .detail { flex: none; display: flex; flex-direction: column; align-items: center; gap: var(--space-small); padding: var(--space-medium); background: var(--background); border-bottom: var(--line-width) solid var(--line); }
  .rules-text { margin: var(--zero); align-self: stretch; }  /* the whole rules text at reading size: the card face shrinks a long text to fit */
  .detail-card { width: var(--detail-card-width); }
  .stats { padding: var(--space-medium); display: flex; flex-direction: column; gap: var(--space-medium); border-bottom: var(--line-width) solid var(--line); }
  .sizes { display: flex; gap: var(--space-large); align-items: baseline; flex-wrap: wrap; font-family: var(--font-label); }
  .bad { color: var(--bad); }
  .curve { display: grid; grid-template-columns: repeat(var(--curve-bars), 1fr); gap: var(--space-small); height: var(--curve-height); align-items: end; }
  .bar-col { display: flex; flex-direction: column; justify-content: flex-end; align-items: center; height: var(--full); }
  .bar { display: block; width: var(--full); background: var(--accent); min-height: var(--line-width); }
  .problems { margin: var(--zero); padding-left: var(--space-large); color: var(--bad); font-size: var(--font-size-small); }
  .legal { margin: var(--zero); color: var(--good); font-size: var(--font-size-small); }
  .parts { padding: var(--space-medium); }
  .parts h2 { margin: var(--space-medium) var(--zero) var(--space-small); }
  .group { margin: var(--space-medium) var(--zero) var(--space-small); }
  .line { display: flex; align-items: center; gap: var(--space-small); min-height: var(--row-height); border-bottom: var(--line-width) solid var(--line); }
  .line:hover { background: var(--hover); }
  .step { width: var(--space-large); height: var(--space-large); padding: var(--zero); line-height: 1; font: inherit; color: var(--text); background: var(--raised); border: var(--line-width) solid var(--strong-line); cursor: pointer; }
  .step:disabled { opacity: var(--dim); cursor: default; }
  .count { min-width: var(--space-large); text-align: center; font-family: var(--font-label); }
  .name { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .stat { white-space: nowrap; }
  .status { flex: 0 1 auto; max-width: 40%; }
</style>
