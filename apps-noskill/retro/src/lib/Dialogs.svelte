<script>
  import { app, ui, mutate, answerConfirm, savePrefs } from './store.svelte.js';
  import { COLORS, uid } from './model.js';
  import { caps } from './fileio.js';
  import Modal from './Modal.svelte';
  import Icon from './Icon.svelte';

  const board = $derived(app.board);
  const mod = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform) ? '⌘' : 'Ctrl';

  const SHORTCUTS = [
    [mod + '+Z', 'Undo'],
    [mod + '+Shift+Z or ' + mod + '+Y', 'Redo'],
    [mod + '+S', 'Save (Shift for Save as)'],
    [mod + '+O', 'Open a file'],
    [mod + '+E', 'Download Markdown'],
    ['N or 1–9', 'Add a note (first column or column number)'],
    ['P / Shift+P', 'Next / previous phase'],
    ['T', 'Start or pause the timer'],
    ['G', 'Summary and export'],
    ['A', 'Show or hide action items'],
    ['S', 'Sort notes by votes'],
    ['?', 'This help'],
  ];
  const CARDKEYS = [
    ['Arrow keys', 'Move between notes'],
    ['Enter or F2', 'Edit the note'],
    ['+ / -', 'Add / remove a vote'],
    ['D', 'Mark as discussed'],
    ['Alt+←/→', 'Move to another column'],
    ['Alt+↑/↓', 'Reorder inside a column'],
    ['Delete', 'Delete the note'],
  ];

  function setCol(id, key, value) {
    mutate('edit column', (b) => {
      const c = b.columns.find((x) => x.id === id);
      if (c) c[key] = key === 'title' ? value.trim().slice(0, 60) || c.title : value.slice(0, 120);
    });
  }
  function moveCol(i, d) {
    mutate('reorder columns', (b) => {
      const j = i + d;
      if (j < 0 || j >= b.columns.length) return;
      const [c] = b.columns.splice(i, 1);
      b.columns.splice(j, 0, c);
    });
  }
  function addCol() {
    mutate('add column', (b) => {
      if (b.columns.length >= 8) return;
      b.columns.push({ id: uid('c'), title: 'New column', hint: '', color: COLORS[b.columns.length % COLORS.length] });
    });
  }
  function delCol(id) {
    mutate('delete column', (b) => {
      if (b.columns.length <= 1) return;
      b.columns = b.columns.filter((c) => c.id !== id);
      b.cards = b.cards.filter((k) => k.col !== id);
    });
  }
</script>

{#if ui.settingsOpen && board}
  <Modal title="Board settings" wide onclose={() => (ui.settingsOpen = false)} testid="settings-dialog">
    <div class="form">
      <label>
        Subtitle
        <input
          value={board.subtitle}
          maxlength="120"
          onchange={(e) =>
            mutate('edit subtitle', (b) => {
              b.subtitle = e.currentTarget.value.slice(0, 120);
            })}
        />
      </label>
      <label>
        Vote dots on this board
        <input
          type="number"
          min="1"
          max="99"
          value={board.voteBudget}
          data-testid="budget"
          onchange={(e) =>
            mutate('change vote budget', (b) => {
              b.voteBudget = Math.min(99, Math.max(1, Math.round(Number(e.currentTarget.value) || 1)));
            })}
        />
      </label>
      <label>
        Your name (shown on notes you add)
        <input bind:value={ui.userName} maxlength="30" onchange={savePrefs} data-testid="username" />
      </label>
    </div>

    <h3>Columns</h3>
    <ul class="cols">
      {#each board.columns as c, i (c.id)}
        <li>
          <input class="ct" value={c.title} aria-label="Column title" onchange={(e) => setCol(c.id, 'title', e.currentTarget.value)} />
          <input class="ch" value={c.hint} placeholder="hint (optional)" aria-label="Column hint" onchange={(e) => setCol(c.id, 'hint', e.currentTarget.value)} />
          <select value={c.color} aria-label="Column colour" onchange={(e) => setCol(c.id, 'color', e.currentTarget.value)}>
            {#each COLORS as k}<option value={k}>{k}</option>{/each}
          </select>
          <button class="btn icon small" title="Move left" aria-label="Move column left" disabled={i === 0} onclick={() => moveCol(i, -1)}><Icon name="left" size={14} /></button>
          <button class="btn icon small" title="Move right" aria-label="Move column right" disabled={i === board.columns.length - 1} onclick={() => moveCol(i, 1)}><Icon name="right" size={14} /></button>
          <button class="btn icon small" title="Delete column and its notes (undoable)" aria-label="Delete column" disabled={board.columns.length <= 1} onclick={() => delCol(c.id)}><Icon name="trash" size={14} /></button>
        </li>
      {/each}
    </ul>
    <div class="foot">
      <button class="btn" data-testid="add-col" disabled={board.columns.length >= 8} onclick={addCol}><Icon name="plus" size={16} /> Add column</button>
      <span class="grow"></span>
      <button class="btn primary" data-autofocus onclick={() => (ui.settingsOpen = false)}>Done</button>
    </div>
  </Modal>
{/if}

{#if ui.helpOpen}
  <Modal title="Help and shortcuts" wide onclose={() => (ui.helpOpen = false)} testid="help-dialog">
    <div class="two">
      <div>
        <h3>Anywhere</h3>
        <dl>{#each SHORTCUTS as [k, d]}<dt><kbd>{k}</kbd></dt><dd>{d}</dd>{/each}</dl>
      </div>
      <div>
        <h3>On a focused note</h3>
        <dl>{#each CARDKEYS as [k, d]}<dt><kbd>{k}</kbd></dt><dd>{d}</dd>{/each}</dl>
        <p class="tip">You can also drag notes between columns with the mouse. Double-click a note or a column title to edit it.</p>
      </div>
    </div>
    <h3>Saving and your browser</h3>
    <ul class="env">
      <li>
        <b>Connection:</b>
        {#if caps.secure}This page is in a secure context (https or localhost).{:else}This page is on plain <b>http</b> (not a secure context).{/if}
      </li>
      <li>
        <b>Files:</b>
        {#if caps.fsAccess}Save and Open use the browser’s file picker, so you overwrite the same file.{:else}The file picker is unavailable{#if !caps.secure}, because browsers only offer it on https or localhost{/if}. Save downloads a <code>.penguinretro.json</code> file and Open uses a normal file chooser. Everything still works.{/if}
      </li>
      <li>
        <b>Clipboard:</b>
        {#if caps.clipboard}Copy Markdown uses the clipboard.{:else}The clipboard API needs https. “Copy Markdown” falls back to an older method, or shows the text to copy by hand.{/if}
      </li>
      <li><b>Drafts:</b> your board is also kept as an automatic draft in this browser. It is never sent anywhere.</li>
    </ul>
    <div class="foot"><span class="grow"></span><button class="btn primary" data-autofocus onclick={() => (ui.helpOpen = false)}>Close</button></div>
  </Modal>
{/if}

{#if ui.confirm}
  <Modal title={ui.confirm.title} onclose={() => answerConfirm(false)} testid="confirm-dialog">
    <p>{ui.confirm.message}</p>
    <div class="foot">
      <span class="grow"></span>
      <button class="btn" onclick={() => answerConfirm(false)} data-testid="confirm-cancel">Cancel</button>
      <button class={{ btn: true, primary: !ui.confirm.danger, danger: ui.confirm.danger }} data-autofocus data-testid="confirm-ok" onclick={() => answerConfirm(true)}>{ui.confirm.okLabel}</button>
    </div>
  </Modal>
{/if}

<style>
  .form {
    display: grid;
    gap: 10px;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 0.9rem;
    color: var(--muted);
  }
  input,
  select {
    font: inherit;
    color: var(--ink);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 7px 9px;
  }
  h3 {
    margin: 18px 0 8px;
    font-size: 1rem;
  }
  .cols {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .cols li {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .ct {
    width: 130px;
    font-weight: 700;
  }
  .ch {
    flex: 1;
    min-width: 0;
  }
  .foot {
    display: flex;
    gap: 8px;
    margin-top: 16px;
    align-items: center;
  }
  .grow {
    flex: 1;
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
  }
  @media (max-width: 640px) {
    .two {
      grid-template-columns: 1fr;
    }
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 6px 12px;
    margin: 0;
    align-items: center;
  }
  dt {
    margin: 0;
  }
  dd {
    margin: 0;
    font-size: 0.92rem;
  }
  kbd {
    font: 0.78rem ui-monospace, monospace;
    background: var(--hover);
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 2px 6px;
    white-space: nowrap;
  }
  .tip {
    color: var(--muted);
    font-size: 0.85rem;
  }
  .env {
    margin: 0;
    padding-left: 18px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 0.92rem;
  }
  code {
    font-size: 0.85em;
    background: var(--hover);
    padding: 1px 5px;
    border-radius: 5px;
  }
</style>
