<!--
  GeometrySection — the Format pane's position, size, rotation, flips, aspect lock, opacity and (for one element) name.
  One element shows its own box (unrotated, as presentation programs do); several show their common bounds, and editing
  them moves or scales the whole selection. A blank field means the selected values differ. Scrubbing a field's label is
  one undo step.
-->
<script>
  import NumberField from "../../components/ui/NumberField.svelte";
  import {app, edit, beginGesture, endGesture} from "../../lib/state/app.svelte.js";
  import {boxOf} from "../../lib/model/deck.js";
  import {visualBounds, unionBounds, mapElement, centerOf, MIN_SIZE, normalizeAngle} from "../../lib/model/geometry.js";
  import {drawnSelection, movableSelection, liveElement, startCopies, afterGeometry, flipSelection} from "../../canvas/commands.svelte.js";

  let {elements = []} = $props();  // the FormatPane's selection; geometry is read as drawn (placeholders resolved)
  const drawn = $derived(elements.length ? drawnSelection() : []);
  const one = $derived(drawn.length === 1 && drawn[0].type !== "connector" ? drawn[0] : null);
  const frame = $derived(one ? {x: one.x, y: one.y, w: one.w, h: one.h} : drawn.length ? unionBounds(drawn.map(el => el.type === "connector" ? boxOf(el) : visualBounds(el))) : null);
  const rot = $derived(same(drawn.map(el => el.rot ?? 0)));
  const opacity = $derived(same(drawn.map(el => el.opacity ?? 1)));
  const locked = $derived(drawn.length > 0 && drawn.every(el => el.lockAspect ?? el.type === "image"));
  const canRotate = $derived(drawn.some(el => el.type !== "connector"));

  /** Pure function. The common value of a list, or undefined when they differ. @example same([2, 2]) // 2 @example same([1, 2]) // undefined */
  function same(values) {
    return values.length && values.every(v => v === values[0]) ? values[0] : undefined;
  }

  /** Command. Scrubbing a field is one undo step. @param {"start"|"end"} phase */
  function gesture(phase) {
    if (phase === "start") beginGesture("Geometry"); else endGesture();
  }

  /**
   * Command. Give the selection a new frame: one element takes the box directly (keeping its centre when rotated); several
   * scale and move within their bounds. The aspect lock keeps the other side in proportion when one side changes.
   *
   * @param {string} label - undo label
   * @param {{x?: number, y?: number, w?: number, h?: number}} patch
   */
  function setFrame(label, patch) {
    const ids = movableSelection();
    if (!ids.length || !frame) return;
    const from = frame;
    const to = {...from, ...patch};
    if (locked && "w" in patch && !("h" in patch)) to.h = Math.max(MIN_SIZE, from.h * to.w / from.w);
    if (locked && "h" in patch && !("w" in patch)) to.w = Math.max(MIN_SIZE, from.w * to.h / from.h);
    if (one?.rot && ("w" in patch || "h" in patch)) { const c = centerOf(from); to.x = c.x - to.w / 2; to.y = c.y - to.h / 2; }
    edit(label, () => {
      const items = startCopies(ids);
      for (const {id, start} of items) {
        const next = one ? {...start, ...to, ...(start.type === "group" ? {children: start.children.map(child => mapElement(child, from, to))} : {})} : mapElement(start, from, to);
        Object.assign(liveElement(id), next);
      }
      afterGeometry();
    });
  }

  /** Command. Set the rotation of every selected element about its own centre. @param {number} deg */
  function setRotation(deg) {
    const ids = movableSelection();
    edit("Rotate", () => { for (const id of ids) { const el = liveElement(id); if (el.type !== "connector") el.rot = normalizeAngle(deg); } afterGeometry(); });
  }

  /** Command. Set a key on every selected element. @param {string} label @param {string} key @param {any} value */
  function setAll(label, key, value) {
    const ids = app.selection.slice();
    edit(label, () => { for (const id of ids) liveElement(id)[key] = value; });
  }
</script>

<div class="theme-toolbar pane-title"><span class="bar-label">Geometry</span></div>
{#if frame}
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Position</span>
    <NumberField class="sq-2" label="X" name="X position" value={frame.x} ongesture={gesture} onchange={x => setFrame("Move", {x})} />
    <NumberField class="sq-2" label="Y" name="Y position" value={frame.y} ongesture={gesture} onchange={y => setFrame("Move", {y})} />
  </div>
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Size</span>
    <!-- min MIN_SIZE: a zero side makes the scale factors that map children and crops infinite -->
    <NumberField class="sq-2" label="W" name="Width" value={frame.w} min={MIN_SIZE} ongesture={gesture} onchange={w => setFrame("Resize", {w})} />
    <NumberField class="sq-2" label="H" name="Height" value={frame.h} min={MIN_SIZE} ongesture={gesture} onchange={h => setFrame("Resize", {h})} />
    <button class="icon-button theme-control" class:active={locked} type="button" aria-label="Lock aspect ratio" aria-pressed={locked}
      onclick={() => setAll(locked ? "Free aspect ratio" : "Lock aspect ratio", "lockAspect", !locked)}><iconify-icon icon={locked ? "mdi:lock" : "mdi:lock-open-variant-outline"}></iconify-icon></button>
  </div>
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Rotation</span>
    <NumberField class="sq-2" label="↻" name="Rotation" unit="°" value={rot} decimals={1} disabled={!canRotate} ongesture={gesture} onchange={setRotation} />
    <button class="icon-button theme-control" type="button" aria-label="Flip horizontal" onclick={() => flipSelection("h")}><iconify-icon icon="mdi:flip-horizontal"></iconify-icon></button>
    <button class="icon-button theme-control" type="button" aria-label="Flip vertical" onclick={() => flipSelection("v")}><iconify-icon icon="mdi:flip-vertical"></iconify-icon></button>
  </div>
  <div class="theme-toolbar">
    <span class="bar-label sq-3">Opacity</span>
    <!-- 0–100: opacity is a fraction of full; values outside it are not drawable -->
    <NumberField class="sq-2" name="Opacity" unit="%" value={opacity === undefined ? undefined : opacity * 100} min={0} max={100} ongesture={gesture}
      onchange={v => setAll("Opacity", "opacity", Math.round(v) / 100)} />
  </div>
  {#if drawn.length === 1}
    <div class="theme-toolbar">
      <span class="bar-label sq-3">Name</span>
      <label class="bar-field"><input type="text" aria-label="Name" placeholder={drawn[0].type} value={drawn[0].name ?? ""}
        onchange={e => setAll("Rename", "name", e.currentTarget.value.trim() || undefined)} /></label>
    </div>
  {/if}
{/if}
