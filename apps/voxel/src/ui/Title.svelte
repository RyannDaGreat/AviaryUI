<!-- Start screen: a new world, the demo worlds, or a world file. -->
<script>
  import {DEMO_GROUPS} from "../game/demos.js";
  import {demoTargets} from "../game/warp/demos.js";
  import {secondAndThird} from "../game/demomenu.js";
  import {rankTargets} from "../game/warp/rank.js";
  import {VERSION_LABEL} from "../version.js";
  import {CURRENT_ERA} from "../game/world/era.js";
  let {onstart, ondemo, onopen, ononline, oncontinue, onworlds, continueText = "", error = ""} = $props();
  let seed = $state("penguin");
  let mode = $state("survival");
  let showNews = $state(false);
  let find = $state("");
  const targets = demoTargets(DEMO_GROUPS, []); // every demo, searchable by the same words as the Warp dialog (warp/rank.js, warp/tags.js)
  const shown = $derived(find.trim() ? rankTargets(targets, find).map(t => t.demo) : secondAndThird(targets.map(t => t.demo))); // no search: the Frontier demos second and third
  const MODES = [["survival", "Survival", "mdi:heart-pulse"], ["creative", "Creative", "mdi:hammer-wrench"], ["spectator", "Spectator", "mdi:ghost-outline"]];
</script>

<div class="overlay scrim">
  <section class="card wide-card" aria-label="Start">
    <div class="card-body">
      <div class="logo"><iconify-icon icon="mdi:penguin" aria-hidden="true"></iconify-icon><h1>Penguin Voxel</h1><span class="note version">{VERSION_LABEL}</span></div>
      <p>An endless blocky world made from a seed. Dig, build, cross canyons, meet gnomes.</p>
      <div class="theme-toolbar framed" aria-label="Continue">{#if continueText}<button class="theme-control bar-primary sq-4" type="button" onclick={oncontinue}><iconify-icon icon="mdi:backup-restore"></iconify-icon>{continueText}</button>{/if}<button class="theme-control sq-4" type="button" onclick={onworlds}><iconify-icon icon="mdi:folder-multiple"></iconify-icon>Worlds</button></div>
      <div class="section-title">Play online</div>
      <div class="theme-toolbar framed" aria-label="Play online"><button class="theme-control bar-primary sq-4" type="button" onclick={ononline}><iconify-icon icon="mdi:account-multiple"></iconify-icon>Play online</button><span class="bar-text bar-fill">One shared world for everyone. No server: players pass the changes to each other.</span></div>
      <div class="section-title">Play offline: new world</div>
      <div class="theme-toolbar framed new-world" aria-label="New world">
        <span class="bar-label joined-control sq-2">Seed</span>
        <label class="bar-field"><input aria-label="Seed" placeholder="Any text" bind:value={seed} spellcheck="false" /></label>
        {#each MODES as [id, label, icon]}
          <button class="theme-control sq-3" class:active={mode === id} aria-pressed={mode === id} type="button" onclick={() => mode = id}><iconify-icon {icon}></iconify-icon>{label}</button>
        {/each}
        <button class="theme-control bar-primary sq-3" type="button" onclick={() => onstart({name: "New world", seed: seed.trim() || "penguin", era: CURRENT_ERA, mode})}>Start</button>
      </div>
      <div class="section-title">Play offline: demos</div>
      <div class="theme-toolbar framed" aria-label="Find a demo"><label class="bar-field bar-fill"><input aria-label="Find a demo" placeholder="Find a demo: coaster, backrooms, linking book, tank..." bind:value={find} spellcheck="false" /></label></div>
      <div class="tiles">
        {#each shown as d (d.id)}
          <div class="joined-controls"><button class="theme-control tile" type="button" aria-label={d.name} title={d.blurb} onclick={() => ondemo(d.spec)}><iconify-icon icon={d.icon}></iconify-icon><span class="tile-name">{d.name}</span></button></div>
        {/each}
      </div>
      {#if !shown.length}<p class="note">No demo matches "{find}".</p>{/if}
      <div class="section-title">Play offline: files</div>
      <div class="theme-toolbar framed" aria-label="Files"><button class="theme-control sq-4" type="button" onclick={onopen}><iconify-icon icon="mdi:folder-open"></iconify-icon>Open world</button><button class="theme-control sq-4" type="button" onclick={() => showNews = true}><iconify-icon icon="mdi:sprout"></iconify-icon>What's new</button><span class="bar-text bar-fill">Worlds are saved as .json files</span></div>
      {#if error}<p class="error-text" role="alert">{error}</p>{/if}
    </div>
  </section>
</div>
{#if showNews}{#await import("./WhatsNew.svelte") then {default: WhatsNew}}<WhatsNew onclose={() => showNews = false} />{/await}{/if}

<style>
  .wide-card { width: min(calc(20 * var(--toolbar-height)), calc(var(--full) - 2 * var(--space-large))); max-height: calc(var(--full) - 2 * var(--space-large)); overflow: auto; }  /* twenty squares wide: four demo tiles a row */
  .wide-card :global(.tiles) { grid-template-columns: repeat(auto-fill, minmax(calc(4 * var(--toolbar-height)), 1fr)); }
  /* A phone held upright: the seed row, the three modes and Start do not fit one line, so they wrap (the seed label and field share a line, the four buttons share the next ones). */
  @media (max-width: 40rem) { .new-world { flex-wrap: wrap; height: auto; } .new-world :global(.bar-field) { flex: 1 1 calc(5 * var(--toolbar-height)); min-height: var(--toolbar-height); } .new-world :global(.theme-control), .new-world :global(.bar-label) { flex: 1 1 calc(3 * var(--toolbar-height)); height: var(--toolbar-height); } .new-world :global(.bar-label) { flex-grow: 0; } }
  .version { margin-left: auto; align-self: flex-start; }
</style>
