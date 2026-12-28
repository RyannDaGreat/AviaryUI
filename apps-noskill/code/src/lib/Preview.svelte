<script>
  import { onMount, untrack, tick } from 'svelte';
  import { project, meta, ui, settings, saveSettings } from './state.svelte.js';
  import { buildDocument } from './preview.js';

  let { dragging = false } = $props();

  let frame = $state();
  let logs = $state([]);
  let logBox = $state();
  let cmd = $state('');
  let cmdHist = [];
  let cmdPos = -1;
  let viewport = $state('full');
  let lastRun = $state('');
  let runs = $state(0);
  let nextId = 1;

  const errCount = $derived(logs.filter((l) => l.level === 'error').length);
  const warnCount = $derived(logs.filter((l) => l.level === 'warn').length);

  function run() {
    if (!frame) return;
    logs = [];
    runs++;
    lastRun = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    frame.srcdoc = buildDocument(project.files);
  }

  let timer = 0;
  let lastNonce = -1;
  $effect(() => {
    meta.rev;
    const nonce = ui.runNonce;
    const auto = settings.autoRun;
    if (!frame) return;
    clearTimeout(timer);
    if (nonce !== lastNonce) {
      lastNonce = nonce;
      untrack(run);
      return;
    }
    if (auto) timer = setTimeout(run, 450);
  });

  function addLog(level, text) {
    const last = logs[logs.length - 1];
    if (last && last.level === level && last.text === text) {
      last.count++;
    } else {
      logs.push({ id: nextId++, level, text, count: 1 });
      if (logs.length > 500) logs.splice(0, logs.length - 500);
    }
    tick().then(() => {
      if (logBox) logBox.scrollTop = logBox.scrollHeight;
    });
  }

  onMount(() => {
    const onmsg = (e) => {
      if (!frame || e.source !== frame.contentWindow) return;
      const d = e.data;
      if (!d || !d.__pc) return;
      if (d.type === 'log') addLog(d.level, String(d.text));
    };
    window.addEventListener('message', onmsg);
    return () => {
      window.removeEventListener('message', onmsg);
      clearTimeout(timer);
    };
  });

  export function clearLogs() {
    logs = [];
  }

  function submitCmd(e) {
    if (e.key === 'Enter') {
      const code = cmd.trim();
      if (!code) return;
      cmdHist.unshift(code);
      cmdPos = -1;
      addLog('input', code);
      frame?.contentWindow?.postMessage({ __pc: true, type: 'eval', code }, '*');
      cmd = '';
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (cmdPos < cmdHist.length - 1) cmd = cmdHist[++cmdPos];
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      cmdPos = Math.max(-1, cmdPos - 1);
      cmd = cmdPos === -1 ? '' : cmdHist[cmdPos];
    }
  }

  const widths = { full: '100%', tablet: '768px', phone: '375px' };
</script>

<section class="preview" aria-label="Preview">
  <header class="bar">
    <span class="title">Preview</span>
    <button class="btn primary" onclick={() => ui.runNonce++} title="Run (Ctrl+Enter)" data-testid="run-btn">▶ Run</button>
    <label class="check" title="Re-run automatically while you type (Alt+R)">
      <input
        type="checkbox"
        checked={settings.autoRun}
        data-testid="autorun"
        onchange={(e) => {
          settings.autoRun = e.currentTarget.checked;
          saveSettings();
        }}
      />
      Auto-run
    </label>
    <span class="spacer"></span>
    <select bind:value={viewport} aria-label="Preview width" title="Preview width">
      <option value="full">Full width</option>
      <option value="tablet">Tablet 768</option>
      <option value="phone">Phone 375</option>
    </select>
  </header>
  <div class={["stage", dragging && "dragging"]}>
    <iframe
      bind:this={frame}
      title="Live preview"
      data-testid="preview-frame"
      sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock"
      style="width:{widths[viewport]}"
    ></iframe>
  </div>
  <div class={["console", !settings.consoleOpen && "closed"]}>
    <header class="bar small">
      <button
        class="btn ghost"
        aria-expanded={settings.consoleOpen}
        onclick={() => {
          settings.consoleOpen = !settings.consoleOpen;
          saveSettings();
        }}
        title="Toggle console (Ctrl+J)"
        data-testid="console-toggle"
      >
        {settings.consoleOpen ? '▾' : '▸'} Console
      </button>
      {#if errCount}<span class="badge err" data-testid="err-count">{errCount} error{errCount > 1 ? 's' : ''}</span>{/if}
      {#if warnCount}<span class="badge warn">{warnCount} warning{warnCount > 1 ? 's' : ''}</span>{/if}
      <span class="spacer"></span>
      <span class="muted">{runs ? 'ran ' + lastRun : ''}</span>
      <button class="btn ghost" onclick={clearLogs} title="Clear console (Alt+L)">Clear</button>
    </header>
    {#if settings.consoleOpen}
      <div class="log" bind:this={logBox} data-testid="console-log" role="log">
        {#each logs as l (l.id)}
          <div class="line {l.level}">
            <span class="mark">{l.level === 'input' ? '›' : l.level === 'result' ? '←' : l.level === 'error' ? '✖' : l.level === 'warn' ? '!' : ''}</span>
            <span class="txt">{l.text}</span>
            {#if l.count > 1}<span class="n">{l.count}</span>{/if}
          </div>
        {:else}
          <div class="empty">Console output from your page appears here. Try <code>console.log("hi")</code>.</div>
        {/each}
      </div>
      <input
        class="cmd"
        placeholder="Run JavaScript in the preview…"
        aria-label="Console input"
        data-testid="console-input"
        spellcheck="false"
        bind:value={cmd}
        onkeydown={submitCmd}
      />
    {/if}
  </div>
</section>

<style>
  .preview {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    height: 100%;
    background: var(--panel);
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 10px;
    border-bottom: 1px solid var(--border);
    background: var(--panel-2);
    font-size: 12.5px;
    min-height: 34px;
    flex: none;
  }
  .bar.small {
    padding: 2px 8px;
    min-height: 28px;
    border-top: 1px solid var(--border);
    border-bottom: 0;
  }
  .title {
    font-weight: 600;
    letter-spacing: 0.02em;
  }
  .spacer {
    flex: 1;
  }
  .stage {
    flex: 1;
    min-height: 80px;
    background: repeating-conic-gradient(var(--checker-a) 0% 25%, var(--checker-b) 0% 50%) 50% / 20px 20px;
    display: flex;
    justify-content: center;
    overflow: auto;
  }
  .stage.dragging iframe {
    pointer-events: none;
  }
  iframe {
    border: 0;
    background: #fff;
    max-width: 100%;
    height: 100%;
    flex: none;
  }
  .console {
    flex: none;
    height: 132px;
    display: flex;
    flex-direction: column;
    background: var(--code-bg);
    min-height: 0;
  }
  .console.closed {
    height: auto;
  }
  .log {
    flex: 1;
    overflow: auto;
    font-family: var(--mono);
    font-size: 12.5px;
    padding: 4px 0;
  }
  .line {
    display: flex;
    gap: 8px;
    padding: 2px 10px;
    border-bottom: 1px solid var(--border-faint);
    white-space: pre-wrap;
    word-break: break-word;
  }
  .line .mark {
    width: 12px;
    flex: none;
    opacity: 0.8;
  }
  .line.error {
    color: var(--err);
    background: var(--err-bg);
  }
  .line.warn {
    color: var(--warn);
    background: var(--warn-bg);
  }
  .line.input {
    color: var(--muted);
  }
  .line.result {
    color: var(--accent);
  }
  .line .n {
    margin-left: auto;
    background: var(--hover);
    border-radius: 9px;
    padding: 0 6px;
    font-size: 11px;
  }
  .empty {
    color: var(--muted);
    padding: 8px 12px;
    font-family: var(--ui);
  }
  .cmd {
    flex: none;
    border: 0;
    border-top: 1px solid var(--border);
    background: var(--input-bg);
    color: var(--fg);
    font-family: var(--mono);
    font-size: 12.5px;
    padding: 6px 10px;
  }
  .cmd:focus {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .badge {
    font-size: 11px;
    border-radius: 9px;
    padding: 1px 8px;
  }
  .badge.err {
    background: var(--err-bg);
    color: var(--err);
  }
  .badge.warn {
    background: var(--warn-bg);
    color: var(--warn);
  }
  .muted {
    color: var(--muted);
    font-size: 11.5px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
  }
  select {
    background: var(--input-bg);
    color: var(--fg);
    border: 1px solid var(--border);
    border-radius: 5px;
    padding: 2px 4px;
    font: inherit;
  }
</style>
