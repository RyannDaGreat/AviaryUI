<!-- Worlds: every world on this device. Play, open to friends, rename, fork, export a zip, put in a folder, delete; import a zip; choose the storage folder. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {agoText, sizeText} from "../game/worlds/record.js";
  import {folderSupport, askPermission} from "../game/worlds/folder.js";
  import {requestPersistence} from "../game/worlds/store.js";
  import {downloadBytes, openBytes} from "./files.js";

  /**
   * @type {{store: import("../game/worlds/store.js").WorldStore, onclose: () => void, onplay: (id: string) => void, onhost: (id: string) => void}}
   * store: the world store. onplay starts a world; onhost starts it and opens it to friends.
   */
  let {store, onclose, onplay, onhost} = $props();
  let modal;
  let worlds = $state.raw([]), note = $state(""), error = $state(""), busy = $state(false);
  let renaming = $state(null);      // {id, text}: the row being renamed
  let deleting = $state(null);      // id of the row waiting for "Delete for good"
  let folderView = $state({state: "none", name: "", issue: ""});
  let persistence = $state("");
  const support = folderSupport();

  /** Command. Reads the list and the folder state again. */
  async function refresh() {
    worlds = await store.list();
    folderView = {state: store.folderState, name: store.folder?.name ?? "", issue: store.folderIssue};
  }

  /** Command. Runs an action of a button: clears the messages, shows the failure in the dialog (and the console), refreshes the list. */
  async function act(fn) {
    note = ""; error = ""; busy = true;
    try { await fn(); }
    catch (err) { error = err.message; console.error(err); }
    finally { busy = false; await refresh(); }
  }

  /** Command. Reads the list, and asks the browser to keep this site's data (once the player has opened this screen). */
  async function start() {
    await act(async () => {});
    const {supported, persisted} = await requestPersistence();
    persistence = !supported ? "This browser cannot be asked to keep this site's data: it may delete it when the disk is nearly full."
      : persisted ? "The browser agreed to keep this site's data." : "The browser did not promise to keep this site's data: it may delete it when the disk is nearly full. Keep a zip or a folder copy of worlds you care about.";
  }
  onMount(() => { modal.open(); start(); return store.subscribe(refresh); });

  const rename = () => act(async () => { await store.rename(renaming.id, renaming.text); renaming = null; });
  const fork = world => act(async () => { const copy = await store.fork(world.id); note = `Made "${copy.name}": a copy that goes its own way from now on.`; });
  const remove = world => act(async () => { await store.remove(world.id); deleting = null; note = `Deleted "${world.name}".`; });
  const exportZip = world => act(async () => { const {fileName, bytes} = await store.zip(world.id); downloadBytes(bytes, fileName, "application/zip"); note = `Saved ${fileName}.`; });
  const toFolder = world => act(async () => { await store.putInFolder(world.id); note = `"${world.name}" is in the folder "${store.folder.name}" and is saved there every time it is saved.`; });
  const outOfFolder = world => act(async () => { await store.leaveFolder(world.id); note = `"${world.name}" is no longer saved to the folder. Its files stay there.`; });

  /** Command. Imports a zip of worlds or a world file. */
  const importFile = () => act(async () => {
    const bytes = await openBytes(".zip,.json,application/zip,application/json");
    if (!bytes) return;
    const added = await store.addFile(bytes);
    note = added.map(a => `Added "${a.meta.name}"${a.copied ? " (you already had a world with that id, so this is another world)" : ""}.`).join(" ");
  });

  /** Command. Lets the player pick the storage folder. The picker needs this click. Cancelling is fine. */
  const chooseFolder = () => act(async () => {
    let handle;
    try { handle = await window.showDirectoryPicker({id: "penguin-voxel-worlds", mode: "readwrite"}); }
    catch (err) { if (err.name === "AbortError") return; throw err; }
    await store.useFolder(handle);
    const written = store.folderState === "granted" ? await store.syncFolder() : 0;
    note = `Using the folder "${handle.name}". ${written} world${written === 1 ? " is" : "s are"} in it now. Use "Save to folder" on a world to put it there.`;
  });

  /** Command. The browser asks again for access to the folder (after a restart). Needs this click. */
  const allow = () => act(async () => {
    const answer = await askPermission(store.folder.root);
    await store.refreshFolder();
    if (answer !== "granted") throw new Error(`The browser said ${answer}: the folder cannot be written.`);
    const written = await store.syncFolder();
    note = `The folder "${store.folder.name}" is allowed. ${written} world${written === 1 ? "" : "s"} written.`;
  });

  /** Command. Brings worlds in from the folder that this device does not have (after the browser's data was cleared). */
  const loadFolder = () => act(async () => {
    const {added, already, broken} = await store.loadFolder();
    note = `Loaded ${added.length} world${added.length === 1 ? "" : "s"} from the folder (${already} already here).`;
    if (broken.length) error = broken.map(b => `The folder "${b.folderName}" is not a readable world: ${b.error}`).join(" ");
  });

  const forget = () => act(async () => { await store.forgetFolder(); note = "No longer using the folder. The files stay where they are."; });
</script>

<Modal bind:this={modal} title="Worlds" class="wide" cancel="Close" {onclose}>
  <div class="section-title">Worlds on this device ({worlds.length})</div>
  {#if !worlds.length}<p class="note">No saved worlds yet. A new world is saved here as you play it. You can also import a zip or load worlds from a folder.</p>{/if}
  <div class="worlds">
    {#each worlds as w (w.id)}
      <div class="world" data-world={w.id}>
        <div class="line">
          {#if renaming?.id === w.id}
            <label class="bar-field"><input aria-label="World name" bind:value={renaming.text} onkeydown={e => { if (e.key === "Enter") rename(); if (e.key === "Escape") { e.stopPropagation(); renaming = null; } }} spellcheck="false" /></label>
            <button class="theme-control bar-primary" type="button" use:squares={{min: 3}} disabled={busy} onclick={rename}>Save name</button>
            <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => renaming = null}>Cancel</button>
          {:else}
            <span class="who">{w.name}</span>
            <span class="note">played {agoText(w.savedAt, Date.now())}</span>
          {/if}
        </div>
        <div class="note facts">seed "{w.seed}", {sizeText(w.bytes)}, {w.cells} changed block{w.cells === 1 ? "" : "s"}{#if w.forkedFrom}, fork of "{w.forkedFrom.name}"{/if}{#if w.inviteId}, has a friends link{/if}{#if w.folderName}, in folder {store.folder?.name ?? "(not chosen)"}/{w.folderName}{/if}</div>
        <div class="joined-controls" role="group" aria-label={`Actions for ${w.name}`}>
          <button class="theme-control bar-primary" type="button" use:squares={{min: 3}} disabled={busy} onclick={() => onplay(w.id)}>Play</button>
          <button class="theme-control" type="button" use:squares={{min: 4}} disabled={busy} title="Play this world and open it to friends with its link" onclick={() => onhost(w.id)}>Open to friends</button>
          <button class="theme-control" type="button" use:squares={{min: 3}} disabled={busy} onclick={() => renaming = {id: w.id, text: w.name}}>Rename</button>
          <button class="theme-control" type="button" use:squares={{min: 3}} disabled={busy} title="Make a copy of this world, with everything built in it, that goes its own way from now on" onclick={() => fork(w)}>Fork</button>
          <button class="theme-control" type="button" use:squares={{min: 3}} disabled={busy} title="Download this world as a zip file (works in every browser)" onclick={() => exportZip(w)}>Zip</button>
          {#if support.ok}
            {#if w.folderName}<button class="theme-control" type="button" use:squares={{min: 4}} disabled={busy} onclick={() => outOfFolder(w)}>Leave folder</button>
            {:else}<button class="theme-control" type="button" use:squares={{min: 4}} disabled={busy || folderView.state !== "granted"} title={folderView.state === "granted" ? "Write this world to the storage folder" : "Choose the folder first, and allow access"} onclick={() => toFolder(w)}>Save to folder</button>{/if}
          {/if}
          {#if deleting === w.id}
            <button class="theme-control bar-primary" type="button" use:squares={{min: 4}} disabled={busy} onclick={() => remove(w)}>Delete for good</button>
            <button class="theme-control" type="button" use:squares={{min: 3}} onclick={() => deleting = null}>Keep</button>
          {:else}
            <button class="theme-control" type="button" use:squares={{min: 3}} disabled={busy} title={w.folderName ? "Deletes the world here and its folder in the storage folder" : "Deletes the world from this browser"} onclick={() => deleting = w.id}>Delete</button>
          {/if}
        </div>
      </div>
    {/each}
  </div>

  <div class="section-title">Import</div>
  <div class="theme-toolbar framed" aria-label="Import"><button class="theme-control" type="button" use:squares={{min: 5}} disabled={busy} onclick={importFile}>Import zip or world file</button></div>
  <p class="note">A zip made with Zip holds the whole world. An imported world never replaces one you have.</p>

  <div class="section-title">Where worlds are kept</div>
  <p>Worlds are kept in this browser. Clearing the site's data in the browser deletes them.</p>
  <p class="note" data-persistence>{persistence}</p>
  {#if !support.ok}
    <p data-folder-unsupported>{support.why}</p>
  {:else}
    <p>A folder on your disk keeps worlds when the browser's data is cleared. Choose a folder, then use "Save to folder" on the worlds you want in it. Each becomes a folder of files there.</p>
    <div class="theme-toolbar framed" aria-label="Storage folder">
      <span class="bar-text bar-fill" data-folder-state>{folderView.state === "none" ? "No folder chosen." : `Folder "${folderView.name}": ${folderView.state === "granted" ? "allowed" : "needs your permission again"}.`}</span>
      <button class="theme-control" type="button" use:squares={{min: 4}} disabled={busy} onclick={chooseFolder}>{folderView.state === "none" ? "Choose folder" : "Other folder"}</button>
      {#if folderView.state === "prompt" || folderView.state === "denied"}<button class="theme-control bar-primary" type="button" use:squares={{min: 5}} disabled={busy} onclick={allow}>Allow folder access</button>{/if}
      {#if folderView.state === "granted"}<button class="theme-control" type="button" use:squares={{min: 5}} disabled={busy} onclick={loadFolder}>Load worlds from folder</button>{/if}
      {#if folderView.state !== "none"}<button class="theme-control" type="button" use:squares={{min: 4}} disabled={busy} onclick={forget}>Stop using folder</button>{/if}
    </div>
    {#if folderView.issue}<p class="error-text" role="alert">{folderView.issue}</p>{/if}
  {/if}
  {#if note}<p class="note" role="status">{note}</p>{/if}
  {#if error}<p class="error-text" role="alert">{error}</p>{/if}
</Modal>

<style>
  .worlds { display: flex; flex-direction: column; }
  .world { display: flex; flex-direction: column; gap: var(--space-small); padding: var(--space-medium) var(--zero); border-bottom: var(--line-width) solid var(--line); }
  .line { display: flex; align-items: center; gap: var(--space-medium); min-height: var(--toolbar-height); font-size: var(--font-size-normal); }
  .line .who { flex: 1; }
  .facts { word-break: break-word; }
  .world :global(.joined-controls) { flex-wrap: wrap; }
</style>
