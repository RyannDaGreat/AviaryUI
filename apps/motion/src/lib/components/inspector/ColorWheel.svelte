<!--
  ColorWheel — one grading wheel of the clip's first grade effect (Lift, Gamma, Gain or Offset), Resolve-style: a header
  bar (name, reset), the wheel (hue ring, tinted disc, crosshair, puck), the R G B result of wheel plus master with the
  wheel's key diamond, and the master slider with its own diamond. Drag anywhere on the wheel to push the puck (relative,
  Shift fine); double-click resets the colour. The master scrubs like any number field. Offset has no master parameter:
  its slider moves the grey part of the offset itself. The grade effect is created by the first edit (one undo step).
  Usage: <ColorWheel clipId={id} key="lift" label="Lift" masterKey="liftY" />
-->
<script>
  import {onMount} from "svelte";
  import {cancelPreview} from "../../store.svelte.js";
  import NumberField from "./NumberField.svelte";
  import KeyCluster from "./KeyCluster.svelte";
  import {currentValue, previewValue, setValue, setValues, selectParam} from "./edit.js";
  import {hsvToRgb, rgbToWheel, wheelToRgb, offsetMaster, wheelHue, cssRgb} from "./color.js";
  import {formatNumber} from "./params.js";
  import {crisp} from "../scopes/scopeDraw.js";

  let {clipId, key, label, masterKey = null} = $props();

  const WHEEL_REACH = 0.25;  // offset (code value) at the ring: a full push moves a channel by a quarter of the range, already a strong cast
  const MASTER_REACH = 0.5;  // master at either end of its meter (the registry's comfortable range)
  const FINE = 0.1;  // Shift: a tenth of the speed, like every scrub in the app
  const HUE_STEPS = 36;  // conic gradient stops: one per 10°, smooth at any wheel size
  const RING_SHARE = 0.075;  // ring thickness as a share of the wheel radius
  const RING_SATURATION = 0.8, RING_VALUE = 0.85;  // the ring's paint: vivid but not neon on a dark page

  const PUCK_PX = 5;  // CSS px radius of the puck
  const STEP = 0.005;  // wheel and master edits: the registry's master step

  const wheelTarget = $derived({clipId, effectType: "grade", key, label});
  const masterTarget = $derived(masterKey ? {clipId, effectType: "grade", key: masterKey, label: `${label} master`} : null);
  const wheel = $derived(currentValue(wheelTarget));
  const master = $derived(masterTarget ? currentValue(masterTarget) : offsetMaster(wheel));
  const result = $derived(wheel.map(channel => channel + (masterTarget ? master : 0)));
  const point = $derived(rgbToWheel(wheel));
  const touched = $derived(wheel.some(channel => channel !== 0) || master !== 0);

  let root = $state(), box = $state(), canvas = $state();
  let side = $state(0);  // canvas CSS size (square)
  let drag = null;  // {pointerId, x, y, plane: [x, y], base}

  /**
   * Pure function. Wheel-plane point (x right, y up, offset units) of a wheel angle and distance.
   *
   * @param {{angle: number, distance: number}} polar
   * @returns {number[]}
   *
   * @example planeOf({angle: 90, distance: 0.2}).map(v => +v.toFixed(3)) // [0, 0.2]
   */
  function planeOf({angle, distance}) {
    const radians = angle * Math.PI / 180;
    return [distance * Math.cos(radians), distance * Math.sin(radians)];
  }

  /** Command. Writes the wheel transiently (drag) or as one undo step. */
  const writeWheel = (value, final) => final ? setValue(wheelTarget, value, `Change ${label.toLowerCase()}`) : previewValue(wheelTarget, value);

  /** Command. Starts a relative puck drag. */
  function down(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    canvas.focus({preventScroll: true});
    canvas.setPointerCapture(event.pointerId);
    selectParam(wheelTarget);
    drag = {pointerId: event.pointerId, x: event.clientX, y: event.clientY, plane: planeOf(point), base: wheel, moved: false};
  }

  /** Command. Moves the puck by the pointer's travel since the last move (Shift: fine). */
  function move(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const radius = ringRadius() || 1;
    const rate = WHEEL_REACH / radius * (event.shiftKey ? FINE : 1);
    drag.plane = [drag.plane[0] + (event.clientX - drag.x) * rate, drag.plane[1] - (event.clientY - drag.y) * rate];
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.moved = true;
    const [x, y] = drag.plane;
    writeWheel(wheelToRgb(Math.atan2(y, x) * 180 / Math.PI, Math.hypot(x, y), offsetMaster(drag.base)), false);
  }

  /** Command. Ends the drag with one commit. */
  function up(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const finished = drag;
    drag = null;
    if (finished.moved) writeWheel(wheel, true);
  }

  /** Command. Escape during a drag puts the puck back. */
  function keydown(event) {
    if (event.key !== "Escape" || !drag) return;
    event.preventDefault();
    event.stopPropagation();
    drag = null;
    cancelPreview();
  }

  /** Command. Double-click: the colour back to neutral (the master stays). */
  function resetColour() {
    const grey = masterTarget ? [0, 0, 0] : wheel.map(() => offsetMaster(wheel));
    writeWheel(grey, true);
  }

  /** Command. Wheel and master back to zero, one undo step. */
  function resetAll() {
    setValues([[wheelTarget, [0, 0, 0]], ...(masterTarget ? [[masterTarget, 0]] : [])], `Reset ${label.toLowerCase()}`);
  }

  /** Command. A new master value (Offset: moves the grey part of the offset vector). */
  function writeMaster(value, final) {
    if (masterTarget) return final ? setValue(masterTarget, value, `Change ${label.toLowerCase()} master`) : previewValue(masterTarget, value);
    const shifted = wheel.map(channel => channel + value - master);
    writeWheel(shifted, final);
  }

  /** Query. CSS px radius of the ring's inner edge: where the puck sits at WHEEL_REACH. */
  const ringRadius = () => side / 2 * (1 - RING_SHARE) - PUCK_PX;

  /** Command. Paints the wheel. */
  function draw() {
    if (!canvas || !side) return;
    const ratio = devicePixelRatio, ctx = canvas.getContext("2d");
    canvas.width = canvas.height = Math.round(side * ratio);
    const style = getComputedStyle(root);
    const token = name => style.getPropertyValue(name).trim();
    const c = canvas.width / 2, outer = c - ratio, inner = outer * (1 - RING_SHARE), line = ratio;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const conic = (saturation, value) => {
      const gradient = ctx.createConicGradient(0, c, c);  // clockwise on screen from 3 o'clock: screen angle -360·f
      for (let i = 0; i <= HUE_STEPS; i++) gradient.addColorStop(i / HUE_STEPS, cssRgb(hsvToRgb(wheelHue(-360 * i / HUE_STEPS), saturation, value)));
      return gradient;
    };
    ctx.fillStyle = conic(RING_SATURATION, RING_VALUE);
    ctx.beginPath(); ctx.arc(c, c, outer, 0, 2 * Math.PI); ctx.arc(c, c, inner, 0, 2 * Math.PI, true); ctx.fill();

    ctx.fillStyle = conic(Number(token("--wheel-tint-saturation")), Number(token("--wheel-tint-value")));
    ctx.beginPath(); ctx.arc(c, c, inner, 0, 2 * Math.PI); ctx.fill();
    const fade = ctx.createRadialGradient(c, c, 0, c, c, inner);
    fade.addColorStop(0, token("--wheel-disc"));
    fade.addColorStop(0.72, token("--wheel-disc"));
    fade.addColorStop(1, "transparent");
    ctx.fillStyle = fade;
    ctx.fill();

    ctx.strokeStyle = token("--wheel-line");
    ctx.lineWidth = line;
    ctx.beginPath(); ctx.arc(c, c, outer, 0, 2 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(c, c, inner, 0, 2 * Math.PI); ctx.stroke();
    const grid = crisp(c, line);
    ctx.beginPath();
    ctx.moveTo(grid, c - inner); ctx.lineTo(grid, c + inner);
    ctx.moveTo(c - inner, grid); ctx.lineTo(c + inner, grid);
    ctx.stroke();

    const reach = ringRadius() * ratio;
    const [px, py] = planeOf(point).map(v => v / WHEEL_REACH * reach);
    const x = c + px, y = c - py;
    if (point.distance > 0) {
      ctx.strokeStyle = token("--wheel-puck");
      ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(x, y); ctx.stroke();
    }
    const puck = PUCK_PX * ratio;
    ctx.fillStyle = point.distance > 0 ? cssRgb(hsvToRgb(wheelHue(point.angle), Math.min(1, point.distance / WHEEL_REACH * 2), 1)) : token("--wheel-disc");
    ctx.beginPath(); ctx.arc(x, y, puck, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = token("--wheel-puck-edge");
    ctx.beginPath(); ctx.arc(x, y, puck + line, 0, 2 * Math.PI); ctx.stroke();
    ctx.strokeStyle = token("--wheel-puck");
    ctx.beginPath(); ctx.arc(x, y, puck, 0, 2 * Math.PI); ctx.stroke();
  }

  $effect(() => {
    void [point.angle, point.distance, side];
    draw();
  });

  onMount(() => {
    const resize = new ResizeObserver(([entry]) => { side = Math.floor(Math.min(entry.contentRect.width, entry.contentRect.height)); });
    resize.observe(box);
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme", "data-family"]});
    return () => { resize.disconnect(); theme.disconnect(); };
  });

  const CHANNELS = ["R", "G", "B"];
</script>

<div class="wheel" bind:this={root}>
  <div class="theme-toolbar" aria-label="{label} wheel">
    <span class="bar-label name">{label}</span>
    <div class="bar-fill"></div>
    <button class="icon-button theme-control" type="button" aria-label="Reset {label.toLowerCase()}" disabled={!touched} onclick={resetAll}><iconify-icon icon="mdi:restore"></iconify-icon></button>
  </div>
  <div class="disc" bind:this={box}>
    <canvas bind:this={canvas} style:width="{side}px" style:height="{side}px" tabindex="-1" aria-label="{label} wheel"
      onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} ondblclick={resetColour} onkeydown={keydown}></canvas>
  </div>
  <div class="pgrid compact">
    <div class="psplit">
      {#each CHANNELS as letter, i}
        <div class="pcell preadout channel"><span class="letter {letter}">{letter}</span>{formatNumber(result[i], 3)}</div>
      {/each}
    </div>
    <KeyCluster target={wheelTarget} compact />
    <NumberField value={master} step={STEP} label="{label} master" prefix={masterKey ? "Y" : "RGB"}
      meter={{from: 0.5, to: 0.5 + Math.max(-1, Math.min(1, master / MASTER_REACH)) / 2}}
      onpreview={value => writeMaster(value, false)} oncommit={value => writeMaster(value, true)} onfocus={() => masterTarget && selectParam(masterTarget)} />
    {#if masterTarget}<KeyCluster target={masterTarget} compact />{:else}<div class="pcell"></div>{/if}
  </div>
</div>

<style>
  .wheel {
    --wheel-disc: var(--canvas);
    --wheel-line: var(--strong-line);
    --wheel-puck: #ffffff;  /* the puck's ring and its line from the centre: white reads on every hue */
    --wheel-puck-edge: #000000;  /* a dark ring outside it, so the puck reads on the light ring too */
    --wheel-red: #ff5a50; --wheel-green: #4ee07c; --wheel-blue: #4a8cff;  /* channel letters: the scopes' channel colours */
    --wheel-tint-saturation: 0.55; --wheel-tint-value: 0.45;  /* the hue tint at the disc's rim: dim, on a dark disc */
    display: flex; flex-direction: column; flex: 1; min-width: var(--zero); min-height: var(--zero);
  }
  .name { color: var(--text); }
  .disc { flex: 1; min-height: var(--zero); display: grid; place-items: center; padding: var(--space-small); background: var(--panel); }
  canvas { display: block; cursor: crosshair; outline: none; touch-action: none; }
  .compact { grid-template-columns: minmax(var(--zero), 1fr) var(--pg-cell); }
  .channel { justify-content: space-between; gap: var(--space-small); font-size: var(--font-size-small); color: var(--text); }
  .letter { font-family: var(--font-label); letter-spacing: var(--letter-spacing); }
  .letter.R { color: var(--wheel-red); }
  .letter.G { color: var(--wheel-green); }
  .letter.B { color: var(--wheel-blue); }
  :global(:root[data-theme="light"]) .wheel { --wheel-red: #d8322c; --wheel-green: #1f9447; --wheel-blue: #2459d6; --wheel-tint-saturation: 0.35; --wheel-tint-value: 0.95; }  /* a pale tint on the light disc */
</style>
