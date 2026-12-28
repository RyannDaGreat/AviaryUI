<!--
  WebSurgeWindow: WebSurge's own interface (the real Surge XT window) in a floating panel, wired to a WebSurge channel. A knob
  moved in it is heard on that channel and saved in the project (as the channel's edits and macros); one drag is one undo
  step. The window follows the selected channel when that is a WebSurge channel, and shows the preset the channel plays.
  The panel is mounted while it is open (App.svelte); its state is in state/websurgeWindow.svelte.js.
-->
<script>
  import {onDestroy, onMount} from "svelte";
  import {app, edit, beginGesture, endGesture} from "../state/app.svelte.js";
  import {websurgeWindow, closeWebSurgeWindow} from "../state/websurgeWindow.svelte.js";
  import {loadGui, factoryPresetNamed} from "../audio/websurge/gui.js";
  import {webSurgeStatus} from "../audio/websurge/status.js";

  /** The zoom field counts in whole percent, in steps of ZOOM_STEP. */
  const ZOOM_STEP = 0.05;
  const PERCENT = 100;

  let canvas = $state(), gui = $state(null), status = $state("Loading the WebSurge window"), problem = $state("");
  let zoom = $state(1), shown = "", position = $state(null), dragging = null;

  const channel = $derived(app.project.channels.find(each => each.id === websurgeWindow.channelId && each.instrument.type === "websurge") ?? null);
  const edits = $derived(Object.keys(channel?.instrument.params.tweaks ?? {}).length);
  const presetName = $derived(channel?.instrument.params.patch.split("/").at(-1) ?? "");

  // Follow the selected channel when it is a WebSurge channel.
  $effect(() => {
    const selected = app.project.channels.find(each => each.id === app.channelId);
    if (selected?.instrument.type === "websurge") websurgeWindow.channelId = selected.id;
  });

  onMount(async () => {
    try {
      gui = await loadGui(message => { status = message; });
    } catch (error) {
      problem = `WebSurge's window could not start: ${error.message}`;
      webSurgeStatus(problem, true);
    }
  });
  onDestroy(() => gui?.stop());

  // Connect the module to the canvas and to this component's channel once both exist.
  $effect(() => {
    if (!gui || !canvas) return;
    gui.attach(canvas);
    gui.applyScale(zoom);
    gui.onChange = recordChanges;
    gui.onPatch = chosenInWindow;
    shown = "";
    gui.start();
  });

  // Show the preset the channel plays (also when the preset browser or undo changes it).
  $effect(() => {
    const id = channel?.instrument.params.patch;
    if (!gui || !canvas || !id || id === shown) return;
    shown = id;
    gui.loadPreset(id).catch(error => { problem = error.message; webSurgeStatus(error.message, true); });
  });

  /**
   * Command. Knob moves from the window go into the channel: parameters as edits, macros as the macro knobs. Outside a drag each
   * batch is its own undo step.
   *
   * @param {{params: [number, number][], macros: [number, number][]}} changed
   */
  function recordChanges({params, macros}) {
    if (!channel) return;
    beginGesture();
    const target = channel.instrument.params;
    if (params.length) target.tweaks = {...(target.tweaks ?? {}), ...Object.fromEntries(params)};
    for (const [index, value] of macros) target[`macro${index + 1}`] = value;
    if (!dragging) endGesture();
  }

  /** Command. The user chose another patch in Surge's own menu: the channel takes the factory preset of that name. */
  async function chosenInWindow(name) {
    const id = await factoryPresetNamed(name);
    if (!id || !channel) {
      problem = `"${name}" is not a factory preset the channel can follow. Choose it with the preset browser.`;
      return;
    }
    problem = "";
    shown = id;  // the window already shows it
    edit(() => { channel.instrument.params.patch = id; channel.instrument.params.tweaks = null; });
  }

  /** Command. A drag in the window starts: its knob moves are one undo step. */
  const dragStart = () => { dragging = true; beginGesture(); };
  /** Command. The drag ends: read the last move first, so it belongs to the step. */
  const dragEnd = () => { if (!dragging) return; gui?.poll(); dragging = false; endGesture(); };

  /** Command. The zoom field changed. */
  function setZoom(event) {
    const percent = Number(event.currentTarget.value);
    if (!(percent > 0)) { event.currentTarget.value = Math.round(zoom * PERCENT); return; }  // a zero or negative size cannot be drawn
    zoom = percent / PERCENT;
    gui?.applyScale(zoom);
  }

  /** Command. Move the window by its title bar. */
  function titleDown(event) {
    if (event.target.closest("button, input")) return;
    const box = event.currentTarget.parentElement.getBoundingClientRect();
    position = {left: box.left, top: box.top};
    const from = {x: event.clientX - box.left, y: event.clientY - box.top};
    const move = each => { position = {left: each.clientX - from.x, top: each.clientY - from.y}; };
    const end = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", end); };
    addEventListener("pointermove", move);
    addEventListener("pointerup", end);
  }
</script>

<section class="window theme-dialog" aria-label="WebSurge window" style={position ? `left: ${position.left}px; top: ${position.top}px;` : ""} class:placed={!position}>
  <div class="theme-toolbar title" role="presentation" onpointerdown={titleDown}>
    <span class="bar-label name">WebSurge · {channel?.name ?? "no channel"} · {presetName}</span>
    <label class="joined-control bar-input sq-3" title="Zoom (percent)"><input type="number" min={ZOOM_STEP * PERCENT} step={ZOOM_STEP * PERCENT} aria-label="Zoom percent" value={Math.round(zoom * PERCENT)} onchange={setZoom} /><span>%</span></label>
    <button class="theme-control sq-1" type="button" aria-label="Close the WebSurge window" onclick={closeWebSurgeWindow}><iconify-icon icon="mdi:close"></iconify-icon></button>
  </div>
  {#if edits}
    <p class="note">{edits} edit{edits > 1 ? "s" : ""} on this channel are heard and saved. The knobs below show the preset's own positions; a knob you move starts from there.</p>
  {/if}
  {#if problem}<p class="note problem" role="alert">{problem}</p>{/if}
  <div class="stage">
    {#if !gui && !problem}<p class="note" role="status">{status}</p>{/if}
    <canvas bind:this={canvas} aria-label="WebSurge" onpointerdown={dragStart} onpointerup={dragEnd} onpointercancel={dragEnd}></canvas>
  </div>
</section>

<style>
  .window { position: fixed; z-index: var(--overlay-z-index); background: var(--panel); border: var(--line-width) solid var(--strong-line); max-width: var(--full); }
  .window.placed { right: var(--space-large); bottom: calc(var(--toolbar-height) + var(--space-large)); }
  .title { cursor: grab; }
  .name { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .stage { overflow: auto; max-height: calc(100vh - 3 * var(--toolbar-height)); }
  canvas { display: block; }
  .note { margin: var(--zero); padding: var(--text-inset); color: var(--muted); font-size: var(--font-size-small); }
  .problem { color: var(--color-error); }
</style>
