<script>
  import { toasts, dismissToast, confirmState, answerConfirm } from '../lib/ui.svelte.js';
  import Modal from './Modal.svelte';
</script>

<div class="toasts" aria-live="polite" data-testid="toasts">
  {#each toasts as t (t.id)}
    <button class="toast {t.kind}" onclick={() => dismissToast(t.id)}>{t.msg}</button>
  {/each}
</div>

{#if confirmState.open}
  <Modal title={confirmState.title} onclose={() => answerConfirm(false)} width={440} testid="confirm">
    <p class="msg">{confirmState.message}</p>
    <div class="row" style="justify-content:flex-end; margin-top:16px">
      {#each confirmState.buttons as b}
        <button class="btn {b.kind || ''}" onclick={() => answerConfirm(b.value)}>{b.label}</button>
      {/each}
    </div>
  </Modal>
{/if}

<style>
  .toasts { position: fixed; left: 50%; bottom: 40px; transform: translateX(-50%); display: flex; flex-direction: column; gap: 8px; z-index: 100; align-items: center; pointer-events: none; }
  .toast { pointer-events: auto; background: #172652; border: 1px solid var(--line2); border-left: 5px solid var(--accent); color: var(--text); border-radius: 8px; padding: 9px 16px; max-width: min(80vw, 640px); box-shadow: 0 6px 24px rgba(0,0,0,.5); text-align: left; animation: pop .18s ease-out; font-size: 14px; }
  .toast.error { border-left-color: var(--bad); background: #3a1530; }
  .toast.good { border-left-color: var(--good); }
  .toast.warn { border-left-color: var(--accent2); }
  .msg { margin: 0; line-height: 1.5; white-space: pre-wrap; }
  @keyframes pop { from { transform: translateY(10px) scale(.96); opacity: 0; } }
</style>
