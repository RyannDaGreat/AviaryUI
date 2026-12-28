<script>
  import { onMount } from 'svelte';
  import Icon from './Icon.svelte';
  let { title, onclose, width = 560, children, wide = false } = $props();
  let el = $state(null);
  onMount(() => {
    const prev = document.activeElement;
    (el?.querySelector('[data-autofocus]') || el?.querySelector('input, select, textarea, button.primary') || el?.querySelector('.content button'))?.focus?.();
    return () => { try { prev?.focus?.(); } catch (e) { /* ignore */ } };
  });
  function trap(e) {
    if (e.key !== 'Tab') return;
    const f = [...el.querySelectorAll('button:not(:disabled), input:not(:disabled), select, textarea, a[href], [tabindex="0"]')].filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
</script>

<div class="back" role="presentation" onpointerdown={(e) => { if (e.target === e.currentTarget) onclose(); }}>
  <div class={['dlg', { wide }]} role="dialog" aria-modal="true" aria-label={title} bind:this={el} style="max-width:{width}px" onkeydown={trap} tabindex="-1">
    <header>
      <h2>{title}</h2>
      <button class="icon-btn" aria-label="Close dialog" onclick={onclose}><Icon name="close" /></button>
    </header>
    <div class="content">{@render children()}</div>
  </div>
</div>

<style>
  .back {
    position: fixed; inset: 0; z-index: 300; display: grid; place-items: center; padding: 16px;
    background: color-mix(in srgb, #06101b 55%, transparent); backdrop-filter: blur(3px); animation: fade 0.15s ease-out;
  }
  @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
  .dlg {
    width: 100%; max-height: calc(100vh - 32px); display: flex; flex-direction: column; background: var(--panel); border-radius: 16px;
    border: 1px solid var(--line-2); box-shadow: var(--shadow); animation: rise 0.18s ease-out; outline: none;
  }
  @keyframes rise { from { transform: translateY(10px) scale(0.985); opacity: 0; } to { transform: none; opacity: 1; } }
  header { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px 10px; border-bottom: 1px solid var(--line); }
  h2 { margin: 0; font-size: 17px; letter-spacing: 0.01em; }
  .content { padding: 16px 18px 18px; overflow: auto; }
</style>
