<script>
  import Icon from './Icon.svelte';
  let { title, onclose, wide = false, children, footer = null } = $props();
  let dlg = $state(null);
  $effect(() => {
    const prev = document.activeElement;
    dlg && dlg.focus();
    return () => prev && prev.focus && prev.focus();
  });
  function key(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onclose();
    }
    if (e.key === 'Tab' && dlg) {
      const f = [...dlg.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),select,textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dlg)) (e.preventDefault(), last.focus());
      else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
    }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class={["dlg card", { "wide": wide }]} role="dialog" aria-modal="true" aria-label={title} tabindex="-1" bind:this={dlg} onkeydown={key}>
    <div class="dh">
      <h2>{title}</h2>
      <button class="iconbtn" onclick={onclose} aria-label="Close dialog"><Icon name="close" /></button>
    </div>
    <div class="db">{@render children()}</div>
    {#if footer}<div class="df">{@render footer()}</div>{/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 120;
    background: rgba(8, 20, 30, 0.55);
    backdrop-filter: blur(3px);
    display: grid;
    place-items: center;
    padding: 16px;
    animation: f 0.15s ease both;
  }
  .dlg {
    width: min(560px, 100%);
    max-height: calc(100vh - 32px);
    display: flex;
    flex-direction: column;
    outline: none;
    box-shadow: var(--shadow-lg);
    animation: up 0.2s ease both;
  }
  .dlg.wide {
    width: min(920px, 100%);
  }
  .dh {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 18px 4px;
  }
  .dh h2 {
    margin: 0;
    font-size: 1.25rem;
  }
  .db {
    padding: 8px 18px 18px;
    overflow: auto;
  }
  .df {
    padding: 12px 18px;
    border-top: 1px solid var(--line);
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }
  @keyframes f { from { opacity: 0; } }
  @keyframes up { from { opacity: 0; transform: translateY(14px); } }
</style>
