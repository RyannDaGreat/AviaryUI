<script>
  import { onMount, tick } from 'svelte';
  import { ui, editorBridge, toast } from './state.svelte.js';
  import { findState, replaceAllText } from './find.svelte.js';

  let { found } = $props();
  let qInput = $state();
  let current = $derived(found.matches.length ? Math.min(findState.index, found.matches.length - 1) : -1);

  onMount(() => {
    const sel = editorBridge.selectedText?.() || '';
    if (sel && !sel.includes('\n') && sel.length < 200) findState.query = sel;
    findState.index = 0;
    qInput?.focus();
    qInput?.select();
    if (found.matches.length) goto(nearest());
  });

  function nearest() {
    const el = editorBridge.el;
    const pos = el ? el.selectionStart : 0;
    const i = found.matches.findIndex((m) => m.start >= pos);
    return i === -1 ? 0 : i;
  }

  function goto(i) {
    const ms = found.matches;
    if (!ms.length) return;
    const n = ((i % ms.length) + ms.length) % ms.length;
    findState.index = n;
    editorBridge.reveal?.(ms[n].start, ms[n].end);
  }
  function next() {
    goto(current + 1);
  }
  function prev() {
    goto(current - 1);
  }

  function replaceOne() {
    if (current < 0) return;
    const el = editorBridge.el;
    const m = found.matches[current];
    const v = el.value;
    let rep = findState.replacement;
    if (findState.regex) {
      const re = new RegExp(findState.query, findState.caseSensitive ? '' : 'i');
      rep = v.slice(m.start, m.end).replace(re, findState.replacement);
    }
    const nv = v.slice(0, m.start) + rep + v.slice(m.end);
    editorBridge.setValue(nv, m.start, m.start + rep.length);
    tick().then(() => {
      if (found.matches.length) goto(Math.min(current, found.matches.length - 1));
    });
  }

  function replaceAll() {
    if (!findState.query || found.error) return;
    const el = editorBridge.el;
    const { out, count } = replaceAllText(el.value);
    if (!count) {
      toast('No matches to replace', 'info', 2000);
      return;
    }
    editorBridge.setValue(out, 0, 0);
    toast(`Replaced ${count} occurrence${count > 1 ? 's' : ''}`, 'ok', 2500);
  }

  function close() {
    ui.find = false;
    ui.replace = false;
    editorBridge.focus?.();
  }

  function onkey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (e.target === qInput) (e.shiftKey ? prev : next)();
      else replaceOne();
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="findbar" role="search" onkeydown={onkey}>
  <div class="row">
    <input
      bind:this={qInput}
      bind:value={findState.query}
      oninput={() => {
        findState.index = 0;
        tick().then(() => found.matches.length && goto(nearest()));
      }}
      placeholder="Find"
      aria-label="Find"
      data-testid="find-input"
      spellcheck="false"
    />
    <span class="count" data-testid="find-count">
      {#if found.error}{found.error}{:else if findState.query}{found.matches.length ? current + 1 + ' of ' + found.matches.length : 'No results'}{/if}
    </span>
    <button class="ic" title="Previous match (Shift+Enter)" aria-label="Previous match" onclick={prev}>↑</button>
    <button class="ic" title="Next match (Enter)" aria-label="Next match" onclick={next}>↓</button>
    <button class={["ic toggle", findState.caseSensitive && "on"]} title="Match case" aria-label="Match case" aria-pressed={findState.caseSensitive} onclick={() => (findState.caseSensitive = !findState.caseSensitive)}>Aa</button>
    <button class={["ic toggle", findState.regex && "on"]} title="Regular expression" aria-label="Regular expression" aria-pressed={findState.regex} onclick={() => (findState.regex = !findState.regex)}>.*</button>
    <button class="ic" title="Toggle replace (Ctrl+H)" aria-label="Toggle replace" aria-pressed={ui.replace} onclick={() => (ui.replace = !ui.replace)}>⇄</button>
    <button class="ic" title="Close (Esc)" aria-label="Close find" onclick={close}>✕</button>
  </div>
  {#if ui.replace}
    <div class="row">
      <input bind:value={findState.replacement} placeholder="Replace with" aria-label="Replace with" data-testid="replace-input" spellcheck="false" />
      <button class="txt" onclick={replaceOne} data-testid="replace-one">Replace</button>
      <button class="txt" onclick={replaceAll} data-testid="replace-all">Replace all</button>
    </div>
  {/if}
</div>

<style>
  .findbar {
    position: absolute;
    top: 6px;
    right: 18px;
    z-index: 5;
    background: var(--panel);
    border: 1px solid var(--border-strong);
    border-radius: 8px;
    padding: 6px;
    box-shadow: var(--shadow);
    display: flex;
    flex-direction: column;
    gap: 5px;
    font-family: var(--ui);
    font-size: 13px;
  }
  .row {
    display: flex;
    gap: 4px;
    align-items: center;
  }
  input {
    width: 190px;
    background: var(--input-bg);
    color: var(--fg);
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 4px 8px;
    font: inherit;
  }
  input:focus {
    outline: 2px solid var(--accent);
    outline-offset: -1px;
  }
  .count {
    min-width: 62px;
    color: var(--muted);
    font-size: 12px;
    text-align: center;
  }
  button {
    background: transparent;
    color: var(--fg);
    border: 1px solid transparent;
    border-radius: 5px;
    cursor: pointer;
    font: inherit;
  }
  button:hover {
    background: var(--hover);
  }
  .ic {
    width: 26px;
    height: 26px;
    padding: 0;
  }
  .toggle.on {
    background: var(--accent-soft);
    border-color: var(--accent);
    color: var(--accent);
  }
  .txt {
    padding: 4px 8px;
    border-color: var(--border);
  }
</style>
