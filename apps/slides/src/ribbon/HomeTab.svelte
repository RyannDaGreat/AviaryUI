<!--
  HomeTab — the Home ribbon tab: slides (new slide, its layout, change layout, reset), font (family, size, grow,
  shrink, bold, italic, underline, strikethrough, colour, highlight, clear, superscript, subscript, case, spacing),
  paragraph (bullets, numbering, list level, alignment, line spacing) and vertical alignment. Text controls format the
  selection while editing, or the whole text of the selected shapes (src/lib/text/commands.js); they show the
  selection's formatting, blank when mixed. Controls are direct children of the ribbon bar, in whole squares.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {ChevronDown} from "lucide-svelte";
  import {squares} from "../aviary/bar/squares.js";
  import ColorPicker from "../components/ui/ColorPicker.svelte";
  import {app, currentSlide} from "../lib/state/app.svelte.js";
  import {layoutOf} from "../lib/model/deck.js";
  import {titleOf} from "../commands/registry.svelte.js";
  import {FONTS, fontStack} from "../lib/model/fonts.js";
  import {FONT_SIZES} from "../lib/model/text.js";
  import {addSlide, resetLayout, applyLayout} from "../components/slide-ops.svelte.js";
  import {textState, toggleStyle, setRunStyle, stepFontSize, clearFormatting, toggleBaseline, changeTextCase, toggleList,
    changeLevel, setAlign, setParagraphKey, setBodyKey} from "../lib/text/commands.js";

  const state = $derived(textState());
  const style = $derived(state?.style ?? {});
  const slideView = $derived(app.view === "normal");
  const master = $derived(currentSlide() ? layoutOf(app.deck, currentSlide()).master : app.deck.masters[0]);
  const layoutItems = $derived(master.layouts.map(layout => ({value: layout.id, label: layout.name})));
  const currentLayoutId = $derived(currentSlide()?.layoutId);
  const theme = $derived(app.deck.theme);
  const fontItems = $derived([
    {value: "heading", label: `${theme.fonts.heading} (Headings)`, face: theme.fonts.heading},
    {value: "body", label: `${theme.fonts.body} (Body)`, face: theme.fonts.body},
    ...FONTS.map((font, i) => ({value: font.family, label: font.family, face: font.family, separator: i === 0})),
  ]);
  const THEME_TAGS = {heading: "H", body: "B"};  // the font trigger's tag for the theme's fonts, as on the Design tab
  const KIT_CARET_PX = 14;  // the kit Dropdown's own caret size, so this custom trigger matches the other dropdowns
  const sizeItems = FONT_SIZES.map(size => ({value: size, label: String(size)}));
  const CASES = [{value: "sentence", label: "Sentence case."}, {value: "lower", label: "lowercase"}, {value: "upper", label: "UPPERCASE"},
    {value: "title", label: "Capitalize Each Word"}, {value: "toggle", label: "tOGGLE cASE"}];
  const SPACINGS = [{value: -3, label: "Very tight"}, {value: -1.5, label: "Tight"}, {value: 0, label: "Normal"}, {value: 3, label: "Loose"}, {value: 6, label: "Very loose"}];  // slide units of letter spacing, as presentation programs offer
  const LINE_SPACINGS = [1, 1.15, 1.2, 1.5, 2, 2.5, 3].map(value => ({value, label: value.toFixed(2)}));
  const VALIGNS = [{value: "top", label: "Top", icon: "mdi:format-vertical-align-top"}, {value: "middle", label: "Middle", icon: "mdi:format-vertical-align-center"},
    {value: "bottom", label: "Bottom", icon: "mdi:format-vertical-align-bottom"}];
  const TOGGLES = [{key: "b", label: "Bold", icon: "mdi:format-bold", command: "bold"}, {key: "i", label: "Italic", icon: "mdi:format-italic", command: "italic"},
    {key: "u", label: "Underline", icon: "mdi:format-underline", command: "underline"}, {key: "s", label: "Strikethrough", icon: "mdi:format-strikethrough-variant", command: "strikethrough"}];
  const ALIGNS = [{value: "left", label: "Align left", icon: "mdi:format-align-left"}, {value: "center", label: "Centre", icon: "mdi:format-align-center"},
    {value: "right", label: "Align right", icon: "mdi:format-align-right"}, {value: "justify", label: "Justify", icon: "mdi:format-align-justify"}];

  /** Query. A master layout by id. @param {string} id @returns {object} */
  function layoutById(id) {
    return master.layouts.find(layout => layout.id === id);
  }
</script>

<button class="theme-control new-slide" type="button" use:squares={{min: 3}} title={titleOf("new-slide", "New slide")} disabled={!slideView} onclick={() => addSlide()}><iconify-icon icon="mdi:plus-box-multiple-outline"></iconify-icon>New slide</button>
<div class="bar-slot sq-1">
  <Dropdown items={layoutItems} action menuSquares={6} triggerClass="icon-button" ariaLabel="New slide with layout" title="Choose layout" onchange={id => slideView && addSlide(layoutById(id))}>
    {#snippet trigger()}<iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
  </Dropdown>
</div>
<div class="bar-slot sq-1">
  <Dropdown items={layoutItems} value={currentLayoutId} menuSquares={6} triggerClass="icon-button" ariaLabel="Layout" title="Layout" onchange={id => slideView && applyLayout(layoutById(id))}>
    {#snippet trigger()}<iconify-icon icon="mdi:view-dashboard-outline"></iconify-icon>{/snippet}
  </Dropdown>
</div>
<button class="icon-button theme-control" type="button" aria-label="Reset layout" disabled={!slideView} onclick={resetLayout}><iconify-icon icon="mdi:restore"></iconify-icon></button>

<span class="ribbon-gap"></span>

<div class="bar-slot sq-5">
  <!-- (agent-audit2) a theme font shows as the Design tab's "H"/"B" tag + family: "Space Grotesk (Headings)" was cut in 5 squares -->
  <Dropdown items={fontItems} value={style.font} placeholder="Font" menuSquares={6} ariaLabel="Font" onchange={font => setRunStyle("font", font, "Font")}>
    {#snippet trigger(current)}
      {#if THEME_TAGS[current?.value]}<span class="tag">{THEME_TAGS[current.value]}</span>{/if}
      <span class="dd-trigger-label" class:placeholder={!current}>{current?.face ?? "Font"}</span>
      <ChevronDown class="dd-caret" size={KIT_CARET_PX} aria-hidden="true" />
    {/snippet}
    {#snippet item(it)}<span class="font-row" style:font-family={fontStack(it.face)}>{it.label}</span>{/snippet}
  </Dropdown>
</div>
<div class="bar-slot sq-2">
  <Dropdown items={sizeItems} value={style.size} menuSquares={2} ariaLabel="Font size" onchange={size => setRunStyle("size", size, "Font size")}>
    {#snippet trigger()}<span class="dd-trigger-label size">{style.size === undefined ? "" : Math.round(style.size * 10) / 10}</span>{/snippet}
  </Dropdown>
</div>
<button class="icon-button theme-control" type="button" aria-label="Grow font" title={titleOf("grow-font")} disabled={!state} onclick={() => stepFontSize(1)}><iconify-icon icon="mdi:format-font-size-increase"></iconify-icon></button>
<button class="icon-button theme-control" type="button" aria-label="Shrink font" title={titleOf("shrink-font")} disabled={!state} onclick={() => stepFontSize(-1)}><iconify-icon icon="mdi:format-font-size-decrease"></iconify-icon></button>
{#each TOGGLES as t}
  <button class="icon-button theme-control" class:active={style[t.key] === true} type="button" aria-label={t.label} title={titleOf(t.command)} aria-pressed={style[t.key] === true}
    disabled={!state} onclick={() => toggleStyle(t.key, t.label)}><iconify-icon icon={t.icon}></iconify-icon></button>
{/each}
<div class="bar-slot sq-1"><ColorPicker value={state ? style.color ?? null : null} icon="mdi:format-color-text" label="Font colour" onchange={color => setRunStyle("color", color, "Font colour")} /></div>
<div class="bar-slot sq-1"><ColorPicker value={state ? style.highlight ?? null : null} icon="mdi:format-color-highlight" label="Highlight" allowNone onchange={color => setRunStyle("highlight", color, "Highlight")} /></div>
<button class="icon-button theme-control" class:active={style.baseline === "sup"} type="button" aria-label="Superscript" title={titleOf("superscript")} aria-pressed={style.baseline === "sup"} disabled={!state} onclick={() => toggleBaseline("sup")}><iconify-icon icon="mdi:format-superscript"></iconify-icon></button>
<button class="icon-button theme-control" class:active={style.baseline === "sub"} type="button" aria-label="Subscript" title={titleOf("subscript")} aria-pressed={style.baseline === "sub"} disabled={!state} onclick={() => toggleBaseline("sub")}><iconify-icon icon="mdi:format-subscript"></iconify-icon></button>
<div class="bar-slot sq-1">
  <Dropdown items={CASES} action menuSquares={5} triggerClass="icon-button" ariaLabel="Change case" title="Change case" onchange={changeTextCase}>
    {#snippet trigger()}<iconify-icon icon="mdi:format-letter-case"></iconify-icon>{/snippet}
  </Dropdown>
</div>
<div class="bar-slot sq-1">
  <Dropdown items={SPACINGS} value={style.spacing ?? (state ? 0 : undefined)} menuSquares={4} triggerClass="icon-button" ariaLabel="Character spacing" title="Character spacing" onchange={value => setRunStyle("spacing", value || null, "Character spacing")}>
    {#snippet trigger()}<iconify-icon icon="mdi:format-letter-spacing"></iconify-icon>{/snippet}
  </Dropdown>
</div>
<button class="icon-button theme-control" type="button" aria-label="Clear formatting" title={titleOf("clear-formatting")} disabled={!state} onclick={clearFormatting}><iconify-icon icon="mdi:format-clear"></iconify-icon></button>

<span class="ribbon-gap"></span>

<button class="icon-button theme-control" class:active={state?.list === "bullet"} type="button" aria-label="Bullets" title={titleOf("bullets")} aria-pressed={state?.list === "bullet"} disabled={!state} onclick={() => toggleList("bullet")}><iconify-icon icon="mdi:format-list-bulleted"></iconify-icon></button>
<button class="icon-button theme-control" class:active={state?.list === "number"} type="button" aria-label="Numbering" title={titleOf("numbering")} aria-pressed={state?.list === "number"} disabled={!state} onclick={() => toggleList("number")}><iconify-icon icon="mdi:format-list-numbered"></iconify-icon></button>
<button class="icon-button theme-control" type="button" aria-label="Decrease list level" title={titleOf("decrease-level", "Decrease level")} disabled={!state} onclick={() => changeLevel(-1)}><iconify-icon icon="mdi:format-indent-decrease"></iconify-icon></button>
<button class="icon-button theme-control" type="button" aria-label="Increase list level" title={titleOf("increase-level", "Increase level")} disabled={!state} onclick={() => changeLevel(1)}><iconify-icon icon="mdi:format-indent-increase"></iconify-icon></button>
{#each ALIGNS as a}
  <button class="icon-button theme-control" class:active={state?.align === a.value} type="button" aria-label={a.label} title={titleOf(`align-text-${a.value}`, a.label)} aria-pressed={state?.align === a.value}
    disabled={!state} onclick={() => setAlign(a.value)}><iconify-icon icon={a.icon}></iconify-icon></button>
{/each}
<div class="bar-slot sq-1">
  <Dropdown items={LINE_SPACINGS} value={state?.lineHeight} menuSquares={2} triggerClass="icon-button" ariaLabel="Line spacing" title="Line spacing" onchange={value => setParagraphKey("lineHeight", value, "Line spacing")}>
    {#snippet trigger()}<iconify-icon icon="mdi:format-line-spacing"></iconify-icon>{/snippet}
  </Dropdown>
</div>

<span class="ribbon-gap"></span>

<div class="bar-slot sq-1">
  <Dropdown items={VALIGNS} value={state?.vAlign} menuSquares={3} triggerClass="icon-button" ariaLabel="Vertical alignment" title="Vertical alignment" onchange={value => setBodyKey("Vertical alignment", "vAlign", value)}>
    {#snippet trigger()}<iconify-icon icon={VALIGNS.find(v => v.value === state?.vAlign)?.icon ?? "mdi:format-vertical-align-top"}></iconify-icon>{/snippet}
    {#snippet item(it)}<span class="icon-row"><iconify-icon icon={it.icon}></iconify-icon>{it.label}</span>{/snippet}
  </Dropdown>
</div>

<style>
  .new-slide { gap: var(--space-small); }
  .font-row { font-size: var(--font-size-normal); letter-spacing: normal; }
  .tag { flex: none; color: var(--muted); font-size: var(--font-size-small); font-family: var(--font-label); }  /* as DesignTab's */
  .placeholder { color: var(--dd-fg-dim); }  /* as the kit's own placeholder label */
  .size { font-family: var(--font-code); }
  .icon-row { display: flex; align-items: center; gap: var(--space-small); height: var(--full); }
</style>
