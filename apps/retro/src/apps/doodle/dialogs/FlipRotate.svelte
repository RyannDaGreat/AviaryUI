<!--
  Image > Flip/Rotate: flip across either axis or rotate by quarter turns. Answers {op: "flipH"|"flipV"|"rotate", turns}.
-->
<script>
  import DialogFrame from "./DialogFrame.svelte";

  let {os, win} = $props();
  let op = $state("flipH"), turns = $state(1);
</script>

<DialogFrame {os} {win} value={() => ({op, turns})}>
  <fieldset class="r-group">
    <legend>Flip or rotate</legend>
    <div class="col">
      <label class="r-radio"><input type="radio" bind:group={op} value="flipH" /><span>Flip horizontal</span></label>
      <label class="r-radio"><input type="radio" bind:group={op} value="flipV" /><span>Flip vertical</span></label>
      <label class="r-radio"><input type="radio" bind:group={op} value="rotate" /><span>Rotate by angle</span></label>
      <div class="col indent">
        {#each [1, 2, 3] as t}
          <label class="r-radio"><input type="radio" bind:group={turns} value={t} disabled={op !== "rotate"} /><span>{t * 90}°</span></label>
        {/each}
      </div>
    </div>
  </fieldset>
</DialogFrame>

<style>
  .col { --gap: 6px; --indent: 20px; display: flex; flex-direction: column; gap: var(--gap); }
  .indent { padding-left: var(--indent); }
</style>
