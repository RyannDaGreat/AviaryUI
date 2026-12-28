<!-- DemosDialog: the demo projects as cards with a picture of their wiring. Choosing one loads its sketch and circuit and runs it. -->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";
  import BoardSvg from "./BoardSvg.svelte";
  import {worldBounds} from "../parts/catalog.js";
  import {unionRects} from "./geometry.js";

  let {demos, onpick = () => {}} = $props();
  let modal;
  const THUMB_PAD = 1;  // grid units around the circuit in a thumbnail
  /** Query. The viewBox string fitting a circuit's parts. */
  function viewBoxOf(circuit) {
    const box = unionRects(circuit.parts.map(worldBounds));
    return `${box.x - THUMB_PAD} ${box.y - THUMB_PAD} ${box.w + 2 * THUMB_PAD} ${box.h + 2 * THUMB_PAD}`;
  }
  export const open = () => modal.open();
  export const close = () => modal.close();
</script>

<Modal bind:this={modal} title="Demos" class="wide" cancel="Close">
  <p class="intro">Each demo is a sketch and its wiring. Pick one: it builds and runs in the simulator.</p>
  <div class="grid">
    {#each demos as demo (demo.id)}
      {@const circuit = demo.circuit()}
      <button class="card" type="button" onclick={() => { modal.close(); onpick(demo); }}>
        <span class="thumb"><BoardSvg {circuit} viewBox={viewBoxOf(circuit)} label={`Wiring of ${demo.name}`} /></span>
        <span class="name">{demo.name}</span>
        <span class="desc">{demo.description}</span>
        <span class="tags">{demo.parts.join(" · ")}</span>
      </button>
    {/each}
  </div>
</Modal>

<style>
  .intro { margin: var(--zero) var(--zero) var(--space-large); color: var(--muted); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(var(--toolbar-height) * 8), 1fr)); gap: var(--space-large); max-height: 60vh; overflow: auto; }
  .card { display: flex; flex-direction: column; gap: var(--space-small); padding: var(--space-small); text-align: left; background: var(--panel); border: var(--line-width) solid var(--line); cursor: pointer; }
  .card:hover { border-color: var(--strong-line); background: var(--hover); }
  .card:focus { outline: none; border-color: var(--strong-line); }
  .thumb { display: block; height: calc(var(--toolbar-height) * 4); background: var(--canvas); border: var(--line-width) solid var(--line); }
  .name { font-family: var(--font-label); text-transform: uppercase; font-size: var(--font-size-small); letter-spacing: var(--letter-spacing); color: var(--accent); }
  .desc { font-size: var(--font-size-small); color: var(--text); }
  .tags { font-size: var(--font-size-small); color: var(--muted); }
</style>
