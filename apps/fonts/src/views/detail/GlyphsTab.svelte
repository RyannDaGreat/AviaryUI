<!--
  GlyphsTab: every character of the bundled file in a grid, and an inspector for the chosen one (outline with metric lines, advance, code point).
  Props: entry, inspection (from inspectFont, or null while it loads).
-->
<script>
  import {cssStack} from "../../lib/fontload.js";
  import {codeLabel} from "../../lib/inspect.js";

  let {entry, inspection} = $props();
  let chosen = $state(null);
  const code = $derived(chosen ?? inspection?.codes.find(each => each === 0x41) ?? inspection?.codes[0] ?? null);
  const glyph = $derived(inspection && code !== null ? inspection.font.charToGlyph(String.fromCodePoint(code)) : null);
  const unitsPerEm = $derived(inspection?.unitsPerEm ?? 1000);
  const PAD = 0.1;  // padding around the outline in the inspector, as a fraction of an em
  const outline = $derived(glyph ? glyph.getPath(0, 0, unitsPerEm).toPathData(2) : "");
  const view = $derived(glyph && inspection ? {x: -PAD * unitsPerEm, y: -inspection.ascender - PAD * unitsPerEm, w: glyph.advanceWidth + 2 * PAD * unitsPerEm, h: inspection.ascender - inspection.descender + 2 * PAD * unitsPerEm} : null);
  const box = $derived(glyph ? glyph.getBoundingBox() : null);
</script>

<div class="glyphs">
  <div class="grid" role="listbox" aria-label="Characters in the font" style:font-family={cssStack(entry)}>
    {#if !inspection}<p class="hint" style:font-family="var(--font-interface)">Reading the font file…</p>{/if}
    {#each inspection?.codes ?? [] as each (each)}
      <button class="glyph" class:chosen={each === code} type="button" role="option" aria-selected={each === code} aria-label={codeLabel(each)} onclick={() => { chosen = each; }}>{String.fromCodePoint(each)}</button>
    {/each}
  </div>
  <aside class="inspector" aria-label="Glyph inspector">
    {#if glyph && view}
      <svg viewBox="{view.x} {view.y} {view.w} {view.h}" role="img" aria-label="Outline of {String.fromCodePoint(code)}">
        <line class="guide" x1={view.x} x2={view.x + view.w} y1="0" y2="0" /><line class="guide" x1={view.x} x2={view.x + view.w} y1={-inspection.ascender} y2={-inspection.ascender} />
        <line class="guide" x1={view.x} x2={view.x + view.w} y1={-inspection.descender} y2={-inspection.descender} />
        <line class="guide" x1="0" x2="0" y1={view.y} y2={view.y + view.h} /><line class="guide" x1={glyph.advanceWidth} x2={glyph.advanceWidth} y1={view.y} y2={view.y + view.h} />
        <path d={outline} class="outline" />
      </svg>
      <dl>
        <dt>Character</dt><dd>{String.fromCodePoint(code)} {codeLabel(code)}</dd>
        <dt>Glyph name</dt><dd>{glyph.name}</dd>
        <dt>Advance</dt><dd>{glyph.advanceWidth} / {unitsPerEm}</dd>
        <dt>Left bearing</dt><dd>{Math.round(box.x1)}</dd>
        <dt>Right bearing</dt><dd>{Math.round(glyph.advanceWidth - box.x2)}</dd>
        <dt>Points</dt><dd>{glyph.path.commands.length} segments</dd>
      </dl>
    {:else}<p class="hint">Choose a character.</p>{/if}
  </aside>
</div>

<style>
  .glyphs { display: flex; height: var(--full); min-height: var(--zero); }
  .grid { flex: 1; min-width: var(--zero); overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--glyph-cell), 1fr)); grid-auto-rows: var(--glyph-cell); align-content: start; gap: var(--line-width); background: var(--line); padding: var(--zero) var(--line-width) var(--line-width) var(--zero); }
  .glyph { border: var(--zero); background: var(--panel); font-size: var(--glyph-size); color: var(--text); cursor: pointer; position: relative; padding: var(--zero); }
  .glyph:hover { background: var(--hover); outline: var(--line-width) solid var(--strong-line); z-index: var(--sticky-layer); }
  .glyph.chosen { background: var(--accent); color: var(--accent-contrast); }
  .hint { margin: var(--space-large); color: var(--muted); grid-column: 1 / -1; background: var(--panel); }
  .inspector { width: calc(9 * var(--toolbar-step) + var(--line-width)); flex: none; border-left: var(--line-width) solid var(--line); display: flex; flex-direction: column; overflow: auto; background: var(--panel); }
  svg { width: var(--full); height: calc(9 * var(--toolbar-step)); flex: none; border-bottom: var(--line-width) solid var(--line); background: var(--canvas); }
  .guide { stroke: var(--line); stroke-width: var(--line-width); vector-effect: non-scaling-stroke; }
  .outline { fill: var(--text); }
  dl { margin: var(--zero); display: grid; grid-template-columns: auto 1fr; }
  dt, dd { margin: var(--zero); height: var(--row-height); display: flex; align-items: center; padding: var(--zero) var(--text-inset); border-bottom: var(--line-width) solid var(--line); }
  dt { color: var(--muted); font-size: var(--font-size-small); text-transform: uppercase; }
  dd { justify-content: flex-end; font-family: var(--font-code); font-size: var(--font-size-small); }
</style>
