<script>
  import { onMount } from 'svelte';
  import { S, env, toast } from './lib/store.svelte.js';
  import { handleKey, SHORTCUTS } from './lib/shortcuts.js';
  import { loadFilesFromDrop, openProject } from './lib/fileio.js';
  import { DEMOS } from './lib/demos.js';
  import { openDemo, startNew } from './lib/actions.js';
  import { sceneThumb } from './lib/media.js';
  import { player } from './lib/engine.js';
  import MenuBar from './components/MenuBar.svelte';
  import MediaBin from './components/MediaBin.svelte';
  import Viewer from './components/Viewer.svelte';
  import Timeline from './components/Timeline.svelte';
  import Inspector from './components/Inspector.svelte';
  import ExportDialog from './components/ExportDialog.svelte';
  import WebcamDialog from './components/WebcamDialog.svelte';
  import Icon from './components/Icon.svelte';

  let lw = $state(290), rw = $state(330), th = $state(Math.round(Math.max(300, Math.min(440, window.innerHeight * 0.4))));
  let dragOver = $state(false);
  let glInfo = $state('');

  onMount(() => {
    const onResize = () => { th = Math.min(th, Math.max(180, Math.round(window.innerHeight * 0.5))); };
    window.addEventListener('resize', onResize);
    onResize();
    window.addEventListener('keydown', handleKey, true);
    const bu = (e) => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', bu);
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2');
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        glInfo = 'WebGL 2 · ' + (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      } else glInfo = 'WebGL 2 not available';
    } catch (e) { glInfo = 'WebGL check failed'; }
    return () => { window.removeEventListener('resize', onResize); window.removeEventListener('keydown', handleKey, true); window.removeEventListener('beforeunload', bu); };
  });

  function split(which, e) {
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY, l0 = lw, r0 = rw, t0 = th;
    const mv = (ev) => {
      if (which === 'l') lw = Math.max(200, Math.min(520, l0 + ev.clientX - sx));
      else if (which === 'r') rw = Math.max(260, Math.min(560, r0 - (ev.clientX - sx)));
      else th = Math.max(180, Math.min(window.innerHeight - 260, t0 - (ev.clientY - sy)));
    };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); player.requestRender(); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  }

  function dragenter(e) { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) dragOver = true; }
  function dragleave(e) { if (e.relatedTarget === null) dragOver = false; }
  function drop(e) {
    dragOver = false;
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length && !e.defaultPrevented) {
      e.preventDefault();
      loadFilesFromDrop(e.dataTransfer);
    }
  }
  function dragover(e) { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); }

  const yn = (b) => (b ? 'available' : 'not available');
</script>

<svelte:window ondragenter={dragenter} ondragleave={dragleave} ondrop={drop} ondragover={dragover} />

<div class="app">
  <MenuBar />
  <main style="grid-template-columns:{lw}px 5px minmax(0,1fr) 5px {rw}px;grid-template-rows:minmax(0,1fr) 5px {th}px">
    <section class="bin"><MediaBin /></section>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="vs" style="grid-row:1" onpointerdown={(e) => split('l', e)}></div>
    <section class="view"><Viewer /></section>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="vs" style="grid-row:1" onpointerdown={(e) => split('r', e)}></div>
    <section class="insp"><Inspector /></section>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="hs" onpointerdown={(e) => split('t', e)}></div>
    <section class="tl"><Timeline /></section>
  </main>

  {#if S.startScreen}
    <div class="start">
      <div class="inner">
        <div class="hero">
          <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#0e1726"/><ellipse cx="32" cy="36" rx="16" ry="21" fill="#1b2b4a"/><ellipse cx="32" cy="40" rx="10" ry="15" fill="#f4f7ff"/><circle cx="26" cy="24" r="3" fill="#fff"/><circle cx="38" cy="24" r="3" fill="#fff"/><circle cx="26.6" cy="24.4" r="1.4" fill="#0e1726"/><circle cx="37.4" cy="24.4" r="1.4" fill="#0e1726"/><path d="M28 29h8l-4 5z" fill="#ff9a2e"/><path d="M14 22l3 20-6-6z M50 22l-3 20 6-6z" fill="#3a8dff"/></svg>
          <div>
            <h1>Penguin <b>Motion</b></h1>
            <p>Multitrack timeline editor &amp; GPU compositor — keyframes, colour grading, chroma key, titles, transitions and export, all in your browser.</p>
          </div>
        </div>
        <div class="panel-title" style="margin:22px 0 10px">Open a demo project</div>
        <div class="demos">
          {#each DEMOS as d (d.id)}
            <button class="dcard" style="--ac:{d.accent}" onclick={() => openDemo(d.id)}>
              <div class="dth">
                <div class="th1" style="background-image:url({sceneThumb(d.thumb[0], null, 1.5, 320, 180)})"></div>
                <div class="th2" style="background-image:url({sceneThumb(d.thumb[1], null, 2.5, 320, 180)})"></div>
              </div>
              <div class="dtx"><div class="dn">{d.name}</div><div class="dtag">{d.tag}</div><div class="dds">{d.desc}</div></div>
            </button>
          {/each}
        </div>
        <div class="acts">
          <button class="primary big" onclick={() => { startNew(); }}><Icon name="plus" /> New empty project</button>
          <button class="big" onclick={() => openProject()}><Icon name="folder" /> Open project file…</button>
          {#if S.project.clips.length || S.project.media.length}<button class="big ghost" onclick={() => (S.startScreen = false)}>Continue editing</button>{/if}
        </div>
        {#if !env.secure}
          <div class="note"><b>Running over plain http.</b> Everything works, but the browser disables a few features in insecure contexts: direct “Save as” dialogs (a download is used instead), WebCodecs fast export (real-time MediaRecorder capture is used instead) and webcam recording (needs https:// or http://localhost).</div>
        {/if}
        <div class="foot dim">All demo footage and music is generated on the fly — no files are downloaded. <a href="../../">← Penguin Suite</a></div>
      </div>
    </div>
  {/if}

  {#if S.dialog}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="modal" onpointerdown={(e) => { if (e.target === e.currentTarget && S.dialog !== 'export') S.dialog = null; }}>
      {#if S.dialog === 'export'}<ExportDialog />
      {:else if S.dialog === 'webcam'}<WebcamDialog />
      {:else if S.dialog === 'shortcuts'}
        <div class="dlg wide">
          <div class="hd"><b><Icon name="help" size={15} /> Keyboard shortcuts</b><button class="icon ghost" aria-label="Close" onclick={() => (S.dialog = null)}><Icon name="close" /></button></div>
          <div class="sc">
            {#each SHORTCUTS as [grp, rows]}
              <div><div class="panel-title">{grp}</div>
                {#each rows as [k, d]}<div class="srow"><kbd>{k}</kbd><span>{d}</span></div>{/each}
              </div>
            {/each}
          </div>
        </div>
      {:else if S.dialog === 'about'}
        <div class="dlg">
          <div class="hd"><b><Icon name="help" size={15} /> About Penguin Motion</b><button class="icon ghost" aria-label="Close" onclick={() => (S.dialog = null)}><Icon name="close" /></button></div>
          <div class="ab">
            <p>A browser-based timeline editor and GPU compositor. Projects, media and renders never leave your computer.</p>
            <table>
              <tbody>
                <tr><td>Secure context (https / localhost)</td><td class={[{ ok: env.secure, bad: !env.secure }]}>{env.secure ? 'yes' : 'no — plain http'}</td></tr>
                <tr><td>GPU compositing</td><td class={[{ ok: glInfo.startsWith('WebGL 2 ·') }]}>{glInfo}</td></tr>
                <tr><td>Save dialog (File System Access)</td><td>{yn(env.fsa)}{#if !env.fsa}{' — '}<span class="dim">falls back to a download link and a file picker input</span>{/if}</td></tr>
                <tr><td>Fast export (WebCodecs)</td><td>{yn(env.webcodecs)}{#if !env.webcodecs}{' — '}<span class="dim">falls back to real-time MediaRecorder capture{#if !env.secure}; WebCodecs requires https/localhost{/if}</span>{/if}</td></tr>
                <tr><td>Webcam / mic recording</td><td>{yn(env.camera)}{#if !env.camera}{' — '}<span class="dim">requires https:// or http://localhost</span>{/if}</td></tr>
                <tr><td>Web Audio</td><td>{yn(!!(window.AudioContext || window.webkitAudioContext))}</td></tr>
              </tbody>
            </table>
            {#if !env.secure}<p class="note">You opened this page over plain <code>http</code> from <code>{location.host}</code>. Browsers treat that as insecure and hide WebCodecs, the file-save picker and camera access. Editing, playback, saving (as a download) and real-time export all still work. For the full feature set open the app via <b>https://</b> or <b>http://localhost</b>.</p>{/if}
            <p class="dim">Penguin Motion · Svelte 5 + WebGL2 · original art &amp; procedural media.</p>
          </div>
        </div>
      {/if}
    </div>
  {/if}

  {#if S.ctxMenu}
    <div class="ctx" role="menu" style="left:{Math.min(S.ctxMenu.x, window.innerWidth - 230)}px;top:{Math.min(S.ctxMenu.y, window.innerHeight - S.ctxMenu.items.length * 28)}px">
      {#each S.ctxMenu.items as it}
        {#if it.sep}<div class="sep"></div>
        {:else}<button class="mi" role="menuitem" disabled={it.disabled} onclick={() => { const a = it.action; S.ctxMenu = null; a(); }}><span>{it.label}</span>{#if it.key}<kbd>{it.key}</kbd>{/if}</button>{/if}
      {/each}
    </div>
  {/if}

  {#if dragOver}
    <div class="dropov"><div><Icon name="import" size={40} /><h2>Drop files to import</h2><p>Video, audio, images — or a .pmotion project</p></div></div>
  {/if}

  {#if S.busy}<div class="busy"><span class="spin"></span>{S.busy}</div>{/if}

  <div class="toasts" aria-live="polite">
    {#each S.toasts as t (t.id)}<div class="toast {t.kind}" role="status">{t.msg}</div>{/each}
  </div>
</div>

<style>
  .app { display: flex; flex-direction: column; height: 100vh; width: 100vw; }
  main { flex: 1; min-height: 0; display: grid; background: var(--bg0); }
  section { min-width: 0; min-height: 0; overflow: hidden; }
  .bin { grid-column: 1; grid-row: 1; border-right: 1px solid var(--line); }
  .view { grid-column: 3; grid-row: 1; }
  .insp { grid-column: 5; grid-row: 1; border-left: 1px solid var(--line); }
  .tl { grid-column: 1 / -1; grid-row: 3; }
  .vs { grid-row: 1; cursor: col-resize; background: var(--bg0); }
  .vs:nth-of-type(1) { grid-column: 2; }
  .vs:nth-of-type(2) { grid-column: 4; }
  .vs:hover { background: var(--accent-d); }
  .hs { grid-column: 1 / -1; grid-row: 2; cursor: row-resize; background: var(--bg0); border-top: 1px solid var(--line); }
  .hs:hover { background: var(--accent-d); }

  .start { position: absolute; inset: 0; z-index: 100; background: radial-gradient(ellipse at 30% 0%, #17325a 0%, #0b1220 55%, #070b12 100%); overflow-y: auto; display: flex; justify-content: center; }
  .start .inner { width: min(1080px, 94vw); padding: 36px 0 30px; }
  .hero { display: flex; align-items: center; gap: 18px; }
  .hero h1 { margin: 0; font-size: 34px; letter-spacing: 0.01em; }
  .hero h1 b { color: var(--accent); }
  .hero p { margin: 4px 0 0; color: var(--dim); font-size: 14px; max-width: 640px; line-height: 1.5; }
  .demos { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 14px; }
  .dcard { flex-direction: column; align-items: stretch; padding: 0; gap: 0; text-align: left; border-radius: 12px; overflow: hidden; background: #111b2e; border: 1px solid var(--line2); transition: transform 0.12s, border-color 0.12s, box-shadow 0.12s; }
  .dcard:hover:not(:disabled) { transform: translateY(-3px); border-color: var(--ac); box-shadow: 0 10px 30px #0008, 0 0 0 1px var(--ac); background: #14213a; }
  .dth { display: flex; height: 130px; position: relative; }
  .dth .th1, .dth .th2 { flex: 1; background-size: cover; background-position: center; }
  .dth::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 40%, #111b2eee 100%); }
  .dtx { padding: 8px 14px 14px; display: flex; flex-direction: column; gap: 3px; }
  .dn { font-size: 16px; font-weight: 700; }
  .dtag { font-size: 11px; color: var(--ac); font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; }
  .dds { color: var(--dim); font-size: 12px; line-height: 1.45; margin-top: 3px; }
  .acts { display: flex; gap: 10px; margin-top: 22px; flex-wrap: wrap; }
  .big { padding: 9px 16px; font-size: 13px; border-radius: 8px; }
  .note { margin-top: 18px; padding: 10px 14px; border-radius: 8px; background: #33280f; border: 1px solid #8a6a1c; color: #ffe6a8; line-height: 1.5; font-size: 12px; }
  .foot { margin-top: 18px; font-size: 11.5px; }

  .modal { position: absolute; inset: 0; z-index: 200; background: #040810c8; display: flex; align-items: center; justify-content: center; backdrop-filter: blur(3px); }
  .dlg { width: 520px; max-width: 94vw; background: var(--bg2); border: 1px solid var(--line2); border-radius: 10px; box-shadow: 0 20px 60px #000c; overflow: hidden; }
  .dlg.wide { width: 780px; }
  .hd { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-bottom: 1px solid var(--line); }
  .hd b { display: flex; gap: 7px; align-items: center; }
  .sc { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; padding: 16px; }
  .srow { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 3px 0; border-bottom: 1px solid #1c2840; font-size: 12px; }
  .srow span { color: var(--dim); text-align: right; }
  .ab { padding: 14px 16px 16px; line-height: 1.5; }
  .ab table { width: 100%; border-collapse: collapse; margin: 8px 0; }
  .ab td { padding: 5px 6px; border-bottom: 1px solid #1c2840; vertical-align: top; }
  .ab td:first-child { color: var(--dim); width: 44%; }
  .ok { color: var(--ok); } .bad { color: var(--warn); }
  .ab .note { margin-top: 8px; }
  code { font: 11px var(--mono); background: var(--bg0); padding: 0 4px; border-radius: 3px; }

  .ctx { position: fixed; z-index: 300; min-width: 220px; background: var(--bg2); border: 1px solid var(--line2); border-radius: 8px; padding: 4px; box-shadow: 0 14px 40px #000b; display: flex; flex-direction: column; }
  .mi { background: transparent; border: none; justify-content: space-between; padding: 5px 10px; border-radius: 5px; text-align: left; width: 100%; gap: 20px; }
  .mi:hover:not(:disabled) { background: var(--accent-d); }
  .sep { height: 1px; background: var(--line); margin: 4px 2px; }

  .dropov { position: absolute; inset: 0; z-index: 400; background: #05121ce6; border: 3px dashed var(--accent); display: flex; align-items: center; justify-content: center; text-align: center; color: var(--accent); pointer-events: none; }
  .dropov h2 { margin: 8px 0 2px; color: var(--text); } .dropov p { margin: 0; color: var(--dim); }
  .busy { position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 500; background: #0e2338; border: 1px solid var(--accent-d); color: var(--text); padding: 8px 16px; border-radius: 20px; display: flex; align-items: center; gap: 10px; box-shadow: 0 8px 30px #000a; }
  .spin { width: 14px; height: 14px; border: 2px solid #2f6f90; border-top-color: var(--accent); border-radius: 50%; animation: sp 0.7s linear infinite; }
  @keyframes sp { to { transform: rotate(360deg); } }
  .toasts { position: absolute; right: 14px; bottom: 14px; z-index: 600; display: flex; flex-direction: column; gap: 6px; align-items: flex-end; pointer-events: none; max-width: 460px; }
  .toast { background: #11233a; border: 1px solid var(--line2); padding: 8px 13px; border-radius: 8px; box-shadow: 0 6px 24px #0009; line-height: 1.4; }
  .toast.ok { border-color: #1f6b43; background: #10281d; }
  .toast.warn { border-color: #8a6a1c; background: #2e2510; }
  .toast.error { border-color: var(--danger); background: #34121c; }
</style>
