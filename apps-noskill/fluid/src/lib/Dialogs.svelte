<script>
  import Icon from './Icon.svelte';
  import { app, confirmImport, getPendingImage } from './app.svelte.js';

  let cv = $state(null);
  $effect(() => {
    if (app.ui.dialog === 'import' && cv) {
      const img = getPendingImage();
      if (!img) return;
      const c = cv.getContext('2d');
      const k = Math.min(cv.width / img.naturalWidth, cv.height / img.naturalHeight);
      c.fillStyle = app.importInfo.mode === 0 ? '#e8eef2' : '#05070f';
      c.fillRect(0, 0, cv.width, cv.height);
      const w = img.naturalWidth * k, h = img.naturalHeight * k;
      c.drawImage(img, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
    }
  });
  const modes = [
    [0, 'Pigment', 'Ink that absorbs light — best on a light background'],
    [1, 'Light', 'Glowing dye that emits the image colours'],
    [2, 'Smoke', 'Brightness becomes smoke density'],
  ];
  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform);
  const mod = isMac ? '⌘' : 'Ctrl';
  const rows = [
    ['I D S F G T W E  /  1–8', 'Ink · Mix dye · Smoke · Fire · Glow · Stir · Walls · Eraser'],
    ['[  ]  or mouse wheel', 'Brush size'],
    ['X', 'Emitter mode (drop a permanent source; right-click removes)'],
    ['R', 'Toggle rainbow colour cycle'],
    ['Space  /  .', 'Pause · step one frame'],
    ['C  /  Shift+C', 'Clear fluid · clear fluid and walls'],
    [`${mod}+Z  /  ${mod}+Shift+Z  (${mod}+Y)`, 'Undo · redo (strokes, clears, imports, settings)'],
    [`${mod}+S  /  ${mod}+O`, 'Save scene · open scene'],
    ['P', 'Save snapshot PNG'],
    ['Shift+R', 'Start / stop WebM recording'],
    ['H  /  Tab', 'Hide interface · toggle side panel'],
    ['Shift+F', 'Fullscreen'],
    ['M  /  ?', 'Demo gallery · this help'],
  ];
</script>

{#if app.ui.dialog === 'import'}
  <div class="scrim" role="presentation" onpointerdown={(e) => e.target === e.currentTarget && (app.ui.dialog = '')}>
    <div class="dlg glass" role="dialog" aria-modal="true" aria-label="Import image" data-testid="import-dialog">
      <h2>Import image <small>{app.importInfo.name} · {app.importInfo.w}×{app.importInfo.h}</small></h2>
      <div class="cols">
        <canvas bind:this={cv} width="220" height="150"></canvas>
        <div class="opts">
          <div class="modes">
            {#each modes as [v, n, d]}
              <label class={{ on: app.importInfo.mode === v }} title={d}>
                <input type="radio" name="imode" value={v} bind:group={app.importInfo.mode} data-testid={`import-mode-${v}`} /> <b>{n}</b><small>{d}</small>
              </label>
            {/each}
          </div>
          <div class="r"><span>Fit</span>
            <select bind:value={app.importInfo.fit} aria-label="Fit">
              <option value="contain">Contain</option><option value="cover">Cover</option><option value="stretch">Stretch</option>
            </select>
          </div>
          <div class="r"><span>Intensity</span><input type="range" min="0.2" max="3" step="0.05" bind:value={app.importInfo.amount} aria-label="Intensity" style="--pct:{((app.importInfo.amount - 0.2) / 2.8) * 100}%" /></div>
          <label class="chk"><input type="checkbox" bind:checked={app.importInfo.replace} /> Replace existing dye</label>
        </div>
      </div>
      <div class="foot">
        <button class="btn" onclick={() => (app.ui.dialog = '')}>Cancel</button>
        <button class="btn primary" onclick={confirmImport} data-testid="import-confirm">Import as initial dye</button>
      </div>
    </div>
  </div>
{/if}

{#if app.ui.help}
  <div class="scrim" role="presentation" onpointerdown={(e) => e.target === e.currentTarget && (app.ui.help = false)}>
    <div class="dlg glass" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" data-testid="help-dialog">
      <h2>Keyboard shortcuts <button class="iconbtn x" onclick={() => (app.ui.help = false)} aria-label="Close"><Icon name="close" size={18} /></button></h2>
      <table>
        <tbody>
          {#each rows as [k, d]}<tr><td><kbd>{k}</kbd></td><td>{d}</td></tr>{/each}
        </tbody>
      </table>
      <p class="note">
        Files: scenes (<code>.pfluid</code>) and presets are saved with {app.picker ? 'your system’s save dialog' : 'a download link'};
        {#if !app.secure}this page is on plain <b>http</b>, where browsers hide the native save dialog — serve it over <b>https</b> (or localhost) to get it. Everything else works unchanged.{:else}opening uses the system file picker.{/if}
        Drag an image onto the canvas to use it as dye.
      </p>
    </div>
  </div>
{/if}

<style>
  .scrim { position: absolute; inset: 0; z-index: 80; display: grid; place-items: center; background: rgba(2, 4, 10, 0.55); backdrop-filter: blur(3px); padding: 16px; }
  .dlg { width: min(560px, 100%); padding: 18px 20px; background: rgba(12, 19, 36, 0.95); max-height: 92vh; overflow: auto; }
  h2 { margin: 0 0 14px; font-size: 18px; display: flex; align-items: baseline; gap: 10px; justify-content: space-between; }
  h2 small { color: var(--dim); font-size: 12px; font-weight: 400; margin-right: auto; }
  .cols { display: flex; gap: 16px; flex-wrap: wrap; }
  canvas { width: 220px; height: 150px; border-radius: 10px; border: 1px solid var(--line); background: #05070f; }
  .opts { flex: 1; min-width: 220px; display: grid; gap: 10px; align-content: start; }
  .modes { display: grid; gap: 6px; }
  .modes label { display: grid; grid-template-columns: auto 1fr; gap: 0 8px; padding: 7px 10px; border: 1px solid var(--line); border-radius: 10px; font-size: 13px; cursor: pointer; }
  .modes label.on { border-color: var(--accent); background: rgba(127, 227, 255, 0.1); }
  .modes small { grid-column: 2; color: var(--dim); font-size: 11px; }
  .r { display: flex; align-items: center; gap: 10px; font-size: 12.5px; color: var(--dim); }
  .r span { width: 62px; }
  .chk { display: flex; gap: 8px; align-items: center; font-size: 12.5px; }
  .foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
  table { border-collapse: collapse; width: 100%; font-size: 13px; }
  td { padding: 6px 8px 6px 0; border-bottom: 1px solid var(--line); vertical-align: top; }
  td:first-child { white-space: nowrap; width: 1%; }
  .note { font-size: 12px; color: var(--dim); line-height: 1.5; margin: 14px 0 0; }
  code { background: rgba(255, 255, 255, 0.1); padding: 1px 5px; border-radius: 5px; }
</style>
