<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {prompting} from "./prompt.svelte.js";

  let modal = $state(), text = $state(""), accepted = false;
  $effect(() => { if (prompting.current) { text = prompting.current.value; accepted = false; tick().then(() => modal.open()); } });

  /** Command. Resolves the open question with the text (accepted) or null and closes it. */
  function finish() {
    const {resolve} = prompting.current;
    prompting.current = null;
    resolve(accepted ? text : null);
  }
  /** Command. Accepts the text and closes the dialog. */
  function accept() { accepted = true; modal.close(); }
</script>

{#if prompting.current}
  <Modal bind:this={modal} title={prompting.current.title} class="fit" onclose={finish}>
    <form class="prompt" onsubmit={event => { event.preventDefault(); accept(); }}>
      <label class="field"><span class="bar-label">{prompting.current.label}</span><input class="theme-control" type="text" bind:value={text} autocomplete="off" spellcheck="false" aria-label={prompting.current.label} /></label>
      <p class="hint">{prompting.current.hint}</p>
    </form>
    {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={accept}>{prompting.current.ok}</button>{/snippet}
  </Modal>
{/if}

<style>
  .prompt { display: flex; flex-direction: column; gap: var(--space-small); width: var(--editor-prompt-width); max-width: var(--full); }
  .field { display: flex; align-items: center; gap: var(--space-medium); }
  .field input { flex: 1; min-width: var(--zero); height: var(--toolbar-height); padding: var(--zero) var(--text-inset); border: var(--line-width) solid var(--line); background: var(--background); color: var(--text); font-family: var(--font-code); }
  .field input:focus { border-color: var(--strong-line); outline: none; }
  .hint { margin: var(--zero); min-height: calc(2 * var(--font-size-normal) * 1.4); color: var(--muted); font-size: var(--font-size-small); }  /* reserved: the dialog must not jump while typing */
</style>
