<script>
  import { app, dismissToast } from '../lib/state.svelte.js';
</script>

{#if app.busy}
  <div class="busy" role="status" aria-live="polite">
    <div class="box">
      <div class="spin"></div>
      <div class="txt">{app.busy.text}</div>
      {#if app.busy.progress != null}
        <div class="bar"><div class="fill" style="width:{Math.round(app.busy.progress * 100)}%"></div></div>
      {/if}
    </div>
  </div>
{/if}

<div class="toasts" aria-live="polite">
  {#each app.toasts as t (t.id)}
    <div class="toast {t.kind}" role={t.kind === 'error' ? 'alert' : 'status'}>
      <span class="ic">{t.kind === 'error' ? '⚠' : t.kind === 'warn' ? '!' : t.kind === 'ok' ? '✓' : 'i'}</span>
      <span class="m">{t.msg}</span>
      {#if t.action}<button class="btn small" onclick={() => { t.action.run(); dismissToast(t.id); }}>{t.action.label}</button>{/if}
      <button class="x" aria-label="Dismiss" onclick={() => dismissToast(t.id)}>✕</button>
    </div>
  {/each}
</div>

<style>
  .busy { position: fixed; inset: 0; background: rgba(3, 8, 18, 0.55); display: flex; align-items: center; justify-content: center; z-index: 300; cursor: progress; }
  .box { background: #101c34; border: 1px solid var(--line2); border-radius: 12px; padding: 20px 28px; min-width: 280px; display: flex; flex-direction: column; align-items: center; gap: 12px; box-shadow: 0 18px 60px rgba(0, 0, 0, 0.6); }
  .spin { width: 30px; height: 30px; border-radius: 50%; border: 3px solid #25406d; border-top-color: var(--accent); animation: sp 0.8s linear infinite; }
  @keyframes sp { to { transform: rotate(360deg); } }
  .bar { width: 100%; height: 6px; background: #0a1325; border-radius: 3px; overflow: hidden; }
  .fill { height: 100%; background: linear-gradient(90deg, var(--accent), var(--mint)); transition: width 0.15s; }
  .toasts { position: fixed; left: 16px; bottom: 42px; display: flex; flex-direction: column; gap: 8px; z-index: 400; max-width: min(520px, 90vw); }
  .toast { display: flex; align-items: center; gap: 10px; padding: 9px 12px; background: #14223f; border: 1px solid var(--line2); border-left: 4px solid var(--accent); border-radius: 8px; box-shadow: 0 8px 28px rgba(0, 0, 0, 0.5); animation: in 0.2s ease-out; }
  @keyframes in { from { transform: translateY(10px); opacity: 0; } }
  .toast.ok { border-left-color: var(--mint); }
  .toast.warn { border-left-color: var(--warm); }
  .toast.error { border-left-color: var(--danger); background: #321522; }
  .ic { font-weight: 800; }
  .m { flex: 1; line-height: 1.4; }
  .x { background: none; border: none; color: var(--muted); }
  .x:hover { color: #fff; }
</style>
