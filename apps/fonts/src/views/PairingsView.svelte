<!--
  PairingsView: pick a heading font and a body font and see them on a magazine page. The list on the left suggests body fonts for the
  chosen heading (scored by lib/pairing.js) and lists classic pairs; one click applies a pair. Shuffle tries a random suggestion.
-->
<script>
  import SearchableDropdown from "../aviary/svelte/SearchableDropdown.svelte";
  import SplitPane from "../aviary/svelte/SplitPane.svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import MagazinePage from "./MagazinePage.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app} from "../state.svelte.js";
  import {CLASSIC_PAIRS, suggestBodies} from "../lib/pairing.js";
  import {cssStack, ensureBest} from "../lib/fontload.js";

  const LIST_SPLIT = 0.3;
  const SUGGESTION_COUNT = 14;
  const SHUFFLE_POOL = 24;  // shuffle picks among this many of the best suggestions
  const PALETTES = [{value: "paper", label: "Paper"}, {value: "night", label: "Night"}, {value: "sea", label: "Sea"}];
  const families = app.catalogue.families;
  const items = families.map(entry => ({value: entry.id, label: entry.name}));
  let tab = $state("suggest"), palette = $state("paper");

  const heading = $derived(app.catalogue.byId.get(app.pairing.heading));
  const body = $derived(app.catalogue.byId.get(app.pairing.body));
  const suggestions = $derived(suggestBodies(heading, families, SUGGESTION_COUNT));
  const classics = CLASSIC_PAIRS.map(([h, b]) => [app.catalogue.byId.get(h), app.catalogue.byId.get(b)]).filter(([h, b]) => h && b);
  const rows = $derived(tab === "suggest" ? suggestions.map(each => [heading, each]) : classics);

  /** Command. Applies a pair. */
  const apply = (h, b) => { app.pairing.heading = h.id; app.pairing.body = b.id; };
  /** Command. Swaps heading and body. */
  const swap = () => { [app.pairing.heading, app.pairing.body] = [app.pairing.body, app.pairing.heading]; };
  /** Command. Picks a random body among the best suggestions for the current heading. */
  const shuffle = () => { const pool = suggestBodies(heading, families, SHUFFLE_POOL); app.pairing.body = pool[Math.floor(Math.random() * pool.length)].id; };
  /** Svelte action. Loads both fonts of a list row when it is built. */
  function load(node, pair) { for (const entry of pair) ensureBest(entry, 400, false); }
</script>

<div class="pairings">
  <SplitPane orientation="horizontal" splits={[LIST_SPLIT]} minPanePx={280}>
    {#snippet children(pane)}
      {#if pane === 0}
        <section class="list" aria-label="Pairing suggestions">
          <div class="theme-toolbar">
            <button class="theme-control theme-tab flex" class:active={tab === "suggest"} type="button" aria-pressed={tab === "suggest"} onclick={() => { tab = "suggest"; }}>For this heading</button>
            <button class="theme-control theme-tab flex" class:active={tab === "classic"} type="button" aria-pressed={tab === "classic"} onclick={() => { tab = "classic"; }}>Classic pairs</button>
          </div>
          <div class="rows">
            {#each rows as pair (pair[0].id + pair[1].id)}
              <button class="pair" class:current={pair[0].id === heading.id && pair[1].id === body.id} type="button" use:load={pair} onclick={() => apply(pair[0], pair[1])}>
                <span class="head" style:font-family={cssStack(pair[0])}>Winter on the Ice</span>
                <span class="text" style:font-family={cssStack(pair[1])}>Quiet type does most of the work on the page.</span>
                <span class="names">{pair[0].name} + {pair[1].name}</span>
              </button>
            {/each}
          </div>
        </section>
      {:else}
        <section class="board" aria-label="Magazine page">
          <div class="theme-toolbar" aria-label="Pairing bar">
            <span class="bar-label joined-control sq-3">Heading</span>
            <div class="bar-slot bar-dropdown"><SearchableDropdown label="Heading font" {items} value={heading.id} searchPlaceholder="Find family" onchange={id => { app.pairing.heading = id; }} /></div>
            <button class="icon-button theme-control" type="button" aria-label="Swap fonts" onclick={swap}><iconify-icon icon="mdi:swap-horizontal"></iconify-icon></button>
            <span class="bar-label joined-control sq-3">Body</span>
            <div class="bar-slot bar-dropdown"><SearchableDropdown label="Body font" {items} value={body.id} searchPlaceholder="Find family" onchange={id => { app.pairing.body = id; }} /></div>
            <div class="bar-fill"></div>
            <button class="theme-control" type="button" use:squares={{min: 3}} onclick={shuffle}><iconify-icon icon="mdi:shuffle-variant"></iconify-icon>Shuffle body</button>
            <div class="bar-slot sq-3"><Dropdown items={PALETTES} bind:value={palette} ariaLabel="Page colours" /></div>
          </div>
          <div class="page-scroll"><MagazinePage {heading} {body} {palette} /></div>
        </section>
      {/if}
    {/snippet}
  </SplitPane>
</div>

<style>
  .pairings { position: relative; height: var(--full); }
  .list, .board { display: flex; flex-direction: column; height: var(--full); background: var(--panel); }
  .flex { flex: 1; min-width: var(--zero); justify-content: center; }
  .rows { flex: 1; overflow: auto; }
  .pair { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-small); width: var(--full); padding: var(--space-medium) var(--text-inset); border: var(--zero); border-bottom: var(--line-width) solid var(--line); background: transparent; color: var(--text); text-align: left; cursor: pointer; }
  .pair:hover { background: var(--hover); }
  .pair.current { background: var(--selection); box-shadow: inset var(--space-small) var(--zero) var(--zero) var(--accent); }
  .head { font-size: var(--pair-head-size); line-height: 1.1; }
  .text { font-size: var(--pair-text-size); color: var(--muted); }
  .names { font: var(--font-size-small) var(--font-interface); text-transform: uppercase; color: var(--muted); letter-spacing: var(--letter-spacing); }
  .page-scroll { flex: 1; min-height: var(--zero); overflow: auto; background: var(--canvas); }
</style>
