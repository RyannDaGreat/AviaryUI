<script>
  import Modal from './Modal.svelte';
  import Icon from './Icon.svelte';
  import { app, closeDialog, fmtTime, parseTime, updateLabel, removeLabel, setSel, scrollToSample, touch, undoToIndex, toast } from '../lib/state.svelte.js';
  import { COMMANDS, runCommand } from '../lib/commands.js';
  import { fsAccessAvailable } from '../lib/files.js';
  import { webCodecsOpusAvailable } from '../lib/codecs.js';
  import { pickRecorderMime } from '../lib/audio.js';

  let { d } = $props();

  function answer(v) {
    const r = d.resolve;
    app.dialog = null;
    r && r(v);
  }

  const groups = [
    ['File', 'file.'], ['Edit', 'edit.'], ['View', 'view.'], ['Transport', 'tr.'], ['Tracks', 'trk.'], ['Labels', 'lab.'], ['Analyze', 'ana.'], ['Tools', 'tool.'], ['Effects', 'fx.'],
  ];
  function keyRows(prefix) {
    return Object.entries(COMMANDS).filter(([id, c]) => id.startsWith(prefix) && c.keys && c.keys.length && !c.hidden).map(([, c]) => ({ label: c.label, keys: c.keys.filter((k) => k !== 'Shift+?').join('  /  ').replace(/Arrow/g, '') }));
  }
  const shortcutGroups = groups.map(([name, prefix]) => ({ name, rows: keyRows(prefix) }));
  const extra = [
    { label: 'Move cursor / extend selection', keys: '← → / Shift+← →' },
    { label: 'Jump to clip/label boundary', keys: 'Ctrl+← →' },
    { label: 'Zoom with the wheel', keys: 'Ctrl+Wheel' },
    { label: 'Scroll horizontally', keys: 'Shift+Wheel' },
    { label: 'Close dialog / stop', keys: 'Esc' },
  ];

  const sec = typeof window !== 'undefined' ? window.isSecureContext : true;
  const checks = [
    { name: 'Secure context (https or localhost)', ok: sec, why: 'Needed for microphone capture, WebCodecs and the file-picker API.' },
    { name: 'Microphone capture (getUserMedia)', ok: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), why: 'Blocked on plain http from a network address. Use https://, localhost, or import recordings.' },
    { name: 'File System Access (native Save/Open dialogs)', ok: fsAccessAvailable(), why: 'Without it, saving uses a download link and opening uses a file input — everything still works.' },
    { name: 'AudioWorklet recorder', ok: typeof AudioWorkletNode !== 'undefined', why: 'Falls back to ScriptProcessor capture.' },
    { name: 'WebCodecs (fast Ogg Opus export)', ok: webCodecsOpusAvailable(), why: 'Otherwise OGG/WebM export runs in real time via MediaRecorder.' },
    { name: 'MediaRecorder (OGG/WebM fallback)', ok: !!pickRecorderMime(), why: '' },
    { name: 'Web Workers (background effects)', ok: typeof Worker !== 'undefined', why: 'Effects run on the main thread otherwise.' },
    { name: 'IndexedDB (crash-recovery copy)', ok: typeof indexedDB !== 'undefined', why: '' },
  ];

  let labelsTick = $state(0);
  function fixTime(l, key, e) {
    const v = parseTime(e.currentTarget.value);
    if (v == null) { toast('Could not read that time.', 'warn'); labelsTick++; return; }
    updateLabel(l.id, { [key]: Math.max(0, v) }, 'Edit label time');
  }
</script>

{#if d.type === 'confirm'}
  <Modal title={d.title} width={420} onclose={() => answer(null)}>
    <p class="msg">{d.message}</p>
    {#snippet footer()}
      <span class="grow"></span>
      {#each d.buttons as b}
        <button class={["btn", (b.primary) && 'primary', (b.danger) && 'danger']} onclick={() => answer(b.value)}>{b.label}</button>
      {/each}
    {/snippet}
  </Modal>
{:else if d.type === 'micError'}
  <Modal title="Microphone unavailable" width={520} onclose={closeDialog}>
    <p class="msg">{d.message}</p>
    {#if d.insecure}
      <div class="box">
        <b>Why this happens:</b> browsers only allow microphone capture on <i>secure</i> pages (https:// or http://localhost).
        This page is served over plain http from <code>{location.host}</code>.
        <ul>
          <li>Open the app through <code>https://</code> or via <code>http://localhost:…</code> (e.g. an SSH tunnel to this port).</li>
          <li>Chromium: add this origin under <code>chrome://flags/#unsafely-treat-insecure-origin-as-secure</code> and relaunch.</li>
          <li>Or record elsewhere (phone recorder, another app) and use <b>File → Import audio</b>. Everything else — editing, effects, demos, saving and exporting — works on plain http.</li>
        </ul>
      </div>
    {/if}
    {#snippet footer()}
      <span class="grow"></span>
      <button class="btn" onclick={() => { closeDialog(); runCommand('file.import'); }}>Import audio instead…</button>
      <button class="btn primary" onclick={closeDialog}>OK</button>
    {/snippet}
  </Modal>
{:else if d.type === 'shortcuts'}
  <Modal title="Keyboard shortcuts" width={720} onclose={closeDialog}>
    <div class="cols">
      {#each shortcutGroups as { name, rows }}
        {#if rows.length}
          <section>
            <h3>{name}</h3>
            {#each rows as r}<div class="kr"><span>{r.label}</span><kbd>{r.keys}</kbd></div>{/each}
            {#if name === 'Edit'}{#each extra as r}<div class="kr"><span>{r.label}</span><kbd>{r.keys}</kbd></div>{/each}{/if}
          </section>
        {/if}
      {/each}
    </div>
  </Modal>
{:else if d.type === 'about'}
  <Modal title="About Penguin Audio" width={460} onclose={closeDialog}>
    <div class="about">
      <div class="logo"><img src="./favicon.svg" alt="" width="64" height="64" /></div>
      <div>
        <p><b>Penguin Audio</b> is a multitrack audio recorder and editor that runs entirely in your browser — no uploads, no accounts.</p>
        <p>Record, import WAV / MP3 / OGG / FLAC, cut and arrange clips, shape with fades and envelopes, process with effects, and export WAV, MP3 or OGG/WebM. Projects save to a single <code>.pgaudio</code> file.</p>
        <p class="dim">MP3 encoding by lamejs (LGPL). All demo audio is synthesized in code.</p>
      </div>
    </div>
    {#snippet footer()}<span class="grow"></span><button class="btn primary" onclick={closeDialog}>Close</button>{/snippet}
  </Modal>
{:else if d.type === 'env'}
  <Modal title="Browser &amp; security status" width={620} onclose={closeDialog}>
    <p class="msg">Page origin: <code>{location.origin}</code> — {sec ? 'secure context' : 'NOT a secure context (plain http)'}.</p>
    <table>
      <tbody>
        {#each checks as c}
          <tr><td class={["st", (c.ok) && 'ok']}>{c.ok ? '✓' : '✕'}</td><td>{c.name}{#if !c.ok && c.why}<div class="why">{c.why}</div>{/if}</td></tr>
        {/each}
      </tbody>
    </table>
    <p class="dim">Saving always works: native Save dialogs where available, otherwise a regular browser download.</p>
    {#snippet footer()}<span class="grow"></span><button class="btn primary" onclick={closeDialog}>Close</button>{/snippet}
  </Modal>
{:else if d.type === 'history'}
  <Modal title="Undo history" width={400} onclose={closeDialog}>
    {#if !app.historyLabels.length}<p class="msg">No edits yet.</p>{/if}
    <ol class="hist">
      <li><button class="btn small" onclick={() => { undoToIndex(-1); }}>⟲ Original state</button></li>
      {#each app.historyLabels as l, i}
        <li><button class={["btn small", (i === app.historyLabels.length - 1) && 'primary']} onclick={() => undoToIndex(i)}>{i + 1}. {l}</button></li>
      {/each}
    </ol>
    <p class="dim">Click a step to return to the state right after it. Redo with Ctrl+Y.</p>
    {#snippet footer()}<span class="grow"></span><button class="btn primary" onclick={closeDialog}>Close</button>{/snippet}
  </Modal>
{:else if d.type === 'labels'}
  <Modal title="Labels" width={640} onclose={closeDialog}>
    {#key labelsTick + ':' + app.rev}
      {#if !app.project.labels.length}<p class="msg">No labels. Select a region and press Ctrl+B, or double-click the label lane.</p>{/if}
      <div class="lbls">
        {#each [...app.project.labels].sort((a, b) => a.start - b.start) as l (l.id)}
          <div class="lrow">
            <input type="text" value={l.text} placeholder="text" onchange={(e) => updateLabel(l.id, { text: e.currentTarget.value }, 'Edit label text')} aria-label="Label text" />
            <input type="text" class="tm" value={fmtTime(l.start)} onchange={(e) => fixTime(l, 'start', e)} aria-label="Label start" />
            <input type="text" class="tm" value={fmtTime(l.end)} onchange={(e) => fixTime(l, 'end', e)} aria-label="Label end" />
            <button class="btn small" title="Select this region" onclick={() => { setSel(l.start, l.end); scrollToSample(l.start); touch(); }}>Go</button>
            <button class="btn small danger" title="Delete label" onclick={() => removeLabel(l.id)}>✕</button>
          </div>
        {/each}
      </div>
    {/key}
    {#snippet footer()}<span class="grow"></span><button class="btn primary" onclick={closeDialog}>Done</button>{/snippet}
  </Modal>
{/if}

<style>
  .msg { margin: 0 0 12px; line-height: 1.5; }
  .grow { flex: 1; }
  .box { background: #0b1a30; border: 1px solid var(--line2); border-radius: 8px; padding: 10px 14px; color: var(--muted); line-height: 1.5; }
  .box ul { margin: 6px 0 0; padding-left: 18px; }
  code { background: #0a1325; border: 1px solid var(--line); padding: 0 5px; border-radius: 4px; font-family: var(--mono); font-size: 12px; user-select: text; }
  .cols { columns: 2; column-gap: 28px; }
  section { break-inside: avoid; margin-bottom: 14px; }
  h3 { margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; color: var(--accent); }
  .kr { display: flex; justify-content: space-between; gap: 10px; padding: 2px 0; border-bottom: 1px dashed #1a2a47; }
  kbd { font-family: var(--mono); font-size: 11px; color: var(--mint); white-space: nowrap; }
  .about { display: flex; gap: 16px; }
  .about p { margin: 0 0 10px; line-height: 1.5; }
  .dim { color: var(--dim); font-size: 12px; }
  table { border-collapse: collapse; width: 100%; margin-bottom: 8px; }
  td { padding: 6px 4px; border-bottom: 1px solid var(--line); vertical-align: top; }
  .st { width: 24px; color: var(--danger); font-weight: 700; }
  .st.ok { color: var(--mint); }
  .why { color: var(--dim); font-size: 12px; }
  .hist { list-style: none; margin: 0 0 10px; padding: 0; display: flex; flex-direction: column; gap: 4px; max-height: 50vh; overflow: auto; }
  .hist .btn { width: 100%; text-align: left; }
  .lbls { display: flex; flex-direction: column; gap: 6px; }
  .lrow { display: grid; grid-template-columns: 1fr 120px 120px auto auto; gap: 6px; }
  .tm { font-family: var(--mono); font-size: 12px; text-align: right; }
</style>
