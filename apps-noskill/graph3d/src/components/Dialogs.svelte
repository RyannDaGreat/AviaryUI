<script>
  import {
    app, DEMOS, openDemo, newDocument, openFile, exportPng, exportStl, addRow, loadAutosave, setDocument,
  } from '../lib/store.svelte.js';
  import { SHORTCUTS, closeDialog } from '../lib/commands.js';
  import { capabilityNote } from '../lib/fileio.js';
  import Logo from './Logo.svelte';
  import Icon from './Icon.svelte';

  const thumbs = import.meta.glob('../assets/thumbs/*.jpg', { eager: true, query: '?url', import: 'default' });
  function thumbFor(id) {
    const k = Object.keys(thumbs).find((p) => p.endsWith('/' + id + '.jpg'));
    return k ? thumbs[k] : '';
  }

  const dlg = $derived(app.ui.dialog);

  const SYNTAX = [
    { h: 'Surfaces', items: [
      ['z = sin(x)*cos(y)', 'Explicit surface z = f(x, y). A bare expression in x and y works too.'],
      ['y = x^2 - z^2', 'Explicit along another axis: x = f(y, z) or y = f(x, z).'],
      ['x^2 + y^2 + z^2 = 9', 'Implicit surface F(x, y, z) = G(x, y, z), meshed with marching cubes in a worker.'],
      ['z = r*sin(3*theta); r in [0, 4]', 'Polar surface z = f(r, theta). Ranges follow a semicolon.'],
      ['r = 2 + sin(z + 3*theta); z in [-3, 3]', 'Cylindrical surface r = f(theta, z).'],
      ['rho = 2 + sin(3*theta)*sin(2*phi)', 'Spherical surface rho = f(theta, phi): theta is the azimuth, phi the polar angle.'],
      ['((2 + cos(v))*cos(u), (2 + cos(v))*sin(u), sin(v))', 'Parametric surface in u and v (any two of u, v, t, s).'],
    ] },
    { h: 'Curves, points and lines', items: [
      ['(cos(t), sin(t), t/4); t in [0, 8*pi]', 'Parametric curve with one parameter.'],
      ['r = 3*sin(5*theta)', 'Polar curve in the xy-plane.'],
      ['sph(3, 24*t, pi*t); t in [0, 1]', 'cyl(r, theta, z), sph(rho, theta, phi) and polar(r, theta) convert coordinates for tuples.'],
      ['tube((2cos(t), 2sin(t), sin(3t)), 0.25); t in [0, 2*pi]', 'A tube of the given radius (may depend on t) around a curve.'],
      ['(1, 2, 3)', 'A point. Use points(p, q, …) or [(…), (…)] for several.'],
      ['line((0,0,0), (1,2,3), (3,0,1))', 'A polyline. arrow(from, to) draws an arrow.'],
    ] },
    { h: 'Vector fields and trajectories', items: [
      ['field(y, -x, z/4)', 'Arrows of F = (Fx, Fy, Fz) on a grid.'],
      ['ode((-y, x, 0.2), (2, 0, -3), 20)', 'Integrates dx/dt = F from a start point for T time units (RK4). Optional 4th argument: steps. F may use t.'],
    ] },
    { h: 'Variables, sliders and functions', items: [
      ['a = 1.5', 'A number definition becomes a slider. Press ▶ to animate it, and use it in any other row.'],
      ['c = a*2 + 1', 'Anything else built from other values is a derived constant and shows its value.'],
      ['f(x, y) = x*y/4', 'A function you can call in later rows: z = f(x, y) + 1.'],
      ['2 + 3*4', 'An expression with no variables shows its value.'],
      ['# a note', 'Lines starting with # are notes.'],
    ] },
    { h: 'Maths you can use', noInsert: true, items: [
      ['sin cos tan asin acos atan atan2 sinh cosh tanh', 'Trig and hyperbolic. Also sin x and sin^2 x work without brackets.'],
      ['sqrt cbrt abs exp ln log log2 floor ceil round frac sign', 'log is base 10, ln is natural.'],
      ['min max mod hypot clamp mix step smoothstep gamma erf noise sinc', 'noise(x, y, z) is smooth value noise in [−1, 1].'],
      ['if(x > 0, x, 0)   x^2   2x   (x+1)(x-1)   pi   tau   e', 'Comparisons give 1 or 0. Implicit multiplication, ^ powers and constants work. Greek letters and ², ³ are accepted.'],
    ] },
  ];

  function insert(text) {
    addRow(text, {}, app.ui.selected);
    closeDialog();
  }
  function hasAuto() { return !!loadAutosave(); }
  function continueSession() {
    const d = loadAutosave();
    if (d) { setDocument(d); closeDialog(); } else closeDialog();
  }
  const note = capabilityNote();
</script>

{#if dlg}
  <button class="backdrop" aria-label="Close dialog" onclick={closeDialog} tabindex="-1"></button>
  <div class="dialog-wrap">
    {#if dlg === 'start'}
      <div class="dialog wide" role="dialog" aria-modal="true" aria-labelledby="dlg-title" data-testid="start-dialog">
        <div class="start-hero">
          <Logo size={64} />
          <div>
            <h1 id="dlg-title">Penguin <span>Graph 3D</span></h1>
            <p>A 3D graphing calculator that lives entirely in your browser. Type expressions, drag sliders, orbit, trace, clip and export. Pick a demo to start, or begin with a blank page.</p>
          </div>
          <button class="btn icon ghost" style="margin-left:auto;align-self:flex-start" aria-label="Close" onclick={closeDialog}><Icon name="close" /></button>
        </div>
        <div class="start-actions">
          <button class="btn primary" onclick={newDocument}><Icon name="plus" size={16} /> Blank graph</button>
          <button class="btn" onclick={openFile}><Icon name="folder" size={16} /> Open a file…</button>
          {#if hasAuto()}<button class="btn" onclick={continueSession}>Continue last session</button>{/if}
          <button class="btn ghost" onclick={() => (app.ui.dialog = 'syntax')}>Syntax guide</button>
        </div>
        <div class="cards" data-testid="demo-cards">
          {#each DEMOS as d (d.id)}
            <button class="card" data-demo={d.id} onclick={() => openDemo(d.id)}>
              {#if thumbFor(d.id)}<img class="thumb" src={thumbFor(d.id)} alt={d.name + ' preview'} loading="lazy" />{:else}<span class="thumb ph">◇</span>{/if}
              <span class="ct">
                <b>{d.name}</b>
                <small>{d.blurb}</small>
                <span class="tags">{#each d.tags as t (t)}<span>{t}</span>{/each}</span>
              </span>
            </button>
          {/each}
        </div>
      </div>
    {:else if dlg === 'png'}
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <div class="dialog-head"><h2 id="dlg-title">Export PNG</h2><button class="btn icon ghost" aria-label="Close" onclick={closeDialog}><Icon name="close" /></button></div>
        <div class="dialog-body">
          <p>Saves the current view as an image, exactly as you see it (axes, grid and labels included).</p>
          <div class="field"><span>Size</span><span class="ctl">
            <select aria-label="Image scale" value={app.ui.pngOpts.scale} onchange={(e) => (app.ui.pngOpts.scale = Number(e.currentTarget.value))}>
              <option value={1}>1× (as on screen)</option><option value={2}>2× (sharp)</option><option value={3}>3×</option><option value={4}>4× (poster)</option>
            </select>
          </span></div>
          <div class="field"><span>Background</span><span class="ctl"><label><input type="checkbox" checked={app.ui.pngOpts.transparent} onchange={(e) => (app.ui.pngOpts.transparent = e.currentTarget.checked)} /> transparent</label></span></div>
          <p class="sub">{note}</p>
        </div>
        <div class="dialog-foot"><button class="btn" onclick={closeDialog}>Cancel</button><button class="btn primary" onclick={exportPng} data-testid="do-png">Save PNG</button></div>
      </div>
    {:else if dlg === 'stl'}
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <div class="dialog-head"><h2 id="dlg-title">Export STL mesh</h2><button class="btn icon ghost" aria-label="Close" onclick={closeDialog}><Icon name="close" /></button></div>
        <div class="dialog-body">
          <p>Writes every visible <b>surface</b> (explicit, parametric, implicit and tube) as a binary STL. Geometry outside the bounds or the clipping box is cut away. Curves, points and vector fields are not meshes and are skipped.</p>
          <div class="field"><span>Longest side</span><span class="ctl"><input type="number" min="5" max="1000" step="1" aria-label="Longest side in millimetres" value={app.ui.stlOpts.size} onchange={(e) => (app.ui.stlOpts.size = Number(e.currentTarget.value) || 80)} /> mm</span></div>
          <p class="sub">The model is centred, scaled uniformly and placed on z = 0 (z is up). Equal-axis scale is respected, so enable it for true proportions.</p>
        </div>
        <div class="dialog-foot"><button class="btn" onclick={closeDialog}>Cancel</button><button class="btn primary" onclick={exportStl} data-testid="do-stl">Save STL</button></div>
      </div>
    {:else if dlg === 'keys'}
      <div class="dialog mid" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <div class="dialog-head"><h2 id="dlg-title">Keyboard shortcuts</h2><button class="btn icon ghost" aria-label="Close" onclick={closeDialog}><Icon name="close" /></button></div>
        <div class="dialog-body">
          <table class="keys">
            <tbody>
              {#each SHORTCUTS as [k, d] (k)}
                <tr><td><kbd>{k}</kbd></td><td>{d}</td></tr>
              {/each}
            </tbody>
          </table>
          <p class="sub">Single-letter shortcuts work when you are not typing in a field. Undo and redo cover expressions, sliders, bounds, the clipping box and display settings.</p>
        </div>
      </div>
    {:else if dlg === 'syntax'}
      <div class="dialog mid" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <div class="dialog-head"><h2 id="dlg-title">Expression syntax</h2><button class="btn icon ghost" aria-label="Close" onclick={closeDialog}><Icon name="close" /></button></div>
        <div class="dialog-body">
          <p>Each row is parsed as you type and the kind of graph is detected from its shape. Click <b>Insert</b> to add any example below as a new row.</p>
          {#each SYNTAX as sec (sec.h)}
            <h3>{sec.h}</h3>
            {#each sec.items as [code, note2] (code)}
              <div class="syntax-row">
                <div><code>{code}</code><small>{note2}</small></div>
                {#if !sec.noInsert}<button class="btn sm" onclick={() => insert(code)}>Insert</button>{/if}
              </div>
            {/each}
          {/each}
        </div>
      </div>
    {:else if dlg === 'about'}
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <div class="dialog-head"><h2 id="dlg-title">About Penguin Graph 3D</h2><button class="btn icon ghost" aria-label="Close" onclick={closeDialog}><Icon name="close" /></button></div>
        <div class="dialog-body">
          <div style="display:flex;gap:14px;align-items:center"><Logo size={56} /><div><b>Penguin Graph 3D</b><br /><span class="sub">Part of the Penguin Suite · static, offline-capable, no accounts</span></div></div>
          <p>Everything runs locally in your browser: expressions are compiled to JavaScript, surfaces are meshed on your machine (implicit surfaces in a Web Worker), and files are saved to your computer. Nothing is uploaded.</p>
          <p class="sub">Built with Svelte, three.js (rendering) and KaTeX (maths typesetting), all bundled into the page — no network is needed at runtime.</p>
          <p class="sub">{note}</p>
        </div>
      </div>
    {:else if dlg === 'share'}
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <div class="dialog-head"><h2 id="dlg-title">Share link</h2><button class="btn icon ghost" aria-label="Close" onclick={closeDialog}><Icon name="close" /></button></div>
        <div class="dialog-body">
          <p>Your browser doesn’t allow automatic copying here (it needs https). Select the link below and copy it manually.</p>
          <textarea class="share" readonly aria-label="Share link" value={app.ui.shareText || ''} onfocus={(e) => e.currentTarget.select()}></textarea>
        </div>
        <div class="dialog-foot"><button class="btn primary" onclick={closeDialog}>Done</button></div>
      </div>
    {/if}
  </div>
{/if}
