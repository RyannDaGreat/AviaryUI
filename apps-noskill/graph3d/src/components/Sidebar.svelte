<script>
  import { app, addRow, addTemplate, TEMPLATES } from '../lib/store.svelte.js';
  import { openDialog } from '../lib/commands.js';
  import ExprRow from './ExprRow.svelte';
  import ScenePanel from './ScenePanel.svelte';
  import Icon from './Icon.svelte';

  let addOpen = $state(false);
  function addBlank() { addRow('', {}, app.ui.selected); }
  function pickTemplate(i) { addOpen = false; addTemplate(i); }
</script>

<aside class="sidebar" aria-label="Side panel">
  <div class="tabs" role="tablist" aria-label="Panels">
    <button class="tab" role="tab" id="tab-exprs" aria-selected={app.ui.tab === 'exprs'} aria-controls="pane-exprs" onclick={() => (app.ui.tab = 'exprs')}>Expressions</button>
    <button class="tab" role="tab" id="tab-scene" aria-selected={app.ui.tab === 'scene'} aria-controls="pane-scene" onclick={() => (app.ui.tab = 'scene')}>Scene</button>
  </div>
  {#if app.ui.tab === 'exprs'}
    <div class="tabpane" role="tabpanel" id="pane-exprs" aria-labelledby="tab-exprs">
      {#each app.doc.rows as row, i (row.id)}
        <ExprRow {row} index={i} />
      {/each}
      <p class="hint">
        Type <code>z = sin(x)*cos(y)</code>, <code>(cos t, sin t, t)</code>, <code>x^2+y^2+z^2 = 4</code> or <code>a = 1</code> for a slider.
        <button class="btn sm ghost" onclick={() => openDialog('syntax')}>Syntax guide</button>
      </p>
    </div>
    <div class="addbar">
      <button class="btn primary" onclick={addBlank}><Icon name="plus" size={16} /> Add expression</button>
      <button class="btn" aria-haspopup="menu" aria-expanded={addOpen} onclick={() => (addOpen = !addOpen)}>Templates <Icon name={addOpen ? 'up' : 'down'} size={14} /></button>
      {#if addOpen}
        <div class="menu" role="menu" aria-label="Templates" style="bottom: calc(100% + 4px); top: auto; right: 10px; left: auto">
          {#each TEMPLATES as t, i (t.label)}
            <button class="menu-item" role="menuitem" onclick={() => pickTemplate(i)}>
              <span class="grow">{t.label}</span>
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {:else}
    <div class="tabpane" role="tabpanel" id="pane-scene" aria-labelledby="tab-scene">
      <ScenePanel />
    </div>
  {/if}
</aside>
