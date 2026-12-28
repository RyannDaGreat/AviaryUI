<!--
  Penguin Code — the app shell: top bar, activity column, side bar, editor groups, bottom panel, status bar, and the
  overlays (palette, dialogs, toasts). This file wires the parts together; each part lives in src/components.
-->
<script>
  import {onMount} from "svelte";
  import Ask from "./aviary/svelte/Ask.svelte";
  import TopBar from "./components/TopBar.svelte";
  import ActivityBar from "./components/ActivityBar.svelte";
  import Sidebar from "./components/Sidebar.svelte";
  import EditorArea from "./components/EditorArea.svelte";
  import Panel from "./components/Panel.svelte";
  import StatusBar from "./components/StatusBar.svelte";
  import Palette from "./components/Palette.svelte";
  import SettingsDialog from "./components/SettingsDialog.svelte";
  import AboutDialog from "./components/AboutDialog.svelte";
  import Toasts from "./components/Toasts.svelte";
  import {theme, applyTheme} from "./lib/theme.svelte.js";
  import {applyEditorTheme} from "./lib/editor/monaco.js";
  import {startProblems} from "./lib/editor/problems.svelte.js";
  import {restoreBuffers, dirtyBuffers, saveAll, edits} from "./lib/editor/buffers.svelte.js";
  import {layout, getSession, restoreSession, openFile, openTab, activeGroup} from "./lib/layout.svelte.js";
  import {workspace, hooks, initWorkspaces, persistNow, persistSoon, importFiles, importZip, vfs} from "./lib/workspace.svelte.js";
  import {handleShortcut, runCommand} from "./lib/commands.svelte.js";
  import {defineCommands} from "./lib/app-commands.js";
  import {settings, saveSettings} from "./lib/settings.svelte.js";
  import {ui} from "./lib/ui.svelte.js";
  import {targetDir, reveal} from "./lib/file-ops.js";
  import {reportError, attempt} from "./lib/notify.svelte.js";

  const AUTO_SAVE_MS = 1000;  // the settings dialog promises "one second after you stop typing"
  const PHONE_WIDTH = 760;  // px: below this the top bar keeps only its core controls (TopBar's last breakpoint) and the side bar starts hidden
  defineCommands();

  // The workspace hands over what to restore when a project opens; the layout and the buffers own that state.
  hooks.getSession = getSession;
  hooks.getBuffers = dirtyBuffers;
  hooks.onOpen = (session, buffers, demo) => {
    ui.expanded.clear();
    ui.selected = "";
    ui.renaming = "";
    restoreSession(session);
    restoreBuffers(buffers);
    if (!session?.groups?.length) openStartTabs(demo);
    fitToWindow();
  };

  /** Command. The tabs a project opens with the first time: the demo's chosen files, else the README. */
  function openStartTabs(demo) {
    const first = layout.groups[0];
    const wanted = demo ? demo.open.filter(path => vfs.isFile(path)) : vfs.files().filter(path => /^\/readme\.md$/i.test(path));
    for (const path of wanted) openFile(path, {group: first.id});
    if (wanted.length) first.active = first.tabs[0].id;
    for (const [kind, path] of [["preview", demo?.preview], ["markdown", demo?.markdown]]) if (path && vfs.isFile(path)) openTab({kind, path}, {group: "side"});
    layout.activeGroup = first.id;
    const [firstPath] = wanted;
    if (firstPath) reveal(firstPath);
  }

  // Theme: the page's tokens first (pre), then Monaco's colours, which read the tokens.
  $effect.pre(applyTheme);
  $effect(() => { applyEditorTheme(theme.mode); void theme.family; });
  $effect(() => { void JSON.stringify(settings); saveSettings(); });
  // Auto save: every edit restarts the timer; saving happens once typing has stopped for AUTO_SAVE_MS.
  $effect(() => {
    void edits.count;
    if (!settings.autoSave) return;
    const timer = setTimeout(saveAll, AUTO_SAVE_MS);
    return () => clearTimeout(timer);
  });
  $effect(() => { void JSON.stringify(getSession()); persistSoon(); });
  $effect(() => { document.title = workspace.name ? `${workspace.name} - Penguin Code` : "Penguin Code"; });

  /** Command. Files dropped on the window: zip archives open as projects, other files are added to the selected folder. */
  async function dropped(event) {
    event.preventDefault();
    ui.dragging = false;
    const files = [...(event.dataTransfer?.files ?? [])];
    if (!files.length) return;
    if (files.every(file => /\.zip$/i.test(file.name))) { for (const file of files) await attempt("Importing the zip", () => importZip(file)); return; }
    const paths = await attempt("Adding the files", () => importFiles(files, targetDir()));
    if (paths?.length) reveal(paths[0]);
  }

  /** Command. On a phone-sized window the side bar and the panel start hidden: next to them the editor would have no room. */
  function fitToWindow() {
    if (innerWidth > PHONE_WIDTH) return;
    layout.sidebar.visible = false;
    layout.panel.visible = false;
  }

  onMount(() => {
    startProblems();
    initWorkspaces().catch(error => reportError(error, "Opening the project"));
    const flush = () => { persistNow().catch(error => reportError(error, "Saving the project")); };
    addEventListener("pagehide", flush);
    return () => removeEventListener("pagehide", flush);
  });
</script>

<svelte:window onkeydowncapture={handleShortcut}
  ondragover={event => { if (event.dataTransfer?.types.includes("Files")) { event.preventDefault(); ui.dragging = true; } }}
  ondragleave={event => { if (!event.relatedTarget) ui.dragging = false; }} ondrop={dropped} />

<div class="app" class:zen={layout.zen}>
  {#if !layout.zen}<TopBar />{/if}
  <div class="body">
    {#if !layout.zen}<ActivityBar />{/if}
    <Sidebar />
    <div class="main">
      <EditorArea />
      <Panel />
    </div>
  </div>
  {#if !layout.zen}<StatusBar />{:else}<button type="button" class="theme-control icon-button zen-exit" aria-label="Leave zen mode" title="Leave zen mode" onclick={() => runCommand("view.zen")}><iconify-icon icon="mdi:fullscreen-exit"></iconify-icon></button>{/if}
  {#if ui.dragging}<div class="drop" role="presentation"><iconify-icon icon="mdi:tray-arrow-down"></iconify-icon>Drop files to add them to the project, or a zip to open it</div>{/if}
</div>

<Palette />
<SettingsDialog />
<AboutDialog />
<Toasts />
<Ask />

<style>
  .main { flex: 1; min-width: var(--zero); display: flex; flex-direction: column; }
  .zen-exit { position: fixed; top: var(--zero); right: var(--zero); z-index: var(--overlay-z-index); opacity: 0; }
  .zen-exit:hover, .zen-exit:focus { opacity: 1; }
  .drop { position: fixed; inset: var(--space-medium); z-index: calc(var(--overlay-z-index) + 30); display: flex; align-items: center; justify-content: center; gap: var(--space-medium); background: color-mix(in srgb, var(--background) 85%, transparent); border: var(--line-width) dashed var(--accent); color: var(--accent); pointer-events: none; }
</style>
