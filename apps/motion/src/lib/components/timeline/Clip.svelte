<!--
  One clip on a lane, drawn only over its visible part (`box` from layout.clipBox: never wider than the lane). Layers:
  the name strip; a canvas body with the filmstrip (video, image, generator media), the waveform (audio, music) or the
  solid's colour; keyframe diamonds; on audio tracks the volume envelope and the fade handles; the transition band at
  the head. Presses go to gestures.js (move, trim by the edge zones, blade, envelope, fades, transition length).
-->
<script>
  import {app} from "../../store.svelte.js";
  import {pool} from "../../engine/media.js";
  import {transitionSpec} from "../../engine/transitions.js";
  import {isAnimated} from "../../model/anim.js";
  import {keyTimes} from "../../model/edit.js";
  import {view} from "./view.svelte.js";
  import {clipZone, gainToY, yToGain, envelopePoints} from "./layout.js";
  import {prepare, drawFilmstrip, drawWaveform} from "./draw.js";
  import * as gestures from "./gestures.js";

  let {clip, box, tone, selected, audio, locked, labelHeight} = $props();

  const TRIM_ZONE_PX = 6;  // px at each end of a clip that trims instead of moving: wide enough to hit, narrow enough to leave the body
  const VOLUME_TOP = 2;  // gain at the top of the envelope area: +6 dB above unity, an editor's usual clip-gain headroom (unity sits at mid height)
  const ENVELOPE_MARGIN_PX = 4;  // px kept free above full and below silent, so a key at either end stays grabbable
  const ENVELOPE_STEP_PX = 4;  // px between envelope samples: smooth curves for eased keys, few points
  const TRANSITION_LABEL_PX = 64;  // px a transition band needs before its name shows (a short name plus padding)

  let canvas = $state(), body = $state(), bodyHeight = $state(0);
  let zone = $state("body");

  const media = $derived(clip.kind === "media" ? app.project.media[clip.mediaId] : null);
  const scale = $derived(view.scale);
  const transitionWidth = $derived(clip.transition ? Math.round(clip.transition.duration * scale) : 0);
  const keys = $derived(keyTimes(clip, {skipVolume: audio}).map(t => box.x0 + Math.round(t * scale) - box.left).filter(x => x >= 0 && x < box.width));
  const toY = gain => gainToY(gain, bodyHeight, VOLUME_TOP, ENVELOPE_MARGIN_PX);
  const envelope = $derived(audio && bodyHeight ? envelopePoints(clip.volume, box, scale, toY, ENVELOPE_STEP_PX) : "");
  const volumeKeys = $derived(audio && isAnimated(clip.volume) ? clip.volume.keys.map((key, index) => ({index, x: box.x0 + key.t * scale - box.left, y: toY(key.v)})).filter(key => key.x >= 0 && key.x < box.width) : []);
  const fadeIn = $derived(box.x0 + Math.round((clip.fadeIn ?? 0) * scale) - box.left);
  const fadeOut = $derived(box.x1 - Math.round((clip.fadeOut ?? 0) * scale) - box.left);
  const solidColor = $derived(clip.kind === "solid" && clip.solid ? `rgb(${clip.solid.color.map(c => Math.round(c * 255)).join(" ")})` : null);

  /** Query. The gain under a client y on the envelope. */
  const gainAt = clientY => yToGain(clientY - body.getBoundingClientRect().top, bodyHeight, VOLUME_TOP, ENVELOPE_MARGIN_PX);

  /** Query. The pointer's part of the clip (edge zones trim). */
  function zoneOf(event) {
    const laneX = event.clientX - event.currentTarget.getBoundingClientRect().left + box.left;
    return clipZone(laneX, box.x0, box.x1, TRIM_ZONE_PX);
  }

  $effect(() => {
    if (!canvas || !bodyHeight) return;
    const context = prepare(canvas, box.width, bodyHeight);
    pool.version;  // redraw when thumbnails and peaks arrive
    view.themeVersion;
    if (!media) return;
    if (audio || media.kind === "audio" || media.kind === "music") {  // (motion-ioqa) a video file's linked sound clip on an audio track shows its waveform
      const peaks = pool.peaks(media.id);
      if (peaks) drawWaveform(context, $state.snapshot(clip), peaks, box, bodyHeight, scale, getComputedStyle(canvas).getPropertyValue("--clip-wave"));
    } else drawFilmstrip(context, clip, media, box, bodyHeight, scale, (id, t) => pool.thumbnail(id, t));
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="clip tone-{tone}" class:selected class:locked class:blade={app.tool === "blade"} data-zone={zone} data-clip={clip.id}
  style:left="{box.left}px" style:width="{box.width}px"
  onpointermove={event => zone = zoneOf(event)}
  onpointerdown={event => gestures.pressClip(event, clip.id, zoneOf(event))}>
  <div class="label" style:height="{labelHeight}px">
    {#if clip.effects.length}<iconify-icon icon="mdi:auto-fix" aria-label="Effects"></iconify-icon>{/if}
    <span class="name">{clip.name || "Clip"}</span>
    {#if clip.speed !== 1}<span class="speed">{Math.round(clip.speed * 100)}%</span>{/if}
  </div>
  <div class="body" bind:this={body} bind:clientHeight={bodyHeight} style:background={solidColor}>
    <canvas bind:this={canvas}></canvas>
    {#if audio && bodyHeight}
      <svg class="overlay" width={box.width} height={bodyHeight} aria-hidden="true">
        {#if fadeIn > 0}<polygon class="shade" points="{box.x0 - box.left},0 {fadeIn},0 {box.x0 - box.left},{bodyHeight}" />{/if}
        {#if fadeOut < box.width}<polygon class="shade" points="{fadeOut},0 {box.x1 - box.left},0 {box.x1 - box.left},{bodyHeight}" />{/if}
        <polyline class="envelope" points={envelope} />
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <polyline class="envelope-hit" points={envelope} ondblclick={event => gestures.addVolumeKey(event, clip.id)}><title>Double-click to add a volume key</title></polyline>
      </svg>
      {#each volumeKeys as key (key.index)}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <span class="diamond volume-key" style:left="{key.x}px" style:top="{key.y}px" title="Volume key"
          onpointerdown={event => gestures.pressVolumeKey(event, clip.id, key.index, gainAt)}
          ondblclick={event => { event.stopPropagation(); gestures.deleteVolumeKey(clip.id, key.index); }}></span>
      {/each}
    {/if}
    {#each keys as x}<span class="diamond key" style:left="{x}px"></span>{/each}
  </div>
  {#if audio && !locked}
    {#if fadeIn >= 0 && fadeIn < box.width}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <span class="fade-handle" style:left="{fadeIn}px" style:top="{labelHeight}px" title="Fade in" onpointerdown={event => gestures.pressFade(event, clip.id, "fadeIn")}></span>
    {/if}
    {#if fadeOut > 0 && fadeOut <= box.width}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <span class="fade-handle out" style:left="{fadeOut}px" style:top="{labelHeight}px" title="Fade out" onpointerdown={event => gestures.pressFade(event, clip.id, "fadeOut")}></span>
    {/if}
  {/if}
  {#if clip.transition && transitionWidth > 0}
    <div class="transition" style:left="{box.x0 - box.left}px" style:width="{transitionWidth}px" style:top="{labelHeight}px" title={transitionSpec(clip.transition.type)?.name ?? clip.transition.type}>
      {#if transitionWidth >= TRANSITION_LABEL_PX}<span class="transition-name">{transitionSpec(clip.transition.type)?.name ?? clip.transition.type}</span>{/if}
    </div>
    {#if !locked}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <span class="transition-edge" style:left="{box.x0 - box.left + transitionWidth}px" style:top="{labelHeight}px" title="Transition length" onpointerdown={event => gestures.pressTransitionEdge(event, clip.id)}></span>
    {/if}
  {/if}
</div>

<style>
  .clip {
    --tone: var(--clip-video);
    --clip-ink: #ffffff;  /* names on clip colours: the --clip-* tokens are chosen to read under white */
    --clip-wave: color-mix(in srgb, var(--text) 45%, transparent);  /* the waveform in the text colour (light on dark bodies, dark on light ones), quieter than the envelope line over it */
    --clip-shade: #00000059;  /* the part a fade silences */
    --clip-body: color-mix(in srgb, var(--tone) 42%, var(--canvas));  /* the picture area: the tone, darkened so thumbnails and waves stand out */
    --clip-edge: color-mix(in srgb, var(--tone) 55%, #000000);  /* the seam between clips: one line, darker than both */
    --diamond: calc(var(--toolbar-height) / 4);  /* a keyframe diamond: a quarter square across */
    --fade-handle: calc(var(--toolbar-height) / 5);  /* a fade handle: a fifth of a square */
    --edge-hit: calc(var(--toolbar-height) / 6);  /* the transition edge's grab zone */
    --label-inset: calc(var(--space-small) / 2);
    position: absolute; top: calc(-1 * var(--line-width)); bottom: calc(-1 * var(--line-width));  /* top and bottom borders lie on the row lines */
    box-sizing: border-box; display: flex; flex-direction: column;
    border: var(--line-width) solid var(--clip-edge); background: var(--clip-body); overflow: hidden; z-index: 1;
    color: var(--clip-ink); font-size: var(--font-size-small); cursor: default; touch-action: none;
  }
  .tone-audio { --tone: var(--clip-audio); }
  .tone-title { --tone: var(--clip-title); }
  .tone-generator { --tone: var(--clip-generator); }
  .tone-solid { --tone: var(--clip-solid); }
  .tone-adjustment { --tone: var(--clip-adjustment); }
  .clip.selected { border-color: var(--accent); z-index: 2; }  /* all four edges in the accent, over both neighbours' seams */
  .clip.selected .label { background: color-mix(in srgb, var(--tone) 70%, var(--clip-ink)); }
  .clip[data-zone=head], .clip[data-zone=tail] { cursor: ew-resize; }
  .clip.blade, .clip.blade[data-zone] { cursor: crosshair; }
  .clip.locked { cursor: not-allowed; }
  .clip.blade :is(.envelope-hit, .volume-key, .fade-handle, .transition-edge) { pointer-events: none; }  /* the blade cuts anywhere on the clip */

  .label { flex: none; display: flex; align-items: center; gap: var(--label-inset); padding: var(--zero) var(--label-inset); background: var(--tone); white-space: nowrap; overflow: hidden; }
  .label iconify-icon { flex: none; }
  .name { overflow: hidden; text-overflow: ellipsis; }
  .speed { flex: none; font-family: var(--font-code); opacity: 0.8; }
  .body { position: relative; flex: 1; min-height: var(--zero); }
  .tone-adjustment .body { background: repeating-linear-gradient(-45deg, transparent var(--zero), transparent var(--fade-handle), color-mix(in srgb, var(--tone) 30%, transparent) var(--fade-handle), color-mix(in srgb, var(--tone) 30%, transparent) calc(2 * var(--fade-handle))), var(--clip-body); }
  canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); pointer-events: none; }
  .overlay { position: absolute; left: var(--zero); top: var(--zero); overflow: visible; pointer-events: none; }
  .shade { fill: var(--clip-shade); }
  .envelope { fill: none; stroke: var(--keyframe); stroke-width: var(--line-width); vector-effect: non-scaling-stroke; }
  .envelope-hit { fill: none; stroke: transparent; stroke-width: var(--edge-hit); pointer-events: stroke; }

  .diamond { position: absolute; width: var(--diamond); height: var(--diamond); background: var(--keyframe); border: var(--line-width) solid var(--clip-edge); box-sizing: border-box; transform: translate(-50%, -50%) rotate(45deg); }
  .key { bottom: var(--label-inset); transform: translateX(-50%) rotate(45deg); pointer-events: none; }
  .volume-key { cursor: move; z-index: 1; }
  .volume-key:hover { background: var(--clip-ink); }

  /* a fade handle sits inside the clip beside its fade point (fade-in: right of it, fade-out: left of it), so a handle at
     a clip edge is never cut in half by the clip's edge and stays clear of the neighbour */
  .fade-handle { position: absolute; width: var(--fade-handle); height: var(--fade-handle); background: var(--clip-ink); border: var(--line-width) solid var(--clip-edge); box-sizing: border-box; cursor: ew-resize; z-index: 2; }
  .fade-handle.out { transform: translateX(calc(-100% + var(--line-width))); }
  .fade-handle:hover { background: var(--keyframe); }

  .transition { position: absolute; bottom: var(--zero);  /* below the name strip (top set inline), so the name stays readable */ display: flex; align-items: flex-end; overflow: hidden; z-index: 1;
    background: linear-gradient(to bottom right, var(--clip-shade), color-mix(in srgb, var(--clip-ink) 28%, transparent));  /* dark to light in both modes: the white name reads on it */
    border-right: var(--line-width) solid var(--clip-ink); pointer-events: none; }
  .transition-name { padding: var(--label-inset); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .transition-edge { position: absolute; bottom: var(--zero); width: var(--edge-hit); transform: translateX(-50%); cursor: ew-resize; z-index: 2; }
</style>
