<script>
  import Logo from './Logo.svelte';
  import Icon from './Icon.svelte';
  import { app, pickAndOpen, toggleRecording, openDemo, undo, redo, openFind, saveSession, pickSession, setSetting, closeDoc } from '../lib/store.svelte.js';
  import { DEMOS } from '../lib/demos.js';
  import { langName } from '../lib/languages.js';

  function toggleMenu(name, e) {
    e.stopPropagation();
    app.menu = app.menu === name ? '' : name;
  }
</script>

<header class="bar">
  <button class="brand" onclick={() => app.hasDoc && closeDoc()} title={app.hasDoc ? 'Back to the start screen' : 'Penguin Transcribe'} aria-label="Penguin Transcribe home">
    <Logo size={34} />
    <span class="name">Penguin <b>Transcribe</b></span>
  </button>

  <nav class="tools" aria-label="Main actions">
    <button class="btn" onclick={pickAndOpen} title="Open audio, video or session (Ctrl+O)" data-testid="open-btn">
      <Icon name="open" /><span class="lbl">Open</span>
    </button>
    <button class={['btn', app.rec && 'rec']} onclick={toggleRecording} title="Record from the microphone (R)" data-testid="rec-btn">
      <Icon name={app.rec ? 'stop' : 'mic'} /><span class="lbl">{app.rec ? 'Stop' : 'Record'}</span>
    </button>
    <div class="menuwrap">
      <button class="btn" onclick={(e) => toggleMenu('demos', e)} aria-haspopup="true" aria-expanded={app.menu === 'demos'} title="Built-in demos (D)" data-testid="demos-btn">
        <Icon name="demos" /><span class="lbl">Demos</span><Icon name="chevron" size={13} />
      </button>
      {#if app.menu === 'demos'}
        <div class="menu" role="menu" onclick={(e) => e.stopPropagation()} onkeydown={() => {}} tabindex="-1">
          <div class="mhead">Ready-made transcripts — no model download needed</div>
          {#each DEMOS as d}
            <button role="menuitem" class="mitem" onclick={() => openDemo(d.id)} data-demo={d.id}>
              <span class="ico"><Icon name={d.icon} size={20} /></span>
              <span class="mt"><b>{d.title}</b><small>{langName(d.lang)} · {d.tags.slice(1).join(' · ')}</small></span>
            </button>
          {/each}
        </div>
      {/if}
    </div>
    <span class="sep"></span>
    <button class="btn icon" onclick={undo} disabled={!app.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" data-testid="undo-btn"><Icon name="undo" /></button>
    <button class="btn icon" onclick={redo} disabled={!app.canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo" data-testid="redo-btn"><Icon name="redo" /></button>
    <button class="btn icon" onclick={() => openFind(false)} disabled={!app.words.length} title="Find & replace (Ctrl+F)" aria-label="Find and replace" data-testid="find-btn"><Icon name="search" /></button>
    <span class="sep"></span>
    <button class="btn" onclick={() => saveSession()} disabled={!app.hasDoc} title="Save session (Ctrl+S)" data-testid="save-btn">
      <Icon name="save" /><span class="lbl">Save</span>
    </button>
    <button class="btn" onclick={pickSession} title="Load a saved session (Ctrl+Shift+O)" data-testid="load-btn">
      <Icon name="load" /><span class="lbl">Load</span>
    </button>
    <button class="btn" onclick={() => (app.dialog = 'export')} disabled={!app.words.length} title="Export SRT, VTT, TXT, JSON (Ctrl+E)" data-testid="export-btn">
      <Icon name="export" /><span class="lbl">Export</span>
    </button>
  </nav>

  <div class="right">
    <a class="suite" href="../../" title="Back to the hub of apps">Penguin Suite</a>
    <button class="btn icon ghost" onclick={() => setSetting('theme', app.settings.theme === 'dark' ? 'light' : 'dark')} title="Toggle light/dark theme" aria-label="Toggle theme">
      <Icon name={app.settings.theme === 'dark' ? 'sun' : 'moon'} />
    </button>
    <button class="btn icon ghost" onclick={() => (app.dialog = 'help')} title="Help and keyboard shortcuts (?)" aria-label="Help" data-testid="help-btn"><Icon name="help" /></button>
  </div>
</header>

<style>
  .bar {
    display: flex; align-items: center; gap: 14px; padding: 8px 14px;
    background: linear-gradient(180deg, var(--panel), var(--panel2));
    border-bottom: 1px solid var(--line); position: relative; z-index: 30; flex-wrap: wrap;
  }
  .brand { display: flex; align-items: center; gap: 10px; background: none; border: 0; padding: 0; color: var(--text); }
  .name { font-size: 17px; letter-spacing: .2px; white-space: nowrap; }
  .name b { color: var(--aurora); font-weight: 700; }
  .tools { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; flex: 1; }
  .sep { width: 1px; height: 22px; background: var(--line); margin: 0 4px; }
  .right { display: flex; align-items: center; gap: 4px; margin-left: auto; }
  .suite {
    text-decoration: none; font-weight: 600; font-size: 13px; padding: 6px 12px; border-radius: 99px;
    color: var(--ice); border: 1px solid color-mix(in srgb, var(--ice) 45%, var(--line));
  }
  .suite:hover { background: color-mix(in srgb, var(--ice) 14%, transparent); }
  .menuwrap { position: relative; }
  .menu {
    position: absolute; top: calc(100% + 6px); left: 0; min-width: 330px; background: var(--panel);
    border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow); padding: 6px; z-index: 50;
  }
  .mhead { font-size: 12px; color: var(--muted); padding: 6px 10px 8px; }
  .mitem { display: flex; gap: 12px; align-items: center; width: 100%; text-align: left; background: none; border: 0; padding: 9px 10px; border-radius: 9px; }
  .mitem:hover, .mitem:focus-visible { background: var(--raised); }
  .ico { width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; color: var(--aurora); background: var(--panel2); border: 1px solid var(--line); flex: none; }
  .mt { display: flex; flex-direction: column; }
  .mt small { color: var(--muted); }
  @media (max-width: 1100px) { .lbl { display: none; } }
  @media (max-width: 700px) {
    .name { display: none; }
    .bar { gap: 6px 10px; padding: 6px 10px; }
    .tools { order: 3; flex: 1 0 100%; flex-wrap: nowrap; overflow-x: auto; padding-bottom: 4px; }
    .menuwrap { position: static; }
    .menu { left: 10px; right: 10px; min-width: 0; }
    .right { margin-left: auto; }
  }
</style>
