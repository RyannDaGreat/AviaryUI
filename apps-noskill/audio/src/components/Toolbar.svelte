<script>
  import Icon from './Icon.svelte';
  import Meter from './Meter.svelte';
  import { app, fmtTime, parseTime, setSel, touch, hasSel, toast, changeInputDevice, refreshDevices } from '../lib/state.svelte.js';
  import { COMMANDS, runCommand } from '../lib/commands.js';
  import { setOutputDevice } from '../lib/audio.js';

  const clock = $derived(app.recording ? fmtTime(app.playPos) : app.playing ? fmtTime(app.playPos) : fmtTime(app.sel.s));
  const selLen = $derived(app.sel.e - app.sel.s);

  function en(id) { const c = COMMANDS[id]; return !c.enabled || c.enabled(); }

  function setStart(e) {
    const v = parseTime(e.currentTarget.value);
    if (v == null) { toast('Could not read that time. Format: ' + (app.timeFormat === 'time' ? 'hh:mm:ss.mmm' : app.timeFormat), 'warn'); touch(); return; }
    setSel(v, Math.max(v, app.sel.e)); touch();
  }
  function setEnd(e) {
    const v = parseTime(e.currentTarget.value);
    if (v == null) { toast('Could not read that time.', 'warn'); touch(); return; }
    setSel(Math.min(app.sel.s, v), v); touch();
  }
  function setLen(e) {
    const v = parseTime(e.currentTarget.value);
    if (v == null) { toast('Could not read that time.', 'warn'); touch(); return; }
    setSel(app.sel.s, app.sel.s + Math.max(0, v)); touch();
  }
  $effect(() => { refreshDevices(); });

  function rec() { runCommand('tr.record'); }
</script>

<div class="toolbar">
  <div class="group transport" role="group" aria-label="Transport">
    <button class="tb" title="Skip to start (Home)" aria-label="Skip to start" onclick={() => runCommand('edit.cursorstart')}><Icon name="start" /></button>
    <button class={["tb play", (app.playing && !app.paused) && 'on']} title="Play / Stop (Space)" aria-label="Play" onclick={() => runCommand('tr.play')}>
      {#if app.playing}<Icon name="stop" />{:else}<Icon name="play" />{/if}
    </button>
    <button class={["tb", (app.paused || app.recPaused) && 'on']} title="Pause (P)" aria-label="Pause" onclick={() => runCommand('tr.pause')}><Icon name="pause" /></button>
    <button class="tb" title="Skip to end (End)" aria-label="Skip to end" onclick={() => runCommand('edit.cursorend')}><Icon name="end" /></button>
    <button class={["tb", (app.loop) && 'on']} title="Loop (L)" aria-label="Loop" onclick={() => runCommand('tr.looptoggle')}><Icon name="loop" /></button>
    <button class={["tb recbtn", (app.recording) && 'on']} title="Record (R)" aria-label="Record" onclick={rec}><Icon name="rec" size={20} /></button>
  </div>

  <div class="group" role="group" aria-label="Tools">
    <button class={["tb", (app.tool === 'select') && 'on']} title="Selection tool (S / F1)" aria-label="Selection tool" onclick={() => runCommand('tool.select')}><Icon name="select" /></button>
    <button class={["tb", (app.tool === 'envelope') && 'on']} title="Envelope tool (E / F2)" aria-label="Envelope tool" onclick={() => runCommand('tool.envelope')}><Icon name="env" /></button>
    <button class={["tb", (app.tool === 'draw') && 'on']} title="Draw tool (D / F3)" aria-label="Draw tool" onclick={() => runCommand('tool.draw')}><Icon name="draw" /></button>
    <button class={["tb", (app.tool === 'zoom') && 'on']} title="Zoom tool (Z / F4)" aria-label="Zoom tool" onclick={() => runCommand('tool.zoom')}><Icon name="zoomtool" /></button>
    <button class={["tb", (app.tool === 'shift') && 'on']} title="Time-shift tool (T / F5)" aria-label="Time shift tool" onclick={() => runCommand('tool.shift')}><Icon name="shift" /></button>
  </div>

  <div class="group" role="group" aria-label="Edit">
    <button class="tb" disabled={!en('edit.undo')} title="Undo {app.undoLabel} (Ctrl+Z)" aria-label="Undo" onclick={() => runCommand('edit.undo')}><Icon name="undo" /></button>
    <button class="tb" disabled={!en('edit.redo')} title="Redo {app.redoLabel} (Ctrl+Y)" aria-label="Redo" onclick={() => runCommand('edit.redo')}><Icon name="redo" /></button>
    <span class="sepv"></span>
    <button class="tb" disabled={!hasSel()} title="Cut (Ctrl+X)" aria-label="Cut" onclick={() => runCommand('edit.cut')}><Icon name="cut" /></button>
    <button class="tb" disabled={!hasSel()} title="Copy (Ctrl+C)" aria-label="Copy" onclick={() => runCommand('edit.copy')}><Icon name="copy" /></button>
    <button class="tb" disabled={app.clipboardLen === 0} title="Paste (Ctrl+V)" aria-label="Paste" onclick={() => runCommand('edit.paste')}><Icon name="paste" /></button>
    <button class="tb" disabled={!hasSel()} title="Trim to selection (Alt+T)" aria-label="Trim" onclick={() => runCommand('edit.trim')}><Icon name="trim" /></button>
    <button class="tb" disabled={!hasSel()} title="Silence selection (Ctrl+L)" aria-label="Silence" onclick={() => runCommand('edit.silence')}><Icon name="silence" /></button>
  </div>

  <div class="group" role="group" aria-label="Zoom">
    <button class="tb" title="Zoom in (+)" aria-label="Zoom in" onclick={() => runCommand('view.zoomin')}><Icon name="zin" /></button>
    <button class="tb" title="Zoom out (-)" aria-label="Zoom out" onclick={() => runCommand('view.zoomout')}><Icon name="zout" /></button>
    <button class="tb" title="Zoom to fit (0)" aria-label="Zoom to fit" onclick={() => runCommand('view.zoomfit')}><Icon name="fit" /></button>
    <button class="tb" title="Zoom to selection (Ctrl+E)" aria-label="Zoom to selection" onclick={() => runCommand('view.zoomsel')}><Icon name="zsel" /></button>
    <button class="tb txt" title="Zoom to sample level (1)" aria-label="Zoom to samples" onclick={() => runCommand('view.zoomsample')}>1:1</button>
  </div>

  <div class="spacer"></div>

  <div class="meters">
    <Meter kind="play" label="Out" width={210} />
    <Meter kind="rec" label="In" width={210} />
  </div>
</div>

<div class="toolbar row2">
  <div class="clock" title="Playhead / cursor position" aria-label="Position">{clock}</div>
  <div class="sel">
    <label>Start <input type="text" class="tf" value={fmtTime(app.sel.s)} onchange={setStart} aria-label="Selection start" /></label>
    <label>End <input type="text" class="tf" value={fmtTime(app.sel.e)} onchange={setEnd} aria-label="Selection end" /></label>
    <label>Length <input type="text" class="tf" value={fmtTime(selLen)} onchange={setLen} aria-label="Selection length" /></label>
    <select value={app.timeFormat} onchange={(e) => { app.timeFormat = e.currentTarget.value; touch(); }} aria-label="Time format">
      <option value="time">h:m:s.ms</option>
      <option value="samples">samples</option>
      <option value="seconds">seconds</option>
    </select>
  </div>
  <div class="spacer"></div>
  <div class="devices">
    <label title="Recording input device"><Icon name="mic" size={15} />
      <select value={app.deviceId} onchange={(e) => changeInputDevice(e.currentTarget.value)} aria-label="Input device">
        <option value="">Default input</option>
        {#each app.inputDevices as d}
          <option value={d.deviceId}>{d.label}</option>
        {/each}
      </select>
    </label>
    <select value={app.recChannels} onchange={(e) => { app.recChannels = +e.currentTarget.value; }} aria-label="Recording channels" title="Recording channels">
      <option value={1}>Mono</option>
      <option value={2}>Stereo</option>
    </select>
    <button class={["btn small", (app.monitoring) && 'primary']} title="Show the input level without recording (M)" onclick={() => runCommand('tr.monitor')}>Monitor</button>
    {#if app.outputDevices.length > 1 && 'setSinkId' in AudioContext.prototype}
      <label title="Playback output device"><Icon name="speaker" size={15} />
        <select value={app.outputId} onchange={(e) => { app.outputId = e.currentTarget.value; setOutputDevice(app.outputId).catch(() => toast('Could not switch output device.', 'warn')); }} aria-label="Output device">
          <option value="">Default output</option>
          {#each app.outputDevices as d}<option value={d.deviceId}>{d.label}</option>{/each}
        </select>
      </label>
    {/if}
    <label class="chk" title="Snap selections and clips to edges and labels"><input type="checkbox" checked={app.snap} onchange={(e) => { app.snap = e.currentTarget.checked; }} /> Snap</label>
    <label class="chk" title="Scroll the view to follow the playhead"><input type="checkbox" checked={app.follow} onchange={(e) => { app.follow = e.currentTarget.checked; }} /> Follow</label>
  </div>
</div>

<style>
  .toolbar { display: flex; align-items: center; gap: 10px; padding: 6px 10px; background: var(--panel); border-bottom: 1px solid var(--line); flex-wrap: wrap; }
  .toolbar.row2 { padding: 4px 10px; background: var(--bg2); gap: 12px; flex-wrap: nowrap; overflow: hidden; }
  .group { display: flex; align-items: center; gap: 2px; padding: 2px; background: #0b1427; border: 1px solid var(--line); border-radius: 9px; }
  .tb { background: none; border: 1px solid transparent; color: #c4d4ee; width: 32px; height: 30px; border-radius: 7px; display: inline-flex; align-items: center; justify-content: center; padding: 0; }
  .tb:hover:not(:disabled) { background: #1b2f55; border-color: var(--line2); }
  .tb:disabled { opacity: 0.3; cursor: default; }
  .tb.on { background: #1f4d78; color: #fff; border-color: var(--accent); }
  .tb.play.on { background: #1c6b4c; border-color: var(--mint); }
  .tb.recbtn { color: #ff5a73; }
  .tb.recbtn.on { background: #7b1630; border-color: #ff5a73; color: #fff; animation: pulse 1.1s infinite; }
  .tb.txt { font-size: 11px; font-weight: 700; font-family: var(--mono); width: 36px; }
  @keyframes pulse { 50% { box-shadow: 0 0 0 4px rgba(255, 90, 115, 0.25); } }
  .sepv { width: 1px; height: 20px; background: var(--line2); margin: 0 3px; }
  .spacer { flex: 1; }
  .meters { display: flex; flex-direction: column; gap: 2px; }
  .clock { font: 600 22px/1 var(--mono); letter-spacing: 0.02em; color: var(--mint); background: #07101f; border: 1px solid var(--line); border-radius: 8px; padding: 5px 12px; min-width: 150px; text-align: center; text-shadow: 0 0 12px rgba(124, 245, 192, 0.35); }
  .sel { display: flex; align-items: center; gap: 8px; color: var(--muted); white-space: nowrap; }
  .sel label { display: flex; align-items: center; gap: 5px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
  .tf { width: 110px; font-family: var(--mono); font-size: 12px; text-align: right; }
  .devices { display: flex; align-items: center; gap: 8px; }
  .devices select { max-width: 140px; }
  .devices label { display: flex; align-items: center; gap: 4px; color: var(--muted); }
  .chk { display: flex; align-items: center; gap: 4px; color: var(--muted); }
</style>
