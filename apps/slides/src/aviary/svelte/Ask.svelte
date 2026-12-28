<script>
  import {tick} from "svelte";
  import Modal from "./Modal.svelte";
  import {squares} from "../bar/squares.js";  // (slides audit) footer buttons are whole squares wide, as in Modal
  import {question} from "../javascript/ask.svelte.js";
  let modal = $state(), chosen = null;
  $effect(() => { if (question.current) { chosen = null; tick().then(() => modal.open()); } });
  /** Command. Answers the open question and closes it. */
  function answer() { const {resolve} = question.current; question.current = null; resolve(chosen); }
</script>

{#snippet choice({value, label})}
  <button class="theme-control" class:theme-primary={value === question.current.choices.at(-1).value} type="button" {value} use:squares={{min: 2}} onclick={() => { chosen = value; modal.close(); }}>{label}</button>
{/snippet}
{#if question.current}
  <Modal bind:this={modal} title={question.current.title} class="fit" cancel={null} onclose={answer}>
    <p>{question.current.text}</p>
    {#snippet start()}{#each question.current.choices.filter(({value}) => value === "cancel") as each}{@render choice(each)}{/each}{/snippet}
    {#snippet actions()}{#each question.current.choices.filter(({value}) => value !== "cancel") as each}{@render choice(each)}{/each}{/snippet}
  </Modal>
{/if}

<style>
  p { margin: var(--zero); overflow-wrap: anywhere; white-space: pre-line; }  /* a question may list lines */
</style>
