<script>
  let { title, onclose, wide = false, children, testid = '' } = $props();
  let box = $state();
  $effect(() => {
    box?.focus();
  });
  function key(e) {
    if (e.key === 'Escape') { e.stopPropagation(); onclose(); }
    if (e.key === 'Tab' && box) {
      const f = [...box.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
</script>

<div class="back" onclick={onclose} onkeydown={() => {}} role="presentation">
  <div class={['modal', 'card', wide && 'wide']} role="dialog" aria-modal="true" aria-label={title} tabindex="-1" bind:this={box} onclick={(e) => e.stopPropagation()} onkeydown={key} data-testid={testid}>
    <header>
      <h2>{title}</h2>
      <button class="btn icon ghost" onclick={onclose} aria-label="Close dialog">✕</button>
    </header>
    <div class="content">{@render children()}</div>
  </div>
</div>

<style>
  .back { position: fixed; inset: 0; background: rgba(2, 8, 14, .62); backdrop-filter: blur(3px); display: grid; place-items: center; z-index: 100; padding: 16px; }
  .modal { width: min(560px, 100%); max-height: 90vh; display: flex; flex-direction: column; box-shadow: var(--shadow); outline: none; }
  .modal.wide { width: min(860px, 100%); }
  header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--line); }
  h2 { margin: 0; font-size: 17px; }
  .content { padding: 14px 16px 16px; overflow: auto; }
</style>
