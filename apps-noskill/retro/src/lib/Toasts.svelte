<script>
  import { ui, dismissToast } from './store.svelte.js';
</script>

<div class="toasts" role="status" aria-live="polite" data-testid="toasts">
  {#each ui.toasts as t (t.id)}
    <div class="toast {t.kind}" data-testid="toast">
      <span>{t.message}</span>
      <button aria-label="Dismiss message" onclick={() => dismissToast(t.id)}>×</button>
    </div>
  {/each}
</div>

<style>
  .toasts {
    position: fixed;
    bottom: 16px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 400;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: min(560px, calc(100vw - 24px));
    pointer-events: none;
  }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    background: #17304a;
    color: #fff;
    border-radius: 12px;
    padding: 10px 14px;
    box-shadow: var(--shadow-lg);
    border-left: 6px solid var(--c-blue);
    font-size: 0.95rem;
    animation: rise 0.18s ease-out;
  }
  .toast span {
    flex: 1;
  }
  .toast.success {
    border-left-color: var(--c-green);
  }
  .toast.warn {
    border-left-color: var(--c-gold);
  }
  .toast.error {
    border-left-color: var(--c-red);
    background: #5a1d24;
  }
  .toast button {
    border: 0;
    background: none;
    color: inherit;
    font-size: 1.3rem;
    line-height: 1;
    cursor: pointer;
    opacity: 0.75;
  }
  @keyframes rise {
    from {
      transform: translateY(8px);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .toast {
      animation: none;
    }
  }
</style>
