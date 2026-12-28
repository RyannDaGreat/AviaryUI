<!-- The touch pads: a floating stick, a look drag, and the buttons by what the player is doing (game/touch/). Shown while the touch screen is in use. -->
<script>
  import {onMount, onDestroy} from "svelte";
  import {TouchControls} from "../game/touch/controls.js";
  import {squares} from "../aviary/bar/squares.js";
  import {padsFor, applyLayout, movePad} from "../game/touch/pads.js";

  let {game, hud, settings, editing = false, ondone, onmenu, onactions, onchat, onpack} = $props();
  let stick = $state({on: false, cx: 0, cy: 0, radius: 0, kx: 0, ky: 0, sprint: false});
  let held = $state([]);
  let area, probe, unitPx = $state(0);
  // svelte-ignore state_referenced_locally (the game never changes for the life of the pads)
  const controls = new TouchControls(game, {onStick: v => { stick = v; }, onHeld: h => { held = h; }});
  const app = {menu: () => onmenu(), actions: () => onactions(), chat: () => onchat(), pack: () => onpack()};
  const s = $derived(settings);
  /** The pad being dragged in the layout editor: its id, where it started (the Pad), the finger's start, and where it stands now. */
  let drag = $state(null);
  const placed = $derived(applyLayout(padsFor(hud.touch.context, hud.touch), s.touchLayout ?? {}));
  const pads = $derived(drag ? placed.map(p => p.id === drag.pad.id ? {...p, ...drag.pos} : p) : placed);
  /** Cars, tanks and boats are steered: the stick ring is drawn as a wheel that turns with the thumb (the sideways push steers, up and down is throttle and brake). */
  const wheel = $derived(hud.touch.context === "ground" || hud.touch.context === "water" || hud.touch.context === "boat");
  const radius = $derived(unitPx * RING_UNITS);
  /** Stick ring radius in units: a thumb's comfortable sweep. */
  const RING_UNITS = 2;
  const sideOf = $derived(s.touchHand === "right" ? "right" : "left");

  const measure = () => { unitPx = probe.offsetWidth; };
  onMount(() => { measure(); const watch = new ResizeObserver(measure); watch.observe(probe); return () => watch.disconnect(); });
  onDestroy(() => controls.releaseAll());
  // a change of what the player is doing (got in a car, sat down) forgets the latched buttons: Sneak must not stay on in the car
  // svelte-ignore state_referenced_locally (the starting value is the point)
  let lastContext = hud.touch.context;
  $effect(() => { if (hud.touch.context !== lastContext) { lastContext = hud.touch.context; controls.forgetLatches(); } });

  const areaRect = () => area.getBoundingClientRect();
  function areaDown(e) {
    if (!game.input.active()) { game.resume(); return; }
    if (controls.areaDown(e, areaRect(), radius)) { e.preventDefault(); area.setPointerCapture(e.pointerId); }
  }
  const areaMove = e => controls.areaMove(e, areaRect());
  const areaUp = e => controls.areaUp(e);
  function padDown(pad, e) {
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    if (editing) { drag = {pad, id: e.pointerId, x: e.clientX, y: e.clientY, pos: {right: pad.right, bottom: pad.bottom, top: pad.top}}; return; }
    controls.buttonDown(pad, e, app);
  }
  function padUp(pad, e) {
    if (editing) { if (drag?.id === e.pointerId) { game.setSettings({touchLayout: {...(s.touchLayout ?? {}), [pad.id]: drag.pos}}); drag = null; } return; }
    controls.buttonUp(pad, e, app, e.currentTarget.getBoundingClientRect());
  }
  function padMove(pad, e) {
    if (!editing) { controls.buttonMove(pad, e); return; }
    if (drag?.id !== e.pointerId) return;
    const rect = areaRect();
    const pos = movePad(drag.pad, {x: e.clientX - drag.x, y: e.clientY - drag.y}, {unit: unitPx, width: rect.width, height: rect.height, handed: s.touchHand === "right" ? "right" : "left"});
    drag = {...drag, pos: pos.top === undefined ? {right: pos.right, bottom: pos.bottom, top: undefined} : pos};
  }
  const resetLayout = () => game.setSettings({touchLayout: {}});
</script>

<div class="touch" class:left-hand={s.touchHand === "left"} style:--touch-scale={s.touchSize} style:--touch-opacity={s.touchOpacity}>
  <span class="probe" bind:this={probe} aria-hidden="true"></span>
  <div class="area" class:editing bind:this={area} role="presentation" onpointerdown={areaDown} onpointermove={areaMove} onpointerup={areaUp} onpointercancel={areaUp}></div>
  {#if stick.on}
    <div class="ring" class:sprint={stick.sprint} class:wheel style:left="{stick.cx}px" style:top="{stick.cy}px" style:width="{stick.radius * 2}px" style:height="{stick.radius * 2}px">{#if wheel}<iconify-icon class="wheel-icon" icon="mdi:steering" style:rotate="calc({stick.radius ? stick.kx / stick.radius : 0} * var(--touch-wheel-turn) * 1turn)"></iconify-icon>{/if}<i class="knob" style:transform="translate({stick.kx}px, {stick.ky}px)"></i></div>
  {:else if s.touchStick === "fixed"}
    <div class="ring home" class:right={s.touchHand === "left"} style:width="{radius * 2}px" style:height="{radius * 2}px"><i class="knob"></i></div>
  {/if}
  {#if editing}
    <div class="edit-bar" role="group" aria-label="Move the buttons"><span class="edit-note">Drag a button to move it.</span>
      <button class="theme-control" type="button" use:squares={{min: 2}} onclick={resetLayout}>Reset</button><button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={() => ondone()}>Done</button></div>
  {/if}
  {#each pads as pad (pad.id)}
    <button class="pad" class:on={held.includes(pad.id)} class:menu={pad.top !== undefined} class:moving={editing} type="button" aria-label={pad.label} aria-pressed={pad.how === "latch" ? held.includes(pad.id) : undefined}
      style:width="calc(var(--touch-unit) * {pad.size})" style:height="calc(var(--touch-unit) * {pad.size})"
      style:--edge="calc(var(--touch-unit) * {pad.right})"
      style:bottom={pad.top === undefined ? `calc(var(--touch-unit) * ${pad.bottom} + var(--touch-lift))` : undefined} style:top={pad.top !== undefined ? `calc(var(--touch-unit) * ${pad.top})` : undefined}
      style:left={sideOf === "left" ? "var(--edge)" : undefined} style:right={sideOf === "right" ? "var(--edge)" : undefined}
      onpointerdown={e => padDown(pad, e)} onpointermove={e => padMove(pad, e)} onpointerup={e => padUp(pad, e)} onpointercancel={e => padUp(pad, e)} oncontextmenu={e => e.preventDefault()}>
      <iconify-icon icon={pad.icon}></iconify-icon><span class="pad-label">{pad.label}</span>
    </button>
  {/each}
</div>

<style>
  .touch { --touch-lift: calc(0 * var(--toolbar-height)); position: absolute; inset: var(--zero); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  /* On a tall screen the hotbar and the vitals row run the full width, so the pad block stands above them (two squares high). */
  @media (max-aspect-ratio: 1/1) { .touch { --touch-lift: calc(2 * var(--toolbar-height)); } }
  .probe { position: absolute; width: var(--touch-unit); height: var(--zero); visibility: hidden; pointer-events: none; }
  .area { position: absolute; inset: var(--zero); touch-action: none; }
  .area.editing { pointer-events: none; }
  .ring { position: absolute; transform: translate(-50%, -50%); border: var(--line-width) solid var(--strong-line); border-radius: 50%; background: color-mix(in srgb, var(--panel) calc(var(--touch-opacity) * var(--touch-ring-tint) * 100%), transparent); pointer-events: none; opacity: var(--touch-opacity); }
  .ring.sprint { border-color: var(--accent); }
  .ring.home { left: calc(2 * var(--touch-unit)); bottom: calc(1 * var(--touch-unit) + var(--touch-lift)); top: auto; transform: none; opacity: calc(var(--touch-opacity) * var(--touch-home-fade)); }
  .ring.home.right { left: auto; right: calc(2 * var(--touch-unit)); }
  .knob { position: absolute; left: 50%; top: 50%; width: calc(var(--touch-knob) * 100%); height: calc(var(--touch-knob) * 100%); margin: calc(var(--touch-knob) * -50%) 0 0 calc(var(--touch-knob) * -50%); border-radius: 50%; background: var(--panel); border: var(--line-width) solid var(--strong-line); }
  .wheel-icon { position: absolute; left: 50%; top: 50%; translate: -50% -50%; font-size: calc(var(--touch-wheel-icon) * var(--touch-unit)); pointer-events: none; color: var(--strong-line); }
  .pad { position: absolute; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--zero); padding: var(--zero); box-sizing: border-box; touch-action: none; cursor: default;
    background: color-mix(in srgb, var(--panel) calc(var(--touch-opacity) * 100%), transparent); color: var(--text); border: var(--line-width) solid var(--strong-line); border-radius: 50%; opacity: calc(var(--touch-pad-floor) + var(--touch-opacity) * var(--touch-pad-range)); }
  .pad.menu { border-radius: var(--zero); }
  .pad.on, .pad:active { background: var(--accent); color: var(--background); opacity: 1; }
  .pad.moving { border-style: dashed; cursor: move; }
  .pad iconify-icon { font-size: calc(var(--touch-unit) * var(--touch-pad-icon)); }
  .pad .pad-label { font-size: var(--font-size-small); line-height: 1; }
  .pad.menu iconify-icon { font-size: calc(var(--touch-unit) * var(--touch-menu-icon)); }
  .pad.menu .pad-label { display: none; }
  .edit-bar { position: absolute; left: 50%; top: calc(3 * var(--touch-unit)); transform: translateX(-50%); display: flex; align-items: center; gap: var(--space-medium); padding-left: var(--space-large); background: var(--panel); box-shadow: var(--frame-notch), var(--frame-bevel); font-size: var(--font-size-normal); white-space: nowrap; }
</style>
