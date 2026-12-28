<script>
  import Modal from './Modal.svelte';
  import { app } from '../lib/state.svelte.js';
  import { fileEnv } from '../lib/files.js';
  const env = fileEnv();
  const groups = [
    {
      t: 'Everywhere',
      k: [
        ['/', 'Focus search'],
        ['D', 'Open the Demos menu'],
        ['C', 'Open the cart'],
        ['W', 'Open the wishlist'],
        ['O', 'Order history'],
        ['A', 'Toggle admin mode'],
        ['Ctrl Z', 'Undo (cart, wishlist, admin edits)'],
        ['Ctrl Shift Z', 'Redo (also Ctrl Y)'],
        ['?', 'Show this help'],
        ['Esc', 'Close dialogs and menus'],
      ],
    },
    {
      t: 'Catalogue',
      k: [
        ['F', 'Show / hide filters (small screens)'],
        ['G', 'Switch grid / list view'],
        ['[ ]', 'Previous / next sort order'],
        ['X', 'Clear all filters'],
      ],
    },
    {
      t: 'Product page',
      k: [
        ['← →', 'Previous / next image'],
        ['3', 'Toggle the interactive 3D view'],
        ['R', 'Toggle auto-rotate in 3D view'],
        ['B', 'Add to cart'],
        ['H', 'Add to / remove from wishlist'],
      ],
    },
    {
      t: 'Admin mode',
      k: [
        ['Ctrl S', 'Save the catalogue to a file'],
        ['Ctrl O', 'Load a catalogue file'],
        ['E', 'Edit the product you are viewing'],
        ['N', 'New product (on the admin page)'],
      ],
    },
  ];
</script>

<Modal title="Keyboard shortcuts" onclose={() => (app.ui.shortcuts = false)} wide>
  <div class="cols">
    {#each groups as g}
      <section>
        <h3>{g.t}</h3>
        {#each g.k as [k, d]}
          <div class="r"><span>{#each k.split(' ') as part}<kbd>{part}</kbd>{' '}{/each}</span><span>{d}</span></div>
        {/each}
      </section>
    {/each}
  </div>
  <p class="notice info small">
    <b>Files:</b>
    {env.picker ? 'Your browser can open and save files directly, so Save shows a normal “Save as” dialog.' : env.why}
  </p>
</Modal>

<style>
  .cols {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 6px 28px;
  }
  h3 {
    font-size: 0.8rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
    margin: 14px 0 6px;
  }
  .r {
    display: grid;
    grid-template-columns: 130px 1fr;
    gap: 10px;
    padding: 4px 0;
    font-size: 0.92rem;
  }
</style>
