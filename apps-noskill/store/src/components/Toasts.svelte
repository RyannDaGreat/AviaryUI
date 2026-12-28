<script>
  import { app, dismissToast } from '../lib/state.svelte.js';
  import Icon from './Icon.svelte';
</script>

<div class="toasts" aria-live="polite" role="status">
  {#each app.toasts as t (t.id)}
    <div class="toast {t.kind}">
      <Icon name={t.kind === 'error' ? 'alert' : t.kind === 'ok' ? 'check' : 'info'} size={18} />
      <span class="msg">{t.msg}</span>
      {#if t.link}
        <a class="act" href={t.link.href} download={t.link.download} onclick={() => dismissToast(t.id)}>{t.link.label}</a>
      {/if}
      {#if t.action}
        <button class="act" onclick={() => { t.action.fn(); dismissToast(t.id); }}>{t.action.label}</button>
      {/if}
      <button class="x" aria-label="Dismiss" onclick={() => dismissToast(t.id)}><Icon name="close" size={14} /></button>
    </div>
  {/each}
</div>

<style>
  .toasts {
    position: fixed;
    top: 124px;
    right: 14px;
    z-index: 200;
    display: grid;
    gap: 8px;
    width: min(430px, calc(100vw - 24px));
    pointer-events: none;
  }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 10px;
    background: #10283b;
    color: #eef6fb;
    padding: 11px 14px;
    border-radius: 14px;
    box-shadow: var(--shadow-lg);
    font-size: 0.92rem;
    border-left: 5px solid #5f84a0;
    animation: pop 0.25s ease both;
  }
  .toast.ok { border-left-color: #35c07a; }
  .toast.warn { border-left-color: #f0b429; }
  .toast.error { border-left-color: #ff6b5e; background: #3a1512; }
  .msg { flex: 1; }
  .act {
    color: var(--beak);
    font-weight: 700;
    background: none;
    border: 0;
    cursor: pointer;
    text-decoration: underline;
    white-space: nowrap;
    padding: 0;
  }
  .x {
    background: none;
    border: 0;
    color: inherit;
    opacity: 0.6;
    cursor: pointer;
    padding: 2px;
  }
  .x:hover { opacity: 1; }
  @keyframes pop {
    from { opacity: 0; transform: translateY(10px) scale(0.98); }
    to { opacity: 1; transform: none; }
  }
</style>
