<!--
  ColorField — a colour value cell: a swatch and its hex code. Pressing it opens a picker attached below it (above when
  there is no room; never shifted): a saturation/value plane, a hue strip, the hex code and an eyedropper where the
  browser has one. Drags preview; releasing commits one undo step.
-->
<script>
  import {tick} from "svelte";
  import {autoUpdate, computePosition, flip, offset} from "@floating-ui/dom";
  import {hsvToRgb, rgbToHsv, rgbToHex, hexToRgb, cssRgb} from "./color.js";
  import {setStatus} from "../../store.svelte.js";

  let {value, label, onpreview, oncommit, extraClass = ""} = $props();
  let open = $state(false), cell = $state(), panel = $state(), placement = $state("bottom");
  let hsv = $state([0, 0, 0]);  // kept while open, so the hue survives dragging through grey
  let hexText = $state("");
  let dragging = null;  // "plane" | "hue" while a drag runs
  const hasEyeDropper = typeof window !== "undefined" && "EyeDropper" in window;

  const hex = $derived(rgbToHex(value ?? [0, 0, 0]));

  /** Command. Opens the picker from the current colour. */
  function openPicker() {
    hsv = rgbToHsv(value);
    hexText = hex;
    open = true;
  }

  /** Command. Closes the picker; focus returns to the field. */
  function close(restore = true) {
    open = false;
    if (restore) cell?.focus({preventScroll: true});
  }

  $effect(() => {
    if (!open || !panel) return;
    let cleanup, disposed = false;
    tick().then(() => {
      if (disposed) return;
      const line = parseFloat(getComputedStyle(cell).getPropertyValue("--line-width"));
      cleanup = autoUpdate(cell, panel, async () => {
        const position = await computePosition(cell, panel, {placement: "bottom-start", strategy: "fixed",
          middleware: [offset(-line), flip({fallbackPlacements: ["top-start", "bottom-end", "top-end"], padding: {top: 0, bottom: 0, left: 0, right: 0}})]});
        if (disposed) return;
        Object.assign(panel.style, {left: `${position.x}px`, top: `${position.y}px`, visibility: "visible"});
        placement = position.placement;
      });
    });
    const outside = event => { if (!panel.contains(event.target) && !cell.contains(event.target)) close(false); };
    document.addEventListener("pointerdown", outside, true);
    return () => { disposed = true; cleanup?.(); document.removeEventListener("pointerdown", outside, true); };
  });

  /**
   * Pure function. Fraction 0..1 of a pointer across an element's box on each axis (outside positions stay at the edge:
   * a colour has no saturation past full).
   *
   * @param {{clientX: number, clientY: number}} event
   * @param {{left: number, top: number, width: number, height: number}} box
   * @returns {number[]} [x, y]
   *
   * @example fraction({clientX: 50, clientY: 0}, {left: 0, top: 0, width: 100, height: 10}) // [0.5, 0]
   */
  function fraction(event, box) {
    const clamp01 = v => Math.min(1, Math.max(0, v));
    return [clamp01((event.clientX - box.left) / box.width), clamp01((event.clientY - box.top) / box.height)];
  }

  /** Command. Applies the pointer position of a plane or hue drag. */
  function dragTo(event, kind, element) {
    const [x, y] = fraction(event, element.getBoundingClientRect());
    hsv = kind === "plane" ? [hsv[0], x, 1 - y] : [x * 360, hsv[1], hsv[2]];
    hexText = rgbToHex(hsvToRgb(...hsv));
    onpreview(hsvToRgb(...hsv));
  }

  /** Command. Starts a plane or hue drag. */
  function down(event, kind) {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging = kind;
    dragTo(event, kind, event.currentTarget);
  }

  /** Command. Ends a drag with one commit. */
  function up(event) {
    if (!dragging) return;
    dragging = null;
    oncommit(hsvToRgb(...hsv));
  }

  /** Command. Commits a typed hex code; anything else is reported and left for fixing. */
  function commitHex() {
    const rgb = hexToRgb(hexText);
    if (!rgb) { setStatus(`"${hexText}" is not a hex colour`); return; }
    hsv = rgbToHsv(rgb);
    oncommit(rgb);
  }

  /** Command. Picks a colour from anywhere on screen (browsers with the EyeDropper API). */
  async function pickFromScreen() {
    const result = await new window.EyeDropper().open().catch(error => {
      if (error.name !== "AbortError") setStatus(`Eyedropper: ${error.message}`);  // Escape aborts: not a failure
      return null;
    });
    if (!result) return;
    const rgb = hexToRgb(result.sRGBHex);
    hsv = rgbToHsv(rgb);
    hexText = rgbToHex(rgb);
    oncommit(rgb);
  }

  /** Command. Escape closes the picker. */
  function panelKey(event) {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
  }
</script>

<button bind:this={cell} type="button" class="pcell hot pcolor {extraClass}" class:open aria-label={label} aria-expanded={open} aria-haspopup="dialog" onclick={() => open ? close() : openPicker()}>
  <span class="swatch" style:background={cssRgb(value ?? [0, 0, 0])}></span>
  <span class="hex">{hex}</span>
</button>

{#if open}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions (Escape closes the picker from any control in it) -->
  <div bind:this={panel} class="picker theme-dialog" class:above={placement.startsWith("top")} role="dialog" aria-label="{label} picker" tabindex="-1" onkeydown={panelKey}>
    <div class="plane" role="slider" aria-label="Saturation and value" aria-valuenow={Math.round(hsv[1] * 100)} tabindex="0"
      style:--hue-colour={cssRgb(hsvToRgb(hsv[0], 1, 1))}
      onpointerdown={event => down(event, "plane")} onpointermove={event => dragging === "plane" && dragTo(event, "plane", event.currentTarget)} onpointerup={up}>
      <span class="ring" style:left="{hsv[1] * 100}%" style:top="{(1 - hsv[2]) * 100}%"></span>
    </div>
    <div class="hue" role="slider" aria-label="Hue" aria-valuenow={Math.round(hsv[0])} tabindex="0"
      onpointerdown={event => down(event, "hue")} onpointermove={event => dragging === "hue" && dragTo(event, "hue", event.currentTarget)} onpointerup={up}>
      <span class="hue-mark" style:left="{hsv[0] / 360 * 100}%"></span>
    </div>
    <div class="row">
      <span class="now" style:background={cssRgb(hsvToRgb(...hsv))}></span>
      <input class="hex-input" bind:value={hexText} aria-label="Hex colour" spellcheck="false" onkeydown={event => { if (event.key === "Enter") { event.preventDefault(); commitHex(); } }} onblur={commitHex} />
      {#if hasEyeDropper}<button class="pick theme-control" type="button" aria-label="Eyedropper" onclick={pickFromScreen}><iconify-icon icon="mdi:eyedropper-variant"></iconify-icon></button>{/if}
    </div>
  </div>
{/if}

<style>
  .pcolor { justify-content: flex-start; gap: var(--zero); }
  .swatch { align-self: stretch; width: var(--pg-cell); flex: none; border-right: var(--line-width) solid var(--line); }
  .hex { flex: 1; text-align: right; padding: var(--zero) var(--text-inset); font-family: var(--font-code); font-size: var(--font-size-normal); letter-spacing: normal; text-transform: uppercase; }

  .picker {
    --picker-width: calc(7 * var(--toolbar-step) + var(--line-width));  /* seven squares: a plane wide enough to place a colour precisely */
    --picker-plane-height: calc(4 * var(--toolbar-step));
    --picker-strip-height: calc(var(--toolbar-height) / 2);
    --picker-row-height: var(--row-height);
    --picker-ring: calc(var(--toolbar-height) / 4);
    position: fixed; z-index: var(--overlay-z-index); visibility: hidden; width: var(--picker-width); display: flex; flex-direction: column;
    background: var(--raised); border: var(--line-width) solid var(--strong-line); border-radius: var(--zero); padding: var(--zero); outline: none;
  }
  .plane { position: relative; height: var(--picker-plane-height); cursor: crosshair; touch-action: none; outline: none;
    background: linear-gradient(to top, black, transparent), linear-gradient(to right, white, var(--hue-colour)); }
  .ring { position: absolute; width: var(--picker-ring); height: var(--picker-ring); transform: translate(-50%, -50%); border: var(--line-width) solid white; border-radius: 50%; box-shadow: 0 0 0 var(--line-width) black; pointer-events: none; }
  .hue { position: relative; height: var(--picker-strip-height); border-top: var(--line-width) solid var(--strong-line); cursor: ew-resize; touch-action: none; outline: none;
    background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }  /* the hue circle itself: these are the six primaries, not theme colours */
  .hue-mark { position: absolute; top: var(--zero); bottom: var(--zero); width: var(--line-width); transform: translateX(-50%); background: white; box-shadow: 0 0 0 var(--line-width) black; pointer-events: none; }
  .row { display: flex; height: var(--picker-row-height); border-top: var(--line-width) solid var(--strong-line); }
  .now { width: var(--picker-row-height); flex: none; border-right: var(--line-width) solid var(--line); }
  .hex-input { flex: 1; min-width: var(--zero); border: var(--zero); outline: none; background: transparent; color: var(--text); padding: var(--zero) var(--text-inset); font-family: var(--font-code); font-size: var(--font-size-normal); letter-spacing: normal; text-transform: uppercase; }
  .hex-input:focus { background: var(--panel); }
  :global(:root body) .picker .pick { width: var(--picker-row-height); height: var(--full); justify-content: center; padding: var(--zero); border: var(--zero); border-left: var(--line-width) solid var(--line); border-radius: var(--zero); }
  :global(:root body) .picker .pick:hover { background: var(--hover); border-left-color: var(--strong-line); }  /* the picker frame and the row line are already strong on its other three edges */
</style>
