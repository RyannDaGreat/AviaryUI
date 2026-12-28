<!-- A note left in the world by someone: warm paper, their words, and a small arrow that points the way to the next place on their trail. -->
<script>
  import {onMount} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import {arrowAngle, stepsWord} from "../game/stories/compass.js";

  let {game, note, onclose} = $props();
  let modal;
  onMount(() => modal.open());
  export const close = () => modal.close();
  /** The arrow turns in steps this many degrees wide, so the pixel arrow keeps hard edges (as the compass in the HUD). */
  const ARROW_STEP_DEG = 45;
  /** Query. The arrow's turn (whole steps, degrees) and the distance, from where the reader stands now; null when the note points nowhere. */
  const pointer = $derived.by(() => {
    if (!note.target) return null;
    const body = game.player.body, dx = note.target.x - body.x, dz = note.target.z - body.z;
    const turn = (arrowAngle(game.player.yaw, dx, dz) * 180) / Math.PI;
    return {degrees: Math.round(turn / ARROW_STEP_DEG) * ARROW_STEP_DEG, far: stepsWord(Math.hypot(dx, dz))};
  });
  /** Pure function. A note's text as paragraphs. @example paragraphs("one\n\ntwo") // ["one", "two"] */
  const paragraphs = text => text.split(/\n\s*\n/);
</script>

<Modal bind:this={modal} title={note.title} cancel="Close" {onclose}>
  <div class="plain-body note-paper">
    <strong class="note-title">{note.title}</strong>
    {#each paragraphs(note.text) as p}<p class="note-line">{p}</p>{/each}
    {#if pointer}
      <div class="note-pointer" role="img" aria-label={`The trail goes on, ${pointer.far}`}>
        <iconify-icon icon="mdi:arrow-up" style:transform={`rotate(${pointer.degrees}deg)`}></iconify-icon>
        <span class="note">The trail goes on, {pointer.far}.</span>
      </div>
    {/if}
  </div>
</Modal>
