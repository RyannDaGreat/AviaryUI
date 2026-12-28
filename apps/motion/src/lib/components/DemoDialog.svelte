<!-- DemoDialog: every demo project as a tile with its description. Opened from Demos > All demos. -->
<script>
  import Modal from "../../aviary/svelte/Modal.svelte";
  import {DEMOS} from "../demos/index.js";

  let {onpick} = $props();
  let modal;
  /** Command. Shows the dialog. */
  export const open = () => modal.open();
  /** Command. Opens a demo and closes the dialog. */
  function pick(demo) { modal.close(); onpick(demo); }
</script>

<Modal bind:this={modal} title="Demo projects" class="wide">
  <div class="demos">
    {#each DEMOS as demo}
      <button class="demo theme-control" type="button" onclick={() => pick(demo)}>
        <iconify-icon icon={demo.icon}></iconify-icon>
        <span class="name">{demo.name}</span>
        <span class="text">{demo.description}</span>
      </button>
    {/each}
  </div>
</Modal>

<style>
  .demos { display: grid; grid-template-columns: repeat(auto-fill, minmax(calc(8 * var(--toolbar-step)), 1fr)); gap: var(--space-medium); }
  .demos .demo.theme-control { display: grid; grid-template-columns: var(--toolbar-height) 1fr; grid-template-rows: var(--toolbar-height) auto; align-items: center; text-align: left;
    padding: var(--zero) var(--space-medium) var(--space-medium) var(--zero); border: var(--line-width) solid var(--line); text-transform: none; height: auto; }
  .demo iconify-icon { justify-self: center; color: var(--accent); }
  .name { font-family: var(--font-label); text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--text); }
  .text { grid-column: 2; color: var(--muted); font-family: var(--font-interface); font-size: var(--font-size-normal); letter-spacing: normal; line-height: 1.4; }
</style>
