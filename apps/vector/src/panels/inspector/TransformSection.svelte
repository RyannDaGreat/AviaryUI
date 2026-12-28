<!-- TRANSFORM: X, Y, W, H of the selection's world box, the aspect lock, rotation and flips. Size scales the objects about the box's top-left corner. -->
<script>
  import Section from "./Section.svelte";
  import Row from "./Row.svelte";
  import NumberField from "./NumberField.svelte";
  import {editor} from "../../editor/store.svelte.js";
  import {transformNodes, flipNodes} from "../../editor/commands.js";
  import {translate, scaleAbout, rotateAbout, decompose, nodeMatrix, isEmptyBox} from "../../doc/geom.js";
  import {applyDoc} from "./edit.js";
  import {ui} from "./state.svelte.js";
  import {wrapAngle} from "./values.js";

  const box = $derived(editor.selectionBox);
  const known = $derived(!isEmptyBox(box));
  const ids = $derived(editor.selection);
  const w = $derived(box.x2 - box.x1);
  const h = $derived(box.y2 - box.y1);
  const rotation = $derived(editor.selectedNodes.length === 1 ? wrapAngle(decompose(nodeMatrix(editor.selectedNodes[0])).rotation) : 0);

  /** Command. Moves the selection so its box's left edge (axis "x") or top edge ("y") is at v. */
  const move = (axis, v) => applyDoc(doc => transformNodes(doc, ids, axis === "x" ? translate(v - box.x1, 0) : translate(0, v - box.y1)), `move-${axis}`);

  /** Command. Scales the selection about its top-left corner to the typed width or height (both, with the aspect locked). */
  function resize(axis, v) {
    if (v <= 0) return;  // a zero-size box cannot be scaled back up: typing "0" on the way to "0.5" must not collapse the objects
    const s = axis === "x" ? v / w : v / h;
    const sx = axis === "x" || ui.lockAspect ? s : 1, sy = axis === "y" || ui.lockAspect ? s : 1;
    applyDoc(doc => transformNodes(doc, ids, scaleAbout(sx, sy, box.x1, box.y1)), `size-${axis}`);
  }
  /** Command. Rotates the selection about its box centre to the absolute angle deg (degrees). */
  const turn = deg => applyDoc(doc => transformNodes(doc, ids, rotateAbout(deg - rotation, (box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2)), "rotate");
  /** Command. Flips the selection along an axis. */
  const flip = axis => applyDoc(doc => flipNodes(doc, ids, axis));
</script>

<Section id="transform" title="Transform">
  <Row aria="Position">
    <NumberField label="X" ariaLabel="X position" suffix="px" value={known ? box.x1 : undefined} onchange={v => move("x", v)} />
    <NumberField label="Y" ariaLabel="Y position" suffix="px" value={known ? box.y1 : undefined} onchange={v => move("y", v)} />
  </Row>
  <Row aria="Size">
    <!-- disabled at zero size: a flat box has nothing to scale -->
    <NumberField label="W" ariaLabel="Width" suffix="px" value={known ? w : undefined} min={0} disabled={!known || w === 0} onchange={v => resize("x", v)} />
    <button class="theme-control ins-cell ins-square" type="button" aria-label="Lock aspect" title="Lock aspect" aria-pressed={ui.lockAspect} onclick={() => { ui.lockAspect = !ui.lockAspect; }}>
      <iconify-icon icon={ui.lockAspect ? "mdi:link-variant" : "mdi:link-variant-off"}></iconify-icon>
    </button>
    <NumberField label="H" ariaLabel="Height" suffix="px" value={known ? h : undefined} min={0} disabled={!known || h === 0} onchange={v => resize("y", v)} />
  </Row>
  <Row aria="Rotation and flip">
    <NumberField label="Rotate" ariaLabel="Rotation" suffix="°" value={rotation} live={false} onchange={turn} />
    <button class="theme-control ins-cell ins-square" type="button" aria-label="Flip horizontal" title="Flip horizontal" onclick={() => flip("x")}><iconify-icon icon="mdi:flip-horizontal"></iconify-icon></button>
    <button class="theme-control ins-cell ins-square" type="button" aria-label="Flip vertical" title="Flip vertical" onclick={() => flip("y")}><iconify-icon icon="mdi:flip-vertical"></iconify-icon></button>
  </Row>
</Section>
