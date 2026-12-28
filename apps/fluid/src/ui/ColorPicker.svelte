<!--
  ColorPicker — one square button showing a colour chip; it opens an attached panel with a saturation/value square, a
  hue strip, a hex field and palette swatches. onchange(hex, final): final is false while a drag continues.
  Usage: <ColorPicker value={hex} label="Brush colour" palette={PALETTE} onchange={(hex, final) => ...} />
-->
<script>
  import {tick} from "svelte";
  import {anchorPanel, closeOnOutside} from "./anchor.js";
  import {normalizeHex, hexToRgb, rgbToHex, rgbToHsv, hsvToRgb, luminance} from "./color.js";

  // text: a row trigger instead of a square: the text at the left, the hex value and chip at the right
  let {value, label, palette = [], onchange, disabled = false, class: className = "", placement = "bottom-start", text = ""} = $props();

  let open = $state(false);
  let trigger = $state();
  let panel = $state();
  let hsv = $state([0, 0, 0]);  // kept while open, so hue survives dragging through grey
  let hexText = $state("");
  let hexInvalid = $state(false);

  const KEY_STEP = 0.01;  // one arrow press: 1% of saturation or value
  const HUE_STEP = 2;  // degrees per arrow press
  const FAST = 10;  // Shift multiplies the step

  /** Command. Open the panel at the current colour. */
  function show() {
    hsv = rgbToHsv(hexToRgb(value));
    hexText = value;
    hexInvalid = false;
    open = true;
  }

  /**
   * Command. Close the panel.
   *
   * @param {boolean} [restoreFocus=false]
   */
  function hide(restoreFocus = false) {
    open = false;
    if (restoreFocus) trigger?.focus({preventScroll: true});
  }

  $effect(() => {
    if (!open || !panel || !trigger) return;
    const stopAnchor = anchorPanel(trigger, panel, placement);
    const stopClose = closeOnOutside(() => [trigger, panel], hide);
    tick().then(() => panel?.querySelector(".sv")?.focus({preventScroll: true}));
    return () => { stopAnchor(); stopClose(); };
  });

  /**
   * Command. Set the colour from hsv and report it.
   *
   * @param {number[]} next
   * @param {boolean} final
   */
  function setHsv(next, final) {
    hsv = next;
    const hex = rgbToHex(hsvToRgb(next));
    hexText = hex;
    hexInvalid = false;
    onchange?.(hex, final);
  }

  /**
   * Command. Pointer drag over an area: reports the pointer's fraction across (x) and down (y) the area.
   *
   * @param {PointerEvent} e
   * @param {(fx: number, fy: number, final: boolean) => void} apply
   */
  function drag(e, apply) {
    const area = e.currentTarget;
    area.setPointerCapture(e.pointerId);
    const at = (ev, final) => {
      const r = area.getBoundingClientRect();
      apply(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)), final);
    };
    at(e, false);
    const move = ev => at(ev, false);
    const up = ev => { at(ev, true); area.removeEventListener("pointermove", move); area.removeEventListener("pointerup", up); area.removeEventListener("pointercancel", up); };
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerup", up);
    area.addEventListener("pointercancel", up);
  }

  /**
   * Command. Arrow keys on the saturation/value square.
   *
   * @param {KeyboardEvent} e
   */
  function svKey(e) {
    const step = KEY_STEP * (e.shiftKey ? FAST : 1);
    const delta = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]}[e.key];
    if (!delta) return;
    e.preventDefault();
    setHsv([hsv[0], clamp01(hsv[1] + delta[0]), clamp01(hsv[2] + delta[1])], true);
  }

  /**
   * Command. Arrow keys on the hue strip.
   *
   * @param {KeyboardEvent} e
   */
  function hueKey(e) {
    const step = HUE_STEP * (e.shiftKey ? FAST : 1);
    const delta = {ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step}[e.key];
    if (delta === undefined) return;
    e.preventDefault();
    setHsv([(hsv[0] + delta + 360) % 360, hsv[1], hsv[2]], true);
  }

  /** Command. Apply the typed hex colour, or mark it invalid. */
  function applyHex() {
    const hex = normalizeHex(hexText);
    hexInvalid = !hex;
    if (!hex) return;
    hsv = rgbToHsv(hexToRgb(hex));
    hexText = hex;
    onchange?.(hex, true);
  }

  /**
   * Command. Pick a palette swatch.
   *
   * @param {string} hex
   */
  function pick(hex) {
    hsv = rgbToHsv(hexToRgb(hex));
    hexText = hex;
    hexInvalid = false;
    onchange?.(hex, true);
  }

  /**
   * Pure function. Clamp to [0, 1].
   *
   * @param {number} x
   * @returns {number}
   *
   * @example clamp01(1.4) // 1
   */
  function clamp01(x) { return Math.min(1, Math.max(0, x)); }
</script>

<button bind:this={trigger} class="theme-control color-trigger {text ? '' : 'icon-button'} {className}" class:dd-open={open} type="button" aria-label={text ? undefined : label} aria-haspopup="dialog" aria-expanded={open}
  {disabled} onclick={() => open ? hide() : show()}>{#if text}<span class="trigger-text">{text}</span><span class="trigger-value">{value}</span>{/if}<span class="chip" style:background={value}></span></button>

{#if open}
  <div bind:this={panel} class="color-panel theme-dialog theme-menu" role="dialog" aria-label={label}>
    <div class="sv" role="slider" tabindex="0" aria-label="Saturation and brightness" aria-valuenow={Math.round(hsv[1] * 100)} aria-valuetext={`saturation ${Math.round(hsv[1] * 100)}%, brightness ${Math.round(hsv[2] * 100)}%`}
      style:--hue={`hsl(${hsv[0]} 100% 50%)`} onpointerdown={e => drag(e, (fx, fy, final) => setHsv([hsv[0], fx, 1 - fy], final))} onkeydown={svKey}>
      <span class="sv-thumb" style:left={`${hsv[1] * 100}%`} style:top={`${(1 - hsv[2]) * 100}%`} style:background={value}></span>
    </div>
    <div class="hue" role="slider" tabindex="0" aria-label="Hue" aria-valuemin="0" aria-valuemax="360" aria-valuenow={Math.round(hsv[0])}
      onpointerdown={e => drag(e, (fx, _fy, final) => setHsv([fx * 359.9, hsv[1], hsv[2]], final))} onkeydown={hueKey}>
      <span class="hue-thumb" style:left={`${hsv[0] / 360 * 100}%`}></span>
    </div>
    <label class="hex" class:invalid={hexInvalid}><span>Hex</span>
      <input bind:value={hexText} aria-label="Hex colour" aria-invalid={hexInvalid} spellcheck="false" autocomplete="off"
        onkeydown={e => { if (e.key === "Enter") { e.preventDefault(); applyHex(); } }} onblur={applyHex} /></label>
    {#if palette.length}
      <div class="swatches" role="group" aria-label="Palette">
        {#each palette as hex}
          <button type="button" class="swatch" style:background={hex} aria-label={hex} aria-pressed={hex === value} data-tooltip-none
            style:--mark={luminance(hex) > 0.4 ? "#000000" : "#ffffff"} onclick={() => pick(hex)}>
            {#if hex === value}<iconify-icon icon="mdi:check" aria-hidden="true"></iconify-icon>{/if}
          </button>
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .color-panel {
    --picker-columns: 6;  /* the panel is six squares wide: the palette's twelve swatches fill two rows */
    --sv-height: calc(4 * var(--toolbar-step));  /* the saturation/value square: four squares tall, big enough to aim */
    --hue-height: calc(var(--toolbar-height) / 2);  /* half a square: a strip, not a control */
    --thumb-size: calc(var(--toolbar-height) / 3);
    position: fixed; visibility: hidden; z-index: var(--overlay-z-index); margin: var(--zero);
    width: calc(var(--picker-columns) * var(--toolbar-step) + var(--line-width));
    padding: var(--zero); background: var(--raised); color: var(--text); border: var(--line-width) solid var(--strong-line); border-radius: var(--zero);  /* the open trigger's outline colour: trigger and panel read as one shape */
    display: flex; flex-direction: column;
  }
  .sv, .hue { position: relative; touch-action: none; cursor: crosshair; outline: none; flex: none; overflow: hidden; border-bottom: var(--line-width) solid var(--line); }  /* a thumb at an edge is cut by its area, never drawn over the panel frame */
  .sv { height: var(--sv-height); background: linear-gradient(to top, #000000, transparent), linear-gradient(to right, #ffffff, var(--hue)); }
  .hue { height: var(--hue-height); background: linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000); }
  .sv:focus, .hue:focus { box-shadow: inset 0 0 0 var(--line-width) var(--accent); }  /* keyboard target shown on all four edges */
  .sv-thumb { position: absolute; width: var(--thumb-size); height: var(--thumb-size); transform: translate(-50%, -50%); border-radius: 50%; pointer-events: none;
    box-shadow: 0 0 0 var(--line-width) #000000, inset 0 0 0 var(--line-width) #ffffff; }  /* white ring inside a black one: visible on any colour */
  .hue-thumb { position: absolute; top: var(--zero); bottom: var(--zero); width: var(--line-width); transform: translateX(-50%); pointer-events: none;
    background: #ffffff; box-shadow: 0 0 0 var(--line-width) #000000; }
  .hex { display: flex; align-items: center; gap: var(--space-small); height: var(--row-height); padding: var(--zero) var(--text-inset); border-bottom: var(--line-width) solid var(--line);
    color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); font-family: var(--font-label); }
  .hex input { flex: 1; min-width: var(--zero); height: var(--full); border: var(--zero); outline: none; background: transparent; color: var(--text);
    font-family: var(--font-code); font-size: var(--font-size-normal); text-transform: none; text-align: right; }
  .hex:focus-within { box-shadow: inset 0 calc(-1 * var(--line-width)) var(--accent); }
  .hex.invalid input { color: var(--color-error); }
  .swatches { display: grid; grid-template-columns: repeat(var(--picker-columns), 1fr); gap: var(--line-width); background: var(--line); }
  .color-panel > :last-child { border-bottom: var(--zero); }  /* the panel's own frame is the last line */
  .swatch { height: calc(var(--toolbar-step) - var(--line-width)); border: var(--zero); padding: var(--zero); cursor: pointer; display: grid; place-items: center; color: var(--mark); outline: none; }
  .swatch:is(:hover, :focus) { box-shadow: inset 0 0 0 var(--line-width) var(--text), inset 0 0 0 calc(2 * var(--line-width)) var(--raised); }  /* a ring all round, inside its cell */
  .swatch iconify-icon { transform: none; }
  .chip { width: calc(var(--toolbar-height) - 2 * var(--swatch-inset)); height: calc(var(--toolbar-height) - 2 * var(--swatch-inset)); display: block;
    box-shadow: inset 0 0 0 var(--line-width) color-mix(in srgb, var(--text) 25%, transparent); }  /* a faint edge so a chip of the bar's own colour still reads */
  .color-trigger:disabled .chip { opacity: var(--disabled-ink); }
</style>
