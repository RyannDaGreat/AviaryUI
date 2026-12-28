<!--
  A window frame: geometry, moving, resizing, focus and stacking. The look of the title bar comes from the skin
  (skins/index.js → titleBar), so one frame serves every system. The program inside gets {os, win} and fills
  .r-window-body (use height: 100%).
-->
<script>
  import {tick, untrack} from "svelte";
  import {TITLE_BARS} from "../skins/index.js";
  import MenuBar from "./ui/MenuBar.svelte";

  let {os, win} = $props();

  const EDGES = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
  const KEEP_VISIBLE = 40;  // px of a window that must stay on screen, so its title bar can always be grabbed again

  const TitleBar = $derived(TITLE_BARS[os.skin]);
  const active = $derived(os.focusedId === win.id);
  const blocked = $derived(os.windows.some(other => other.owner === win.id));
  const showMenuBar = $derived(os.def.shell === "taskbar" && win.menus?.length > 0);
  const shaded = $derived(win.minimized && os.def.shell === "menubar");
  const loading = untrack(() => win.load());  // loaded once per window
  let frame = $state(), body = $state();

  /** Command. Measures the frame around the body, so maximize and cascade know the outer size. */
  async function measure() {
    await tick();
    if (!frame || !body) return;
    if (win.autoSize && !loaded) return;
    if (win.autoSize) os.patch(win, {w: body.offsetWidth, h: body.offsetHeight, autoSize: false});
    if (!win.maximized && !shaded) os.patch(win, {chrome: {w: frame.offsetWidth - body.offsetWidth, h: frame.offsetHeight - body.offsetHeight}});
    if (win.centerOn !== null) { os.center(win, win.centerOn ? os.win(win.centerOn) : null); os.patch(win, {centerOn: null}); }
  }
  $effect(() => { showMenuBar; os.skin; measure(); });
  let loaded = false;
  loading.then(() => { loaded = true; measure(); });  // a content-sized window (message box) can be measured only once its program is in

  let lastFocus = null;  // what last had the keyboard inside this window (a text area...), given back when it is activated

  $effect(() => {  // the focused window owns the keyboard: give it focus unless something inside already has it
    if (!active || !frame || frame.contains(document.activeElement)) return;
    (lastFocus?.isConnected && body?.contains(lastFocus) ? lastFocus : body)?.focus({preventScroll: true});
  });

  /** Command. A press on the frame, title bar or menu bar keeps the keyboard where it was inside the window. */
  function keepFocus(event) {
    if (body && !body.contains(event.target)) event.preventDefault();
  }

  /**
   * Pure function. Clamps a window position so KEEP_VISIBLE px of it stay inside the screen and its title bar stays
   * below the top of the work area.
   *
   * Examples:
   *   clampPosition({x: -500, y: -9}, {w: 300}, {x: 0, y: 20, w: 640, h: 460}) // {x: -260, y: 20}
   */
  function clampPosition(pos, size, area) {
    return {
      x: Math.min(Math.max(pos.x, area.x - size.w + KEEP_VISIBLE), area.x + area.w - KEEP_VISIBLE),
      y: Math.min(Math.max(pos.y, area.y), area.y + area.h - KEEP_VISIBLE / 2),
    };
  }

  /**
   * Pure function. New client box after dragging an edge by (dx, dy), honouring the minimum size.
   *
   * Examples:
   *   resizeBox({x: 10, y: 10, w: 200, h: 100}, "se", 30, 20, {w: 100, h: 50}) // {x: 10, y: 10, w: 230, h: 120}
   *   resizeBox({x: 10, y: 10, w: 200, h: 100}, "w", 150, 0, {w: 100, h: 50})  // {x: 110, y: 10, w: 100, h: 100}
   */
  function resizeBox(start, edge, dx, dy, min) {
    let {x, y, w, h} = start;
    if (edge.includes("e")) w = Math.max(min.w, start.w + dx);
    if (edge.includes("s")) h = Math.max(min.h, start.h + dy);
    if (edge.includes("w")) { w = Math.max(min.w, start.w - dx); x = start.x + start.w - w; }
    if (edge.includes("n")) { h = Math.max(min.h, start.h - dy); y = start.y + start.h - h; }
    return {x, y, w, h};
  }

  /**
   * Command. Follows a pointer drag from `event` (captured on its target), calling onmove(dx, dy) in screen pixels,
   * then onend(dx, dy, moved).
   */
  function track(event, onmove, onend) {
    const target = event.currentTarget, start = os.toScreen(event.clientX, event.clientY);
    target.setPointerCapture(event.pointerId);
    let dx = 0, dy = 0, moved = false;
    const move = e => {
      const at = os.toScreen(e.clientX, e.clientY);
      dx = Math.round(at.x - start.x); dy = Math.round(at.y - start.y);
      moved ||= Math.abs(dx) + Math.abs(dy) > 2;
      if (moved) onmove(dx, dy);
    };
    const up = () => {
      target.removeEventListener("pointermove", move); target.removeEventListener("pointerup", up); target.removeEventListener("pointercancel", up);
      onend(dx, dy, moved);
    };
    target.addEventListener("pointermove", move); target.addEventListener("pointerup", up); target.addEventListener("pointercancel", up);
  }

  /** Command. Title-bar drag: moves the window (or its outline, with dragFull off). Skins call it from pointerdown. */
  export function startMove(event) {
    if (event.button !== 0 || win.maximized) return;
    os.focus(win.id);
    const start = {x: win.x, y: win.y}, frameSize = os.frameRect(win), full = os.settings.dragFull;
    const place = (dx, dy) => clampPosition({x: start.x + dx, y: start.y + dy}, frameSize, os.workArea);
    track(event, (dx, dy) => {
      const pos = place(dx, dy);
      if (full) os.patch(win, pos);
      else os.outline = {...pos, w: frameSize.w, h: frameSize.h};
    }, (dx, dy, moved) => {
      if (moved && !full) os.patch(win, place(dx, dy));
      os.outline = null;
    });
  }

  /** Command. Edge or grow-box drag: resizes the window. edge is one of EDGES. */
  export function startResize(event, edge) {
    if (event.button !== 0 || win.maximized || !win.resizable) return;
    event.stopPropagation();
    os.focus(win.id);
    const start = {x: win.x, y: win.y, w: win.w, h: win.h}, full = os.settings.dragFull, chrome = win.chrome;
    track(event, (dx, dy) => {
      const box = resizeBox(start, edge, dx, dy, win.minSize);
      if (full) os.patch(win, box);
      else os.outline = {x: box.x, y: box.y, w: box.w + chrome.w, h: box.h + chrome.h};
    }, (dx, dy, moved) => {
      if (moved && !full) os.patch(win, resizeBox(start, edge, dx, dy, win.minSize));
      os.outline = null;
    });
  }

  /** Command. A click on a window that has an open dialog: the dialog flashes and takes focus, as the period did. */
  function nudgeDialog(event) {
    event.stopPropagation();
    os.sound("ding");
    os.focus(win.id);
  }

  const style = $derived(win.maximized
    ? `left:${os.workArea.x}px;top:${os.workArea.y}px;width:${os.workArea.w}px;height:${os.workArea.h}px;z-index:${win.z}`
    : `left:${win.x}px;top:${win.y}px;z-index:${win.z}`);
  const bodyStyle = $derived(win.maximized || win.autoSize ? "" : `width:${win.w}px;height:${win.h}px`);
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_interactive_supports_focus (pointerdown anywhere raises the window, as on the period desktops; keyboard focus goes to its body, which is focusable) -->
<div class={["r-window", {active, shaded, maximized: win.maximized, hidden: win.minimized && !shaded, dialog: !!win.owner || win.appId.startsWith("__")}]} data-app={win.appId} role="dialog" aria-label={win.title}
  bind:this={frame} {style} onpointerdowncapture={() => os.focus(win.id)} onmousedown={keepFocus} onfocusin={event => { lastFocus = event.target; }}>
  <TitleBar {os} {win} {active} {startMove} {startResize} />
  {#if showMenuBar}<MenuBar {os} {win} />{/if}
  <div class={["r-window-body", {auto: win.autoSize}]} style={bodyStyle} bind:this={body} tabindex="-1" hidden={shaded}>
    {#await loading then module}
      {const Program = $derived(module.default)}
      <Program {os} {win} />
    {:catch error}
      <div class="r-load-error">Could not start this program: {error.message}</div>
    {/await}
  </div>
  {#if win.resizable && !win.maximized && !shaded}
    {#each EDGES as edge}<div class="r-resize r-resize-{edge}" aria-hidden="true" onpointerdown={event => startResize(event, edge)}></div>{/each}
  {/if}
  {#if blocked}<div class="r-blocker" aria-hidden="true" onpointerdown={nudgeDialog}></div>{/if}
</div>
