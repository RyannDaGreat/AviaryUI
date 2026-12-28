<script>
  import Icon from './Icon.svelte';
  import { app, togglePause, stepOnce, clearAll, snapshotPNG, toggleRecord, commitParams } from './app.svelte.js';
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
</script>

<div class="dock glass" role="toolbar" aria-label="Playback">
  <button class="iconbtn" onclick={togglePause} title={app.paused ? 'Resume (Space)' : 'Pause (Space)'} aria-label={app.paused ? 'Resume' : 'Pause'} data-testid="btn-pause">
    <Icon name={app.paused ? 'play' : 'pause'} />
  </button>
  <button class="iconbtn" onclick={stepOnce} title="Step one frame (.)" aria-label="Step frame" data-testid="btn-step"><Icon name="step" /></button>
  <label class="speed" title="Simulation speed">
    <span>Speed</span>
    <input type="range" min="0.1" max="3" step="0.05" bind:value={app.params.sim.speed} onchange={() => commitParams('Change speed')} aria-label="Simulation speed"
      style="--pct:{((app.params.sim.speed - 0.1) / 2.9) * 100}%" />
  </label>
  <div class="sep"></div>
  <button class="iconbtn" onclick={() => clearAll(false)} title="Clear fluid (C)" aria-label="Clear fluid" data-testid="btn-clear"><Icon name="trash" /></button>
  <button class="iconbtn" onclick={snapshotPNG} title="Save snapshot PNG (P)" aria-label="Snapshot" data-testid="btn-snapshot"><Icon name="camera" /></button>
  <button class={['iconbtn', 'rec', { live: app.recording }]} onclick={toggleRecord} title={app.recording ? 'Stop recording (Shift+R)' : 'Record WebM video (Shift+R)'} aria-label={app.recording ? 'Stop recording' : 'Record video'} data-testid="btn-record">
    <Icon name={app.recording ? 'stop' : 'record'} />
  </button>
  {#if app.recording}<span class="timer" aria-live="polite">{mmss(app.recSecs)}</span>{/if}
</div>

<style>
  .dock { position: absolute; bottom: 14px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 4px; padding: 6px 10px; z-index: 20; }
  .sep { width: 1px; height: 22px; background: var(--line); margin: 0 4px; }
  .speed { display: flex; align-items: center; gap: 8px; font-size: 11.5px; color: var(--dim); margin: 0 4px; }
  .speed input { width: 90px; }
  .rec { color: #ff6b78; }
  .rec.live { background: rgba(255, 70, 90, 0.2); animation: pulse 1.2s infinite; }
  .timer { font: 600 12px ui-monospace, Menlo, monospace; color: #ff8a95; margin-left: 4px; min-width: 34px; }
  @keyframes pulse { 50% { box-shadow: 0 0 0 5px rgba(255, 70, 90, 0.12); } }
  @media (max-width: 640px) { .speed span { display: none; } .speed input { width: 60px; } .dock { bottom: 10px; } }
</style>
