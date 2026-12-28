<!-- Webcam recorder: a live preview, Record / Stop with a timer, then "Add to project" imports the recording and places it
     at the playhead. The camera only starts on the Camera button (browsers allow it only on a user action, over https or
     localhost); a clear message replaces the preview when it is unavailable or refused. -->
<script>
  import Modal from "../../aviary/svelte/Modal.svelte";
  import {app, setStatus} from "../store.svelte.js";
  import {importFiles} from "../io/commands.js";
  import {addFromPayload} from "../actions.js";
  import {REALTIME_FORMAT, clock} from "../engine/export.js";

  const CAMERA = {width: {ideal: 1280}, height: {ideal: 720}, frameRate: {ideal: 30}};  // ideals, not limits: the browser picks the closest mode
  const TIMER_TICK = 200;  // ms: the timer shows seconds, so five updates a second keep it on time

  let modal = $state(), preview = $state();
  let stream = $state(null), recorder = $state(null), recording = $state(null);  // recording: {blob, url, seconds}
  let started = $state(0), now = $state(0), problem = $state(""), note = $state("");

  /**
   * Pure function. The message for a getUserMedia failure.
   *
   * @param {Error} error
   * @returns {string}
   *
   * @example cameraProblem({name: "NotAllowedError"}) // "Camera permission was denied. Allow it in the address bar and try again."
   */
  function cameraProblem(error) {
    if (error.name === "NotAllowedError") return "Camera permission was denied. Allow it in the address bar and try again.";
    if (error.name === "NotFoundError") return "No camera found. Connect one and press Camera again.";
    if (error.name === "NotReadableError") return "The camera is in use by another app.";
    return `Camera error: ${error.message}`;
  }

  /** Command. Opens the dialog (the camera waits for the Camera button). */
  export function open() {
    problem = window.isSecureContext && navigator.mediaDevices?.getUserMedia ? "" : "The camera needs a secure page (https or localhost). This page is served over plain http.";
    modal.open();
  }

  /** Command. Starts the camera and microphone (the microphone is optional: a machine without one records silent video). */
  async function startCamera() {
    problem = ""; note = "";
    try {
      stream = await navigator.mediaDevices.getUserMedia({video: CAMERA, audio: true}).catch(async error => {
        if (error.name !== "NotFoundError") throw error;
        const silent = await navigator.mediaDevices.getUserMedia({video: CAMERA});  // throws NotFoundError again when the camera is the missing device
        note = "No microphone: recording without sound";
        return silent;
      });
    } catch (error) {
      problem = cameraProblem(error);
      return;
    }
    discardRecording();
    preview.srcObject = stream;
  }

  /** Command. Stops the camera. */
  function stopCamera() {
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    if (preview) preview.srcObject = null;
  }

  /** Command. Starts recording the live stream. */
  function record() {
    const mimeType = REALTIME_FORMAT.recorderTypes.find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) { problem = "This browser cannot record video."; return; }
    const chunks = [];
    const active = new MediaRecorder(stream, {mimeType});
    active.ondataavailable = event => chunks.push(event.data);
    active.onstop = () => {
      const blob = new Blob(chunks, {type: mimeType.split(";")[0]});
      recording = {blob, url: URL.createObjectURL(blob), seconds: (performance.now() - started) / 1000};
      stopCamera();
      preview.src = recording.url;
    };
    active.onerror = event => { problem = `Recording failed: ${event.error?.message ?? "unknown error"}`; };
    discardRecording();
    started = now = performance.now();
    active.start();
    recorder = active;
  }

  /** Command. Stops recording; the take replays in the preview. */
  function stopRecording() {
    recorder?.stop();
    recorder = null;
  }

  /** Command. Forgets the last take. */
  function discardRecording() {
    if (!recording) return;
    URL.revokeObjectURL(recording.url);
    recording = null;
    if (preview) preview.removeAttribute("src");
  }

  /** Command. Imports the take and places it on the timeline at the playhead. */
  async function addToProject() {
    const stamp = new Date().toLocaleString().replace(/[/:]/g, "-");
    const file = new File([recording.blob], `Webcam ${stamp}.webm`, {type: recording.blob.type});
    const [media] = await importFiles([file]);
    addFromPayload({kind: "media", mediaId: media.id}, null, app.time);
    setStatus(`Added ${media.name}`);
    modal.close();
  }

  /** Command. Everything off when the dialog closes. */
  function closed() {
    stopRecording();
    stopCamera();
    discardRecording();
    problem = ""; note = "";
  }

  $effect(() => {  // the recording timer
    if (!recorder) return;
    const timer = setInterval(() => { now = performance.now(); }, TIMER_TICK);
    return () => clearInterval(timer);
  });
  const timer = $derived(recorder ? clock((now - started) / 1000) : recording ? clock(recording.seconds) : "0:00");
  const hint = $derived(problem || (recording ? "" : stream ? "" : "Press Camera to start"));
</script>

<Modal bind:this={modal} title="Record webcam" class="fit" onclose={closed}>
  <div class="recorder">
    <div class="screen">
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={preview} autoplay muted playsinline loop={Boolean(recording)} class:mirrored={stream && !recording}></video>
      {#if hint}<p class="hint" class:problem={Boolean(problem)}>{hint}</p>{/if}
      {#if recorder}<span class="live"><iconify-icon icon="mdi:record"></iconify-icon>REC</span>{/if}
    </div>
    <div class="theme-toolbar framed" aria-label="Recorder">
      <button class="theme-control sq-4" type="button" disabled={Boolean(recorder) || !navigator.mediaDevices?.getUserMedia || !window.isSecureContext} aria-pressed={Boolean(stream)} onclick={() => stream ? stopCamera() : startCamera()}>
        <iconify-icon icon={stream ? "mdi:webcam-off" : "mdi:webcam"}></iconify-icon>{stream ? "Camera off" : "Camera"}
      </button>
      <button class="theme-control sq-4 rec" type="button" disabled={!stream} onclick={() => recorder ? stopRecording() : record()}>
        <iconify-icon icon={recorder ? "mdi:stop" : "mdi:record"}></iconify-icon>{recorder ? "Stop" : "Record"}
      </button>
      <span class="bar-readout joined-control sq-4" aria-label="Recording time">{timer}</span>
    </div>
    <p class="note">{note}</p>
  </div>
  {#snippet actions()}<!-- sq-3, not use:squares: squares measures on mount, while the closed dialog is display:none (0 px), so it fell back to 2 squares and the label wrapped -->
  <button class="theme-control primary sq-3" type="button" disabled={!recording} onclick={addToProject}>Add to project</button>{/snippet}
</Modal>

<style>
  .recorder { --recorder-width: calc(12 * var(--toolbar-step) + var(--line-width)); display: flex; flex-direction: column; width: var(--recorder-width); }
  .screen { position: relative; aspect-ratio: 16 / 9; background: var(--canvas); border: var(--line-width) solid var(--line); display: grid; place-items: center; overflow: hidden; }
  .screen + .theme-toolbar { margin-top: calc(-1 * var(--line-width)); }  /* the bar shares the screen's bottom line */
  video { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); object-fit: contain; }
  video.mirrored { transform: scaleX(-1); }  /* a live camera reads like a mirror; the take plays unmirrored, as it is saved */
  .hint { position: relative; margin: var(--zero); padding: var(--space-large); color: var(--muted); text-align: center; }
  .hint.problem { color: var(--text); }
  .live { position: absolute; top: var(--space-medium); left: var(--space-medium); display: flex; align-items: center; gap: var(--space-small); color: var(--playhead); font-family: var(--font-code); font-size: var(--font-size-small); }
  .rec iconify-icon { color: var(--playhead); }
  :global(:root body) .recorder .theme-toolbar > .bar-readout { color: var(--text); }
  .note { margin: var(--zero); min-height: var(--row-height); padding-top: var(--space-small); color: var(--muted); font-size: var(--font-size-small); }  /* reserved: the dialog does not grow when a note appears */
</style>
