<!--
  ColorDialog: pick the foreground or background colour. A saturation/value square, a hue slider, red/green/blue sliders and
  a hex field. The colour changes as you pick; Cancel (or Escape) puts the old colour back.
-->
<script>
  import {untrack} from "svelte";
  import Dialog from "./Dialog.svelte";
  import Slider from "../Slider.svelte";
  import {app} from "../../state/app.svelte.js";
  import {hexToRgb, hsvToRgb, rgbToHex, rgbToHsv} from "../../engine/color.js";

  let {target} = $props();
  const original = untrack(() => app[target]);  // the dialog is made fresh for each colour
  const CHANNELS = [{key: "r", label: "Red"}, {key: "g", label: "Green"}, {key: "b", label: "Blue"}];
  let dialog, square = $state(), applied = false;
  let hsv = $state(rgbToHsv(hexToRgb(original))), hex = $state(original);
  let rgb = $derived(hsvToRgb(hsv));

  /** Command. Set the colour from HSV: the hex field, the stored colour and the sliders follow. */
  function setHsv(next) {
    hsv = next;
    hex = rgbToHex(hsvToRgb(next));
    app[target] = hex;
  }
  /** Command. Set the colour from RGB, keeping the hue when the colour is grey (RGB has no hue there). */
  function setRgb(next) {
    const from = rgbToHsv(next);
    setHsv({h: from.s === 0 ? hsv.h : from.h, s: from.s, v: from.v});
  }
  /** Command. Accept the hex field when it holds a complete colour. */
  function typedHex(value) {
    hex = value;
    if (/^#?[0-9a-f]{6}$/i.test(value.trim())) setRgb(hexToRgb(value.trim().replace(/^#?/, "#")));
  }
  /** Command. Pick saturation and value from the pointer's place in the square while the button is down. */
  function aim(event) {
    if (!(event.buttons & 1)) return;
    const box = square.getBoundingClientRect();
    setHsv({...hsv, s: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)), v: Math.min(1, Math.max(0, 1 - (event.clientY - box.top) / box.height))});
  }
  /** Command. Keep the colour and close. */
  function accept() { applied = true; dialog.done(); }
  /** Command. Restore the old colour unless the dialog was accepted. */
  function onclose() { if (!applied) app[target] = original; }
</script>

<Dialog bind:this={dialog} title={target === "fg" ? "Foreground colour" : "Background colour"} {onclose}>
  <!-- svelte-ignore a11y_no_static_element_interactions (a pointing surface; the sliders and the hex field below do the same by keyboard) -->
  <div class="square" bind:this={square} style:--hue={`hsl(${hsv.h} 100% 50%)`} onpointerdown={event => { event.currentTarget.setPointerCapture(event.pointerId); aim(event); }} onpointermove={aim}>
    <span class="knob" style:left={`${hsv.s * 100}%`} style:top={`${(1 - hsv.v) * 100}%`}></span>
  </div>
  <div class="fields">
    <div class="theme-toolbar framed"><Slider label="Hue" value={Math.round(hsv.h)} min={0} max={360} step={1} unit="°" class="bar-fill" oninput={value => setHsv({...hsv, h: value})} /></div>
    {#each CHANNELS as channel (channel.key)}
      <div class="theme-toolbar framed"><Slider label={channel.label} value={rgb[channel.key]} min={0} max={255} step={1} class="bar-fill" oninput={value => setRgb({...rgb, [channel.key]: value})} /></div>
    {/each}
    <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Hex</span><label class="joined-control bar-input bar-fill"><input type="text" value={hex} aria-label="Hex colour" oninput={event => typedHex(event.currentTarget.value)} onkeydown={event => event.key === "Enter" && accept()} /></label>
      <span class="swatch joined-control sq-2" style:--chip={original} title="Before"></span><span class="swatch joined-control sq-2" style:--chip={hex} title="Now"></span></div>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" onclick={accept}>OK</button>{/snippet}
</Dialog>

<style>
  .square { position: relative; width: var(--form-width); max-width: var(--full); height: var(--picker-height); margin-bottom: var(--space-medium); cursor: crosshair; touch-action: none; border: var(--line-width) solid var(--line);
    background: linear-gradient(to top, #000000, transparent), linear-gradient(to right, #ffffff, var(--hue)); }  /* the saturation/value square is always these colours, in every theme */
  .knob { position: absolute; width: var(--handle-size); height: var(--handle-size); margin: calc(var(--handle-size) / -2) var(--zero) var(--zero) calc(var(--handle-size) / -2); border: var(--line-width) solid var(--overlay-halo); outline: var(--line-width) solid var(--overlay-ink); border-radius: var(--full); pointer-events: none; }
  .swatch { background: var(--chip); }
</style>
