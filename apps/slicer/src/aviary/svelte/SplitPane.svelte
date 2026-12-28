<!--
  SplitPane [visual, general] — styled resizable split pane layout.

  Renders positioned panes and draggable handles. Uses SplitView internally
  for state management and constraint resolution.
  Supports horizontal and vertical orientation, nesting, and theming
  via CSS custom properties.

  Usage:
    <SplitPane orientation="horizontal" splits={[0.3, 0.7]}>
      {#snippet children(paneIndex, paneCount)}
        <div>Pane {paneIndex} of {paneCount}</div>
      {/snippet}
    </SplitPane>

  Props beyond the layout ones: `minPanePx` is forwarded to SplitView unchanged —
  raise it when a pane's contents have a min-content width of their own.

  CSS custom properties (set on SplitPane or any ancestor):
    --sp-handle-size     Handle thickness (default: 4px)
    --sp-handle-color    Handle resting color (default: #444)
    --sp-handle-hover    Handle hover/active color (default: #007acc)
    --sp-handle-hit-pad  Extra hit-area padding (default: 4px)
    --sp-handle-transition Handle color transition (default: background-color 0.15s)
    --sp-handle-offset   How far each handle sits before its split (default: half the handle size)
-->
<script module>
  import {flushSync} from "svelte";

  const handles = new Map();
  let hovered = [], drag = null;

  /** Command. Highlight hit dividers together; perpendicular axes use a four-way cursor. @param {HTMLElement[]} nodes - Hit handles. */
  function highlightHandles(nodes) {
    const cursor = new Set(nodes.map(node => node.getAttribute("aria-orientation"))).size > 1 ? "move" : nodes[0]?.getAttribute("aria-orientation") === "horizontal" ? "col-resize" : "row-resize";
    for (const node of hovered) { node.classList.remove("sp-hover"); node.style.removeProperty("cursor"); }
    for (const node of nodes) { node.classList.add("sp-hover"); node.style.cursor = cursor; }
    hovered = nodes;
    return cursor;
  }

  /** Query. Browser hit-testing includes pseudo-element reach and ancestor clipping, but ignores dividers covered by other UI. @param {PointerEvent} event - Pointer position/target. @returns {HTMLElement[]} Visible hit handles. */
  function hitHandles(event) {
    if (!handles.has(event.target)) return [];
    return document.elementsFromPoint(event.clientX, event.clientY).filter(node => handles.has(node));
  }

  /** Command. Update hover, or move every captured controller outermost first so nested geometry is current. @param {PointerEvent} event - Pointer motion. */
  function moveHandles(event) {
    if (!drag) { highlightHandles(hitHandles(event)); return; }
    if (event.pointerId !== drag.id) return;
    for (const actions of drag.controllers.keys()) flushSync(() => actions.moveDrag(event));
  }

  /** Command. Capture all hit handles, sharing one pointer lifetime across their existing controllers. @param {PointerEvent} event - Primary pointer press. */
  function beginHandles(event) {
    if (drag || event.button !== 0 || !event.isPrimary) return;
    const nodes = hitHandles(event).sort((a, b) => a.parentElement === b.parentElement ? handles.get(a).index - handles.get(b).index
      : a.parentElement.contains(b) ? -1 : b.parentElement.contains(a) ? 1 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    if (!nodes.length) return;
    const controllers = Map.groupBy(nodes.map(node => handles.get(node)), ({actions}) => actions);
    drag = {id: event.pointerId, target: event.target, controllers};
    document.documentElement.style.setProperty("--sp-drag-cursor", highlightHandles(nodes));
    document.documentElement.classList.add("sp-resizing");
    event.target.setPointerCapture(event.pointerId);
    for (const [actions, hits] of controllers) actions.beginDrag(hits.map(hit => hit.index), event, true);
  }

  /** Command. Release capture and every controller on pointer release, cancel, lost capture, blur or unmount. @param {Event} [event] - Optional ending event. */
  function endHandles(event) {
    if (!drag || (event?.pointerId !== undefined && event.pointerId !== drag.id)) return;
    const ended = drag;
    drag = null;
    for (const actions of ended.controllers.keys()) actions.endDrag();
    if (ended.target.hasPointerCapture(ended.id)) ended.target.releasePointerCapture(ended.id);
    document.documentElement.classList.remove("sp-resizing");
    document.documentElement.style.removeProperty("--sp-drag-cursor");
    highlightHandles([]);
  }

  const listeners = [["pointermove", moveHandles], ["pointerdown", beginHandles], ["pointerup", endHandles], ["pointercancel", endHandles], ["lostpointercapture", endHandles], ["blur", endHandles]];

  /** Command. Register a divider and share window listeners only while handles exist. @param {HTMLElement} node - Handle. @param {object} value - Controller and index. @returns {object} Svelte action lifecycle. */
  function registerHandle(node, value) {
    if (!handles.size) for (const listener of listeners) window.addEventListener(...listener);
    handles.set(node, value);
    return {
      update(value) { handles.set(node, value); },
      destroy() {
        if (drag?.controllers.has(handles.get(node).actions)) endHandles();
        highlightHandles(hovered.filter(item => item !== node));
        handles.delete(node);
        if (!handles.size) for (const listener of listeners) window.removeEventListener(...listener);
      }
    };
  }
</script>
<script>
  import SplitView from "./SplitView.svelte";

  // -- Layout helpers (general) -----------------------------------------------

  /**
   * Pure function, general. Fractional start position of pane `index`
   * within a split layout.
   *
   * @param {number[]} splits - Split positions
   * @param {number} index - Pane index
   * @returns {number} Fractional start (0 for first pane)
   *
   * @example paneStart([], 0) // 0
   * @example paneStart([0.3, 0.7], 0) // 0
   * @example paneStart([0.3, 0.7], 1) // 0.3
   * @example paneStart([0.3, 0.7], 2) // 0.7
   */
  function paneStart(splits, index) {
    return index === 0 ? 0 : splits[index - 1];
  }

  /**
   * Pure function, general. Fractional end position of pane `index`
   * within a split layout.
   *
   * @param {number[]} splits - Split positions
   * @param {number} index - Pane index
   * @returns {number} Fractional end (1 for last pane)
   *
   * @example paneEnd([], 0) // 1
   * @example paneEnd([0.3, 0.7], 0) // 0.3
   * @example paneEnd([0.3, 0.7], 1) // 0.7
   * @example paneEnd([0.3, 0.7], 2) // 1
   */
  function paneEnd(splits, index) {
    return index === splits.length ? 1 : splits[index];
  }

  /**
   * Pure function, general. Pixel position of a split, snapped so the pane before it is a whole number of squares
   * (Aviary rule #1). With pane overlap, pane k spans [split_{k-1} - 1, split_k), so a split at 1 + n·step
   * makes every pane except the last N·step + 1 px and the last pane takes the rest (fromEnd false). With fromEnd, splits
   * sit at length − n·step, so every pane except the first is whole squares and the first takes the rest (a right-anchored
   * side pane, like an assistant).
   *
   * @param {number} fraction - Split position in (0, 1)
   * @param {number} length - Container length in CSS pixels
   * @param {number} step - Square step (toolbar height minus line width); 0 disables snapping
   * @param {boolean} [fromEnd] - Snap from the container's end instead of its start
   * @returns {number} Whole-pixel position
   *
   * @example splitPixel(0.2, 1600, 39) // 313  (first pane 8 squares: 8·39 + 1)
   * @example splitPixel(0.75, 1371, 39) // 1015  (last pane 1014..1370 = 357 px: 9.13 squares, the remainder)
   * @example splitPixel(0.75, 1371, 39, true) // 1020  (last pane 1019..1370 = 352 = 9·39 + 1)
   * @example splitPixel(0.2, 1600, 0) // 320
   */
  function splitPixel(fraction, length, step, fromEnd = false) {
    const position = fraction * length;
    if (!(step > 0)) return Math.round(position);
    return fromEnd ? length - Math.round((length - position) / step) * step : 1 + Math.round((position - 1) / step) * step;
  }

  /**
   * Pure function, general. Inline CSS positioning a pane within a split layout.
   *
   * @param {object} state - SplitView state
   * @param {number} index - Pane index
   * @param {number} width - Rendered container width in CSS pixels
   * @param {number} height - Rendered container height in CSS pixels
   * @returns {string} Inline CSS string
   *
   * @example // computePaneStyle({splits:[0.5], orientation:"horizontal"}, 0, 100, 80)
   * @example // => "left:0px;width:50px;top:0;bottom:0;"
   */
  function computePaneStyle(state, index, width, height, step = 0, fromEnd = false) {
    const length = state.orientation === "horizontal" ? width : height;
    const start = index === 0 ? 0 : splitPixel(paneStart(state.splits, index), length, step, fromEnd);
    const end = index === state.splits.length ? length : splitPixel(paneEnd(state.splits, index), length, step, fromEnd);
    // Every pane after the first starts --sp-pane-overlap (one line) earlier, so neighbouring panes share their
    // edge column with the handle: a bar control at either pane edge draws its border on that one column, and a hovered
    // control (raised above the handle) shows all four edges. Without it the handle covered one edge (a horseshoe outline)
    // or sat beside the border (a double line).
    const overlap = index === 0 ? "0px" : "var(--sp-pane-overlap, 0px)";
    return state.orientation === "horizontal"
      ? `left:calc(${start}px - ${overlap});width:calc(${end - start}px + ${overlap});top:0;bottom:0;`
      : `top:calc(${start}px - ${overlap});height:calc(${end - start}px + ${overlap});left:0;right:0;`;
  }

  /**
   * Pure function, general. Inline CSS positioning a handle within a split layout.
   *
   * @param {object} state - SplitView state
   * @param {number} index - Handle index
   * @param {number} width - Rendered container width in CSS pixels
   * @param {number} height - Rendered container height in CSS pixels
   * @returns {string} Inline CSS string
   *
   * @example // computeHandleStyle({splits:[0.5], orientation:"horizontal"}, 0, 100, 80)
   * @example // => "left:50px"
   */
  function computeHandleStyle(state, index, width, height, step = 0, fromEnd = false) {
    const length = state.orientation === "horizontal" ? width : height;
    const position = splitPixel(state.splits[index], length, step, fromEnd);
    return state.orientation === "horizontal"
      ? `left:${position}px`
      : `top:${position}px`;
  }

  // -- Component --------------------------------------------------------------

  let {
    /** @type {"horizontal"|"vertical"} */
    orientation = "horizontal",
    /** @type {number[]} Split positions, each in (0, 1) */
    splits = $bindable([0.5]),
    /** @type {(splits: number[]) => void} Called after drag ends */
    onchange = undefined,
    /**
     * @type {number|undefined} Pixel floor on every pane. Passed straight through
     * to SplitView, which owns both the behaviour and the DEFAULT — leaving this
     * `undefined` lets that default apply, so the number is written down once.
     */
    minPanePx = undefined,
    /** @type {"start"|"end"} Which end the whole-square panes are counted from; "end" keeps a right/bottom side pane whole squares and gives the first pane the remainder */
    snapFrom = "start",
    /** Snippet receiving (paneIndex, paneCount) for each pane */
    children: paneContent,
  } = $props();
  let layoutWidth = $state(0);
  let layoutHeight = $state(0);
  let layoutElement = $state();
  // Square step read from the theme tokens, so snapping follows --toolbar-height (Aviary rule #1: panes are whole squares).
  const step = $derived(layoutElement && layoutWidth ? parseFloat(getComputedStyle(layoutElement).getPropertyValue("--toolbar-height")) - 1 : 0);
</script>

<SplitView {orientation} bind:splits {onchange} {minPanePx}>
  {#snippet children(state, actions)}
    <div
      class="sp-layout"
      class:sp-horizontal={state.orientation === "horizontal"}
      class:sp-vertical={state.orientation === "vertical"}
      class:sp-dragging={state.dragging}
      bind:clientWidth={layoutWidth}
      bind:clientHeight={layoutHeight}
      bind:this={layoutElement}
    >
      {#each Array(state.paneCount) as _, i}
        <div class="sp-pane" style={computePaneStyle(state, i, layoutWidth, layoutHeight, step, snapFrom === "end")}>
          {@render paneContent(i, state.paneCount)}
        </div>
      {/each}

      {#each state.splits as _, i}
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions (Preserve the existing pointer-only divider interaction.) -->
        <div
          class="sp-handle"
          class:sp-active={state.dragIndex === i}
          style={computeHandleStyle(state, i, layoutWidth, layoutHeight, step, snapFrom === "end")}
          use:registerHandle={{actions, index: i}}
          role="separator"
          aria-orientation={state.orientation}
        ></div>
      {/each}
    </div>
  {/snippet}
</SplitView>

<style>
  /* Handle look is themeable via --sp-* set on ANY ancestor. Defaults live in
     the var() fallbacks below (not declared here) so an ancestor's value wins —
     declaring them on .sp-layout would block inherited overrides. */
  .sp-layout {
    position: relative;
    width: 100%;
    height: 100%;
  }

  .sp-layout.sp-dragging {
    user-select: none;
  }
  .sp-layout.sp-dragging .sp-pane {
    pointer-events: none;
  }

  .sp-pane {
    position: absolute;
    overflow: clip;  /* not hidden: focus() or scrollIntoView could scroll a hidden pane and leave the canvas behind (Penguin QA) */
  }

  .sp-handle {
    position: absolute;
    z-index: 10;
    transition: var(--sp-handle-transition, background-color 0.15s);
    background: var(--sp-handle-color, #444);
    touch-action: none;
  }

  .sp-handle::before {
    content: "";
    position: absolute;
    inset: calc(-1 * var(--sp-handle-hit-pad, 4px));
  }

  .sp-horizontal > .sp-handle {
    top: 0;
    bottom: 0;
    width: var(--sp-handle-size, 4px);
    margin-left: calc(-1 * var(--sp-handle-offset, calc(var(--sp-handle-size, 4px) / 2)));
    cursor: col-resize;
  }

  .sp-vertical > .sp-handle {
    left: 0;
    right: 0;
    height: var(--sp-handle-size, 4px);
    margin-top: calc(-1 * var(--sp-handle-offset, calc(var(--sp-handle-size, 4px) / 2)));
    cursor: row-resize;
  }

  :global(html.sp-resizing), :global(html.sp-resizing *) { cursor: var(--sp-drag-cursor) !important; }

  .sp-handle:hover,
  .sp-handle:global(.sp-hover),
  .sp-handle.sp-active {
    background: var(--sp-handle-hover, #007acc);
  }
</style>
