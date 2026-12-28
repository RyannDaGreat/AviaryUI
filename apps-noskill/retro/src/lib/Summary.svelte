<script>
  import { app } from './store.svelte.js';
  import { toMarkdown, votesUsed } from './model.js';
  import * as cmd from './commands.js';
  import { caps } from './fileio.js';
  import Icon from './Icon.svelte';

  const board = $derived(app.board);
  const md = $derived(toMarkdown(board));
  const rows = $derived(
    board.columns.map((c) => {
      const cs = board.cards.filter((k) => k.col === c.id);
      return { id: c.id, title: c.title, color: c.color, notes: cs.length, votes: cs.reduce((n, k) => n + k.votes, 0), discussed: cs.filter((k) => k.done).length };
    }),
  );
  const maxNotes = $derived(Math.max(1, ...rows.map((r) => r.notes)));
  const maxVotes = $derived(Math.max(1, ...rows.map((r) => r.votes)));
  const top = $derived(
    [...board.cards]
      .filter((k) => k.votes > 0)
      .sort((a, b) => b.votes - a.votes)
      .slice(0, 6),
  );
  const topMax = $derived(Math.max(1, ...top.map((k) => k.votes)));
  const colOf = (id) => board.columns.find((c) => c.id === id);
  const doneActions = $derived(board.actions.filter((a) => a.done).length);
  let mdBox = $state();
</script>

<main class="sum" data-testid="summary">
  <div class="head">
    <h1>{board.title}</h1>
    <div class="btns">
      <button class="btn" onclick={cmd.toggleSummary}><Icon name="left" size={16} /> Back to the board</button>
      <button class="btn" data-testid="sum-copy" onclick={() => cmd.exportMarkdown('copy')}><Icon name="copy" size={16} /> Copy Markdown</button>
      <button class="btn" data-testid="sum-download" onclick={() => cmd.exportMarkdown('download')}><Icon name="download" size={16} /> Download .md</button>
      <button class="btn" onclick={() => window.print()}><Icon name="print" size={16} /> Print</button>
    </div>
  </div>

  <div class="tiles">
    <div class="stat"><b>{board.cards.length}</b><span>notes</span></div>
    <div class="stat"><b>{votesUsed(board)}</b><span>votes cast of {board.voteBudget}</span></div>
    <div class="stat"><b>{board.cards.filter((k) => k.done).length}</b><span>notes discussed</span></div>
    <div class="stat"><b>{doneActions}/{board.actions.length}</b><span>actions done</span></div>
  </div>

  <div class="two">
    <section class="card">
      <h2>Notes and votes per column</h2>
      <svg viewBox="0 0 520 {rows.length * 54 + 10}" role="img" aria-label="Bar chart of notes and votes per column" data-testid="chart">
        {#each rows as r, i}
          <g transform="translate(0 {i * 54 + 6})">
            <text x="0" y="14" class="lab">{r.title}</text>
            <rect x="110" y="2" width={(r.notes / maxNotes) * 340 + 2} height="16" rx="4" class="bar n" data-color={r.color} />
            <text x={110 + (r.notes / maxNotes) * 340 + 8} y="15" class="val">{r.notes} notes</text>
            <rect x="110" y="24" width={(r.votes / maxVotes) * 340 + 2} height="12" rx="4" class="bar v" data-color={r.color} />
            <text x={110 + (r.votes / maxVotes) * 340 + 8} y="34" class="val">{r.votes} votes</text>
          </g>
        {/each}
      </svg>
    </section>

    <section class="card">
      <h2>Top voted</h2>
      {#if !top.length}
        <p class="muted">No votes yet. Move to the Vote phase and press the ▲ buttons.</p>
      {/if}
      <ol class="top">
        {#each top as k}
          <li>
            <span class="pill" data-color={colOf(k.col)?.color}>{colOf(k.col)?.title}</span>
            <span class="t">{k.text}</span>
            <span class="meter"><i style="width:{(k.votes / topMax) * 100}%"></i></span>
            <b>{k.votes}</b>
          </li>
        {/each}
      </ol>
    </section>
  </div>

  <section class="card">
    <h2>Action items</h2>
    {#if !board.actions.length}<p class="muted">No action items yet.</p>{/if}
    <ul class="acts">
      {#each board.actions as a}
        <li class={{ done: a.done }}><Icon name={a.done ? 'check' : 'flag'} size={16} /> <span>{a.text}</span>{#if a.owner}<em>{a.owner}</em>{/if}</li>
      {/each}
    </ul>
  </section>

  <section class="card">
    <h2>Markdown export</h2>
    {#if !caps.clipboard}
      <p class="notice">
        <Icon name="warn" size={16} />
        {caps.secure ? 'Clipboard access is blocked by this browser.' : 'This page is on plain http, where browsers block the clipboard API.'}
        “Copy Markdown” tries an older method; if that fails, select the text below and press Ctrl+C.
      </p>
    {/if}
    <textarea bind:this={mdBox} readonly rows="14" value={md} aria-label="Markdown export" data-testid="md-text" onfocus={() => mdBox.select()}></textarea>
  </section>
</main>

<style>
  .sum {
    max-width: 1100px;
    margin: 0 auto;
    padding: 20px;
    width: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
    justify-content: space-between;
  }
  h1 {
    margin: 0;
    font-size: 1.7rem;
  }
  h2 {
    margin: 0 0 10px;
    font-size: 1.1rem;
  }
  .btns {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 12px;
  }
  .stat {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 14px;
    padding: 14px 16px;
    box-shadow: var(--shadow);
    display: flex;
    flex-direction: column;
  }
  .stat b {
    font-size: 2rem;
    line-height: 1;
    color: var(--c-orange);
  }
  .stat span {
    color: var(--muted);
    font-size: 0.9rem;
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }
  @media (max-width: 860px) {
    .two {
      grid-template-columns: 1fr;
    }
  }
  .card {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 14px;
    padding: 16px;
    box-shadow: var(--shadow);
  }
  svg {
    width: 100%;
    height: auto;
  }
  .lab {
    font-size: 13px;
    font-weight: 700;
    fill: var(--ink);
  }
  .val {
    font-size: 12px;
    fill: var(--muted);
  }
  .bar { fill: var(--c-blue); }
  .bar.v { opacity: 0.55; }
  .bar[data-color='green'] { fill: var(--c-green); }
  .bar[data-color='red'] { fill: var(--c-red); }
  .bar[data-color='orange'] { fill: var(--c-orange); }
  .bar[data-color='violet'] { fill: var(--c-violet); }
  .bar[data-color='teal'] { fill: var(--c-teal); }
  .bar[data-color='gold'] { fill: var(--c-gold); }
  .bar[data-color='pink'] { fill: var(--c-pink); }
  .muted {
    color: var(--muted);
  }
  .top {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 9px;
  }
  .top li {
    display: grid;
    grid-template-columns: auto 1fr 70px auto;
    gap: 8px;
    align-items: center;
    font-size: 0.92rem;
  }
  .t {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meter {
    height: 8px;
    border-radius: 4px;
    background: var(--hover);
    overflow: hidden;
  }
  .meter i {
    display: block;
    height: 100%;
    background: var(--c-orange);
  }
  .pill {
    font-size: 0.72rem;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 999px;
    color: #fff;
    background: var(--c-blue);
  }
  .pill[data-color='green'] { background: var(--c-green); }
  .pill[data-color='red'] { background: var(--c-red); }
  .pill[data-color='orange'] { background: var(--c-orange); }
  .pill[data-color='violet'] { background: var(--c-violet); }
  .pill[data-color='teal'] { background: var(--c-teal); }
  .pill[data-color='gold'] { background: var(--c-gold); color: #222; }
  .pill[data-color='pink'] { background: var(--c-pink); }
  .acts {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .acts li {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .acts li.done span {
    text-decoration: line-through;
    opacity: 0.65;
  }
  .acts em {
    margin-left: auto;
    font-style: normal;
    background: var(--hover);
    border-radius: 999px;
    padding: 1px 10px;
    font-size: 0.82rem;
  }
  .notice {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    background: var(--c-gold-soft);
    border-radius: 10px;
    padding: 8px 12px;
    font-size: 0.9rem;
    margin: 0 0 10px;
  }
  textarea {
    width: 100%;
    box-sizing: border-box;
    font: 0.85rem ui-monospace, 'SFMono-Regular', Menlo, monospace;
    background: var(--bg);
    color: var(--ink);
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 10px;
  }
</style>
