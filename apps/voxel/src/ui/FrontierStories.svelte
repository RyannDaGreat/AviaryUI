<!-- The Frontier story window. Towns: what each town is for (one sentence and a full card). Stories: the notable lives, most dramatic first (or most events first). Chronicle: what happened in a town,
     year by year, newest first. Person: one life as dated plain sentences, with links to the family and buttons to follow them with the camera.
     Reads game.ages.run.story (game/frontier/world/storydesk.js): every text is made from the sim's events and numbers (towncard.js, storyview.js). -->
<script>
  import {onMount, onDestroy} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import StoryLines from "./StoryLines.svelte";
  import {sortLives, isNotable} from "../game/frontier/world/storyview.js";

  /** `tab`: "towns" | "lives" | "chronicle" | "person"; `person`: the resident id of the person tab; `town`: the town the towns and chronicle tabs open on. */
  let {game, tab: firstTab = "towns", person: firstPerson = null, town: firstTown = null, onclose} = $props();
  let modal;
  /** Lives listed at first and added by each "More" (a screenful: the whole list can be hundreds of lives), and years of a chronicle listed at first and added likewise. */
  const PAGE_LIVES = 30, PAGE_YEARS = 10;
  let tick = $state(0), tab = $state(firstTab), picked = $state(firstTown), personId = $state(firstPerson), trail = $state([]), shown = $state(PAGE_LIVES), yearsShown = $state(PAGE_YEARS);
  /** Milliseconds between refreshes (the sim moves under the window). */
  const REFRESH_MS = 500;
  let timer;
  onMount(() => { modal.open(); timer = setInterval(() => tick++, REFRESH_MS); });
  onDestroy(() => clearInterval(timer));
  export const close = () => modal.close();

  const rt = game.ages.run, desk = rt.story;
  const cards = $derived((void tick, desk.cards()));
  const here = $derived((void tick, rt.townHere().town.id));
  const card = $derived(cards.find(c => c.id === (picked ?? here)) ?? cards[0]);
  let order = $state("drama"), everyone = $state(false); // everyone: the list holds every life with events, not only the notable ones (storyview.js isNotable) // the Stories order: the most dramatic first (storyview.js DRAMA_WEIGHT, invented, not approved by owner) or the most events first
  const ORDERS = [["drama", "Most dramatic"], ["events", "Most events"]];
  const allLives = $derived((void tick, desk.lives()));
  const lives = $derived(allLives && sortLives(everyone ? allLives : allLives.filter(isNotable), order));
  /** The tags of a life and what each means, with the colour of its chip (the legend and the rows read this one table). */
  const TAGS = [["crime", "crime: raids, bandits, broken promises"], ["loss", "loss: deaths of kin, trade lost"], ["love", "love: a marriage"], ["feat", "feat: a master, a book, a fire fought"], ["trade", "trade: work changed, caravans"]];
  const chronicle = $derived(card ? (void tick, desk.chronicle(card.id)) : undefined);
  const story = $derived(personId !== null ? (void tick, desk.life(personId)) : undefined);
  const perYear = $derived((void tick, rt.state.snap.daysPerYear));
  const TABS = [["towns", "Towns"], ["people", "People"], ["lives", "Stories"], ["chronicle", "Chronicle"]];
  const today = $derived(card ? (void tick, desk.today(card.id)) : []);
  const residents = $derived(card ? (void tick, desk.residents(card.id)) : []);
  /** Pure function. Rows of a trade table in words. @example tradeText([{good: "fish", units: 12, towns: ["A", "B"]}], "to") // "fish to A and B (12)" */
  const tradeText = (rows, word) => rows.map(r => `${r.good} ${word} ${r.towns.length > 1 ? `${r.towns.slice(0, -1).join(", ")} and ${r.towns.at(-1)}` : r.towns[0]} (${r.units})`).join("; ");
  /** Command. Shows a person's story, remembering where we came from so Back works. @param {number} id */
  function goto(id) { if (personId !== null) trail = [...trail, personId]; personId = id; tab = "person"; }
  /** Command. Back to the person before, or to the list of lives. */
  function back() { if (trail.length) { personId = trail.at(-1); trail = trail.slice(0, -1); } else { personId = null; tab = "lives"; } }
  /** Command. Puts the camera on the person and closes the window (the follow panel keeps their story open). @param {"orbit"|"eye"} mode */
  function follow(mode) { const id = personId; modal.close(); queueMicrotask(() => desk.follow.start(id, mode)); }
  /** Pure function. What a Stories row says about a life's tags. @example tagsText(["love", "crime"]) // "love, crime" */
  const tagsText = tags => tags.join(", ");
</script>

<Modal bind:this={modal} class="wide" title="Frontier stories" cancel="Done" {onclose}>
  {#snippet start()}
    {#each TABS as [id, label]}<button class="theme-control" class:active={tab === id} aria-pressed={tab === id} type="button" use:squares={{min: 3}} onclick={() => { tab = id; }}>{label}</button>{/each}
    {#if personId !== null}<button class="theme-control" class:active={tab === "person"} aria-pressed={tab === "person"} type="button" use:squares={{min: 3}} onclick={() => { tab = "person"; }}>Person</button>{/if}
  {/snippet}
  <div class="plain-body story-body">
    {#if tab === "towns" || tab === "chronicle" || tab === "people"}
      <div class="town-list" role="list">
        {#each cards as c (c.id)}
          <button class="theme-control town-row" class:active={c.id === card?.id} aria-pressed={c.id === card?.id} type="button" onclick={() => { picked = c.id; yearsShown = PAGE_YEARS; }}><i class="chip" style:background={c.color}></i><span class="town-name">{c.name}</span><span class="note">{c.kind ?? "new"} {c.stage}, {c.pop}</span></button>
        {/each}
      </div>
    {/if}

    {#if tab === "towns" && card}
      <p><strong>{card.name}</strong>: {card.sentence}</p>
      <p>Work: {card.jobs.map(j => `${j.job} ${j.n}`).join(", ") || "nobody works yet"}.</p>
      {#if card.makes.length}<p>Makes: {card.makes.join(", ")}.</p>{/if}
      <p>Sells: {card.sells.length ? tradeText(card.sells, "to") : card.plenty.length ? `has plenty of ${card.plenty.join(", ")} in store` : "no caravan has carried its goods out lately"}.</p>
      <p>Buys: {card.buys.length ? tradeText(card.buys, "from") : card.short.length ? `short of ${card.short.join(", ")}` : "no caravan has brought it goods lately"}.</p>
      {#if card.sells.length && card.short.length}<p>Short of: {card.short.join(", ")}.</p>{/if}
      <p>Building now: {card.building.join(", ") || "nothing"}.</p>
      <p>{#if card.treasury != null}Treasury: {card.treasury} coin.{/if}{#if card.starved} {card.starved} {card.starved === 1 ? "person" : "people"} starved in the last ten years.{/if}</p>
      <p><strong>Today</strong></p>
      {#each today as t}<p class="note">{t.day === rt.state.snap.day ? "Today" : "Yesterday"}: {t.text}.</p>{:else}<p class="note">Nothing has happened here today or yesterday.</p>{/each}
      {#if card.recent.length}
        <p><strong>Lately</strong></p>
        {#each card.recent as r}<p class="note">Year {r.year}: {r.text}</p>{/each}
      {:else}<p class="note">Nothing big has happened here in the last ten years.</p>{/if}
      <p class="note">Units are counted from caravans in the last ten years.</p>
    {/if}

    {#if tab === "people" && card}
      <p class="note">{residents.length} people live in {card.name} now. Pick one to read their story, follow them or see through their eyes.</p>
      <div class="lives">
        {#each residents as r (r.id)}
          <button class="theme-control life-row" type="button" onclick={() => goto(r.id)}><span class="town-name">{r.name}</span><span class="note">{r.who.startsWith(`${r.name}, `) ? r.who.slice(r.name.length + 2) : r.who}, {r.now}</span></button>
        {/each}
      </div>
    {/if}

    {#if tab === "chronicle" && card}
      {#if !chronicle}<p class="note">Reading the town's records.</p>
      {:else}
        {#each chronicle.slice(0, yearsShown) as y, i (y.year)}
          <p><strong>{i === 0 ? `This year (Year ${y.year})` : `Year ${y.year}`}</strong> <span class="note">{y.births} born, {y.deaths} died, {y.marriages} wed</span></p>
          {#each y.items as item}<p class="note">{item.text}.</p>{/each}
        {/each}
        {#if yearsShown < chronicle.length}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => { yearsShown += PAGE_YEARS; }}>Older years</button>{/if}
      {/if}
    {/if}

    {#if tab === "lives"}
      {#if !lives}<p class="note">Reading the records of everyone who ever lived here.</p>
      {:else}
        <div class="lives-head">
        <div class="joined-controls">
          {#each ORDERS as [id, label]}<button class="theme-control" class:active={order === id} aria-pressed={order === id} type="button" use:squares={{min: 4}} onclick={() => { order = id; shown = PAGE_LIVES; }}>{label}</button>{/each}
          <button class="theme-control" class:active={everyone} aria-pressed={everyone} type="button" use:squares={{min: 3}} onclick={() => { everyone = !everyone; shown = PAGE_LIVES; }}>Everyone</button>
        </div>
        <p class="note">{lives.length} {everyone ? "lives with events" : "notable lives"} of {allLives.length}</p>
        <ul class="legend" aria-label="Colours">{#each TAGS as [tag, meaning]}<li title={meaning}><i class="tag-chip" style:background={`var(--tag-${tag})`}></i><span class="note">{tag}</span></li>{/each}</ul>
        </div>
        <div class="lives" role="table" aria-label="Lives">
          <div class="life-head note" role="row"><span role="columnheader">Name</span><span role="columnheader">Who, where, death</span><span role="columnheader">Why</span></div>
          {#each lives.slice(0, shown) as l (l.id)}
            <button class="theme-control life-row" role="row" type="button" onclick={() => goto(l.id)}>
              <span class="town-name" role="cell">{l.name}</span>
              <span class="note" role="cell">{l.summary}</span>
              <span class="note" role="cell">{#each l.tags as tag}<i class="tag-chip" style:background={`var(--tag-${tag})`} title={tag}></i>{/each}{order === "drama" && l.dramaWhy ? l.dramaWhy : tagsText(l.tags)}</span>
            </button>
          {/each}
        </div>
        {#if shown < lives.length}<button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => { shown += PAGE_LIVES; }}>More</button>{/if}
        <div class="scroll-cue" aria-hidden="true"></div>
      {/if}
    {/if}

    {#if tab === "person"}
      <div class="person-bar joined-controls">
        <button class="theme-control" type="button" use:squares={{min: 3}} onclick={back}><iconify-icon icon="mdi:arrow-left"></iconify-icon>Back</button>
        {#if story?.alive}
          <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => follow("orbit")}><iconify-icon icon="mdi:walk"></iconify-icon>Follow</button>
          <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => follow("eye")}><iconify-icon icon="mdi:eye"></iconify-icon>Eyes</button>
        {/if}
      </div>
      <StoryLines {story} onperson={goto} />
    {/if}
  </div>
</Modal>

<style>
  :global(.modal .body:has(.story-body)) { overflow-y: auto; }
  :global(:root body .modal[open]:has(.story-body)) { height: calc(var(--modal-viewport-height, 100vh) - 2 * var(--bar-clearance)); } /* the window is as tall as the space allows on every page: its buttons stay where they are when the page changes */
  :global(.modal:has(.story-body) footer) { flex-wrap: wrap; } /* a phone-wide window: Done and the tabs go on a second row instead of off the edge */  /* a short window scrolls the card instead of cutting it off */
  :global(:root) { --tag-crime: var(--hud-meter-health); --tag-loss: var(--hud-meter-breath); --tag-love: var(--hud-meter-mana); --tag-feat: var(--accent); --tag-trade: var(--hud-meter-hunger); --lives-name-squares: 5; --lives-row-squares: 2; }
  .town-list { display: flex; flex-wrap: wrap; gap: var(--space-medium); margin-bottom: var(--space-large); }
  /* the lives: a strict grid of name | who, where, death | why; every row is whole squares tall and shares one line with the next; long text is cut at two lines (the whole life is one click away) */
  .lives { display: grid; grid-template-columns: calc(var(--lives-name-squares) * var(--toolbar-height)) minmax(0, 1fr) minmax(0, 1fr); margin-bottom: var(--space-large); }
  .life-head, .life-row { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; align-items: center; column-gap: var(--space-medium); padding-inline: var(--space-medium); text-align: left; }
  .lives { border: var(--line-width) solid var(--line); } /* one frame round the table; its rows are separated by one line each, no box inside a box */
  .life-head { height: var(--toolbar-height); border-bottom: var(--line-width) solid var(--line); }
  .lives .life-row.theme-control { border: var(--zero); box-shadow: none; background: transparent; border-bottom: var(--line-width) solid var(--line); }
  .lives .life-row.theme-control:last-of-type { border-bottom: var(--zero); }
  .lives .life-row.theme-control:hover { background: var(--raised); }
  .life-row { height: calc(var(--lives-row-squares) * var(--toolbar-height)); }
  .life-row > span { overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
  .lives-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-medium) var(--space-large); } /* the count, the order buttons and the legend share one row: the table gets the height */
  .legend { display: flex; flex-wrap: nowrap; gap: var(--space-medium) var(--space-large); margin: var(--zero); padding: var(--zero); list-style: none; }
  .legend li { display: flex; align-items: center; gap: var(--space-small); }
  .tag-chip { display: inline-block; flex: none; width: var(--space-medium); height: var(--space-medium); margin-right: var(--space-small); box-shadow: 0 0 0 var(--line-width) var(--strong-line); }
  .scroll-cue { position: sticky; bottom: calc(-1 * var(--space-large)); height: var(--toolbar-height); margin-top: calc(-1 * var(--toolbar-height)); background: linear-gradient(to bottom, transparent, var(--panel)); pointer-events: none; } /* the list goes on below: the last visible row fades */
  .town-row { display: inline-flex; align-items: center; gap: var(--space-medium); width: auto; padding-inline: var(--space-large); }
  .chip { flex: none; width: var(--space-large); height: var(--space-large); box-shadow: 0 0 0 var(--line-width) var(--strong-line); }
  .town-name { color: var(--text); }
  .note { color: var(--muted); font-size: var(--font-size-small); }
  .person-bar { margin-bottom: var(--space-large); }
</style>
