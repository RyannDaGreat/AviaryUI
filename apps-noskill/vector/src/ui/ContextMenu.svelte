<script>
  import { ACTIONS } from '../lib/actions.js';
  let { pos, onclose } = $props();
  const ITEMS = [
    'edit.cut', 'edit.copy', 'edit.paste', 'edit.pasteinplace', 'edit.duplicate', 'edit.delete', '-',
    'obj.group', 'obj.ungroup', 'path.clip', '-',
    'obj.front', 'obj.forward', 'obj.backward', 'obj.back', '-',
    'path.unite', 'path.subtract', 'path.intersect', 'path.exclude', '-',
    'obj.lock', 'obj.hide',
  ];
  function run(id) {
    const a = ACTIONS[id];
    onclose();
    if (!a.enabled || a.enabled()) a.run();
  }
</script>

<div class="ctxmenu" style:left="{pos.x}px" style:top="{pos.y}px" role="menu" data-testid="ctxmenu">
  {#each ITEMS as id}
    {#if id === '-'}<hr />{:else}
      {const a = $derived(ACTIONS[id])}
      <button role="menuitem" disabled={a.enabled && !a.enabled()} onclick={() => run(id)}>
        <span>{a.label}</span><kbd>{a.keys || ''}</kbd>
      </button>
    {/if}
  {/each}
</div>

<style>
  .ctxmenu { position: absolute; z-index: 40; min-width: 230px; max-height: 80%; overflow: auto; background: #152233; border: 1px solid #33506b; border-radius: 10px; padding: 5px; box-shadow: 0 14px 40px rgba(0,0,0,.55); }
  button { display: flex; justify-content: space-between; gap: 18px; width: 100%; text-align: left; background: none; border: 0; color: #dbe9f6; font: 500 12.5px Inter, system-ui, sans-serif; padding: 6px 10px; border-radius: 6px; cursor: pointer; }
  button:hover:not(:disabled) { background: #24496b; }
  button:disabled { opacity: .35; cursor: default; }
  kbd { font: 500 11px Inter, system-ui, sans-serif; color: #7f97ad; }
  hr { border: 0; border-top: 1px solid #263a4f; margin: 4px 2px; }
</style>
