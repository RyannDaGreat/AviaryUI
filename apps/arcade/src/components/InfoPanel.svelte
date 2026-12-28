<!--
  InfoPanel: the plaque for the game on screen. Title block, description, controls, history, credits, sources and licence, Ruffle notes, and this game's saves.
  A bar of whole-square tools sits at the bottom of the saves section: export, import, delete.
-->
<script>
  import {ask} from "../aviary/javascript/ask.svelte.js";
  import {savesOf, deleteSaves, formatBytes} from "../lib/saves.js";
  import {saveBackup, loadBackup, stamp} from "../lib/backup.js";
  import {edit, library} from "../lib/state.svelte.js";
  import {attempt} from "../lib/status.svelte.js";

  let {game, onrestart} = $props();
  const SAVES_REFRESH = 1500;  // ms: a running game writes its saves at any moment, and localStorage cannot notify this tab
  let tick = $state(0);
  const saves = $derived(game.local ? [] : (void tick, savesOf(game.id)));
  const played = $derived(library.history[game.id]);

  $effect(() => { const timer = setInterval(() => tick++, SAVES_REFRESH); return () => clearInterval(timer); });

  /** Pure function. Seconds as "1 h 05 min", "7 min", "40 s". @example duration(3900) // "1 h 05 min" @example duration(420) // "7 min" @example duration(40) // "40 s" */
  function duration(seconds) {
    const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60);
    if (hours) return `${hours} h ${String(minutes).padStart(2, "0")} min`;
    return minutes ? `${minutes} min` : `${seconds} s`;
  }

  /** Command. Saves this game's saves to a file. */
  const exportSaves = () => attempt(async () => {
    if (!saves.length) return "This game has no saves yet. Play it until it saves, then export.";
    return await saveBackup(`${game.id}-saves-${stamp(new Date())}.json`, {saves: game.id});
  });

  /** Command. Loads a backup file (its saves and library state), then restarts the game so it reads the saves. */
  const importSaves = () => attempt(async () => {
    const message = await loadBackup();
    if (message) { tick++; onrestart(); }
    return message;
  });

  /** Command. Deletes this game's saves after asking; Undo brings them back. */
  async function removeSaves() {
    const answer = await ask("Delete saves", `Delete the ${saves.length} save${saves.length === 1 ? "" : "s"} of ${game.title} in this browser? Export them first to keep a copy. Undo (Ctrl+Z) can bring them back.`, [{value: "cancel", label: "Cancel"}, {value: "delete", label: "Delete"}]);
    if (answer !== "delete") return;
    edit(`Deleted the saves of ${game.title}`, () => deleteSaves(game.id), true);
    tick++;
    onrestart();
  }
</script>

<div class="panel">
  <div class="scroll">
    <h2 class="name">{game.title}</h2>
    <p class="byline">{game.authors.join(", ")}{game.year ? ` · ${game.year}` : ""}</p>
    <dl class="facts">
      {#if game.publisher}<dt>Publisher</dt><dd>{game.publisher}</dd>{/if}
      <dt>Portal</dt><dd>{game.portal}</dd>
      <dt>Genre</dt><dd>{game.genre}</dd>
      {#if game.series}<dt>Series</dt><dd>{game.series}</dd>{/if}
      {#if played}<dt>Played</dt><dd>{played.plays} time{played.plays === 1 ? "" : "s"}{played.seconds ? `, ${duration(played.seconds)}` : ""}</dd>{/if}
    </dl>
    <p class="text">{game.description}</p>

    {#if game.controls?.length}
      <h3 class="label">Controls</h3>
      <dl class="controls">{#each game.controls as [keys, action]}<dt><kbd>{keys}</kbd></dt><dd>{action}</dd>{/each}</dl>
    {/if}
    {#if game.history}<h3 class="label">History</h3><p class="text">{game.history}</p>{/if}

    <h3 class="label">Source and licence</h3>
    {#if game.sources?.length}<ul class="sources">{#each game.sources as source}<li><a href={source.url} target="_blank" rel="noopener noreferrer">{source.label}<iconify-icon icon="mdi:open-in-new"></iconify-icon></a></li>{/each}</ul>{/if}
    <p class="text">{game.licence}</p>

    <h3 class="label">In Ruffle</h3>
    <p class="text"><span class="status" class:partial={game.ruffle === "partial"}>{game.ruffle === "partial" ? "Partly works" : "Works"}</span>{game.ruffleNotes ? ` ${game.ruffleNotes}` : ""}</p>

    {#if !game.local}
      <h3 class="label">Saves in this browser</h3>
      {#if saves.length}
        <ul class="saves">{#each saves as save (save.key)}<li><span class="save-name">{save.name}</span><span class="save-size">{formatBytes(save.bytes)}</span></li>{/each}</ul>
      {:else}<p class="text muted">None yet. Flash games keep their progress here when they save.</p>{/if}
    {/if}
  </div>
  {#if !game.local}
    <div class="theme-toolbar" aria-label="Saves of this game">
      <button class="theme-control sq-3" type="button" onclick={exportSaves}><iconify-icon icon="mdi:content-save-outline"></iconify-icon>Export</button>
      <button class="theme-control sq-3" type="button" onclick={importSaves}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon>Import</button>
      <div class="bar-fill"></div>
      <button class="icon-button theme-control" type="button" aria-label="Delete saves" disabled={!saves.length} onclick={removeSaves}><iconify-icon icon="mdi:trash-can-outline"></iconify-icon></button>
    </div>
  {/if}
</div>

<style>
  .panel { position: absolute; inset: var(--zero); display: flex; flex-direction: column; background: var(--panel); }
  .scroll { flex: 1; min-height: var(--zero); overflow: auto; padding: var(--space-large); }
  .panel > .theme-toolbar { margin-top: calc(-1 * var(--line-width)); flex: none; }
  .name { margin: var(--zero); font-family: var(--font-label); font-size: var(--font-size-heading); font-weight: normal; letter-spacing: var(--letter-spacing); }
  .byline { margin: var(--space-small) var(--zero) var(--space-medium); color: var(--muted); font-size: var(--font-size-normal); }
  .facts, .controls { display: grid; grid-template-columns: max-content 1fr; gap: var(--space-small) var(--space-medium); margin: var(--zero) var(--zero) var(--space-medium); font-size: var(--font-size-small); }
  .facts dt, .controls dt { color: var(--muted); text-transform: uppercase; letter-spacing: var(--letter-spacing); }
  .facts dd, .controls dd { margin: var(--zero); overflow-wrap: anywhere; }
  kbd { font-family: var(--font-code); color: var(--text); background: var(--background); border: var(--line-width) solid var(--line); padding: var(--zero) var(--space-small); white-space: nowrap; text-transform: none; letter-spacing: normal; }
  .label { margin: var(--space-large) var(--zero) var(--space-small); font-family: var(--font-label); font-size: var(--font-size-small); font-weight: normal; text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); padding-bottom: var(--space-small); border-bottom: var(--line-width) solid var(--line); }
  .text { margin: var(--zero) var(--zero) var(--space-medium); font-size: var(--font-size-normal); line-height: 1.5; overflow-wrap: anywhere; }
  .muted { color: var(--muted); }
  .sources { list-style: none; margin: var(--zero) var(--zero) var(--space-medium); padding: var(--zero); display: flex; flex-direction: column; gap: var(--space-small); font-size: var(--font-size-small); }
  .sources a { color: var(--accent); text-decoration: none; display: inline-flex; align-items: center; gap: var(--space-small); overflow-wrap: anywhere; }
  .sources a:hover { text-decoration: underline; }
  .status { color: var(--accent); font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-size: var(--font-size-small); margin-right: var(--space-small); }
  .status.partial { color: var(--color-error); }
  .saves { list-style: none; margin: var(--zero) var(--zero) var(--space-medium); padding: var(--zero); font-size: var(--font-size-small); }
  .saves li { display: flex; justify-content: space-between; gap: var(--space-medium); height: var(--row-height); align-items: center; border-bottom: var(--line-width) solid var(--line); }
  .save-name { font-family: var(--font-code); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .save-size { color: var(--muted); font-family: var(--font-code); }
</style>
