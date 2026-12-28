<!--
  BrushBar — the tool bar: tools, brush size / strength / flow, the tool's mode, the colour and the palette.
  Usage: <BrushBar {studio} />
-->
<script>
  import BarDropdown from "./BarDropdown.svelte";
  import ColorPicker from "./ColorPicker.svelte";
  import {TOOLS, TOOL, MODES, PALETTE} from "../state/brush.js";
  import {scrollEdges} from "../aviary/javascript/scroll-edges.js";

  let {studio} = $props();
  const brush = $derived(studio.brush);
  const tool = $derived(TOOL[brush.tool]);
  const modes = $derived(MODES[brush.tool]);
  const colored = $derived(tool.colored || (brush.tool === "source" && !["fire", "stir"].includes(brush.modes.source)));
  const BAR_SWATCHES = 8;  // the bar holds eight quick colours so it fits a 1280 px window; the picker holds the whole palette
  const FIELDS = [
    {key: "size", label: "Size", step: 0.5, min: 0.1, tip: "Brush size, % of height ([ and ])"},  // deposit is travel / (2 x radius): it has no bound as the radius goes to 0 (flagged: [ goes below 0.1 already)
    {key: "strength", label: "Force", step: 0.1, min: -Infinity, tip: "How hard strokes push the fluid"},  // any value: negative force pulls against the stroke
    {key: "flow", label: "Flow", step: 0.1, min: 0, tip: "How much the brush puts down"},  // negative flow puts down negative pigment, which is not a colour (the Eraser removes dye)
  ];

  /**
   * Command. Set a numeric brush field from its input, ignoring a blank or unfinished number while typing.
   *
   * @param {string} key
   * @param {string} text
   * @param {number} min
   */
  function setField(key, text, min) {
    const v = Number(text);
    if (text.trim() === "" || !Number.isFinite(v)) return;
    brush[key] = Math.max(min, v);
  }

  /**
   * Svelte action. Makes a number input behave like a plain field: a click selects the whole number (so typing 12 gives 12,
   * not 123), Enter confirms and leaves, Escape puts the old value back and leaves, and leaving with unfinished text shows the real value.
   *
   * @param {HTMLInputElement} input
   * @param {string} key - brush field the input edits
   */
  function numberField(input, key) {
    let before = null, justFocused = false;
    const onFocus = () => { before = brush[key]; justFocused = true; input.select(); };
    const onMouseUp = event => { if (justFocused) event.preventDefault(); justFocused = false; };  // the click that focused the field must not drop the selection
    const onKey = event => {
      if (event.key === "Enter") { event.preventDefault(); input.blur(); }
      else if (event.key === "Escape") { event.preventDefault(); brush[key] = before; input.blur(); }
    };
    const onBlur = () => { input.value = brush[key]; };
    input.addEventListener("focus", onFocus);
    input.addEventListener("mouseup", onMouseUp);
    input.addEventListener("keydown", onKey);
    input.addEventListener("blur", onBlur);
    return {destroy() { for (const [name, fn] of [["focus", onFocus], ["mouseup", onMouseUp], ["keydown", onKey], ["blur", onBlur]]) input.removeEventListener(name, fn); }};
  }
</script>

<div class="theme-toolbar brush-bar scroll-edges" aria-label="Brush bar" use:scrollEdges>
  {#each TOOLS as t}
    <button class="theme-control icon-button" class:active={brush.tool === t.id} type="button" aria-pressed={brush.tool === t.id} aria-label={`${t.label} (${t.key})`}
      onclick={() => studio.setTool(t.id)}><iconify-icon icon={t.icon}></iconify-icon></button>
  {/each}
  {#each FIELDS as f}
    <label class="joined-control bar-input sq-3" title={f.tip}><span>{f.label}</span>
      <input type="number" step={f.step} min={Number.isFinite(f.min) ? f.min : undefined} value={brush[f.key]} aria-label={f.tip} use:numberField={f.key} oninput={e => setField(f.key, e.currentTarget.value, f.min)} /></label>
  {/each}
  {#if modes}
    <div class="bar-slot sq-4"><BarDropdown items={modes} value={brush.modes[brush.tool]} ariaLabel={`${tool.label} mode`} onchange={v => brush.modes[brush.tool] = v} /></div>
  {:else}
    <button class="theme-control sq-4" type="button" disabled aria-label="No mode for this tool">No modes</button>
  {/if}
  <div class="bar-fill"></div>
  <ColorPicker value={brush.color} label="Brush colour" palette={PALETTE} disabled={!colored} onchange={hex => brush.color = hex} />
  {#each PALETTE.slice(0, BAR_SWATCHES) as hex}
    <button class="theme-control icon-button swatch" class:active={brush.color === hex} type="button" aria-label={hex} aria-pressed={brush.color === hex} disabled={!colored} data-tooltip-none
      onclick={() => brush.color = hex}><span class="chip" style:background={hex}></span></button>
  {/each}
</div>

<style>
  .brush-bar .bar-input input { appearance: textfield; -moz-appearance: textfield; }
  .brush-bar .bar-input input::-webkit-inner-spin-button, .brush-bar .bar-input input::-webkit-outer-spin-button { -webkit-appearance: none; margin: var(--zero); }
  .chip { width: calc(var(--toolbar-height) - 2 * var(--swatch-inset)); height: calc(var(--toolbar-height) - 2 * var(--swatch-inset)); display: block;
    box-shadow: inset 0 0 0 var(--line-width) color-mix(in srgb, var(--text) 25%, transparent); }  /* a faint edge so a chip of the bar's own colour still reads */
  .swatch:disabled .chip { opacity: var(--disabled-ink); }
</style>
