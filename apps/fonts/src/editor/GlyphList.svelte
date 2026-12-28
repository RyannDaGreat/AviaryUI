<!--
  The glyph list: every glyph of the font as a tile showing its real outline, searchable by character, code or name, with
  edited and new glyphs marked and empty glyphs shown as slots. Only the rows in view are rendered.
-->
<script>
  import {tick, untrack} from "svelte";
  import Dropdown from "../aviary/svelte/Dropdown.svelte";
  import {editor} from "./store.svelte.js";
  import {glyphSvg, cmdsOf} from "./fontdoc.js";
  import {glyphMatches, glyphLabel, codeLabel} from "./layout.js";
  import {promptText} from "./prompt.svelte.js";
  import {tokenPx} from "./tokens.js";

  const OVERSCAN_ROWS = 2;  // rows rendered beyond the edge of the list
  const FILTERS = [{value: "all", label: "All"}, {value: "edited", label: "Edited"}, {value: "new", label: "New"}, {value: "empty", label: "Empty"}];

  let box = $state(), width = $state(0), height = $state(0), scrollTop = $state(0);
  let cellWidth = $state(0), cellHeight = $state(0), gap = $state(0);

  $effect(() => { if (box) { cellWidth = tokenPx("--editor-cell-width"); cellHeight = tokenPx("--editor-cell-height"); gap = tokenPx("--line-width"); } });

  const matches = $derived.by(() => {
    const query = editor.query, filter = editor.filter, result = [];
    editor.doc.glyphs.forEach((glyph, index) => {
      if (!glyphMatches(glyph, query)) return;
      if (filter === "edited" && !glyph.edited) return;
      if (filter === "new" && !glyph.added) return;
      if (filter === "empty" && cmdsOf(glyph).length) return;
      result.push({glyph, index});
    });
    return result;
  });
  const columns = $derived(Math.max(1, Math.floor((width + gap) / (cellWidth + gap || 1))));
  const pitch = $derived(cellHeight + gap);
  const rowCount = $derived(Math.ceil(matches.length / columns));
  const firstRow = $derived(pitch ? Math.max(0, Math.floor(scrollTop / pitch) - OVERSCAN_ROWS) : 0);
  const lastRow = $derived(pitch ? Math.min(rowCount, Math.ceil((scrollTop + height) / pitch) + OVERSCAN_ROWS) : 0);
  const shown = $derived(matches.slice(firstRow * columns, lastRow * columns));
  const em = $derived(editor.doc.meta.ascender - editor.doc.meta.descender);

  // a new search or filter starts at the top of its results
  $effect(() => { editor.query; editor.filter; untrack(() => { if (box) box.scrollTop = 0; }); });

  // keep the current glyph in view when it changes (arrow keys, undo, a new glyph)
  $effect(() => {
    const index = editor.current, position = matches.findIndex(match => match.index === index);
    if (position < 0 || !box || !pitch || !height) return;  // `height` is read so this runs again once the list has been laid out
    tick().then(() => {
      const top = Math.floor(position / columns) * pitch, bottom = top + cellHeight;
      if (top < box.scrollTop) box.scrollTop = top; else if (bottom > box.scrollTop + height) box.scrollTop = bottom - height;
    });
  });

  /** Pure function. The thumbnail frame for a glyph: a viewBox as wide as the em box (wider for a wide glyph) and the shift that centres the advance. */
  function frameOf(glyph) {
    const boxWidth = Math.max(em, glyph.advance);
    return {viewBox: `0 0 ${boxWidth} ${em}`, transform: `translate(${(boxWidth - glyph.advance) / 2} ${editor.doc.meta.ascender}) scale(1 -1)`};
  }

  /** Command. Asks which glyphs to add (characters, codes or names) and adds them. Failures are shown in the banner. */
  async function addGlyphs() {
    const text = await promptText({title: "Add glyphs", label: "Characters", hint: "Type characters (abc), a code (U+00E9) or a glyph name (a.alt).", ok: "Add"});
    if (text !== null) editor.attempt(() => editor.addGlyphs(text), "Could not add glyphs");
  }
</script>

<div class="list-pane">
  <div class="theme-toolbar" aria-label="Glyph search">
    <div class="bar-field"><input type="search" bind:value={editor.query} placeholder="Search" aria-label="Search glyphs by character, code or name" autocomplete="off" spellcheck="false" /></div>
    <div class="bar-slot sq-3 bar-dropdown">
      <Dropdown items={FILTERS} value={editor.filter} ariaLabel="Show glyphs" onchange={value => editor.filter = value}>
        {#snippet trigger(current)}<span class="dropdown-value">{current?.label ?? "All"}</span><iconify-icon icon="mdi:chevron-down"></iconify-icon>{/snippet}
      </Dropdown>
    </div>
    <button class="icon-button theme-control" type="button" title="Add glyphs" aria-label="Add glyphs" onclick={addGlyphs}><iconify-icon icon="mdi:plus"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" title="Add basic Latin" aria-label="Add basic Latin" onclick={() => editor.attempt(() => editor.addBasicLatin(), "Could not add glyphs")}><iconify-icon icon="mdi:format-letter-case"></iconify-icon></button>
  </div>

  <div class="cells-box" bind:this={box} bind:clientWidth={width} bind:clientHeight={height} onscroll={() => scrollTop = box.scrollTop}>
    {#if !matches.length}
      <p class="none" role="status">No glyph matches.</p>
    {:else}
      <div class="spacer" style:height="{rowCount * pitch - gap}px">
        <div class="cells" style:transform="translateY({firstRow * pitch}px)" style:grid-template-columns="repeat({columns}, 1fr)">
          {#each shown as {glyph, index} (index)}
            {@const frame = frameOf(glyph)}
            <button type="button" class="cell" class:current={index === editor.current} class:empty={!cmdsOf(glyph).length} class:edited={glyph.edited} class:added={glyph.added}
              title="{glyph.name}{glyph.unicodes.length ? ` · ${codeLabel(glyph.unicodes[0])}` : ''}{glyph.added ? ' · new' : glyph.edited ? ' · edited' : ''}" aria-label="Glyph {glyph.name}" aria-pressed={index === editor.current} onclick={() => editor.selectGlyph(index)}>
              <svg viewBox={frame.viewBox} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
                {#if cmdsOf(glyph).length}<path transform={frame.transform} d={glyphSvg(glyph)} />{/if}
              </svg>
              {#if !cmdsOf(glyph).length}<span class="slot" aria-hidden="true">{glyphLabel(glyph)}</span>{/if}
              <span class="char" aria-hidden="true">{glyphLabel(glyph)}</span>
              {#if glyph.added}<span class="badge new" aria-hidden="true">new</span>{:else if glyph.edited}<span class="badge edit" aria-hidden="true"></span>{/if}
            </button>
          {/each}
        </div>
      </div>
    {/if}
  </div>
  <div class="theme-toolbar" aria-label="Glyph count">
    <span class="bar-text">{matches.length === editor.doc.glyphs.length ? `${matches.length} glyphs` : `${matches.length} of ${editor.doc.glyphs.length} glyphs`}</span>
  </div>
</div>

<style>
  .list-pane { display: flex; flex-direction: column; height: var(--full); min-width: var(--zero); }
  .cells-box { flex: 1; min-height: var(--zero); overflow-y: auto; margin: calc(-1 * var(--line-width)) var(--zero); background: var(--line); border-top: var(--line-width) solid var(--line); }
  .spacer { position: relative; }
  .cells { position: absolute; inset: var(--zero) var(--zero) auto; display: grid; gap: var(--line-width); }
  .cell { position: relative; height: var(--editor-cell-height); padding: var(--zero); border: var(--zero); background: var(--panel); color: var(--editor-thumb-ink); cursor: pointer; display: block; }
  .cell:hover { background: var(--hover); }
  .cell.current { background: var(--selection); box-shadow: inset var(--zero) calc(-1 * var(--line-width)) var(--accent); }
  .cell svg { position: absolute; inset: var(--space-small) var(--zero); width: var(--full); height: calc(var(--full) - 2 * var(--space-small)); fill: currentColor; }
  .cell.empty svg { display: none; }
  .slot { position: absolute; inset: var(--zero); display: grid; place-items: center; color: var(--editor-empty-ink); font-size: var(--editor-slot-size); opacity: var(--editor-slot-ink); }
  .char { position: absolute; left: var(--space-small); bottom: var(--space-small); color: var(--muted); font-family: var(--font-code); font-size: var(--font-size-small); line-height: 1; }
  .cell.empty .char { display: none; }
  .badge { position: absolute; top: var(--space-small); right: var(--space-small); }
  .badge.edit { width: var(--space-small); height: var(--space-small); background: var(--accent); }
  .badge.new { color: var(--accent); font-size: var(--font-size-small); text-transform: uppercase; letter-spacing: var(--letter-spacing); line-height: 1; }
  .none { margin: var(--space-large); color: var(--muted); background: var(--panel); }
  .dropdown-value { flex: 1; min-width: var(--zero); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
</style>
