<!--
  Toast: the last message (app.message), one bar flush under the top bar. Information fades after a while; an error stays
  until it is closed, because the user may be looking at the photo when it appears.
-->
<script>
  import {app} from "../state/app.svelte.js";

  const INFO_MS = 4000;  // how long an information message stays: long enough to read one line
  let message = $derived(app.message);

  $effect(() => {
    if (!message || message.kind === "error") return;
    const at = message.at;
    const timer = setTimeout(() => { if (app.message?.at === at) app.message = null; }, INFO_MS);
    return () => clearTimeout(timer);
  });
</script>

{#if message}
  <div class="toast theme-toolbar framed" class:error={message.kind === "error"} role={message.kind === "error" ? "alert" : "status"}>
    <span class="icon joined-control"><iconify-icon icon={message.kind === "error" ? "mdi:alert-circle-outline" : "mdi:information-outline"}></iconify-icon></span>
    <span class="bar-text text" title={message.text}>{message.text}</span>
    <button class="icon-button theme-control" type="button" aria-label="Dismiss" title="Dismiss" onclick={() => { app.message = null; }}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
{/if}

<style>
  .toast { position: absolute; top: var(--zero); left: 50%; transform: translateX(-50%); width: min(var(--toast-width), var(--full)); z-index: calc(var(--overlay-z-index) - 1); }
  .icon { display: grid; place-items: center; flex: none; width: var(--toolbar-height); color: var(--accent); background: var(--panel); }
  .error .icon { color: var(--color-error); }
  .text { flex: 1; color: var(--text); }
</style>
