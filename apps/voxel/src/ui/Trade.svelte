<!--
  The trade window of every trader: gnomes, shopkeepers, caravans, cave folk, astronauts, the Armory. Two panes: a grid of goods (a picture, the pack size
  and the price on each tile; tabs Buy / Sell / Other and a search above it) and, beside it, the detail of the chosen offer with a quantity stepper.
  The balance is always in the header. A tile that cannot be done is dim; the detail says why. Keys: arrows move over the goods, Enter trades once,
  Shift+Enter (or Shift+click on Trade) trades as many as you can, / searches.
-->
<script>
  import {onMount, tick as nextTick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import ItemIcon from "./ItemIcon.svelte";
  import {items, ITEM} from "../game/items.js";
  import {tipFor} from "../game/describe.js";
  import {squares} from "../aviary/bar/squares.js";
  import {itemtip} from "./itemtip.svelte.js";
  import {kindOf, goodOf, moneyOf, labelOf, matches, affordable, tabsOf, gridMove, CURRENCIES} from "./tradeview.js";

  let {game, sheet, offers, shop = null, card = null, readables = [], ontalk = null, onclose} = $props();
  let modal, grid, searchBox;
  let tick = $state(0);       // bumped after every trade so the balance, the reasons and the owned counts are read again
  let query = $state("");
  let pickedTab = $state(null);
  let picked = $state.raw(null);  // the chosen offer (an object of `offers`; raw: a deep proxy would no longer be the same object as the one in `offers`)
  let times = $state(1);      // the quantity stepper
  onMount(() => { modal.open(); });
  export const close = () => modal.close();

  const nameOf = key => items[ITEM[key]].name;
  const held = key => (void tick, game.inventory.count(key));
  /** Query. Why an offer cannot be done now, or "" (shown in the detail: the game's own toast sits behind the window). */
  const problem = o => (void tick, game.tradeProblem(o));

  /** The tabs: All first when there is more than one kind of offer. */
  const tabs = $derived.by(() => { const t = tabsOf(offers); return t.length > 1 ? [[ALL, "All", offers.length], ...t] : t; });
  const tab = $derived(tabs.some(t => t[0] === pickedTab) ? pickedTab : tabs[0]?.[0]);
  /** The offers on show: a search looks through every tab, no search shows the chosen tab. */
  const shown = $derived(offers.filter(o => (query.trim() ? matches(o, query, nameOf) : tab === ALL || kindOf(o) === tab)));
  const current = $derived(shown.includes(picked) ? picked : (shown[0] ?? null));

  const money = $derived(CURRENCIES.find(c => offers.some(o => o.give[0] === c || o.get[0] === c)) ?? "gnome_coin");
  const balance = $derived(held(money));
  const detail = $derived(current && {
    kind: kindOf(current), good: goodOf(current), cash: moneyOf(current), why: problem(current), tag: current.tag, // the tag is read here, after each trade: a satchel counts its packs left (shops/satchel.js)
    info: tipFor(ITEM[goodOf(current)[0]]),
    most: affordable(current, held(current.give[0])), own: held(goodOf(current)[0]),
  });
  /** The quantity stepper applies to plain buys and sells; a job or a swap is done once. */
  const repeatable = $derived(detail && detail.kind !== "other" && current.give[1] > 0);
  const count = $derived(repeatable ? Math.max(1, times) : 1);
  const ALL = "all";
  const VERB = {buy: "Buy", sell: "Sell", other: "Trade"};

  /** Command. Does the offer `n` times, stopping at the first refusal (not enough to pay, a sold-out shelf, a full pack). Returns how many were done. */
  function trade(o, n) {
    let done = 0;
    while (done < n && !game.tradeProblem(o)) {
      if (!game.trade(o)) break;
      if (o.stall) game.alive.jobs.tradeDone(o);
      done++;
    }
    if (!done) game.trade(o); // nothing could be done: the game says why (its own toast)
    tick++;
    return done;
  }
  /** Command. The footer button; Shift does as many as the player can pay. */
  const go = e => trade(current, e?.shiftKey ? Math.max(1, detail.most) : count);
  /** Command. Opens a book of the stall in the note reader. */
  const read = b => game.emit("vg-note", b);

  /** Command. Arrow keys move the choice over the tiles (ArrowDown in the search box enters them); Enter on a tile or the quantity trades. Choosing a tile moves the keyboard focus with it. */
  async function onkey(e) {
    const inSearch = e.target === searchBox;
    if (e.key === "Enter" && e.target.closest(".good, .stepper input")) { if (current && !problem(current)) { e.preventDefault(); go(e); } return; }
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(e.key) || !shown.length || e.target.closest(".stepper") || (inSearch && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const tiles = [...grid.querySelectorAll(".good:not(.book)")];
    const next = inSearch ? 0 : gridMove(tiles.map(t => t.offsetTop), tiles.map(t => t.offsetLeft), Math.max(0, shown.indexOf(current)), e.key);
    choose(shown[next]);
    await nextTick();
    grid.querySelectorAll(".good:not(.book)")[next]?.focus();
  }
  /** Command. "/" jumps to the search box. */
  const onwindowkey = e => { if (e.key === "/" && e.target !== searchBox) { e.preventDefault(); searchBox.focus(); } };
  const choose = o => { picked = o; times = 1; };
</script>

<svelte:window onkeydown={onwindowkey} />
<Modal bind:this={modal} title={shop ?? "Trade with a gnome"} class="trade-window" cancel="Done" {onclose}>
  <div class="trade" role="presentation" onkeydown={onkey}>
    <header class="trade-top">
      <strong>{card?.title ?? shop ?? "Gnome"}</strong>
      {#if offers.length}
        {#if tabs.length > 1 && !query.trim()}
          <div class="trade-tabs joined-controls" role="tablist" aria-label="What to trade">
            {#each tabs as [kind, label, n]}
              <button class="theme-control" class:active={kind === tab} type="button" role="tab" aria-selected={kind === tab} use:squares={{min: 2}} onclick={() => { pickedTab = kind; picked = null; times = 1; }}>{label} {n}</button>
            {/each}
          </div>
        {/if}
        <input class="trade-search" placeholder="Search (/)" aria-label="Search goods" bind:value={query} bind:this={searchBox} />
      {:else}<span class="grow"></span>{/if}
      <span class="purse" title={`You have ${balance} ${nameOf(money)}`} aria-label={`You have ${balance} ${nameOf(money)}`} use:itemtip={ITEM[money]}><ItemIcon {sheet} id={ITEM[money]} />{balance} {nameOf(money)}</span>
    </header>
    <div class="trade-panes">
      {#if offers.length}
        <div class="trade-goods" bind:this={grid} role="listbox" aria-label="Goods">
          {#each shown as o (o)}
            {@const good = goodOf(o)}{@const cash = moneyOf(o)}{@const why = problem(o)}{@const id = ITEM[good[0]]}
            <button class="good" class:selected={o === current} class:dim={!!why} class:sell={kindOf(o) === "sell"} type="button" role="option" aria-selected={o === current} tabindex={o === current ? 0 : -1}
              aria-label={`${labelOf(o, nameOf)} x${good[1]}, ${cash ? `${cash.sign}${cash.n} ${nameOf(cash.key)}` : "swap"}${why ? `. ${why}` : ""}`} use:itemtip={id}
              onclick={() => choose(o)} onfocus={() => { if (picked !== o) choose(o); }} ondblclick={e => { choose(o); if (!why) go(e); }}>
              <ItemIcon {sheet} id={id} />
              {#if good[1] > 1}<span class="count">x{good[1]}</span>{/if}
              <span class="name">{labelOf(o, nameOf)}</span>
              <span class="price">{#if cash}{cash.sign}{cash.n}<ItemIcon {sheet} id={ITEM[cash.key]} />{:else if o.give[1] > 0}{o.give[1]}<ItemIcon {sheet} id={ITEM[o.give[0]]} />{:else}Task{/if}</span>
            </button>
          {:else}
            <p class="note">Nothing here matches "{query}".</p>
          {/each}
          {#each readables as b}
            <button class="good book" type="button" aria-label={`Read ${b.title}`} onclick={() => read(b)}><iconify-icon icon="mdi:book-open-page-variant"></iconify-icon><span class="price">{b.title}</span></button>
          {/each}
        </div>
      {/if}
      <aside class="trade-detail" aria-live="polite">
        {#if detail}
          {@const [goodKey, goodN] = detail.good}
          <div class="pick"><ItemIcon {sheet} id={ITEM[goodKey]} /><div><strong>{labelOf(current, nameOf)}{goodN > 1 && detail.kind !== "other" ? ` x${goodN}` : ""}</strong>{#if detail.tag && labelOf(current, nameOf) !== detail.tag}<p class="note">{detail.tag}</p>{/if}</div></div>
          {#if detail.info.desc}<p class="note">{detail.info.desc}</p>{/if}
          <p class="deal">
            {#if detail.cash}{detail.cash.sign ? "You are paid" : "Price"} <span class="purse"><ItemIcon {sheet} id={ITEM[detail.cash.key]} />{detail.cash.n * count}</span>
            {:else}You hand over {current.give[1]} {nameOf(current.give[0])}{/if}
            {#if detail.kind !== "other" && count > 1}<span class="note">for {goodN * count} in all</span>{/if}
          </p>
          {#if detail.kind !== "other" || current.left !== undefined}<p class="note">{detail.kind !== "other" ? `You have ${detail.own} ${nameOf(goodKey)}` : ""}{#if current.left !== undefined}{detail.kind !== "other" ? ". " : ""}{current.left} on the stall{/if}</p>{/if}
          {#if repeatable}
            <div class="stepper joined-controls" aria-label="How many">
              <button class="theme-control" type="button" use:squares={{min: 1}} disabled={times <= 1} aria-label="Fewer" onclick={() => times = Math.max(1, times - 1)}>-</button>
              <input type="number" min="1" aria-label="How many times" bind:value={times} />
              <button class="theme-control" type="button" use:squares={{min: 1}} aria-label="More" onclick={() => times = Math.max(1, times) + 1}>+</button>
              <button class="theme-control" type="button" use:squares={{min: 2}} disabled={detail.most < 1} onclick={() => times = detail.most}>Max</button>
            </div>
          {/if}
          {#if detail.why}<p class="note error-text trade-why">{detail.why}</p>{/if}
        {:else if !offers.length}
          <p class="note">Nothing to trade.</p>
        {/if}
        {#if card}{#each card.lines as line}<p class="note">{line}</p>{/each}{/if}
      </aside>
    </div>
  </div>
  {#snippet actions()}
    {#if ontalk}<button class="theme-control" type="button" use:squares={{min: 2}} onclick={ontalk}>Talk</button>{/if}
    {#if current}<button class="theme-control primary" type="button" use:squares={{min: 2}} disabled={!!detail?.why} onclick={go}>{VERB[detail.kind]}{count > 1 ? ` ${count}` : ""}</button>{/if}
  {/snippet}
</Modal>
