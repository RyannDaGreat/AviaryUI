<script>
  import { app } from '../lib/store.svelte.js';
  import Icon from './Icon.svelte';
  let { title, width = 520, children, onclose } = $props();
  function close() { if (onclose) onclose(); else app.dialog = null; }
</script>

<div class="scrim" onpointerdown={(e) => { if (e.target === e.currentTarget) close(); }} role="presentation">
  <div class="modal" style:width="{width}px" role="dialog" aria-modal="true" aria-label={title} data-testid="modal">
    <header>
      <h3>{title}</h3>
      <button onclick={close} aria-label="Close dialog" data-testid="modal-close"><Icon name="close" size={16} /></button>
    </header>
    <div class="body">{@render children()}</div>
  </div>
</div>

<style>
  .scrim { position: fixed; inset: 0; z-index: 90; background: rgba(4, 10, 16, .62); backdrop-filter: blur(3px); display: grid; place-items: center; }
  .modal { max-width: 94vw; max-height: 90vh; display: flex; flex-direction: column; background: #121f2d; border: 1px solid #34506b; border-radius: 14px; box-shadow: 0 30px 80px #000a; color: #dbe9f6; font-family: Inter, system-ui, sans-serif; }
  header { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px; border-bottom: 1px solid #22364a; }
  h3 { margin: 0; font: 700 15px Inter, sans-serif; color: #fff; }
  header button { background: none; border: 0; color: #8aa3ba; cursor: pointer; border-radius: 6px; padding: 4px; display: grid; }
  header button:hover { background: #ffffff18; color: #fff; }
  .body { padding: 16px 18px 18px; overflow: auto; }
</style>
