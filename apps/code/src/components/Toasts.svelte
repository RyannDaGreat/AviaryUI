<!--
  Toasts — short messages above the status bar, newest at the bottom. Errors stay until dismissed.
-->
<script>
  import {toasts, dismiss} from "../lib/notify.svelte.js";

  const ICONS = {info: "mdi:information-outline", warn: "mdi:alert-outline", error: "mdi:alert-circle-outline"};
</script>

<div class="toasts" aria-live="polite">
  {#each toasts as toast (toast.id)}
    <div class="toast {toast.kind}" role={toast.kind === "error" ? "alert" : "status"}>
      <iconify-icon icon={ICONS[toast.kind]}></iconify-icon>
      <span class="message">{toast.message}</span>
      {#each toast.actions as action}<button type="button" class="theme-control act" onclick={() => { dismiss(toast.id); action.run(); }}>{action.label}</button>{/each}
      <button type="button" class="close" aria-label="Dismiss" onclick={() => dismiss(toast.id)}><iconify-icon icon="mdi:close"></iconify-icon></button>
    </div>
  {/each}
</div>

<style>
  .toasts { position: fixed; right: var(--space-large); bottom: calc(var(--toolbar-height) + var(--space-large)); z-index: calc(var(--overlay-z-index) + 20); display: flex; flex-direction: column; gap: var(--space-small); align-items: flex-end; pointer-events: none; }
  .toast { pointer-events: auto; display: flex; align-items: center; gap: var(--space-medium); min-height: var(--toolbar-height); max-width: calc(16 * var(--toolbar-step)); padding: var(--space-small) var(--space-medium); background: var(--raised); border: var(--line-width) solid var(--strong-line); color: var(--text); }
  .toast.error { border-color: var(--color-error-ink); }
  .toast.error iconify-icon:first-child { color: var(--color-error-ink); }
  .toast.warn iconify-icon:first-child { color: var(--color-warn-ink); }
  .toast.info iconify-icon:first-child { color: var(--accent); }
  .message { flex: 1; min-width: var(--zero); line-height: 1.4; overflow-wrap: anywhere; }
  .act { height: var(--toolbar-height); border: var(--line-width) solid var(--line); }
  .close { display: grid; place-items: center; width: var(--icon-size); height: var(--icon-size); padding: var(--zero); border: var(--zero); background: none; color: var(--muted); cursor: pointer; }
  .close:hover { color: var(--accent); }
</style>
