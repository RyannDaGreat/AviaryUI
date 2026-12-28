<!-- One-line text prompt (profile names). Mount once. Enter confirms, Escape cancels. -->
<script>
  import PromptForm from "./PromptForm.svelte";
  import {prompting} from "../lib/prompt.svelte.js";
</script>

{#if prompting.current}
  {#key prompting.current}<PromptForm request={prompting.current} />{/key}
{/if}
