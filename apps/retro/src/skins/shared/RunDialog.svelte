<!--
  The Run dialog (taskbar skins): type a program's id or name, or a path ("C:\Documents\letter.txt" or
  "/Documents/letter.txt"), and OK opens it. Browse... picks a file. Opened by commands.js openRun as a window.
-->
<script module>
  /**
   * Pure function. What a Run command names: a program, a path, or nothing.
   *
   * Args:
   *   text (string): what the user typed
   *   apps ({id, name, names?}[]): the programs on this system
   *   skin (string): the running skin (for per-skin program names)
   *
   * Returns:
   *   {app: id} | {path: "/..."} | null
   *
   * Examples:
   *   const apps = [{id: "calc", name: "Calculator"}, {id: "jotter", name: "Jotter", names: {pebble: "ScribbleText"}}];
   *   runTarget("calc", apps, "floe95")                     // {app: "calc"}
   *   runTarget("Calculator.exe", apps, "floe95")           // {app: "calc"}
   *   runTarget("C:\\Documents\\letter.txt", apps, "floe95") // {path: "/Documents/letter.txt"}
   *   runTarget("c:", apps, "floe95")                       // {path: "/"}
   *   runTarget("Documents/a.txt", apps, "floe95")          // {path: "/Documents/a.txt"}
   *   runTarget("   ", apps, "floe95")                      // null
   */
  export function runTarget(text, apps, skin) {
    const typed = text.trim();
    if (!typed) return null;
    const plain = typed.toLowerCase().replace(/\.(exe|app)$/, "");
    const app = apps.find(a => [a.id, a.name, a.names?.[skin]].some(n => n && n.toLowerCase() === plain));
    if (app) return {app: app.id};
    const path = typed.replace(/^[a-z]:/i, "").replaceAll("\\", "/");
    return {path: "/" + path.split("/").filter(Boolean).join("/")};
  }
</script>

<script>
  let {os, win} = $props();

  let text = $state("");
  let field = $state();

  $effect(() => { field?.focus(); });

  /** Command. Runs what the field names, or explains why it cannot. */
  async function run() {
    const target = runTarget(text, os.apps, os.skin);
    if (!target) return;
    if (target.app) { os.launch(target.app); return os.close(win.id); }
    if (!os.fs.exists(target.path)) {
      await os.alert({title: text.trim(), icon: "error", owner: win,
        message: `Cannot find the file '${text.trim()}' or one of its components. Make sure the path and file name are correct.`});
      return field?.focus();
    }
    os.open(target.path);
    os.close(win.id);
  }

  /** Command. Picks a file and puts its path in the field. */
  async function browse() {
    const path = await os.pickFile({mode: "open", dir: "/", title: "Browse", owner: win});
    if (path) text = os.fs.display(path);
  }

  /** Command. Enter runs, Escape cancels. */
  function keydown(event) {
    if (event.key === "Enter") { event.preventDefault(); run(); }
    if (event.key === "Escape") { event.preventDefault(); os.close(win.id); }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (Enter / Escape anywhere in the dialog answer it; the buttons are the controls) -->
<div class="run" onkeydown={keydown}>
  <div class="row">
    <img class="art" src={os.icon("run", 32)} alt="" />
    <p>Type the name of a program, folder, or document, and {os.def.name.split(" ")[0]} will open it for you.</p>
  </div>
  <label class="open">
    <span><u>O</u>pen:</span>
    <input class="r-field" bind:value={text} bind:this={field} spellcheck="false" />
  </label>
  <div class="buttons">
    <button type="button" class="r-btn default" disabled={!text.trim()} onclick={run}>OK</button>
    <button type="button" class="r-btn" onclick={() => os.close(win.id)}>Cancel</button>
    <button type="button" class="r-btn" onclick={browse}><u>B</u>rowse...</button>
  </div>
</div>

<style>
  .run {
    --pad: 10px; --gap: 10px; --art: 32px; --label-w: 44px; --button-w: 75px; --button-gap: 6px;
    display: flex; flex-direction: column; gap: var(--gap); padding: var(--pad);
  }
  .row { display: flex; gap: var(--gap); align-items: flex-start; }
  .art { width: var(--art); height: var(--art); flex: none; image-rendering: pixelated; }
  p { margin: 0; line-height: 1.35; }
  .open { display: flex; align-items: center; }
  .open > span { width: var(--label-w); flex: none; }
  .open input { flex: 1; min-width: 0; }
  .buttons { display: flex; justify-content: flex-end; gap: var(--button-gap); }
  .buttons .r-btn { min-width: var(--button-w); }
</style>
