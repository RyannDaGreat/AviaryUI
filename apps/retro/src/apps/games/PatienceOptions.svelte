<!--
  Patience > Options...: draw one or three, standard or no scoring, timed game. Answers {draw, scoring, timed}.
  Inputs (win.args): draw, scoring, timed
-->
<script>
  import {untrack} from "svelte";
  import GameDialog from "./GameDialog.svelte";

  let {os, win} = $props();
  let draw = $state(untrack(() => win.args.draw));
  let scoring = $state(untrack(() => win.args.scoring));
  let timed = $state(untrack(() => win.args.timed));
</script>

<GameDialog {os} {win} value={() => ({draw, scoring, timed})}>
  <div class="row">
    <fieldset class="r-group">
      <legend>Draw</legend>
      <label class="r-radio"><input type="radio" name="draw" value={1} bind:group={draw} /><span>Draw one</span></label>
      <label class="r-radio"><input type="radio" name="draw" value={3} bind:group={draw} /><span>Draw three</span></label>
    </fieldset>
    <fieldset class="r-group">
      <legend>Scoring</legend>
      <label class="r-radio"><input type="radio" name="scoring" value="standard" bind:group={scoring} /><span>Standard</span></label>
      <label class="r-radio"><input type="radio" name="scoring" value="none" bind:group={scoring} /><span>None</span></label>
    </fieldset>
  </div>
  <label class="r-check"><input type="checkbox" bind:checked={timed} /><span>Timed game</span></label>
</GameDialog>

<style>
  .row { --gap: 8px; --group-w: 110px; display: flex; gap: var(--gap); }
  .row fieldset { display: flex; flex-direction: column; gap: var(--gap); width: var(--group-w); }
</style>
