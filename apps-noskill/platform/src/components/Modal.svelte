<script>
  let { title = '', onclose, width = 560, children, testid = '' } = $props();
  function key(e) { if (e.key === 'Escape') { e.stopPropagation(); onclose && onclose(); } }
</script>

<svelte:window onkeydown={key} />
<div class="shade" role="presentation" onpointerdown={(e) => { if (e.target === e.currentTarget) onclose && onclose(); }}>
  <div class="panel" style="width:min({width}px, 94vw)" role="dialog" aria-modal="true" aria-label={title} data-testid={testid}>
    <header>
      <h2 class="title-font">{title}</h2>
      <button class="x" onclick={() => onclose && onclose()} aria-label="Close">✕</button>
    </header>
    <div class="body">{@render children?.()}</div>
  </div>
</div>

<style>
  .shade { position: fixed; inset: 0; background: rgba(3, 6, 18, 0.72); backdrop-filter: blur(3px); display: grid; place-items: center; z-index: 50; }
  .panel { background: linear-gradient(#18254d, #101a3a); border: 1px solid var(--line2); border-radius: 14px; box-shadow: 0 20px 60px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.08); max-height: 90vh; display: flex; flex-direction: column; }
  header { display: flex; align-items: center; padding: 12px 16px; border-bottom: 1px solid var(--line); }
  h2 { margin: 0; font-size: 18px; flex: 1; color: var(--accent); text-shadow: 0 2px 0 #06102a; }
  .x { background: none; border: none; color: var(--dim); font-size: 18px; padding: 4px 8px; border-radius: 6px; }
  .x:hover { background: var(--bg3); color: white; }
  .body { padding: 16px; overflow: auto; }
</style>
