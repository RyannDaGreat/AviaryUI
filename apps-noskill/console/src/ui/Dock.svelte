<script>
  import { app } from '../lib/app.svelte.js';
  import Screen from './Screen.svelte';
  import Console from './Console.svelte';
  import Pad from './Pad.svelte';
</script>

<aside class="dock">
  <div class="bezel">
    <div class="top">
      <span class="led" class:on={app.running && !app.paused} class:err={!!app.error && !app.running}></span>
      <span class="pix name">PENGUIN-16</span>
      <span class="spacer"></span>
      <span class="pix fps">{app.running ? app.fps + ' FPS' : app.error ? 'ERROR' : 'IDLE'}</span>
    </div>
    <Screen />
    <div class="ctl">
      <button class="btn primary" onclick={() => app.run()} title="Run (F5 / Ctrl+Enter)" aria-label="Run">▶ Run</button>
      <button class="btn danger" onclick={() => app.stop()} disabled={!app.running} title="Stop (Esc)" aria-label="Stop">■ Stop</button>
      <button class="btn icon" onclick={() => app.togglePause()} disabled={!app.running} title="Pause / resume (F6)" aria-label="Pause">{app.paused ? '▶' : '❚❚'}</button>
      <button class="btn" class:warn={app.recording} onclick={() => app.toggleRecord()} title="Record a GIF (F9)" aria-label="Record GIF"><span class="rec" class:live={app.recording}>●</span> {app.recording ? app.recSecs.toFixed(1) + 's' : 'GIF'}</button>
      <button class="btn" onclick={() => app.enterPlay()} title="Full-screen play (Alt+Enter)" aria-label="Full screen">▣ Full</button>
    </div>
    <Pad player={0} />
    <div class="opts">
      <label title="Master volume"><span class="label">Vol</span> <input type="range" min="0" max="1" step="0.05" bind:value={app.volume} oninput={() => (app.audio.volume = app.volume)} aria-label="Volume" /></label>
      <button class="btn small" class:on={app.muted} onclick={() => { app.muted = !app.muted; app.audio.muted = app.muted; }} title="Mute (M)">{app.muted ? 'Muted' : 'Sound'}</button>
      <button class="btn small" class:on={app.crt} onclick={() => (app.crt = !app.crt)} title="CRT scanlines">CRT</button>
    </div>
    {#if app.audioStatus === 'unavailable' || app.audioStatus === 'blocked'}
      <div class="audiowarn" role="status">{app.audioStatus === 'blocked' ? 'Audio is blocked until you click or press a key in the page.' : app.audioError}</div>
    {/if}
  </div>
  <Console />
</aside>

<style>
  .dock { width: 372px; flex: none; display: flex; flex-direction: column; gap: 8px; padding: 8px; background: var(--bg1); border-left: 2px solid var(--line); min-height: 0; }
  .bezel { background: linear-gradient(180deg, #1b2652, #121a3a); border: 2px solid var(--line2); padding: 8px; display: flex; flex-direction: column; gap: 8px; box-shadow: inset 0 0 0 2px #0006, 0 4px 0 #050a1f; }
  .top { display: flex; align-items: center; gap: 8px; }
  .name { color: var(--ice); font-size: 11px; }
  .fps { color: var(--muted); font-size: 10px; }
  .spacer { flex: 1; }
  .led { width: 10px; height: 10px; background: #2a3a5a; border: 2px solid #000; }
  .led.on { background: #5dff8d; box-shadow: 0 0 8px #5dff8d; }
  .led.err { background: #ff4f5f; box-shadow: 0 0 8px #ff4f5f; }
  .rec { color: var(--coral); } .rec.live { animation: blink 0.8s steps(2) infinite; }
  @keyframes blink { 50% { opacity: .2; } }
  .ctl :global(.btn) { padding: 3px 7px; font-size: 10px; }
  .ctl { display: flex; gap: 6px; flex-wrap: wrap; }
  .opts { display: flex; gap: 8px; align-items: center; }
  .opts label { display: flex; align-items: center; gap: 6px; flex: 1; }
  .opts input { flex: 1; min-width: 0; }
  .audiowarn { font-size: 10px; color: var(--beak); border: 1px solid var(--beak); padding: 3px 6px; }
  @media (max-width: 1500px) { .dock { width: 336px; } }
  @media (max-width: 1100px) { .dock { width: 300px; } }
  @media (max-width: 900px) { .dock { width: 100%; border-left: 0; border-top: 2px solid var(--line); flex-direction: row; flex-wrap: wrap; } .bezel { width: 340px; } }
</style>
