<!--
  Tile: one camera or screen on the stage. A video, an avatar when there is no picture, the name and mic state along the
  bottom, a raised hand, floating reactions, and an outline in the accent while the person speaks.
  The whole tile is a button: it focuses the tile (large, others in a strip) or goes back to the plain grid.
-->
<script>
  import {initials} from '../lib/text.js';
  import {tilePlaying} from '../lib/call.svelte.js';
  import {report} from '../lib/ui.svelte.js';

  let {tile, rect, focused, muted, reactions, onaspect, onfocus} = $props();
  let video = $state();
  const picture = $derived(Boolean(tile.stream) && tile.cam && (tile.stream.getVideoTracks().length > 0));
  const fit = $derived(tile.kind === 'screen' ? 'contain' : 'cover');  // a screen is never cropped

  $effect(() => {
    if (!video) return;
    video.muted = muted;
    const stream = tile.stream ?? null;
    if (video.srcObject !== stream) video.srcObject = stream;  // assigning the same stream again restarts the video: a blink and a gap in the sound on every speaker or mic change
    if (stream && video.paused) video.play().catch(error => { if (error.name !== 'AbortError') report(`Playback: ${error.message}`); });  // AbortError: replaced while starting, expected
  });

  /** Command. The video knows its size: tell the layout its aspect ratio, and the call that a picture plays. */
  function sized() {
    if (!video.videoWidth) return;
    onaspect(tile.id, video.videoWidth / video.videoHeight);
    tilePlaying(tile.id);
  }
</script>

<div class="tile" class:speaking={tile.speaking} class:focused data-name={tile.name} data-picture={picture ? 'on' : 'off'} data-fit={fit}
  data-mirrored={tile.self && tile.kind === 'camera'} style="left:{rect.x}px;top:{rect.y}px;width:{rect.width}px;height:{rect.height}px">
  <!-- svelte-ignore a11y_media_has_caption (a live call has no captions to attach) -->
  <video bind:this={video} class:mirrored={tile.self && tile.kind === 'camera'} class:hidden={!picture} class:contain={fit === 'contain'} autoplay playsinline
    onloadedmetadata={sized} onresize={sized} onplaying={sized}></video>
  {#if !picture}
    <div class="avatar" aria-hidden="true"><span>{tile.kind === 'screen' ? '' : initials(tile.name)}</span></div>
  {/if}
  <div class="label">
    {#if tile.kind === 'screen'}<iconify-icon icon="mdi:monitor-share"></iconify-icon>{:else if !tile.mic}<iconify-icon class="off" icon="mdi:microphone-off"></iconify-icon>{/if}
    <span class="name">{tile.self ? `${tile.name} (you)` : tile.name}{tile.kind === 'screen' ? ' · screen' : ''}</span>
  </div>
  {#if tile.hand}<iconify-icon class="hand" icon="mdi:hand-back-right" aria-label="Hand raised"></iconify-icon>{/if}
  {#each reactions as reaction (reaction.key)}
    <iconify-icon class="burst" icon={reaction.icon}></iconify-icon>
  {/each}
  <button class="hit" type="button" aria-pressed={focused} aria-label={focused ? `Show everyone` : `Focus ${tile.name}`} title={focused ? 'Show all' : 'Focus'} onclick={onfocus}></button>
</div>

<style>
  .tile {
    position: absolute; overflow: hidden; container-type: size;
    background: var(--panel); border: var(--line-width) solid var(--line);
    transition: left var(--tile-move), top var(--tile-move), width var(--tile-move), height var(--tile-move);
  }
  .tile.speaking { border-color: var(--accent); box-shadow: inset var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); }  /* the same one line, doubled inward: readable on a bright picture */
  video { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); object-fit: cover; background: var(--canvas); }
  video.contain { object-fit: contain; }
  video.mirrored { transform: scaleX(-1); }  /* what people expect of their own image */
  video.hidden { visibility: hidden; }
  .avatar { position: absolute; inset: var(--zero); display: grid; place-items: center; background: var(--raised); }
  .avatar span {
    display: grid; place-items: center; width: var(--avatar-circle); aspect-ratio: 1; border-radius: var(--full);
    background: color-mix(in srgb, var(--accent) var(--avatar-tint), var(--panel)); color: var(--accent);
    font-family: var(--font-label); font-size: var(--avatar-text); text-transform: uppercase;
  }
  .avatar span:empty { display: none; }
  .label {
    position: absolute; left: var(--zero); right: var(--zero); bottom: var(--zero); height: var(--tile-label-height);
    display: flex; align-items: center; gap: var(--space-small); padding: var(--zero) var(--text-inset);
    background: var(--tile-scrim); color: var(--tile-ink); font-size: var(--font-size-small); pointer-events: none;
  }
  .label .off { color: var(--color-error); }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hand { position: absolute; top: var(--space-small); right: var(--space-small); width: var(--icon-size); height: var(--icon-size); color: var(--accent); pointer-events: none; }
  .burst { position: absolute; left: 50%; bottom: var(--tile-label-height); width: var(--burst-size); height: var(--burst-size); margin-left: calc(var(--burst-size) / -2); color: var(--accent); pointer-events: none; animation: rise var(--reaction-time) ease-out forwards; }
  .burst { transform-origin: center; }
  .hit { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); padding: var(--zero); border: var(--zero); background: transparent; cursor: pointer; }
  .hit:hover { background: color-mix(in srgb, var(--text) var(--hover-wash), transparent); }
  @keyframes rise {
    from { opacity: 1; transform: translateY(var(--zero)) scale(1); }
    to { opacity: 0; transform: translateY(var(--burst-rise)) scale(var(--burst-grow)); }
  }
</style>
