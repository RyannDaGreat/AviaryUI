<script>
  import { app, ui, hist, undo, redo, setPhase, setTitle, mutate } from './store.svelte.js';
  import { votesUsed, PHASES } from './model.js';
  import { DEMOS } from './demos.js';
  import * as cmd from './commands.js';
  import { caps } from './fileio.js';
  import Logo from './Logo.svelte';
  import Icon from './Icon.svelte';
  import Menu from './Menu.svelte';
  import TimerWidget from './TimerWidget.svelte';

  const board = $derived(app.board);
  const left = $derived(board ? Math.max(0, board.voteBudget - votesUsed(board)) : 0);
  const mod = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform) ? '⌘' : 'Ctrl+';

  const fileItems = $derived([
    { label: 'New board…', sub: 'Pick a template', icon: 'plus', run: cmd.goHome, testid: 'menu-new' },
    { label: 'Open file…', icon: 'folder', kbd: mod + 'O', run: cmd.openFile, testid: 'menu-open' },
    { sep: true },
    { label: 'Save', sub: caps.fsAccess ? 'Writes to the chosen file' : 'Downloads a .penguinretro.json file', icon: 'save', kbd: mod + 'S', disabled: !board, run: () => cmd.save(false), testid: 'menu-save' },
    { label: 'Save as…', icon: 'save', kbd: mod + '⇧S', disabled: !board, run: () => cmd.save(true), testid: 'menu-saveas' },
    { sep: true },
    { label: 'Download Markdown', icon: 'download', kbd: mod + 'E', disabled: !board, run: () => cmd.exportMarkdown('download'), testid: 'menu-md' },
    { label: 'Copy Markdown', icon: 'copy', disabled: !board, run: () => cmd.exportMarkdown('copy'), testid: 'menu-copymd' },
  ]);
  const demoItems = DEMOS.map((d) => ({ label: d.name, run: () => cmd.openDemo(d.id), testid: 'demo-' + d.id }));
  const viewItems = $derived([
    { label: ui.actionsOpen ? 'Hide action items' : 'Show action items', icon: 'list', kbd: 'A', run: cmd.toggleActions },
    { label: board?.sortVotes ? 'Stop sorting by votes' : 'Sort notes by votes', icon: 'sort', kbd: 'S', run: toggleSort },
    { label: app.view === 'summary' ? 'Back to the board' : 'Summary & export', icon: 'chart', kbd: 'G', run: cmd.toggleSummary },
  ]);
  function toggleSort() {
    if (!app.board) return;
    mutate('toggle sorting', (b) => {
      b.sortVotes = !b.sortVotes;
    });
  }
</script>

<header class="top">
  <div class="row1">
    <a class="suite" href="../../" data-testid="suite-link"><Icon name="left" size={15} /> Penguin Suite</a>
    <button class="brand" onclick={cmd.goHome} title="Home" aria-label="Penguin Retro home">
      <Logo size={34} />
      <span>Penguin Retro</span>
    </button>
    <nav class="menus" aria-label="Main menu">
      <Menu label="File" icon="file" items={fileItems} testid="file-menu" />
      <Menu label="Demos" icon="flag" items={demoItems} testid="demos-menu" />
      {#if board}<Menu label="View" icon="chart" items={viewItems} testid="view-menu" />{/if}
    </nav>
    <span class="grow"></span>
    {#if board}
      <button class="btn icon" title="Undo ({mod}Z)" aria-label="Undo" data-testid="undo" disabled={!hist.past.length} onclick={undo}><Icon name="undo" /></button>
      <button class="btn icon" title="Redo ({mod}⇧Z)" aria-label="Redo" data-testid="redo" disabled={!hist.future.length} onclick={redo}><Icon name="redo" /></button>
    {/if}
    <button class="btn icon" title="Switch light / dark theme" aria-label="Toggle theme" data-testid="theme" onclick={cmd.toggleTheme}><Icon name={ui.theme === 'dark' ? 'sun' : 'moon'} /></button>
    <button class="btn icon" title="Keyboard shortcuts and help (?)" aria-label="Help and shortcuts" data-testid="help" onclick={() => (ui.helpOpen = true)}><Icon name="help" /></button>
  </div>

  {#if board && app.view !== 'start'}
    <div class="row2">
      <div class="titlewrap">
        <input
          class="title"
          value={board.title}
          aria-label="Board title"
          data-testid="title"
          maxlength="120"
          onchange={(e) => setTitle(e.currentTarget.value)}
          onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <span class="file" title="Current file">
          {app.fileName || 'not saved to a file yet'}{#if app.dirty}<b class="dirty" title="Unsaved changes" data-testid="dirty"> ●</b>{/if}
        </span>
      </div>

      <div class="phases" role="radiogroup" aria-label="Retro phase">
        {#each PHASES as p, i}
          <button role="radio" aria-checked={board.phase === p.id} class={{ on: board.phase === p.id }} title={p.hint} data-testid={'phase-' + p.id} onclick={() => setPhase(p.id)}>
            <span class="n">{i + 1}</span>{p.label}
          </button>
        {/each}
      </div>

      <span class="votes" title="Vote dots left on this board" data-testid="votes-left"><Icon name="up" size={14} /> {left} / {board.voteBudget} votes left</span>
      <TimerWidget />
      <button class={{ btn: true, primary: app.view === 'summary' }} data-testid="summary-toggle" onclick={cmd.toggleSummary} title="Summary and export (G)">
        <Icon name="chart" size={17} /> {app.view === 'summary' ? 'Board' : 'Summary'}
      </button>
      <button class="btn icon" aria-pressed={ui.actionsOpen} title="Show or hide action items (A)" aria-label="Toggle action items" data-testid="actions-toggle" onclick={cmd.toggleActions}><Icon name="list" /></button>
      <button class="btn icon" title="Board settings" aria-label="Board settings" data-testid="settings" onclick={() => (ui.settingsOpen = true)}><Icon name="gear" /></button>
    </div>
  {/if}
</header>

<style>
  .top {
    background: var(--panel);
    border-bottom: 1px solid var(--line);
    padding: 8px 16px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    z-index: 50;
  }
  @media (min-width: 900px) {
    .top {
      position: sticky;
      top: 0;
    }
  }
  .row1,
  .row2 {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .grow {
    flex: 1;
  }
  .suite {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--muted);
    text-decoration: none;
    font-size: 0.85rem;
    padding: 5px 10px;
    border: 1px solid var(--line);
    border-radius: 999px;
  }
  .suite:hover {
    color: var(--ink);
    background: var(--hover);
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: none;
    border: 0;
    cursor: pointer;
    color: var(--ink);
    font-weight: 800;
    font-size: 1.2rem;
    letter-spacing: -0.01em;
    padding: 0 8px 0 4px;
  }
  .menus {
    display: flex;
    gap: 6px;
  }
  .titlewrap {
    display: flex;
    flex-direction: column;
    min-width: 200px;
    flex: 1 1 240px;
    max-width: 420px;
  }
  .title {
    font-family: inherit;
    font-weight: 800;
    font-size: 1.2rem;
    color: var(--ink);
    background: transparent;
    border: 1px solid transparent;
    border-radius: 8px;
    padding: 2px 6px;
    width: 100%;
    box-sizing: border-box;
  }
  .title:hover {
    border-color: var(--line);
  }
  .title:focus {
    outline: 2px solid var(--focus);
    background: var(--bg);
  }
  .file {
    font-size: 0.78rem;
    color: var(--muted);
    padding: 0 7px;
  }
  .dirty {
    color: var(--c-orange);
  }
  .phases {
    display: inline-flex;
    background: var(--hover);
    border-radius: 12px;
    padding: 3px;
    gap: 2px;
  }
  .phases button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    background: none;
    font: inherit;
    font-size: 0.9rem;
    color: var(--muted);
    padding: 5px 11px;
    border-radius: 9px;
    cursor: pointer;
  }
  .phases button.on {
    background: var(--panel);
    color: var(--ink);
    font-weight: 700;
    box-shadow: var(--shadow);
  }
  .n {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    font-size: 0.7rem;
    background: var(--line);
    color: var(--ink);
  }
  .on .n {
    background: var(--c-orange);
    color: #fff;
  }
  .votes {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 0.88rem;
    padding: 5px 10px;
    border-radius: 999px;
    background: var(--c-orange-soft);
    white-space: nowrap;
  }
</style>
