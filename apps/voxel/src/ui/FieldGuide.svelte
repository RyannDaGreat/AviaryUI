<!-- The Field Guide (a page of the pack): a picture grid of every item, block, creature, vehicle, place and shop, with a search box that knows common names. Open an entry to see a picture,
     one line, what it is USED FOR and how to GET it (each line opens the entry it names), a Locate button that guides you to the nearest one, and the marks (seen, met, caught).
     The old sightings pages (creatures, plants, passport, ...) are the Journal tab (Journal.svelte). The grid draws only the rows in view (game/guide/virtual.js). -->
<script>
  import {onMount} from "svelte";
  import GuidePic from "./GuidePic.svelte";
  import Journal from "./Journal.svelte";
  import {guide, TABS, CHIP_ICONS} from "../game/guide/entries.js";
  import {SEEN, MET, CAUGHT, marksFor} from "../game/guide/marks.js";
  import {windowOf, columnsFor} from "../game/guide/virtual.js";
  import {rankTargets} from "../game/warp/rank.js";
  import {nav} from "./guidenav.svelte.js";

  let {game, sheet, onclose = () => {}} = $props();
  /** Rows drawn above and below the view of the grid, so a fast scroll shows no blank. */
  const OVERSCAN_ROWS = 2;
  const g = guide(), marks = $derived(game.sundries.guide.marks);
  /** The searchable form of each page, made once: the entry's name, common names, group and line. */
  const targets = Object.fromEntries(TABS.map(t => [t.id, g.byTab[t.id].map(e => ({id: e.id, label: e.name, tags: e.tags, group: e.group, blurb: e.desc, entry: e}))]));
  const loc = game.locator, known = new Map(loc.targets().map(t => [t.id, t]));

  let tab = $state("items"), query = $state(""), openId = $state(null), note = $state(""), words = $state(null);  // words: the sign record of the person or vehicle the entry was opened on (the Look closer key), shown with a Read button
  let scrollTop = $state(0), viewWidth = $state(0), viewHeight = $state(0), tilePx = $state(0), gapPx = $state(0), probe;
  const journal = $derived(tab === "journal");
  const list = $derived(journal ? [] : rankTargets(targets[tab], query).map(t => t.entry));
  const columns = $derived(columnsFor(viewWidth, tilePx, gapPx));
  const win = $derived(windowOf(list.length, columns, tileRowPx, scrollTop, viewHeight, OVERSCAN_ROWS));
  let tileRowPx = $state(1);
  const shown = $derived(list.slice(win.first, win.end));
  const open = $derived(openId ? g.byId.get(openId) : null);
  const bits = id => marks.get(id);

  onMount(() => {
    const read = token => { probe.style.width = `var(${token})`; return probe.getBoundingClientRect().width; };
    const measure = () => { tilePx = read("--guide-tile"); gapPx = read("--space-medium"); tileRowPx = read("--guide-tile-height") + gapPx; };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  });

  /** Command. Shows an entry asked for from outside (the U key): on its own page, search cleared. */
  $effect(() => {
    void nav.serial;
    if (nav.pending && nav.id && g.byId.has(nav.id)) { const e = g.byId.get(nav.id); tab = e.tab; query = ""; openId = e.id; words = nav.sign; nav.pending = false; }
  });
  /** Command. Opens the Journal tab when the notebook item asks for it (guidenav.svelte.js showJournal). */
  $effect(() => { void nav.journalSerial; if (nav.journalPending) { tab = "journal"; nav.journalPending = false; } });
  /** Command. Opens a page: the search stays, the scroll goes to the top. */
  function show(id) { tab = id; scrollTop = 0; openId = null; words = null; }
  /** Command. Opens the entry a line names (a line of the open entry is a link). */
  function follow(id) { const e = g.byId.get(id); if (e) { tab = e.tab; query = ""; openId = id; words = null; } }
  /** Command. Starts the guide to the nearest instance of a locator target; says so when the world has none of it. */
  function locate(id) {
    const target = known.get(id);
    if (!target) { note = "Not in this world."; return; }
    loc.guide(target); onclose();
  }
</script>

<div class="guide2">
  <span class="probe" bind:this={probe} aria-hidden="true"></span>
  <div class="guide-tabs" role="tablist" aria-label="Field Guide pages">
    {#each TABS as t (t.id)}
      <button class="theme-control guide-tab" class:active={tab === t.id} role="tab" aria-selected={tab === t.id} type="button" title={t.label} aria-label={t.label} onclick={() => show(t.id)}><iconify-icon icon={t.icon}></iconify-icon></button>
    {/each}
    <button class="theme-control guide-tab" class:active={journal} role="tab" aria-selected={journal} type="button" title="Journal" aria-label="Journal" onclick={() => show("journal")}><iconify-icon icon="mdi:book-open-page-variant"></iconify-icon></button>
    {#if !journal}<div class="search-row"><input placeholder="Find..." aria-label="Find in the Field Guide" bind:value={query} oninput={() => { scrollTop = 0; }} /><iconify-icon icon="mdi:magnify"></iconify-icon></div>{/if}
  </div>
  {#if journal}
    <Journal {game} {sheet} />
  {:else}
    <div class="guide-body">
      <div class="grid-view" bind:clientWidth={viewWidth} bind:clientHeight={viewHeight} onscroll={e => { scrollTop = e.currentTarget.scrollTop; }}>
        <div class="grid-space" style:height="{win.height}px">
          <div class="grid" style:transform="translateY({win.top}px)" style:grid-template-columns="repeat({columns}, var(--guide-tile))">
            {#each shown as e (e.id)}
              <button class="theme-control tile" class:selected={openId === e.id} type="button" title={e.name} onclick={() => { openId = e.id; note = ""; words = null; }}>
                <GuidePic pic={e.pic} {sheet} {game} name={e.name} />
                <span class="tile-name">{e.name}</span>
                <span class="dots">{#each [SEEN, MET, CAUGHT] as b}{#if marksFor(e.id) & b}<i class:on={bits(e.id) & b}></i>{/if}{/each}</span>
              </button>
            {/each}
          </div>
        </div>
        {#if !list.length}<p class="note">Nothing found. Try another word.</p>{/if}
      </div>
      <div class="detail" aria-live="polite">
        {#if open}
          <div class="detail-head">
            <GuidePic pic={open.pic} {sheet} {game} big name={open.name} />
            <div class="detail-title"><strong>{open.name}</strong><span class="note">{open.desc}</span>
              <span class="dots big">{#each [SEEN, MET, CAUGHT] as b}{#if marksFor(open.id) & b}<i class:on={bits(open.id) & b}></i>{/if}{/each}</span></div>
          </div>
          {#if words}
            <div class="words"><span class="note">It says</span><strong>{words.lines.join(" / ")}</strong>
              <button class="theme-control primary" type="button" onclick={() => game.emit("read-sign", words)}><iconify-icon icon="mdi:eye"></iconify-icon>Read</button></div>
          {/if}
          {#if open.locate}<button class="theme-control primary locate-btn" type="button" onclick={() => locate(open.locate)}><iconify-icon icon="mdi:map-search"></iconify-icon>Find it</button>{/if}
          {#if note}<p class="note" role="status">{note}</p>{/if}
          {#each [["Used for", open.used], ["Get it", open.get]] as [title, chips]}
            <div class="section-title">{title}</div>
            {#if chips.length}
              <div class="chips">
                {#each chips as c}
                  <div class="chip" title={c.note ? `${c.label}. ${c.note}` : c.label}>
                    <span class="chip-icon"><iconify-icon icon={CHIP_ICONS[c.kind]}></iconify-icon></span>
                    {#each c.pics as p}
                      {#if p.to}<button class="chip-pic" type="button" aria-label={p.name ?? c.label} onclick={() => follow(p.to)}><GuidePic pic={p} {sheet} {game} />{#if p.n}<span class="count">{p.n}</span>{/if}</button>
                      {:else}<span class="chip-pic"><GuidePic pic={p} {sheet} {game} /></span>{/if}
                    {/each}
                    <span class="chip-text"><span>{c.label}</span>{#if c.note}<span class="note">{c.note}</span>{/if}</span>
                    {#if c.locate && known.has(c.locate)}<button class="theme-control icon-button" type="button" aria-label="Find {c.label}" title="Find it" onclick={() => locate(c.locate)}><iconify-icon icon="mdi:map-search"></iconify-icon></button>{/if}
                  </div>
                {/each}
              </div>
            {:else}<p class="note">None.</p>{/if}
          {/each}
          {#if open.creativeOnly}<p class="note">Creative menu only for now.</p>{/if}
        {:else}<p class="note">Pick a picture.</p>{/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .guide2 { display: flex; flex-direction: column; gap: var(--space-medium); flex: 1; min-height: var(--zero); }
  .probe { position: absolute; visibility: hidden; height: var(--zero); }
  .guide-tabs { display: flex; flex-wrap: wrap; gap: var(--space-medium); }
  .guide-tabs { align-items: center; }
  .guide-tabs .search-row { flex: 1; width: auto; min-width: calc(6 * var(--toolbar-height)); }
  .guide-tab { display: inline-flex; align-items: center; gap: var(--space-medium); }
  .guide-body { display: flex; gap: var(--space-large); flex: 1; min-height: calc(8 * var(--toolbar-height)); }
  .grid-view { flex: 1; overflow: auto; min-width: var(--zero); position: relative; }
  .grid-space { position: relative; }
  .grid { display: grid; gap: var(--space-medium); align-content: start; }
  .tile { display: flex; flex-direction: column; align-items: center; justify-content: space-between; width: var(--guide-tile); height: var(--guide-tile-height); padding: var(--space-medium); position: relative; }
  .tile-name { font-size: var(--font-small, 0.8em); text-align: center; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; max-width: var(--full); line-height: 1.2; }
  .tile.selected { outline: var(--line-width) solid var(--accent, currentColor); }
  .dots { display: flex; gap: var(--space-small, 2px); min-height: var(--space-medium); }
  .dots i { width: var(--guide-mark); height: var(--guide-mark); border-radius: var(--full); background: var(--accent, currentColor); opacity: var(--guide-off); }
  .dots i.on { opacity: 1; }
  .detail { width: var(--guide-detail-width); overflow: auto; display: flex; flex-direction: column; gap: var(--space-medium); flex: none; }
  .detail-head { display: flex; gap: var(--space-medium); align-items: center; }
  .detail-title { display: flex; flex-direction: column; gap: var(--space-medium); }
  .words { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-medium); padding: var(--space-medium); background: var(--panel); box-shadow: var(--sunken-bevel); }
  .words strong { flex: 1; min-width: var(--zero); }
  .locate-btn { align-self: flex-start; display: inline-flex; gap: var(--space-medium); align-items: center; }
  .chips { display: flex; flex-direction: column; gap: var(--space-medium); }
  .chip { display: flex; align-items: center; gap: var(--space-medium); padding: var(--space-medium); background: var(--panel); box-shadow: var(--sunken-bevel); }
  .chip-icon { font-size: var(--guide-mark); opacity: var(--guide-off); flex: none; }
  .chip-pic { position: relative; display: inline-flex; background: none; border: var(--zero); padding: var(--zero); }
  .chip-pic :global(.pic) { width: var(--guide-chip-pic); height: var(--guide-chip-pic); font-size: var(--guide-chip-pic); }
  .count { position: absolute; right: var(--zero); bottom: var(--zero); background: var(--panel); font-size: var(--font-small, 0.8em); }
  .chip-text { display: flex; flex-direction: column; flex: 1; min-width: var(--zero); }
</style>
