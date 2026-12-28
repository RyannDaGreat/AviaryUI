<!--
  Playlist: arranges pattern clips and automation clips on tracks along the song. A bar with the tools, snap, zoom,
  row size, follow and add buttons; then the time ruler, track headers and clip area; then (when open) the automation
  editor for the selected automation clip. The playhead is its own element, so only it moves every frame.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import PlaylistCanvas from "./PlaylistCanvas.svelte";
  import PlaylistRuler from "./PlaylistRuler.svelte";
  import TrackHeaders from "./TrackHeaders.svelte";
  import ClipAutomation from "./ClipAutomation.svelte";
  import AutomationDialog from "./AutomationDialog.svelte";
  import {app, edit} from "../state/app.svelte.js";
  import {view} from "../state/views.svelte.js";
  import {SNAPS, ROW_SCALES, ZOOM_STEP, fitZoom, zoomAbout} from "./playlistMath.js";
  import {readPlaylistTheme} from "./playlistTheme.js";
  import {songLength, PALETTE} from "../model/project.js";
  import {barTicks} from "../model/time.js";
  import "./views.css";

  /** Bars an empty or short song is fitted to: a new project shows this many bars across the clip area. */
  const MIN_FIT_BARS = 8;
  /** Auto-follow: when the playhead passes this fraction of the width (or leaves the left edge) the view jumps so it sits at FOLLOW_LEFT. */
  const FOLLOW_RIGHT = 0.9, FOLLOW_LEFT = 0.1;

  const TOOLS = [
    {id: "paint", label: "Paint", icon: "mdi:pencil"}, {id: "select", label: "Select", icon: "mdi:cursor-default-outline"},
    {id: "split", label: "Split (S)", icon: "mdi:content-cut"}, {id: "delete", label: "Delete", icon: "mdi:eraser"},
  ];

  let theme = $state(readPlaylistTheme());
  let dialog;
  let lastSamples = null;  // identity of project.samples: changes when a project opens, not on undo

  const pitch = $derived(Math.round(theme.step * view.rowScale));
  const snapItem = $derived(SNAPS.find(each => each.value === view.snap));
  const rowItem = $derived(ROW_SCALES.find(each => each.value === view.rowScale));
  const empty = $derived(app.project.clips.length === 0);
  const playheadX = $derived(app.position * view.zoom - view.scrollX);
  const playheadShown = $derived(app.mode === "song" && playheadX >= 0 && playheadX <= view.size.width);
  const pattern = $derived(app.project.patterns.find(each => each.id === app.patternId));

  /** Command. Re-read the canvas colours after the theme changes (CSS applies one frame later). */
  $effect(() => {
    const watch = new MutationObserver(() => { theme = readPlaylistTheme(); });
    watch.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
    const resize = () => { theme = readPlaylistTheme(); };
    addEventListener("resize", resize);
    return () => { watch.disconnect(); removeEventListener("resize", resize); };
  });

  /** Command. Fit the song (at least MIN_FIT_BARS bars) to the clip area width. */
  function fit() {
    const ticks = Math.max(songLength(app.project), MIN_FIT_BARS * barTicks(app.project.timeSig));
    view.zoom = fitZoom(ticks, view.size.width);
    view.scrollX = 0;
  }
  /** Command. Zoom by a factor about the middle of the clip area. */
  function zoomBy(factor) {
    const next = zoomAbout(view.zoom, view.scrollX, view.size.width / 2, factor);
    view.zoom = next.zoom;
    view.scrollX = next.scroll;
  }

  $effect(() => {  // a project was opened: show all of it
    const samples = app.project.samples;
    if (!view.size.width || samples === lastSamples) return;
    lastSamples = samples;
    fit();
    view.scrollY = 0;
    view.selection = [];
    view.editorClipId = null;
  });

  $effect(() => {  // follow the playhead while the song plays
    if (!app.playing || !view.follow || app.mode !== "song") return;
    const x = app.position * view.zoom - view.scrollX, width = view.size.width;
    if (x > width * FOLLOW_RIGHT || x < 0) view.scrollX = Math.max(0, app.position * view.zoom - width * FOLLOW_LEFT);
  });

  /** Command. Add an empty track at the end and scroll to it. */
  function addTrack() {
    edit(project => { project.tracks.push({name: `Track ${project.tracks.length + 1}`, color: PALETTE.at(-1), mute: false}); });
    view.scrollY = app.project.tracks.length * pitch;
  }
</script>

<div class="theme-toolbar" aria-label="Playlist bar">
  {#each TOOLS as tool}
    <button class="icon-button theme-control" class:active={view.tool === tool.id} type="button" aria-pressed={view.tool === tool.id} aria-label={tool.label} onclick={() => { view.tool = tool.id; }}><iconify-icon icon={tool.icon}></iconify-icon></button>
  {/each}
  <div class="bar-slot sq-3 shrink"><Dropdown items={SNAPS} value={view.snap} ariaLabel="Snap" onchange={value => { view.snap = value; }}>{#snippet trigger()}<iconify-icon icon="mdi:magnet"></iconify-icon><span class="label">{snapItem.label}</span>{/snippet}</Dropdown></div>
  <button class="icon-button theme-control" type="button" aria-label="Zoom out" onclick={() => zoomBy(1 / ZOOM_STEP)}><iconify-icon icon="mdi:magnify-minus-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Zoom in" onclick={() => zoomBy(ZOOM_STEP)}><iconify-icon icon="mdi:magnify-plus-outline"></iconify-icon></button>
  <button class="icon-button theme-control" type="button" aria-label="Fit song" onclick={fit}><iconify-icon icon="mdi:arrow-expand-horizontal"></iconify-icon></button>
  <div class="bar-slot sq-3 shrink"><Dropdown items={ROW_SCALES} value={view.rowScale} ariaLabel="Row height" onchange={value => { view.rowScale = value; }}>{#snippet trigger()}<iconify-icon icon="mdi:format-line-spacing"></iconify-icon><span class="label">{rowItem.label}</span>{/snippet}</Dropdown></div>
  <button class="icon-button theme-control" class:active={view.follow} type="button" aria-pressed={view.follow} aria-label="Follow playhead" onclick={() => { view.follow = !view.follow; }}><iconify-icon icon="mdi:target"></iconify-icon></button>
  <div class="bar-fill"></div>
  <button class="icon-button theme-control" type="button" aria-label="Add track" onclick={addTrack}><iconify-icon icon="mdi:table-row-plus-after"></iconify-icon></button>
  <button class="theme-control sq-4 shrink" type="button" onclick={() => dialog.open()}><iconify-icon icon="mdi:chart-line-variant"></iconify-icon>Automation</button>
</div>

<div class="body">
  <div class="corner bar-readout">{app.project.tracks.length} tracks</div>
  <div class="ruler-cell"><PlaylistRuler {theme} /></div>
  <div class="headers-cell"><TrackHeaders {pitch} /></div>
  <div class="stage">
    <PlaylistCanvas {theme} {pitch} />
    {#if empty}<p class="hint">{pattern ? `Click a track to paint ${pattern.name}. Drag to paint a run. Right-click removes a clip.` : "Add a pattern in the dock, then click a track to paint it."}</p>{/if}
  </div>
  <div class="playhead-layer" aria-hidden="true">
    {#if playheadShown}<div class="playhead" style:transform={`translateX(${playheadX}px)`}></div>{/if}
  </div>
</div>

<ClipAutomation {theme} />
<AutomationDialog bind:this={dialog} />

<style>
  .shrink.shrink { flex: 0 1 auto; min-width: var(--toolbar-height); overflow: hidden; }  /* on a narrow pane these three give up their width (labels clip) so no button is cut off the bar */
  .label { font-size: var(--font-size-small); text-transform: uppercase; font-family: var(--font-label); flex: 1; min-width: var(--zero); overflow: hidden; text-align: left; }
  .body { flex: 1; min-height: var(--zero); display: grid; grid-template-columns: var(--playlist-header-width) 1fr; grid-template-rows: var(--ruler-height) 1fr; margin-top: calc(-1 * var(--line-width)); position: relative; }  /* shares the bar's bottom line */
  .corner { grid-area: 1 / 1; background: var(--panel); box-shadow: inset var(--zero) var(--line-width) var(--line), inset var(--zero) calc(-1 * var(--line-width)) var(--line), inset var(--line-width) var(--zero) var(--line), inset calc(-1 * var(--line-width)) var(--zero) var(--line); }
  .ruler-cell { grid-area: 1 / 2; position: relative; }
  .headers-cell { grid-area: 2 / 1; position: relative; margin-top: calc(-1 * var(--line-width)); display: flex; }
  .stage { grid-area: 2 / 2; position: relative; margin-top: calc(-1 * var(--line-width)); }
  .playhead-layer { grid-area: 1 / 2 / 3 / 3; position: relative; overflow: hidden; pointer-events: none; }
  .playhead { position: absolute; inset: var(--zero) auto var(--zero) var(--zero); width: var(--line-width); background: var(--playhead); will-change: transform; }
  .hint { position: absolute; inset: var(--zero); margin: var(--zero); display: flex; align-items: center; justify-content: center; padding: var(--zero) var(--space-large); color: var(--muted); text-align: center; pointer-events: none; }
</style>
