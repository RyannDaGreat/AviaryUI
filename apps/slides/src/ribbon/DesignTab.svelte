<!--
  DesignTab — the Design ribbon tab: the theme gallery (each theme's title slide), its colour variants, the theme
  colours dialog, the heading/body fonts (pairs or one by one), the slide background (Format pane) and Apply to all,
  the slide size, and slide master view. In master view the last group becomes the master tools: Close master (the
  accent button) and hide the master graphics on a layout; Apply to all (a slide action) is disabled there.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {app} from "../lib/state/app.svelte.js";
  import {THEMES, themeById, variantsOf, FONT_PAIRS} from "../lib/model/themes.js";
  import {FONTS, fontStack} from "../lib/model/fonts.js";
  import ThumbGallery from "../design/ThumbGallery.svelte";
  import MasterTools from "../design/MasterTools.svelte";
  import {themePreview} from "../design/previews.js";
  import {SLIDE_SIZES, sizePreset} from "../design/theme-ops.js";
  import {designDialogs} from "../design/dialogs.svelte.js";
  import {applyTheme, applyVariant, setThemeFonts, setSlideSize, formatBackground, applyBackgroundToAll, openMasterView} from "../design/design-commands.svelte.js";

  const theme = $derived(app.deck.theme);
  const variants = $derived(variantsOf(theme.id));
  const variantName = $derived(variants.find(v => v.id === theme.variant)?.name ?? "Custom");
  const master = $derived(app.view === "master");
  const preset = $derived(sizePreset(app.deck.size));
  const fontItems = FONTS.map(font => ({value: font.family, label: font.family}));
  const pairItems = FONT_PAIRS.map(pair => ({value: pair.id, label: pair.name}));
  const sizeItems = [...SLIDE_SIZES.map(s => ({value: s.value, label: s.label})), {value: "custom", label: "Custom size…", separator: true}];
  const SWATCHES = ["background", "accent1", "accent2", "accent3"];  // the colours a variant's trigger shows: its ground and first accents

  /** Query. The theme gallery's tiles: each built-in theme's title slide in its default colours. */
  const themeItems = () => THEMES.map(t => ({id: t.id, label: t.name, deck: themePreview(themeById(t.id), t.name, t.variants[0].name)}));

  /** Query. The variant gallery's tiles: this deck's theme (fonts and art) in each of its colour variants. */
  const variantItems = () => {
    const current = $state.snapshot(app.deck.theme);
    return variants.map(v => ({id: v.id, label: v.name, deck: themePreview({...current, colors: v.colors}, current.name, v.name)}));
  };

  /** Command. Pick a slide size preset, or open the custom size dialog. @param {string} value */
  function pickSize(value) {
    if (value === "custom") { designDialogs.size = true; return; }
    const size = SLIDE_SIZES.find(s => s.value === value);
    setSlideSize({w: size.w, h: size.h});
  }
</script>


<div class="bar-slot sq-5">
  <ThumbGallery items={themeItems} value={theme.id} columns={4} menuSquares={14} ariaLabel="Themes" title="Themes" onpick={id => applyTheme(id)}>
    {#snippet face()}<iconify-icon icon="mdi:palette-swatch-variant"></iconify-icon><span class="dd-trigger-label">{theme.name}</span>{/snippet}
  </ThumbGallery>
</div>
<div class="bar-slot sq-4" inert={!variants.length}>
  <ThumbGallery items={variantItems} value={theme.variant} columns={2} menuSquares={8} ariaLabel="Colour variants" title="Variants" onpick={applyVariant}>
    {#snippet face()}
      <span class="swatches" class:off={!variants.length}>{#each SWATCHES as slot}<span class="swatch" style:background={theme.colors[slot]}></span>{/each}</span>
      <span class="dd-trigger-label">{variantName}</span>
    {/snippet}
  </ThumbGallery>
</div>
<button class="icon-button theme-control" type="button" aria-label="Theme colours" onclick={() => designDialogs.colors = true}><iconify-icon icon="mdi:palette-outline"></iconify-icon></button>

<span class="ribbon-gap"></span>

<div class="bar-slot sq-1">
  <Dropdown items={pairItems} action menuSquares={8} triggerClass="icon-button" ariaLabel="Font pairs" title="Font pairs" onchange={id => { const p = FONT_PAIRS.find(x => x.id === id); setThemeFonts({heading: p.heading, body: p.body}); }}>
    {#snippet trigger()}<iconify-icon icon="mdi:format-font"></iconify-icon>{/snippet}
    {#snippet item(it)}
      {@const pair = FONT_PAIRS.find(x => x.id === it.value)}
      <span class="font-row"><span style:font-family={fontStack(pair.heading)}>{pair.heading}</span><span class="dim">/</span><span style:font-family={fontStack(pair.body)}>{pair.body}</span></span>
    {/snippet}
  </Dropdown>
</div>
<div class="bar-slot sq-4">
  <Dropdown items={fontItems} value={theme.fonts.heading} menuSquares={5} ariaLabel="Heading font" title="Heading font" onchange={heading => setThemeFonts({heading})}>
    {#snippet trigger()}<span class="tag">H</span><span class="dd-trigger-label" style:font-family={fontStack(theme.fonts.heading)}>{theme.fonts.heading}</span>{/snippet}
    {#snippet item(it)}<span class="font-row" style:font-family={fontStack(it.value)}>{it.label}</span>{/snippet}
  </Dropdown>
</div>
<div class="bar-slot sq-4">
  <Dropdown items={fontItems} value={theme.fonts.body} menuSquares={5} ariaLabel="Body font" title="Body font" onchange={body => setThemeFonts({body})}>
    {#snippet trigger()}<span class="tag">B</span><span class="dd-trigger-label" style:font-family={fontStack(theme.fonts.body)}>{theme.fonts.body}</span>{/snippet}
    {#snippet item(it)}<span class="font-row" style:font-family={fontStack(it.value)}>{it.label}</span>{/snippet}
  </Dropdown>
</div>

<span class="ribbon-gap"></span>

<button class="theme-control labelled" type="button" use:squares={{min: 3}} onclick={formatBackground}><iconify-icon icon="mdi:format-paint"></iconify-icon>Background</button>
<button class="theme-control labelled" type="button" use:squares={{min: 3}} disabled={master} onclick={applyBackgroundToAll}><iconify-icon icon="mdi:checkbox-multiple-marked-outline"></iconify-icon>Apply to all</button>

<span class="ribbon-gap"></span>

<div class="bar-slot sq-3">
  <Dropdown items={sizeItems} value={preset} menuSquares={5} ariaLabel="Slide size" title="Slide size" onchange={pickSize}>
    {#snippet trigger()}<iconify-icon icon="mdi:aspect-ratio"></iconify-icon><span class="dd-trigger-label">{preset === "custom" ? "Custom" : preset}</span>{/snippet}
  </Dropdown>
</div>

<span class="ribbon-gap"></span>
{#if master}<MasterTools />{:else}<button class="theme-control labelled" type="button" use:squares={{min: 3}} onclick={openMasterView}><iconify-icon icon="mdi:view-quilt-outline"></iconify-icon>Slide master</button>{/if}<!-- (lead) last in the tab, so entering master view moves no other control -->

<style>
  .labelled { gap: var(--space-small); }
  .swatches { display: flex; flex: none; box-shadow: 0 0 0 var(--line-width) var(--line); }
  .swatches.off { opacity: var(--disabled-ink); }
  .swatch { width: var(--swatch-size); height: var(--swatch-size); }
  .tag { flex: none; color: var(--muted); font-size: var(--font-size-small); font-family: var(--font-label); }
  .font-row { display: flex; gap: var(--space-small); align-items: center; font-size: var(--font-size-normal); letter-spacing: normal; }
  .dim { color: var(--muted); }
</style>
