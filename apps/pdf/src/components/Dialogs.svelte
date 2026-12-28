<!--
  Dialogs: the app's modal forms, each mounted only while open (app.dialog): keyboard shortcuts, document properties,
  split into files, and the password a protected file asks for. Built from the shared Modal; each field is a framed bar.
-->
<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import KeyCombo from "../aviary/svelte/KeyCombo.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app, savePartsOf, say} from "../lib/app.svelte.js";
  import {parsePageList, splitEvery} from "../lib/pageOps.js";

  let {doc, commands} = $props();

  const SPLIT_DEFAULT_SIZE = 1;  // "every N pages" starts at one page per file
  let modal = $state();
  let info = $state({});
  let splitMode = $state("every");
  let splitSize = $state(String(SPLIT_DEFAULT_SIZE));
  let splitRanges = $state("");
  let password = $state("");

  const shortcutGroups = $derived(Map.groupBy(commands.palette({}).filter(c => c.keys), c => c.group ?? "Other"));
  const splitParts = $derived.by(() => {
    try {
      if (splitMode === "every") {
        const n = Number.parseInt(splitSize, 10);
        if (!(n >= 1)) throw new Error("Enter how many pages go in each file.");
        return {parts: splitEvery(doc.state.pages.length, n).map((indices, i) => ({name: `part ${i + 1}`, indices})), error: ""};
      }
      const groups = splitRanges.split(";").map(s => s.trim()).filter(Boolean);
      if (!groups.length) throw new Error("Enter page ranges, like 1-3; 4-6; 7-");
      return {parts: groups.map(g => ({name: `pages ${g.replace(/\s+/g, "")}`, indices: parsePageList(g, doc.state.pages.length)})), error: ""};
    } catch (error) {
      return {parts: [], error: error.message};
    }
  });

  // Document properties are copied when the dialog opens, so edits stay local until Save.
  $effect(() => { if (app.dialog === "info") info = {...doc.state.info}; });
  $effect(() => { if (app.dialog || app.password) tick().then(() => modal?.open()); });

  /** Command. Close whichever dialog is open and forget its state. */
  function done() {
    if (app.password) {
      const {resolve} = app.password;
      app.password = null;
      resolve(null);  // closing without Open: the user gave up on the file
    }
    app.dialog = null;
  }

  /** Command. Open the file with the typed password. */
  function submitPassword() {
    const {resolve} = app.password;
    const typed = password;
    password = "";
    app.password = null;
    resolve(typed);
    modal.close();
  }

  /** Command. Keep the edited document properties as one edit. */
  function saveInfo() {
    doc.commit({...doc.state, info: {...info}});
    modal.close();
  }

  /** Command. Make the split files. */
  async function split() {
    if (splitParts.error) { say(splitParts.error, "error"); return; }
    modal.close();
    await savePartsOf(doc, splitParts.parts);
  }
</script>

{#if app.password}
  <Modal bind:this={modal} title="Password" cancel="Cancel" onclose={done}>
    <p class="lead">"{app.password.name}" is protected. {app.password.wrong ? "That password did not work. Try again." : "Enter its password to open it."}</p>
    <div class="theme-toolbar framed" aria-label="Password bar"><span class="bar-label joined-control sq-3">Password</span>
      <label class="bar-field"><input type="password" bind:value={password} aria-label="Password" onkeydown={event => { if (event.key === "Enter") submitPassword(); }} /></label></div>
    {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={submitPassword}>Open</button>{/snippet}
  </Modal>
{:else if app.dialog === "info"}
  <Modal bind:this={modal} title="Document properties" cancel="Cancel" onclose={done}>
    {#each [["Title", "title"], ["Author", "author"], ["Subject", "subject"], ["Keywords", "keywords"]] as [label, key]}
      <div class="theme-toolbar framed" aria-label={`${label} bar`}><span class="bar-label joined-control sq-3">{label}</span>
        <label class="bar-field"><input bind:value={info[key]} aria-label={label} /></label></div>
    {/each}
    {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={saveInfo}>Save</button>{/snippet}
  </Modal>
{:else if app.dialog === "split"}
  <Modal bind:this={modal} title="Split into files" cancel="Cancel" onclose={done}>
    <div class="theme-toolbar framed" aria-label="Split mode">
      <button class="theme-control theme-tab sq-4" class:active={splitMode === "every"} type="button" aria-pressed={splitMode === "every"} onclick={() => { splitMode = "every"; }}>Every N pages</button>
      <button class="theme-control theme-tab sq-4" class:active={splitMode === "ranges"} type="button" aria-pressed={splitMode === "ranges"} onclick={() => { splitMode = "ranges"; }}>Page ranges</button>
    </div>
    {#if splitMode === "every"}
      <div class="theme-toolbar framed" aria-label="Pages per file bar"><span class="bar-label joined-control sq-3">Pages per file</span>
        <label class="bar-field"><input bind:value={splitSize} inputmode="numeric" aria-label="Pages per file" /></label></div>
    {:else}
      <div class="theme-toolbar framed" aria-label="Ranges bar"><span class="bar-label joined-control sq-3">Ranges</span>
        <label class="bar-field"><input bind:value={splitRanges} placeholder="1-3; 4-6; 7-" aria-label="Page ranges, one file per group" /></label></div>
    {/if}
    <p class="hint" role="status">{splitParts.error || `Makes ${splitParts.parts.length} file${splitParts.parts.length === 1 ? "" : "s"}${splitParts.parts.length > 1 ? " in one zip" : ""}.`}</p>
    {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} disabled={Boolean(splitParts.error)} onclick={split}>Split</button>{/snippet}
  </Modal>
{:else if app.dialog === "keys"}
  <Modal bind:this={modal} title="Keyboard shortcuts" class="wide" cancel="Close" onclose={done}>
    <div class="keys">
      {#each [...shortcutGroups] as [group, list]}
        <section><h3>{group}</h3>
          {#each list as command (command.id)}<div class="key-row"><span>{command.label}</span><KeyCombo keys={command.keys} aliases={command.aliases ?? []} /></div>{/each}
        </section>
      {/each}
      <section><h3>Mouse</h3>
        <div class="key-row"><span>Zoom</span><KeyCombo keys={["Ctrl", "Wheel"]} /></div>
        <div class="key-row"><span>Pan</span><KeyCombo keys={["Space", "Drag"]} /></div>
        <div class="key-row"><span>Zoom on a touch screen</span><KeyCombo keys={["Pinch"]} /></div>
      </section>
    </div>
  </Modal>
{/if}

<style>
  .lead { margin: var(--zero) var(--zero) var(--space-large); }
  .hint { margin: var(--space-medium) var(--zero) var(--zero); min-height: calc(2 * var(--row-height)); color: var(--muted); font-size: var(--font-size-small); }  /* two lines reserved, so the dialog does not jump while the user types */
  .keys { column-width: var(--keys-column); column-gap: var(--space-large); }  /* groups flow down the columns, so no row is stretched by the longest group */
  .keys section { break-inside: avoid; margin-bottom: var(--space-large); }
  h3 { margin: var(--zero) var(--zero) var(--space-small); font-family: var(--font-label); font-weight: normal; font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); }
  .key-row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-medium); min-height: var(--row-height); font-size: var(--font-size-normal); }
</style>
