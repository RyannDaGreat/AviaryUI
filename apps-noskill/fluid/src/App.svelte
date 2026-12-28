<script>
  import { onMount } from 'svelte';
  import TopBar from './lib/TopBar.svelte';
  import Toolbar from './lib/Toolbar.svelte';
  import SidePanel from './lib/SidePanel.svelte';
  import Dock from './lib/Dock.svelte';
  import StartScreen from './lib/StartScreen.svelte';
  import Dialogs from './lib/Dialogs.svelte';
  import Icon from './lib/Icon.svelte';
  import { app, initApp, onKey, loadImageFile, toast } from './lib/app.svelte.js';

  let canvas = $state(null);
  let overlay = $state(null);
  let dragging = $state(false);

  onMount(() => {
    const ok = initApp(canvas, overlay);
    if (ok && !app.secure) {
      toast('Plain http detected: scenes, PNGs and videos are saved via download links. The native save dialog needs https.', 'warn');
    }
    const onDown = (e) => {
      if (app.ui.menu && !e.target.closest('[data-menu-root]')) app.ui.menu = '';
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onDown, true); };
  });

  function onDrop(e) {
    e.preventDefault();
    dragging = false;
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    if (f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(f.name)) loadImageFile(f);
    else toast('Drop an image file to use it as dye. Scenes are opened with File ▸ Open scene.', 'warn');
  }
</script>

<svelte:window
  ondragover={(e) => { e.preventDefault(); dragging = true; }}
  ondragleave={(e) => { if (!e.relatedTarget) dragging = false; }}
  ondrop={onDrop}
/>

<main class="stage">
  <canvas bind:this={canvas} class="sim" data-testid="sim-canvas" aria-label="Fluid simulation canvas. Draw with mouse, pen or touch."></canvas>
  <canvas bind:this={overlay} class="overlay" aria-hidden="true"></canvas>

  {#if !app.ui.error}
    {#if !app.ui.hidden}
      <TopBar />
      <Toolbar />
      {#if app.ui.panel}<SidePanel />{/if}
      <Dock />
      {#if app.ui.showStats}
        <div class="stats" data-testid="stats">
          <span class={{ bad: app.fps < 30 }}>{app.fps} fps</span>
          <span>{app.sceneName}</span>
          {#if app.paused}<span class="tag">paused</span>{/if}
          {#if !app.secure}<span class="tag warn" title="Insecure origin: native save dialogs unavailable; downloads are used instead">http</span>{/if}
        </div>
      {/if}
    {:else}
      <button class="unhide glass" onclick={() => (app.ui.hidden = false)} title="Show interface (H)" aria-label="Show interface"><Icon name="eye" size={18} /></button>
    {/if}
    {#if app.ui.start}<StartScreen />{/if}
    <Dialogs />
  {/if}

  {#if app.ui.toast}
    <div class="toast glass {app.ui.toast.kind}" role="status" aria-live="polite" data-testid="toast">
      <span>{app.ui.toast.msg}</span>
      {#if app.ui.toast.action}
        <button class="btn small primary" onclick={() => { app.ui.toast.action.fn(); app.ui.toast = null; }}>{app.ui.toast.action.label}</button>
      {/if}
      <button class="iconbtn tx" onclick={() => (app.ui.toast = null)} aria-label="Dismiss"><Icon name="close" size={14} /></button>
    </div>
  {/if}

  {#if dragging}<div class="dropzone"><div>Drop an image to turn it into dye</div></div>{/if}

  {#if app.ui.error}
    <div class="error" role="alert" data-testid="error-screen">
      <div class="card glass">
        <h1>Penguin Fluid can’t start</h1>
        <p class="msg">{app.ui.error}</p>
        <ul>
          <li>Use a recent Chrome, Edge, Firefox or Safari with hardware acceleration enabled.</li>
          <li>Check <code>chrome://gpu</code> (or your browser’s equivalent) to see whether WebGL 2 is available.</li>
          <li>If the page was opened inside an embedded viewer or remote desktop, try a normal browser window.</li>
        </ul>
        <button class="btn primary" onclick={() => location.reload()}>Try again</button>
        <a class="btn" href="../../">Back to Penguin Suite</a>
      </div>
    </div>
  {/if}
</main>

<style>
  .stage { position: fixed; inset: 0; overflow: hidden; }
  canvas.sim, canvas.overlay { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  canvas.sim { cursor: crosshair; touch-action: none; }
  canvas.overlay { pointer-events: none; }
  .stats { position: absolute; left: 86px; bottom: 18px; display: flex; gap: 10px; align-items: center; font: 500 11.5px ui-monospace, Menlo, monospace; color: rgba(233, 241, 255, 0.75); text-shadow: 0 1px 4px #000; z-index: 15; pointer-events: none; }
  .stats .bad { color: #ff9a9a; }
  .tag { padding: 1px 7px; border-radius: 6px; background: rgba(255, 255, 255, 0.14); }
  .tag.warn { background: rgba(255, 177, 59, 0.3); color: #ffd9a0; }
  .unhide { position: absolute; top: 12px; right: 12px; width: 40px; height: 40px; display: grid; place-items: center; opacity: 0.35; z-index: 30; }
  .unhide:hover { opacity: 1; }
  .toast { position: absolute; left: 50%; bottom: 76px; transform: translateX(-50%); display: flex; align-items: center; gap: 12px; padding: 10px 14px; max-width: min(640px, 92vw); z-index: 90; font-size: 13px; background: rgba(12, 19, 36, 0.92); animation: rise 0.25s ease-out; line-height: 1.35; }
  .toast.error { border-color: rgba(255, 93, 108, 0.6); }
  .toast.warn { border-color: rgba(255, 177, 59, 0.55); }
  .toast.ok { border-color: rgba(125, 255, 179, 0.5); }
  .tx { width: 24px; height: 24px; flex: none; }
  @keyframes rise { from { opacity: 0; transform: translate(-50%, 10px); } }
  .dropzone { position: absolute; inset: 0; z-index: 100; display: grid; place-items: center; background: rgba(4, 8, 20, 0.7); border: 3px dashed var(--accent); font-size: 22px; pointer-events: none; }
  .error { position: absolute; inset: 0; z-index: 200; display: grid; place-items: center; padding: 20px; background: radial-gradient(circle at 50% 30%, #12203f, #05070f); }
  .error .card { padding: 28px; width: min(560px, 100%); background: rgba(14, 22, 42, 0.95); }
  .error h1 { margin: 0 0 10px; font-size: 24px; }
  .error .msg { color: #ffb0b8; font-weight: 600; }
  .error ul { color: var(--dim); font-size: 13px; line-height: 1.6; padding-left: 20px; }
  .error .btn { text-decoration: none; margin-right: 8px; }
  @media (max-width: 640px) { .stats { left: 10px; bottom: 74px; } .toast { bottom: 140px; } }
</style>
