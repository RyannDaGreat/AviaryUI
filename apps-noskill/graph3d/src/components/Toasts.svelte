<script>
  import { app, dismissToast } from '../lib/store.svelte.js';
  import Icon from './Icon.svelte';
</script>

<div class="toasts" role="status" aria-live="polite" aria-atomic="false">
  {#each app.ui.toasts as t (t.id)}
    <div class="toast {t.level}" data-testid="toast">
      <span>{t.msg}</span>
      <button class="btn icon sm ghost" aria-label="Dismiss message" onclick={() => dismissToast(t.id)}><Icon name="close" size={14} /></button>
    </div>
  {/each}
</div>
