<script>
  import { app, draftInfo } from './store.svelte.js';
  import { TEMPLATES } from './model.js';
  import { DEMOS } from './demos.js';
  import * as cmd from './commands.js';
  import { caps } from './fileio.js';
  import Logo from './Logo.svelte';
  import Icon from './Icon.svelte';

  const draft = $derived(app.hasDraft ? draftInfo() : null);
  // tiny preview data per demo: columns with counts
  const previews = DEMOS.map((d) => {
    const b = d.make();
    return {
      id: d.id,
      name: d.name,
      blurb: d.blurb,
      cols: b.columns.map((c) => ({ color: c.color, title: c.title, n: b.cards.filter((k) => k.col === c.id).length })),
      cards: b.cards.length,
      votes: b.cards.reduce((n, k) => n + k.votes, 0),
      actions: b.actions.length,
      phase: b.phase,
    };
  });
</script>

<main class="start">
  <section class="hero">
    <Logo size={92} />
    <div>
      <h1>Penguin Retro</h1>
      <p class="tag">Friendly team retrospectives on sticky notes. Write, vote, discuss, agree on action items. Everything stays on your computer.</p>
      <div class="cta">
        {#if app.board}
          <button class="btn primary big" data-testid="continue" onclick={cmd.showBoard}><Icon name="arrow" /> Continue “{app.board.title}”</button>
        {/if}
        {#if draft}
          <button class="btn big" data-testid="resume" onclick={cmd.resumeDraft}><Icon name="reset" /> Resume draft “{draft.title}”</button>
        {/if}
        <button class="btn big" data-testid="start-open" onclick={cmd.openFile}><Icon name="folder" /> Open a file…</button>
      </div>
      <p class="small">
        {#if caps.fsAccess}
          Files open and save straight to your disk.
        {:else}
          Your browser has no file picker here, so <b>Save</b> downloads a file and <b>Open</b> asks you to choose one.
        {/if}
        You can also drop a saved board anywhere on this page.
      </p>
    </div>
  </section>

  <section aria-labelledby="demos-h">
    <h2 id="demos-h">Try a demo</h2>
    <div class="grid demos">
      {#each previews as p}
        <button class="tile demo" data-testid={'start-demo-' + p.id} onclick={() => cmd.openDemo(p.id)}>
          <div class="mini" aria-hidden="true">
            {#each p.cols as c}
              <div class="mc" data-color={c.color}>
                <span class="mt">{c.title}</span>
                {#each Array(Math.min(c.n, 5)) as _}<i></i>{/each}
              </div>
            {/each}
          </div>
          <strong>{p.name}</strong>
          <span class="blurb">{p.blurb}</span>
          <span class="stats">{p.cards} notes · {p.votes} votes · {p.actions} action{p.actions === 1 ? '' : 's'} · phase: {p.phase}</span>
        </button>
      {/each}
    </div>
  </section>

  <section aria-labelledby="new-h">
    <h2 id="new-h">Start a fresh board</h2>
    <div class="grid templates">
      {#each TEMPLATES as t}
        <button class="tile" data-testid={'tpl-' + t.id} onclick={() => cmd.newFromTemplate(t.id)}>
          <strong><Icon name="plus" size={16} /> {t.name}</strong>
          <span class="blurb">{t.blurb}</span>
        </button>
      {/each}
    </div>
  </section>
</main>

<style>
  .start {
    max-width: 1100px;
    margin: 0 auto;
    padding: 28px 20px 60px;
    width: 100%;
    box-sizing: border-box;
  }
  .hero {
    display: flex;
    gap: 24px;
    align-items: center;
    background: linear-gradient(135deg, var(--hero-a), var(--hero-b));
    color: #fff;
    border-radius: 20px;
    padding: 28px;
    box-shadow: var(--shadow-lg);
  }
  h1 {
    margin: 0;
    font-size: 2.4rem;
    letter-spacing: -0.02em;
  }
  .tag {
    margin: 6px 0 16px;
    max-width: 60ch;
    font-size: 1.08rem;
    opacity: 0.95;
  }
  .small {
    margin: 12px 0 0;
    font-size: 0.88rem;
    opacity: 0.9;
  }
  .cta {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .big {
    padding: 10px 16px;
    font-size: 1rem;
  }
  h2 {
    margin: 30px 0 12px;
    font-size: 1.3rem;
  }
  .grid {
    display: grid;
    gap: 14px;
  }
  .demos {
    grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  }
  .templates {
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  }
  .tile {
    text-align: left;
    background: var(--panel);
    color: var(--ink);
    border: 1px solid var(--line);
    border-radius: 14px;
    padding: 14px;
    cursor: pointer;
    font: inherit;
    display: flex;
    flex-direction: column;
    gap: 6px;
    box-shadow: var(--shadow);
    transition: transform 0.12s, box-shadow 0.12s, border-color 0.12s;
  }
  .tile:hover,
  .tile:focus-visible {
    transform: translateY(-2px);
    box-shadow: var(--shadow-lg);
    border-color: var(--c-orange);
  }
  .tile strong {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .blurb {
    color: var(--muted);
    font-size: 0.9rem;
    line-height: 1.35;
  }
  .stats {
    margin-top: auto;
    font-size: 0.78rem;
    color: var(--muted);
    padding-top: 4px;
  }
  .mini {
    display: flex;
    gap: 5px;
    background: var(--col-bg);
    border-radius: 10px;
    padding: 8px;
    height: 74px;
    margin-bottom: 4px;
  }
  .mc {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
    --a: var(--c-blue);
  }
  .mc[data-color='green'] { --a: var(--c-green); }
  .mc[data-color='red'] { --a: var(--c-red); }
  .mc[data-color='orange'] { --a: var(--c-orange); }
  .mc[data-color='violet'] { --a: var(--c-violet); }
  .mc[data-color='teal'] { --a: var(--c-teal); }
  .mc[data-color='gold'] { --a: var(--c-gold); }
  .mc[data-color='pink'] { --a: var(--c-pink); }
  .mt {
    font-size: 0.62rem;
    font-weight: 800;
    color: var(--a);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .mc i {
    display: block;
    height: 7px;
    border-radius: 3px;
    background: var(--card);
    border-left: 3px solid var(--a);
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
  }
  @media (max-width: 700px) {
    .hero {
      flex-direction: column;
      text-align: center;
    }
    .cta {
      justify-content: center;
    }
  }
</style>
