<!--
  Browser: demo songs, instrument presets and the synthesized drum kit, with search. Click a sound to hear it; the plus
  adds it as a new channel (or double-click the row).
-->
<script>
  import {app, openProject} from "../state/app.svelte.js";
  import {forgetFile} from "../state/files.svelte.js";
  import {engine} from "../audio/engine.js";
  import {DEMOS} from "../demos/index.js";
  import {voxel, loadVoxelDemos, VOXEL_TITLE, KIND_LABELS, openedText} from "../demos/voxel/list.svelte.js";
  import {matchesQuery} from "../demos/match.js";
  import {PRESETS} from "../audio/presets.js";
  import {INSTRUMENTS, KIT_SAMPLES, defaults} from "../model/specs.js";
  import {addChannel} from "../state/channels.svelte.js";
  import {ask} from "../aviary/javascript/ask.svelte.js";

  const PREVIEW_PITCH = 60, PREVIEW_VELOCITY = 0.8, PREVIEW_SECONDS = 0.8;

  /**
   * Pure function. Title-case a kit sample id for display.
   *
   * @example kitLabel("hat-closed") // "Hat closed"
   */
  function kitLabel(id) {
    const text = id.replace(/-/g, " ");
    return text[0].toUpperCase() + text.slice(1);
  }

  /** Pure function. All browser sounds as rows: {key, section, label, detail, instrument}. @example sounds()[0].section // "Drum kit" */
  function sounds() {
    const kit = KIT_SAMPLES.map(sample => ({key: `kit:${sample}`, section: "Drum kit", label: kitLabel(sample), detail: "Sample",
      instrument: {type: "sampler", params: {...defaults(INSTRUMENTS.sampler.specs), sample}}}));
    const presets = Object.entries(PRESETS).flatMap(([type, list]) => list.map(preset => ({key: `preset:${type}:${preset.name}`, section: INSTRUMENTS[type].label,
      label: preset.name, detail: INSTRUMENTS[type].label, instrument: {type, params: {...defaults(INSTRUMENTS[type].specs), ...preset.params}}})));
    return [...presets, ...kit];
  }

  const ALL = sounds();
  const SECTIONS = [...new Set(ALL.map(row => row.section))];
  let query = $state("");
  let closed = $state({});
  const shown = $derived(ALL.filter(row => `${row.label} ${row.detail}`.toLowerCase().includes(query.trim().toLowerCase())));

  /** Command. Hear a sound. */
  async function audition(row) {
    await engine.start();
    engine.audition(row.instrument, PREVIEW_PITCH, PREVIEW_VELOCITY, PREVIEW_SECONDS);
  }

  /** Command. Add a sound as a new channel on a new mixer insert, and select it. */
  const addRow = row => addChannel(row.label, row.instrument.type, row.instrument.params);

  /** The two boxed demo sections, in order: the built-in demos (their order and names never change), then the Penguin Voxel songs. */
  loadVoxelDemos().catch(error => { app.status = `Penguin Voxel songs did not load: ${error.message}`; throw error; });
  const DEMO_BOXES = $derived([
    {key: "Demos", title: "Demo songs", demos: DEMOS, icon: "mdi:music-box", fields: demo => [demo.name, demo.genre, demo.description], hint: demo => demo.description},
    {key: "Voxel", title: VOXEL_TITLE, demos: voxel.demos, icon: "mdi:cube-outline",
      fields: demo => [demo.name, demo.themeName, KIND_LABELS[demo.kind], demo.where, demo.mood, demo.description, "Penguin Voxel"],
      hint: demo => `${demo.name}: ${demo.where} Mood: ${demo.mood}. ${demo.frozen ? "Frozen from the game's generator. " : ""}From Penguin Voxel.`},
  ]);
  const boxRows = box => box.demos.filter(demo => matchesQuery(query, box.fields(demo)));

  /** Command. Open a demo song (asks first when there are unsaved changes). A Voxel song loads from its own file first. */
  async function openDemo(demo) {
    if (app.dirty && (await ask("Discard changes", "The open project has unsaved changes.", [{value: "cancel", label: "Keep"}, {value: "discard", label: "Discard"}])) !== "discard") return;
    const project = await demo.build();
    forgetFile();
    openProject(project, {mode: "song"});
    if (demo.kind) app.status = openedText(demo);
  }
</script>

<div class="theme-toolbar" aria-label="Browser search">
  <label class="bar-field"><iconify-icon icon="mdi:magnify"></iconify-icon><input placeholder="Find sound or song" aria-label="Find sound" bind:value={query} /></label>
</div>
<div class="list" role="tree" aria-label="Sounds">
  {#each DEMO_BOXES as box (box.key)}
    {@const rows = boxRows(box)}
    <section class="box" aria-label={box.title}>
      <div class="theme-toolbar section"><button class="theme-control fold" type="button" aria-expanded={!closed[box.key]} onclick={() => { closed[box.key] = !closed[box.key]; }}>
        <iconify-icon icon={closed[box.key] ? "mdi:chevron-right" : "mdi:chevron-down"}></iconify-icon>{box.title}</button>
        <span class="count" aria-label={`${rows.length} of ${box.demos.length} songs`}>{query ? `${rows.length} / ${box.demos.length}` : box.demos.length}</span></div>
      {#if !closed[box.key]}
        <div class="box-rows">
          {#each rows as demo (demo.id)}
            <div class="row" role="treeitem" aria-selected="false">
              <button class="name" type="button" title={box.hint(demo)} onclick={() => openDemo(demo)}><iconify-icon icon={box.icon}></iconify-icon><span>{demo.name}</span><span class="detail">{demo.genre}</span></button>
            </div>
          {:else}
            <div class="row empty">No song matches</div>
          {/each}
        </div>
      {/if}
    </section>
  {/each}
  {#each SECTIONS as section}
    {@const rows = shown.filter(row => row.section === section)}
    {#if rows.length}
      <div class="theme-toolbar section"><button class="theme-control fold" type="button" aria-expanded={!closed[section]} onclick={() => { closed[section] = !closed[section]; }}>
        <iconify-icon icon={closed[section] ? "mdi:chevron-right" : "mdi:chevron-down"}></iconify-icon>{section}</button></div>
      {#if !closed[section]}
        {#each rows as row (row.key)}
          <div class="row" role="treeitem" aria-selected="false">
            <button class="name" type="button" title="Preview" onclick={() => audition(row)} ondblclick={() => addRow(row)}><iconify-icon icon={INSTRUMENTS[row.instrument.type].icon}></iconify-icon><span>{row.label}</span></button>
            <button class="add" type="button" aria-label={`Add ${row.label} as a channel`} onclick={() => addRow(row)}><iconify-icon icon="mdi:plus"></iconify-icon></button>
          </div>
        {/each}
      {/if}
    {/if}
  {/each}
</div>

<style>
  .list { flex: 1; min-height: var(--zero); overflow-y: auto; margin-top: calc(-1 * var(--line-width)); }  /* the search bar's bottom line is the list's top */
  .section { position: sticky; top: var(--zero); z-index: var(--sticky-layer); }
  .section + .section, .row + .section { margin-top: calc(-1 * var(--line-width)); }
  .fold { flex: 1; justify-content: flex-start; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: var(--zero); }  /* a long section title is cut, never wrapped: the bar stays one square tall */
  /* A demo section is a box: a line down both sides and along the bottom; the header bar's own lines are its top. The rows scroll inside it. */
  .box { margin: var(--space-small); border: var(--line-width) solid var(--line); border-top: var(--zero); }
  .box + .box { margin-top: var(--zero); }
  .box .section { position: static; }
  .box-rows { max-height: calc(var(--demo-box-rows) * var(--row-height)); overflow-y: auto; }
  .count { display: flex; align-items: center; padding: var(--zero) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
  .empty { align-items: center; padding: var(--zero) var(--text-inset); color: var(--muted); }
  .row { display: flex; height: var(--row-height); }
  .row button { border: var(--zero); background: none; color: var(--text); cursor: pointer; display: flex; align-items: center; gap: var(--space-small); padding: var(--zero) var(--text-inset); min-width: var(--zero); }
  .row button iconify-icon { transform: none; color: var(--muted); flex: none; }
  .name { flex: 1; }
  .name span:not(.detail) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .detail { margin-left: auto; color: var(--muted); font-size: var(--font-size-small); white-space: nowrap; }
  .add { width: var(--row-height); justify-content: center; visibility: hidden; }
  .row:hover { background: var(--hover); }
  .row:hover .add, .add:focus { visibility: visible; }
  .add:hover iconify-icon { color: var(--accent); }
  .row button:focus { outline: none; background: var(--selection); }
</style>
