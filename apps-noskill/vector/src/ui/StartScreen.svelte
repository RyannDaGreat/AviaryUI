<script>
  import { onMount } from 'svelte';
  import { app, loadDoc, getAutosave, toast, newDocument } from '../lib/store.svelte.js';
  import { DEMOS, buildDemo } from '../demos/index.js';
  import { renderLayer } from '../lib/render.js';
  import { openDoc, pickViaInput, fsaStatus } from '../lib/io.js';

  let thumbs = $state({});
  let auto = $state(null);
  const fsa = fsaStatus();

  onMount(() => {
    auto = getAutosave();
    let cancelled = false;
    (async () => {
      for (const d of DEMOS) {
        try {
          const doc = await buildDemo(d.id);
          if (cancelled) return;
          const ab = doc.artboards[0];
          thumbs[d.id] = {
            vb: `${ab.x} ${ab.y} ${ab.w} ${ab.h}`, bg: ab.bg,
            html: doc.layers.map((l) => renderLayer(l, {})).join(''),
            ab, count: doc.artboards.length,
          };
        } catch (e) { console.warn('thumb failed', d.id, e); }
        await new Promise((r) => setTimeout(r, 16));
      }
    })();
    return () => { cancelled = true; };
  });
  async function open(id) {
    try {
      const doc = await buildDemo(id);
      loadDoc(doc, doc.name + '.pvec');
      app.dialog = null;
    } catch (e) { toast('Could not open the demo: ' + e.message, 'error', 6000); }
  }
  function resume() {
    if (!auto) return;
    loadDoc(auto.doc, auto.name);
    app.dialog = null;
    toast('Restored your last session', 'success');
  }
</script>

<div class="start" data-testid="start-screen">
  <div class="hero">
    <svg class="mark" width="76" height="76" viewBox="0 0 32 32" aria-hidden="true">
      <defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a6fa8" /><stop offset="1" stop-color="#143452" /></linearGradient></defs>
      <rect width="32" height="32" rx="8" fill="url(#sg)" />
      <path d="M16 4.5c-5 0-8 4.5-8 10.5 0 6.500 3 12 8 12s8-5.500 8-12c0-6-3-10.500-8-10.500z" fill="#0c2236" />
      <ellipse cx="16" cy="19" rx="5.200" ry="7.500" fill="#fff" />
      <path d="M13.200 12.800l2.800 3 2.800-3z" fill="#ff9a3c" />
      <circle cx="13.600" cy="11.200" r="1" fill="#fff" /><circle cx="18.400" cy="11.200" r="1" fill="#fff" />
      <path d="M12 26.500l-1.800 2h4zM20 26.500l1.800 2h-4z" fill="#ff9a3c" />
    </svg>
    <div>
      <h1>Penguin <b>Vector</b></h1>
      <p>Pen, bezier nodes, booleans, gradients, text on a path, artboards and export — all in your browser, no upload, no account.</p>
      <div class="cta">
        <button class="pri" onclick={() => (app.dialog = 'new')} data-testid="start-new">New document</button>
        <button onclick={() => { app.dialog = null; openDoc(); }} data-testid="start-open">Open file…</button>
        {#if auto}<button onclick={resume} data-testid="start-resume">Continue last session <small>{auto.name}</small></button>{/if}
        <button class="ghost" onclick={() => { app.dialog = null; }} data-testid="start-blank">Blank canvas</button>
      </div>
    </div>
  </div>

  <h2>Demo documents</h2>
  <div class="cards">
    {#each DEMOS as d (d.id)}
      <button class="card" onclick={() => open(d.id)} data-testid={'start-demo-' + d.id}>
        <div class="thumb">
          {#if thumbs[d.id]}
            <svg viewBox={thumbs[d.id].vb} preserveAspectRatio="xMidYMid meet">
              <defs><clipPath id={'tc-' + d.id}><rect x={thumbs[d.id].ab.x} y={thumbs[d.id].ab.y} width={thumbs[d.id].ab.w} height={thumbs[d.id].ab.h} /></clipPath></defs>
              <g clip-path={`url(#tc-${d.id})`}>
                <rect x={thumbs[d.id].ab.x} y={thumbs[d.id].ab.y} width={thumbs[d.id].ab.w} height={thumbs[d.id].ab.h} fill={thumbs[d.id].bg || '#fff'} />
                {@html thumbs[d.id].html}
              </g>
            </svg>
          {:else}<div class="ph"></div>{/if}
        </div>
        <div class="meta">
          <span class="tag">{d.tag}{thumbs[d.id] && thumbs[d.id].count > 1 ? ` · ${thumbs[d.id].count} artboards` : ''}</span>
          <strong>{d.title}</strong>
          <span class="bl">{d.blurb}</span>
        </div>
      </button>
    {/each}
  </div>

  <div class="foot">
    {#if fsa === 'native'}
      <span class="ok">●</span> Direct file saving is available (File System Access API).
    {:else if fsa === 'insecure'}
      <span class="warn">●</span> This page is on plain http, so browsers disable direct file access. <b>Save</b> will download a .pvec file and <b>Open</b> uses a file chooser. Serve over https or localhost for native save dialogs.
    {:else}
      <span class="warn">●</span> This browser has no File System Access API: Save downloads a file, Open uses a file chooser.
    {/if}
    <button class="lnk" onclick={() => { app.dialog = 'shortcuts'; }}>Keyboard shortcuts</button>
  </div>
</div>

<style>
  .start { position: fixed; inset: 0; z-index: 100; overflow: auto; background: radial-gradient(1100px 700px at 15% -10%, #1d4468 0%, transparent 60%), radial-gradient(900px 600px at 100% 100%, #3a2a1a 0%, transparent 55%), #0b141e; color: #dbe9f6; padding: 44px max(28px, 7vw) 28px; font-family: Inter, system-ui, sans-serif; }
  .hero { display: flex; gap: 26px; align-items: center; max-width: 1100px; }
  h1 { margin: 0 0 6px; font: 700 44px Inter, sans-serif; letter-spacing: -.02em; color: #fff; }
  h1 b { color: #5ad1ff; }
  .hero p { margin: 0 0 18px; max-width: 640px; font: 400 15px/1.55 Inter, sans-serif; color: #9db6cc; }
  .mark { filter: drop-shadow(0 10px 24px #0008); flex: none; }
  .cta { display: flex; flex-wrap: wrap; gap: 10px; }
  .cta button { background: #16293b; border: 1px solid #335070; color: #e5f1fc; font: 600 13.5px Inter, sans-serif; padding: 10px 16px; border-radius: 10px; cursor: pointer; }
  .cta button:hover { background: #1f3b55; }
  .cta .pri { background: linear-gradient(#3b97f2, #2273c9); border-color: #5db0ff; }
  .cta .ghost { background: none; border-color: #2a3f55; color: #8ea6bb; }
  .cta small { display: block; font: 400 10.5px Inter, sans-serif; opacity: .65; margin-top: 2px; }
  h2 { margin: 38px 0 14px; font: 700 12px Inter, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: #6f90ad; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 18px; max-width: 1400px; }
  .card { text-align: left; background: #111f2d; border: 1px solid #25394d; border-radius: 14px; padding: 0; overflow: hidden; cursor: pointer; color: inherit; transition: transform .15s, border-color .15s, box-shadow .15s; }
  .card:hover { transform: translateY(-3px); border-color: #4aa3ff; box-shadow: 0 14px 34px #0007; }
  .thumb { height: 190px; background: #0a121b; display: grid; place-items: center; overflow: hidden; border-bottom: 1px solid #1f3144; }
  .thumb svg { width: 100%; height: 100%; display: block; }
  .ph { width: 40%; height: 60%; border-radius: 8px; background: linear-gradient(90deg, #14232f, #1c3042, #14232f); background-size: 200% 100%; animation: sh 1.2s infinite linear; }
  @keyframes sh { to { background-position: -200% 0; } }
  .meta { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 4px; }
  .tag { font: 700 9.5px Inter, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: #5ad1ff; }
  strong { font: 700 16px Inter, sans-serif; color: #fff; }
  .bl { font: 400 12.5px/1.45 Inter, sans-serif; color: #8ea6bb; }
  .foot { margin-top: 34px; font: 400 12.5px/1.5 Inter, sans-serif; color: #7f97ad; max-width: 1000px; }
  .ok { color: #34c759; } .warn { color: #ff9a3c; }
  .lnk { background: none; border: 0; color: #5ad1ff; cursor: pointer; font: 600 12.5px Inter, sans-serif; margin-left: 8px; }
  @media (max-width: 760px) { .hero { flex-direction: column; align-items: flex-start; } h1 { font-size: 34px; } }
</style>
