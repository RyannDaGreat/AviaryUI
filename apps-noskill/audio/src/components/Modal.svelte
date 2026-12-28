<script>
  let { title, width = 460, onclose, children, footer } = $props();
</script>

<div class="scrim" role="presentation" onpointerdown={(e) => { if (e.target === e.currentTarget) onclose && onclose(); }}>
  <div class="modal" style="width:min({width}px, 94vw)" role="dialog" aria-modal="true" aria-label={title}>
    <header>
      <h2>{title}</h2>
      <button class="x" aria-label="Close dialog" onclick={() => onclose && onclose()}>✕</button>
    </header>
    <div class="content">{@render children?.()}</div>
    {#if footer}<footer>{@render footer()}</footer>{/if}
  </div>
</div>

<style>
  .scrim { position: fixed; inset: 0; background: rgba(3, 8, 18, 0.62); backdrop-filter: blur(2px); display: flex; align-items: center; justify-content: center; z-index: 200; }
  .modal { background: linear-gradient(#14213c, #101a30); border: 1px solid var(--line2); border-radius: 12px; box-shadow: 0 24px 70px rgba(0, 0, 0, 0.6); max-height: 92vh; display: flex; flex-direction: column; }
  header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--line); }
  h2 { margin: 0; font-size: 16px; font-weight: 650; }
  .x { background: none; border: none; color: var(--muted); font-size: 15px; width: 26px; height: 26px; border-radius: 5px; }
  .x:hover { background: #26395f; color: #fff; }
  .content { padding: 14px 16px; overflow: auto; }
  footer { display: flex; gap: 8px; align-items: center; padding: 12px 16px; border-top: 1px solid var(--line); }
</style>
