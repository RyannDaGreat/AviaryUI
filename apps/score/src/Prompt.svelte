<!--
  Prompt: a one-line question in a dialog (chord symbol, lyrics, tempo ...). Mount once; commands call dialogs.prompt({title,
  label, value, hint}) and get the typed text, or null when cancelled. The hint line keeps its height so the dialog never jumps.
-->
<script>
  import {onMount, tick} from 'svelte';
  import Modal from './aviary/svelte/Modal.svelte';
  import {squares} from './aviary/bar/squares.js';
  import {dialogs} from './ui.js';

  let modal = $state();
  let field = $state();
  let request = $state({title: '', label: '', value: '', hint: ''});
  let text = $state('');
  let resolver = null;
  let answered = false;

  /** Command. Show the prompt. Resolves with the text or null. */
  function ask(options) {
    request = {title: options.title, label: options.label, hint: options.hint ?? '', value: options.value ?? ''};
    text = request.value;
    answered = false;
    return new Promise(resolve => { resolver = resolve; modal.open(); tick().then(() => field.select()); });  // once the field shows the new text, select it: typing replaces it
  }

  /** Command. Finish with the typed text (ok) or null. */
  function finish(value) {
    if (answered) return;
    answered = true;
    resolver?.(value);
    modal.close();
  }
  onMount(() => { dialogs.prompt = ask; });
</script>

<Modal bind:this={modal} title={request.title} class="fit" onclose={() => finish(null)}>
  <div class="theme-toolbar framed" aria-label={request.title}>
    <span class="bar-label joined-control" use:squares={{min: 3}}>{request.label}</span>
    <label class="bar-field"><input type="text" aria-label={request.label} bind:this={field} bind:value={text} onkeydown={event => { if (event.key === 'Enter') { event.preventDefault(); finish(text); } }} /></label>
  </div>
  <p class="hint">{request.hint}</p>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={() => finish(text)}>OK</button>{/snippet}
</Modal>

<style>
  .hint { margin: var(--space-medium) var(--zero) var(--zero); min-height: calc(2 * 1lh); max-width: calc(16 * var(--toolbar-step)); color: var(--muted); font-size: var(--font-size-small); }
  :global(.modal.fit .framed) { min-width: calc(12 * var(--toolbar-step)); }
</style>
