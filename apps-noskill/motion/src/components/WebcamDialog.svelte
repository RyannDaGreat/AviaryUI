<script>
  import { onDestroy } from 'svelte';
  import { S, env, toast, addMediaEntry, addClipFromMedia } from '../lib/store.svelte.js';
  import { importBlob } from '../lib/media.js';
  import { fmtDur } from '../lib/util.js';
  import Icon from './Icon.svelte';

  let mode = $state('camera'); // camera | mic
  let stream = $state(null);
  let video = $state();
  let rec = null;
  let recording = $state(false);
  let secs = $state(0);
  let timer;
  let err = $state('');
  let devices = $state([]);
  let busy = $state(false);
  let chunks = [];

  const supported = env.camera;
  const why = !window.isSecureContext
    ? `Camera and microphone access needs a secure origin. This page was opened over plain http (${location.host}), which browsers treat as insecure. Open it via https:// or http://localhost (for example run the app on localhost, or put it behind an https proxy), then try again. Importing existing files still works over http.`
    : 'This browser does not expose getUserMedia, so recording is not available.';

  async function start() {
    err = '';
    stop();
    try {
      const constraints = mode === 'camera' ? { video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, audio: true } : { audio: true };
      stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (video && mode === 'camera') { video.srcObject = stream; video.play().catch(() => {}); }
    } catch (e) {
      err = e.name === 'NotAllowedError' ? 'Permission denied — allow camera/microphone access in the browser address bar and try again.'
        : e.name === 'NotFoundError' ? 'No camera or microphone was found on this device.'
        : 'Could not open the device: ' + (e.message || e.name);
    }
  }
  function stop() {
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
  }
  $effect(() => { if (video && stream && mode === 'camera') { video.srcObject = stream; video.play().catch(() => {}); } });

  function pickMime() {
    const c = mode === 'camera' ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'] : ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg', 'audio/mp4'];
    return c.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  }
  function startRec() {
    if (!stream) return;
    const mime = pickMime();
    chunks = [];
    rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    rec.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
    rec.onstop = finish;
    rec.start(250);
    recording = true;
    secs = 0;
    timer = setInterval(() => (secs += 0.1), 100);
  }
  function stopRec() {
    clearInterval(timer);
    recording = false;
    if (rec && rec.state !== 'inactive') rec.stop();
  }
  async function finish() {
    busy = true;
    try {
      const type = (rec.mimeType || (mode === 'camera' ? 'video/webm' : 'audio/webm')).split(';')[0];
      const blob = new Blob(chunks, { type });
      const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '.');
      const name = (mode === 'camera' ? 'Webcam ' : 'Voice ') + stamp + (type.includes('mp4') ? '.mp4' : '.webm');
      const entry = await importBlob(blob, name, mode === 'camera' ? 'video' : 'audio');
      if (mode === 'camera' && (!entry.dur || !isFinite(entry.dur) || entry.dur < 0.1)) entry.dur = secs;
      addMediaEntry(entry);
      addClipFromMedia(entry.id);
      toast(`Recorded ${fmtDur(entry.dur)} and added to the timeline`, 'ok');
      S.dialog = null;
    } catch (e) {
      err = 'Could not import the recording: ' + (e.message || e);
    }
    busy = false;
  }
  onDestroy(() => { clearInterval(timer); stop(); });
</script>

<div class="dlg">
  <div class="hd"><b><Icon name="webcam" size={15} /> Record from webcam / microphone</b><button class="icon ghost" aria-label="Close" onclick={() => (S.dialog = null)}><Icon name="close" /></button></div>
  {#if !supported}
    <div class="warn">
      <Icon name="lock" size={22} />
      <p><b>Recording is unavailable here.</b></p>
      <p>{why}</p>
    </div>
  {:else}
    <div class="seg">
      <button onclick={() => { mode = 'camera'; stop(); }} class={[{ on: mode === 'camera' }]}>Camera + mic</button>
      <button onclick={() => { mode = 'mic'; stop(); }} class={[{ on: mode === 'mic' }]}>Microphone only</button>
    </div>
    <div class="pv">
      {#if mode === 'camera'}
        <!-- svelte-ignore a11y_media_has_caption -->
        <video bind:this={video} muted playsinline class="cam"></video>
      {:else}
        <div class="micbox"><Icon name="mic" size={40} /></div>
      {/if}
      {#if !stream}<div class="ovl"><button class="primary" onclick={start}>Enable {mode === 'camera' ? 'camera' : 'microphone'}</button></div>{/if}
      {#if recording}<div class="rec">● REC {fmtDur(secs)}</div>{/if}
    </div>
    {#if err}<div class="err" role="alert">{err}</div>{/if}
    <div class="ft">
      {#if !recording}
        <button class="accent2" disabled={!stream || busy} onclick={startRec}>● Record</button>
      {:else}
        <button class="danger" onclick={stopRec}>■ Stop &amp; add to timeline</button>
      {/if}
      <span class="dim">Recording is saved as WebM and placed at the playhead.</span>
    </div>
  {/if}
</div>

<style>
  .dlg { width: 560px; max-width: 92vw; background: var(--bg2); border: 1px solid var(--line2); border-radius: 10px; box-shadow: 0 20px 60px #000c; overflow: hidden; }
  .hd { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-bottom: 1px solid var(--line); }
  .hd b { display: flex; gap: 7px; align-items: center; }
  .warn { padding: 24px 28px; display: flex; flex-direction: column; gap: 4px; align-items: center; text-align: center; color: var(--warn); }
  .warn p { margin: 4px 0; color: var(--text); line-height: 1.5; }
  .seg { display: flex; gap: 6px; padding: 10px 14px 0; }
  .seg button.on { background: #17435c; border-color: var(--accent); }
  .pv { position: relative; margin: 10px 14px; aspect-ratio: 16/9; background: #000; border-radius: 8px; overflow: hidden; display: flex; align-items: center; justify-content: center; border: 1px solid var(--line2); }
  .cam { width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }
  .micbox { color: var(--accent); }
  .ovl { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: #000a; }
  .rec { position: absolute; top: 10px; left: 10px; background: #000a; padding: 2px 8px; border-radius: 4px; color: var(--danger); font-weight: 700; }
  .err { margin: 0 14px; padding: 8px 10px; background: #3a1620; border: 1px solid var(--danger); border-radius: 6px; color: #ffc0c9; line-height: 1.45; }
  .ft { display: flex; align-items: center; gap: 12px; padding: 10px 14px 14px; }
</style>
