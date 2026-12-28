<!-- Recipe lookup: how an item is made, or what it is used in. Click an ingredient or a product to look at that item. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import ItemIcon from "./ItemIcon.svelte";
  import {items, ITEM, matchesTag} from "../game/items.js";
  import {lookup, openLookup, lookupBack, closeLookup, itemtip} from "./itemtip.svelte.js";
  import {planView, openPlan} from "./planview.svelte.js";
  import {reachable, chipOf} from "../game/craftplanrun.js";
  import {itemDesc, recipesMaking, recipesUsing, minedFrom, droppedBy, specName, specKey, stationLabel} from "../game/describe.js";

  let {game, sheet} = $props();
  let modal;
  onMount(() => modal.open());

  const def = $derived(items[lookup.id]);
  const reach = $derived((void planView.version, reachable(game).get(def.key)));  // set when the pack can make this item (one craft or a chain)
  const making = $derived(recipesMaking(def.key));
  const using = $derived(recipesUsing(def.key));
  const mined = $derived(minedFrom(def.key));
  const dropped = $derived(droppedBy(def.key));
  const stationText = r => r.station === "hand" ? "By hand" : `At the ${stationLabel(r.station)}`;
  /** Pure function. How many of an item a recipe asks for. @example needOf({in: [["stick", 2]]}, "stick") // 2 */
  const needOf = (r, key) => r.in.find(([spec]) => spec === key || (spec.startsWith("#") && matchesTag(key, spec.slice(1))))?.[1] ?? 0;
  const drill = (key, mode) => openLookup(ITEM[key], mode, true);
</script>

<Modal bind:this={modal} title="Recipe lookup" class="fit lookup" cancel="Close" onclose={closeLookup}>
  <div class="tabs theme-toolbar framed" role="tablist" aria-label="Lookup views">
    {#if lookup.history.length}<button class="theme-control sq-3" type="button" onclick={lookupBack}>Back</button>{/if}
    <button class="theme-control theme-tab sq-4" class:active={lookup.mode === "make"} role="tab" aria-selected={lookup.mode === "make"} type="button" onclick={() => { lookup.mode = "make"; }}>Made from</button>
    <button class="theme-control theme-tab sq-4" class:active={lookup.mode === "use"} role="tab" aria-selected={lookup.mode === "use"} type="button" onclick={() => { lookup.mode = "use"; }}>Used in</button>
    <div class="bar-fill"></div>
    {#if reach}<button class="theme-control primary" type="button" use:squares={{min: 3}} title={chipOf(reach.best).short} onclick={() => openPlan(def.key)}>Plan</button>{/if}
  </div>

  <div class="lookup-head" use:itemtip={lookup.id}>
    <ItemIcon {sheet} id={lookup.id} />
    <strong>{def.name}</strong>
    {#if itemDesc(lookup.id)}<span class="note">{itemDesc(lookup.id)}</span>{/if}
  </div>

  <div class="lookup-body">
  {#if lookup.mode === "make"}
    {#each making as r}
      <div class="lookup-recipe">
        <span class="section-title">{stationText(r)}{r.n > 1 ? `, makes ${r.n}` : ""}</span>
        {#each r.in as [spec, n]}
          <button class="lookup-row" type="button" onclick={() => drill(specKey(spec), "make")} use:itemtip={ITEM[specKey(spec)]}>
            <ItemIcon {sheet} id={ITEM[specKey(spec)]} /><span class="name">{specName(spec)}</span><span class="need">x{n}</span>
          </button>
        {/each}
      </div>
    {/each}
    {#if mined.length}<p class="note">Mined from: {mined.join(", ")}</p>{/if}
    {#if dropped.length}<p class="note">Dropped by: {dropped.join(", ")}</p>{/if}
    {#if !making.length && !mined.length && !dropped.length}<p class="note">Not crafted. Find it in the world.</p>{/if}
  {:else}
    {#each using as r}
      <button class="lookup-row" type="button" onclick={() => drill(r.out, "make")} use:itemtip={ITEM[r.out]}>
        <ItemIcon {sheet} id={ITEM[r.out]} /><span class="name">{items[ITEM[r.out]].name}</span><span class="need">{r.station === "hand" ? `needs ${needOf(r, def.key)}` : `${stationLabel(r.station)}, needs ${needOf(r, def.key)}`}</span>
      </button>
    {:else}
      <p class="note">Not used in any recipe.</p>
    {/each}
  {/if}
  </div>
</Modal>
