<!--
  Colors > Edit Colors: pick from the basic colours or define a custom one with the hue / saturation field, the
  value slider and the HSL / RGB number fields. Answers {color: "#rrggbb", customs: ["#rrggbb"...]}.
  Inputs (win.args): color, palette (basic colours), customs (the custom-colour slots)
-->
<script>
  import {untrack} from "svelte";
  import DialogFrame from "./DialogFrame.svelte";
  import {hexToRgba, rgbaToHex, rgbToHsv, hsvToRgb, rgbToHsl, hslToRgb, HSL_HUE_STEPS, HSL_SCALE} from "../colors.js";

  let {os, win} = $props();
  const uid = $props.id();
  const FIELD_W = 180, FIELD_H = 140, SLIDER_W = 12;  // hue/saturation field and value slider, in pixels
  const BASIC_COLS = 7, CUSTOM_COLS = 8;

  const {palette} = untrack(() => win.args);
  let customs = $state(untrack(() => [...win.args.customs]));
  let customSlot = $state(0);
  let rgb = $state(untrack(() => hexToRgba(win.args.color).slice(0, 3)));
  let hsv = $state(untrack(() => rgbToHsv(rgb)));
  let slider = $state();

  const hex = $derived(rgbaToHex(rgb));
  const hsl = $derived(rgbToHsl(rgb));

  /** Command. Sets the colour from HSV (the field and slider). */
  function setHsv(next) { hsv = next; rgb = hsvToRgb(next); }

  /** Command. Sets the colour from RGB, keeping the hue when the colour turns grey (so the field marker stays put). */
  function setRgb(next) {
    rgb = next.map(v => Math.max(0, Math.min(255, Math.round(Number(v) || 0))));
    const [h, s, v] = rgbToHsv(rgb);
    hsv = s === 0 ? [hsv[0], hsv[1], v] : [h, s, v];
  }

  /** Command. Sets the colour from the period HSL fields (hue 0-239, saturation and luminance 0-240). */
  function setHsl(next) { setRgb(hslToRgb(next.map(v => Number(v) || 0))); }

  /** Command (draws). Paints the hue / saturation field once: hue left to right, saturation top (full) to bottom. */
  function paintField(canvas) {
    const ctx = canvas.getContext("2d"), image = ctx.createImageData(FIELD_W, FIELD_H);
    for (let y = 0; y < FIELD_H; y++) for (let x = 0; x < FIELD_W; x++) {
      image.data.set([...hsvToRgb([x / FIELD_W * 360, 1 - y / (FIELD_H - 1), 1]), 255], (y * FIELD_W + x) * 4);
    }
    ctx.putImageData(image, 0, 0);
  }

  $effect(() => {  // the value slider shows the current hue and saturation from bright to black
    if (!slider) return;
    const ctx = slider.getContext("2d"), [h, s] = hsv;
    for (let y = 0; y < FIELD_H; y++) { ctx.fillStyle = rgbaToHex(hsvToRgb([h, s, 1 - y / (FIELD_H - 1)])); ctx.fillRect(0, y, SLIDER_W, 1); }
  });

  /** Command. Follows a press and drag on the field or slider, calling at(fx, fy) with the position as 0-1 fractions. */
  function drag(event, at) {
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const follow = e => {
      const box = target.getBoundingClientRect();
      at(Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)), Math.max(0, Math.min(1, (e.clientY - box.top) / box.height)));
    };
    follow(event);
    target.onpointermove = follow;
    target.onpointerup = () => { target.onpointermove = target.onpointerup = null; };
  }

  /** Command. Puts the current colour in the next custom slot. */
  function addCustom() {
    customs[customSlot] = hex;
    customSlot = (customSlot + 1) % customs.length;
  }
</script>

<DialogFrame {os} {win} value={() => ({color: hex, customs: [...customs]})}>
  <div class="cols">
    <div class="left">
      <span>Basic colors:</span>
      <div class="swatches" style="--cols:{BASIC_COLS}">
        {#each palette as colour}
          <button type="button" class={["swatch", {sel: colour === hex}]} style="background:{colour}" aria-label="Basic color {colour}" onclick={() => setRgb(hexToRgba(colour).slice(0, 3))}></button>
        {/each}
      </div>
      <span>Custom colors:</span>
      <div class="swatches" style="--cols:{CUSTOM_COLS}">
        {#each customs as colour, i}
          <button type="button" class={["swatch", {sel: i === customSlot}]} style="background:{colour}" aria-label="Custom color {i + 1}"
            onclick={() => { customSlot = i; setRgb(hexToRgba(colour).slice(0, 3)); }}></button>
        {/each}
      </div>
      <button type="button" class="r-btn" onclick={addCustom}>Add to Custom Colors</button>
    </div>
    <div class="right">
      <div class="pickers">
        <div class="field-wrap r-sunken">
          <canvas class="field" width={FIELD_W} height={FIELD_H} {@attach paintField} aria-label="Hue and saturation"
            onpointerdown={event => drag(event, (fx, fy) => setHsv([fx * 359.99, 1 - fy, hsv[2]]))}></canvas>
          <span class="cross" style="left:{hsv[0] / 360 * FIELD_W}px;top:{(1 - hsv[1]) * (FIELD_H - 1)}px" aria-hidden="true"></span>
        </div>
        <div class="slider-wrap">
          <canvas class="slider r-sunken" width={SLIDER_W} height={FIELD_H} bind:this={slider} aria-label="Value"
            onpointerdown={event => drag(event, (fx, fy) => setHsv([hsv[0], hsv[1], 1 - fy]))}></canvas>
          <span class="arrow" style="top:{(1 - hsv[2]) * (FIELD_H - 1)}px" aria-hidden="true"></span>
        </div>
      </div>
      <div class="numbers">
        <div class="preview r-sunken" style="background:{hex}" aria-label="Color {hex}"></div>
        <div class="grid">
          {#each ["Hue", "Sat", "Lum"] as name, i}
            <label for="{uid}-hsl{i}">{name}:</label>
            <input id="{uid}-hsl{i}" class="r-field num" type="number" min="0" max={i === 0 ? HSL_HUE_STEPS - 1 : HSL_SCALE} value={hsl[i]}
              onchange={event => setHsl(hsl.map((v, k) => k === i ? event.currentTarget.value : v))} />
          {/each}
        </div>
        <div class="grid">
          {#each ["Red", "Green", "Blue"] as name, i}
            <label for="{uid}-rgb{i}">{name}:</label>
            <input id="{uid}-rgb{i}" class="r-field num" type="number" min="0" max="255" value={rgb[i]}
              onchange={event => setRgb(rgb.map((v, k) => k === i ? event.currentTarget.value : v))} />
          {/each}
        </div>
      </div>
    </div>
  </div>
</DialogFrame>

<style>
  .cols { --gap: 10px; --swatch: 18px; --num-w: 44px; --preview-w: 44px; --cross: 9px; --arrow: 5px;
    display: flex; gap: var(--gap); }
  .left, .right { display: flex; flex-direction: column; gap: calc(var(--gap) / 2); }
  .swatches { --swatch-gap: 2px; display: grid; grid-template-columns: repeat(var(--cols), var(--swatch)); grid-auto-rows: var(--swatch); gap: var(--swatch-gap); }
  .swatch { border: 0; padding: 0; box-shadow: var(--r-bevel-in); }
  .swatch.sel { outline: 1px dotted var(--r-text); outline-offset: 1px; }
  .pickers { display: flex; gap: var(--gap); }
  .field-wrap { position: relative; padding: 2px; line-height: 0; overflow: hidden; }
  .field, .slider { display: block; cursor: crosshair; }
  .slider { padding: 2px; box-sizing: content-box; }
  .cross { position: absolute; width: var(--cross); height: var(--cross); margin: calc(var(--cross) / -2 + 2px) 0 0 calc(var(--cross) / -2 + 2px); pointer-events: none;
    background: linear-gradient(#000, #000) center / 100% 1px no-repeat, linear-gradient(#000, #000) center / 1px 100% no-repeat; }
  .slider-wrap { position: relative; padding-right: calc(var(--arrow) + 2px); }
  .arrow { position: absolute; right: 0; margin-top: calc(2px - var(--arrow)); width: 0; height: 0; pointer-events: none;
    border: var(--arrow) solid transparent; border-right-color: var(--r-text); border-left: 0; }
  .numbers { display: flex; gap: var(--gap); align-items: flex-start; }
  .preview { width: var(--preview-w); height: var(--preview-w); flex: none; }
  .grid { --row-gap: 4px; --col-gap: 6px; display: grid; grid-template-columns: auto var(--num-w); gap: var(--row-gap) var(--col-gap); align-items: center; }
  .num { width: var(--num-w); }
</style>
