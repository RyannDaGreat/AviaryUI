<!-- The form of one open name prompt (see PromptDialog.svelte). Mounted fresh for each prompt, so its fields start from the request. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {prompting} from "../lib/prompt.svelte.js";
  let {request} = $props();
  let modal = $state(), text = $state(""), answer = null;
  onMount(() => { text = request.initial; modal.open(); });  // the form is mounted once per prompt, so the starting text is read once here
  /** Command. Resolves the prompt (null = cancelled) and clears it; runs when the dialog closes. */
  function finish() { const {resolve} = request; prompting.current = null; resolve(answer); }  // read first: `request` follows prompting.current, which is cleared next
  /** Command. Confirms the text when it is not empty. */
  function confirm() { if (!text.trim()) return; answer = text.trim(); modal.close(); }
</script>

<Modal bind:this={modal} title={request.title} class="fit" onclose={finish}>
  <div class="theme-toolbar framed prompt-bar" aria-label={request.title}>
    <span class="bar-label joined-control sq-2">{request.label}</span>
    <label class="bar-field"><input aria-label={request.label} bind:value={text} onkeydown={event => event.key === "Enter" && confirm()} /></label>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} disabled={!text.trim()} onclick={confirm}>Save</button>{/snippet}
</Modal>

<style>
  .prompt-bar { width: calc(10 * var(--toolbar-step) + var(--line-width)); }
</style>
