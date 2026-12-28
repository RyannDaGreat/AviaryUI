<script>
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {squares} from "./aviary/bar/squares.js";
  import {app, VIEWS, FAMILIES, urlDemo, urlDetail} from "./state.svelte.js";
  import {loadCatalogue} from "./lib/catalogue.js";
  import {DEMOS, runDemo} from "./demos.js";
  import LibraryView from "./views/LibraryView.svelte";
  import CompareView from "./views/CompareView.svelte";
  import PairingsView from "./views/PairingsView.svelte";
  import PosterView from "./views/PosterView.svelte";
  import EditorView from "./editor/EditorView.svelte";
  import DetailDialog from "./views/DetailDialog.svelte";

  const MEGABYTE = 1e6;
  let demoValue = $state(null);  // the Demos menu is a list of actions: nothing stays selected

  loadCatalogue().then(catalogue => { app.catalogue = catalogue; if (urlDemo) runDemo(urlDemo); if (urlDetail) app.detailId = urlDetail; }, error => { app.error = error.message; });

  /** Command. Alt+1..5 switch views; Alt+D toggles dark and light. (Plain keys belong to the views: "/" searches, editor tools use letters.) */
  function onkeydown(event) {
    if (!event.altKey || event.ctrlKey || event.metaKey) return;
    const view = VIEWS[Number(event.key) - 1];
    if (view) { event.preventDefault(); app.view = view.id; }
    else if (event.code === "KeyD") { event.preventDefault(); app.theme = app.theme === "dark" ? "light" : "dark"; }
  }

  const bundledMegabytes = $derived(app.catalogue ? app.catalogue.families.reduce((sum, family) => sum + family.bytes, 0) / MEGABYTE : 0);
  const fileCount = $derived(app.catalogue ? app.catalogue.families.reduce((sum, family) => sum + Object.keys(family.files).length, 0) : 0);
</script>

<svelte:window {onkeydown} />

<div class="theme-layout app">
  <div class="theme-toolbar" aria-label="App bar">
    <a class="joined-control icon-button hub-link" href="../" title="Penguin Suite" aria-label="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control" use:squares={{min: 3}}>Penguin Type</span>
    {#each VIEWS as view}
      <button class="theme-control theme-tab" class:active={app.view === view.id} type="button" aria-pressed={app.view === view.id} use:squares={{min: 2}} onclick={() => app.view = view.id}>{view.label}</button>
    {/each}
    <div class="bar-fill"></div>
    <div class="bar-slot bar-dropdown">
      <Dropdown items={DEMOS.map(demo => ({value: demo.id, label: demo.label}))} bind:value={demoValue} ariaLabel="Demos" onchange={id => { runDemo(id); demoValue = null; }}>
        {#snippet trigger()}<iconify-icon icon="mdi:play-box-outline"></iconify-icon><span class="dropdown-value">Demos</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
      </Dropdown>
    </div>
    <div class="bar-slot bar-dropdown family-slot"><Dropdown items={FAMILIES.map(value => ({value, label: value}))} bind:value={app.family} ariaLabel="Colour family" /></div>
    <button class="icon-button theme-control" type="button" aria-label={app.theme === "dark" ? "Light mode" : "Dark mode"} aria-pressed={app.theme === "dark"} onclick={() => app.theme = app.theme === "dark" ? "light" : "dark"}><iconify-icon icon={app.theme === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
  </div>

  <main class="view">
    {#if app.error}
      <p class="notice" role="alert">Could not load the font catalogue: {app.error}</p>
    {:else if !app.catalogue}
      <p class="notice" role="status">Loading the font catalogue…</p>
    {:else}
      {#if app.view === "library"}<LibraryView />{/if}
      {#if app.view === "compare"}<CompareView />{/if}
      {#if app.view === "pairings"}<PairingsView />{/if}
      {#if app.view === "poster"}<PosterView />{/if}
      <div class="editor-slot" hidden={app.view !== "editor"}><EditorView active={app.view === "editor"} /></div>
    {/if}
  </main>

  <div class="theme-toolbar status" aria-label="Status bar">
    {#if app.catalogue}<span class="bar-text">{app.catalogue.families.length.toLocaleString()} families · {fileCount.toLocaleString()} files · {bundledMegabytes.toFixed(0)} MB bundled</span>{/if}
    <span class="bar-text status-message" role="status">{app.status}</span>
    <div class="bar-fill"></div>
    <span class="bar-text credit">Fonts by Google Fonts and their designers · SIL Open Font Licence, Apache 2.0, Ubuntu Font Licence</span>
  </div>
</div>

<DetailDialog />
<Ask />
