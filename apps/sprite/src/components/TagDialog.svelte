<!--
  Tags: a tag names a range of frames, plays them in its own direction, and is the unit of the timeline's Loop menu. One framed bar
  per tag: name, first and last frame (shown 1-based, stored 0-based), direction, colour (the app's colours, or any colour from the
  picker) and delete. Every edit is one undo step, made when the field is left. The list is a fixed-height region that scrolls under
  its sticky header, so the dialog keeps its size however many tags there are. Registers as refs.dialogs.tags; open(tagId) jumps to a tag.
-->
<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {squares} from "../aviary/bar/squares.js";
  import {ed, refs} from "../lib/app.svelte.js";
  import {DIRECTIONS, TAG_COLORS, selectedFrames} from "../lib/playback.js";

  const DIRECTION_ICONS = {forward: "mdi:arrow-right", reverse: "mdi:arrow-left", pingpong: "mdi:swap-horizontal"};
  const DIRECTION_NAMES = {forward: "Forward", reverse: "Reverse", pingpong: "Ping-pong"};
  const HINT = "Tags name a range of frames. Choose one in the Loop menu to play only its frames.";
  const LIST_BARS = 6;  // the region shows this many bars (the header and five tags) before it scrolls

  let modal, list = $state(), note = $state("");
  const doc = $derived(ed.doc);
  refs.dialogs.tags = {open};

  /** Command. Show the dialog; with a tag id, scroll to that tag and put the cursor in its name. */
  async function open(tagId) {
    note = "";
    modal.open();
    if (tagId != null) await focusName(tagId);
  }

  /** Command. Scroll a tag's bar into view and select its name. */
  async function focusName(tagId) {
    await tick();
    const field = list.querySelector(`[data-tag="${tagId}"] input[type="text"]`);
    field?.scrollIntoView({block: "nearest"});
    field?.focus();
    field?.select();
  }

  /** Command. Show a problem under the list (the dialog covers the status bar). */
  function complain(text) {
    note = text;
    ed.say(text);
  }

  /** Command. Add a tag over the selected frames (the frame range, or the current frame). */
  async function addTag() {
    const frames = selectedFrames(ed.frameRange, ed.frame);
    note = "";
    await focusName(doc.addTag(frames[0], frames.at(-1)));
  }

  /** Command. Rename from the field; an empty name is reported and the field goes back. */
  function setName(tag, event) {
    const input = event.currentTarget, name = input.value.trim();
    if (!name) { complain("A tag needs a name"); input.value = tag.name; return; }
    note = "";
    if (name !== tag.name) doc.setTag(tag.id, {name});
  }

  /** Command. Set a tag's first or last frame from a 1-based field; the other end follows when they would cross. */
  function setEdge(tag, edge, event) {
    const input = event.currentTarget, count = doc.frames.length, number = Number(input.value);
    if (!Number.isInteger(number) || number < 1 || number > count) {
      complain(`Frame numbers go from 1 to ${count}`);
      input.value = tag[edge] + 1;
      return;
    }
    note = "";
    const index = number - 1;
    const [from, to] = edge === "from" ? [index, Math.max(index, tag.to)] : [Math.min(index, tag.from), index];
    if (from !== tag.from || to !== tag.to) doc.setTag(tag.id, {from, to});
  }

  /** Command. Delete a tag and put the focus on the delete button of the tag that took its place (or on Add tag), so the dialog keeps the focus. */
  async function remove(tag) {
    const place = doc.tags.findIndex(t => t.id === tag.id);
    doc.removeTag(tag.id);
    await tick();
    const bars = list.querySelectorAll("[data-tag]");
    const target = bars[Math.min(place, bars.length - 1)]?.querySelector('button[aria-label="Delete tag"]') ?? list.closest("dialog").querySelector("footer button:last-of-type");
    target.focus();
  }

  /** Command. Change a tag field only when it differs (an unchanged value would still be an undo step). */
  function change(tag, fields) {
    note = "";
    if (Object.entries(fields).some(([key, value]) => tag[key] !== value)) doc.setTag(tag.id, fields);
  }
</script>

<Modal bind:this={modal} title="Tags" class="fit" cancel="Close">
  <div class="list" bind:this={list} style:--bars={LIST_BARS}>
    <div class="theme-toolbar framed head" aria-hidden="true">
      <span class="bar-label joined-control sq-3">Name</span>
      <span class="bar-label joined-control sq-2">From</span>
      <span class="bar-label joined-control sq-2">To</span>
      <span class="bar-label joined-control sq-3">Direction</span>
      <span class="bar-label joined-control sq-4">Colour</span>
      <span class="bar-label joined-control sq-1"></span>
      <div class="bar-fill"></div>
    </div>
    {#each doc.tags as tag (tag.id)}
      <div class="theme-toolbar framed" role="group" aria-label={`Tag ${tag.name}`} data-tag={tag.id}>
        <label class="joined-control bar-input sq-3"><input type="text" aria-label="Tag name" value={tag.name} onchange={event => setName(tag, event)} /></label>
        <label class="joined-control bar-input sq-2"><input type="number" min="1" max={doc.frames.length} aria-label="First frame" value={tag.from + 1} onchange={event => setEdge(tag, "from", event)} /></label>
        <label class="joined-control bar-input sq-2"><input type="number" min="1" max={doc.frames.length} aria-label="Last frame" value={tag.to + 1} onchange={event => setEdge(tag, "to", event)} /></label>
        {#each DIRECTIONS as direction}
          <button class="icon-button theme-control" class:active={tag.direction === direction} type="button" aria-label={DIRECTION_NAMES[direction]} title={DIRECTION_NAMES[direction]} aria-pressed={tag.direction === direction}
            onclick={() => change(tag, {direction})}><iconify-icon icon={DIRECTION_ICONS[direction]}></iconify-icon></button>
        {/each}
        <div class="joined-control swatches sq-3" role="group" aria-label="Colour">
          {#each TAG_COLORS as color}
            <button class="swatch" class:chosen={tag.color === color.value} type="button" style:background={color.value} aria-label={color.name} aria-pressed={tag.color === color.value} title={color.name}
              onclick={() => change(tag, {color: color.value})}></button>
          {/each}
        </div>
        <label class="joined-control picker sq-1" style:background={tag.color} title="Other colour"><input type="color" aria-label="Other colour" value={tag.color} onchange={event => change(tag, {color: event.currentTarget.value})} /></label>
        <button class="icon-button theme-control" type="button" aria-label="Delete tag" title="Delete" onclick={() => remove(tag)}><iconify-icon icon="mdi:delete-outline"></iconify-icon></button>
        <div class="bar-fill"></div>
      </div>
    {/each}
    {#if !doc.tags.length}<p class="empty">No tags yet.</p>{/if}
  </div>
  <p class="note" role="status">{note || HINT}</p>
  {#snippet actions()}<button class="theme-control primary" type="button" use:squares={{min: 2}} onclick={addTag}>Add tag</button>{/snippet}
</Modal>

<style>
  .list { position: relative; height: calc(var(--bars) * var(--toolbar-step) + var(--line-width)); overflow-y: auto; scrollbar-gutter: stable; }  /* a fixed height: the dialog never changes size with the number of tags */
  .list :global(.theme-toolbar).head { position: sticky; top: var(--zero); z-index: var(--sticky-layer); }  /* outranks the theme's `position: relative` on bars */
  .empty { position: absolute; inset: calc(2 * var(--toolbar-step)) var(--zero) var(--zero); margin: var(--zero); display: flex; align-items: center; justify-content: center; color: var(--muted); font-size: var(--font-size-small); }
  .note { margin: var(--space-medium) var(--zero) var(--zero); color: var(--muted); font-size: var(--font-size-small); min-height: calc(2 * var(--font-size-normal) * 1.4); max-width: calc(15 * var(--toolbar-step)); }  /* two lines kept: the dialog does not jump when the hint changes */
  .bar-input input { text-transform: none; letter-spacing: normal; }
  .bar-input input[type="number"] { text-align: center; }
  .bar-input input[type="text"] { text-align: left; }
  .swatches { display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(2, 1fr); padding: var(--zero); overflow: hidden; }
  .swatch { border: var(--zero); padding: var(--zero); cursor: pointer; position: relative; }
  .swatch:hover { z-index: var(--sticky-layer); outline: var(--line-width) solid var(--text); outline-offset: calc(-1 * var(--line-width)); }
  .swatch.chosen { z-index: var(--sticky-layer); outline: var(--inset-width) solid var(--text); outline-offset: calc(-1 * var(--inset-width)); box-shadow: inset var(--zero) var(--zero) var(--zero) var(--inset-width) var(--background); }
  .picker { cursor: pointer; overflow: hidden; }
  .picker input { position: absolute; inset: var(--zero); width: var(--full); height: var(--full); opacity: var(--zero); cursor: pointer; border: var(--zero); padding: var(--zero); }
  .picker:focus-within { z-index: var(--sticky-layer); border-color: var(--strong-line); }
</style>
