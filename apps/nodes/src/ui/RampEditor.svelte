<!--
  RampEditor: a colour ramp of stops. The bar shows the gradient; click it to add a stop there; drag a marker to move a
  stop. The selected stop has its own bar below: colour swatch, hex, position and Remove. A ramp keeps at least two stops.
  The ramp param is [{t, color: [r, g, b, a]}] with t in 0..1.
-->
<script>
  import {keepTyping} from "./typing.js";
  import SliderField from "./SliderField.svelte";
  import {rgbHex, hexRgb, cssRgba, rampAt} from "./colors.js";

  let {stops, onchange, oncommit} = $props();

  const MIN_STOPS = 2;           // a ramp needs two stops to be a ramp (a technical minimum)
  const HEX_COLOR = /^#[0-9a-f]{6}$/i;  // the hex field accepts exactly #rrggbb
  const DRAG_THRESHOLD = 3;      // px before a press on the bar becomes a marker drag instead of a click
  let selected = $state(0);
  let bar = $state();
  let drag = null;

  const ordered = $derived([...stops.keys()].sort((a, b) => stops[a].t - stops[b].t));
  const gradient = $derived(`linear-gradient(to right, ${ordered.map(i => `${cssRgba(stops[i].color)} ${stops[i].t * 100}%`).join(", ")})`);
  const current = $derived(stops[Math.min(selected, stops.length - 1)]);

  /** Query. A copy of the stops. */
  const copy = () => stops.map(stop => ({t: stop.t, color: [...stop.color]}));
  /** Query. A pointer x position across the bar as 0..1. */
  const positionAt = clientX => { const box = bar.getBoundingClientRect(); return Math.min(1, Math.max(0, (clientX - box.left) / box.width)); };

  function markerDown(event, index) {
    selected = index;
    drag = {index, x: event.clientX, moved: false};
    event.currentTarget.setPointerCapture(event.pointerId);
    event.stopPropagation();
  }
  function markerMove(event) {
    if (!drag) return;
    if (!drag.moved && Math.abs(event.clientX - drag.x) < DRAG_THRESHOLD) return;
    drag.moved = true;
    const next = copy();
    next[drag.index].t = Number(positionAt(event.clientX).toFixed(4));
    onchange(next);
  }
  function markerUp(event) {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (moved) oncommit();
  }
  /** Command. A click on the gradient adds a stop there, coloured as the ramp is at that spot, and selects it. */
  function addAt(event) {
    const t = Number(positionAt(event.clientX).toFixed(4));
    onchange([...copy(), {t, color: rampAt(stops, t)}]);
    selected = stops.length;
    oncommit();
  }
  /** Command. Sets one field of the selected stop. */
  function setStop(changes, commit = true) {
    const next = copy();
    Object.assign(next[Math.min(selected, next.length - 1)], changes);
    onchange(next);
    if (commit) oncommit();
  }
  /** Command. Removes the selected stop. */
  function remove() {
    onchange(copy().filter((_, i) => i !== selected));
    selected = Math.max(0, selected - 1);
    oncommit();
  }
  /** Command. Keeps the picked colour's alpha: the swatch cannot show it. */
  const pickColor = hex => setStop({color: [...hexRgb(hex), current.color[3]]}, false);
</script>

<div class="ramp">
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="gradient" bind:this={bar} style:background-image={gradient} onclick={addAt} role="presentation" title="Click to add a stop"></div>
  <div class="markers">
    {#each stops as stop, i (i)}
      <button class="marker" class:selected={i === selected} type="button" aria-label="Colour stop {i + 1}" aria-pressed={i === selected} style:left="{stop.t * 100}%" style:--stop={cssRgba(stop.color)}
        onpointerdown={event => markerDown(event, i)} onpointermove={markerMove} onpointerup={markerUp} onpointercancel={markerUp}></button>
    {/each}
  </div>
  <div class="theme-toolbar stop-bar" aria-label="Selected stop">
    <label class="joined-control swatch sq-1" title="Stop colour"><input type="color" value={rgbHex(current.color)} aria-label="Stop colour" oninput={event => pickColor(event.currentTarget.value)} onchange={() => oncommit()} /></label>
    <label class="joined-control bar-input sq-3"><input type="text" value={rgbHex(current.color)} aria-label="Stop colour hex" spellcheck="false"
      onkeydown={event => { keepTyping(event); if (event.key === "Enter") event.currentTarget.blur(); }}
      onchange={event => { if (HEX_COLOR.test(event.currentTarget.value)) { pickColor(event.currentTarget.value); oncommit(); } else event.currentTarget.value = rgbHex(current.color); }} /></label>
    <SliderField value={current.t} min={0} max={1} step={0.001} label="Stop position" onchange={t => setStop({t}, false)} oncommit={() => oncommit()} />
    <button class="icon-button theme-control" type="button" aria-label="Remove stop" title="Remove stop" disabled={stops.length <= MIN_STOPS} onclick={remove}><iconify-icon icon="mdi:minus"></iconify-icon></button>
  </div>
</div>

<style>
  .ramp { display: flex; flex-direction: column; }
  .gradient { height: var(--toolbar-height); cursor: copy; border-bottom: var(--line-width) solid var(--line); background-color: var(--canvas); }
  .markers { position: relative; height: calc(var(--toolbar-height) / 2); background: var(--panel); border-bottom: var(--line-width) solid var(--line); }
  .marker { position: absolute; top: var(--zero); transform: translateX(-50%); width: calc(var(--toolbar-height) / 2); height: var(--full); padding: var(--zero); border: var(--zero); background: transparent; cursor: ew-resize; touch-action: none; }
  .marker::before { content: ""; position: absolute; left: calc(50% - var(--port-size) / 2); top: var(--zero); width: var(--port-size); height: var(--full); background: var(--stop); border: var(--line-width) solid var(--strong-line); box-sizing: border-box; }
  .marker.selected::before { border-color: var(--accent); box-shadow: var(--zero) var(--zero) var(--zero) var(--line-width) var(--accent); }
  .stop-bar { margin-top: var(--zero); }
  .swatch { display: block; padding: var(--zero); }
  .swatch input { display: block; width: var(--full); height: var(--full); padding: var(--zero); border: var(--zero); background: none; cursor: pointer; appearance: none; }
  .swatch input::-webkit-color-swatch-wrapper { padding: var(--zero); }
  .swatch input::-webkit-color-swatch { border: var(--zero); }
</style>
