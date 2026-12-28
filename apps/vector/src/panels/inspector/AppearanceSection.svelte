<!-- APPEARANCE: opacity, blend mode, blur and the drop shadow of the selected objects (groups included; they have these too). -->
<script>
  import Section from "./Section.svelte";
  import Row from "./Row.svelte";
  import NumberField from "./NumberField.svelte";
  import Select from "./Select.svelte";
  import Segments from "./Segments.svelte";
  import ColorEditor from "./ColorEditor.svelte";
  import {editor} from "../../editor/store.svelte.js";
  import {apply} from "./edit.js";
  import {common, MIXED} from "./values.js";

  const PERCENT = 100;
  const BLENDS = ["normal", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity"];
  const BLEND_ITEMS = BLENDS.map(value => ({value, label: value.replace("-", " ")}));
  const SHADOW_STATES = [{value: false, label: "Off"}, {value: true, label: "On"}];
  const DEFAULT_SHADOW = {x: 2, y: 4, blur: 8, color: "#000000", alpha: 0.4};  // a soft shadow down and right: visible on light and dark art

  const nodes = $derived(editor.selectedNodes);
  const ids = $derived(nodes.map(n => n.id));
  const opacity = $derived(common(nodes, n => n.opacity ?? 1));
  const blend = $derived(common(nodes, n => n.blend ?? "normal"));
  const blur = $derived(common(nodes, n => n.blur ?? 0));
  const shadowOn = $derived(common(nodes, n => Boolean(n.shadow)));
  const shadowed = $derived(nodes.filter(n => n.shadow));
  const first = $derived(shadowed[0]?.shadow);
  /** Query. A shadow property (e.g. "blur") shared by the selected shadowed nodes, or the MIXED marker when they differ. */
  const shadowValue = key => common(shadowed, n => n.shadow[key]);
  /** Command. Merges a patch into the shadow of every selected shadowed node (edits with the same key merge into one undo step). */
  const setShadow = (patch, key = null) => apply(shadowed.map(n => n.id), n => ({shadow: {...n.shadow, ...patch}}), key && `shadow-${key}`);
</script>

<Section id="appearance" title="Appearance">
  <Row label="Opacity" aria="Opacity">
    <!-- 0..100 %: that is what opacity means -->
    <NumberField label="" ariaLabel="Opacity" suffix="%" value={opacity === MIXED ? opacity : opacity * PERCENT} min={0} max={PERCENT} onchange={v => apply(ids, {opacity: v / PERCENT}, "opacity")} />
  </Row>
  <Row label="Blend" aria="Blend mode">
    <Select items={BLEND_ITEMS} value={blend} ariaLabel="Blend mode" maxRows={8} onchange={value => apply(ids, {blend: value})} />
  </Row>
  <Row label="Blur" aria="Blur">
    <!-- min 0: a negative blur radius is not a valid SVG filter -->
    <NumberField label="" ariaLabel="Blur radius" suffix="px" value={blur} min={0} onchange={v => apply(ids, {blur: v > 0 ? v : undefined}, "blur")} />
  </Row>
  <Row label="Shadow" aria="Drop shadow">
    <Segments items={SHADOW_STATES} value={shadowOn} onpick={on => apply(ids, n => ({shadow: on ? n.shadow ?? DEFAULT_SHADOW : undefined}))} />
  </Row>
  {#if shadowed.length}
    <Row aria="Shadow offset and blur">
      <NumberField label="X" ariaLabel="Shadow X" value={shadowValue("x")} onchange={v => setShadow({x: v}, "x")} />
      <NumberField label="Y" ariaLabel="Shadow Y" value={shadowValue("y")} onchange={v => setShadow({y: v}, "y")} />
      <!-- min 0: a negative blur radius is not a valid SVG filter -->
      <NumberField label="Blur" ariaLabel="Shadow blur" value={shadowValue("blur")} min={0} onchange={v => setShadow({blur: v}, "blur")} />
    </Row>
    <ColorEditor label="Shadow colour" color={shadowValue("color") === MIXED ? first.color : shadowValue("color")} alpha={shadowValue("alpha") === MIXED ? first.alpha ?? 1 : shadowValue("alpha") ?? 1}
      mixed={shadowValue("color") === MIXED} onchange={(next, continuous) => setShadow(next, continuous ? "color" : null)} />
  {/if}
</Section>
