<!--
  ColorPage (bottom pane of the Grade page), Resolve-style: a bar (clip count, bypass, reset all), the clip strip (every
  video-track clip in time order; click selects it and moves the playhead into it), then the grade of the selected clip:
  the Lift, Gamma, Gain and Offset wheels, the primaries (exposure, contrast, pivot, saturation, temperature, tint, hue)
  and the curves. Wheels and primaries edit the clip's first `grade` effect, the curves its first `curves` effect; the
  first edit creates the effect in the same undo step.
-->
<script>
  import {onMount} from "svelte";
  import {app, commit, selectedClip} from "../store.svelte.js";
  import {registerGroup} from "../commands.svelte.js";
  import {seek} from "../player.svelte.js";
  import {pool} from "../engine/media.js";
  import {effectSpec} from "../engine/effects.js";
  import {drawTitle} from "../engine/titles.js";
  import {clipEnd, sourceTime, timecode} from "../model/project.js";
  import ColorWheel from "./inspector/ColorWheel.svelte";
  import CurvesEditor from "./inspector/CurvesEditor.svelte";
  import ParamRow from "./inspector/ParamRow.svelte";
  import {specDesc} from "./inspector/rows.js";
  import {firstEffect, setValues} from "./inspector/edit.js";
  import {cssRgb} from "./inspector/color.js";
  import "./inspector/grid.css";

  const WHEELS = [
    {key: "lift", label: "Lift", masterKey: "liftY"}, {key: "gamma", label: "Gamma", masterKey: "gammaY"},
    {key: "gain", label: "Gain", masterKey: "gainY"}, {key: "offset", label: "Offset", masterKey: null},
  ];
  const PRIMARY_KEYS = ["exposure", "contrast", "pivot", "saturation", "temperature", "tint", "hue"];
  const GRADE = effectSpec("grade"), CURVES = effectSpec("curves");
  const PRIMARIES = GRADE.params.filter(spec => PRIMARY_KEYS.includes(spec.key));
  const THUMB = {width: 192, height: 108};  // thumbnail canvas pixels: twice the tile's CSS size, sharp on dense screens

  const project = $derived(app.project);
  const videoTracks = $derived(new Set(project.tracks.filter(track => track.kind === "video").map(track => track.id)));
  const order = $derived(new Map(project.tracks.map((track, index) => [track.id, index])));
  const strip = $derived(Object.values(project.clips).filter(clip => videoTracks.has(clip.trackId))
    .sort((a, b) => a.start - b.start || order.get(a.trackId) - order.get(b.trackId)));
  const selected = $derived(selectedClip());
  const clip = $derived(selected && videoTracks.has(selected.trackId) ? selected : null);
  const grade = $derived(firstEffect(clip, "grade"));
  const curves = $derived(firstEffect(clip, "curves"));
  const bypassed = $derived(Boolean((grade || curves) && ![grade, curves].some(effect => effect?.enabled)));

  /** Command. Selects a strip clip; the playhead moves to its start unless it is already inside it. */
  function pick(target) {
    app.selection = [target.id];
    if (app.time < target.start || app.time >= clipEnd(target)) seek(target.start);
  }

  /** Command. Turns the clip's grade and curves effects off, or back on (one undo step). */
  function toggleBypass() {
    const enabled = bypassed;
    commit(enabled ? "Enable grade" : "Bypass grade", draft => {
      for (const effect of draft.clips[clip.id].effects) if (effect.type === "grade" || effect.type === "curves") effect.enabled = enabled;
    });
  }

  /** Command. Every grade parameter and every curve back to its default (one undo step). */
  function resetAll() {
    const target = (spec, effectType) => ({clipId: clip.id, effectType, key: spec.key});
    setValues([...GRADE.params.map(spec => [target(spec, "grade"), spec.default]), ...CURVES.params.map(spec => [target(spec, "curves"), spec.default])], "Reset grade");
  }

  /** Command. The primaries back to their defaults (one undo step). */
  function resetPrimaries() {
    setValues(PRIMARIES.map(spec => [{clipId: clip.id, effectType: "grade", key: spec.key}, spec.default]), "Reset primaries");
  }

  onMount(() => registerGroup("Grade", [
    {id: "grade-bypass", label: "Bypass grade", icon: "mdi:eye-off-outline", enabled: () => Boolean(grade || curves), state: () => bypassed, run: toggleBypass},
    {id: "grade-reset-all", label: "Reset all", icon: "mdi:restore", enabled: () => Boolean(grade || curves), run: resetAll},
    {id: "grade-reset-primaries", label: "Reset primaries", icon: "mdi:restore", enabled: () => Boolean(grade), run: resetPrimaries},
  ]));

  /**
   * Svelte action. Command (paints a canvas). A strip tile's picture: the media frame at the clip's middle, the title at
   * its middle, the solid's colour, or nothing (adjustment clips show their icon). Repaints when thumbnails arrive.
   */
  function thumbnail(canvas, tile) {
    const ctx = canvas.getContext("2d");
    let current = tile;
    const paint = () => {
      const {clip: item} = current;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const middle = item.start + item.duration / 2;
      if (item.kind === "solid") { ctx.fillStyle = cssRgb(item.solid.color); ctx.fillRect(0, 0, canvas.width, canvas.height); }
      else if (item.kind === "title") {
        drawTitle(ctx, item.title, item.duration / 2, item.duration, canvas.width, canvas.height);
        ctx.globalCompositeOperation = "destination-over";  // under the title: the project background it plays on
        ctx.fillStyle = cssRgb(app.project.background);
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = "source-over";
      }
      else if (item.kind === "media") {
        const image = pool.thumbnail(item.mediaId, sourceTime(item, middle));
        if (image) ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      }
    };
    const stop = $effect.root(() => { $effect(() => { void pool.version; void current.clip; paint(); }); });
    return {update(next) { current = next; paint(); }, destroy: stop};
  }

  /** Command. A vertical wheel scrolls the strip sideways. */
  function wheelScroll(event) {
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    event.preventDefault();
    event.currentTarget.scrollLeft += event.deltaY;
  }

  const KIND_ICONS = {title: "mdi:format-text", solid: "mdi:square", adjustment: "mdi:layers-outline", media: "mdi:filmstrip"};
</script>

<section class="pane grade" aria-label="Grade">
  <div class="theme-toolbar" aria-label="Grade bar">
    <span class="bar-label">Clips</span>
    <span class="bar-readout joined-control sq-2" title="Video clips">{strip.length}</span>
    <span class="bar-text clip-name">{clip ? clip.name || "Untitled clip" : "No clip selected"}</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" class:on={bypassed} type="button" aria-pressed={bypassed} aria-label="Bypass grade" title="Bypass grade"
      disabled={!grade && !curves} onclick={toggleBypass}><iconify-icon icon="mdi:eye-off-outline"></iconify-icon></button>
    <button class="theme-control sq-3" type="button" title="Reset grade" disabled={!grade && !curves} onclick={resetAll}><iconify-icon icon="mdi:restore"></iconify-icon>Reset all</button>
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_element_interactions (the wheel only scrolls the list; the tiles are the controls) -->
  <ol class="strip" aria-label="Clip strip" onwheel={wheelScroll}>
    {#each strip as item, index (item.id)}
      <li>
        <button class="tile" class:selected={clip?.id === item.id} type="button" aria-pressed={clip?.id === item.id} aria-label={item.name || `Clip ${index + 1}`} onclick={() => pick(item)}>
          <span class="picture">
            <canvas width={THUMB.width} height={THUMB.height} use:thumbnail={{clip: item}}></canvas>
            {#if item.kind === "adjustment"}<iconify-icon class="kind" icon={KIND_ICONS.adjustment}></iconify-icon>{/if}
            {#if item.effects.some(effect => effect.type === "grade" || effect.type === "curves")}<iconify-icon class="graded" icon="mdi:palette"></iconify-icon>{/if}
          </span>
          <span class="caption"><span class="number">{String(index + 1).padStart(2, "0")}</span><span class="time">{timecode(item.start, project.fps).slice(3)}</span></span>
        </button>
      </li>
    {/each}
    {#if !strip.length}<li class="empty">No video clips yet</li>{/if}
  </ol>

  {#if clip}
    <div class="panels">
      {#each WHEELS as entry (entry.key)}
        <div class="panel wheel-panel"><ColorWheel clipId={clip.id} key={entry.key} label={entry.label} masterKey={entry.masterKey} /></div>
      {/each}
      <div class="panel primaries">
        <div class="theme-toolbar" aria-label="Primaries">
          <span class="bar-label name">Primaries</span>
          <div class="bar-fill"></div>
          <button class="icon-button theme-control" type="button" aria-label="Reset primaries" disabled={!grade} onclick={resetPrimaries}><iconify-icon icon="mdi:restore"></iconify-icon></button>
        </div>
        <div class="pgrid">
          {#each PRIMARIES as spec (spec.key)}
            <ParamRow target={{clipId: clip.id, effectType: "grade", key: spec.key}} desc={specDesc(spec, true)} />
          {/each}
        </div>
        <div class="fill"></div>
      </div>
      <div class="panel curves"><CurvesEditor clipId={clip.id} /></div>
    </div>
  {:else}
    <p class="hint">{strip.length ? "Pick a clip in the strip to grade it." : "Add video, scenes, titles or solids on the Cut page, then grade them here."}</p>
  {/if}
</section>

<style>
  .grade {
    --strip-height: calc(2 * var(--toolbar-step) + var(--line-width));  /* two squares: a thumbnail you can recognise and its caption */
    --tile-width: calc(var(--strip-height) * 16 / 9 * 0.75);  /* the picture is three quarters of the strip high, at 16:9 */
    --caption-height: calc(var(--strip-height) / 4);
    --primaries-width: calc(9 * var(--toolbar-step) + var(--line-width));  /* label, value and key columns of the parameter grid */
    --curves-width: calc(7 * var(--toolbar-step) + var(--line-width));  /* a square plot at the page's usual height */
  }
  .clip-name { color: var(--text); font-size: var(--font-size-normal); }
  .strip { display: flex; flex: none; height: var(--strip-height); margin: calc(-1 * var(--line-width)) var(--zero) var(--zero); padding: var(--zero); list-style: none; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; background: var(--canvas); }
  .strip li { display: flex; flex: none; }
  .strip li + li { margin-left: calc(-1 * var(--line-width)); }  /* joined tiles share one line */
  .tile { position: relative; display: flex; flex-direction: column; width: var(--tile-width); height: var(--full); padding: var(--zero); margin: var(--zero); border: var(--line-width) solid var(--line); background: var(--panel); color: var(--muted); cursor: pointer; outline: none; font: inherit; }
  .tile:hover, .tile:focus { z-index: var(--sticky-layer); border-color: var(--strong-line); }
  .tile.selected { z-index: var(--sticky-layer); border-color: var(--accent); color: var(--accent); }
  .picture { position: relative; flex: 1; min-height: var(--zero); display: grid; place-items: center; background: var(--canvas); }
  .picture canvas { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); }
  .picture .kind { position: relative; color: var(--muted); font-size: var(--icon-size); }
  .picture .graded { position: absolute; top: var(--line-width); right: var(--line-width); color: var(--text); filter: drop-shadow(var(--zero) var(--zero) var(--line-width) var(--canvas)); }
  .caption { display: flex; justify-content: space-between; align-items: center; height: var(--caption-height); padding: var(--zero) var(--space-small); border-top: var(--line-width) solid var(--line); font-family: var(--font-code); font-size: var(--font-size-small); letter-spacing: normal; }
  .tile.selected .caption { border-top-color: var(--accent); }
  .empty { display: flex; align-items: center; padding: var(--zero) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }

  .panels { flex: 1; min-height: var(--zero); display: flex; margin-top: calc(-1 * var(--line-width)); }  /* the panel bars share the strip's bottom line */
  .panel { display: flex; flex-direction: column; min-width: var(--zero); background: var(--panel); }
  .panel + .panel { margin-left: calc(-1 * var(--line-width)); border-left: var(--line-width) solid var(--line); }  /* one line between panels; their first cells overlap it */
  .panel + .panel :global(.pgrid .pcell.lead) { margin-left: calc(-1 * var(--line-width)); }
  .wheel-panel { flex: 1; }
  .primaries { flex: none; width: var(--primaries-width); }
  .curves { flex: none; width: var(--curves-width); }
  .name { color: var(--text); }
  .fill { flex: 1; border-top: var(--zero); }
  .hint { margin: var(--zero); padding: var(--space-small) var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
</style>
