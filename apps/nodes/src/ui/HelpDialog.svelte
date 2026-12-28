<!--
  HelpDialog: every keyboard shortcut (from the command registry, so it is never out of date) and the mouse gestures.
  Opens with "?".
-->
<script>
  import {tick} from "svelte";
  import Modal from "../aviary/svelte/Modal.svelte";
  import KeyCombo from "../aviary/svelte/KeyCombo.svelte";
  import {overlays} from "../state.svelte.js";

  let {commands} = $props();
  let modal = $state();

  const MOUSE = [
    ["Wheel", "Zoom about the pointer (a trackpad pans; pinch zooms)"],
    ["Drag on empty canvas", "Select several nodes (Shift adds)"],
    ["Space or Alt + drag, middle drag", "Pan"],
    ["Drag from a port", "Make a cable; drop on empty canvas to pick a node for it"],
    ["Drag from a linked input", "Pick the cable up again"],
    ["Double-click or right-click canvas", "Add a node there"],
    ["Click a number, then type", "Any value, beyond the slider's range too"],
    ["Shift + drag in the 3D view", "Move the key light"],
  ];
  const groups = $derived.by(() => {
    const byGroup = new Map();
    for (const command of commands.palette({}).filter(c => c.keys)) {
      const name = command.group ?? "Other";
      byGroup.set(name, [...(byGroup.get(name) ?? []), command]);
    }
    return [...byGroup];
  });

  $effect(() => { if (overlays.help && modal) tick().then(() => modal.open()); });
</script>

<Modal bind:this={modal} title="Keyboard and mouse" class="wide" cancel="Close" onclose={() => { overlays.help = false; }}>
  <div class="help">
    {#each groups as [name, list] (name)}
      <section><h2>{name}</h2>
        {#each list as command (command.id)}<div class="line"><span>{command.label}</span><KeyCombo keys={command.keys} aliases={command.aliases} /></div>{/each}
      </section>
    {/each}
    <section><h2>Mouse</h2>
      {#each MOUSE as [gesture, effect]}<div class="line mouse"><span class="gesture">{gesture}</span><span>{effect}</span></div>{/each}
    </section>
  </div>
</Modal>

<style>
  .help { --help-chrome: calc(5 * var(--toolbar-step));  /* the dialog's padding and its footer row */
    display: grid; grid-template-columns: repeat(auto-fit, minmax(calc(9 * var(--toolbar-step)), 1fr)); align-items: start; gap: var(--space-large);
    max-height: calc(var(--modal-viewport-height) - var(--help-chrome)); overflow: auto; }  /* the list scrolls inside the dialog; the window height is set by Modal.open() */
  h2 { margin: var(--zero) var(--zero) var(--space-small); font-size: var(--font-size-small); font-weight: normal; text-transform: uppercase; letter-spacing: var(--letter-spacing); color: var(--muted); }
  .line { display: flex; align-items: center; justify-content: space-between; gap: var(--space-medium); min-height: calc(var(--toolbar-height) / 2); }
  .mouse { align-items: flex-start; flex-direction: column; gap: var(--zero); padding-bottom: var(--space-small); }
  .gesture { color: var(--accent); }
</style>
