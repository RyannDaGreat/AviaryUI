<!--
  Play: one game in Ruffle, with its control bar (back, scaling, pause, restart, sound, fullscreen, favourite, info) and the info panel.
  Keys: while the game has the keyboard, every key goes to the game; click outside it (or use Alt+key) for the shortcuts below.
-->
<script>
  import {untrack} from "svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import Player from "../components/Player.svelte";
  import InfoPanel from "../components/InfoPanel.svelte";
  import {BY_ID} from "../data/catalog.js";
  import {library, setPref, recordPlay, addPlaytime, toggleFavourite, isFavourite} from "../lib/state.svelte.js";
  import {route, go} from "../lib/router.svelte.js";
  import {local, openLocal} from "../lib/local.svelte.js";
  import {attempt} from "../lib/status.svelte.js";
  import {watchSaves} from "../lib/saves.js";
  import {gameHasKeys} from "../lib/focus.js";
  import {viewport} from "../lib/viewport.svelte.js";
  import {stepPx} from "../lib/units.js";

  const SCALES = [{value: "fit", label: "Fit window"}, {value: "integer", label: "Whole pixels"}, {value: "actual", label: "Actual size"}];
  const VOLUME_STEP = 0.01;  // the slider's resolution
  const VOLUME_KEY_STEP = 0.1;  // Up and Down change the volume by this much
  const PANEL_SQUARES = 9;  // the info panel starts this many squares wide; the user drags the divider (it snaps to whole squares)
  const MIN_PANEL_SQUARES = 4;
  const MAX_PANEL_EXTRA = 30;  // announced range only (the real limit is the window: the game area keeps MIN_STAGE_SQUARES)
  const MIN_STAGE_SQUARES = 8;  // the game area never shrinks below this (the panel stops growing)
  const PLAYTIME_TICK = 1000;  // ms between play-time counts

  
  const game = $derived(route.name === "open" ? local.game : BY_ID[route.id] ?? null);
  let paused = $state(false), player = $state(), panelSquares = $state(library.prefs.panelSquares ?? PANEL_SQUARES), mainBox = $state();

  $effect(() => { if (game) { paused = false; untrack(() => recordPlay(game)); } });
  $effect(() => {  // play time: counts seconds the game is on screen and running
    const id = game?.id;
    if (!id) return;
    const timer = setInterval(() => { if (!paused && document.visibilityState === "visible") addPlaytime(id, 1); }, PLAYTIME_TICK);
    const stopWatching = id === "local" ? () => {} : watchSaves(id);
    return () => { clearInterval(timer); stopWatching(); };
  });

  /** Command. Fullscreen for the game; says so in the status line where the browser refuses. */
  const goFullscreen = () => attempt(async () => player.fullscreen());

  /** Command. Switches to the next scaling mode (fit, whole pixels, actual size). */
  const cycleScale = () => setPref("scale", SCALES[(SCALES.findIndex(scale => scale.value === library.prefs.scale) + 1) % SCALES.length].value);

  let dragging = false;
  /** Command. Sets the panel width in whole squares, within its limits, and remembers it. */
  function setPanel(squares) {
    const room = Math.floor(mainBox.clientWidth / stepPx()) - MIN_STAGE_SQUARES;
    panelSquares = Math.max(MIN_PANEL_SQUARES, Math.min(squares, room));
    setPref("panelSquares", panelSquares);
  }
  /** Command. Starts dragging the divider (the pointer is captured, so the drag continues outside it). */
  const dragStart = event => { dragging = true; event.currentTarget.setPointerCapture(event.pointerId); };
  /** Command. While dragging, sets the panel width to the nearest whole number of squares under the pointer. */
  const dragMove = event => { if (dragging) setPanel(Math.round((mainBox.getBoundingClientRect().right - event.clientX) / stepPx())); };
  /** Command. Ends the drag. */
  const dragEnd = () => { dragging = false; };
  /** Command. Left and Right arrows widen and narrow the panel by one square. */
  const dividerKey = event => { if (event.key === "ArrowLeft") setPanel(panelSquares + 1); else if (event.key === "ArrowRight") setPanel(panelSquares - 1); else return; event.preventDefault(); };

  /** Command. Shortcuts. With the game focused only Alt+key works; otherwise the bare key does. */
  function keydown(event) {
    if (!game || event.ctrlKey || event.metaKey) return;
    if (event.target.closest?.("input, textarea, select, dialog")) return;
    if (gameHasKeys() && !event.altKey) return;
    const actions = {
      p: () => paused = !paused, " ": () => paused = !paused, m: () => setPref("muted", !library.prefs.muted), f: goFullscreen,
      s: cycleScale, r: () => player.restart(), i: () => setPref("infoOpen", !library.prefs.infoOpen), b: () => toggleFavourite(game),
      Escape: () => go("library"), ArrowUp: () => setPref("volume", Math.min(1, library.prefs.volume + VOLUME_KEY_STEP)), ArrowDown: () => setPref("volume", Math.max(0, library.prefs.volume - VOLUME_KEY_STEP)),
    };
    const act = actions[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (!act || (event.target.closest?.("button, a") && event.key === " ")) return;  // Space on a focused button presses it
    event.preventDefault();
    act();
  }
</script>

<svelte:window onkeydown={keydown} />

{#if !game}
  <div class="missing" role="status">
    <iconify-icon icon="mdi:file-question-outline"></iconify-icon>
    {#if route.name === "open"}
      <p>No Flash file is open. Choose a .swf file from your computer, or drop one on this window.</p>
      <button class="theme-control sq-4" type="button" onclick={() => attempt(openLocal)}><iconify-icon icon="mdi:folder-open-outline"></iconify-icon>Open SWF</button>
    {:else}
      <p>There is no game called "{route.id}" in the collection.</p>
      <button class="theme-control sq-4" type="button" onclick={() => go("library")}><iconify-icon icon="mdi:arrow-left"></iconify-icon>Library</button>
    {/if}
  </div>
{:else}
  <div class="play">
    <div class="theme-toolbar" aria-label="Game controls">
      <button class="theme-control sq-3" type="button" aria-label="Back to the library" onclick={() => go("library")}><iconify-icon icon="mdi:arrow-left"></iconify-icon>Library</button>
      <span class="bar-text title">{game.title}</span>
      <div class="bar-fill"></div>
      {#if !viewport.narrow}<div class="bar-slot sq-4"><Dropdown items={SCALES} value={library.prefs.scale} ariaLabel="Scaling" onchange={value => setPref("scale", value)} /></div>{/if}
      <button class="icon-button theme-control" class:active={paused} type="button" aria-pressed={paused} aria-label={paused ? "Resume" : "Pause"} onclick={() => paused = !paused}><iconify-icon icon={paused ? "mdi:play" : "mdi:pause"}></iconify-icon></button>
      {#if !viewport.narrow}<button class="icon-button theme-control" type="button" aria-label="Restart" onclick={() => player.restart()}><iconify-icon icon="mdi:restart"></iconify-icon></button>{/if}
      <button class="icon-button theme-control" class:active={library.prefs.muted} type="button" aria-pressed={library.prefs.muted} aria-label={library.prefs.muted ? "Unmute" : "Mute"} onclick={() => setPref("muted", !library.prefs.muted)}><iconify-icon icon={library.prefs.muted ? "mdi:volume-off" : "mdi:volume-high"}></iconify-icon></button>
      {#if !viewport.narrow}<label class="joined-control bar-slider sq-3"><input type="range" min="0" max="1" step={VOLUME_STEP} aria-label="Volume" value={library.prefs.volume} style:--fill={`${library.prefs.volume * 100}%`} oninput={event => { setPref("volume", Number(event.currentTarget.value)); if (library.prefs.muted) setPref("muted", false); }} /></label>{/if}
      <button class="icon-button theme-control" type="button" aria-label="Fullscreen" onclick={goFullscreen}><iconify-icon icon="mdi:fullscreen"></iconify-icon></button>
      {#if game.id !== "local"}<button class="icon-button theme-control" class:active={isFavourite(game.id)} type="button" aria-pressed={isFavourite(game.id)} aria-label="Favourite" onclick={() => toggleFavourite(game)}><iconify-icon icon={isFavourite(game.id) ? "mdi:star" : "mdi:star-outline"}></iconify-icon></button>{/if}
      <button class="icon-button theme-control" class:active={library.prefs.infoOpen} type="button" aria-pressed={library.prefs.infoOpen} aria-label="Info panel" onclick={() => setPref("infoOpen", !library.prefs.infoOpen)}><iconify-icon icon="mdi:information-outline"></iconify-icon></button>
    </div>
    <div class="main" bind:this={mainBox} style:--panel-squares={panelSquares}>
      <div class="stage"><Player bind:this={player} {game} data={game.data ?? null} scale={library.prefs.scale} volume={library.prefs.volume} muted={library.prefs.muted} {paused} /></div>
      {#if library.prefs.infoOpen}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (The WAI-ARIA window splitter is a focusable separator: arrow keys resize it, a pointer drags it.) -->
        <div class="divider" role="separator" aria-orientation="vertical" aria-label="Resize the info panel" aria-valuenow={panelSquares} aria-valuemin={MIN_PANEL_SQUARES} aria-valuemax={MIN_PANEL_SQUARES + MAX_PANEL_EXTRA} tabindex="0" onpointerdown={dragStart} onpointermove={dragMove} onpointerup={dragEnd} onpointercancel={dragEnd} onkeydown={dividerKey}></div>
        <div class="panel"><InfoPanel {game} onrestart={() => player.restart()} /></div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .play { position: absolute; inset: var(--zero); display: flex; flex-direction: column; }
  .main { flex: 1; min-height: var(--zero); position: relative; margin-top: calc(-1 * var(--line-width)); }
  .main { display: flex; }
  .stage { flex: 1; min-width: var(--zero); position: relative; }
  .panel { flex: none; width: calc(var(--panel-squares) * var(--toolbar-step) + var(--line-width)); position: relative; margin-left: calc(-1 * var(--line-width)); border-left: var(--line-width) solid var(--line); overflow: hidden; }
  .divider { flex: none; width: var(--zero); position: relative; z-index: var(--sticky-layer); cursor: col-resize; touch-action: none; }  /* the panel's left line is the seam; this is only its grab area */
  .divider::before { content: ""; position: absolute; inset: var(--zero) calc(-1 * var(--sp-handle-hit-pad)); }
  .divider:hover, .divider:focus { outline: none; box-shadow: calc(-1 * var(--line-width)) var(--zero) var(--accent), var(--zero) var(--zero) var(--accent); }
  .title { color: var(--text); font-family: var(--font-label); font-size: var(--font-size-normal); }
  .missing { position: absolute; inset: var(--zero); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-medium); color: var(--muted); text-align: center; padding: var(--space-large); }
  .missing iconify-icon { width: calc(2 * var(--toolbar-height)); height: calc(2 * var(--toolbar-height)); font-size: calc(2 * var(--toolbar-height)); }
  .missing p { margin: var(--zero); max-width: var(--modal-width); }
</style>
