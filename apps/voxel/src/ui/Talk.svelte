<!-- A talk with a person or a wizard: what they say, then a few things you can answer. The game keeps the state; this shows it. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";

  let {talk, onpick, onclose} = $props();
  let modal, choices = $state(null);
  onMount(() => modal.open());
  /** Command. After each answer the choices are new buttons; focus the first so Enter and Tab keep working. */
  $effect(() => { void talk.choices; choices?.querySelector("button")?.focus(); });
  export const close = () => modal.close();
</script>

<Modal bind:this={modal} title={`Talk to ${talk.name}`} cancel="Walk away" {onclose}>
  <div class="plain-body talk-body">
    <strong>{talk.name}</strong>
    {#each talk.lines as line}<p class="talk-line">{line}</p>{/each}
    <div class="talk-choices" bind:this={choices}>
      {#each talk.choices as c}
        <span class="joined-controls"><button class="theme-control talk-choice" type="button" use:squares={{min: 6}} onclick={() => onpick(c.index)}>{c.text}</button></span>
      {/each}
    </div>
  </div>
</Modal>

<style>
  /* A long talk at a big UI scale scrolls inside the window (the modal is a column capped between the bars) instead of cutting the reply buttons off. */
  :global(.modal .body:has(> .talk-body)) { min-height: var(--zero); overflow-y: auto; }
</style>
