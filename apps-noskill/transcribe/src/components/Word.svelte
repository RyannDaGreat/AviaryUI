<script>
  import { untrack } from 'svelte';
  import { app, seek, startEdit, applyEdit, cancelEdit, splitEditAt, mergeEditWithPrev, commit } from '../lib/store.svelte.js';
  import { toggleBreak } from '../lib/transcript.js';

  let { i, matchState = '', refocus = () => {} } = $props();
  const w = $derived(app.words[i]);

  function focusInput(node) {
    // untrack: this attachment must run once per input, not re-run when editCaret is reset
    untrack(() => {
      node.focus();
      const c = app.editCaret;
      if (c >= 0) node.setSelectionRange(c, c);
      else node.select();
      app.editCaret = -1;
    });
  }

  function click() {
    app.sel = i;
    if (app.editing >= 0 && app.editing !== i) return;
    seek(w.s);
    refocus();
  }

  function editKey(e) {
    const inp = e.currentTarget;
    const val = inp.value;
    if (e.key === 'Enter') {
      e.preventDefault();
      applyEdit(i, val);
      app.editing = -1;
      if (e.shiftKey && i + 1 < app.words.length && !app.words[i + 1].b) commit(toggleBreak(app.words, i + 1));
      refocus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelEdit();
      refocus();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      applyEdit(i, val);
      const n = i + (e.shiftKey ? -1 : 1);
      if (n >= 0 && n < app.words.length) startEdit(n);
      else app.editing = -1;
    } else if (e.key === ' ') {
      e.preventDefault();
      if (inp.selectionStart !== inp.selectionEnd) return;
      const caret = inp.selectionStart;
      if (caret === 0) return;
      splitEditAt(i, val, caret);
    } else if (e.key === 'Backspace' && inp.selectionStart === 0 && inp.selectionEnd === 0 && i > 0 && !app.words[i].b) {
      e.preventDefault();
      mergeEditWithPrev(i, val);
    }
  }
  function blur(e) {
    if (app.editing === i) {
      applyEdit(i, e.currentTarget.value);
      app.editing = -1;
    }
  }
  function grow(e) {
    e.currentTarget.style.width = Math.max(3, e.currentTarget.value.length + 2) + 'ch';
  }
</script>

{#if w}
  {#if app.editing === i}
    <input class="wedit" type="text" value={w.t} style="width:{Math.max(3, w.t.length + 2)}ch" {@attach focusInput} oninput={grow} onkeydown={editKey} onblur={blur} aria-label="Edit word" data-testid="word-input" />
  {:else}
    <span
      class={['w', app.active === i && 'active', app.sel === i && 'sel', matchState === 'cur' && 'cur', matchState && 'match']}
      data-i={i}
      role="button"
      tabindex="-1"
      title="{w.s.toFixed(2)}s – {w.e.toFixed(2)}s"
      onclick={click}
      ondblclick={() => startEdit(i)}
      onkeydown={(e) => e.key === 'Enter' && startEdit(i)}
    >{w.t}</span>
  {/if}
{/if}

<style>
  .w { padding: 2px 1px; border-radius: 6px; cursor: pointer; transition: background .1s; }
  .w:hover { background: color-mix(in srgb, var(--ice) 18%, transparent); }
  .w.match { background: var(--match-bg); }
  .w.cur { outline: 2px solid var(--warn); }
  .w.sel { box-shadow: inset 0 -2px 0 var(--ice); }
  .w.active { background: var(--active-bg); color: var(--active-fg); box-shadow: inset 0 -3px 0 var(--aurora), 0 0 14px rgba(67, 217, 201, .35); }
  .w:focus-visible { outline: 2px solid var(--ice); }
  .wedit { font: inherit; font-family: var(--serif); font-size: 19px; padding: 0 4px; border: 2px solid var(--beak); border-radius: 7px; background: var(--bg); color: var(--text); min-width: 3ch; }
</style>
