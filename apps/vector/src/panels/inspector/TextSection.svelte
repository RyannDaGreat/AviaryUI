<!-- TEXT: font, weight (only the faces the family has), italic, size, tracking, leading, alignment, and the offset along a path. -->
<script>
  import Section from "./Section.svelte";
  import Row from "./Row.svelte";
  import NumberField from "./NumberField.svelte";
  import Segments from "./Segments.svelte";
  import Select from "./Select.svelte";
  import {editor} from "../../editor/store.svelte.js";
  import {FONTS, FAMILY_NAMES, nearestFace, cssFamily, MIN_TEXT_SIZE} from "../../doc/fonts.js";
  import {apply} from "./edit.js";
  import {common, leaves, MIXED} from "./values.js";

  const MIN_LEADING = 0;  // a negative line height would stack lines upward
  const WEIGHT_NAMES = {100: "Thin", 200: "Extra light", 300: "Light", 400: "Regular", 500: "Medium", 600: "Semibold", 700: "Bold", 800: "Extra bold", 900: "Black"};
  const FONT_ITEMS = FAMILY_NAMES.map(value => ({value, label: value}));
  const ALIGNS = [{value: "start", icon: "mdi:format-align-left", name: "Align left"}, {value: "middle", icon: "mdi:format-align-center", name: "Align centre"}, {value: "end", icon: "mdi:format-align-right", name: "Align right"}];

  const texts = $derived(leaves(editor.selectedNodes).filter(n => n.type === "text"));
  const ids = $derived(texts.map(n => n.id));
  const family = $derived(common(texts, n => n.font));
  const weight = $derived(common(texts, n => n.weight ?? 400));
  const italic = $derived(common(texts, n => Boolean(n.italic)));
  const faces = $derived(FONTS.find(f => f.family === (family === MIXED ? texts[0]?.font : family))?.faces ?? []);
  const weights = $derived([...new Set(faces.filter(f => f.italic === (italic === true)).map(f => f.weight))].sort((a, b) => a - b));
  const weightItems = $derived(weights.map(value => ({value, label: WEIGHT_NAMES[value] ?? String(value)})));
  const canItalic = $derived(faces.some(f => f.italic));
  const onPath = $derived(texts.filter(n => n.onPath));

  /** Command. A font family, snapping each text to the nearest face the family has. */
  const setFamily = font => apply(ids, n => { const f = nearestFace(font, n.weight ?? 400, n.italic); return {font, weight: f.weight, italic: f.italic}; });
  /** Command. A font weight, snapping each text to the nearest face of its family. */
  const setWeight = value => apply(ids, n => { const f = nearestFace(n.font, value, n.italic); return {weight: f.weight, italic: f.italic}; });
  /** Command. Switches italic on or off for every text (off if the selection is all italic), snapping to the nearest face. */
  const setItalic = () => apply(ids, n => { const want = italic !== true, f = nearestFace(n.font, n.weight ?? 400, want); return {weight: f.weight, italic: f.italic}; });
</script>

{#if texts.length}
  <Section id="text" title="Text">
    <Row label="Font" aria="Font family">
      <Select items={FONT_ITEMS} value={family} ariaLabel="Font family" maxRows={8} onchange={setFamily}>
        {#snippet item(it)}<span style:font-family={cssFamily(it.value)}>{it.label}</span>{/snippet}
      </Select>
    </Row>
    <Row label="Weight" aria="Weight and italic">
      <Select items={weightItems} value={weight} ariaLabel="Font weight" onchange={setWeight} />
      <button class="theme-control ins-cell ins-square" type="button" aria-label="Italic" title="Italic" aria-pressed={italic === true} disabled={!canItalic} onclick={setItalic}><iconify-icon icon="mdi:format-italic"></iconify-icon></button>
    </Row>
    <Row aria="Size and tracking">
      <NumberField label="Size" ariaLabel="Font size" suffix="px" value={common(texts, n => n.size)} min={MIN_TEXT_SIZE} onchange={v => apply(ids, {size: v}, "size")} />
      <NumberField label="Track" ariaLabel="Letter spacing" value={common(texts, n => n.spacing ?? 0)} step={10} onchange={v => apply(ids, {spacing: v}, "spacing")} />
    </Row>
    <Row aria="Leading and alignment">
      <NumberField label="Lead" ariaLabel="Line height" suffix="×" value={common(texts, n => n.leading ?? 1.2)} min={MIN_LEADING} step={0.05} onchange={v => apply(ids, {leading: v}, "leading")} />
      <Segments items={ALIGNS} value={common(texts, n => n.align ?? "start")} onpick={value => apply(ids, {align: value})} />
    </Row>
    {#if onPath.length}
      <Row label="On path" aria="Offset along the path">
        <NumberField label="" ariaLabel="Offset along the path" suffix="%" value={common(onPath, n => n.onPath.offset ?? 0)} onchange={v => apply(onPath.map(n => n.id), n => ({onPath: {...n.onPath, offset: v}}), "path-offset")} />
      </Row>
    {/if}
  </Section>
{/if}
