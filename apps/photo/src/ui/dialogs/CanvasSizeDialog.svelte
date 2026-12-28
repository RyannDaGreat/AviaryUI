<!-- CanvasSizeDialog: a new canvas size without scaling the picture; the anchor tile says where the old picture stays. -->
<script>
  import {sizeProblem} from "../../state/render.js";
  import Dialog from "./Dialog.svelte";
  import {activeEditor} from "../../state/app.svelte.js";
  import {resizeCanvas, replaceDocument} from "../../commands/image.js";

  const ANCHORS = [
    {x: 0, y: 0, icon: "mdi:arrow-top-left"}, {x: 0.5, y: 0, icon: "mdi:arrow-up"}, {x: 1, y: 0, icon: "mdi:arrow-top-right"},
    {x: 0, y: 0.5, icon: "mdi:arrow-left"}, {x: 0.5, y: 0.5, icon: "mdi:circle-small"}, {x: 1, y: 0.5, icon: "mdi:arrow-right"},
    {x: 0, y: 1, icon: "mdi:arrow-bottom-left"}, {x: 0.5, y: 1, icon: "mdi:arrow-down"}, {x: 1, y: 1, icon: "mdi:arrow-bottom-right"},
  ];
  const editor = activeEditor();
  let dialog;
  let width = $state(editor.doc.width), height = $state(editor.doc.height), anchor = $state(ANCHORS[4]);
  let valid = $derived(Number.isInteger(width) && Number.isInteger(height) && width >= 1 && height >= 1);  // a 0 px side has no pixels
  let problem = $derived(valid ? sizeProblem(width, height) : null);  // a size the graphics card cannot hold

  /**
   * Pure function. Where the old top-left corner lands on the new canvas for an anchor (0, 0.5 or 1 across and down).
   *
   * @example anchorOffset({x: 0.5, y: 0.5}, 100, 100, 200, 150) // {dx: 50, dy: 25}
   * @example anchorOffset({x: 0, y: 1}, 100, 100, 200, 150) // {dx: 0, dy: 50}
   */
  function anchorOffset(anchor, oldW, oldH, newW, newH) {
    return {dx: Math.round((newW - oldW) * anchor.x), dy: Math.round((newH - oldH) * anchor.y)};
  }

  /** Command. Resize the canvas as one history step and close. */
  function apply() {
    const {dx, dy} = anchorOffset(anchor, editor.doc.width, editor.doc.height, width, height);
    replaceDocument(editor, "Canvas size", resizeCanvas(editor.doc, width, height, dx, dy), "mdi:resize");
    dialog.done();
  }
</script>

<Dialog bind:this={dialog} title="Canvas size">
  <div class="fields">
    <div class="theme-toolbar framed"><span class="bar-label joined-control sq-3">Size</span>
      <label class="joined-control bar-input bar-fill"><input type="number" min="1" step="1" bind:value={width} aria-label="Width" /><span>W px</span></label>
      <label class="joined-control bar-input bar-fill"><input type="number" min="1" step="1" bind:value={height} aria-label="Height" /><span>H px</span></label></div>
  </div>
  <div class="tiles anchors" style="--tile-columns: 3">
    {#each ANCHORS as option (option.icon)}
      <button class="theme-control tile" class:active={anchor === option} type="button" aria-pressed={anchor === option} aria-label="Anchor {option.y === 0 ? 'top' : option.y === 1 ? 'bottom' : 'middle'} {option.x === 0 ? 'left' : option.x === 1 ? 'right' : 'centre'}" onclick={() => { anchor = option; }}><iconify-icon icon={option.icon}></iconify-icon></button>
    {/each}
  </div>
  {#if problem}<p class="note">{problem}</p>{/if}
  {#snippet actions()}<button class="theme-control primary" type="button" disabled={!valid || Boolean(problem)} onclick={apply}>Resize</button>{/snippet}
</Dialog>
