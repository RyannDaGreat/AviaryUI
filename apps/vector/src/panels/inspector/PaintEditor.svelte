<!-- Edits one paint (a fill or a stroke): type tabs, then the colour (solid) or the gradient bar, the selected stop and the gradient's geometry.
     It never touches the document: it hands the new paint to `onchange`, so the same editor serves a selection and the new-object style. -->
<script>
  import Row from "./Row.svelte";
  import Segments from "./Segments.svelte";
  import NumberField from "./NumberField.svelte";
  import ColorEditor from "./ColorEditor.svelte";
  import GradientBar from "./GradientBar.svelte";
  import {convertPaint, linearAngle, withLinearAngle, addStop, reverseStops, sortStops, MIN_STOPS} from "./paint.js";
  import {wrapAngle} from "./values.js";
  import {solid} from "../../doc/model.js";

  /**
   * @type {{paint: object, type: string | null, mixed: boolean, name: string, fallback: string, onchange: (paint: object, continuous: boolean) => void}}
   * paint: the paint shown (the first selected object's); type: the type all selected paints share, or null; mixed: the paints differ;
   * name: "Fill" or "Stroke"; fallback: the colour a switch from None starts with.
   */
  let {paint, type, mixed, name, fallback, onchange} = $props();

  const PERCENT = 100;
  const FRACTION_DECIMALS = 1e4;
  const TYPES = [{value: "none", label: "None"}, {value: "solid", label: "Solid"}, {value: "linear", label: "Linear"}, {value: "radial", label: "Radial"}];
  /** Pure function. Rounds a fraction to four decimals. @example frac(0.123456) // 0.1235 */
  const frac = v => Math.round(v * FRACTION_DECIMALS) / FRACTION_DECIMALS;

  let picked = $state(0);
  const stops = $derived(paint.stops ?? []);
  const index = $derived(Math.min(picked, Math.max(0, stops.length - 1)));
  const stop = $derived(stops[index]);

  /** Command. Replaces the gradient's stops, selects stop `at` and reports the new paint. */
  const setStops = (next, at, continuous) => { picked = at; onchange({...paint, stops: next}, continuous); };
  /** Command. Merges a patch (colour, alpha or offset) into the selected stop; a new offset re-sorts the stops. */
  const setStop = (patch, continuous) => {
    const next = stops.map((s, i) => (i === index ? {...s, ...patch} : s));
    if ("offset" in patch) { const sorted = sortStops(next, index); setStops(sorted.stops, sorted.index, continuous); } else setStops(next, index, continuous);
  };
  /** Command. Adds a stop midway between the selected stop and its next neighbour (the previous one for the last stop). */
  const addAtGap = () => {
    const hi = index + 1 < stops.length ? index + 1 : index, lo = hi === index ? index - 1 : index;
    const made = addStop(stops, (stops[lo].offset + stops[hi].offset) / 2);
    setStops(made.stops, made.index, false);
  };
  /** Command. Merges a patch (centre or radius) into the radial gradient and reports it. */
  const setRadial = patch => onchange({...paint, ...patch}, true);
</script>

<Row aria="{name} type">
  <Segments items={TYPES} value={type} onpick={t => onchange(convertPaint(paint, t, fallback), false)} />
</Row>

{#if type === "solid"}
  <ColorEditor label="{name} colour" color={paint.color} alpha={paint.alpha ?? 1} {mixed} onchange={(next, continuous) => onchange(solid(next.color, next.alpha), continuous)} />
{:else if type === "linear" || type === "radial"}
  <GradientBar {stops} selected={index} onselect={i => { picked = i; }} onchange={setStops} />
  <ColorEditor label="{name} stop colour" color={stop.color} alpha={stop.alpha ?? 1} onchange={(next, continuous) => setStop(next, continuous)} />
  <Row aria="{name} stop">
    <!-- 0..100 %: a stop's offset is only defined along the gradient -->
    <NumberField label="Stop" ariaLabel="{name} stop position" suffix="%" value={stop.offset * PERCENT} min={0} max={PERCENT} onchange={v => setStop({offset: v / PERCENT}, true)} />
    <button class="theme-control ins-cell ins-square" type="button" aria-label="Add stop" title="Add stop" onclick={addAtGap}><iconify-icon icon="mdi:plus"></iconify-icon></button>
    <button class="theme-control ins-cell ins-square" type="button" aria-label="Delete stop" title="Delete stop" disabled={stops.length <= MIN_STOPS} onclick={() => setStops(stops.filter((_, i) => i !== index), Math.max(0, index - 1), false)}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
    <button class="theme-control ins-cell ins-square" type="button" aria-label="Reverse stops" title="Reverse" onclick={() => setStops(reverseStops(stops), stops.length - 1 - index, false)}><iconify-icon icon="mdi:swap-horizontal"></iconify-icon></button>
  </Row>
  {#if type === "linear"}
    <Row aria="{name} gradient angle">
      <NumberField label="Angle" ariaLabel="{name} gradient angle" suffix="°" value={wrapAngle(linearAngle(paint))} onchange={deg => onchange(withLinearAngle(paint, deg), true)} />
    </Row>
  {:else}
    <Row aria="{name} gradient circle">
      <!-- min 0: a negative radius has no meaning -->
      <NumberField label="R" ariaLabel="{name} gradient radius" suffix="%" value={paint.r * PERCENT} min={0} onchange={v => setRadial({r: frac(v / PERCENT)})} />
      <NumberField label="X" ariaLabel="{name} gradient centre X" suffix="%" value={paint.cx * PERCENT} onchange={v => setRadial({cx: frac(v / PERCENT), fx: frac(v / PERCENT)})} />
      <NumberField label="Y" ariaLabel="{name} gradient centre Y" suffix="%" value={paint.cy * PERCENT} onchange={v => setRadial({cy: frac(v / PERCENT), fy: frac(v / PERCENT)})} />
    </Row>
  {/if}
{/if}
