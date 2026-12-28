<!--
  AboutDialog — what Penguin Code is, what it runs on, and where your files are. Opens when ui.about is true.
-->
<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import Logo from "./Logo.svelte";
  import {ui} from "../lib/ui.svelte.js";

  const PARTS = [
    ["Monaco", "the editor, and its JavaScript, TypeScript, CSS, HTML and JSON language services"],
    ["Pyodide", "Python, running in a worker"],
    ["xterm.js", "the terminal"],
    ["marked", "Markdown"],
    ["fflate", "zip files"],
  ];
  let modal = $state();
  $effect(() => { if (ui.about && modal) tick().then(() => modal.open()); });
</script>

<Modal bind:this={modal} title="About Penguin Code" cancel="Close" class="fit" onclose={() => { ui.about = false; }}>
  <div class="about">
    <Logo size="calc(3 * var(--toolbar-height))" />
    <div class="text">
      <p class="lead">Penguin Code runs entirely in your browser.</p>
      <p>Projects are stored in this browser, or linked to a real folder on your computer (where the browser allows it). Nothing is uploaded.</p>
      <ul>{#each PARTS as [name, what]}<li><strong>{name}</strong> {what}</li>{/each}</ul>
    </div>
  </div>
</Modal>

<style>
  .about { display: flex; gap: var(--space-large); align-items: flex-start; color: var(--accent); }
  .text { color: var(--text); max-width: calc(14 * var(--toolbar-step)); }
  p { margin: var(--zero) var(--zero) var(--space-medium); line-height: 1.5; }
  .lead { font-family: var(--font-label); text-transform: uppercase; font-size: var(--font-size-normal); }
  ul { margin: var(--zero); padding-left: var(--space-large); color: var(--muted); line-height: 1.6; }
  strong { color: var(--text); font-weight: normal; }
</style>
