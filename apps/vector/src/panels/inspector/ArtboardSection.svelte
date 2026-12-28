<!-- ARTBOARD: the artboard the artboard tool or the Artboards list selected: name, position, size (with presets) and background. -->
<script>
  import {produce} from "immer";
  import Section from "./Section.svelte";
  import Row from "./Row.svelte";
  import NumberField from "./NumberField.svelte";
  import TextField from "./TextField.svelte";
  import Select from "./Select.svelte";
  import Segments from "./Segments.svelte";
  import ColorEditor from "./ColorEditor.svelte";
  import {editor} from "../../editor/store.svelte.js";
  import {applyDoc} from "./edit.js";

  const MIN_SIZE = Number.EPSILON;  // export divides by the size (maxSize / side), so it must be above 0; the quotient stays finite
  const DEFAULT_BACKGROUND = "#ffffff";
  const PRESETS = [
    {value: "hd", label: "Screen 1920 × 1080", w: 1920, h: 1080},
    {value: "laptop", label: "Laptop 1280 × 800", w: 1280, h: 800},
    {value: "square", label: "Square 1080 × 1080", w: 1080, h: 1080},
    {value: "story", label: "Story 1080 × 1920", w: 1080, h: 1920},
    {value: "phone", label: "Phone 390 × 844", w: 390, h: 844},
    {value: "banner", label: "Banner 1500 × 500", w: 1500, h: 500},
    {value: "icon", label: "Icon 512 × 512", w: 512, h: 512},
    {value: "a4", label: "A4 595 × 842", w: 595, h: 842},
    {value: "letter", label: "Letter 612 × 792", w: 612, h: 792},
  ];
  const BACKGROUNDS = [{value: false, label: "None"}, {value: true, label: "Colour"}];

  const board = $derived(editor.doc.artboards.find(a => a.id === editor.artboardId));
  const preset = $derived(PRESETS.find(p => p.w === board?.w && p.h === board?.h)?.value);

  /** Command. Merges fields into the artboard; `key` merges a gesture into one undo step. */
  const set = (patch, key = null) => applyDoc(doc => produce(doc, d => { Object.assign(d.artboards.find(a => a.id === board.id), patch); }), key && `board-${key}`);
</script>

{#if board}
  <Section id="artboard" title="Artboard">
    <Row aria="Artboard name"><TextField label="Name" value={board.name} onchange={name => set({name})} /></Row>
    <Row aria="Artboard position">
      <NumberField label="X" ariaLabel="Artboard X" suffix="px" value={board.x} onchange={v => set({x: v}, "x")} />
      <NumberField label="Y" ariaLabel="Artboard Y" suffix="px" value={board.y} onchange={v => set({y: v}, "y")} />
    </Row>
    <Row aria="Artboard size">
      <NumberField label="W" ariaLabel="Artboard width" suffix="px" value={board.w} min={MIN_SIZE} onchange={v => set({w: v}, "w")} />
      <NumberField label="H" ariaLabel="Artboard height" suffix="px" value={board.h} min={MIN_SIZE} onchange={v => set({h: v}, "h")} />
    </Row>
    <Row label="Preset" aria="Size preset"><Select items={PRESETS} value={preset} placeholder="Custom" ariaLabel="Size preset" maxRows={9} onchange={id => { const p = PRESETS.find(q => q.value === id); set({w: p.w, h: p.h}); }} /></Row>
    <Row label="Fill" aria="Background"><Segments items={BACKGROUNDS} value={board.background !== null} onpick={on => set({background: on ? board.background ?? DEFAULT_BACKGROUND : null})} /></Row>
    {#if board.background !== null}
      <ColorEditor label="Background colour" color={board.background} noAlpha onchange={next => set({background: next.color}, "background")} />
    {/if}
  </Section>
{/if}
