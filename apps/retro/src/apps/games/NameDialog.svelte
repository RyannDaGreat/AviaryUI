<!--
  A new best score: the message and a name field. Answers the typed name (or null on Cancel).
  Inputs (win.args): message, name (the last name typed)
-->
<script>
  import {untrack} from "svelte";
  import GameDialog from "./GameDialog.svelte";

  let {os, win} = $props();
  const uid = $props.id();
  const message = untrack(() => win.args.message);
  let name = $state(untrack(() => win.args.name));
  let field = $state();
  $effect(() => { field?.select(); });
</script>

<GameDialog {os} {win} value={() => name.trim() || "Anonymous"}>
  <p class="msg">{message}</p>
  <label for="{uid}-name">Name:</label>
  <input id="{uid}-name" class="r-field name" bind:value={name} bind:this={field} />
</GameDialog>

<style>
  .msg { --msg-w: 200px; margin: 0; width: var(--msg-w); white-space: pre-wrap; line-height: 1.35; }
  .name { width: 100%; }
</style>
