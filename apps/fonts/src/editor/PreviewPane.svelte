<!--
  The live preview: an editable line of text drawn from the font being edited. "Live" lays the glyphs out itself (advances,
  kerning, the switched-on feature's substitutions) and redraws while a point is dragged. "Browser" exports the font, loads it as
  a real FontFace and lets the browser draw the text, so kerning and font-feature-settings are the browser's own.
-->
<script>
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {editor} from "./store.svelte.js";
  import Field from "./Field.svelte";
  import * as P from "./pathmodel.js";
  import {glyphSvg} from "./fontdoc.js";
  import {layoutText} from "./layout.js";

  const SIZE_STEP = 4;
  const MIN_SIZE_PX = 1;  // 0 or less gives the preview SVG a 0 or negative height (invalid), and below 1 px a whole em is under one pixel
  const doc = $derived(editor.doc);
  const preview = $derived(editor.preview);
  const features = $derived(new Set(preview.feature ? [preview.feature] : []));
  const featureItems = $derived([{value: "", label: "No feature"}, ...[...new Set(doc.subs.map(sub => sub.feature))].sort().map(feature => ({value: feature, label: feature}))]);
  const layout = $derived(layoutText(doc, preview.text, features, index => index === editor.current ? editor.advance : doc.glyphs[index].advance));
  const scale = $derived(preview.size / doc.meta.unitsPerEm);
  const em = $derived(doc.meta.ascender - doc.meta.descender);
  const livePath = $derived(editor.live ? P.commandsToSvg(P.contoursToCommands(editor.contours, false)) : null);
  /** Query. SVG path of glyph `index` for the live preview; the glyph being dragged uses its live outline. */
  const pathOf = index => index === editor.current && livePath !== null ? livePath : glyphSvg(doc.glyphs[index]);

  // the browser render needs the exported font: ask for a fresh one whenever it is switched on
  $effect(() => { if (preview.mode === "browser" && !editor.browser.family) editor.refreshBrowserFont(); });
</script>

<div class="preview-pane">
  <div class="theme-toolbar" aria-label="Preview controls">
    <div class="bar-field"><input type="text" value={preview.text} oninput={event => editor.setPreview({text: event.currentTarget.value})} placeholder="Type to preview this font" aria-label="Preview text" autocomplete="off" spellcheck="false" /></div>
    <Field label="Size" value={preview.size} onchange={value => editor.setPreview({size: Math.max(MIN_SIZE_PX, value)})} step={SIZE_STEP} />
    <button class="theme-control" class:active={preview.mode === "live"} type="button" aria-pressed={preview.mode === "live"} use:squares={{min: 2}} title="Draw with the editor's own layout (redraws while you drag)" onclick={() => editor.setPreview({mode: "live"})}>Live</button>
    <button class="theme-control" class:active={preview.mode === "browser"} type="button" aria-pressed={preview.mode === "browser"} use:squares={{min: 3}} title="Export the font and let the browser draw it" onclick={() => editor.setPreview({mode: "browser"})}>Browser</button>
    <div class="bar-slot sq-4 bar-dropdown">
      <Dropdown items={featureItems} value={preview.feature} ariaLabel="Apply an OpenType feature" onchange={feature => editor.setPreview({feature})}>
        {#snippet trigger(current)}<iconify-icon icon="mdi:format-font"></iconify-icon><span class="dropdown-value">{current?.value ? `Apply ${current.label}` : "Feature"}</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
      </Dropdown>
    </div>
  </div>

  <div class="render" class:browser={preview.mode === "browser"}>
    {#if preview.mode === "live"}
      <svg width={Math.max(1, layout.width * scale)} height={em * scale} role="img" aria-label="Preview of {preview.text}">
        <g transform="scale({scale} {-scale}) translate(0 {-doc.meta.ascender})">
          {#each layout.items as item, i (i)}<path transform="translate({item.x} 0)" d={pathOf(item.index)} />{/each}
        </g>
      </svg>
    {:else if editor.browser.family}
      <div class="browser-line" style:font-family={`"${editor.browser.family}"`} style:font-size="{preview.size}px" style:font-feature-settings={preview.feature ? `"${preview.feature}" 1` : "normal"} data-family={editor.browser.family}>{preview.text}</div>
    {:else}
      <p class="wait" role="status">{editor.browser.error || "Preparing the font for the browser…"}</p>
    {/if}
  </div>
</div>

<style>
  .preview-pane { display: flex; flex-direction: column; height: var(--full); min-width: var(--zero); }
  .render { flex: 1; min-height: var(--zero); overflow: auto; background: var(--canvas); margin-top: calc(-1 * var(--line-width)); padding: var(--space-medium) var(--space-large); display: flex; align-items: center; }
  .render svg { flex: none; fill: var(--text); overflow: visible; }
  .browser-line { color: var(--text); white-space: pre; letter-spacing: normal; font-kerning: normal; line-height: normal; }  /* no tracking: the pair kerning is what shows */
  .wait { color: var(--muted); margin: var(--zero); }
  .dropdown-value { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
  .preview-pane :global(.field) { flex: none; width: var(--editor-field-width); }
  .bar-slot :global(.dd-trigger iconify-icon:last-child) { margin-left: auto; }
</style>
