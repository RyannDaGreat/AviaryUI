<!--
  Image > Attributes: the picture's width and height in pixels. Answers {w, h}.
  Inputs (win.args): w, h, defaultSize {w, h}
-->
<script>
  import {untrack} from "svelte";
  import DialogFrame from "./DialogFrame.svelte";

  let {os, win} = $props();
  const uid = $props.id();
  const {defaultSize} = untrack(() => win.args);
  let w = $state(untrack(() => win.args.w)), h = $state(untrack(() => win.args.h));
  let first = $state();
  $effect(() => { first?.select(); });

  /** Pure function. A typed size as a whole number of at least 1 pixel. Example: whole("12.7") // 12 */
  function whole(value) { return Math.max(1, Math.floor(Number(value) || 1)); }
</script>

<DialogFrame {os} {win} value={() => ({w: whole(w), h: whole(h)})}>
  <fieldset class="r-group">
    <legend>Size in pixels</legend>
    <div class="grid">
      <label for="{uid}-attr-w">Width:</label><input id="{uid}-attr-w" class="r-field num" type="number" min="1" bind:value={w} bind:this={first} />
      <label for="{uid}-attr-h">Height:</label><input id="{uid}-attr-h" class="r-field num" type="number" min="1" bind:value={h} />
    </div>
  </fieldset>
  {#snippet extra()}
    <button type="button" class="r-btn" onclick={() => { w = defaultSize.w; h = defaultSize.h; }}>Default</button>
  {/snippet}
</DialogFrame>

<style>
  .grid { --label-gap: 8px; --num-w: 64px; display: grid; grid-template-columns: auto var(--num-w); gap: var(--label-gap); align-items: center; }
  .num { width: var(--num-w); }
</style>
