<script>
  import {onMount} from "svelte";
  import SplitPane from "./aviary/svelte/SplitPane.svelte";
  import Dropdown from "./aviary/svelte/Dropdown.svelte";
  import ActionMenu from "./aviary/svelte/ActionMenu.svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import {squares} from "./aviary/bar/squares.js";
  import CommandPalette from "./aviary/svelte/CommandPalette.svelte";
  import ShortcutBar from "./aviary/svelte/ShortcutBar.svelte";
  import {app, canUndo, canRedo, undoLabel, redoLabel, loadProject, setStatus} from "./lib/store.svelte.js";
  import {seek} from "./lib/player.svelte.js";
  import * as actions from "./lib/actions.js";
  import * as files from "./lib/io/commands.js";
  import {commands, context, ui, attempt, shortcutText} from "./lib/commands.svelte.js";
  import {theme, FAMILIES, applyTheme, toggleMode} from "./lib/theme.svelte.js";
  import {DEMOS} from "./lib/demos/index.js";
  import {pool} from "./lib/engine/media.js";
  import {fontsReady} from "./lib/engine/titles.js";
  import MediaBin from "./lib/components/MediaBin.svelte";
  import Viewer from "./lib/components/Viewer.svelte";
  import Inspector from "./lib/components/Inspector.svelte";
  import Timeline from "./lib/components/timeline/Timeline.svelte";
  import ColorPage from "./lib/components/ColorPage.svelte";
  import Scopes from "./lib/components/Scopes.svelte";
  import ExportDialog from "./lib/components/ExportDialog.svelte";
  import RecordDialog from "./lib/components/RecordDialog.svelte";
  import ShortcutsDialog from "./lib/components/ShortcutsDialog.svelte";
  import DemoDialog from "./lib/components/DemoDialog.svelte";

  const params = new URLSearchParams(location.search);
  let exportDialog = $state(), recordDialog = $state(), shortcutsDialog = $state(), demoDialog = $state();

  $effect(applyTheme);

  // The media pool loads whatever the project's media need (decoded sound, music renders, thumbnails) whenever the set
  // of media or their sources change: after a demo opens, an import, an undo, a generator param edit.
  const mediaSignature = $derived(JSON.stringify(Object.values(app.project.media).map(media => [media.id, media.source])));
  $effect(() => { void mediaSignature; pool.ensure(app.project).catch(error => { console.error(error); setStatus(error.message); }); });
  $effect(() => files.installFileDrop(window));  // (motion-ioqa) OS files dropped anywhere import; a .pmotion opens

  /** Command. Opens a demo project by id. */
  async function openDemo(demo) {
    setStatus(`Building ${demo.name}…`);
    await attempt(async () => {
      loadProject(await demo.build());
      seek(demo.poster ?? 0);
      setStatus(demo.name);
      requestAnimationFrame(() => attempt(() => actions.zoomTimeline(0)));  // show the whole demo in the timeline once it has laid out
    });
  }

  Object.assign(ui, {
    openExport: () => exportDialog.open(), openRecord: () => recordDialog.open(), openShortcuts: () => shortcutsDialog.open(), openDemos: () => demoDialog.open(), openDemo,
  });

  /** Query. A menu row for a command: its label, shortcut and icon, disabled while the command cannot run. */
  const item = (id, extra = {}) => {
    const command = commands.get(id);
    return {label: command.label, hint: shortcutText(id), icon: command.icon, disabled: !commands.available(id, context), run: () => commands.run(id, context), ...extra};
  };
  const fileItems = $derived([
    item("new-project"), item("open"), item("save"), item("save-as"), {separator: true},
    item("import"), item("record"), {separator: true}, item("export"),
  ]);
  const editItems = $derived([
    item("undo", {label: canUndo() ? `Undo ${undoLabel().toLowerCase()}` : "Undo"}),
    item("redo", {label: canRedo() ? `Redo ${redoLabel().toLowerCase()}` : "Redo"}),
    {separator: true},
    item("cut"), item("copy"), item("paste"), item("duplicate"), {separator: true},
    item("split"), item("delete"), item("ripple-delete"), item("select-all"), {separator: true},
    item("snapping", {icon: undefined, checked: app.snapping}), item("loop", {icon: undefined, checked: app.loop}),
  ]);
  const demoItems = $derived([...DEMOS.map(demo => item(`demo-${demo.id}`)), {separator: true}, item("all-demos")]);
  const helpItems = $derived([item("shortcuts")]);

  /** Command. Sends every key to the command list; keys typed inside an open dialog stay in it. */
  function keydown(event) {
    if (event.target.closest?.("dialog[open]")) return;
    commands.keydown(event, context);
  }

  onMount(async () => {
    await fontsReady();  // title fonts load before the first frame draws, so no title shows a fallback face
    // URL options (for links and the audit): ?demo=<id>, ?empty, ?page=color, ?view=graph, ?bin=<tab>, ?t=<seconds>, ?select=<clip index>, ?dialog=export|record|shortcuts|demos
    const demo = DEMOS.find(entry => entry.id === params.get("demo")) ?? (params.has("empty") ? null : DEMOS[0]);
    if (demo) await openDemo(demo);
    if (params.get("page") === "color") app.page = "color";
    if (params.get("view") === "graph") app.timelineView = "graph";
    if (params.has("t")) seek(Number(params.get("t")));
    if (params.has("select")) app.selection = [Object.keys(app.project.clips)[Number(params.get("select"))]].filter(Boolean);
    const dialogs = {export: exportDialog, record: recordDialog, shortcuts: shortcutsDialog, demos: demoDialog};
    dialogs[params.get("dialog")]?.open();
  });
</script>

<svelte:window onkeydown={keydown} />

<main class="app">
  <header class="theme-toolbar" aria-label="App bar">
    <a class="joined-control icon-button hub-link" href="../" title="Penguin Suite"><iconify-icon icon="mdi:penguin"></iconify-icon></a>
    <span class="bar-label joined-control app-name" use:squares={{min: 4}}>Penguin Motion</span>
    <ActionMenu label="File" squares={2} menuSquares={7} items={fileItems} />
    <ActionMenu label="Edit" squares={2} menuSquares={7} items={editItems} />
    <ActionMenu label="Demos" squares={3} menuSquares={7} items={demoItems} />
    <ActionMenu label="Help" squares={2} menuSquares={7} items={helpItems} />
    <button class="theme-control theme-tab sq-3" class:active={app.page === "edit"} type="button" aria-pressed={app.page === "edit"} title="Cut page (1)" onclick={() => app.page = "edit"}>Cut</button>
    <button class="theme-control theme-tab sq-3" class:active={app.page === "color"} type="button" aria-pressed={app.page === "color"} title="Grade page (2)" onclick={() => app.page = "color"}>Grade</button>
    <div class="bar-fill"></div>
    <span class="bar-text status" role="status">{app.status}</span>
    <div class="bar-slot sq-4"><Dropdown items={FAMILIES} value={theme.family} ariaLabel="Colour family" onchange={value => theme.family = value} /></div>
    <button class="icon-button theme-control" type="button" aria-label={theme.mode === "dark" ? "Light mode" : "Dark mode"} onclick={toggleMode}><iconify-icon icon={theme.mode === "dark" ? "mdi:weather-sunny" : "mdi:weather-night"}></iconify-icon></button>
    <button class="theme-control bar-primary sq-3" type="button" title="Export (Ctrl+E)" onclick={() => exportDialog.open()}><iconify-icon icon="mdi:export"></iconify-icon>Export</button>
  </header>
  <div class="work">
    <SplitPane orientation="vertical" splits={[0.56]}>
      {#snippet children(row)}
        {#if row === 0}
          <SplitPane orientation="horizontal" splits={[0.21, 0.73]}>
            {#snippet children(column)}
              {#if column === 0}
                {#if app.page === "edit"}<MediaBin onrecord={() => recordDialog.open()} />{:else}<Scopes />{/if}
              {:else if column === 1}
                <Viewer />
              {:else}
                <Inspector />
              {/if}
            {/snippet}
          </SplitPane>
        {:else}
          {#if app.page === "edit"}<Timeline />{:else}<ColorPage />{/if}
        {/if}
      {/snippet}
    </SplitPane>
  </div>
  <ShortcutBar {commands} {context} first={["command-palette"]} />
</main>

<ExportDialog bind:this={exportDialog} />
<RecordDialog bind:this={recordDialog} />
<ShortcutsDialog bind:this={shortcutsDialog} />
<DemoDialog bind:this={demoDialog} onpick={openDemo} />
<Ask />
<CommandPalette {commands} {context} />

<style>
  .app { position: fixed; inset: var(--zero); display: flex; flex-direction: column; background: var(--background); }
  .work { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }  /* shares the app bar's bottom line */
  .app > :global(.shortcut-bar) { margin-top: calc(-1 * var(--line-width)); }  /* shares the work area's bottom line, like the app bar shares its top */
  .hub-link { display: grid; place-items: center; width: var(--toolbar-height); flex: none; color: var(--text); text-decoration: none; background: var(--panel); }
  .hub-link:hover { background: var(--hover); }
  .hub-link iconify-icon { transform: scale(var(--button-icon-scale)); }  /* the kit scales icons inside buttons only; this link is a button in all but tag */
  .app-name { color: var(--text); font-family: var(--font-label); }
  .status { flex: 0 1 auto; max-width: calc(10 * var(--toolbar-step)); }
</style>
