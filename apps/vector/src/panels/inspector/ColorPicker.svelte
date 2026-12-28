<!-- The colour picker, three rows: a saturation/value square (three squares tall), a hue strip, an alpha strip. Everything is a slider
     (drag, or arrow keys; Shift x10). Works on HSV internally so the hue survives going through grey or black. -->
<script>
  import {hexToHsv, hsvToHex} from "../../doc/color.js";
  import {fractionAt} from "./values.js";
  import {touch} from "./edit.js";

  /** @type {{color: string, alpha: number, onchange: (next: {color: string, alpha: number}) => void, noAlpha?: boolean}} */
  let {color, alpha, onchange, noAlpha = false} = $props();

  const HUE_MAX = 360;
  const PERCENT = 100;
  const KEY_STEP = 0.01;  // arrow key: one percent of a slider's range
  const KEY_COARSE = 10;  // Shift
  const HUE_KEY_STEP = 1;  // degrees
  const ARROWS = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]};

  let hsv = $state({h: 0, s: 0, v: 0});  // set from `color` by the effect below before the first paint
  let svThumb = $state(), hueThumb = $state(), alphaThumb = $state();

  // Follow the prop (undo, another control, another selection), keeping the hue where the colour has none (grey, black).
  $effect.pre(() => {
    if (hsvToHex(hsv) === color) return;
    const next = hexToHsv(color);
    hsv = {h: next.s === 0 || next.v === 0 ? hsv.h : next.h, s: next.s, v: next.v};
  });

  /** Command. Stores the new HSV and reports {color, alpha} (hex colour) to the parent through onchange. */
  const emit = (nextHsv, nextAlpha = alpha) => {
    hsv = nextHsv;
    onchange({color: hsvToHex(nextHsv), alpha: nextAlpha});
  };
  /** Pure function. Clamps a number into [0, 1]. @example clamp01(1.5) // 1; clamp01(0.25) // 0.25 */
  const clamp01 = v => Math.min(1, Math.max(0, v));

  /** Command. Svelte action: pointer drags report positions to `move(event, rect)`; the keyboard is handled by the element. */
  function drag(node, move) {
    let live = false;
    /** Command. Reports a pointer event to `move` with the element's current rectangle. */
    const at = e => move(e, node.getBoundingClientRect());
    /** Command. Starts a drag: captures the pointer, focuses the element and reports the first position. */
    const down = e => { touch(); live = true; node.setPointerCapture(e.pointerId); node.focus(); at(e); };
    /** Command. Reports pointer moves while a drag is live. */
    const moved = e => { if (live) at(e); };
    /** Command. Ends the drag. */
    const up = () => { live = false; };
    node.addEventListener("pointerdown", down);
    node.addEventListener("pointermove", moved);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
    return {
      update(next) { move = next; },
      destroy() {
        node.removeEventListener("pointerdown", down);
        node.removeEventListener("pointermove", moved);
        node.removeEventListener("pointerup", up);
        node.removeEventListener("pointercancel", up);
      },
    };
  }

  /** Command. Sets saturation (x) and value (y, up is brighter) from a pointer position in the square's rectangle r. */
  const squareAt = (e, r) => emit({...hsv, s: fractionAt(e.clientX - r.left, r.width, svThumb.offsetWidth), v: 1 - fractionAt(e.clientY - r.top, r.height, svThumb.offsetHeight)});
  /** Command. Sets the hue (0 to 360 across the strip) from a pointer position in the strip's rectangle r. */
  const hueAt = (e, r) => emit({...hsv, h: fractionAt(e.clientX - r.left, r.width, hueThumb.offsetWidth) * HUE_MAX});
  /** Command. Sets the alpha (0 to 1 across the strip) from a pointer position in the strip's rectangle r. */
  const alphaAt = (e, r) => emit(hsv, fractionAt(e.clientX - r.left, r.width, alphaThumb.offsetWidth));

  /** Command. Arrow keys move a slider; handled here so the global nudge shortcut never sees them. */
  function squareKey(e) {
    const dir = ARROWS[e.key];
    if (!dir) return;
    e.preventDefault();
    const k = KEY_STEP * (e.shiftKey ? KEY_COARSE : 1);
    touch();
    emit({...hsv, s: clamp01(hsv.s + dir[0] * k), v: clamp01(hsv.v + dir[1] * k)});
  }
  /** Command. Turns an arrow key into a signed step (x10 with Shift) and passes it to `apply`; other keys are ignored. */
  function stripKey(e, apply) {
    const dir = ARROWS[e.key]?.[0] || ARROWS[e.key]?.[1];
    if (!dir) return;
    e.preventDefault();
    touch();
    apply(dir * (e.shiftKey ? KEY_COARSE : 1));
  }
  /** Command. Arrow keys turn the hue one degree per step, wrapping around 360. */
  const hueKey = e => stripKey(e, d => emit({...hsv, h: (hsv.h + d * HUE_KEY_STEP + HUE_MAX) % HUE_MAX}));
  /** Command. Arrow keys change the alpha by one percent per step, kept within 0 to 1. */
  const alphaKey = e => stripKey(e, d => emit(hsv, clamp01(alpha + d * KEY_STEP)));
</script>

<div class="ins-row joined-controls area">
  <div class="joined-control ins-cell ins-track ins-sv" role="slider" tabindex="0" aria-label="Saturation and brightness" aria-valuemin="0" aria-valuemax="100"
    aria-valuenow={Math.round(hsv.s * PERCENT)} aria-valuetext="Saturation {Math.round(hsv.s * PERCENT)}%, brightness {Math.round(hsv.v * PERCENT)}%"
    style:--hue={hsvToHex({h: hsv.h, s: 1, v: 1})} use:drag={squareAt} onkeydown={squareKey}>
    <span class="ins-thumb round" bind:this={svThumb} style:left="calc((100% - var(--ins-marker-width)) * {hsv.s})" style:top="calc((100% - var(--ins-marker-width)) * {1 - hsv.v})"></span>
  </div>
</div>
<div class="ins-row joined-controls">
  <div class="joined-control ins-cell ins-track ins-hue" role="slider" tabindex="0" aria-label="Hue" aria-valuemin="0" aria-valuemax={HUE_MAX} aria-valuenow={Math.round(hsv.h)} use:drag={hueAt} onkeydown={hueKey}>
    <span class="ins-thumb bar" bind:this={hueThumb} style:left="calc((100% - var(--ins-thumb-width)) * {hsv.h / HUE_MAX})"></span>
  </div>
</div>
{#if !noAlpha}
<div class="ins-row joined-controls">
  <div class="joined-control ins-cell ins-track ins-alpha" role="slider" tabindex="0" aria-label="Opacity" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(alpha * PERCENT)}
    style:--chip={color} use:drag={alphaAt} onkeydown={alphaKey}>
    <span class="ins-thumb bar" bind:this={alphaThumb} style:left="calc((100% - var(--ins-thumb-width)) * {alpha})"></span>
  </div>
</div>
{/if}
