<!--
  TextEdit: types into a text node. A hidden textarea takes the keystrokes (so paste, IME, arrows and selection all work);
  the node itself is redrawn by the normal renderer on every keystroke, and this component draws the selection and caret
  from the same font metrics, so what you see while typing is what exports.
-->
<script>
  import {untrack} from "svelte";
  import {editor} from "../editor/store.svelte.js";
  import {setProps, parentMatrix} from "../editor/commands.js";
  import {fontFor, lines, layoutLine, anchorShift, letterSpacing} from "../doc/fonts.js";
  import {mul, nodeMatrix} from "../doc/geom.js";
  import {selectionRows, lineCol} from "./textcaret.js";
  import {commands, context} from "../editor/registry.svelte.js";

  let {vp} = $props();
  const CARET_WIDTH = 1.5;  // px
  const id = $derived(editor.editingText);
  const node = $derived(id ? editor.index.get(id)?.node : null);
  let area = $state();
  let caret = $state({start: 0, end: 0});

  /** Command. Focuses the hidden field with the node's text whenever a different node starts being edited. */
  $effect(() => {
    if (!id || !area) return;
    const n = untrack(() => editor.index.get(id)?.node);
    area.value = n?.text ?? "";
    area.focus();
    area.select();
    caret = {start: area.selectionStart, end: area.selectionEnd};
    editor.textArea = area;
    return () => { editor.textArea = null; };
  });

  /** Command. Copies the field's selection into reactive state. */
  const syncCaret = () => { if (area) caret = {start: area.selectionStart, end: area.selectionEnd}; };
  $effect(() => {
    document.addEventListener("selectionchange", syncCaret);
    return () => document.removeEventListener("selectionchange", syncCaret);
  });

  /** Command. Writes the typed text into the node (one merged undo step per editing session). */
  function input() {
    const value = area.value, target = id;
    editor.edit(doc => setProps(doc, [target], {text: value}), "text:" + target);
    syncCaret();
  }

  /** Command. Every key is kept from reaching the global shortcuts, except the registry's `typing` commands: they run from here (Esc and Ctrl/Cmd+Enter finish editing, Ctrl/Cmd+K opens the palette). */
  function keydown(e) {
    commands.keydown(e, context);
    e.stopPropagation();
  }

  const geometry = $derived.by(() => {
    const n = node;
    if (!n || n.onPath) return null;
    const font = fontFor(n), scale = n.size / font.unitsPerEm, spacing = letterSpacing(n);
    /** Query. Width of one line of text in the node's font, size and spacing (reads font data). */
    const widthOf = s => layoutLine(font, s, n.size, spacing).width;
    /** Query. The x offset of a line of width w for the node's alignment (reads `n.align`). */
    const shift = w => anchorShift(n.align, w);
    const text = n.text, rows = lines(n), lineHeight = n.size * n.leading;
    /** Query. The y of the top of a text line (its ascender line) in the node's space; `bottom` is the matching descender line. */
    const top = line => n.y + line * lineHeight - font.ascender * scale, bottom = line => n.y + line * lineHeight - font.descender * scale;
    const c = lineCol(text, caret.end), cx = n.x + shift(widthOf(rows[c.line] ?? "")) + widthOf((rows[c.line] ?? "").slice(0, c.col));
    const rects = caret.start === caret.end ? [] : selectionRows(text, caret.start, caret.end, widthOf, shift).map(r => ({x: n.x + r.x1, y: top(r.line), w: Math.max(r.x2 - r.x1, n.size / 4), h: bottom(r.line) - top(r.line)}));
    return {rects, caret: {x: cx, y1: top(c.line), y2: bottom(c.line)}, matrix: mul([vp.zoom, 0, 0, vp.zoom, vp.panX, vp.panY], mul(parentMatrix(editor.index, id), nodeMatrix(n)))};
  });
</script>

{#if id}
  <textarea class="field" bind:this={area} oninput={input} onkeydown={keydown} onkeyup={syncCaret} onpointerup={syncCaret} aria-label="Text being edited" spellcheck="false"></textarea>
  {#if geometry}
    <svg class="carets" aria-hidden="true">
      <g transform="matrix({geometry.matrix.join(' ')})">
        {#each geometry.rects as r}<rect class="selection" x={r.x} y={r.y} width={r.w} height={r.h} />{/each}
        <line class="caret" x1={geometry.caret.x} x2={geometry.caret.x} y1={geometry.caret.y1} y2={geometry.caret.y2} stroke-width={CARET_WIDTH} />
      </g>
    </svg>
  {:else if node}
    <p class="hint">Typing on a path: Esc finishes</p>
  {/if}
{/if}

<style>
  .field { position: absolute; left: var(--zero); top: var(--zero); width: var(--line-width); height: var(--line-width); opacity: 0; padding: var(--zero); border: var(--zero); resize: none; pointer-events: none; }
  .carets { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); pointer-events: none; overflow: hidden; }
  .selection { fill: color-mix(in srgb, var(--accent) 35%, transparent); }
  .caret { stroke: var(--accent); vector-effect: non-scaling-stroke; animation: blink 1s steps(1) infinite; }
  .hint { position: absolute; left: var(--space-medium); bottom: var(--space-medium); margin: var(--zero); padding: var(--space-small) var(--space-medium); background: var(--panel); border: var(--line-width) solid var(--line); color: var(--muted); font-size: var(--font-size-small); }
  @keyframes blink { 50% { opacity: 0; } }
</style>
