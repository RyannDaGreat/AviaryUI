<script>
  import { onMount } from 'svelte';
  let { title, onclose, children, wide = false, testid = '' } = $props();
  let box = $state();
  let prev;
  onMount(() => {
    prev = document.activeElement;
    (box.querySelector('[data-autofocus]') || box.querySelector('input,button,textarea,select'))?.focus({ preventScroll: true });
    return () => prev && prev.focus && prev.focus();
  });
  function key(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onclose();
    } else if (e.key === 'Tab') {
      const f = [...box.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea,select,a[href]')];
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="scrim" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class={{ modal: true, wide }} role="dialog" aria-modal="true" aria-label={title} tabindex="-1" bind:this={box} onkeydown={key} data-testid={testid}>
    <h2>{title}</h2>
    {@render children()}
  </div>
</div>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    background: rgba(8, 22, 38, 0.55);
    z-index: 300;
    display: grid;
    place-items: center;
    padding: 16px;
  }
  .modal {
    background: var(--panel);
    color: var(--ink);
    border-radius: 16px;
    padding: 20px 22px;
    width: min(520px, 100%);
    max-height: 90vh;
    overflow: auto;
    box-shadow: var(--shadow-lg);
    border: 1px solid var(--line);
  }
  .modal.wide {
    width: min(900px, 100%);
  }
  h2 {
    margin: 0 0 12px;
    font-size: 1.3rem;
  }
</style>
