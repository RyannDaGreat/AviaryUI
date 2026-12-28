<script>
  /** The keyboard shortcuts dialog (opened with ? or the keyboard button). */
  import Modal from "../aviary/svelte/Modal.svelte";
  let modal;
  /** Command. Show the dialog. */
  export const open = () => modal.open();
  const GROUPS = [
    ["Anywhere", [["/", "Search"], ["S", "Shop"], ["C", "Cart"], ["W", "Wishlist"], ["O", "Orders"], ["A", "Admin"], ["D", "Light / dark"], ["Ctrl Z", "Undo"], ["Ctrl Shift Z", "Redo"], ["?", "This list"]]],
    ["Product page", [["← →", "Previous / next image"], ["3", "3D view"], ["+ −", "Zoom image"], ["0", "Fit image"], ["Enter", "Add to cart"], ["H", "Save to wishlist"]]],
    ["Admin", [["Ctrl S", "Save catalogue file"], ["Ctrl O", "Open catalogue file"], ["N", "New product"], ["Delete", "Delete product"]]],
  ];
</script>

<Modal bind:this={modal} title="Keyboard shortcuts" class="fit" cancel="Close">
  <div class="groups">
    {#each GROUPS as [name, keys]}
      <section>
        <h2 class="section-label">{name}</h2>
        <dl>{#each keys as [key, what]}<dt><kbd>{key}</kbd></dt><dd>{what}</dd>{/each}</dl>
      </section>
    {/each}
  </div>
</Modal>

<style>
  .groups { display: grid; grid-template-columns: repeat(3, auto); gap: var(--space-large); }
  h2 { margin: var(--zero) var(--zero) var(--space-medium); font-weight: 400; }
  dl { display: grid; grid-template-columns: auto auto; gap: var(--space-small) var(--space-medium); margin: var(--zero); align-items: center; }
  dd { margin: var(--zero); }
  kbd { display: inline-block; padding: var(--zero) var(--space-small); border: var(--line-width) solid var(--line); background: var(--raised); font-family: var(--font-code); font-size: var(--font-size-small); white-space: nowrap; }
  @media (max-width: 700px) { .groups { grid-template-columns: auto; } }
</style>
