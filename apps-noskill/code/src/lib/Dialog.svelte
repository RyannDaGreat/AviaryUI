<script>
  import { ui, closeDialog } from './state.svelte.js';
  import { tick } from 'svelte';

  let input = $state();
  let okBtn = $state();
  let value = $state('');
  let error = $state('');

  $effect(() => {
    const d = ui.dialog;
    if (d) {
      value = d.value ?? '';
      error = '';
      tick().then(() => {
        if (d.input && input) {
          input.focus();
          input.select();
        } else okBtn?.focus();
      });
    }
  });

  function ok() {
    const d = ui.dialog;
    if (d.input) {
      const err = d.validate ? d.validate(value) : null;
      if (err) {
        error = err;
        return;
      }
      closeDialog(value);
    } else closeDialog(true);
  }
  function cancel() {
    closeDialog(ui.dialog.input ? null : false);
  }
  function onkey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cancel();
    } else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      ok();
    } else if (e.key === 'Tab') {
      const f = Array.from(e.currentTarget.querySelectorAll('input,button')).filter((x) => !x.disabled);
      const i = f.indexOf(document.activeElement);
      const n = f.length;
      if (n) {
        e.preventDefault();
        f[(i + (e.shiftKey ? -1 : 1) + n) % n].focus();
      }
    }
  }
</script>

{#if ui.dialog}
  <div class="backdrop" role="presentation" onmousedown={(e) => e.target === e.currentTarget && cancel()}>
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title" tabindex="-1" onkeydown={onkey} data-testid="dialog">
      <h2 id="dlg-title">{ui.dialog.title}</h2>
      {#if ui.dialog.message}<p>{ui.dialog.message}</p>{/if}
      {#if ui.dialog.input}
        <label>
          <span>{ui.dialog.label}</span>
          <input bind:this={input} bind:value data-testid="dialog-input" spellcheck="false" />
        </label>
        {#if error}<div class="error" role="alert">{error}</div>{/if}
      {/if}
      <div class="actions">
        <button class="btn" onclick={cancel} data-testid="dialog-cancel">{ui.dialog.cancelText}</button>
        <button class={["btn primary", ui.dialog.danger && "danger"]} bind:this={okBtn} onclick={ok} data-testid="dialog-ok">{ui.dialog.confirmText}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 200;
    background: rgba(3, 10, 22, 0.55);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 14vh;
  }
  .dialog {
    width: min(420px, 92vw);
    background: var(--panel);
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    padding: 18px 20px;
    box-shadow: var(--shadow);
  }
  h2 {
    margin: 0 0 8px;
    font-size: 17px;
  }
  p {
    margin: 0 0 12px;
    color: var(--muted);
    line-height: 1.45;
  }
  label {
    display: block;
    font-size: 13px;
    color: var(--muted);
  }
  input {
    display: block;
    width: 100%;
    margin-top: 6px;
    padding: 8px 10px;
    font: inherit;
    font-size: 14px;
    color: var(--fg);
    background: var(--input-bg);
    border: 1px solid var(--border-strong);
    border-radius: 6px;
  }
  input:focus {
    outline: 2px solid var(--accent);
    outline-offset: -1px;
  }
  .error {
    color: var(--err);
    font-size: 13px;
    margin-top: 6px;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 16px;
  }
  .danger {
    background: var(--err) !important;
    border-color: var(--err) !important;
    color: #fff !important;
  }
</style>
