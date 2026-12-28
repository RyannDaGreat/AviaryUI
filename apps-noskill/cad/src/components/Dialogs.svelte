<script>
  import { app } from '../lib/app.svelte.js';
  const groups = [
    ['General', [['Ctrl+Z', 'Undo'], ['Ctrl+Shift+Z / Ctrl+Y', 'Redo'], ['Ctrl+S', 'Save project'], ['Ctrl+Shift+S', 'Save as…'], ['Ctrl+O', 'Open project'], ['Ctrl+N', 'New project'], ['?', 'This help'], ['Esc', 'Cancel tool / pick / close']]],
    ['Model', [['E', 'Extrude'], ['C', 'Cut-extrude'], ['R', 'Revolve'], ['F / H', 'Fillet / Chamfer'], ['P', 'Linear pattern'], ['M', 'Measure'], ['X', 'Section plane on/off'], ['Del', 'Delete selected feature'], ['Enter', 'Edit selected sketch']]],
    ['Views', [['1 2 3', 'Front · Back · Left'], ['4 5 6', 'Right · Top · Bottom'], ['7', 'Isometric'], ['Z', 'Fit all'], ['O', 'Orthographic ⇄ perspective'], ['Left drag / right drag', 'Orbit / pan (wheel zooms)']]],
    ['Sketch', [['L R C A S', 'Line · Rectangle · Circle · Arc · Spline'], ['O G P F', 'Slot · Polygon · Point · Corner fillet'], ['D', 'Dimension (click geometry, click to place, type value)'], ['V / Esc', 'Select tool'], ['Del', 'Delete selection'], ['Shift+click', 'Add to selection'], ['Space or middle drag', 'Pan'], ['Ctrl+Enter', 'Finish sketch']]],
  ];
</script>

{#if app.dialog}
  <div class="back" role="presentation" onclick={() => (app.dialog = null)}>
    <div class="dlg" role="dialog" aria-modal="true" aria-label={app.dialog === 'shortcuts' ? 'Keyboard shortcuts' : 'About'} onclick={(e) => e.stopPropagation()} onkeydown={(e) => { if (e.key === 'Escape') app.dialog = null; }} tabindex="-1">
      <button class="close" aria-label="Close" onclick={() => (app.dialog = null)}>✕</button>
      {#if app.dialog === 'shortcuts'}
        <h2>Keyboard shortcuts</h2>
        <div class="cols">
          {#each groups as [name, rows]}
            <section><h3>{name}</h3>
              {#each rows as [k, d]}<div class="r"><kbd>{k}</kbd><span>{d}</span></div>{/each}
            </section>
          {/each}
        </div>
      {:else}
        <h2>About Penguin CAD</h2>
        <p>Penguin CAD is a parametric solid modeller that runs entirely in your browser. Geometry is computed by the <b>manifold</b> kernel (WebAssembly, bundled with the app) and drawn with three.js. Nothing is uploaded anywhere.</p>
        <h3>Where your files go</h3>
        <p>{#if app.fsa.ok}This browser context supports the File System Access API: <b>Save</b> writes straight to the file you pick.{:else}{app.fsa.reason}{/if}</p>
        <p>Your work is also autosaved in this browser (localStorage) so you can use <b>Continue last session</b> on the start screen. Projects are plain JSON (<code>.pcad</code>).</p>
        <h3>Exports</h3>
        <p>STL, OBJ and STEP (faceted B-rep — the kernel is mesh-based, so STEP carries triangulated/merged planar faces, not analytic surfaces) for the solid; SVG and DXF for sketches.</p>
        <h3>Fillets &amp; chamfers</h3>
        <p>Applied to sharp edges between flat or smoothly curved faces by sweeping a cutter along the selected edge chain. Edges are stored by position, so they follow parametric changes.</p>
      {/if}
    </div>
  </div>
{/if}

<style>
  .back { position: fixed; inset: 0; background: #000a; z-index: 200; display: grid; place-items: center; padding: 20px; }
  .dlg { position: relative; background: #0f1a24; border: 1px solid var(--line); border-radius: 12px; padding: 22px 26px; max-width: 880px; max-height: 88vh; overflow: auto; box-shadow: 0 30px 80px #000c; }
  h2 { margin: 0 0 14px; }
  h3 { font-size: 12px; text-transform: uppercase; letter-spacing: .1em; color: var(--accent); margin: 14px 0 6px; }
  .cols { display: grid; grid-template-columns: repeat(2, minmax(300px, 1fr)); gap: 0 30px; }
  .r { display: grid; grid-template-columns: 170px 1fr; gap: 10px; padding: 3px 0; font-size: 13px; align-items: center; }
  kbd { background: var(--field); border: 1px solid var(--line); border-radius: 4px; padding: 1px 6px; font: 12px ui-monospace, monospace; justify-self: start; }
  p { color: #b9ccdb; line-height: 1.55; font-size: 13.5px; max-width: 640px; }
  code { background: var(--field); padding: 1px 5px; border-radius: 4px; }
  .close { position: absolute; top: 10px; right: 12px; background: none; border: 0; color: var(--muted); font-size: 18px; cursor: pointer; }
</style>
