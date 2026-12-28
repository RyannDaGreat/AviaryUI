<!--
  Colour picker dialog: a saturation/value square, hue and opacity strips, a hex field and red/green/blue/opacity fields.
  Registers as refs.dialogs.color; open("primary" | "secondary" | {palette: index}). The primary and secondary colours
  change live while the user drags; Cancel puts the old colour back. A palette entry changes only on OK (one undo step).
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import FormRow from "./FormRow.svelte";
  import {refs, ed} from "../lib/app.svelte.js";
  import {hexToPixel, pixelToHex, pack, unpack, rgbToHsv, hsvToRgb} from "../lib/color.js";

  const PERCENT = 100;
  const BYTE = 255;
  const HUE_DEGREES = 360;
  const HEX_DIGITS = /^#?([0-9a-f]{6}|[0-9a-f]{8})$/i;

  let modal, svCanvas = $state(), hueCanvas = $state(), alphaCanvas = $state();
  let target = $state("primary");  // "primary" | "secondary" | {palette: index}
  let original = 0;  // the colour when the dialog opened (a pixel)
  let hue = $state(0), sat = $state(1), val = $state(1), alpha = $state(BYTE);
  let hexText = $state("");
  let confirmed = false;

  const rgb = $derived(hsvToRgb(hue, sat, val));
  const pixel = $derived(pack(...rgb, alpha));
  const label = $derived(typeof target === "object" ? `Palette colour ${target.palette + 1}` : target === "primary" ? "Primary colour" : "Secondary colour");

  refs.dialogs.color = {open(which = "primary") {
    target = which;
    original = typeof which === "object" ? hexToPixel(ed.doc.palette[which.palette]) : which === "primary" ? ed.primary : ed.secondary;
    load(original);
    confirmed = false;
    modal.open();
    requestAnimationFrame(drawAll);
  }};

  /** Command. Set the picker state from a pixel. */
  function load(color) {
    const [r, g, b, a] = unpack(color);
    const [h, s, v] = rgbToHsv(r, g, b);
    // A grey or black colour has no hue of its own: keep the hue the user was on, so the strip does not jump to red.
    if (s > 0 && v > 0) hue = h;
    sat = s;
    val = v;
    alpha = a;
    hexText = pixelToHex(color);
  }

  /** Command. Send the colour to its target (live for primary and secondary) and refresh the hex text. */
  function publish() {
    hexText = pixelToHex(pixel);
    if (target === "primary") ed.primary = pixel;
    else if (target === "secondary") ed.secondary = pixel;
    drawAll();
  }

  /** Command. Draw the saturation/value square, the hue strip and the opacity strip. */
  function drawAll() {
    if (!svCanvas) return;
    const fit = canvas => { const box = canvas.getBoundingClientRect(); canvas.width = Math.round(box.width); canvas.height = Math.round(box.height); return canvas.getContext("2d"); };
    let ctx = fit(svCanvas);
    const {width, height} = svCanvas;
    ctx.fillStyle = `hsl(${hue} 100% 50%)`;
    ctx.fillRect(0, 0, width, height);
    let gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, "#fff");
    gradient.addColorStop(1, "#fff0");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, "#0000");
    gradient.addColorStop(1, "#000");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx = fit(hueCanvas);
    gradient = ctx.createLinearGradient(0, 0, hueCanvas.width, 0);
    for (let step = 0; step <= 6; step++) gradient.addColorStop(step / 6, `hsl(${step * 60} 100% 50%)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, hueCanvas.width, hueCanvas.height);
    ctx = fit(alphaCanvas);
    const cell = alphaCanvas.height / 2;
    for (let x = 0; x < alphaCanvas.width; x += cell) for (let y = 0; y < 2; y++) {
      ctx.fillStyle = ((x / cell) + y) % 2 ? "#999" : "#ddd";
      ctx.fillRect(x, y * cell, cell, cell);
    }
    gradient = ctx.createLinearGradient(0, 0, alphaCanvas.width, 0);
    gradient.addColorStop(0, `rgb(${rgb.join(" ")} / 0)`);
    gradient.addColorStop(1, `rgb(${rgb.join(" ")})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, alphaCanvas.width, alphaCanvas.height);
  }

  $effect(() => { void [hue, rgb.join()]; drawAll(); });

  /** Pure function. A pointer position as a fraction 0..1 of an element's box, clamped. */
  const fraction = (event, box) => [Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)), Math.max(0, Math.min(1, (event.clientY - box.top) / box.height))];

  /** Command. Start a drag on a picker area; `apply(fx, fy)` receives fractions on every move. */
  function drag(apply) {
    return event => {
      const element = event.currentTarget, box = element.getBoundingClientRect();
      element.setPointerCapture(event.pointerId);
      apply(...fraction(event, box));
      publish();
      const move = e => { apply(...fraction(e, box)); publish(); };
      const end = () => { element.removeEventListener("pointermove", move); element.removeEventListener("pointerup", end); element.removeEventListener("pointercancel", end); };
      element.addEventListener("pointermove", move);
      element.addEventListener("pointerup", end);
      element.addEventListener("pointercancel", end);
    };
  }
  const dragSV = drag((fx, fy) => { sat = fx; val = 1 - fy; });
  const dragHue = drag(fx => { hue = Math.min(fx * HUE_DEGREES, HUE_DEGREES - 1); });
  const dragAlpha = drag(fx => { alpha = Math.round(fx * BYTE); });

  /** Command. Keyboard control of a picker area: arrows move by one step (Shift: ten). */
  function nudge(event, dx, dy) {
    const step = event.shiftKey ? 10 : 1;
    const key = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]}[event.key];
    if (!key) return;
    event.preventDefault();
    dx(key[0] * step);
    dy(key[1] * step);
    publish();
  }

  /** Command. A channel field changed (0..255): set that channel and refresh. */
  function setChannel(index, text) {
    const value = Math.max(0, Math.min(BYTE, Math.round(Number(text))));
    if (Number.isNaN(value)) return;
    const next = [...rgb];
    if (index < 3) {
      next[index] = value;
      const [h, s, v] = rgbToHsv(...next);
      if (s > 0 && v > 0) hue = h;
      sat = s;
      val = v;
    } else alpha = value;
    publish();
  }

  /** Command. The hex field was edited: a valid colour updates the picker; anything else restores the text. */
  function commitHex() {
    if (!HEX_DIGITS.test(hexText.trim())) { hexText = pixelToHex(pixel); return; }
    load(hexToPixel(hexText));
    publish();
  }

  /** Command. OK: keep the colour (a palette entry is written now, as one undo step). */
  function accept() {
    confirmed = true;
    if (typeof target === "object") {
      const palette = [...ed.doc.palette];
      palette[target.palette] = pixelToHex(pack(...rgb, BYTE));
      ed.doc.setPalette(palette, "Edit colour");
    }
    modal.close();
  }

  /** Command. Closing without OK restores the old primary or secondary colour. */
  function closed() {
    if (confirmed) return;
    if (target === "primary") ed.primary = original;
    else if (target === "secondary") ed.secondary = original;
  }
</script>

<Modal bind:this={modal} title={label} class="fit" onclose={closed}>
  <div class="picker">
    <div class="area">
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <canvas class="sv" bind:this={svCanvas} role="slider" tabindex="0" aria-label="Saturation and brightness" aria-valuetext="{Math.round(sat * PERCENT)}% saturation, {Math.round(val * PERCENT)}% brightness"
      aria-valuenow={Math.round(sat * PERCENT)} onpointerdown={dragSV} onkeydown={event => nudge(event, d => (sat = Math.max(0, Math.min(1, sat + d / PERCENT))), d => (val = Math.max(0, Math.min(1, val + d / PERCENT))))}></canvas>
    <span class="mark sv-mark" style:left="{sat * PERCENT}%" style:top="{(1 - val) * PERCENT}%"></span>
    </div>
    <div class="area">
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <canvas class="strip" bind:this={hueCanvas} role="slider" tabindex="0" aria-label="Hue" aria-valuemin="0" aria-valuemax="359" aria-valuenow={Math.round(hue)}
      onpointerdown={dragHue} onkeydown={event => nudge(event, d => (hue = (hue + d + HUE_DEGREES) % HUE_DEGREES), () => {})}></canvas>
    <span class="mark strip-mark" style:left="{(hue / HUE_DEGREES) * PERCENT}%"></span>
    </div>
    <div class="area">
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <canvas class="strip" bind:this={alphaCanvas} role="slider" tabindex="0" aria-label="Opacity" aria-valuemin="0" aria-valuemax="255" aria-valuenow={alpha}
      onpointerdown={dragAlpha} onkeydown={event => nudge(event, d => (alpha = Math.max(0, Math.min(BYTE, alpha + d))), () => {})}></canvas>
    <span class="mark strip-mark" style:left="{(alpha / BYTE) * PERCENT}%"></span>
    </div>
  </div>
  <div class="rows">
    <FormRow label="Hex" squares={2}>
      <label class="joined-control bar-input sq-6"><input type="text" aria-label="Hex colour" bind:value={hexText} onchange={commitHex} onkeydown={event => event.key === "Enter" && (event.preventDefault(), commitHex())} spellcheck="false" /></label>
    </FormRow>
    <div class="theme-toolbar framed" role="group" aria-label="Channels">
      {#each ["R", "G", "B", "A"] as channel, index}
        <label class="joined-control bar-input sq-2"><span>{channel}</span><input type="number" min="0" max="255" aria-label={["Red", "Green", "Blue", "Opacity"][index]}
          value={index < 3 ? rgb[index] : alpha} onchange={event => setChannel(index, event.currentTarget.value)} /></label>
      {/each}
    </div>
  </div>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={accept}>OK</button>{/snippet}
</Modal>

<style>
  .picker { width: var(--menu-width); display: grid; gap: var(--space-small); margin-bottom: var(--space-medium); --sv-squares: 5; }  /* the saturation/value square is five bar squares tall */
  .area { position: relative; }
  canvas { display: block; width: var(--full); cursor: crosshair; touch-action: none; border: var(--line-width) solid var(--line); outline: none; }
  canvas:focus { border-color: var(--strong-line); }
  .sv { height: calc(var(--sv-squares) * var(--toolbar-step)); }
  .strip { height: calc(var(--toolbar-height) / 2); }
  .mark { position: absolute; pointer-events: none; box-shadow: 0 0 0 var(--line-width) var(--background); border: var(--line-width) solid var(--text); }
  .sv-mark { width: var(--icon-size); height: var(--icon-size); border-radius: 50%; transform: translate(-50%, -50%); margin: var(--line-width); }
  .strip-mark { top: var(--zero); width: var(--space-small); height: var(--full); transform: translateX(-50%); }
</style>
