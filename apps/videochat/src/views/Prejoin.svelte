<!--
  Prejoin: look at yourself before you enter the room. Left: your picture, with mic, camera and blur switches and a level
  meter. Right: your name, the camera and microphone pickers, what this page can and cannot do, and Join.
-->
<script>
  import Dropdown from '../aviary/svelte/Dropdown.svelte';
  import SplitPane from '../aviary/svelte/SplitPane.svelte';
  import {capabilities, INSECURE_MESSAGE} from '../lib/media.js';
  import {preview, pickCamera, pickMic, setPreviewBlur, togglePreviewCamera, togglePreviewMic} from '../lib/preview.svelte.js';
  import {isNarrow} from '../lib/viewport.svelte.js';
  import {setName, ui} from '../lib/ui.svelte.js';
  import {initials} from '../lib/text.js';
  import {joinFromPrejoin, openLobby, startSolo} from '../lib/flow.svelte.js';

  const SPLIT_RATIO = 0.6;
  const can = capabilities();
  let splits = $state([SPLIT_RATIO]), video = $state(), joining = $state(false);
  const showName = $derived(ui.name.trim() || 'You');
  const picture = $derived(Boolean(preview.stream) && preview.camOn);

  $effect(() => {
    if (!video) return;
    video.srcObject = preview.stream;
    if (preview.stream) video.play().catch(error => { if (error.name !== 'AbortError') throw error; });  // AbortError: the picture was replaced while starting
  });

  /** Command. Joins the room with what is set here. */
  async function join(event) {
    event.preventDefault();
    joining = true;
    try { await joinFromPrejoin(); } finally { joining = false; }
  }
</script>

<div class="stage">
  <SplitPane orientation={isNarrow() ? 'vertical' : 'horizontal'} bind:splits snapFrom="end">
    {#snippet children(index)}
      {#if index === 0}
        <section class="preview-pane" aria-label="Your preview">
          <div class="preview">
            <!-- svelte-ignore a11y_media_has_caption (your own picture: no captions) -->
            <video bind:this={video} class:hidden={!picture} muted playsinline autoplay></video>
            {#if !picture}
              <div class="avatar"><span>{initials(showName)}</span></div>
            {/if}
          </div>
          <div class="theme-toolbar">
            <button class="theme-control icon-button sq-1" class:off={!preview.micOn} type="button" aria-pressed={preview.micOn} aria-label="Microphone" title="Mute"
              onclick={togglePreviewMic}><iconify-icon icon={preview.micOn ? 'mdi:microphone' : 'mdi:microphone-off'}></iconify-icon></button>
            <button class="theme-control icon-button sq-1" class:off={!preview.camOn} type="button" aria-pressed={preview.camOn} aria-label="Camera" title="Camera"
              onclick={togglePreviewCamera}><iconify-icon icon={preview.camOn ? 'mdi:video' : 'mdi:video-off'}></iconify-icon></button>
            <button class="theme-control icon-button sq-1" class:active={preview.blur} type="button" aria-pressed={preview.blur} aria-label="Blur background" title="Blur"
              onclick={() => setPreviewBlur(!preview.blur)}><iconify-icon icon="mdi:blur"></iconify-icon></button>
            <div class="level" role="meter" aria-label="Microphone level" aria-valuemin="0" aria-valuemax="1" aria-valuenow={preview.level} style:--level={preview.level}>
              <span class="bar-text">Mic level</span>
            </div>
          </div>
        </section>
      {:else}
        <form class="form-pane" onsubmit={join} aria-label="Join settings">
          <div class="theme-toolbar">
            <span class="bar-label joined-control sq-3">Room</span>
            <span class="bar-text room">{ui.room}</span>
          </div>
          <div class="theme-toolbar">
            <label class="bar-label joined-control sq-3" for="your-name">Name</label>
            <div class="bar-field"><input id="your-name" value={ui.name} oninput={event => setName(event.currentTarget.value)} placeholder="Your name" autocomplete="off" /></div>
          </div>
          <div class="theme-toolbar">
            <span class="bar-label joined-control sq-3">Camera</span>
            <div class="bar-slot grow">
              <Dropdown items={preview.cameras} value={preview.cameraId} onchange={pickCamera} placeholder={can.camera ? 'No camera found' : 'Not available here'} ariaLabel="Camera" />
            </div>
          </div>
          <div class="theme-toolbar">
            <span class="bar-label joined-control sq-3">Microphone</span>
            <div class="bar-slot grow">
              <Dropdown items={preview.microphones} value={preview.micId} onchange={pickMic} placeholder={can.camera ? 'No microphone found' : 'Not available here'} ariaLabel="Microphone" />
            </div>
          </div>
          <div class="notes">
            {#if !can.calls}<p class="note warn"><iconify-icon icon="mdi:lock-open-alert-outline"></iconify-icon><span>{INSECURE_MESSAGE}</span></p>
              <button class="theme-control sq-4 solo" type="button" onclick={startSolo}>Solo preview</button>{/if}
            {#if preview.cameraError}<p class="note warn"><iconify-icon icon="mdi:video-off"></iconify-icon><span>{preview.cameraError}</span></p>{/if}
            {#if preview.micError}<p class="note warn"><iconify-icon icon="mdi:microphone-off"></iconify-icon><span>{preview.micError}</span></p>{/if}
            {#if preview.blurError}<p class="note warn"><iconify-icon icon="mdi:blur-off"></iconify-icon><span>{preview.blurError}</span></p>{/if}
            {#if ui.entry === 'tabs'}<p class="note"><iconify-icon icon="mdi:tab-plus"></iconify-icon><span>After you join, the Guide opens a second tab in this room.</span></p>{/if}
            {#if ui.entry === 'room'}<p class="note"><iconify-icon icon="mdi:account-group-outline"></iconify-icon><span>Anyone who opens this demo room can see you. Leave the camera off if you prefer.</span></p>{/if}
            <p class="note"><iconify-icon icon="mdi:shield-lock-outline"></iconify-icon><span>Video and sound go straight between browsers. Chat and recordings stay on your computer.</span></p>
          </div>
          <div class="theme-toolbar">
            <button class="theme-control sq-2" type="button" onclick={openLobby}>Back</button>
            <span class="bar-fill"></span>
            <button class="theme-control bar-primary sq-3" type="submit" disabled={joining || !can.calls} title={can.calls ? '' : 'Needs https'}>Join</button>
          </div>
        </form>
      {/if}
    {/snippet}
  </SplitPane>
</div>

<style>
  .preview-pane, .form-pane { display: flex; flex-direction: column; height: var(--full); background: var(--panel); }
  .preview { position: relative; flex: 1; min-height: var(--zero); background: var(--canvas); overflow: hidden; box-shadow: inset var(--zero) var(--line-width) var(--line); }
  .preview video { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); object-fit: cover; transform: scaleX(-1); }
  .preview video.hidden { visibility: hidden; }
  .avatar { position: absolute; inset: var(--zero); display: grid; place-items: center; container-type: size; background: var(--raised); }
  .avatar span { display: grid; place-items: center; width: var(--avatar-circle); aspect-ratio: 1; border-radius: var(--full); background: color-mix(in srgb, var(--accent) var(--avatar-tint), var(--panel)); color: var(--accent); font-family: var(--font-label); font-size: var(--avatar-text); text-transform: uppercase; }
  .level { position: relative; flex: 1; min-width: var(--zero); display: flex; align-items: center; }
  .level::before { content: ""; position: absolute; inset: var(--line-width) auto var(--line-width) var(--zero); width: calc(var(--level) * var(--full)); background: color-mix(in srgb, var(--accent) var(--level-tint), var(--panel)); }
  .level .bar-text { position: relative; }
  .off { color: var(--color-error); }
  .room { flex: 1; color: var(--text); }
  .grow { flex: 1; min-width: var(--zero); }
  .notes { flex: 1; min-height: var(--zero); overflow-y: auto; padding: var(--space-medium) var(--space-large); display: flex; flex-direction: column; gap: var(--space-medium); }
  .note { display: flex; gap: var(--space-small); margin: var(--zero); color: var(--muted); font-size: var(--font-size-small); }
  .note iconify-icon { flex: none; }
  .note.warn { color: var(--text); }
  .solo { align-self: flex-start; height: var(--toolbar-height); border: var(--line-width) solid var(--strong-line); }
  .note.warn iconify-icon { color: var(--color-error); }
</style>
