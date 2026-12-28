<!-- The Journal (a page of the Field Guide, ui/FieldGuide.svelte): every creature and plant, a "?" until you first see it, then its picture, line and facts; every underground biome, a "?" until you first stand in it; and the Passport, one stamp per region you have stood in (game/sundries/fieldguide.js). -->
<script>
  import ItemIcon from "./ItemIcon.svelte";
  import {ITEM, items} from "../game/items.js";
  import {itemDesc} from "../game/describe.js";
  import {creatureEntry, weaponEntry, rarityPageLines, stampCounts, matchesWords} from "../game/sundries/fieldguide.js";
  import {BIOMES} from "../game/biomes.js";
  import {creaturePortrait} from "../game/sundries/portrait.js";
  import {GUNS} from "../game/military/data.js";
  import Notebook from "./Notebook.svelte";
  import {LEVEL_IDS} from "../game/liminal/guide/levels.js";
  import {nav} from "./guidenav.svelte.js";

  let {game, sheet} = $props();
  /** Whether the Wanderer's Notebook page is shown: only once a level of the Backrooms has been reached (game/liminal/guide/notebook.js). */
  const backrooms = $derived(game.ages.notebook.levels.size > 0);
  const guide = $derived(game.sundries.guide);
  /** The sections made of pages with a blurb and plain facts (plague/guide.js, dungeons/guide.js, deep/folk/guide.js). */
  let section = $state(nav.journal === "backrooms" && game.ages.notebook.levels.size > 0 ? "backrooms" : "creatures"); // the notebook item opens the Journal on its page (guidenav.svelte.js showJournal)
  const PAGE_SECTIONS = ["plague", "dungeons", "folk", "books", "lights"];
  /** The lights page is open from the start: it says where to get each light, so it is not hidden behind a "?" (flashlights/guide.js). */
  const OPEN_SECTIONS = ["lights"];
  const isKnown = (key) => OPEN_SECTIONS.includes(section) || seen.has(key);
  let picked = $state(null);
  /** Whether the weapons section shows the "Rarity and perks" page instead of a weapon. */
  let rarityPage = $state(false);
  const passport = $derived(section === "passport");
  const list = $derived(guide.entries[section] ?? []);
  const seen = $derived(guide[section] ?? new Map());
  /** The stamps, the newest first (the map is in the order visited), each with the colour and name of its biome. */
  const stamps = $derived([...guide.stamps.values()].reverse().map(s => ({...s, biomeName: BIOMES.find(b => b.key === s.biome)?.name ?? s.biome, color: BIOMES.find(b => b.key === s.biome)?.color})));
  const counts = $derived(stampCounts(guide.stamps.values()));
  let stampQuery = $state("");
  /** The stamps that match the search box (name, biome, size or world), still newest first. */
  const shown = $derived(stamps.filter(s => matchesWords(`${s.name} ${s.biomeName} ${s.size} ${s.world}`, stampQuery)));
  const focus = $derived(list.find(e => e.key === picked && isKnown(e.key)) ?? list.find(e => isKnown(e.key)) ?? null);
  const where = $derived(focus ? seen.get(focus.key) : null);
  const info = $derived(focus && section === "creatures" ? creatureEntry(focus.key) : focus && section === "weapons" ? weaponEntry(focus.key) : focus && PAGE_SECTIONS.includes(section) ? {facts: focus.facts} : null);
  /** The military gun key of the picked weapon (null for blades, flares and thrown weapons). */
  const gunKey = $derived(focus && section === "weapons" && GUNS[items[ITEM[focus.key]].gun] ? items[ITEM[focus.key]].gun : null);
  const levelLine = $derived(gunKey ? `Level ${game.military.guns.levels.level(gunKey)}` : null);
  /** The mastery challenges of the picked gun, with progress (weapons/mastery.js). */
  const masteryLines = $derived(gunKey ? game.military.guns.mastery.lines(gunKey) : []);

  /** Command. Shows one section and clears the pick. */
  function show(s) { section = s; picked = null; rarityPage = false; }
  /** Command. The notebook item asks for its page (guidenav.svelte.js showJournal) while the Journal is already open. */
  $effect(() => { void nav.journalSerial; if (nav.journal === "backrooms" && backrooms) show("backrooms"); });
</script>

<div class="guide">
  <div class="guide-tabs">
    <button class="theme-control" class:active={section === "creatures"} aria-pressed={section === "creatures"} type="button" onclick={() => show("creatures")}>Creatures {guide.creatures.size} / {guide.entries.creatures.length}</button>
    <button class="theme-control" class:active={section === "plants"} aria-pressed={section === "plants"} type="button" onclick={() => show("plants")}>Plants {guide.plants.size} / {guide.entries.plants.length}</button>
    <button class="theme-control" class:active={section === "weapons"} aria-pressed={section === "weapons"} type="button" onclick={() => show("weapons")}>Weapons {guide.weapons.size} / {guide.entries.weapons.length}</button>
    <button class="theme-control" class:active={section === "plague"} aria-pressed={section === "plague"} type="button" onclick={() => show("plague")}>Plague {guide.plague.size} / {guide.entries.plague.length}</button>
    <button class="theme-control" class:active={section === "dungeons"} aria-pressed={section === "dungeons"} type="button" onclick={() => show("dungeons")}>Dungeons {guide.dungeons.size} / {guide.entries.dungeons.length}</button>
    <button class="theme-control" class:active={section === "folk"} aria-pressed={section === "folk"} type="button" onclick={() => show("folk")}>Cave folk {guide.folk.size} / {guide.entries.folk.length}</button>
    <button class="theme-control" class:active={section === "books"} aria-pressed={section === "books"} type="button" onclick={() => show("books")}>Books {guide.books.size} / {guide.entries.books.length}</button>
    <button class="theme-control" class:active={section === "lights"} aria-pressed={section === "lights"} type="button" onclick={() => show("lights")}>Lights {guide.lights.size} / {guide.entries.lights.length}</button>
    <button class="theme-control" class:active={section === "landmarks"} aria-pressed={section === "landmarks"} type="button" onclick={() => show("landmarks")}>Landmarks {guide.landmarks.size} / {guide.entries.landmarks.length}</button>
    <button class="theme-control" class:active={section === "places"} aria-pressed={section === "places"} type="button" onclick={() => show("places")}>Places {guide.places.size} / {guide.entries.places.length}</button>
    <button class="theme-control" class:active={passport} aria-pressed={passport} type="button" onclick={() => show("passport")}>Passport {guide.stamps.size}</button>
    {#if backrooms}<button class="theme-control" class:active={section === "backrooms"} aria-pressed={section === "backrooms"} type="button" onclick={() => show("backrooms")}>Backrooms {game.ages.notebook.levels.size} / {LEVEL_IDS.length}</button>{/if}
  </div>
  {#if section === "backrooms"}
    <Notebook {game} />
  {:else if passport}
    <p class="note" aria-live="polite">{#if stamps.length}{counts.map(([size, n]) => `${n} ${size}`).join(", ")}. A stamp is added the first time you stand in a region.{#if stampQuery.trim()}{" "}Showing {shown.length} of {stamps.length}.{/if}{:else}No stamps yet. Walk into a new region and it is stamped here.{/if}</p>
    {#if stamps.length}<div class="search-row"><input placeholder="Find a stamp by name, biome, size or world" aria-label="Find a stamp" bind:value={stampQuery} /></div>{/if}
    <div class="stamps" role="list" aria-label="Passport stamps">
      {#each shown as s}
        <div class="stamp" role="listitem" style:--stamp-color={s.color}>
          <strong>{s.name}</strong>
          <span class="note">{s.biomeName}, {s.size}</span>
          <span class="note">{s.world === "home" ? "" : `${s.world}, `}day {s.day + 1}</span>
        </div>
      {/each}
    </div>
  {:else}
  <div class="craft">
    <div class="craft-list" role="group" aria-label="Field Guide entries">
      {#if section === "weapons"}<button class="recipe-row" class:selected={rarityPage} type="button" onclick={() => rarityPage = true}><span class="name">Rarity and perks</span></button>{/if}
      {#each list as e (e.key)}
        {@const known = isKnown(e.key)}
        <button class="recipe-row" class:locked={!known} class:selected={!rarityPage && focus?.key === e.key} type="button" disabled={!known} onclick={() => { picked = e.key; rarityPage = false; }}>
          {#if (section === "plants" || section === "weapons" || PAGE_SECTIONS.includes(section)) && known}<ItemIcon {sheet} id={ITEM[e.icon ?? e.key]} />{:else}<span class="mark">{known ? "" : "?"}</span>{/if}
          <span class="name">{known ? e.name : "Not seen yet"}</span>
        </button>
      {/each}
    </div>
    <div class="recipe-detail" aria-live="polite">
      {#if section === "weapons" && rarityPage}
        <strong>Rarity and perks</strong>
        {#each rarityPageLines(seen) as line}<p>{line}</p>{/each}
      {:else if focus}
        {#if section !== "places" && section !== "landmarks"}<div class="portrait">
          {#if section === "creatures"}<img src={creaturePortrait(game.renderer.gl, focus.key)} alt={focus.name} />
          {:else}<ItemIcon {sheet} id={ITEM[focus.icon ?? focus.key]} />{/if}
        </div>{/if}
        <strong>{focus.name}</strong>
        <p>{section === "creatures" ? info.note : section === "places" || section === "landmarks" || PAGE_SECTIONS.includes(section) ? focus.blurb : itemDesc(ITEM[focus.key])}</p>
        {#if levelLine}<span class="note">{levelLine}</span>{/if}
        {#each masteryLines as line}<span class="note">{line}</span>{/each}
        {#if section === "places"}<span class="note">Underground, {focus.layer} layer</span>{/if}
        {#if info}{#each info.facts as fact}<span class="note">{fact}</span>{/each}{/if}
        {#if where}<span class="note">First seen in {where.region}, day {where.day + 1}</span>{/if}
      {:else}<p class="note">Nothing here yet. Creatures and plants you see, weapons you carry, the plague you meet, dungeons you enter, cave folk you find, books you find on shelves, and underground places you enter, are added to the guide.</p>{/if}
    </div>
  </div>
  {/if}
</div>

<style>
  .guide { --portrait-size: calc(4 * var(--toolbar-height)); display: flex; flex-direction: column; gap: var(--space-medium); flex: 1; min-height: var(--zero); }
  .guide-tabs { display: flex; flex-wrap: wrap; gap: var(--space-medium); }  /* a narrow window gets a second row of tabs, never a cut or two-line label */
  .guide-tabs button { white-space: nowrap; }
  .mark { width: var(--slot-icon); text-align: center; color: var(--muted); flex: none; }
  .stamps { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--stamp-width), 1fr)); gap: var(--space-medium); overflow: auto; flex: 1; min-height: var(--zero); align-content: start; }
  .stamp { display: flex; flex-direction: column; padding: var(--space-medium); border: var(--line-width) solid var(--stamp-color, var(--line)); background: var(--panel); box-shadow: var(--sunken-bevel); border-top-width: var(--stamp-band); }
  .portrait { width: var(--portrait-size); height: var(--portrait-size); background: var(--panel); box-shadow: var(--sunken-bevel); display: flex; align-items: center; justify-content: center; }
  .portrait img, .portrait :global(canvas) { width: var(--full); height: var(--full); image-rendering: pixelated; }
</style>
