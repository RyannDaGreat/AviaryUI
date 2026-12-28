<!--
  Side: the right-hand pane of the table: a full-size card preview and the match log (with the AI's reasons when shown).
  Usage: <Side {game} {preview} {explain} {showWhy} ontoggleWhy={...} />
-->
<script>
  import {tick} from 'svelte';
  import Card from './Card.svelte';
  import Coach from './Coach.svelte';
  import {KEYWORDS, splitKeyword} from '../engine/cards.js';

  let {game, preview = null, explain = [], showWhy = false, ontoggleWhy, names = ['', ''], coach = null, actions = [], onretry, oncoachclose} = $props();
  let scroller = $state();
  const entries = $derived(buildEntries(game.log, explain, showWhy));
  const reminders = $derived(preview ? preview.def.kw.map((k) => { const [name, param] = splitKeyword(k); return {name: KEYWORDS[name].name + (param ? ' ' + param : ''), text: KEYWORDS[name].text}; }) : []);

  /**
   * Pure function. Log lines with turn headings, and the AI's reasoning lines placed where they were decided.
   *
   * @param {{n: number, turn: number, text: string, kind?: string, p?: number}[]} log
   * @param {{at: number, player: number, text: string}[]} explain
   * @param {boolean} showWhy
   * @returns {{key: string, heading?: string, text?: string, kind?: string, why?: boolean, p?: number}[]}
   *
   * @example buildEntries([{n: 0, turn: 1, text: 'A goes first.'}], [], false) // [{key: 'h1', heading: 'Turn 1'}, {key: 'l0', text: 'A goes first.', kind: undefined, p: undefined}]
   */
  function buildEntries(log, why, show) {
    const out = [];
    let turn = null;
    log.forEach((line, i) => {
      if (show) for (const w of why.filter((x) => x.at === i)) out.push({key: `w${w.at}-${w.player}-${out.length}`, text: w.text, why: true, p: w.player, action: w.action});
      if (line.turn !== turn) {
        turn = line.turn;
        out.push({key: 'h' + turn, heading: turn === 0 ? 'Mulligans' : 'Turn ' + turn});
      }
      out.push({key: 'l' + line.n, text: line.text, kind: line.kind, p: line.p});
    });
    if (show) for (const w of why.filter((x) => x.at >= log.length)) out.push({key: `w${w.at}-${w.player}-${out.length}`, text: w.text, why: true, p: w.player, action: w.action});
    return out;
  }

  $effect(() => {
    void entries.length;
    tick().then(() => { if (scroller) scroller.scrollTop = scroller.scrollHeight; });
  });
</script>

<aside class="side" aria-label="Card preview and match log">
  {#if coach}{#key coach.id}<Coach {coach} {game} {actions} {onretry} onclose={oncoachclose} />{/key}{/if}
  <div class="preview" aria-label="Card preview">
    {#if preview}
      <Card view={preview} size="full" />
      {#if reminders.length}
        <ul class="reminders">{#each reminders as r}<li><strong>{r.name}.</strong> {r.text}</li>{/each}</ul>
      {/if}
    {:else}
      <p class="hint">Point at a card to read it.</p>
    {/if}
  </div>
  <div class="theme-toolbar" aria-label="Log bar">
    <span class="bar-label joined-control sq-3">Log</span>
    <div class="bar-fill"></div>
    <button type="button" class="theme-control icon-button" class:active={showWhy} aria-pressed={showWhy} aria-label="Show AI reasoning" onclick={ontoggleWhy}><iconify-icon icon="mdi:robot"></iconify-icon></button>
  </div>
  <div class="log" bind:this={scroller} role="log" aria-label="Match log">
    {#each entries as e (e.key)}
      {#if e.heading}<h3>{e.heading}</h3>
      {:else if e.why}<p class="why" data-p={e.p}><iconify-icon icon="mdi:robot"></iconify-icon><span><strong>{names[e.p]}:</strong> {e.text}</span></p>
      {:else}<p class={e.kind || ''} data-p={e.p}>{e.text}</p>{/if}
    {/each}
  </div>
</aside>

<style>
  .side { display: flex; flex-direction: column; height: var(--full); background: var(--background); min-width: var(--zero); }
  .preview { flex: none; display: flex; flex-direction: column; align-items: center; gap: var(--space-small); padding: var(--space-large); border-bottom: var(--line-width) solid var(--line); min-height: calc(var(--full-h) + 2 * var(--space-large)); }
  .hint { color: var(--muted); font-size: var(--font-size-small); margin: auto; }
  .reminders { margin: var(--zero); padding: var(--zero); list-style: none; font-size: var(--font-size-small); color: var(--muted); width: var(--full-w); }
  .log { flex: 1; min-height: var(--zero); overflow: auto; padding: var(--space-small) var(--space-medium); font-size: var(--font-size-small); background: var(--panel); }
  .log p { margin: var(--zero); padding: calc(var(--space-small) / 2) var(--zero); line-height: var(--rules-line); }
  .log h3 { margin: var(--space-small) var(--zero) var(--zero); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); border-bottom: var(--line-width) solid var(--line); }
  .why { display: flex; gap: var(--space-small); color: var(--accent); font-style: italic; }
  .why iconify-icon { flex: none; }
  .cast { color: var(--text); font-weight: var(--weight-strong); }
  .damage, .attack { color: var(--bad); }
  .end { color: var(--warn); font-weight: var(--weight-strong); }
  .trigger, .block { color: var(--muted); }
</style>
