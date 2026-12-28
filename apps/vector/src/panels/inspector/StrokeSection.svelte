<!-- STROKE DETAILS: width, caps, joins, miter limit, dashes and arrowheads of the selected shapes (groups reach their children). -->
<script>
  import Section from "./Section.svelte";
  import Row from "./Row.svelte";
  import NumberField from "./NumberField.svelte";
  import Segments from "./Segments.svelte";
  import Select from "./Select.svelte";
  import {editor} from "../../editor/store.svelte.js";
  import {MARKER_NAMES} from "../../doc/svgout.js";
  import {apply} from "./edit.js";
  import {common, leaves, dashName, dashPreset} from "./values.js";

  const CAPS = ["butt", "round", "square"].map(value => ({value, label: value}));
  const JOINS = ["miter", "round", "bevel"].map(value => ({value, label: value}));
  const DASHES = [{value: "none", label: "Solid"}, {value: "dashed", label: "Dashed"}, {value: "dotted", label: "Dotted"}, {value: "dashdot", label: "Dash dot"}];
  const MARKER_ITEMS = MARKER_NAMES.map(value => ({value, label: value}));
  const DEFAULT_MITER = 4;  // the SVG default miter limit
  const MIN_MITER = 1;  // SVG: a stroke-miterlimit below 1 is an error

  const targets = $derived(leaves(editor.selectedNodes));
  const ids = $derived(targets.map(n => n.id));
  const stroked = $derived(targets.some(n => n.stroke && n.stroke.type !== "none"));
  const width = $derived(common(targets, n => n.strokeWidth ?? 0));
  const cap = $derived(common(targets, n => n.cap ?? "butt"));
  const join = $derived(common(targets, n => n.join ?? "miter"));
  const miter = $derived(common(targets, n => n.miter ?? DEFAULT_MITER));
  const dash = $derived(common(targets, n => dashName(n.dash, n.strokeWidth)));
  /** Query. One entry of the targets' dash array, shared or MIXED (reads the selection). */
  const dashValue = index => common(targets, n => n.dash?.[index]);
  const start = $derived(common(targets, n => n.markerStart ?? "none"));
  const end = $derived(common(targets, n => n.markerEnd ?? "none"));
  const miterApplies = $derived(targets.some(n => (n.join ?? "miter") === "miter"));

  /** Command. Sets one entry of every target's dash array (a node with no dashes gets the value for both dash and gap). */
  const setDash = (index, v) => apply(ids, n => {
    const next = n.dash?.length ? [...n.dash] : [v, v];
    next[index] = v;
    return {dash: next};
  }, `dash-${index}`);
  /** Command. Sets the stroke width of the targets and of the style for new objects. */
  const setWidth = v => {
    apply(ids, {strokeWidth: v}, "stroke-width");
    editor.style = {...editor.style, strokeWidth: v};
  };
</script>

{#if targets.length}
  <Section id="strokeDetails" title="Stroke details">
    <Row label="Width" aria="Stroke width">
      <!-- min 0: a stroke cannot be thinner than nothing -->
      <NumberField label="" ariaLabel="Stroke width" suffix="px" value={width} min={0} step={0.5} disabled={!stroked} onchange={setWidth} />
    </Row>
    <Row label="Cap" aria="Line cap"><Segments items={CAPS} value={cap} disabled={!stroked} onpick={value => apply(ids, {cap: value})} /></Row>
    <Row label="Join" aria="Line join"><Segments items={JOINS} value={join} disabled={!stroked} onpick={value => apply(ids, {join: value})} /></Row>
    <Row label="Miter" aria="Miter limit">
      <!-- min 1: SVG treats a miter limit below 1 as an error -->
      <NumberField label="" ariaLabel="Miter limit" value={miter} min={MIN_MITER} step={0.5} disabled={!stroked || !miterApplies} onchange={v => apply(ids, {miter: v}, "miter")} />
    </Row>
    <Row aria="Dash pattern"><Segments items={DASHES} value={dash} disabled={!stroked} onpick={name => apply(ids, n => ({dash: dashPreset(name, n.strokeWidth)}))} /></Row>
    <Row aria="Dash and gap">
      <!-- min 0: a dash or gap cannot be negative -->
      <NumberField label="Dash" ariaLabel="Dash length" suffix="px" value={dashValue(0)} min={0} disabled={!stroked} onchange={v => setDash(0, v)} />
      <NumberField label="Gap" ariaLabel="Gap length" suffix="px" value={dashValue(1)} min={0} disabled={!stroked} onchange={v => setDash(1, v)} />
    </Row>
    <Row label="Start" aria="Start arrowhead"><Select items={MARKER_ITEMS} value={start} ariaLabel="Start arrowhead" onchange={value => apply(ids, {markerStart: value})} /></Row>
    <Row label="End" aria="End arrowhead"><Select items={MARKER_ITEMS} value={end} ariaLabel="End arrowhead" onchange={value => apply(ids, {markerEnd: value})} /></Row>
  </Section>
{/if}
