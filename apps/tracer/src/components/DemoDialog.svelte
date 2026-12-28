<!--
  DemoDialog: the demo scenes as tiles (a rendered thumbnail, the name, one line on what it shows). Click opens one.
  Thumbnails are src/demos/thumbs/<id>.jpg, rendered by the app itself.
-->
<script>
  import Modal from "../aviary/svelte/Modal.svelte";

  let {demos, current, onpick} = $props();
  let modal = $state();
  const thumbs = import.meta.glob("../demos/thumbs/*.jpg", {eager: true, import: "default", query: "?url"});

  /** Query. The thumbnail URL of a demo, or undefined. */
  const thumb = id => thumbs[`../demos/thumbs/${id}.jpg`];

  /** Command. Shows the dialog. */
  export function open() { modal.open(); }
</script>

<Modal bind:this={modal} title="Demo scenes" class="wide demos-dialog">
  <div class="tiles">
    {#each demos as demo (demo.id)}
      <button class="tile theme-control" class:active={demo.id === current} type="button" onclick={() => { modal.close(); onpick(demo.id); }}>
        {#if thumb(demo.id)}<img src={thumb(demo.id)} alt="" />{:else}<span class="no-thumb"><iconify-icon icon="mdi:image-outline"></iconify-icon></span>{/if}
        <span class="name">{demo.name}</span>
        <span class="description">{demo.description}</span>
      </button>
    {/each}
  </div>
</Modal>

<style>
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--demo-tile-width), 1fr)); gap: var(--space-medium); }
  :global(.modal) .tile { display: flex; flex-direction: column; align-items: stretch; gap: var(--zero); padding: var(--zero); text-transform: none; letter-spacing: var(--letter-spacing); border: var(--line-width) solid var(--line); text-align: left; }
  :global(.modal) .tile:hover { border-color: var(--strong-line); }
  :global(.modal) .tile.active { border-color: var(--accent); }
  img, .no-thumb { display: block; width: var(--full); aspect-ratio: 16 / 9; object-fit: cover; background: var(--canvas); }
  .no-thumb { display: grid; place-items: center; color: var(--muted); }
  .name { padding: var(--space-small) var(--text-inset) var(--zero); font-family: var(--font-label); font-size: var(--font-size-normal); text-transform: uppercase; color: var(--text); }
  .description { padding: var(--zero) var(--text-inset) var(--space-small); font-family: var(--font-interface); font-size: var(--font-size-small); color: var(--muted); }
</style>
