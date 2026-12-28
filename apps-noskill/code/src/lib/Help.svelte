<script>
  import { ui } from './state.svelte.js';
  import { actions, formatKeys } from './actions.js';

  const groups = ['File', 'Edit', 'Run', 'View', 'Demos'].map((g) => ({
    name: g,
    items: actions.filter((a) => a.group === g && a.keys.length),
  }));
  const editorKeys = [
    ['Tab / Shift+Tab', 'Indent / outdent selection'],
    ['Alt+↑ / Alt+↓', 'Move line up / down'],
    ['Enter', 'New line keeping indentation'],
    ['( [ { " \' `', 'Auto-close pairs; wraps a selection'],
    ['Esc', 'Close find bar, menus and dialogs'],
  ];
  function close() {
    ui.help = false;
  }
  function focusMe(n) {
    n.focus();
  }
</script>

{#if ui.help}
  <div class="backdrop" role="presentation" onmousedown={(e) => e.target === e.currentTarget && close()}>
    <div
      class="box"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      tabindex="-1"
      {@attach focusMe}
      onkeydown={(e) => e.key === 'Escape' && close()}
      data-testid="help"
    >
      <header>
        <h2>Keyboard shortcuts</h2>
        <button class="btn" onclick={close} aria-label="Close">✕</button>
      </header>
      <div class="cols">
        {#each groups as g}
          <section>
            <h3>{g.name}</h3>
            {#each g.items as a}
              <div class="r"><span>{a.label.replace(/^Open demo: /, '')}</span><kbd>{a.keys.map(formatKeys).join(' / ')}</kbd></div>
            {/each}
          </section>
        {/each}
        <section>
          <h3>In the editor</h3>
          {#each editorKeys as [k, d]}
            <div class="r"><span>{d}</span><kbd>{k}</kbd></div>
          {/each}
        </section>
      </div>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 160;
    background: rgba(3, 10, 22, 0.55);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 6vh;
  }
  .box {
    width: min(900px, 94vw);
    max-height: 86vh;
    overflow: auto;
    background: var(--panel);
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    padding: 16px 22px 20px;
    box-shadow: var(--shadow);
    outline: none;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  h2 {
    margin: 0;
  }
  h3 {
    margin: 14px 0 6px;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--accent);
  }
  .cols {
    columns: 2 340px;
    column-gap: 36px;
  }
  section {
    break-inside: avoid;
  }
  .r {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 3px 0;
    font-size: 13px;
    border-bottom: 1px dashed var(--border-faint);
  }
  kbd {
    font-family: var(--mono);
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
  }
</style>
